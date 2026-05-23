// ============================================
// МЕНЕДЖЕР МАТЧЕЙ И МАТЧМЕЙКИНГ
// ============================================

const CONSTANTS = require('./constants.js');
const Room = require('./Room.js');

class GameManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map(); // id -> Room
    this.playerRooms = new Map(); // socketId -> roomId
    this.onlinePlayers = 0;

    // Запускаем игровой цикл
    this.tickInterval = setInterval(() => this.gameTick(), 1000 / CONSTANTS.SERVER_TICK_RATE);

    // Периодическая очистка пустых комнат
    this.cleanupInterval = setInterval(() => this.cleanupRooms(), 30000);

    console.log(`[GameManager] Запущен, тикрейт: ${CONSTANTS.SERVER_TICK_RATE} FPS`);
  }

  // Подключение нового игрока
  onPlayerConnect(socket) {
    this.onlinePlayers++;
    console.log(`[GameManager] Игрок подключился: ${socket.id}, всего: ${this.onlinePlayers}`);

    // Отправляем количество онлайн игроков всем
    this.io.emit('onlinePlayers', this.onlinePlayers);

    // Обработчики событий от клиента
    socket.on('joinGame', (data) => this.onJoinGame(socket, data));
    socket.on('playerInput', (input) => this.onPlayerInput(socket, input));
    socket.on('disconnect', () => this.onPlayerDisconnect(socket));
    socket.on('leaveRoom', () => this.onLeaveRoom(socket));
  }

  // Игрок хочет войти в игру
  onJoinGame(socket, data) {
    try {
      const mode = data.mode || CONSTANTS.GAME_MODES.GEM_GRAB;
      const playerData = {
        name: (data.name || 'Игрок').substring(0, 20),
        brawlerType: data.brawlerType || 'shooter',
      };

      // Валидируем персонажа
      if (!CONSTANTS.BRAWLERS[playerData.brawlerType]) {
        playerData.brawlerType = 'shooter';
      }

      // Ищем подходящую комнату или создаём новую
      let room = this.findAvailableRoom(mode);
      if (!room) {
        room = this.createRoom(mode);
      }

      // Добавляем игрока в комнату
      const player = room.addPlayer(socket.id, playerData);
      this.playerRooms.set(socket.id, room.id);

      // Подписываем сокет на комнату
      socket.join(`room_${room.id}`);

      // Отправляем подтверждение
      socket.emit('joinedRoom', {
        roomId: room.id,
        playerId: socket.id,
        mode: room.mode,
        mapData: {
          tiles: room.tiles,
          name: room.map.name,
          width: room.map.width,
          height: room.map.height,
          tileSize: CONSTANTS.TILE_SIZE,
          worldWidth: CONSTANTS.WORLD_WIDTH,
          worldHeight: CONSTANTS.WORLD_HEIGHT,
        }
      });

      // Уведомляем других игроков в комнате
      socket.to(`room_${room.id}`).emit('playerJoined', {
        id: socket.id,
        name: player.name,
        brawlerType: player.brawlerType,
        team: player.team
      });

      console.log(`[GameManager] ${player.name} вошёл в комнату ${room.id} (${room.players.size}/${room.getMaxPlayers()})`);

      // Запускаем матч если набралось достаточно игроков
      this.tryStartMatch(room);

    } catch (err) {
      console.error(`[GameManager] Ошибка при входе в игру:`, err);
      socket.emit('error', { message: 'Ошибка при входе в игру' });
    }
  }

  // Ввод от игрока
  onPlayerInput(socket, input) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;

    const room = this.rooms.get(roomId);
    if (!room || room.state !== 'playing') return;

    // Валидация ввода
    const validInput = {
      moveX: Math.max(-1, Math.min(1, Number(input.moveX) || 0)),
      moveY: Math.max(-1, Math.min(1, Number(input.moveY) || 0)),
      aimX: Number(input.aimX) || 0,
      aimY: Number(input.aimY) || 0,
      shooting: Boolean(input.shooting),
      usingSuper: Boolean(input.usingSuper),
    };

    room.updatePlayerInput(socket.id, validInput);
  }

  // Отключение игрока
  onPlayerDisconnect(socket) {
    this.onlinePlayers = Math.max(0, this.onlinePlayers - 1);
    console.log(`[GameManager] Игрок отключился: ${socket.id}, осталось: ${this.onlinePlayers}`);

    const roomId = this.playerRooms.get(socket.id);
    if (roomId) {
      const room = this.rooms.get(roomId);
      if (room) {
        room.removePlayer(socket.id);

        // Уведомляем оставшихся игроков
        socket.to(`room_${room.id}`).emit('playerLeft', { id: socket.id });

        // Если в комнате нет реальных игроков — удаляем
        if (room.getRealPlayerCount() === 0) {
          this.rooms.delete(room.id);
          console.log(`[GameManager] Комната ${room.id} удалена (пустая)`);
        }
      }
      this.playerRooms.delete(socket.id);
    }

    this.io.emit('onlinePlayers', this.onlinePlayers);
  }

  // Выход из комнаты
  onLeaveRoom(socket) {
    const roomId = this.playerRooms.get(socket.id);
    if (roomId) {
      socket.leave(`room_${roomId}`);
      const room = this.rooms.get(roomId);
      if (room) {
        room.removePlayer(socket.id);
        socket.to(`room_${roomId}`).emit('playerLeft', { id: socket.id });
      }
      this.playerRooms.delete(socket.id);
      socket.emit('leftRoom');
    }
  }

  // Поиск доступной комнаты
  findAvailableRoom(mode) {
    for (const [id, room] of this.rooms) {
      if (room.mode === mode &&
          room.state === 'waiting' &&
          !room.isFull()) {
        return room;
      }
    }
    return null;
  }

  // Создание новой комнаты
  createRoom(mode) {
    const room = new Room(mode);
    this.rooms.set(room.id, room);
    return room;
  }

  // Попытка запустить матч
  tryStartMatch(room) {
    if (room.state !== 'waiting') return;

    const realPlayers = room.getRealPlayerCount();
    const maxPlayers = room.getMaxPlayers();

    // Если набралось достаточно игроков — запускаем
    if (realPlayers >= maxPlayers) {
      room.start();
      this.io.to(`room_${room.id}`).emit('matchStart', {
        roomId: room.id,
        mode: room.mode
      });
      return;
    }

    // Если есть хотя бы минимум игроков, запускаем с задержкой и добавляем ботов
    if (realPlayers >= CONSTANTS.MIN_PLAYERS_TO_START) {
      // Заполняем ботами до максимума
      const botsNeeded = maxPlayers - room.players.size;
      for (let i = 0; i < botsNeeded; i++) {
        room.addBot(i);
      }

      setTimeout(() => {
        if (room.state === 'waiting' && room.getRealPlayerCount() > 0) {
          room.start();
          this.io.to(`room_${room.id}`).emit('matchStart', {
            roomId: room.id,
            mode: room.mode
          });
        }
      }, CONSTANTS.BOT_FILL_DELAY);
    }
  }

  // Главный игровой тик
  gameTick() {
    for (const [id, room] of this.rooms) {
      if (room.state !== 'playing') continue;

      try {
        const events = room.tick();

        // Отправляем состояние игры всем в комнате
        const gameState = room.getGameState(null);
        this.io.to(`room_${id}`).emit('gameState', gameState);

        // Отправляем события
        if (events && events.length > 0) {
          this.io.to(`room_${id}`).emit('gameEvents', events);

          // Проверяем конец матча
          const endEvent = events.find(e => e.type === 'gameEnd');
          if (endEvent) {
            setTimeout(() => {
              this.io.to(`room_${id}`).emit('matchEnd', {
                winner: endEvent.winner,
                winnerTeam: endEvent.winnerTeam,
                stats: this.getMatchStats(room)
              });
              // Даём время на отображение результатов, потом удаляем комнату
              setTimeout(() => {
                this.rooms.delete(id);
                // Возвращаем игроков в лобби
                this.io.to(`room_${id}`).emit('returnToLobby');
              }, 10000);
            }, 500);
          }
        }
      } catch (err) {
        console.error(`[GameManager] Ошибка в тике комнаты ${id}:`, err);
      }
    }
  }

  // Статистика матча
  getMatchStats(room) {
    const stats = [];
    for (const [id, player] of room.players) {
      stats.push({
        id: player.id,
        name: player.name,
        team: player.team,
        kills: player.kills,
        deaths: player.deaths,
        damageDealt: Math.round(player.damageDealt),
        gemsCollected: player.gemsCollected,
        gems: player.gems,
        isBot: player.isBot,
        brawlerType: player.brawlerType,
      });
    }
    return stats;
  }

  // Очистка пустых комнат
  cleanupRooms() {
    let cleaned = 0;
    for (const [id, room] of this.rooms) {
      if (room.getRealPlayerCount() === 0 || room.state === 'finished') {
        this.rooms.delete(id);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      console.log(`[GameManager] Очищено комнат: ${cleaned}`);
    }
  }

  // Получение статистики сервера
  getServerStats() {
    return {
      rooms: this.rooms.size,
      onlinePlayers: this.onlinePlayers,
      playingRooms: [...this.rooms.values()].filter(r => r.state === 'playing').length,
    };
  }

  // Остановка менеджера
  stop() {
    clearInterval(this.tickInterval);
    clearInterval(this.cleanupInterval);
  }
}

module.exports = GameManager;
