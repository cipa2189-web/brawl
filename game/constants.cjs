// ============================================
// КОНСТАНТЫ И БАЛАНС ИГРЫ
// ============================================

const CONSTANTS = {
  WORLD_WIDTH: 1200,
  WORLD_HEIGHT: 1200,
  TILE_SIZE: 40,
  SERVER_TICK_RATE: 20,

  GAME_MODES: {
    GEM_GRAB: 'gem_grab',
    SHOWDOWN: 'showdown',
    SHOWDOWN_DUO: 'showdown_duo'
  },

  TILES: {
    EMPTY: 0,
    WALL: 1,
    BUSH: 2,
    WATER: 3,
    DESTRUCTIBLE: 4
  },

  BRAWLERS: {
    tank: {
      id: 'tank',
      name: 'Танк',
      hp: 5000,
      speed: 140,
      color: '#e74c3c',
      secondColor: '#c0392b',
      radius: 18,
      attackDamage: 400,
      attackRange: 80,
      attackAngle: Math.PI / 2,
      attackCooldown: 800,
      attackType: 'melee',
      bulletSpeed: 300,
      bulletCount: 1,
      spreadAngle: 0,
      superCharge: 5,
      description: 'Высокий HP, ближний бой'
    },
    shooter: {
      id: 'shooter',
      name: 'Стрелок',
      hp: 3000,
      speed: 180,
      color: '#3498db',
      secondColor: '#2980b9',
      radius: 15,
      attackDamage: 300,
      attackRange: 400,
      attackCooldown: 1200,
      attackType: 'spread',
      bulletSpeed: 500,
      bulletCount: 3,
      spreadAngle: Math.PI / 8,
      superCharge: 5,
      description: 'Три пули веером'
    },
    sniper: {
      id: 'sniper',
      name: 'Снайпер',
      hp: 2400,
      speed: 180,
      color: '#27ae60',
      secondColor: '#229954',
      radius: 15,
      attackDamage: 1200,
      attackRange: 700,
      attackCooldown: 2000,
      attackType: 'single',
      bulletSpeed: 900,
      bulletCount: 1,
      spreadAngle: 0,
      superCharge: 5,
      description: 'Мощный дальний выстрел'
    },
    healer: {
      id: 'healer',
      name: 'Целитель',
      hp: 2800,
      speed: 220,
      color: '#f39c12',
      secondColor: '#d68910',
      radius: 15,
      attackDamage: 200,
      attackRange: 350,
      attackCooldown: 600,
      attackType: 'heal',
      bulletSpeed: 400,
      bulletCount: 1,
      spreadAngle: 0,
      superCharge: 5,
      description: 'Лечит союзников'
    }
  },

  MATCH_DURATION: 180,
  GEM_GRAB_TARGET: 10,
  GEM_GRAB_HOLD_TIME: 15,
  SHOWDOWN_PLAYERS: 6,
  SHOWDOWN_DUO_PLAYERS: 6,
  DUO_TEAM_SIZE: 2,
  GEM_GRAB_PLAYERS: 6,
  RESPAWN_TIME: 3000,

  BULLET_RADIUS: 6,
  BULLET_LIFETIME: 2000,

  POWERUP_HEAL_AMOUNT: 0.3,
  POWERUP_DAMAGE_BOOST: 0.1,
  POWERUP_HP_BOOST: 0.1,

  GEM_RADIUS: 10,
  GEM_SPAWN_INTERVAL: 5000,
  GEM_MAX_COUNT: 7,

  SHRINK_START: 60,
  SHRINK_RATE: 1.5,

  MAX_PLAYERS_PER_ROOM: 6,
  MIN_PLAYERS_TO_START: 1,
  BOT_FILL_DELAY: 3000,
};

module.exports = CONSTANTS;
