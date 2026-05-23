// ============================================
// СЕРВЕРНЫЙ КЛАСС ИГРОКА
// ============================================

const CONSTANTS = require('./constants.js');
const Projectile = require('./Projectile.js');

class Player {
  constructor(options) {
    this.id = options.id;
    this.socketId = options.socketId;
    this.name = options.name || 'Игрок';
    this.brawlerType = options.brawlerType || 'shooter';
    this.team = options.team || 'A'; // A или B
    this.isBot = options.isBot || false;

    // Получаем характеристики персонажа
    const brawler = CONSTANTS.BRAWLERS[this.brawlerType];
    if (!brawler) throw new Error(`Неизвестный тип персонажа: ${this.brawlerType}`);

    // Базовые характеристики
    this.maxHp = brawler.hp;
    this.hp = brawler.hp;
    this.speed = brawler.speed;
    this.radius = brawler.radius;
    this.color = brawler.color;
    this.secondColor = brawler.secondColor;
    this.attackDamage = brawler.attackDamage;
    this.attackRange = brawler.attackRange;
    this.attackCooldown = brawler.attackCooldown;
    this.attackType = brawler.attackType;
    this.bulletSpeed = brawler.bulletSpeed || 500;
    this.attackAngle = brawler.attackAngle || 0;
    this.bulletCount = brawler.bulletCount || 1;
    this.spreadAngle = brawler.spreadAngle || 0;

    // Позиция
    this.x = options.x || 600;
    this.y = options.y || 600;
    this.angle = 0; // направление взгляда

    // Состояние
    this.alive = true;
    this.respawnTimer = 0;
    this.lastAttackTime = 0;
    this.lastSuperTime = 0;

    // Суперспособность
    this.superCharge = 0;
    this.superMaxCharge = brawler.superCharge || 5;
    this.superReady = false;

    // Усиления (Showdown)
    this.powerCubes = 0;
    this.damageMultiplier = 1;
    this.hpMultiplier = 1;

    // Статистика
    this.kills = 0;
    this.deaths = 0;
    this.damageDealt = 0;
    this.gemsCollected = 0;

    // Кристаллы (Gem Grab)
    this.gems = 0;

    // Скорость (ввод)
    this.vx = 0;
    this.vy = 0;

    // Последний ввод от клиента
    this.lastInput = null;

    // Эффекты
    this.inBush = false;
    this.knockbackX = 0;
    this.knockbackY = 0;
    this.knockbackDecay = 0.85;

    // Флаг видимости (для кустов)
    this.visibleToTeam = true;
  }

  // Обновление состояния игрока
  update(deltaTime, map, players, projectilesArray, gameMode) {
    if (!this.alive) {
      // Таймер респавна
      if (this.respawnTimer > 0) {
        this.respawnTimer -= deltaTime * 1000;
        if (this.respawnTimer <= 0) {
          this.respawnTimer = 0;
        }
      }
      return [];
    }

    const newProjectiles = [];

    // Применяем ввод
    if (this.lastInput) {
      const input = this.lastInput;

      // Движение
      let moveX = input.moveX || 0;
      let moveY = input.moveY || 0;

      // Нормализация
      const moveMag = Math.sqrt(moveX * moveX + moveY * moveY);
      if (moveMag > 1) {
        moveX /= moveMag;
        moveY /= moveMag;
      }

      // Применяем скорость
      const speed = this.speed;
      this.vx = moveX * speed;
      this.vy = moveY * speed;

      // Угол прицеливания
      if (input.aimX !== undefined && input.aimY !== undefined) {
        const aimDx = input.aimX - this.x;
        const aimDy = input.aimY - this.y;
        if (Math.sqrt(aimDx * aimDx + aimDy * aimDy) > 5) {
          this.angle = Math.atan2(aimDy, aimDx);
        }
      }

      // Атака
      const now = Date.now();
      if (input.shooting && now - this.lastAttackTime >= this.attackCooldown) {
        const projectiles = this.attack(input.aimX, input.aimY, players, gameMode);
        newProjectiles.push(...projectiles);
        this.lastAttackTime = now;
      }

      // Суперспособность
      if (input.usingSuper && this.superReady && now - this.lastSuperTime >= 1000) {
        const superProjectiles = this.useSuper(input.aimX, input.aimY, players, map);
        newProjectiles.push(...superProjectiles);
        this.superCharge = 0;
        this.superReady = false;
        this.lastSuperTime = now;
      }
    }

    // Применяем отдачу
    this.vx += this.knockbackX;
    this.vy += this.knockbackY;
    this.knockbackX *= this.knockbackDecay;
    this.knockbackY *= this.knockbackDecay;
    if (Math.abs(this.knockbackX) < 0.5) this.knockbackX = 0;
    if (Math.abs(this.knockbackY) < 0.5) this.knockbackY = 0;

    // Перемещение с проверкой коллизий
    this.move(deltaTime, map);

    // Проверяем нахождение в кустах
    this.inBush = this.checkInBush(map);

    return newProjectiles;
  }

  // Движение с коллизиями
  move(deltaTime, map) {
    const newX = this.x + this.vx * deltaTime;
    const newY = this.y + this.vy * deltaTime;
    const tileSize = CONSTANTS.TILE_SIZE;

    // Проверяем X
    if (!this.isCollidingWithMap(newX, this.y, map, tileSize)) {
      this.x = newX;
    }
    // Проверяем Y
    if (!this.isCollidingWithMap(this.x, newY, map, tileSize)) {
      this.y = newY;
    }

    // Ограничиваем границами мира
    this.x = Math.max(this.radius, Math.min(CONSTANTS.WORLD_WIDTH - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(CONSTANTS.WORLD_HEIGHT - this.radius, this.y));
  }

  // Проверка коллизии с картой
  isCollidingWithMap(x, y, map, tileSize) {
    if (!map || !map.tiles) return false;

    // Проверяем 4 точки вокруг игрока
    const points = [
      { x: x - this.radius + 2, y: y - this.radius + 2 },
      { x: x + this.radius - 2, y: y - this.radius + 2 },
      { x: x - this.radius + 2, y: y + this.radius - 2 },
      { x: x + this.radius - 2, y: y + this.radius - 2 },
    ];

    for (const pt of points) {
      const tileX = Math.floor(pt.x / tileSize);
      const tileY = Math.floor(pt.y / tileSize);

      if (tileY < 0 || tileY >= map.tiles.length) return true;
      if (tileX < 0 || tileX >= map.tiles[0].length) return true;

      const tile = map.tiles[tileY][tileX];
      if (tile === CONSTANTS.TILES.WALL || tile === CONSTANTS.TILES.WATER) {
        return true;
      }
    }
    return false;
  }

  // Проверка нахождения в кустах
  checkInBush(map) {
    if (!map || !map.tiles) return false;
    const tileX = Math.floor(this.x / CONSTANTS.TILE_SIZE);
    const tileY = Math.floor(this.y / CONSTANTS.TILE_SIZE);
    if (tileY < 0 || tileY >= map.tiles.length) return false;
    if (tileX < 0 || tileX >= map.tiles[0].length) return false;
    return map.tiles[tileY][tileX] === CONSTANTS.TILES.BUSH;
  }

  // Атака
  attack(aimX, aimY, players, gameMode) {
    const projectiles = [];
    const dx = aimX - this.x;
    const dy = aimY - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angle = dist > 5 ? Math.atan2(dy, dx) : this.angle;

    switch (this.attackType) {
      case 'melee':
        // Ближний бой — создаём фиктивный снаряд для хитбокса
        projectiles.push(new Projectile({
          ownerId: this.id,
          ownerTeam: this.team,
          x: this.x + Math.cos(angle) * 40,
          y: this.y + Math.sin(angle) * 40,
          vx: 0,
          vy: 0,
          damage: this.attackDamage * this.damageMultiplier,
          radius: 50,
          type: 'melee',
          lifetime: 150,
          color: this.color,
          brawlerType: this.brawlerType,
          isHeal: false
        }));
        // Заряжаем суперспособность
        this.chargeSuper(1);
        break;

      case 'spread':
        // 3 пули веером
        for (let i = 0; i < this.bulletCount; i++) {
          const spreadOffset = (i - Math.floor(this.bulletCount / 2)) * this.spreadAngle;
          const bulletAngle = angle + spreadOffset;
          projectiles.push(new Projectile({
            ownerId: this.id,
            ownerTeam: this.team,
            x: this.x + Math.cos(bulletAngle) * (this.radius + 5),
            y: this.y + Math.sin(bulletAngle) * (this.radius + 5),
            vx: Math.cos(bulletAngle) * this.bulletSpeed,
            vy: Math.sin(bulletAngle) * this.bulletSpeed,
            damage: this.attackDamage * this.damageMultiplier,
            radius: CONSTANTS.BULLET_RADIUS,
            type: 'bullet',
            lifetime: (this.attackRange / this.bulletSpeed) * 1000,
            color: this.color,
            brawlerType: this.brawlerType,
            isHeal: false
          }));
        }
        break;

      case 'single':
        // Одна быстрая пуля
        projectiles.push(new Projectile({
          ownerId: this.id,
          ownerTeam: this.team,
          x: this.x + Math.cos(angle) * (this.radius + 5),
          y: this.y + Math.sin(angle) * (this.radius + 5),
          vx: Math.cos(angle) * this.bulletSpeed,
          vy: Math.sin(angle) * this.bulletSpeed,
          damage: this.attackDamage * this.damageMultiplier,
          radius: CONSTANTS.BULLET_RADIUS - 1,
          type: 'bullet',
          lifetime: (this.attackRange / this.bulletSpeed) * 1000,
          color: this.color,
          brawlerType: this.brawlerType,
          isHeal: false
        }));
        break;

      case 'heal':
        // Лечащий снаряд
        projectiles.push(new Projectile({
          ownerId: this.id,
          ownerTeam: this.team,
          x: this.x + Math.cos(angle) * (this.radius + 5),
          y: this.y + Math.sin(angle) * (this.radius + 5),
          vx: Math.cos(angle) * this.bulletSpeed,
          vy: Math.sin(angle) * this.bulletSpeed,
          damage: this.attackDamage * this.damageMultiplier,
          radius: CONSTANTS.BULLET_RADIUS + 2,
          type: 'heal',
          lifetime: (this.attackRange / this.bulletSpeed) * 1000,
          color: this.color,
          brawlerType: this.brawlerType,
          isHeal: true
        }));
        break;
    }

    return projectiles;
  }

  // Суперспособность
  useSuper(aimX, aimY, players, map) {
    const projectiles = [];
    const dx = aimX - this.x;
    const dy = aimY - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angle = dist > 5 ? Math.atan2(dy, dx) : this.angle;

    switch (this.brawlerType) {
      case 'tank':
        // Рывок вперёд — даём импульс и создаём зону урона
        this.knockbackX = Math.cos(angle) * 400;
        this.knockbackY = Math.sin(angle) * 400;
        projectiles.push(new Projectile({
          ownerId: this.id,
          ownerTeam: this.team,
          x: this.x + Math.cos(angle) * 60,
          y: this.y + Math.sin(angle) * 60,
          vx: Math.cos(angle) * 300,
          vy: Math.sin(angle) * 300,
          damage: 800,
          radius: 60,
          type: 'super',
          lifetime: 500,
          color: this.color,
          brawlerType: this.brawlerType,
          isHeal: false,
          knockback: 200
        }));
        break;

      case 'shooter':
        // Мощный выстрел с отбрасыванием
        projectiles.push(new Projectile({
          ownerId: this.id,
          ownerTeam: this.team,
          x: this.x + Math.cos(angle) * (this.radius + 5),
          y: this.y + Math.sin(angle) * (this.radius + 5),
          vx: Math.cos(angle) * 700,
          vy: Math.sin(angle) * 700,
          damage: 1000,
          radius: CONSTANTS.BULLET_RADIUS * 2,
          type: 'super',
          lifetime: 1500,
          color: '#00ffff',
          brawlerType: this.brawlerType,
          isHeal: false,
          knockback: 300
        }));
        break;

      case 'sniper':
        // Выстрел сквозь стены
        projectiles.push(new Projectile({
          ownerId: this.id,
          ownerTeam: this.team,
          x: this.x + Math.cos(angle) * (this.radius + 5),
          y: this.y + Math.sin(angle) * (this.radius + 5),
          vx: Math.cos(angle) * 1200,
          vy: Math.sin(angle) * 1200,
          damage: 1800,
          radius: CONSTANTS.BULLET_RADIUS,
          type: 'super',
          lifetime: 2000,
          color: '#00ff88',
          brawlerType: this.brawlerType,
          isHeal: false,
          piercesWalls: true
        }));
        break;

      case 'healer':
        // Зона исцеления — несколько лечащих снарядов веером
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          projectiles.push(new Projectile({
            ownerId: this.id,
            ownerTeam: this.team,
            x: this.x,
            y: this.y,
            vx: Math.cos(a) * 200,
            vy: Math.sin(a) * 200,
            damage: 600,
            radius: CONSTANTS.BULLET_RADIUS + 3,
            type: 'super',
            lifetime: 1500,
            color: '#ffff00',
            brawlerType: this.brawlerType,
            isHeal: true
          }));
        }
        break;
    }

    return projectiles;
  }

  // Получение урона
  takeDamage(damage, attackerId) {
    if (!this.alive) return false;

    this.hp -= damage;
    this.chargeSuper(0.5); // заряжаем супер при получении урона

    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
      return true; // умер
    }
    return false;
  }

  // Получение лечения
  heal(amount) {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp * this.hpMultiplier, this.hp + amount);
  }

  // Смерть
  die() {
    this.alive = false;
    this.deaths++;
    this.respawnTimer = CONSTANTS.RESPAWN_TIME;
    // Теряем половину кристаллов
    const lostGems = Math.floor(this.gems / 2);
    this.gems -= lostGems;
    return lostGems;
  }

  // Респавн
  respawn(x, y) {
    this.alive = true;
    this.hp = this.maxHp * this.hpMultiplier;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.knockbackX = 0;
    this.knockbackY = 0;
    this.respawnTimer = 0;
  }

  // Зарядка суперспособности
  chargeSuper(amount) {
    if (this.superReady) return;
    this.superCharge = Math.min(this.superMaxCharge, this.superCharge + amount);
    if (this.superCharge >= this.superMaxCharge) {
      this.superReady = true;
    }
  }

  // Применение Power Cube (Showdown)
  applyPowerCube() {
    this.powerCubes++;
    this.damageMultiplier = 1 + this.powerCubes * CONSTANTS.POWERUP_DAMAGE_BOOST;
    this.hpMultiplier = 1 + this.powerCubes * CONSTANTS.POWERUP_HP_BOOST;
    // Увеличиваем максимальный HP
    const newMaxHp = CONSTANTS.BRAWLERS[this.brawlerType].hp * this.hpMultiplier;
    const hpRatio = this.hp / this.maxHp;
    this.maxHp = newMaxHp;
    this.hp = newMaxHp * hpRatio;
  }

  // Сериализация для отправки клиенту (полный)
  serialize() {
    return {
      id: this.id,
      name: this.name,
      brawlerType: this.brawlerType,
      team: this.team,
      isBot: this.isBot,
      x: Math.round(this.x),
      y: Math.round(this.y),
      angle: Math.round(this.angle * 100) / 100,
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      alive: this.alive,
      respawnTimer: Math.round(this.respawnTimer),
      color: this.color,
      secondColor: this.secondColor,
      radius: this.radius,
      superCharge: Math.round(this.superCharge * 100) / 100,
      superMaxCharge: this.superMaxCharge,
      superReady: this.superReady,
      gems: this.gems,
      powerCubes: this.powerCubes,
      inBush: this.inBush,
      kills: this.kills,
      deaths: this.deaths,
      damageDealt: this.damageDealt,
      gemsCollected: this.gemsCollected,
    };
  }
}

module.exports = Player;
