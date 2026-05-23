// ============================================
// МЕНЕДЖЕР МАТЧЕЙ И МАТЧМЕЙКИНГ
// ============================================

const CONSTANTS = require('./constants.cjs');
const Room = require('./Room.cjs');

class GameManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    this.playerRooms = new Map();
    this.onlinePlayers = 0;

    this.tickInterval = setInterval(() => this.gameTick(), 1000 / CONSTANTS.SERVER_TICK_RATE);
    this.cleanupInterval = setInterval(() => this.cleanupRooms(), 30000);

    console.log(`[GameManager] Запущен, тикрейт: ${CONSTANTS.SERVER_TICK_RATE} FPS`);
  }

  onPlayerConnect(socket) {
    this.onlinePlayers++;
    this.io.emit('onlinePlayers', this.onlinePlayers);

    socket.on('joinGame', (data) => this.onJoinGame(socket, data));
    socket.on('playerInput', (input) => this.onPlayerInput(socket, input));
    socket.on('disconnect', () => this.onPlayerDisconnect(socket));
    socket.on('leaveRoom', () => this.onLeaveRoom(socket));
  }

  onJoinGame(socket, data) {
    try {
      const allowedModes = new Set(Object.values(CONSTANTS.GAME_MODES));
      const mode = allowedModes.has(data.mode) ? data.mode : CONSTANTS.GAME_MODES.GEM_GRAB;
      const teamCode = String(data.teamCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const playerData = {
        name: (data.name || 'Игрок').substring(0, 20).replace(/[<>]/g, ''),
        brawlerType: CONSTANTS.BRAWLERS[data.brawlerType] ? data.brawlerType : 'shooter',
        partyCode: mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO ? teamCode : '',
      };

      // Если уже в комнате — выходим
      const existingRoomId = this.playerRooms.get(socket.id);
      if (existingRoomId) {
        this.onLeaveRoom(socket);
      }

      let room = this.findAvailableRoom(mode, playerData.partyCode);
      if (!room) room = this.createRoom(mode);

      const player = room.addPlayer(socket.id, playerData);
      this.playerRooms.set(socket.id, room.id);

      socket.join(`room_${room.id}`);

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

      socket.to(`room_${room.id}`).emit('playerJoined', {
        id: socket.id,
        name: player.name,
        brawlerType: player.brawlerType,
        team: player.team
      });

      console.log(`[GameManager] ${player.name} → комната ${room.id} (${room.players.size}/${room.getMaxPlayers()})`);

      this.tryStartMatch(room);

    } catch (err) {
      console.error(`[GameManager] Ошибка joinGame:`, err);
      socket.emit('error', { message: 'Ошибка при входе в игру' });
    }
  }

  onPlayerInput(socket, input) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room || room.state !== 'playing') return;

    room.updatePlayerInput(socket.id, {
      moveX: Math.max(-1, Math.min(1, Number(input.moveX) || 0)),
      moveY: Math.max(-1, Math.min(1, Number(input.moveY) || 0)),
      aimX: Number(input.aimX) || 0,
      aimY: Number(input.aimY) || 0,
      shooting: Boolean(input.shooting),
      usingSuper: Boolean(input.usingSuper),
    });
  }

  onPlayerDisconnect(socket) {
    this.onlinePlayers = Math.max(0, this.onlinePlayers - 1);
    this.io.emit('onlinePlayers', this.onlinePlayers);

    const roomId = this.playerRooms.get(socket.id);
    if (roomId) {
      const room = this.rooms.get(roomId);
      if (room) {
        room.removePlayer(socket.id);
        socket.to(`room_${room.id}`).emit('playerLeft', { id: socket.id });
        if (room.getRealPlayerCount() === 0) {
          this.rooms.delete(room.id);
        }
      }
      this.playerRooms.delete(socket.id);
    }
  }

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

  findAvailableRoom(mode, partyCode = '') {
    if (mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO && partyCode) {
      for (const room of this.rooms.values()) {
        if (room.mode !== mode || room.state !== 'waiting' || room.isFull()) continue;
        const hasPartyMember = [...room.players.values()].some(
          p => !p.isBot && p.partyCode === partyCode && room.getTeamSize(p.team) < CONSTANTS.DUO_TEAM_SIZE
        );
        if (hasPartyMember) return room;
      }
    }

    for (const room of this.rooms.values()) {
      if (room.mode === mode && room.state === 'waiting' && !room.isFull()) {
        return room;
      }
    }
    return null;
  }

  createRoom(mode) {
    const room = new Room(mode);
    this.rooms.set(room.id, room);
    return room;
  }

  tryStartMatch(room) {
    if (room.state !== 'waiting') return;

    const real = room.getRealPlayerCount();
    const max = room.getMaxPlayers();
    const minToStart = room.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO ? 2 : CONSTANTS.MIN_PLAYERS_TO_START;

    if (real >= max) {
      this.launchMatch(room);
      return;
    }

    // Добавляем ботов и запускаем с задержкой
    if (real >= minToStart) {
      const botsNeeded = max - room.players.size;
      for (let i = 0; i < botsNeeded; i++) {
        room.addBot(i);
      }

      setTimeout(() => {
        if (room.state === 'waiting' && room.getRealPlayerCount() > 0) {
          this.launchMatch(room);
        }
      }, CONSTANTS.BOT_FILL_DELAY);
    }
  }

  launchMatch(room) {
    room.start();
    this.io.to(`room_${room.id}`).emit('matchStart', {
      roomId: room.id,
      mode: room.mode
    });
  }

  gameTick() {
    for (const [id, room] of this.rooms) {
      if (room.state !== 'playing') continue;

      try {
        const events = room.tick();

        // Отправляем состояние
        this.io.to(`room_${id}`).emit('gameState', room.getGameState(null));

        if (events && events.length > 0) {
          this.io.to(`room_${id}`).emit('gameEvents', events);

          const endEvent = events.find(e => e.type === 'gameEnd');
          if (endEvent && !room._endSent) {
            room._endSent = true;
            setTimeout(() => {
              if (room.state === 'finished') {
                this.io.to(`room_${id}`).emit('matchEnd', {
                  winner: endEvent.winner,
                  winnerTeam: endEvent.winnerTeam,
                  stats: this.getMatchStats(room)
                });
                setTimeout(() => {
                  this.io.to(`room_${id}`).emit('returnToLobby');
                  this.rooms.delete(id);
                }, 10000);
              }
            }, 500);
          }
        }
      } catch (err) {
        console.error(`[GameManager] Ошибка в тике комнаты ${id}:`, err.message);
      }
    }
  }

  getMatchStats(room) {
    return [...room.players.values()].map(p => ({
      id: p.id,
      name: p.name,
      team: p.team,
      kills: p.kills,
      deaths: p.deaths,
      damageDealt: Math.round(p.damageDealt),
      gemsCollected: p.gemsCollected,
      gems: p.gems,
      isBot: p.isBot,
      brawlerType: p.brawlerType,
    }));
  }

  cleanupRooms() {
    let cleaned = 0;
    for (const [id, room] of this.rooms) {
      if (room.getRealPlayerCount() === 0 || room.state === 'finished') {
        this.rooms.delete(id);
        cleaned++;
      }
    }
    if (cleaned > 0) console.log(`[GameManager] Очищено комнат: ${cleaned}`);
  }

  getServerStats() {
    return {
      rooms: this.rooms.size,
      onlinePlayers: this.onlinePlayers,
      playingRooms: [...this.rooms.values()].filter(r => r.state === 'playing').length,
    };
  }

  stop() {
    clearInterval(this.tickInterval);
    clearInterval(this.cleanupInterval);
  }
}

module.exports = GameManager;
