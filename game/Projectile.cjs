// ============================================
// СЕРВЕРНЫЙ КЛАСС СНАРЯДА
// ============================================

const CONSTANTS = require('./constants.cjs');

let projectileIdCounter = 0;

class Projectile {
  constructor(options) {
    this.id = ++projectileIdCounter;
    this.ownerId = options.ownerId;
    this.ownerTeam = options.ownerTeam;
    this.x = options.x;
    this.y = options.y;
    this.vx = options.vx;
    this.vy = options.vy;
    this.damage = options.damage;
    this.radius = options.radius || CONSTANTS.BULLET_RADIUS;
    this.type = options.type || 'bullet';
    this.isHeal = options.isHeal || false;
    this.piercesWalls = options.piercesWalls || false;
    this.knockback = options.knockback || 0;
    this.lifetime = options.lifetime || CONSTANTS.BULLET_LIFETIME;
    this.createdAt = Date.now();
    this.active = true;
    this.color = options.color || '#ffffff';
    this.brawlerType = options.brawlerType || 'shooter';
  }

  update(deltaTime) {
    if (!this.active) return;
    if (Date.now() - this.createdAt > this.lifetime) {
      this.active = false;
      return;
    }
    this.x += this.vx * deltaTime;
    this.y += this.vy * deltaTime;
  }

  checkCollision(other) {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    return Math.sqrt(dx * dx + dy * dy) < this.radius + other.radius;
  }

  deactivate() {
    this.active = false;
  }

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
