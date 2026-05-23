// ============================================
// UI МЕНЕДЖЕР — Меню, HUD, Экраны
// ============================================

class UI {
  constructor(sound) {
    this.sound = sound;
    this.currentScreen = 'loading';
    this.selectedBrawler = 'shooter';
    this.selectedMode = 'gem_grab';
    this.teamCode = '';
    this.myPlayerId = null;
    this.gameMode = null;

    // Kill feed
    this.killFeedItems = [];
    this.killFeedTimer = null;

    // Callbacks
    this.onPlay = null;
    this.onPlayAgain = null;
    this.onToMenu = null;
    this.onCancel = null;

    this.initMenu();
  }

  // ============================================
  // ИНИЦИАЛИЗАЦИЯ МЕНЮ
  // ============================================
  initMenu() {
    // Генерируем карточки персонажей
    this.generateBrawlerCards();

    // Кнопки режима
    document.querySelectorAll('.mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedMode = btn.dataset.mode;
        this.updateTeamCodeVisibility();
        this.sound.playButtonClick();
      });
    });

    // Кнопка генерации кода команды
    const genCodeBtn = document.getElementById('generate-team-code-btn');
    const teamCodeInput = document.getElementById('team-code');
    if (genCodeBtn && teamCodeInput) {
      genCodeBtn.addEventListener('click', async () => {
        const code = this.generateTeamCode();
        teamCodeInput.value = code;
        this.teamCode = code;
        this.sound.playButtonClick();
        try {
          await navigator.clipboard.writeText(code);
          this.showNotification(`Код ${code} скопирован`, 'info', 1800);
        } catch (_) {
          this.showNotification(`Код команды: ${code}`, 'info', 1800);
        }
      });

      teamCodeInput.addEventListener('input', () => {
        teamCodeInput.value = teamCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        this.teamCode = teamCodeInput.value;
      });
    }

    this.updateTeamCodeVisibility();

    // Кнопка играть
    document.getElementById('play-btn').addEventListener('click', () => {
      const name = document.getElementById('player-name').value.trim() || 'Игрок';
      this.sound.playButtonClick();
      this.sound.unlock();
      if (this.onPlay) this.onPlay(name, this.selectedBrawler, this.selectedMode);
    });

    // Кнопка отмены
    document.getElementById('cancel-btn').addEventListener('click', () => {
      this.sound.playButtonClick();
      if (this.onCancel) this.onCancel();
    });

    // Кнопка "ещё раз"
    document.getElementById('play-again-btn').addEventListener('click', () => {
      this.sound.playButtonClick();
      if (this.onPlayAgain) this.onPlayAgain();
    });

    // Кнопка "в меню"
    document.getElementById('to-menu-btn').addEventListener('click', () => {
      this.sound.playButtonClick();
      if (this.onToMenu) this.onToMenu();
    });

    // Enter в поле никнейма
    document.getElementById('player-name').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        document.getElementById('play-btn').click();
      }
    });
  }

  // Генерация карточек персонажей
  generateBrawlerCards() {
    const grid = document.getElementById('brawler-grid');
    grid.innerHTML = '';

    const brawlers = ['tank', 'shooter', 'sniper', 'healer'];
    const brawlerData = CONSTANTS.BRAWLERS;

    brawlers.forEach(id => {
      const b = brawlerData[id];
      const card = document.createElement('div');
      card.className = `brawler-card ${id === this.selectedBrawler ? 'selected' : ''}`;
      card.dataset.brawler = id;

      const hpWidth = (b.hpStars / 5 * 100);
      const dmgWidth = (b.dmgStars / 5 * 100);
      const spdWidth = (b.speedStars / 5 * 100);

      card.innerHTML = `
        <div class="brawler-avatar" style="background: ${b.color}">
          ${b.emoji}
        </div>
        <div class="brawler-info">
          <div class="brawler-name">${b.name}</div>
          <div class="brawler-desc">${b.description}</div>
          <div class="brawler-stats">
            <div class="stat-bar" title="HP">
              <div class="stat-fill" style="width:${hpWidth}%; background:#e74c3c"></div>
            </div>
            <div class="stat-bar" title="Урон">
              <div class="stat-fill" style="width:${dmgWidth}%; background:#f39c12"></div>
            </div>
            <div class="stat-bar" title="Скорость">
              <div class="stat-fill" style="width:${spdWidth}%; background:#3498db"></div>
            </div>
          </div>
        </div>
      `;

      card.addEventListener('click', () => {
        document.querySelectorAll('.brawler-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedBrawler = id;
        this.sound.playButtonClick();
      });

      grid.appendChild(card);
    });
  }

  // ============================================
  // ПЕРЕКЛЮЧЕНИЕ ЭКРАНОВ
  // ============================================
  showScreen(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));

    // Экран загрузки живет вне .screen, скрываем его отдельно.
    const loading = document.getElementById('loading-screen');
    if (loading) loading.classList.add('hidden');

    // Поддерживаем оба варианта id: "name-screen" и просто "name".
    const screen = document.getElementById(`${name}-screen`) || document.getElementById(name);
    if (screen) {
      screen.classList.remove('hidden');
      this.currentScreen = name;
    }
  }

  showLoading(progress = 0, text = 'Загрузка...') {
    document.getElementById('loading-bar').style.width = progress + '%';
    document.getElementById('loading-text').textContent = text;
  }

  hideLoading() {
    const loading = document.getElementById('loading-screen');
    if (loading) loading.classList.add('hidden');
    this.showScreen('main-menu');
  }

  showWaiting(mode) {
    this.showScreen('waiting');
    let waitingText = 'Ищем участников для Showdown...';
    if (mode === 'gem_grab') waitingText = 'Ищем команды для Gem Grab...';
    if (mode === 'showdown_duo') waitingText = 'Ищем пары для Парного Showdown...';
    document.getElementById('waiting-desc').textContent = waitingText;
    document.getElementById('waiting-players').innerHTML = '';
  }

  showGame() {
    this.showScreen('game');
  }

  showResults(data, myPlayerId) {
    this.showScreen('result');

    const { winner, winnerTeam, stats } = data;
    const titleEl = document.getElementById('result-title');
    const subtitleEl = document.getElementById('result-subtitle');

    // Определяем победил ли я
    const myStats = stats ? stats.find(s => s.id === myPlayerId) : null;
    let isWinner = false;

    if (winner === myPlayerId) {
      isWinner = true;
    } else if (winnerTeam && myStats && myStats.team === winnerTeam) {
      isWinner = true;
    }

    if (isWinner) {
      titleEl.textContent = '🏆 ПОБЕДА!';
      titleEl.className = 'result-title win';
      this.sound.playVictory();
    } else {
      titleEl.textContent = '💀 ПОРАЖЕНИЕ';
      titleEl.className = 'result-title lose';
      this.sound.playDefeat();
    }

    if (winnerTeam) {
      subtitleEl.textContent = `Победила команда ${winnerTeam === 'A' ? '🔵 Синих' : '🔴 Красных'}`;
    } else if (winner) {
      const winnerData = stats ? stats.find(s => s.id === winner) : null;
      subtitleEl.textContent = winnerData ? `🏆 Победитель: ${winnerData.name}` : '';
    } else {
      subtitleEl.textContent = 'Ничья!';
    }

    // Таблица статистики
    this.renderStatsTable(stats, myPlayerId, winner, winnerTeam);
  }

  renderStatsTable(stats, myPlayerId, winner, winnerTeam) {
    const table = document.getElementById('stats-table');
    if (!stats || stats.length === 0) {
      table.innerHTML = '<p style="padding:1rem;text-align:center;color:rgba(255,255,255,0.5)">Нет данных</p>';
      return;
    }

    // Сортируем по убийствам
    const sorted = [...stats].sort((a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt);

    let html = `
      <div class="stats-header">
        <div>Игрок</div>
        <div>Убийства</div>
        <div>Смерти</div>
        <div>Урон</div>
        <div>💎</div>
      </div>
    `;

    for (const s of sorted) {
      const brawler = CONSTANTS.BRAWLERS[s.brawlerType] || CONSTANTS.BRAWLERS.shooter;
      const isWinner = s.id === winner || (winnerTeam && s.team === winnerTeam);
      const isMe = s.id === myPlayerId;

      let rowClass = 'stats-row';
      if (isWinner) rowClass += ' winner-row';
      if (isMe) rowClass += ' my-row';

      const teamIcon = s.team === 'A' ? '🔵' : '🔴';

      html += `
        <div class="${rowClass}">
          <div class="stats-player">
            <div class="stats-avatar" style="background:${brawler.color}">${brawler.emoji}</div>
            <div>
              <div class="stats-name">${s.isBot ? '🤖' : '👤'} ${s.name}</div>
              <div style="font-size:0.65rem;color:rgba(255,255,255,0.4)">${teamIcon} ${s.brawlerType}</div>
            </div>
          </div>
          <div class="stats-val" style="color:#f39c12">${s.kills}</div>
          <div class="stats-val" style="color:#e74c3c">${s.deaths}</div>
          <div class="stats-val" style="color:#3498db">${this.formatNumber(s.damageDealt)}</div>
          <div class="stats-val" style="color:#9b59b6">${s.gemsCollected}</div>
        </div>
      `;
    }

    table.innerHTML = html;
  }

  // ============================================
  // HUD ОБНОВЛЕНИЕ
  // ============================================
  updateHUD(gameState, myPlayerId, gameMode) {
    if (!gameState) return;

    this.gameMode = gameMode;
    this.myPlayerId = myPlayerId;

    // Находим моего игрока
    const me = gameState.players ? gameState.players.find(p => p.id === myPlayerId) : null;

    // Таймер
    const time = gameState.timeLeft || 0;
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    document.getElementById('score-timer').textContent =
      `${minutes}:${seconds.toString().padStart(2, '0')}`;

    if (gameMode === 'gem_grab') {
      // Счёт команд
      document.getElementById('score-a-val').textContent = gameState.score ? gameState.score.A : 0;
      document.getElementById('score-b-val').textContent = gameState.score ? gameState.score.B : 0;
      document.getElementById('hud-gems').classList.remove('hidden');
      document.getElementById('alive-panel').classList.add('hidden');

      // Мои кристаллы
      if (me) {
        document.getElementById('gem-count').textContent = me.gems;
        const progress = (me.gems / 10) * 100;
        document.getElementById('gem-progress-fill').style.width = Math.min(100, progress) + '%';
      }

      // Тиммейты
      this.updateTeammates(gameState, myPlayerId);

    } else if (gameMode === 'showdown' || gameMode === 'showdown_duo') {
      // Количество живых
      document.getElementById('hud-gems').classList.add('hidden');
      document.getElementById('alive-panel').classList.remove('hidden');
      const alive = gameState.players ? gameState.players.filter(p => p.alive).length : 0;
      document.getElementById('alive-count').textContent = alive;

      if (gameMode === 'showdown_duo') {
        this.updateTeammates(gameState, myPlayerId);
      } else {
        document.getElementById('teammates-panel').classList.add('hidden');
      }

      // Скрываем счёт команд в showdown
      document.getElementById('score-a').style.display = 'none';
      document.getElementById('score-b').style.display = 'none';

      // Предупреждение о зоне
      const elapsed = 180 - (gameState.timeLeft || 180);
      const zoneWarning = document.getElementById('zone-warning');
      if (elapsed > 50 && elapsed <= 70) {
        zoneWarning.classList.remove('hidden');
      } else if (elapsed > 70) {
        zoneWarning.classList.add('hidden');
      } else {
        zoneWarning.classList.add('hidden');
      }
    }

    // HP игрока
    if (me) {
      const hpRatio = me.hp / me.maxHp;
      const fill = document.getElementById('hp-bar-fill');
      fill.style.width = (hpRatio * 100) + '%';
      fill.className = 'hp-bar-fill' + (hpRatio < 0.3 ? ' low' : hpRatio < 0.6 ? ' mid' : '');
      document.getElementById('hp-text').textContent = `${Math.round(me.hp)}/${Math.round(me.maxHp)}`;

      // Суперспособность
      const superBtn = document.getElementById('super-btn');
      const ring = document.getElementById('super-charge-ring');
      if (me.superReady) {
        superBtn.disabled = false;
        ring.style.borderTopColor = '#f39c12';
        ring.style.animation = 'spin 0.5s linear infinite';
      } else {
        superBtn.disabled = true;
        const superProgress = (me.superCharge / me.superMaxCharge) * 360;
        ring.style.borderTopColor = '#6c3de8';
        ring.style.borderRightColor = superProgress > 90 ? '#6c3de8' : 'transparent';
        ring.style.borderBottomColor = superProgress > 180 ? '#6c3de8' : 'transparent';
        ring.style.borderLeftColor = superProgress > 270 ? '#6c3de8' : 'transparent';
        ring.style.animation = '';
      }
    }
  }

  // Обновление иконок тиммейтов
  updateTeammates(gameState, myPlayerId) {
    const panel = document.getElementById('teammates-panel');
    if (!gameState.players) return;

    const me = gameState.players.find(p => p.id === myPlayerId);
    if (!me) return;

    const teammates = gameState.players.filter(p => p.id !== myPlayerId && p.team === me.team);

    if (teammates.length === 0) {
      panel.classList.add('hidden');
      return;
    }

    panel.classList.remove('hidden');
    panel.innerHTML = teammates.map(t => {
      const brawler = CONSTANTS.BRAWLERS[t.brawlerType] || CONSTANTS.BRAWLERS.shooter;
      const hpRatio = t.alive ? (t.hp / t.maxHp * 100) : 0;
      const hpColor = hpRatio > 60 ? '#27ae60' : hpRatio > 30 ? '#f39c12' : '#e74c3c';

      return `
        <div class="teammate-chip">
          <div class="teammate-avatar" style="background:${brawler.color}">${brawler.emoji}</div>
          <div class="teammate-info">
            <div class="teammate-name">${t.name.substring(0, 8)}</div>
            <div class="teammate-hp-bar">
              <div class="teammate-hp-fill" style="width:${hpRatio}%;background:${hpColor}"></div>
            </div>
          </div>
          ${!t.alive ? '<span style="font-size:0.65rem;color:#e74c3c">💀</span>' : `<span style="font-size:0.65rem;color:#9b59b6">💎${t.gems}</span>`}
        </div>
      `;
    }).join('');
  }

  // ============================================
  // KILL FEED
  // ============================================
  addKillFeedItem(killerName, victimName, isMyKill, isMyDeath) {
    const feed = document.getElementById('killfeed');

    const item = document.createElement('div');
    item.className = 'killfeed-item';
    item.innerHTML = `
      <span class="killfeed-killer" style="color:${isMyKill ? '#f39c12' : '#ffffff'}">${killerName || '⚡ Зона'}</span>
      <span class="killfeed-sep">→</span>
      <span class="killfeed-victim" style="color:${isMyDeath ? '#ff4444' : '#aaaaaa'}">${victimName}</span>
    `;

    feed.prepend(item);

    // Удаляем после 4 секунд
    setTimeout(() => {
      item.style.animation = 'none';
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.5s';
      setTimeout(() => item.remove(), 500);
    }, 4000);

    // Максимум 5 элементов
    const items = feed.querySelectorAll('.killfeed-item');
    if (items.length > 5) {
      items[items.length - 1].remove();
    }
  }

  // ============================================
  // УВЕДОМЛЕНИЯ
  // ============================================
  showNotification(text, type = 'info', duration = 2500) {
    const container = document.getElementById('notifications');
    const notif = document.createElement('div');
    notif.className = `notification ${type}`;
    notif.textContent = text;
    container.appendChild(notif);

    setTimeout(() => {
      notif.remove();
    }, duration);
  }

  // Обновление количества онлайн игроков
  updateOnlineCount(count) {
    const el = document.getElementById('online-count');
    if (el) el.textContent = count;
  }

  // Добавление ожидающего игрока
  addWaitingPlayer(name) {
    const container = document.getElementById('waiting-players');
    const chip = document.createElement('div');
    chip.className = 'waiting-player-chip';
    chip.textContent = `👤 ${name}`;
    container.appendChild(chip);
  }

  // ============================================
  // УТИЛИТЫ
  // ============================================
  formatNumber(n) {
    if (n >= 1000) return Math.round(n / 100) / 10 + 'k';
    return Math.round(n).toString();
  }

  generateTeamCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return code;
  }

  updateTeamCodeVisibility() {
    const group = document.getElementById('team-code-group');
    if (!group) return;
    if (this.selectedMode === 'showdown_duo') group.classList.remove('hidden');
    else group.classList.add('hidden');
  }

  getSelectedBrawler() { return this.selectedBrawler; }
  getSelectedMode() { return this.selectedMode; }
  getTeamCode() {
    const input = document.getElementById('team-code');
    return (input ? input.value : this.teamCode).trim().toUpperCase();
  }
}
