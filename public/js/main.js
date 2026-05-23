// ============================================
// ТОЧКА ВХОДА КЛИЕНТА
// ============================================

// Глобальные объекты
let sound, network, ui, game;
let myPlayerId = null;
let currentRoomId = null;
let currentGameMode = null;
let mapData = null;
let isInGame = false;

// ============================================
// ИНИЦИАЛИЗАЦИЯ
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  console.log('[Main] BrawlGame загружается...');

  // Инициализируем модули
  sound = new SoundManager();
  network = new Network();

  const canvas = document.getElementById('game-canvas');
  const minimapCanvas = document.getElementById('minimap-canvas');
  ui = new UI(sound);
  game = new Game(canvas, minimapCanvas, network, sound);

  // Глобальный доступ (для событий из Game.js)
  window.ui = ui;
  window.sound = sound;

  // Настраиваем коллбэки UI
  ui.onPlay = (name, brawlerType, mode) => {
    joinGame(name, brawlerType, mode, ui.getTeamCode());
  };

  ui.onPlayAgain = () => {
    const name = document.getElementById('player-name').value.trim() || 'Игрок';
    joinGame(name, ui.getSelectedBrawler(), currentGameMode || ui.getSelectedMode(), ui.getTeamCode());
  };

  ui.onToMenu = () => {
    returnToMenu();
  };

  ui.onCancel = () => {
    network.leaveRoom();
    ui.showScreen('main-menu');
  };

  // Подключаемся к серверу
  connectToServer();

  // Блокируем контекстное меню
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // Обработка видимости страницы
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isInGame) {
      // Сбрасываем ввод при сворачивании
      if (game && game.inputManager) {
        game.inputManager.reset();
      }
    }
  });

  // Обработка клавиши Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isInGame) {
      // Показываем паузу или возвращаем в меню
    }
  });
});

// ============================================
// ПОДКЛЮЧЕНИЕ К СЕРВЕРУ
// ============================================
function connectToServer() {
  ui.showLoading(10, 'Подключение к серверу...');

  // Защита от ситуации, когда socket.io клиент не загрузился.
  if (typeof window.io === 'undefined') {
    ui.showLoading(100, 'Ошибка: Socket.IO не загрузился');
    ui.showNotification('❌ Не удалось загрузить Socket.IO клиент', 'info', 5000);
    setTimeout(() => {
      ui.showScreen('main-menu');
    }, 1200);
    return;
  }

  network.connect(
    // onConnect
    (socketId) => {
      myPlayerId = socketId;
      ui.showLoading(100, 'Подключено!');

      setTimeout(() => {
        ui.hideLoading();
        ui.showScreen('main-menu');
        console.log('[Main] Подключён, ID:', socketId);
      }, 500);
    },
    // onDisconnect
    (reason) => {
      if (isInGame) {
        ui.showNotification('❌ Потеряно соединение с сервером', 'info', 5000);
        if (game) game.stop();
        isInGame = false;
        ui.showScreen('main-menu');
      } else if (ui.currentScreen !== 'main-menu') {
        ui.showScreen('main-menu');
      }
    }
  );

  // Обработчики сетевых событий
  setupNetworkHandlers();
}

// ============================================
// СЕТЕВЫЕ ОБРАБОТЧИКИ
// ============================================
function setupNetworkHandlers() {
  // Количество онлайн игроков
  network.on('onlinePlayers', (count) => {
    ui.updateOnlineCount(count);
  });

  // Вошли в комнату
  network.on('joinedRoom', (data) => {
    currentRoomId = data.roomId;
    currentGameMode = data.mode;
    myPlayerId = network.getId();
    mapData = data.mapData;

    console.log('[Main] Вошли в комнату:', currentRoomId, 'режим:', currentGameMode);

    ui.showWaiting(currentGameMode);
    ui.showNotification('🔍 Ищем соперников...', 'info');
  });

  // Другой игрок зашёл
  network.on('playerJoined', (data) => {
    ui.addWaitingPlayer(data.name);
    ui.showNotification(`👤 ${data.name} присоединился`, 'info', 2000);
  });

  // Игрок вышел
  network.on('playerLeft', (data) => {
    if (isInGame) {
      const player = game.gameState && game.gameState.players
        ? game.gameState.players.find(p => p.id === data.id)
        : null;
      if (player) {
        ui.showNotification(`👋 ${player.name} покинул игру`, 'info', 2000);
      }
    }
  });

  // Матч начался
  network.on('matchStart', (data) => {
    console.log('[Main] Матч начался!', data);
    startGame(data);
  });

  // Состояние игры
  network.on('gameState', (state) => {
    if (isInGame && game) {
      game.setGameState(state);
    }
  });

  // Игровые события
  network.on('gameEvents', (events) => {
    if (isInGame && game) {
      game.handleGameEvents(events);
    }
  });

  // Конец матча
  network.on('matchEnd', (data) => {
    console.log('[Main] Матч завершён:', data);
    endGame(data);
  });

  // Возврат в лобби
  network.on('returnToLobby', () => {
    returnToMenu();
  });

  // Ошибка
  network.on('error', (data) => {
    ui.showNotification(`❌ Ошибка: ${data.message}`, 'info', 3000);
  });
}

// ============================================
// ВХОД В ИГРУ
// ============================================
function joinGame(name, brawlerType, mode, teamCode = '') {
  if (!network.connected) {
    ui.showNotification('❌ Нет соединения с сервером', 'info', 3000);
    return;
  }

  console.log(`[Main] Ищем матч: ${name}, ${brawlerType}, ${mode}, code=${teamCode || '-'}`);
  network.joinGame(name, brawlerType, mode, teamCode);
  ui.showWaiting(mode);
}

// ============================================
// НАЧАЛО ИГРЫ
// ============================================
function startGame(data) {
  isInGame = true;
  ui.showScreen('game');

  // Сбрасываем HUD для нового матча
  resetHUD(data.mode);

  // Запускаем игровой цикл
  game.start(myPlayerId, data.mode, data.roomId, mapData);

  sound.unlock();
  ui.showNotification('🎮 БОЙ НАЧАЛСЯ!', 'info', 2000);
}

// ============================================
// КОНЕЦ ИГРЫ
// ============================================
function endGame(data) {
  if (!isInGame) return;

  // Показываем экран результатов
  setTimeout(() => {
    game.stop();
    isInGame = false;

    // Определяем победу/поражение
    const winnerId = data.winner;
    const winnerTeam = data.winnerTeam;
    const myPlayer = game.gameState && game.gameState.players
      ? game.gameState.players.find(p => p.id === myPlayerId)
      : null;
    const myTeam = myPlayer ? myPlayer.team : null;

    const isWinner = winnerId === myPlayerId || (winnerTeam && myTeam === winnerTeam);

    ui.showResults({
      winner: winnerId,
      winnerTeam: winnerTeam,
      stats: data.stats || []
    }, myPlayerId);

    // Звук победы/поражения уже воспроизводится в UI
  }, 500);
}

// ============================================
// ВОЗВРАТ В МЕНЮ
// ============================================
function returnToMenu() {
  if (isInGame && game) {
    game.stop();
  }
  isInGame = false;
  currentRoomId = null;
  currentGameMode = null;
  mapData = null;

  network.leaveRoom();
  ui.showScreen('main-menu');

  // Сбрасываем HUD
  resetHUD(null);
}

// ============================================
// СБРОС HUD
// ============================================
function resetHUD(mode) {
  // Сбрасываем killfeed
  document.getElementById('killfeed').innerHTML = '';

  // Сбрасываем уведомления
  document.getElementById('notifications').innerHTML = '';

  // Показываем нужные панели
  if (mode === 'gem_grab') {
    document.getElementById('hud-gems').classList.remove('hidden');
    document.getElementById('alive-panel').classList.add('hidden');
    document.getElementById('teammates-panel').classList.remove('hidden');
    document.getElementById('score-a').style.display = '';
    document.getElementById('score-b').style.display = '';
  } else if (mode === 'showdown' || mode === 'showdown_duo') {
    document.getElementById('hud-gems').classList.add('hidden');
    document.getElementById('alive-panel').classList.remove('hidden');
    if (mode === 'showdown_duo') document.getElementById('teammates-panel').classList.remove('hidden');
    else document.getElementById('teammates-panel').classList.add('hidden');
    document.getElementById('score-a').style.display = 'none';
    document.getElementById('score-b').style.display = 'none';
  } else {
    // Нейтральное состояние
    document.getElementById('hud-gems').classList.add('hidden');
    document.getElementById('alive-panel').classList.add('hidden');
    document.getElementById('teammates-panel').classList.add('hidden');
  }

  // Сброс таймера
  document.getElementById('score-timer').textContent = '3:00';
  document.getElementById('zone-warning').classList.add('hidden');
}
