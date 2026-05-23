// ============================================
// МЕНЕДЖЕР ВВОДА — Джойстик + WASD + Мышь
// ============================================

class InputManager {
  constructor(canvas) {
    this.canvas = canvas;

    // Состояние ввода
    this.moveX = 0;
    this.moveY = 0;
    this.aimX = 0;
    this.aimY = 0;
    this.shooting = false;
    this.usingSuper = false;

    // Джойстик
    this.joystickBase = document.getElementById('joystick-base');
    this.joystickStick = document.getElementById('joystick-stick');
    this.joystickContainer = document.getElementById('joystick-container');

    this.joystickTouchId = null;
    this.joystickCenterX = 0;
    this.joystickCenterY = 0;
    this.joystickMaxRadius = 40;

    // Кнопки действий
    this.attackBtn = document.getElementById('attack-btn');
    this.superBtn = document.getElementById('super-btn');

    this.attackTouchId = null;
    this.superTouchId = null;

    // Камера (для пересчёта координат)
    this.cameraX = 0;
    this.cameraY = 0;
    this.scale = 1;

    // Клавиатура
    this.keys = {};

    // Мышь
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;

    // Айпад/десктоп режим
    this.isMobile = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

    this.init();
  }

  init() {
    // Предотвращаем скролл только во время матча, чтобы меню на телефоне было кликабельным.
    document.addEventListener('touchmove', (e) => {
      if (this.isGameScreenActive()) {
        e.preventDefault();
      }
    }, { passive: false });
    document.addEventListener('touchstart', (e) => {
      if (this.isGameScreenActive() && (e.target === document.body || e.target === document.documentElement)) {
        e.preventDefault();
      }
    }, { passive: false });

    // Предотвращение зума
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('gesturechange', (e) => e.preventDefault());

    if (this.isMobile) {
      this.initTouch();
    } else {
      this.initKeyboard();
      this.initMouse();
    }

    // В любом случае инициализируем кнопки
    this.initActionButtons();
  }

  // ============================================
  // ТАЧСКРИН УПРАВЛЕНИЕ
  // ============================================
  initTouch() {
    // Джойстик — тачи на левой части экрана
    document.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
    document.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    document.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
    document.addEventListener('touchcancel', (e) => this.onTouchEnd(e), { passive: false });
  }

  onTouchStart(e) {
    if (!this.isGameScreenActive()) return;
    e.preventDefault();

    for (const touch of e.changedTouches) {
      const x = touch.clientX;
      const y = touch.clientY;
      const screenW = window.innerWidth;
      const screenH = window.innerHeight;

      // Кнопка атаки
      if (this.isOverElement(this.attackBtn, x, y)) {
        this.attackTouchId = touch.identifier;
        this.shooting = true;
        this.attackBtn.classList.add('active');
        continue;
      }

      // Кнопка супера
      if (this.isOverElement(this.superBtn, x, y)) {
        this.superTouchId = touch.identifier;
        this.usingSuper = true;
        this.superBtn.classList.add('active');
        continue;
      }

      // Джойстик — левая треть экрана снизу
      if (x < screenW * 0.45 && y > screenH * 0.45) {
        if (this.joystickTouchId === null) {
          this.joystickTouchId = touch.identifier;
          this.joystickCenterX = x;
          this.joystickCenterY = y;

          // Перемещаем джойстик к точке касания
          const joyCont = this.joystickContainer;
          joyCont.style.left = (x - 65) + 'px';
          joyCont.style.bottom = 'auto';
          joyCont.style.top = (y - 65) + 'px';
        }
        continue;
      }

      // Правая часть — управление прицелом
      if (x > screenW * 0.45 && !this.isOverElement(this.attackBtn, x, y) && !this.isOverElement(this.superBtn, x, y)) {
        this.updateAimFromScreen(x, y);
      }
    }
  }

  onTouchMove(e) {
    if (!this.isGameScreenActive()) return;
    e.preventDefault();

    for (const touch of e.changedTouches) {
      const x = touch.clientX;
      const y = touch.clientY;

      // Джойстик
      if (touch.identifier === this.joystickTouchId) {
        const dx = x - this.joystickCenterX;
        const dy = y - this.joystickCenterY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const maxR = this.joystickMaxRadius;

        const clampedDx = dist > maxR ? (dx / dist) * maxR : dx;
        const clampedDy = dist > maxR ? (dy / dist) * maxR : dy;

        this.moveX = clampedDx / maxR;
        this.moveY = clampedDy / maxR;

        // Визуально перемещаем стик
        if (this.joystickStick) {
          this.joystickStick.style.transform = `translate(${clampedDx}px, ${clampedDy}px)`;
        }
        continue;
      }

      // Прицеливание правой рукой
      if (touch.identifier !== this.attackTouchId && touch.identifier !== this.superTouchId && touch.identifier !== this.joystickTouchId) {
        this.updateAimFromScreen(x, y);
        if (this.shooting) {
          // Продолжаем стрелять
        }
      }
    }
  }

  onTouchEnd(e) {
    for (const touch of e.changedTouches) {
      if (touch.identifier === this.joystickTouchId) {
        this.joystickTouchId = null;
        this.moveX = 0;
        this.moveY = 0;
        if (this.joystickStick) {
          this.joystickStick.style.transform = 'translate(0, 0)';
        }
        // Возвращаем джойстик на место
        const joyCont = this.joystickContainer;
        joyCont.style.removeProperty('left');
        joyCont.style.removeProperty('top');
        joyCont.style.bottom = '';
      }

      if (touch.identifier === this.attackTouchId) {
        this.attackTouchId = null;
        this.shooting = false;
        this.attackBtn.classList.remove('active');
      }

      if (touch.identifier === this.superTouchId) {
        this.superTouchId = null;
        this.usingSuper = false;
        this.superBtn.classList.remove('active');
      }
    }
  }

  // Обновление координат прицела из экранных координат
  updateAimFromScreen(screenX, screenY) {
    // Переводим в мировые координаты
    const worldX = (screenX / this.scale) + this.cameraX;
    const worldY = (screenY / this.scale) + this.cameraY;
    this.aimX = worldX;
    this.aimY = worldY;
  }

  // ============================================
  // КЛАВИАТУРА
  // ============================================
  initKeyboard() {
    document.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    });

    document.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  updateKeyboard() {
    let mx = 0, my = 0;

    if (this.keys['KeyW'] || this.keys['ArrowUp']) my -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) my += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) mx -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) mx += 1;

    // Нормализация диагонали
    const mag = Math.sqrt(mx * mx + my * my);
    if (mag > 0) {
      this.moveX = mx / mag;
      this.moveY = my / mag;
    } else {
      this.moveX = 0;
      this.moveY = 0;
    }

    // Атака — зажатая ЛКМ или Space
    this.shooting = this.mouseDown || this.keys['Space'];

    // Супер — E или Shift
    this.usingSuper = this.keys['KeyE'] || this.keys['ShiftLeft'] || this.keys['ShiftRight'];
  }

  // ============================================
  // МЫШЬ
  // ============================================
  initMouse() {
    const canvas = this.canvas;

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      this.updateAimFromScreen(screenX, screenY);
      this.mouseX = screenX;
      this.mouseY = screenY;
    });

    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouseDown = true;
        this.shooting = true;
      }
    });

    canvas.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseDown = false;
        this.shooting = false;
      }
    });

    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.usingSuper = true;
      setTimeout(() => { this.usingSuper = false; }, 100);
    });

    // Предотвращение выделения текста
    canvas.addEventListener('selectstart', (e) => e.preventDefault());
  }

  // ============================================
  // КНОПКИ ДЕЙСТВИЙ
  // ============================================
  initActionButtons() {
    // Атака — нажатие
    this.attackBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.shooting = true;
    });
    this.attackBtn.addEventListener('pointerup', (e) => {
      e.preventDefault();
      this.shooting = false;
    });
    this.attackBtn.addEventListener('pointerleave', () => {
      this.shooting = false;
    });

    // Супер — нажатие
    this.superBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.usingSuper = true;
    });
    this.superBtn.addEventListener('pointerup', (e) => {
      e.preventDefault();
      this.usingSuper = false;
    });
    this.superBtn.addEventListener('pointerleave', () => {
      this.usingSuper = false;
    });
  }

  // Обновление камеры (для пересчёта координат прицела)
  updateCamera(cameraX, cameraY, scale) {
    this.cameraX = cameraX;
    this.cameraY = cameraY;
    this.scale = scale;

    // Обновляем прицел с учётом текущей позиции мыши (десктоп)
    if (!this.isMobile) {
      this.updateAimFromScreen(this.mouseX, this.mouseY);
    }
  }

  // Получение текущего состояния ввода
  getInput() {
    if (!this.isMobile) {
      this.updateKeyboard();
    }

    return {
      moveX: parseFloat(this.moveX.toFixed(3)),
      moveY: parseFloat(this.moveY.toFixed(3)),
      aimX: Math.round(this.aimX),
      aimY: Math.round(this.aimY),
      shooting: this.shooting,
      usingSuper: this.usingSuper,
    };
  }

  // Проверка, находится ли точка над элементом
  isOverElement(el, x, y) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  // Проверка, активен ли именно игровой экран
  isGameScreenActive() {
    const gameScreen = document.getElementById('game-screen');
    return Boolean(gameScreen && !gameScreen.classList.contains('hidden'));
  }

  // Сброс ввода
  reset() {
    this.moveX = 0;
    this.moveY = 0;
    this.shooting = false;
    this.usingSuper = false;
    this.mouseDown = false;
    this.joystickTouchId = null;
    this.attackTouchId = null;
    this.superTouchId = null;
    if (this.joystickStick) {
      this.joystickStick.style.transform = 'translate(0, 0)';
    }
  }
}
