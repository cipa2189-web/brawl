// ============================================
// КОНСТАНТЫ КЛИЕНТА (зеркало server-side)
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
      attackCooldown: 800,
      attackType: 'melee',
      description: 'Высокий HP, ближний бой',
      superDesc: 'Рывок с уроном',
      hpStars: 5,
      dmgStars: 3,
      speedStars: 1,
      emoji: '🛡️'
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
      description: 'Три пули веером',
      superDesc: 'Мощный выстрел',
      hpStars: 3,
      dmgStars: 3,
      speedStars: 3,
      emoji: '🔫'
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
      description: 'Мощный дальний выстрел',
      superDesc: 'Пуля сквозь стены',
      hpStars: 2,
      dmgStars: 5,
      speedStars: 3,
      emoji: '🎯'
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
      description: 'Лечит союзников',
      superDesc: 'Зона исцеления',
      hpStars: 3,
      dmgStars: 1,
      speedStars: 5,
      emoji: '💊'
    }
  },

  GEM_GRAB_TARGET: 10,
  RESPAWN_TIME: 3000,
  BULLET_RADIUS: 6,
  SHRINK_START: 60,

  TILE_COLORS: {
    0: null,           // пусто (рисуется фоном)
    1: '#4a4a5c',     // стена
    2: '#2d7a2d',     // куст
    3: '#1a5276',     // вода
    4: '#7d6608'      // разрушаемая стена
  },

  TILE_BORDER_COLORS: {
    1: '#3a3a4c',
    2: '#1e5f1e',
    3: '#1a4060',
    4: '#6d5a07'
  }
};
