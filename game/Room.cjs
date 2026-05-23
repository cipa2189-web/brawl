// ============================================
// ЛОГИКА КОМНАТЫ / МАТЧА
// ============================================

const CONSTANTS = require('./constants.cjs');
const Player = require('./Player.cjs');
const Projectile = require('./Projectile.cjs');
const MAPS = require('./maps.cjs');

let roomIdCounter = 0;

class Room {
  constructor(mode) {
    this.id = ++roomIdCounter;
    this.mode = mode;
    this.state = 'waiting';
    this.players = new Map();
    this.projectiles = new Map();
    this.gems = [];
    this.powerups = [];
    this.destructibleWalls = new Map();

    this.map = mode === CONSTANTS.GAME_MODES.GEM_GRAB
      ? MAPS.gem_grab_map1
      : MAPS.showdown_map1;

    this.duoTeamOrder = ['D1', 'D2', 'D3'];

    this.tiles = this.map.tiles.map(row => [...row]);

    this.score = { A: 0, B: 0 };
    this.gemHoldTime = { A: 0, B: 0 };
    this.leadingTeam = null;

    this.startTime = null;
    this.timeLeft = CONSTANTS.MATCH_DURATION;
    this.lastTickTime = null;

    this.lastGemSpawn = 0;
    this.shrinkZone = { x: 600, y: 600, radius: 850 };

    this.winner = null;
    this.winnerTeam = null;

    this.botStates = new Map();

    this.initDestructibleWalls();
    console.log(`[Room ${this.id}] Создана: режим=${mode}`);
  }

  initDestructibleWalls() {
    for (let y = 0; y < this.tiles.length; y++) {
      for (let x = 0; x < this.tiles[y].length; x++) {
        if (this.tiles[y][x] === CONSTANTS.TILES.DESTRUCTIBLE) {
          this.destructibleWalls.set(`${x},${y}`, { hp: 2, x, y });
        }
      }
    }
  }

  getTeamSize(teamId) {
    return [...this.players.values()].filter(p => p.team === teamId).length;
  }

  pickTeamForMode(playerData) {
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      const aCount = this.getTeamSize('A');
      const bCount = this.getTeamSize('B');
      return aCount <= bCount ? 'A' : 'B';
    }

    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) {
      const normalizedParty = (playerData.partyCode || '').toUpperCase();

      // Если друг уже в лобби с таким кодом, присоединяем в его команду.
      if (normalizedParty) {
        const teammate = [...this.players.values()].find(
          p => p.partyCode === normalizedParty && this.getTeamSize(p.team) < CONSTANTS.DUO_TEAM_SIZE
        );
        if (teammate) return teammate.team;
      }

      // Иначе подбираем неполную команду.
      let bestTeam = this.duoTeamOrder[0];
      let bestSize = Number.MAX_SAFE_INTEGER;
      for (const teamId of this.duoTeamOrder) {
        const size = this.getTeamSize(teamId);
        if (size < bestSize && size < CONSTANTS.DUO_TEAM_SIZE) {
          bestTeam = teamId;
          bestSize = size;
        }
      }
      return bestTeam;
    }

    // FFA: отдельная команда на игрока, чтобы не было "союзников".
    return `solo_${playerData.id || 'x'}`;
  }

  addPlayer(socketId, playerData) {
    const team = this.pickTeamForMode({ ...playerData, id: socketId });

    const spawnPoint = this.getSpawnPoint(team, this.players.size);

    const player = new Player({
      id: socketId,
      socketId,
      name: playerData.name || `Игрок`,
      brawlerType: playerData.brawlerType || 'shooter',
      team,
      x: spawnPoint.x + (Math.random() - 0.5) * 20,
      y: spawnPoint.y + (Math.random() - 0.5) * 20,
      isBot: false
    });

    this.players.set(socketId, player);
    player.partyCode = (playerData.partyCode || '').toUpperCase();
    return player;
  }

  addBot(index) {
    const types = ['tank', 'shooter', 'sniper', 'healer'];
    const names = ['Бот-Альфа', 'Бот-Бета', 'Бот-Гамма', 'Бот-Дельта', 'Бот-Зета', 'Бот-Омега'];
    const botId = `bot_${this.id}_${index}`;

    const team = this.pickTeamForMode({ id: botId, partyCode: '' });

    const spawnPoint = this.getSpawnPoint(team, this.players.size);

    const bot = new Player({
      id: botId,
      socketId: null,
      name: names[index % names.length],
      brawlerType: types[index % types.length],
      team,
      x: spawnPoint.x + (Math.random() - 0.5) * 30,
      y: spawnPoint.y + (Math.random() - 0.5) * 30,
      isBot: true
    });

    this.players.set(botId, bot);
    bot.partyCode = '';
    this.botStates.set(botId, {
      targetX: spawnPoint.x,
      targetY: spawnPoint.y,
      wanderTimer: Math.random() * 3,
      state: 'wander'
    });

    return bot;
  }

  getSpawnPoint(team, index) {
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      const pts = this.map.spawnPoints[team];
      return pts[index % pts.length];
    } else {
      const pts = this.map.spawnPoints;
      return pts[this.players.size % pts.length];
    }
  }

  removePlayer(socketId) {
    const player = this.players.get(socketId);
    if (player) {
      if (player.gems > 0 && this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
        this.dropGems(player.x, player.y, player.gems);
      }
      this.players.delete(socketId);
    }
  }

  updatePlayerInput(socketId, input) {
    const player = this.players.get(socketId);
    if (player && player.alive) {
      player.lastInput = input;
    }
  }

  start() {
    this.state = 'playing';
    this.startTime = Date.now();
    this.lastTickTime = Date.now();
    this.timeLeft = CONSTANTS.MATCH_DURATION;

    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      this.spawnGems(3);
    }
    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN || this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) {
      this.spawnPowerups(4);
    }

    console.log(`[Room ${this.id}] Матч начат! Игроков: ${this.players.size}`);
  }

  tick() {
    if (this.state !== 'playing') return null;

    const now = Date.now();
    const deltaTime = Math.min(0.1, (now - this.lastTickTime) / 1000);
    this.lastTickTime = now;

    this.timeLeft = Math.max(0, CONSTANTS.MATCH_DURATION - (now - this.startTime) / 1000);

    const events = [];

    this.updateBots(deltaTime);

    const newProjectiles = [];
    for (const [id, player] of this.players) {
      if (!player.alive) {
        if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB &&
            player.respawnTimer <= 0 && player.deaths > 0) {
          this.respawnPlayer(player);
        }
        continue;
      }
      const projs = player.update(deltaTime, { tiles: this.tiles }, [...this.players.values()], [], this.mode);
      newProjectiles.push(...projs);
    }

    for (const proj of newProjectiles) {
      this.projectiles.set(proj.id, proj);
    }

    const hitEvents = this.updateProjectiles(deltaTime);
    events.push(...hitEvents);

    const gemEvents = this.checkGemPickups();
    events.push(...gemEvents);

    const powerupEvents = this.checkPowerupPickups();
    events.push(...powerupEvents);

    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      this.lastGemSpawn += deltaTime * 1000;
      if (this.lastGemSpawn >= CONSTANTS.GEM_SPAWN_INTERVAL &&
          this.gems.length < CONSTANTS.GEM_MAX_COUNT) {
        this.spawnGems(1);
        this.lastGemSpawn = 0;
      }
      this.updateGemHoldTime(deltaTime, events);
    }

    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN || this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) {
      this.updateShrinkZone(deltaTime, events);
    }

    // Периодический спавн усилений в Showdown
    if ((this.mode === CONSTANTS.GAME_MODES.SHOWDOWN || this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) && this.powerups.length < 2) {
      if (Math.random() < 0.005) {
        this.spawnPowerups(1);
      }
    }

    const endResult = this.checkEndCondition();
    if (endResult) {
      this.finish(endResult.winner, endResult.winnerTeam);
      events.push({ type: 'gameEnd', winner: endResult.winner, winnerTeam: endResult.winnerTeam });
    }

    return events;
  }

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

      // Коллизия со стенами
      if (!proj.piercesWalls) {
        const tx = Math.floor(proj.x / CONSTANTS.TILE_SIZE);
        const ty = Math.floor(proj.y / CONSTANTS.TILE_SIZE);

        if (ty >= 0 && ty < this.tiles.length && tx >= 0 && tx < this.tiles[0].length) {
          const tile = this.tiles[ty][tx];

          if (tile === CONSTANTS.TILES.WALL || tile === CONSTANTS.TILES.WATER) {
            proj.deactivate();
            this.projectiles.delete(id);
            continue;
          }

          if (tile === CONSTANTS.TILES.DESTRUCTIBLE) {
            const key = `${tx},${ty}`;
            if (this.destructibleWalls.has(key)) {
              const wall = this.destructibleWalls.get(key);
              wall.hp--;
              if (wall.hp <= 0) {
                this.tiles[ty][tx] = CONSTANTS.TILES.EMPTY;
                this.destructibleWalls.delete(key);
                events.push({ type: 'wallDestroyed', tileX: tx, tileY: ty });
              }
            }
            proj.deactivate();
            this.projectiles.delete(id);
            continue;
          }
        }

        // Границы мира
        if (proj.x < 0 || proj.x > CONSTANTS.WORLD_WIDTH ||
            proj.y < 0 || proj.y > CONSTANTS.WORLD_HEIGHT) {
          proj.deactivate();
          this.projectiles.delete(id);
          continue;
        }
      }

      // Коллизия с игроками
      let hitSomeone = false;
      for (const [playerId, player] of this.players) {
        if (!player.alive) continue;
        if (proj.ownerId === playerId) continue;

        if (proj.isHeal) {
          const isTeamMode = this.mode === CONSTANTS.GAME_MODES.GEM_GRAB || this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO;
          if (!isTeamMode) continue;
          if (player.team !== proj.ownerTeam) continue;
          if (proj.checkCollision(player)) {
            player.heal(proj.damage);
            proj.deactivate();
            this.projectiles.delete(id);
            events.push({ type: 'heal', targetId: playerId, amount: Math.round(proj.damage) });
            hitSomeone = true;
            break;
          }
        } else {
          if ((this.mode === CONSTANTS.GAME_MODES.GEM_GRAB || this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) &&
              player.team === proj.ownerTeam) continue;

          if (proj.checkCollision(player)) {
            const damage = proj.damage;
            const died = player.takeDamage(damage, proj.ownerId);

            const attacker = this.players.get(proj.ownerId);
            if (attacker) {
              attacker.chargeSuper(1);
              attacker.damageDealt += damage;
            }

            if (proj.knockback > 0) {
              const ang = Math.atan2(proj.vy, proj.vx);
              player.knockbackX = Math.cos(ang) * proj.knockback;
              player.knockbackY = Math.sin(ang) * proj.knockback;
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

              const droppedGems = Math.floor(player.gems / 2);
              if (droppedGems > 0) this.dropGems(player.x, player.y, droppedGems);
              player.gems = Math.ceil(player.gems / 2);

              events.push({
                type: 'kill',
                killerId: proj.ownerId,
                victimId: playerId,
                x: Math.round(player.x),
                y: Math.round(player.y)
              });
            }

            if (proj.type !== 'super') {
              proj.deactivate();
              this.projectiles.delete(id);
              hitSomeone = true;
            }
            break;
          }
        }
      }
    }

    return events;
  }

  checkGemPickups() {
    const events = [];
    if (this.mode !== CONSTANTS.GAME_MODES.GEM_GRAB) return events;

    for (let i = this.gems.length - 1; i >= 0; i--) {
      const gem = this.gems[i];
      for (const [id, player] of this.players) {
        if (!player.alive) continue;
        const dx = gem.x - player.x;
        const dy = gem.y - player.y;
        if (Math.sqrt(dx * dx + dy * dy) < player.radius + CONSTANTS.GEM_RADIUS) {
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

  checkPowerupPickups() {
    const events = [];
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      for (const [id, player] of this.players) {
        if (!player.alive) continue;
        const dx = pu.x - player.x;
        const dy = pu.y - player.y;
        if (Math.sqrt(dx * dx + dy * dy) < player.radius + 15) {
          if (pu.type === 'powerCube') {
            player.applyPowerCube();
            events.push({ type: 'powerCube', playerId: id, cubes: player.powerCubes });
          } else {
            player.heal(player.maxHp * CONSTANTS.POWERUP_HEAL_AMOUNT);
            events.push({ type: 'healthPickup', playerId: id });
          }
          this.powerups.splice(i, 1);
          break;
        }
      }
    }
    return events;
  }

  updateGemHoldTime(deltaTime, events) {
    let gemsA = 0, gemsB = 0;
    for (const p of this.players.values()) {
      if (p.team === 'A') gemsA += p.gems;
      else gemsB += p.gems;
    }
    this.score.A = gemsA;
    this.score.B = gemsB;

    if (gemsA >= CONSTANTS.GEM_GRAB_TARGET) {
      this.gemHoldTime.A += deltaTime;
      if (this.gemHoldTime.A >= CONSTANTS.GEM_GRAB_HOLD_TIME) {
        this.finish(null, 'A');
        events.push({ type: 'gameEnd', winner: null, winnerTeam: 'A' });
      }
    } else {
      this.gemHoldTime.A = 0;
    }

    if (gemsB >= CONSTANTS.GEM_GRAB_TARGET) {
      this.gemHoldTime.B += deltaTime;
      if (this.gemHoldTime.B >= CONSTANTS.GEM_GRAB_HOLD_TIME) {
        this.finish(null, 'B');
        events.push({ type: 'gameEnd', winner: null, winnerTeam: 'B' });
      }
    } else {
      this.gemHoldTime.B = 0;
    }
  }

  updateShrinkZone(deltaTime, events) {
    const elapsed = CONSTANTS.MATCH_DURATION - this.timeLeft;
    if (elapsed > CONSTANTS.SHRINK_START) {
      this.shrinkZone.radius = Math.max(
        100,
        850 - (elapsed - CONSTANTS.SHRINK_START) * CONSTANTS.SHRINK_RATE
      );

      for (const [id, player] of this.players) {
        if (!player.alive) continue;
        const dx = player.x - 600;
        const dy = player.y - 600;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > this.shrinkZone.radius) {
          const died = player.takeDamage(150 * deltaTime, 'zone');
          if (died) {
            this.dropGems(player.x, player.y, Math.floor(player.gems / 2));
            events.push({ type: 'kill', killerId: 'zone', victimId: id, x: player.x, y: player.y });
          }
        }
      }
    }
  }

  spawnGems(count) {
    const center = this.map.gemSpawnCenter;
    const radius = this.map.gemSpawnRadius || 120;

    for (let i = 0; i < count; i++) {
      if (this.gems.length >= CONSTANTS.GEM_MAX_COUNT) break;
      let x, y, attempts = 0;
      do {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * radius;
        x = center.x + Math.cos(a) * r;
        y = center.y + Math.sin(a) * r;
        attempts++;
      } while (this.isTileBlocked(x, y) && attempts < 15);

      if (!this.isTileBlocked(x, y)) {
        this.gems.push({ id: Date.now() + Math.random() * 1000 | 0, x: Math.round(x), y: Math.round(y) });
      }
    }
  }

  dropGems(x, y, count) {
    for (let i = 0; i < count; i++) {
      if (this.gems.length >= CONSTANTS.GEM_MAX_COUNT + 5) break;
      const a = (i / count) * Math.PI * 2;
      const r = 20 + Math.random() * 30;
      this.gems.push({
        id: Date.now() + i,
        x: Math.round(x + Math.cos(a) * r),
        y: Math.round(y + Math.sin(a) * r)
      });
    }
  }

  spawnPowerups(count) {
    const types = ['powerCube', 'health'];
    for (let i = 0; i < count; i++) {
      let x, y, att = 0;
      do {
        x = 100 + Math.random() * (CONSTANTS.WORLD_WIDTH - 200);
        y = 100 + Math.random() * (CONSTANTS.WORLD_HEIGHT - 200);
        att++;
      } while (this.isTileBlocked(x, y) && att < 20);
      if (!this.isTileBlocked(x, y)) {
        this.powerups.push({ id: Date.now() + i, x: Math.round(x), y: Math.round(y), type: types[i % 2] });
      }
    }
  }

  isTileBlocked(x, y) {
    const tx = Math.floor(x / CONSTANTS.TILE_SIZE);
    const ty = Math.floor(y / CONSTANTS.TILE_SIZE);
    if (ty < 0 || ty >= this.tiles.length) return true;
    if (tx < 0 || tx >= this.tiles[0].length) return true;
    const t = this.tiles[ty][tx];
    return t === CONSTANTS.TILES.WALL || t === CONSTANTS.TILES.WATER;
  }

  respawnPlayer(player) {
    let pts;
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
      pts = this.map.spawnPoints[player.team];
    } else {
      pts = this.map.spawnPoints;
    }
    const pt = pts[Math.floor(Math.random() * pts.length)];
    player.respawn(
      pt.x + (Math.random() - 0.5) * 40,
      pt.y + (Math.random() - 0.5) * 40
    );
  }

  updateBots(deltaTime) {
    for (const [id, player] of this.players) {
      if (!player.isBot || !player.alive) continue;
      const state = this.botStates.get(id);
      if (!state) continue;
      this.updateBotAI(player, state, deltaTime);
    }
  }

  updateBotAI(bot, state, deltaTime) {
    // Находим ближайшего врага
    let nearestEnemy = null;
    let minDist = Infinity;

    for (const [id, p] of this.players) {
      if (!p.alive || p.id === bot.id) continue;
      if ((this.mode === CONSTANTS.GAME_MODES.GEM_GRAB || this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) && p.team === bot.team) continue;

      const dx = p.x - bot.x;
      const dy = p.y - bot.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < minDist) {
        minDist = d;
        nearestEnemy = p;
      }
    }

    state.wanderTimer -= deltaTime;
    let tx = state.targetX, ty = state.targetY;
    let shooting = false;
    let aimX = bot.x + Math.cos(bot.angle) * 100;
    let aimY = bot.y + Math.sin(bot.angle) * 100;

    if (nearestEnemy && minDist < 450) {
      tx = nearestEnemy.x;
      ty = nearestEnemy.y;
      aimX = nearestEnemy.x;
      aimY = nearestEnemy.y;
      if (minDist < bot.attackRange + 80) shooting = true;
    } else if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB && this.gems.length > 0) {
      let nearGem = null, gd = Infinity;
      for (const gem of this.gems) {
        const d = Math.hypot(gem.x - bot.x, gem.y - bot.y);
        if (d < gd) { gd = d; nearGem = gem; }
      }
      if (nearGem) { tx = nearGem.x; ty = nearGem.y; }
    } else if (state.wanderTimer <= 0) {
      state.wanderTimer = 2 + Math.random() * 3;
      const a = Math.random() * Math.PI * 2;
      const r = 80 + Math.random() * 200;
      state.targetX = Math.max(80, Math.min(CONSTANTS.WORLD_WIDTH - 80, bot.x + Math.cos(a) * r));
      state.targetY = Math.max(80, Math.min(CONSTANTS.WORLD_HEIGHT - 80, bot.y + Math.sin(a) * r));
      tx = state.targetX;
      ty = state.targetY;
    }

    const dx = tx - bot.x;
    const dy = ty - bot.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    let mx = 0, my = 0;
    if (d > 25) { mx = dx / d; my = dy / d; }

    bot.lastInput = {
      moveX: mx, moveY: my,
      aimX, aimY,
      shooting,
      usingSuper: bot.superReady && nearestEnemy && minDist < 350
    };
  }

  checkEndCondition() {
    if (this.state !== 'playing') return null;

    if (this.timeLeft <= 0) {
      if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) {
        const w = this.score.A > this.score.B ? 'A' : (this.score.B > this.score.A ? 'B' : null);
        return { winner: null, winnerTeam: w };
      } else if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) {
        // По таймеру побеждает команда с живыми игроками, затем по сумме убийств.
        const teamStats = new Map();
        for (const p of this.players.values()) {
          if (!teamStats.has(p.team)) teamStats.set(p.team, { alive: 0, kills: 0 });
          const stat = teamStats.get(p.team);
          if (p.alive) stat.alive++;
          stat.kills += p.kills;
        }
        let bestTeam = null;
        let bestAlive = -1;
        let bestKills = -1;
        for (const [teamId, stat] of teamStats.entries()) {
          if (stat.alive > bestAlive || (stat.alive === bestAlive && stat.kills > bestKills)) {
            bestTeam = teamId;
            bestAlive = stat.alive;
            bestKills = stat.kills;
          }
        }
        return { winner: null, winnerTeam: bestTeam };
      } else {
        let best = null, bestK = -1;
        for (const p of this.players.values()) {
          if (p.kills > bestK) { bestK = p.kills; best = p; }
        }
        return { winner: best ? best.id : null, winnerTeam: null };
      }
    }

    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN) {
      const alive = [...this.players.values()].filter(p => p.alive);
      if (alive.length <= 1 && this.players.size > 1) {
        return { winner: alive.length === 1 ? alive[0].id : null, winnerTeam: null };
      }
    }

    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) {
      const aliveTeams = new Set([...this.players.values()].filter(p => p.alive).map(p => p.team));
      if (aliveTeams.size <= 1 && this.players.size > 1) {
        return { winner: null, winnerTeam: aliveTeams.size === 1 ? [...aliveTeams][0] : null };
      }
    }

    return null;
  }

  finish(winner, winnerTeam) {
    if (this.state === 'finished') return;
    this.state = 'finished';
    this.winner = winner;
    this.winnerTeam = winnerTeam;
    console.log(`[Room ${this.id}] Матч завершён. Победитель: ${winner || winnerTeam || 'ничья'}`);
  }

  getGameState(forPlayerId) {
    const players = [];
    for (const [id, player] of this.players) {
      const data = player.serialize();
      if (player.inBush && forPlayerId) {
        const viewer = this.players.get(forPlayerId);
        if (viewer && viewer.team !== player.team && viewer.id !== player.id) continue;
      }
      players.push(data);
    }

    const projectiles = [];
    for (const proj of this.projectiles.values()) {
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
      winner: this.winner,
      winnerTeam: this.winnerTeam,
    };
  }

  getRealPlayerCount() {
    return [...this.players.values()].filter(p => !p.isBot).length;
  }

  getMaxPlayers() {
    if (this.mode === CONSTANTS.GAME_MODES.GEM_GRAB) return CONSTANTS.GEM_GRAB_PLAYERS;
    if (this.mode === CONSTANTS.GAME_MODES.SHOWDOWN_DUO) return CONSTANTS.SHOWDOWN_DUO_PLAYERS;
    return CONSTANTS.SHOWDOWN_PLAYERS;
  }

  isFull() {
    return this.players.size >= this.getMaxPlayers();
  }
}

module.exports = Room;
