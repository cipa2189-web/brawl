// ============================================
// МЕНЕДЖЕР ЗВУКОВ (Web Audio API)
// ============================================

class SoundManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.5;
    this.init();
  }

  init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      console.warn('[Sound] Web Audio API недоступен');
      this.enabled = false;
    }
  }

  // Разблокировка аудио после взаимодействия
  unlock() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Генерация звука из параметров (без файлов)
  playTone(frequency, duration, type = 'sine', volume = 0.3, startFreq = null, endFreq = null) {
    if (!this.enabled || !this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = type;
      osc.frequency.value = frequency;

      if (startFreq !== null && endFreq !== null) {
        osc.frequency.setValueAtTime(startFreq, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(endFreq, this.ctx.currentTime + duration);
      }

      gain.gain.setValueAtTime(volume * this.volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      osc.start(this.ctx.currentTime);
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) { /* игнорируем */ }
  }

  // Шум (для выстрелов)
  playNoise(duration, volume = 0.2) {
    if (!this.enabled || !this.ctx) return;
    try {
      const bufferSize = this.ctx.sampleRate * duration;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.5;
      }
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 800;
      filter.Q.value = 0.5;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume * this.volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      source.start();
    } catch (e) { /* игнорируем */ }
  }

  // Звуки событий
  playShoot() { this.playNoise(0.1, 0.25); }
  playHit() { this.playTone(200, 0.08, 'square', 0.2); }
  playDeath() {
    this.playTone(300, 0.3, 'sawtooth', 0.25, 300, 80);
  }
  playPickupGem() {
    this.playTone(800, 0.1, 'sine', 0.2);
    setTimeout(() => this.playTone(1000, 0.1, 'sine', 0.2), 60);
  }
  playSuper() {
    this.playTone(400, 0.15, 'sine', 0.3, 400, 800);
  }
  playVictory() {
    [0, 100, 200, 350].forEach((delay, i) => {
      setTimeout(() => this.playTone([523, 659, 784, 1047][i], 0.3, 'sine', 0.25), delay);
    });
  }
  playDefeat() {
    this.playTone(400, 0.5, 'sawtooth', 0.2, 400, 150);
  }
  playButtonClick() {
    this.playTone(600, 0.06, 'sine', 0.15);
  }
  playHeal() {
    this.playTone(600, 0.2, 'sine', 0.15, 600, 900);
  }

  setVolume(v) { this.volume = Math.max(0, Math.min(1, v)); }
  setEnabled(v) { this.enabled = v; }
}
