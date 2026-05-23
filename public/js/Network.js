// ============================================
// СЕТЕВОЙ МОДУЛЬ (Socket.IO клиент)
// ============================================

class Network {
  constructor() {
    this.socket = null;
    this.connected = false;
    this.callbacks = {};
    this.inputSendInterval = null;
    this.lastInput = null;
  }

  // Подключение к серверу
  connect(onConnect, onDisconnect) {
    this.socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    this.socket.on('connect', () => {
      this.connected = true;
      console.log('[Network] Подключён к серверу, ID:', this.socket.id);
      if (onConnect) onConnect(this.socket.id);
    });

    this.socket.on('disconnect', (reason) => {
      this.connected = false;
      console.log('[Network] Отключён:', reason);
      if (onDisconnect) onDisconnect(reason);
    });

    this.socket.on('connect_error', (err) => {
      console.error('[Network] Ошибка подключения:', err.message);
    });

    // Регистрируем стандартные обработчики
    this._registerHandlers();
  }

  // Регистрация обработчиков событий
  _registerHandlers() {
    const events = [
      'onlinePlayers', 'joinedRoom', 'playerJoined', 'playerLeft',
      'matchStart', 'gameState', 'gameEvents', 'matchEnd',
      'returnToLobby', 'leftRoom', 'error'
    ];

    for (const event of events) {
      this.socket.on(event, (data) => {
        if (this.callbacks[event]) {
          this.callbacks[event](data);
        }
      });
    }
  }

  // Подписка на событие
  on(event, callback) {
    this.callbacks[event] = callback;
  }

  // Отправка запроса на вход в игру
  joinGame(name, brawlerType, mode, teamCode) {
    if (!this.connected) return;
    this.socket.emit('joinGame', { name, brawlerType, mode, teamCode });
  }

  // Отправка ввода (вызывается из игрового цикла)
  sendInput(input) {
    if (!this.connected) return;
    // Отправляем только если ввод изменился
    this.lastInput = input;
    this.socket.emit('playerInput', input);
  }

  // Выход из комнаты
  leaveRoom() {
    if (!this.connected) return;
    this.socket.emit('leaveRoom');
  }

  // Получение ID сокета
  getId() {
    return this.socket ? this.socket.id : null;
  }

  // Отключение
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
    }
  }
}
