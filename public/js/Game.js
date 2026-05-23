// ============================================
// КЛИЕНТСКИЙ ИГРОВОЙ ЦИКЛ
// ============================================

class Game {
  constructor(canvas, minimapCanvas, network, sound) {
    this.canvas = canvas;
    this.network = network;
    this.sound = sound;

    this.renderer = new Renderer(canvas, minimapCanvas);
    this.inputManager = new InputManager(canvas);

    // Состояние игры
    this.running = false;
    this.myPlayerId = null;
    this.gameMode = null;
    this.roomId = null;

    // Игровое состояние (последнее с сервера)
    this.gameState = null;
    this.prevGameState = null;
    this.lastStateTime = 0;
    this.stateInterpolation = 0;

    // Таймер отправки ввода
    this.inputSendRate = 1000 / 20; // 20 раз/сек
    this.lastInputSend = 0;

    // RAF handle
    this.rafHandle = null;

    // Список игроков для интерполяции
    this.playerStates = new Map(); // id -> {prev, curr, lastUpdate}

    // Счётчик FPS
    this.fpsCounter = 0;
    this.fpsTime = 0;
    this.fps = 0;

    // Обработка сетевых событий игры
    this.setupNetworkHandlers();
  }

  // ============================================
  // СЕТЕВЫЕ ОБРАБОТЧИКИ
  // ============================================
  setupNetworkHandlers() {
    // Обновление состояния игры
    this.network.on('gameState', (state) => {
      this.prevGameState = this.gameState;
      this.gameState = state;
      this.lastStateTime = Date.now();

      // Обновляем интерполяцию позиций
      this.updatePlayerInterpolation(state);
    });

    // Игровые события
    this.network.on('gameEvents', (events) => {
      this.handleGameEvents(events);
    });
  }

  // Обновление данных для интерполяции
  updatePlayerInterpolation(state) {
    if (!state.players) return;

    for (const player of state.players) {
      const existing = this.playerStates.get(player.id);
      if (existing) {
        existing.prev = existing.curr;
        existing.curr = { x: player.x, y: player.y };
        existing.lastUpdate = Date.now();
      } else {
        this.playerStates.set(player.id, {
          prev: { x: player.x, y: player.y },
          curr: { x: player.x, y: player.y },
          lastUpdate: Date.now()
        });
      }
    }
  }

  // ============================================
  // ОБРАБОТКА ИГРОВЫХ СОБЫТИЙ
  // ============================================
  handleGameEvents(events) {
    if (!events) return;

    for (const event of events) {
      switch (event.type) {
        case 'hit':
          this.onHit(event);
          break;
        case 'kill':
          this.onKill(event);
          break;
        case 'heal':
          this.onHeal(event);
          break;
        case 'gemPickup':
          if (event.playerId === this.myPlayerId) {
            this.sound.playPickupGem();
          }
          break;
        case 'powerCube':
          if (event.playerId === this.myPlayerId) {
            this.sound.playPickupGem();
            window.ui && window.ui.showNotification('⬆️ Power Cube! +10% урон и HP', 'power');
          }
          break;
        case 'wallDestroyed':
          if (this.renderer.tiles) {
            this.renderer.updateTile(event.tileX, event.tileY, 0);
          }
          break;
        case 'superReady':
          if (event.playerId === this.myPlayerId) {
            this.sound.playSuper();
            window.ui && window.ui.showNotification('⚡ Супер готов!', 'super');
          }
          break;
      }
    }
  }

  onHit(event) {
    this.sound.playHit();
    const color = event.targetId === this.myPlayerId ? '#ff4444' : '#ffffff';
    this.renderer.addHitParticles(event.x, event.y, color);
    this.renderer.addDamageNumber(event.x, event.y - 20, event.damage, color);
  }

  onKill(event) {
    // Находим игроков
    const killer = this.gameState && this.gameState.players
      ? this.gameState.players.find(p => p.id === event.killerId)
      : null;
    const victim = this.gameState && this.gameState.players
      ? this.gameState.players.find(p => p.id === event.victimId)
      : null;

    const killerName = killer ? killer.name : (event.killerId === 'zone' ? 'Зона' : 'Неизвестный');
    const victimName = victim ? victim.name : 'Игрок';

    // Звук смерти
    if (event.victimId === this.myPlayerId) {
      this.sound.playDeath();
    }

    // Частицы смерти
    if (victim) {
      this.renderer.addDeathParticles(victim.x, victim.y, victim.color || '#ffffff');
    } else if (event.x && event.y) {
      this.renderer.addDeathParticles(event.x, event.y, '#ff4444');
    }

    // Kill feed
    window.ui && window.ui.addKillFeedItem(
      killerName,
      victimName,
      event.killerId === this.myPlayerId,
      event.victimId === this.myPlayerId
    );

    // Уведомление об убийстве
    if (event.killerId === this.myPlayerId) {
      window.ui && window.ui.showNotification(`⚔️ Ты устранил ${victimName}!`, 'kill');
    }
  }

  onHeal(event) {
    this.sound.playHeal();
    if (this.gameState && this.gameState.players) {
      const target = this.gameState.players.find(p => p.id === event.targetId);
      if (target) {
        this.renderer.addDamageNumber(target.x, target.y - 20, event.amount, '#2ecc71', true);
      }
    }
  }

  // ============================================
  // ЗАПУСК / ОСТАНОВКА
  // ============================================
  start(myPlayerId, gameMode, roomId, mapData) {
    this.myPlayerId = myPlayerId;
    this.gameMode = gameMode;
    this.roomId = roomId;
    this.running = true;

    // Устанавливаем тайлы карты
    if (mapData && mapData.tiles) {
      this.renderer.setTiles(mapData.tiles);
    }

    // Запускаем игровой цикл
    this.lastFrameTime = performance.now();
    this.loop(performance.now());

    console.log('[Game] Игра запущена, персонаж:', myPlayerId);
  }

  stop() {
    this.running = false;
    if (this.rafHandle) {
      cancelAnimationFrame(this.rafHandle);
      this.rafHandle = null;
    }
    this.inputManager.reset();
  }

  // ============================================
  // ИГРОВОЙ ЦИКЛ
  // ============================================
  loop(timestamp) {
    if (!this.running) return;

    const dt = (timestamp - this.lastFrameTime) / 1000;
    this.lastFrameTime = timestamp;

    // Обновление
    this.update(dt, timestamp);

    // Рендеринг
    this.render(timestamp);

    // Счётчик FPS
    this.fpsCounter++;
    if (timestamp - this.fpsTime >= 1000) {
      this.fps = this.fpsCounter;
      this.fpsCounter = 0;
      this.fpsTime = timestamp;
    }

    this.rafHandle = requestAnimationFrame((ts) => this.loop(ts));
  }

  update(dt, timestamp) {
    // Получаем текущий ввод
    const input = this.inputManager.getInput();

    // Обновляем камеру по нашему игроку
    const me = this.getMyPlayer();
    if (me && me.alive) {
      this.renderer.setCameraTarget(me.x, me.y);
    }

    // Обновляем камеру рендерера
    this.renderer.updateCamera();

    // Синхронизируем прицел с камерой
    this.inputManager.updateCamera(
      this.renderer.cameraX,
      this.renderer.cameraY,
      this.renderer.scale
    );

    // Отправляем ввод на сервер (20 раз/сек)
    if (timestamp - this.lastInputSend >= this.inputSendRate) {
      // Клиентское предсказание: обновляем локальную позицию
      if (me && me.alive) {
        input.aimX = Math.round(input.aimX);
        input.aimY = Math.round(input.aimY);
        this.network.sendInput(input);
      }
      this.lastInputSend = timestamp;
    }

    // Обновляем HUD
    if (this.gameState && window.ui) {
      window.ui.updateHUD(this.gameState, this.myPlayerId, this.gameMode);
    }
  }

  // ============================================
  // РЕНДЕРИНГ
  // ============================================
  render(timestamp) {
    if (!this.gameState) {
      // Рисуем заглушку пока нет данных
      const ctx = this.renderer.ctx;
      ctx.fillStyle = '#1a3a1a';
      ctx.fillRect(0, 0, this.renderer.canvas.width, this.renderer.canvas.height);
      return;
    }

    // Интерполируем состояние игры между тиками
    const timeSinceState = Date.now() - this.lastStateTime;
    const tickDuration = 1000 / 20; // 50ms
    const alpha = Math.min(1, timeSinceState / tickDuration);

    // Рисуем интерполированное состояние
    const interpolatedState = this.getInterpolatedState(alpha);
    this.renderer.render(interpolatedState, this.myPlayerId, this.gameMode);
  }

  // Получение интерполированного состояния
  getInterpolatedState(alpha) {
    if (!this.gameState) return null;

    // Интерполируем позиции игроков
    const players = (this.gameState.players || []).map(player => {
      const interp = this.playerStates.get(player.id);
      if (interp && interp.prev && interp.curr) {
        return {
          ...player,
          x: interp.prev.x + (interp.curr.x - interp.prev.x) * alpha,
          y: interp.prev.y + (interp.curr.y - interp.prev.y) * alpha,
        };
      }
      return player;
    });

    return {
      ...this.gameState,
      players,
    };
  }

  // ============================================
  // УТИЛИТЫ
  // ============================================
  getMyPlayer() {
    if (!this.gameState || !this.gameState.players) return null;
    return this.gameState.players.find(p => p.id === this.myPlayerId);
  }

  setGameState(state) {
    this.prevGameState = this.gameState;
    this.gameState = state;
    this.lastStateTime = Date.now();
  }
}
