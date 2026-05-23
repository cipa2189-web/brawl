// ============================================
// РЕНДЕРЕР — HTML5 Canvas
// ============================================

class Renderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas.getContext('2d');

    // Камера
    this.cameraX = 0;
    this.cameraY = 0;
    this.targetCameraX = 0;
    this.targetCameraY = 0;
    this.scale = 1;

    // Карта
    this.tiles = null;
    this.tileSize = CONSTANTS.TILE_SIZE;
    this.worldWidth = CONSTANTS.WORLD_WIDTH;
    this.worldHeight = CONSTANTS.WORLD_HEIGHT;

    // Эффекты
    this.particles = [];
    this.damageNumbers = [];
    this.hitFlashes = [];

    // Кешированный рендер карты
    this.mapCache = null;
    this.mapCacheDirty = true;

    // Тряска камеры
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeMagnitude = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  // Подстройка размера канваса
  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.updateScale();
    this.mapCacheDirty = true;
  }

  // Пересчёт масштаба (чтобы показать ~700px мира)
  updateScale() {
    const viewSize = 700;
    this.scale = Math.min(
      this.canvas.width / viewSize,
      this.canvas.height / viewSize
    );
  }

  // Установка тайлов карты
  setTiles(tiles) {
    this.tiles = tiles;
    this.mapCacheDirty = true;
    this.renderMapCache();
  }

  // Обновление части тайлов (разрушенные стены)
  updateTile(tileX, tileY, newType) {
    if (this.tiles) {
      this.tiles[tileY][tileX] = newType;
      this.mapCacheDirty = true;
    }
  }

  // Кеширование карты
  renderMapCache() {
    if (!this.tiles) return;

    const offscreen = document.createElement('canvas');
    offscreen.width = this.worldWidth;
    offscreen.height = this.worldHeight;
    const ctx = offscreen.getContext('2d');

    const ts = this.tileSize;

    // Фон карты (разные паттерны)
    ctx.fillStyle = '#3a7d44';
    ctx.fillRect(0, 0, this.worldWidth, this.worldHeight);

    // Лёгкий паттерн фона
    ctx.fillStyle = 'rgba(0,0,0,0.04)';
    for (let y = 0; y < this.tiles.length; y++) {
      for (let x = 0; x < this.tiles[y].length; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillRect(x * ts, y * ts, ts, ts);
        }
      }
    }

    // Тайлы
    for (let y = 0; y < this.tiles.length; y++) {
      for (let x = 0; x < this.tiles[y].length; x++) {
        const tile = this.tiles[y][x];
        if (tile === CONSTANTS.TILES.EMPTY) continue;

        const px = x * ts;
        const py = y * ts;

        this.drawTile(ctx, tile, px, py, ts);
      }
    }

    this.mapCache = offscreen;
    this.mapCacheDirty = false;
  }

  // Рисование одного тайла
  drawTile(ctx, tile, px, py, ts) {
    const colors = CONSTANTS.TILE_COLORS;
    const borders = CONSTANTS.TILE_BORDER_COLORS;

    switch (tile) {
      case CONSTANTS.TILES.WALL:
        // Градиент стены
        const grad = ctx.createLinearGradient(px, py, px + ts, py + ts);
        grad.addColorStop(0, '#5a5a6e');
        grad.addColorStop(1, '#3a3a4e');
        ctx.fillStyle = grad;
        ctx.fillRect(px, py, ts, ts);

        // Детали стены
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(px + 2, py + 2, ts - 4, 4);
        ctx.fillRect(px + 2, py + 2, 4, ts - 4);

        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(px + 2, py + ts - 6, ts - 4, 4);
        ctx.fillRect(px + ts - 6, py + 2, 4, ts - 4);

        // Обводка
        ctx.strokeStyle = '#2a2a3e';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
        break;

      case CONSTANTS.TILES.BUSH:
        // Кусты — полупрозрачные поверх фона
        ctx.fillStyle = 'rgba(20, 100, 20, 0.75)';
        ctx.fillRect(px, py, ts, ts);

        // Листья
        ctx.fillStyle = 'rgba(40, 150, 40, 0.6)';
        const leafSize = ts * 0.35;
        ctx.beginPath();
        ctx.ellipse(px + ts * 0.3, py + ts * 0.35, leafSize, leafSize * 0.7, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(px + ts * 0.7, py + ts * 0.3, leafSize, leafSize * 0.7, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(px + ts * 0.5, py + ts * 0.65, leafSize * 0.9, leafSize * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        break;

      case CONSTANTS.TILES.WATER:
        // Вода
        const wGrad = ctx.createLinearGradient(px, py, px, py + ts);
        wGrad.addColorStop(0, '#1a6298');
        wGrad.addColorStop(1, '#0d3d5e');
        ctx.fillStyle = wGrad;
        ctx.fillRect(px, py, ts, ts);

        // Блики воды
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(px + 4, py + 8, ts - 8, 3);
        ctx.fillRect(px + 8, py + 18, ts - 16, 2);
        ctx.fillRect(px + 3, py + 28, ts - 6, 2);
        break;

      case CONSTANTS.TILES.DESTRUCTIBLE:
        // Разрушаемая стена
        const dGrad = ctx.createLinearGradient(px, py, px + ts, py + ts);
        dGrad.addColorStop(0, '#a07820');
        dGrad.addColorStop(1, '#6d5208');
        ctx.fillStyle = dGrad;
        ctx.fillRect(px, py, ts, ts);

        // Трещины
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.3, py + ts * 0.2);
        ctx.lineTo(px + ts * 0.5, py + ts * 0.5);
        ctx.lineTo(px + ts * 0.7, py + ts * 0.8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.2, py + ts * 0.6);
        ctx.lineTo(px + ts * 0.5, py + ts * 0.5);
        ctx.stroke();

        ctx.strokeStyle = '#5a3d00';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
        break;
    }
  }

  // Главный метод рендеринга
  render(gameState, myPlayerId, gameMode) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    // Тряска камеры
    if (this.shakeMagnitude > 0.1) {
      this.shakeX = (Math.random() - 0.5) * this.shakeMagnitude;
      this.shakeY = (Math.random() - 0.5) * this.shakeMagnitude;
      this.shakeMagnitude *= 0.85;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeMagnitude = 0;
    }

    ctx.clearRect(0, 0, W, H);

    // Применяем трансформацию камеры
    ctx.save();
    ctx.translate(W / 2 + this.shakeX, H / 2 + this.shakeY);
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.cameraX - this.shakeX / this.scale, -this.cameraY - this.shakeY / this.scale);

    // Рисуем карту
    if (this.mapCacheDirty) this.renderMapCache();
    if (this.mapCache) {
      ctx.drawImage(this.mapCache, 0, 0);
    }

    // Зона сужения (Showdown)
    if ((gameMode === 'showdown' || gameMode === 'showdown_duo') && gameState.shrinkZone) {
      this.drawShrinkZone(ctx, gameState.shrinkZone);
    }

    // Усиления
    if (gameState.powerups) {
      for (const pu of gameState.powerups) {
        this.drawPowerup(ctx, pu);
      }
    }

    // Кристаллы
    if (gameState.gems) {
      for (const gem of gameState.gems) {
        this.drawGem(ctx, gem);
      }
    }

    // Снаряды (за игроками)
    if (gameState.projectiles) {
      for (const proj of gameState.projectiles) {
        this.drawProjectile(ctx, proj);
      }
    }

    // Игроки
    if (gameState.players) {
      for (const player of gameState.players) {
        // Пропускаем скрытых в кустах (от врагов) — сервер уже фильтрует
        this.drawPlayer(ctx, player, player.id === myPlayerId, gameMode);
      }
    }

    // Частицы
    this.updateAndDrawParticles(ctx);

    ctx.restore();

    // UI элементы (в экранных координатах)
    this.drawDamageNumbers();

    // Миникарта
    this.renderMinimap(gameState, myPlayerId);
  }

  // ============================================
  // РИСОВАНИЕ ИГРОКА
  // ============================================
  drawPlayer(ctx, player, isMe, gameMode) {
    const { x, y, radius, color, secondColor, hp, maxHp, angle, alive, inBush, brawlerType, team } = player;

    if (!alive) return;

    const alpha = inBush ? 0.4 : 1.0;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Тень
    ctx.save();
    ctx.globalAlpha = alpha * 0.3;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 5, radius * 0.9, radius * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Подсветка "моего" персонажа
    if (isMe) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 15;
    }

    // Основной круг тела
    const bodyGrad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius);
    bodyGrad.addColorStop(0, this.lightenColor(color, 40));
    bodyGrad.addColorStop(0.6, color);
    bodyGrad.addColorStop(1, secondColor || this.darkenColor(color, 30));

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Обводка
    ctx.strokeStyle = isMe ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = isMe ? 2.5 : 1.5;
    ctx.stroke();

    ctx.shadowBlur = 0;

    // Направление (небольшой «нос»)
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(radius * 0.5, 0, radius * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Глаза
    this.drawEyes(ctx, x, y, radius, angle);

    // Индикатор команды (маленький флажок)
    if (gameMode === 'gem_grab') {
      const teamColor = team === 'A' ? '#3498db' : '#e74c3c';
      ctx.fillStyle = teamColor;
      ctx.beginPath();
      ctx.arc(x, y - radius - 8, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Полоска HP над игроком
    this.drawHpBar(ctx, x, y, radius, hp, maxHp);

    // Никнейм
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `bold ${isMe ? 11 : 10}px 'Segoe UI', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    ctx.fillText(player.name.substring(0, 12), x, y - radius - 20);
    ctx.shadowBlur = 0;

    // Power cubes (Showdown)
    if (player.powerCubes > 0) {
      ctx.fillStyle = '#27ae60';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`+${player.powerCubes}`, x + radius + 6, y - radius);
    }

    ctx.restore();
  }

  // Глаза персонажа
  drawEyes(ctx, x, y, radius, angle) {
    const eyeOffset = radius * 0.35;
    const eyeR = radius * 0.22;
    const pupilR = eyeR * 0.55;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Левый глаз
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(radius * 0.2, -eyeOffset, eyeR, 0, Math.PI * 2);
    ctx.fill();

    // Правый глаз
    ctx.beginPath();
    ctx.arc(radius * 0.2, eyeOffset, eyeR, 0, Math.PI * 2);
    ctx.fill();

    // Зрачки
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath();
    ctx.arc(radius * 0.3, -eyeOffset, pupilR, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(radius * 0.3, eyeOffset, pupilR, 0, Math.PI * 2);
    ctx.fill();

    // Блики
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(radius * 0.25, -eyeOffset - pupilR * 0.3, pupilR * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(radius * 0.25, eyeOffset - pupilR * 0.3, pupilR * 0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Полоска HP
  drawHpBar(ctx, x, y, radius, hp, maxHp) {
    const barW = radius * 2.5;
    const barH = 5;
    const barX = x - barW / 2;
    const barY = y - radius - 12;
    const ratio = Math.max(0, hp / maxHp);

    // Фон
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(barX - 1, barY - 1, barW + 2, barH + 2, 3);
    ctx.fill();

    // Заполнение
    const hpColor = ratio > 0.6 ? '#27ae60' : (ratio > 0.3 ? '#f39c12' : '#e74c3c');
    ctx.fillStyle = hpColor;
    if (ratio > 0) {
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW * ratio, barH, 2);
      ctx.fill();
    }

    // Блик
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    if (ratio > 0) {
      ctx.fillRect(barX, barY, barW * ratio, barH / 2);
    }
  }

  // ============================================
  // РИСОВАНИЕ СНАРЯДОВ
  // ============================================
  drawProjectile(ctx, proj) {
    if (!proj.active) return;

    const { x, y, radius, color, type, brawlerType, isHeal, vx, vy } = proj;

    ctx.save();

    // Угол снаряда
    const angle = Math.atan2(vy, vx);

    if (type === 'melee') {
      // Ближний бой — дуга
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = color;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.7, angle - Math.PI / 3, angle + Math.PI / 3);
      ctx.stroke();
    } else if (type === 'super') {
      // Суперпуля — большая с свечением
      ctx.shadowColor = isHeal ? '#27ae60' : color;
      ctx.shadowBlur = 20;
      const superGrad = ctx.createRadialGradient(x, y, 0, x, y, radius * 2);
      superGrad.addColorStop(0, 'white');
      superGrad.addColorStop(0.4, isHeal ? '#2ecc71' : color);
      superGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = superGrad;
      ctx.beginPath();
      ctx.arc(x, y, radius * 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Обычный снаряд — вытянутый эллипс
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      if (isHeal) {
        // Лечащий снаряд — зелёный крест/звезда
        ctx.fillStyle = '#2ecc71';
        ctx.shadowColor = '#27ae60';
        ctx.shadowBlur = 10;
        const hw = radius * 2.5;
        const hh = radius * 0.9;
        ctx.beginPath();
        ctx.roundRect(-hw / 2, -hh / 2, hw, hh, hh / 2);
        ctx.fill();
      } else {
        const speed = Math.sqrt(vx * vx + vy * vy);
        const stretch = Math.min(3, 1 + speed / 800);
        const bW = radius * 2 * stretch;
        const bH = radius * 1.2;

        // Трейл снаряда
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(-bW / 2 * 1.5, 0, bW, bH * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Основной снаряд
        ctx.globalAlpha = 1;
        const bulletGrad = ctx.createRadialGradient(-bW * 0.1, 0, 0, 0, 0, bW / 2);
        bulletGrad.addColorStop(0, 'white');
        bulletGrad.addColorStop(0.4, color);
        bulletGrad.addColorStop(1, this.darkenColor(color, 30));
        ctx.fillStyle = bulletGrad;
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.ellipse(0, 0, bW / 2, bH / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  // ============================================
  // КРИСТАЛЛЫ
  // ============================================
  drawGem(ctx, gem) {
    const { x, y } = gem;
    const t = Date.now() / 1000;
    const bounce = Math.sin(t * 3 + gem.id) * 2;

    ctx.save();
    ctx.translate(x, y + bounce);

    // Свечение
    ctx.shadowColor = '#9b59b6';
    ctx.shadowBlur = 12;

    // Ромб кристалла
    const size = 10;
    ctx.fillStyle = '#9b59b6';
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.6, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.6, 0);
    ctx.closePath();
    ctx.fill();

    // Блик
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.3, -size * 0.2);
    ctx.lineTo(0, 0);
    ctx.lineTo(-size * 0.3, -size * 0.2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // ============================================
  // УСИЛЕНИЯ
  // ============================================
  drawPowerup(ctx, pu) {
    const { x, y, type } = pu;
    const t = Date.now() / 1000;
    const bounce = Math.sin(t * 2 + x) * 3;
    const scale = 0.9 + Math.sin(t * 3) * 0.1;

    ctx.save();
    ctx.translate(x, y + bounce);
    ctx.scale(scale, scale);

    if (type === 'powerCube') {
      // Power cube — зелёный куб
      ctx.fillStyle = '#27ae60';
      ctx.shadowColor = '#2ecc71';
      ctx.shadowBlur = 15;
      ctx.fillRect(-10, -10, 20, 20);
      ctx.fillStyle = '#2ecc71';
      ctx.fillRect(-8, -8, 16, 8);
      ctx.fillStyle = 'white';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowBlur = 0;
      ctx.fillText('▲', 0, 2);
    } else if (type === 'health') {
      // Аптечка — красный крест
      ctx.fillStyle = '#e74c3c';
      ctx.shadowColor = '#e74c3c';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'white';
      ctx.shadowBlur = 0;
      ctx.fillRect(-6, -2, 12, 4);
      ctx.fillRect(-2, -6, 4, 12);
    }

    ctx.restore();
  }

  // ============================================
  // ЗОНА СУЖЕНИЯ (SHOWDOWN)
  // ============================================
  drawShrinkZone(ctx, zone) {
    const { radius } = zone;
    const cx = 600, cy = 600;

    // Затемнение снаружи зоны
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(0, 0, this.worldWidth, this.worldHeight);

    // Вырезаем безопасную зону
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Граница зоны
    ctx.save();
    ctx.strokeStyle = '#e74c3c';
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.7 + Math.sin(Date.now() / 200) * 0.3;
    ctx.shadowColor = '#e74c3c';
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ============================================
  // ЧАСТИЦЫ
  // ============================================
  addParticles(x, y, color, count = 8, speed = 150) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = speed * (0.5 + Math.random());
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: 2 + Math.random() * 4,
        color,
        alpha: 1,
        lifetime: 0.4 + Math.random() * 0.4,
        elapsed: 0,
      });
    }
  }

  addDeathParticles(x, y, color) {
    this.addParticles(x, y, color, 16, 200);
    this.addParticles(x, y, 'white', 8, 120);
    this.shakeMagnitude = 10;
  }

  addHitParticles(x, y, color) {
    this.addParticles(x, y, color, 4, 80);
  }

  updateAndDrawParticles(ctx) {
    const dt = 1 / 60;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.elapsed += dt;
      if (p.elapsed >= p.lifetime) {
        this.particles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 150 * dt; // гравитация
      p.vx *= 0.95;
      p.alpha = 1 - (p.elapsed / p.lifetime);

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * (1 - p.elapsed / p.lifetime * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ============================================
  // ЧИСЛА УРОНА
  // ============================================
  addDamageNumber(worldX, worldY, damage, color = '#ff4444', isHeal = false) {
    this.damageNumbers.push({
      worldX, worldY,
      damage,
      color: isHeal ? '#2ecc71' : color,
      prefix: isHeal ? '+' : '-',
      elapsed: 0,
      lifetime: 1.0,
    });
  }

  drawDamageNumbers() {
    const dt = 1 / 60;
    const W = this.canvas.width;
    const H = this.canvas.height;

    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const d = this.damageNumbers[i];
      d.elapsed += dt;
      if (d.elapsed >= d.lifetime) {
        this.damageNumbers.splice(i, 1);
        continue;
      }

      // Переводим мировые координаты в экранные
      const screenX = (d.worldX - this.cameraX) * this.scale + W / 2;
      const screenY = (d.worldY - this.cameraY) * this.scale + H / 2 - d.elapsed * 60 * this.scale;

      const alpha = 1 - (d.elapsed / d.lifetime);
      const scale = 1 + (1 - alpha) * 0.5;

      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.translate(screenX, screenY);
      this.ctx.scale(scale, scale);
      this.ctx.fillStyle = d.color;
      this.ctx.font = `bold ${Math.round(14 * this.scale)}px 'Segoe UI', sans-serif`;
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.shadowColor = 'rgba(0,0,0,0.8)';
      this.ctx.shadowBlur = 4;
      this.ctx.fillText(`${d.prefix}${d.damage}`, 0, 0);
      this.ctx.restore();
    }
  }

  // ============================================
  // КАМЕРА
  // ============================================
  setCameraTarget(worldX, worldY) {
    this.targetCameraX = worldX;
    this.targetCameraY = worldY;
  }

  updateCamera() {
    // Плавная интерполяция камеры
    const lerpFactor = 0.12;
    this.cameraX += (this.targetCameraX - this.cameraX) * lerpFactor;
    this.cameraY += (this.targetCameraY - this.cameraY) * lerpFactor;
  }

  // ============================================
  // МИНИКАРТА
  // ============================================
  renderMinimap(gameState, myPlayerId) {
    if (!this.tiles) return;

    const mc = this.minimapCtx;
    const mW = this.minimapCanvas.width;
    const mH = this.minimapCanvas.height;
    const scaleX = mW / this.worldWidth;
    const scaleY = mH / this.worldHeight;

    mc.clearRect(0, 0, mW, mH);

    // Фон
    mc.fillStyle = '#2d7a2d';
    mc.fillRect(0, 0, mW, mH);

    // Тайлы
    const ts = this.tileSize;
    for (let y = 0; y < this.tiles.length; y++) {
      for (let x = 0; x < this.tiles[y].length; x++) {
        const tile = this.tiles[y][x];
        if (tile === CONSTANTS.TILES.EMPTY) continue;

        const colors = {
          [CONSTANTS.TILES.WALL]: '#4a4a5c',
          [CONSTANTS.TILES.BUSH]: '#1e7a1e',
          [CONSTANTS.TILES.WATER]: '#1a5276',
          [CONSTANTS.TILES.DESTRUCTIBLE]: '#7d6608',
        };

        mc.fillStyle = colors[tile] || '#444';
        mc.fillRect(
          x * ts * scaleX, y * ts * scaleY,
          ts * scaleX, ts * scaleY
        );
      }
    }

    // Игроки
    if (gameState.players) {
      for (const p of gameState.players) {
        if (!p.alive) continue;
        const px = p.x * scaleX;
        const py = p.y * scaleY;
        const pr = Math.max(2.5, p.radius * scaleX);

        mc.fillStyle = p.id === myPlayerId ? '#ffffff' :
          (p.team === 'A' ? '#3498db' : '#e74c3c');
        mc.beginPath();
        mc.arc(px, py, pr, 0, Math.PI * 2);
        mc.fill();

        if (p.id === myPlayerId) {
          mc.strokeStyle = 'rgba(255,255,255,0.8)';
          mc.lineWidth = 1;
          mc.stroke();
        }
      }
    }

    // Кристаллы
    if (gameState.gems) {
      mc.fillStyle = '#9b59b6';
      for (const gem of gameState.gems) {
        mc.beginPath();
        mc.arc(gem.x * scaleX, gem.y * scaleY, 2, 0, Math.PI * 2);
        mc.fill();
      }
    }

    // Зона сужения
    if (gameState.shrinkZone && (gameState.mode === 'showdown' || gameState.mode === 'showdown_duo')) {
      mc.strokeStyle = '#e74c3c';
      mc.lineWidth = 2;
      mc.beginPath();
      mc.arc(600 * scaleX, 600 * scaleY, gameState.shrinkZone.radius * scaleX, 0, Math.PI * 2);
      mc.stroke();
    }

    // Рамка миникарты
    mc.strokeStyle = 'rgba(255,255,255,0.3)';
    mc.lineWidth = 1;
    mc.strokeRect(0, 0, mW, mH);
  }

  // ============================================
  // УТИЛИТЫ
  // ============================================
  lightenColor(color, amount) {
    return this.adjustColor(color, amount);
  }

  darkenColor(color, amount) {
    return this.adjustColor(color, -amount);
  }

  adjustColor(color, amount) {
    try {
      const num = parseInt(color.replace('#', ''), 16);
      const r = Math.max(0, Math.min(255, (num >> 16) + amount));
      const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amount));
      const b = Math.max(0, Math.min(255, (num & 0xff) + amount));
      return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
    } catch (e) {
      return color;
    }
  }

  // Интерполяция состояния игрока (клиентское предсказание)
  interpolatePlayerState(prev, curr, alpha) {
    if (!prev) return curr;
    return {
      ...curr,
      x: prev.x + (curr.x - prev.x) * alpha,
      y: prev.y + (curr.y - prev.y) * alpha,
    };
  }
}
