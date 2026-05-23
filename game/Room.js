// ============================================
// ЛОГИКА КОМНАТЫ / МАТЧА
// ============================================

const CONSTANTS = require('./constants.js');
const Player = require('./Player.js');
const Projectile = require('./Projectile.js');
const MAPS = require('./maps.js');

let roomIdCounter = 0;

class Room {
  constructor(mode) {
    this.id = ++roomIdCounter;
    this.mode = mode; // gem_grab или showdown
    this.state = 'waiting'; // waiting, playing, finished
    this.players = new Map(); // id -> Player
    this.projectiles = new Map(); // id -> Projectile
    this.gems = []; // кристаллы на карте
    this.powerups = []; // усиления на карте
    this.destructibleWalls = new Map(); // позиция -> hp

    // Выбираем карту
    this.map = mode === CONSTANTS.GAME_MODES.GEM_GRAB
      ? MAPS.gem_grab_map1
      : MAPS.showdown_map1;

    // Делаем глубокую копию тайлов для разрушаемых стен
    this.tiles = this.map.tiles.map(row => [...row]);

    // Счёт
    this.score = { A: 0, B: 0 };
    this.gemHoldTime = { A: 0, B: 0 };
    this.leadingTeam = null;

    // Время
    this.startTime = null;
    this.timeLeft = CONSTANTS.MATCH_DURATION;
    this.lastTickTime = null;

    // Таймеры
    this.gemSpawnTimer = 0;
    this.lastGemSpawn = 0;
    this.shrinkTimer = 0;
    this.shrinkZone = { x: 0, y: 0, radius: 850 }; // для Showdown

    // Результат
    this.winner = null;
    this.winnerTeam = null;

    // Ботовые AI состояния
    this.botStates = new Map();

    // Инициализируем разрушаемые стены
    this.initDestructibleWalls();

    console.log(`[Room ${this.id}] Создана комната: режим=${mode}`);
  }

  // Инициализация разрушаемых стен
  initDestructibleWalls() {
    for (let y = 0; y < this.tiles.length; y++) {
      for (let x = 0; x < this.tiles[y].length; x++) {
        if (this.tiles[y][x] === CONSTANTS.TILES.DESTRUCTIBLE) {
          this.destructibleWalls.set(`${x},${y}`, { hp: 2, x, y });
        }
      }
    }
  }

  // Добавление игрока в комнату
  addPlayer(socketId, playerData) {
    const playerCount = this.players.size;

    // Определяем команду
    let team = 'A';
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      const aCount = [...this.players.values()].filter(p => p.team === 'A').length;
      const bCount = [...this.players.values()].filter(p => p.team === 'B').length;
      team = aCount <= bCount ? 'A' : 'B';
    }

    // Получаем точку спавна
    const spawnPoint = this.getSpawnPoint(team, playerCount);

    const player = new Player({
      id: socketId,
      socketId: socketId,
      name: playerData.name || `Игрок ${playerCount + 1}`,
      brawlerType: playerData.brawlerType || 'shooter',
      team: team,
      x: spawnPoint.x,
      y: spawnPoint.y,
      isBot: false
    });

    this.players.set(socketId, player);
    console.log(`[Room ${this.id}] Игрок ${player.name} добавлен, команда ${team}`);
    return player;
  }

  // Добавление бота
  addBot(index) {
    const brawlerTypes = ['tank', 'shooter', 'sniper', 'healer'];
    const brawlerType = brawlerTypes[index % brawlerTypes.length];
    const botNames = ['Бот-Альфа', 'Бот-Бета', 'Бот-Гамма', 'Бот-Дельта', 'Бот-Зета', 'Бот-Омега'];
    const botId = `bot_${this.id}_${index}_${Date.now()}`;

    const playerCount = this.players.size;
    let team = 'A';
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      const aCount = [...this.players.values()].filter(p => p.team === 'A').length;
      const bCount = [...this.players.values()].filter(p => p.team === 'B').length;
      team = aCount <= bCount ? 'A' : 'B';
    }

    const spawnPoint = this.getSpawnPoint(team, playerCount);

    const bot = new Player({
      id: botId,
      socketId: null,
      name: botNames[index % botNames.length],
      brawlerType: brawlerType,
      team: team,
      x: spawnPoint.x,
      y: spawnPoint.y,
      isBot: true
    });

    this.players.set(botId, bot);
    this.botStates.set(botId, {
      targetX: spawnPoint.x,
      targetY: spawnPoint.y,
      wanderTimer: 0,
      attackCooldown: 0,
      state: 'wander' // wander, chase, flee
    });

    return bot;
  }

  // Получение точки спавна
  getSpawnPoint(team, index) {
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      const points = this.map.spawnPoints[team];
      return points[index % points.length];
    } else {
      const points = this.map.spawnPoints;
      const usedCount = this.players.size;
      return points[usedCount % points.length];
    }
  }

  // Удаление игрока
  removePlayer(socketId) {
    if (this.players.has(socketId)) {
      const player = this.players.get(socketId);
      // Сбрасываем кристаллы на карту
      if (player.gems > 0 && this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
        this.dropGems(player.x, player.y, player.gems);
      }
      this.players.delete(socketId);
      console.log(`[Room ${this.id}] Игрок ${player.name} покинул комнату`);
    }
  }

  // Обновление ввода игрока
  updatePlayerInput(socketId, input) {
    const player = this.players.get(socketId);
    if (player && player.alive) {
      player.lastInput = input;
    }
  }

  // Запуск матча
  start() {
    this.state = 'playing';
    this.startTime = Date.now();
    this.lastTickTime = Date.now();
    this.timeLeft = CONSTANTS.MATCH_DURATION;

    // Начальные кристаллы для Gem Grab
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      this.spawnGems(3);
    }

    // Начальные усиления для Showdown
    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN) {
      this.spawnPowerups(4);
    }

    console.log(`[Room ${this.id}] Матч начат!`);
  }

  // Главный игровой тик
  tick() {
    if (this.state !== 'playing') return null;

    const now = Date.now();
    const deltaTime = (now - this.lastTickTime) / 1000;
    this.lastTickTime = now;

    // Обновляем таймер
    this.timeLeft = Math.max(0, CONSTANTS.MATCH_DURATION - (now - this.startTime) / 1000);

    const events = [];

    // Обновляем ботов
    this.updateBots(deltaTime);

    // Обновляем игроков
    const newProjectiles = [];
    for (const [id, player] of this.players) {
      if (!player.alive) {
        // Проверяем нужен ли респавн (только Gem Grab)
        if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB && player.respawnTimer <= 0 && player.respawnTimer !== null) {
          this.respawnPlayer(player);
        }
        continue;
      }

      const projs = player.update(
        deltaTime,
        { tiles: this.tiles },
        [...this.players.values()],
        [],
        this.mode
      );
      newProjectiles.push(...projs);
    }

    // Добавляем новые снаряды
    for (const proj of newProjectiles) {
      this.projectiles.set(proj.id, proj);
    }

    // Обновляем снаряды
    const hitEvents = this.updateProjectiles(deltaTime);
    events.push(...hitEvents);

    // Проверяем подбор кристаллов
    const gemEvents = this.checkGemPickups();
    events.push(...gemEvents);

    // Проверяем подбор усилений
    const powerupEvents = this.checkPowerupPickups();
    events.push(...powerupEvents);

    // Спавн кристаллов
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      this.lastGemSpawn += deltaTime * 1000;
      if (this.lastGemSpawn >= CONSTANTS.GEM_SPAWN_INTERVAL && this.gems.length < CONSTANTS.GEM_MAX_COUNT) {
        this.spawnGems(1);
        this.lastGemSpawn = 0;
      }

      // Проверяем условие победы (удержание кристаллов)
      this.updateGemHoldTime(deltaTime, events);
    }

    // Showdown: зона сужения
    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN) {
      this.updateShrinkZone(deltaTime, events);
    }

    // Проверяем конец матча
    const endResult = this.checkEndCondition();
    if (endResult) {
      this.finish(endResult.winner, endResult.winnerTeam);
      events.push({ type: 'gameEnd', winner: endResult.winner, winnerTeam: endResult.winnerTeam });
    }

    return events;
  }

  // Обновление снарядов и коллизий
  updateProjectiles(deltaTime) {
    const events = [];

    for (const [id, proj] of this.projectiles) {
      if (!proj.active) {
        this.projectiles.delete(id);
        continue;
      }

      proj.update(deltaTime);

      if (!proj.active) {
        this.projectiles.delete(id);
        continue;
      }

      // Проверка коллизии со стенами
      if (!proj.piercesWalls) {
        const tileX = Math.floor(proj.x / CONSTANTS.TILE_SIZE);
        const tileY = Math.floor(proj.y / CONSTANTS.TILE_SIZE);

        if (tileY >= 0 && tileY < this.tiles.length &&
            tileX >= 0 && tileX < this.tiles[0].length) {
          const tile = this.tiles[tileY][tileX];

          if (tile === CONSTANTS.TILES.WALL || tile === CONSTANTS.TILES.WATER) {
            proj.deactivate();
            this.projectiles.delete(id);
            continue;
          }

          // Разрушаемые стены
          if (tile === CONSTANTS.TILES.DESTRUCTIBLE) {
            const wallKey = `${tileX},${tileY}`;
            if (this.destructibleWalls.has(wallKey)) {
              const wall = this.destructibleWalls.get(wallKey);
              wall.hp--;
              if (wall.hp <= 0) {
                this.tiles[tileY][tileX] = CONSTANTS.TILES.EMPTY;
                this.destructibleWalls.delete(wallKey);
                events.push({ type: 'wallDestroyed', tileX, tileY });
              }
            }
            proj.deactivate();
            this.projectiles.delete(id);
            continue;
          }
        }
      }

      // Проверка коллизии с игроками
      for (const [playerId, player] of this.players) {
        if (!player.alive) continue;
        if (proj.ownerId === playerId) continue; // не попадаем в себя

        // Для лечебных снарядов — только союзники
        if (proj.isHeal) {
          if (player.team !== proj.ownerTeam) continue;
          if (proj.checkCollision(player)) {
            const healAmount = proj.damage;
            player.heal(healAmount);
            proj.deactivate();
            this.projectiles.delete(id);
            events.push({ type: 'heal', targetId: playerId, amount: Math.round(healAmount) });
            break;
          }
        } else {
          // Не атакуем союзников
          if (player.team === proj.ownerTeam && this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) continue;

          if (proj.checkCollision(player)) {
            const damage = proj.damage;
            const died = player.takeDamage(damage, proj.ownerId);

            // Зарядка снайперского атакующего
            const attacker = this.players.get(proj.ownerId);
            if (attacker) {
              attacker.chargeSuper(1);
              attacker.damageDealt += damage;
            }

            // Отдача
            if (proj.knockback > 0) {
              const angle = Math.atan2(proj.vy, proj.vx);
              player.knockbackX = Math.cos(angle) * proj.knockback;
              player.knockbackY = Math.sin(angle) * proj.knockback;
            }

            events.push({
              type: 'hit',
              targetId: playerId,
              attackerId: proj.ownerId,
              damage: Math.round(damage),
              x: Math.round(proj.x),
              y: Math.round(proj.y)
            });

            if (died) {
              if (attacker) {
                attacker.kills++;
                attacker.chargeSuper(2);
              }

              // Кристаллы упавшего
              const droppedGems = Math.floor(player.gems / 2);
              if (droppedGems > 0) {
                this.dropGems(player.x, player.y, droppedGems);
              }
              player.gems = Math.ceil(player.gems / 2);

              events.push({
                type: 'kill',
                killerId: proj.ownerId,
                victimId: playerId,
                x: Math.round(player.x),
                y: Math.round(player.y)
              });
            }

            // Снаряд не ближнего боя деактивируется
            if (proj.type !== 'super') {
              proj.deactivate();
              this.projectiles.delete(id);
            }
            break;
          }
        }
      }
    }

    return events;
  }

  // Проверка подбора кристаллов
  checkGemPickups() {
    const events = [];
    if (this.mode !== CONSTANTS.GAME_MODES.GEM_GRAB) return events;

    for (let i = this.gems.length - 1; i >= 0; i--) {
      const gem = this.gems[i];
      for (const [id, player] of this.players) {
        if (!player.alive) continue;
        const dx = gem.x - player.x;
        const dy = gem.y - player.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < player.radius + CONSTANTS.GEM_RADIUS) {
          player.gems++;
          player.gemsCollected++;
          this.gems.splice(i, 1);
          events.push({ type: 'gemPickup', playerId: id, gems: player.gems, gemId: gem.id });
          break;
        }
      }
    }

    return events;
  }

  // Проверка подбора усилений
  checkPowerupPickups() {
    const events = [];

    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const powerup = this.powerups[i];
      for (const [id, player] of this.players) {
        if (!player.alive) continue;
        const dx = powerup.x - player.x;
        const dy = powerup.y - player.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < player.radius + 15) {
          if (powerup.type === 'powerCube') {
            player.applyPowerCube();
            events.push({ type: 'powerCube', playerId: id, cubes: player.powerCubes });
          } else if (powerup.type === 'health') {
            const healAmount = player.maxHp * CONSTANTS.POWERUP_HEAL_AMOUNT;
            player.heal(healAmount);
            events.push({ type: 'healthPickup', playerId: id });
          }
          this.powerups.splice(i, 1);
          break;
        }
      }
    }

    return events;
  }

  // Обновление времени удержания кристаллов (Gem Grab)
  updateGemHoldTime(deltaTime, events) {
    // Считаем кристаллы каждой команды
    let gemsA = 0, gemsB = 0;
    for (const player of this.players.values()) {
      if (player.team === 'A') gemsA += player.gems;
      else gemsB += player.gems;
    }

    this.score.A = gemsA;
    this.score.B = gemsB;

    // Проверяем удержание
    if (gemsA >= CONSTANTS.GEM_GRAB_TARGET) {
      this.gemHoldTime.A += deltaTime;
      this.leadingTeam = 'A';
      if (this.gemHoldTime.A >= CONSTANTS.GEM_GRAB_HOLD_TIME) {
        // Победа команды A
        this.finish(null, 'A');
        events.push({ type: 'gameEnd', winner: null, winnerTeam: 'A' });
      }
    } else {
      this.gemHoldTime.A = 0;
    }

    if (gemsB >= CONSTANTS.GEM_GRAB_TARGET) {
      this.gemHoldTime.B += deltaTime;
      this.leadingTeam = 'B';
      if (this.gemHoldTime.B >= CONSTANTS.GEM_GRAB_HOLD_TIME) {
        this.finish(null, 'B');
        events.push({ type: 'gameEnd', winner: null, winnerTeam: 'B' });
      }
    } else {
      this.gemHoldTime.B = 0;
    }
  }

  // Обновление зоны сужения (Showdown)
  updateShrinkZone(deltaTime, events) {
    const elapsed = CONSTANTS.MATCH_DURATION - this.timeLeft;
    if (elapsed > CONSTANTS.SHRINK_START) {
      this.shrinkZone.radius = Math.max(
        100,
        850 - (elapsed - CONSTANTS.SHRINK_START) * CONSTANTS.SHRINK_RATE
      );

      // Урон игрокам за пределами зоны
      const cx = 600, cy = 600;
      for (const [id, player] of this.players) {
        if (!player.alive) continue;
        const dx = player.x - cx;
        const dy = player.y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > this.shrinkZone.radius) {
          player.takeDamage(200 * deltaTime, 'zone');
          if (!player.alive) {
            const lostGems = Math.floor(player.gems / 2);
            if (lostGems > 0) this.dropGems(player.x, player.y, lostGems);
            events.push({ type: 'kill', killerId: 'zone', victimId: id, x: player.x, y: player.y });
          }
        }
      }
    }
  }

  // Спавн кристаллов
  spawnGems(count) {
    const center = this.map.gemSpawnCenter;
    const radius = this.map.gemSpawnRadius || 120;

    for (let i = 0; i < count; i++) {
      if (this.gems.length >= CONSTANTS.GEM_MAX_COUNT) break;

      let x, y, attempts = 0;
      do {
        const angle = Math.random() * Math.PI * 2;
        const r = Math.random() * radius;
        x = center.x + Math.cos(angle) * r;
        y = center.y + Math.sin(angle) * r;
        attempts++;
      } while (this.isTileBlocked(x, y) && attempts < 10);

      if (!this.isTileBlocked(x, y)) {
        this.gems.push({
          id: Date.now() + i,
          x: Math.round(x),
          y: Math.round(y)
        });
      }
    }
  }

  // Выброс кристаллов при смерти
  dropGems(x, y, count) {
    for (let i = 0; i < count; i++) {
      if (this.gems.length >= CONSTANTS.GEM_MAX_COUNT + 5) break;
      const angle = (i / count) * Math.PI * 2 + Math.random();
      const r = 20 + Math.random() * 30;
      this.gems.push({
        id: Date.now() + i,
        x: Math.round(x + Math.cos(angle) * r),
        y: Math.round(y + Math.sin(angle) * r)
      });
    }
  }

  // Спавн усилений
  spawnPowerups(count) {
    const types = ['powerCube', 'health'];
    for (let i = 0; i < count; i++) {
      let x, y, attempts = 0;
      do {
        x = 100 + Math.random() * (CONSTANTS.WORLD_WIDTH - 200);
        y = 100 + Math.random() * (CONSTANTS.WORLD_HEIGHT - 200);
        attempts++;
      } while (this.isTileBlocked(x, y) && attempts < 20);

      if (!this.isTileBlocked(x, y)) {
        this.powerups.push({
          id: Date.now() + i,
          x: Math.round(x),
          y: Math.round(y),
          type: types[i % types.length]
        });
      }
    }
  }

  // Проверка блокировки тайла
  isTileBlocked(x, y) {
    const tileX = Math.floor(x / CONSTANTS.TILE_SIZE);
    const tileY = Math.floor(y / CONSTANTS.TILE_SIZE);
    if (tileY < 0 || tileY >= this.tiles.length) return true;
    if (tileX < 0 || tileX >= this.tiles[0].length) return true;
    const tile = this.tiles[tileY][tileX];
    return tile === CONSTANTS.TILES.WALL || tile === CONSTANTS.TILES.WATER;
  }

  // Респавн игрока
  respawnPlayer(player) {
    const team = player.team;
    let spawnPoints;
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      spawnPoints = this.map.spawnPoints[team];
    } else {
      spawnPoints = this.map.spawnPoints;
    }
    const point = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];
    player.respawn(point.x + (Math.random() - 0.5) * 40, point.y + (Math.random() - 0.5) * 40);
  }

  // Обновление ботов
  updateBots(deltaTime) {
    for (const [id, player] of this.players) {
      if (!player.isBot) continue;
      if (!player.alive) continue;

      const botState = this.botStates.get(id);
      if (!botState) continue;

      this.updateBotAI(player, botState, deltaTime);
    }
  }

  // ИИ бота
  updateBotAI(bot, state, deltaTime) {
    const alivePlayers = [...this.players.values()].filter(p => p.alive && p.id !== bot.id);

    // Находим ближайшего врага
    let nearestEnemy = null;
    let minDist = Infinity;
    for (const p of alivePlayers) {
      if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB && p.team === bot.team) continue;
      const dx = p.x - bot.x;
      const dy = p.y - bot.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < minDist) {
        minDist = dist;
        nearestEnemy = p;
      }
    }

    // Блуждание или атака
    state.wanderTimer -= deltaTime;

    let targetX = state.targetX;
    let targetY = state.targetY;
    let shooting = false;
    let aimX = bot.x;
    let aimY = bot.y;

    if (nearestEnemy && minDist < 400) {
      // Преследование
      state.state = 'chase';
      targetX = nearestEnemy.x;
      targetY = nearestEnemy.y;
      aimX = nearestEnemy.x;
      aimY = nearestEnemy.y;

      // Атака если в зоне досягаемости
      if (minDist < bot.attackRange + 50) {
        shooting = true;
      }
    } else if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB && this.gems.length > 0) {
      // Идём к ближайшему кристаллу
      let nearestGem = null;
      let minGemDist = Infinity;
      for (const gem of this.gems) {
        const dx = gem.x - bot.x;
        const dy = gem.y - bot.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < minGemDist) {
          minGemDist = dist;
          nearestGem = gem;
        }
      }
      if (nearestGem) {
        targetX = nearestGem.x;
        targetY = nearestGem.y;
      }
    } else {
      // Блуждание
      if (state.wanderTimer <= 0) {
        state.wanderTimer = 2 + Math.random() * 3;
        const angle = Math.random() * Math.PI * 2;
        const r = 100 + Math.random() * 200;
        targetX = Math.max(50, Math.min(CONSTANTS.WORLD_WIDTH - 50, bot.x + Math.cos(angle) * r));
        targetY = Math.max(50, Math.min(CONSTANTS.WORLD_HEIGHT - 50, bot.y + Math.sin(angle) * r));
        state.targetX = targetX;
        state.targetY = targetY;
      }
    }

    // Применяем движение
    const dx = targetX - bot.x;
    const dy = targetY - bot.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    let moveX = 0, moveY = 0;
    if (dist > 20) {
      moveX = dx / dist;
      moveY = dy / dist;
    }

    bot.lastInput = {
      moveX,
      moveY,
      aimX: aimX,
      aimY: aimY,
      shooting,
      usingSuper: bot.superReady && nearestEnemy && minDist < 300
    };
  }

  // Проверка условий окончания матча
  checkEndCondition() {
    if (this.state !== 'playing') return null;

    // Таймаут
    if (this.timeLeft <= 0) {
      if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
        const winner = this.score.A > this.score.B ? 'A' : (this.score.B > this.score.A ? 'B' : null);
        return { winner: null, winnerTeam: winner };
      } else {
        // Showdown: побеждает выживший с наибольшим количеством убийств
        let best = null, bestKills = -1;
        for (const p of this.players.values()) {
          if (p.kills > bestKills) {
            bestKills = p.kills;
            best = p;
          }
        }
        return { winner: best ? best.id : null, winnerTeam: null };
      }
    }

    // Showdown: последний выживший
    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN) {
      const alive = [...this.players.values()].filter(p => p.alive);
      if (alive.length === 1 && this.players.size > 1) {
        return { winner: alive[0].id, winnerTeam: null };
      }
      if (alive.length === 0) {
        return { winner: null, winnerTeam: null };
      }
    }

    return null;
  }

  // Завершение матча
  finish(winner, winnerTeam) {
    if (this.state === 'finished') return;
    this.state = 'finished';
    this.winner = winner;
    this.winnerTeam = winnerTeam;
    console.log(`[Room ${this.id}] Матч завершён. Победитель: ${winner || winnerTeam || 'ничья'}`);
  }

  // Получение состояния для отправки клиентам
  getGameState(forPlayerId) {
    const players = [];
    for (const [id, player] of this.players) {
      const playerData = player.serialize();
      // Скрываем игроков в кустах от противников
      if (player.inBush && forPlayerId) {
        const viewer = this.players.get(forPlayerId);
        if (viewer && viewer.team !== player.team && viewer.id !== player.id) {
          continue; // Не отправляем данные о скрытом враге
        }
      }
      players.push(playerData);
    }

    const projectiles = [];
    for (const [id, proj] of this.projectiles) {
      if (proj.active) projectiles.push(proj.serialize());
    }

    return {
      roomId: this.id,
      mode: this.mode,
      state: this.state,
      players,
      projectiles,
      gems: this.gems,
      powerups: this.powerups,
      score: this.score,
      timeLeft: Math.round(this.timeLeft),
      gemHoldTime: this.gemHoldTime,
      shrinkZone: this.shrinkZone,
      mapName: this.map.name,
      tiles: this.tiles, // только при первой передаче
      winner: this.winner,
      winnerTeam: this.winnerTeam,
    };
  }

  // Количество игроков (без ботов)
  getRealPlayerCount() {
    return [...this.players.values()].filter(p => !p.isBot).length;
  }

  // Максимальное количество игроков для режима
  getMaxPlayers() {
    return this.mode === CONSTANTS.GAME_MODES.GEM_GRAB
      ? CONSTANTS.GEM_GRAB_PLAYERS
      : CONSTANTS.SHOWDOWN_PLAYERS;
  }

  // Полная ли комната
  isFull() {
    return this.players.size >= this.getMaxPlayers();
  }
}

module.exports = Room;
