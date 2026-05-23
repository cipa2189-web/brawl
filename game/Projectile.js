// ============================================
// СЕРВЕРНЫЙ КЛАСС СНАРЯДА
// ============================================

const CONSTANTS = require('./constants.js');

let projectileIdCounter = 0;

class Projectile {
  constructor(options) {
    this.id = ++projectileIdCounter;
    this.ownerId = options.ownerId;
    this.ownerTeam = options.ownerTeam;
    this.x = options.x;
    this.y = options.y;
    this.vx = options.vx; // скорость по X
    this.vy = options.vy; // скорость по Y
    this.damage = options.damage;
    this.radius = options.radius || CONSTANTS.BULLET_RADIUS;
    this.type = options.type || 'bullet'; // bullet, heal
    this.isHeal = options.isHeal || false;
    this.piercesWalls = options.piercesWalls || false;
    this.knockback = options.knockback || 0;
    this.lifetime = options.lifetime || CONSTANTS.BULLET_LIFETIME;
    this.createdAt = Date.now();
    this.active = true;
    this.color = options.color || '#ffffff';
    this.brawlerType = options.brawlerType || 'shooter';
  }

  // Обновление позиции снаряда
  update(deltaTime) {
    if (!this.active) return;

    // Проверка времени жизни
    if (Date.now() - this.createdAt > this.lifetime) {
      this.active = false;
      return;
    }

    // Движение
    this.x += this.vx * deltaTime;
    this.y += this.vy * deltaTime;
  }

  // Проверка коллизии с другим объектом (круговой хитбокс)
  checkCollision(other) {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    return dist < this.radius + other.radius;
  }

  // Проверка коллизии со стеной (тайл)
  checkWallCollision(tileType) {
    if (this.piercesWalls) return false;
    return tileType === CONSTANTS.TILES.WALL || tileType === CONSTANTS.TILES.WATER;
  }

  // Деактивация снаряда
  deactivate() {
    this.active = false;
  }

  // Сериализация для отправки клиенту
  serialize() {
    return {
      id: this.id,
      ownerId: this.ownerId,
      ownerTeam: this.ownerTeam,
      x: Math.round(this.x),
      y: Math.round(this.y),
      vx: Math.round(this.vx),
      vy: Math.round(this.vy),
      radius: this.radius,
      type: this.type,
      isHeal: this.isHeal,
      color: this.color,
      brawlerType: this.brawlerType,
      active: this.active
    };
  }
}

module.exports = Projectile;
