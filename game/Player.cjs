// ============================================
// СЕРВЕРНЫЙ КЛАСС ИГРОКА
// ============================================

const CONSTANTS = require('./constants.cjs');
const Projectile = require('./Projectile.cjs');

class Player {
  constructor(options) {
    this.id = options.id;
    this.socketId = options.socketId;
    this.name = options.name || 'Игрок';
    this.brawlerType = options.brawlerType || 'shooter';
    this.team = options.team || 'A';
    this.isBot = options.isBot || false;

    const brawler = CONSTANTS.BRAWLERS[this.brawlerType];
    if (!brawler) throw new Error(`Неизвестный тип: ${this.brawlerType}`);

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

    this.x = options.x || 600;
    this.y = options.y || 600;
    this.angle = 0;

    this.alive = true;
    this.respawnTimer = 0;
    this.lastAttackTime = 0;
    this.lastSuperTime = 0;

    this.superCharge = 0;
    this.superMaxCharge = brawler.superCharge || 5;
    this.superReady = false;

    this.powerCubes = 0;
    this.damageMultiplier = 1;
    this.hpMultiplier = 1;

    this.kills = 0;
    this.deaths = 0;
    this.damageDealt = 0;
    this.gemsCollected = 0;
    this.gems = 0;

    this.vx = 0;
    this.vy = 0;
    this.lastInput = null;

    this.inBush = false;
    this.knockbackX = 0;
    this.knockbackY = 0;
  }

  update(deltaTime, map, players, projectilesArray, gameMode) {
    if (!this.alive) {
      if (this.respawnTimer > 0) {
        this.respawnTimer -= deltaTime * 1000;
        if (this.respawnTimer <= 0) this.respawnTimer = 0;
      }
      return [];
    }

    const newProjectiles = [];

    if (this.lastInput) {
      const input = this.lastInput;
      let moveX = input.moveX || 0;
      let moveY = input.moveY || 0;

      const moveMag = Math.sqrt(moveX * moveX + moveY * moveY);
      if (moveMag > 1) {
        moveX /= moveMag;
        moveY /= moveMag;
      }

      this.vx = moveX * this.speed;
      this.vy = moveY * this.speed;

      if (input.aimX !== undefined && input.aimY !== undefined) {
        const aimDx = input.aimX - this.x;
        const aimDy = input.aimY - this.y;
        if (Math.sqrt(aimDx * aimDx + aimDy * aimDy) > 5) {
          this.angle = Math.atan2(aimDy, aimDx);
        }
      }

      const now = Date.now();
      if (input.shooting && now - this.lastAttackTime >= this.attackCooldown) {
        const projectiles = this.attack(input.aimX, input.aimY, players, gameMode);
        newProjectiles.push(...projectiles);
        this.lastAttackTime = now;
      }

      if (input.usingSuper && this.superReady && now - this.lastSuperTime >= 1000) {
        const superProjectiles = this.useSuper(input.aimX, input.aimY, players, map);
        newProjectiles.push(...superProjectiles);
        this.superCharge = 0;
        this.superReady = false;
        this.lastSuperTime = now;
      }
    }

    // Отдача
    this.vx += this.knockbackX;
    this.vy += this.knockbackY;
    this.knockbackX *= 0.85;
    this.knockbackY *= 0.85;
    if (Math.abs(this.knockbackX) < 0.5) this.knockbackX = 0;
    if (Math.abs(this.knockbackY) < 0.5) this.knockbackY = 0;

    this.move(deltaTime, map);
    this.inBush = this.checkInBush(map);

    return newProjectiles;
  }

  move(deltaTime, map) {
    const newX = this.x + this.vx * deltaTime;
    const newY = this.y + this.vy * deltaTime;
    const ts = CONSTANTS.TILE_SIZE;

    if (!this.isCollidingWithMap(newX, this.y, map, ts)) {
      this.x = newX;
    }
    if (!this.isCollidingWithMap(this.x, newY, map, ts)) {
      this.y = newY;
    }

    this.x = Math.max(this.radius, Math.min(CONSTANTS.WORLD_WIDTH - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(CONSTANTS.WORLD_HEIGHT - this.radius, this.y));
  }

  isCollidingWithMap(x, y, map, ts) {
    if (!map || !map.tiles) return false;
    const pts = [
      { x: x - this.radius + 2, y: y - this.radius + 2 },
      { x: x + this.radius - 2, y: y - this.radius + 2 },
      { x: x - this.radius + 2, y: y + this.radius - 2 },
      { x: x + this.radius - 2, y: y + this.radius - 2 },
    ];
    for (const pt of pts) {
      const tx = Math.floor(pt.x / ts);
      const ty = Math.floor(pt.y / ts);
      if (ty < 0 || ty >= map.tiles.length) return true;
      if (tx < 0 || tx >= map.tiles[0].length) return true;
      const tile = map.tiles[ty][tx];
      if (tile === CONSTANTS.TILES.WALL || tile === CONSTANTS.TILES.WATER) return true;
    }
    return false;
  }

  checkInBush(map) {
    if (!map || !map.tiles) return false;
    const tx = Math.floor(this.x / CONSTANTS.TILE_SIZE);
    const ty = Math.floor(this.y / CONSTANTS.TILE_SIZE);
    if (ty < 0 || ty >= map.tiles.length) return false;
    if (tx < 0 || tx >= map.tiles[0].length) return false;
    return map.tiles[ty][tx] === CONSTANTS.TILES.BUSH;
  }

  attack(aimX, aimY, players, gameMode) {
    const projectiles = [];
    const dx = (aimX || this.x + 100) - this.x;
    const dy = (aimY || this.y) - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angle = dist > 5 ? Math.atan2(dy, dx) : this.angle;

    switch (this.attackType) {
      case 'melee':
        projectiles.push(new Projectile({
          ownerId: this.id,
          ownerTeam: this.team,
          x: this.x + Math.cos(angle) * 40,
          y: this.y + Math.sin(angle) * 40,
          vx: 0, vy: 0,
          damage: this.attackDamage * this.damageMultiplier,
          radius: 50,
          type: 'melee',
          lifetime: 150,
          color: this.color,
          brawlerType: this.brawlerType,
          isHeal: false
        }));
        this.chargeSuper(1);
        break;

      case 'spread':
        for (let i = 0; i < this.bulletCount; i++) {
          const off = (i - Math.floor(this.bulletCount / 2)) * this.spreadAngle;
          const ba = angle + off;
          projectiles.push(new Projectile({
            ownerId: this.id, ownerTeam: this.team,
            x: this.x + Math.cos(ba) * (this.radius + 5),
            y: this.y + Math.sin(ba) * (this.radius + 5),
            vx: Math.cos(ba) * this.bulletSpeed,
            vy: Math.sin(ba) * this.bulletSpeed,
            damage: this.attackDamage * this.damageMultiplier,
            radius: CONSTANTS.BULLET_RADIUS,
            type: 'bullet',
            lifetime: (this.attackRange / this.bulletSpeed) * 1000,
            color: this.color, brawlerType: this.brawlerType, isHeal: false
          }));
        }
        break;

      case 'single':
        projectiles.push(new Projectile({
          ownerId: this.id, ownerTeam: this.team,
          x: this.x + Math.cos(angle) * (this.radius + 5),
          y: this.y + Math.sin(angle) * (this.radius + 5),
          vx: Math.cos(angle) * this.bulletSpeed,
          vy: Math.sin(angle) * this.bulletSpeed,
          damage: this.attackDamage * this.damageMultiplier,
          radius: CONSTANTS.BULLET_RADIUS - 1,
          type: 'bullet',
          lifetime: (this.attackRange / this.bulletSpeed) * 1000,
          color: this.color, brawlerType: this.brawlerType, isHeal: false
        }));
        break;

      case 'heal':
        projectiles.push(new Projectile({
          ownerId: this.id, ownerTeam: this.team,
          x: this.x + Math.cos(angle) * (this.radius + 5),
          y: this.y + Math.sin(angle) * (this.radius + 5),
          vx: Math.cos(angle) * this.bulletSpeed,
          vy: Math.sin(angle) * this.bulletSpeed,
          damage: this.attackDamage * this.damageMultiplier,
          radius: CONSTANTS.BULLET_RADIUS + 2,
          type: 'heal',
          lifetime: (this.attackRange / this.bulletSpeed) * 1000,
          color: this.color, brawlerType: this.brawlerType, isHeal: true
        }));
        break;
    }

    return projectiles;
  }

  useSuper(aimX, aimY, players, map) {
    const projectiles = [];
    const dx = (aimX || this.x + 100) - this.x;
    const dy = (aimY || this.y) - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angle = dist > 5 ? Math.atan2(dy, dx) : this.angle;

    switch (this.brawlerType) {
      case 'tank':
        this.knockbackX = Math.cos(angle) * 400;
        this.knockbackY = Math.sin(angle) * 400;
        projectiles.push(new Projectile({
          ownerId: this.id, ownerTeam: this.team,
          x: this.x + Math.cos(angle) * 60,
          y: this.y + Math.sin(angle) * 60,
          vx: Math.cos(angle) * 300, vy: Math.sin(angle) * 300,
          damage: 800, radius: 60, type: 'super', lifetime: 500,
          color: this.color, brawlerType: this.brawlerType,
          isHeal: false, knockback: 200
        }));
        break;

      case 'shooter':
        projectiles.push(new Projectile({
          ownerId: this.id, ownerTeam: this.team,
          x: this.x + Math.cos(angle) * (this.radius + 5),
          y: this.y + Math.sin(angle) * (this.radius + 5),
          vx: Math.cos(angle) * 700, vy: Math.sin(angle) * 700,
          damage: 1000, radius: CONSTANTS.BULLET_RADIUS * 2,
          type: 'super', lifetime: 1500,
          color: '#00ffff', brawlerType: this.brawlerType,
          isHeal: false, knockback: 300
        }));
        break;

      case 'sniper':
        projectiles.push(new Projectile({
          ownerId: this.id, ownerTeam: this.team,
          x: this.x + Math.cos(angle) * (this.radius + 5),
          y: this.y + Math.sin(angle) * (this.radius + 5),
          vx: Math.cos(angle) * 1200, vy: Math.sin(angle) * 1200,
          damage: 1800, radius: CONSTANTS.BULLET_RADIUS,
          type: 'super', lifetime: 2000,
          color: '#00ff88', brawlerType: this.brawlerType,
          isHeal: false, piercesWalls: true
        }));
        break;

      case 'healer':
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          projectiles.push(new Projectile({
            ownerId: this.id, ownerTeam: this.team,
            x: this.x, y: this.y,
            vx: Math.cos(a) * 200, vy: Math.sin(a) * 200,
            damage: 600, radius: CONSTANTS.BULLET_RADIUS + 3,
            type: 'super', lifetime: 1500,
            color: '#ffff00', brawlerType: this.brawlerType, isHeal: true
          }));
        }
        break;
    }

    return projectiles;
  }

  takeDamage(damage, attackerId) {
    if (!this.alive) return false;
    this.hp -= damage;
    this.chargeSuper(0.5);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
      return true;
    }
    return false;
  }

  heal(amount) {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp * this.hpMultiplier, this.hp + amount);
  }

  die() {
    this.alive = false;
    this.deaths++;
    this.respawnTimer = CONSTANTS.RESPAWN_TIME;
    const lostGems = Math.floor(this.gems / 2);
    this.gems -= lostGems;
    return lostGems;
  }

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

  chargeSuper(amount) {
    if (this.superReady) return;
    this.superCharge = Math.min(this.superMaxCharge, this.superCharge + amount);
    if (this.superCharge >= this.superMaxCharge) {
      this.superReady = true;
    }
  }

  applyPowerCube() {
    this.powerCubes++;
    this.damageMultiplier = 1 + this.powerCubes * CONSTANTS.POWERUP_DAMAGE_BOOST;
    this.hpMultiplier = 1 + this.powerCubes * CONSTANTS.POWERUP_HP_BOOST;
    const newMaxHp = CONSTANTS.BRAWLERS[this.brawlerType].hp * this.hpMultiplier;
    const hpRatio = this.hp / this.maxHp;
    this.maxHp = newMaxHp;
    this.hp = newMaxHp * hpRatio;
  }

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
