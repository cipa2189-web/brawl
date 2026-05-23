// ============================================
// КОНСТАНТЫ И БАЛАНС ИГРЫ
// ============================================

const CONSTANTS = {
  // Размер игрового мира
  WORLD_WIDTH: 1200,
  WORLD_HEIGHT: 1200,
  TILE_SIZE: 40,

  // Тикрейт сервера
  SERVER_TICK_RATE: 20, // FPS

  // Режимы игры
  GAME_MODES: {
    GEM_GRAB: 'gem_grab',
    SHOWDOWN: 'showdown'
  },

  // Типы тайлов
  TILES: {
    EMPTY: 0,
    WALL: 1,
    BUSH: 2,
    WATER: 3,
    DESTRUCTIBLE: 4
  },

  // Персонажи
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
      attackAngle: Math.PI / 2, // 90 градусов конус
      attackCooldown: 800,
      attackType: 'melee',
      superCharge: 5,
      superCooldown: 0,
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
      superCooldown: 0,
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
      superCharge: 5,
      superCooldown: 0,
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
      superCharge: 5,
      superCooldown: 0,
      description: 'Лечит союзников'
    }
  },

  // Настройки матча
  MATCH_DURATION: 180, // секунды
  GEM_GRAB_TARGET: 10, // кристаллов для победы
  GEM_GRAB_HOLD_TIME: 15, // секунд удержания
  SHOWDOWN_PLAYERS: 6,
  GEM_GRAB_PLAYERS: 6, // 3v3
  RESPAWN_TIME: 3000, // мс

  // Снаряды
  BULLET_RADIUS: 6,
  BULLET_LIFETIME: 2000, // мс

  // Усиления
  POWERUP_HEAL_AMOUNT: 0.3, // 30% HP
  POWERUP_DAMAGE_BOOST: 0.1, // 10% урона
  POWERUP_HP_BOOST: 0.1, // 10% HP

  // Кристаллы
  GEM_RADIUS: 10,
  GEM_SPAWN_INTERVAL: 5000, // мс
  GEM_MAX_COUNT: 7,

  // Зона в Showdown
  SHRINK_START: 60, // секунды до начала сужения
  SHRINK_RATE: 1.5, // единиц в секунду

  // Лимиты
  MAX_PLAYERS_PER_ROOM: 6,
  MIN_PLAYERS_TO_START: 2,
  BOT_FILL_DELAY: 5000, // мс ожидания перед заполнением ботами
};

// Экспорт для Node.js и браузера
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONSTANTS;
}
