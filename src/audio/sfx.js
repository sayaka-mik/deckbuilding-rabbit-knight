/**
 * ============================================================================
 * SFX (Web Audio API 기반 경량 프로시저럴 효과음 모듈)
 * - 외부 오디오 파일 없이 카드 호버/발동, 타격, 방어, 회복, 디버프, 턴 전환, 승리 사운드 제공
 * - 첫 유저 제스처 이후 AudioContext가 안전하게 자동 활성화됨
 * ============================================================================
 */
export const SFX = {
  ctx: null,
  enabled: true,
  volume: 0.85, // 기본 효과음 볼륨 (0.0 ~ 1.0)

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  },

  setVolume(vol) {
    const n = Number(vol);
    if (!Number.isFinite(n)) return;
    this.volume = Math.max(0, Math.min(1, n));
  },

  _ensureContext() {
    if (!this.enabled || this.volume <= 0.001 || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  _tone({ type = 'sine', freq = 440, endFreq = null, duration = 0.12, gain = 0.08, delay = 0 }) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    // 효과음이 BGM에 묻히지 않도록 기준 게인을 2.1배 증폭하되 클리핑 방지 상한 적용
    const scaledGain = Math.min(0.42, Math.max(0.0005, gain * this.volume * 2.1));

    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(scaledGain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  },

  cardHover() {
    this._tone({ type: 'triangle', freq: 520, endFreq: 680, duration: 0.045, gain: 0.03 });
  },

  cardSelect() {
    this._tone({ type: 'triangle', freq: 620, endFreq: 880, duration: 0.075, gain: 0.055 });
  },

  cardPlay(cardType = 'ATTACK') {
    if (cardType === 'ATTACK') {
      this._tone({ type: 'sawtooth', freq: 320, endFreq: 110, duration: 0.12, gain: 0.07 });
      this._tone({ type: 'triangle', freq: 760, endFreq: 240, duration: 0.09, gain: 0.045, delay: 0.02 });
    } else {
      this._tone({ type: 'sine', freq: 440, endFreq: 880, duration: 0.14, gain: 0.065 });
      this._tone({ type: 'triangle', freq: 660, endFreq: 1120, duration: 0.14, gain: 0.04, delay: 0.05 });
    }
  },

  hit() {
    this._tone({ type: 'sawtooth', freq: 165, endFreq: 52, duration: 0.14, gain: 0.1 });
    this._tone({ type: 'square', freq: 240, endFreq: 80, duration: 0.08, gain: 0.05, delay: 0.01 });
  },

  shield() {
    this._tone({ type: 'triangle', freq: 580, endFreq: 960, duration: 0.16, gain: 0.065 });
    this._tone({ type: 'sine', freq: 1160, endFreq: 1480, duration: 0.14, gain: 0.04, delay: 0.04 });
  },

  heal() {
    this._tone({ type: 'sine', freq: 523.25, endFreq: 659.25, duration: 0.14, gain: 0.06 });
    this._tone({ type: 'sine', freq: 659.25, endFreq: 783.99, duration: 0.18, gain: 0.055, delay: 0.08 });
  },

  debuff() {
    this._tone({ type: 'sawtooth', freq: 280, endFreq: 130, duration: 0.18, gain: 0.055 });
  },

  energy() {
    this._tone({ type: 'triangle', freq: 680, endFreq: 1020, duration: 0.12, gain: 0.055 });
  },

  turnEnd() {
    this._tone({ type: 'triangle', freq: 420, endFreq: 310, duration: 0.12, gain: 0.06 });
    this._tone({ type: 'sine', freq: 310, endFreq: 260, duration: 0.15, gain: 0.045, delay: 0.07 });
  },

  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this._tone({ type: 'triangle', freq: f, duration: 0.22, gain: 0.065, delay: idx * 0.09 });
    });
  },

  click() {
    this._tone({ type: 'sine', freq: 540, endFreq: 640, duration: 0.05, gain: 0.04 });
  },

  error() {
    this._tone({ type: 'square', freq: 190, endFreq: 130, duration: 0.14, gain: 0.05 });
  },

  blockDeflect() {
    this._tone({ type: 'triangle', freq: 920, endFreq: 1380, duration: 0.09, gain: 0.07 });
    this._tone({ type: 'sine', freq: 1480, endFreq: 1120, duration: 0.11, gain: 0.04, delay: 0.02 });
  },

  counter() {
    this._tone({ type: 'sawtooth', freq: 520, endFreq: 980, duration: 0.11, gain: 0.065 });
    this._tone({ type: 'triangle', freq: 880, endFreq: 320, duration: 0.13, gain: 0.06, delay: 0.04 });
  },

  selfHarm() {
    this._tone({ type: 'sine', freq: 210, endFreq: 95, duration: 0.16, gain: 0.075 });
  },

  statusDot() {
    this._tone({ type: 'sawtooth', freq: 240, endFreq: 115, duration: 0.13, gain: 0.055 });
  },

  cutIn(tone = 'gold') {
    const chords = {
      gold: [392, 587.33, 783.99],
      storm: [329.63, 493.88, 987.77],
      frost: [440, 659.25, 1174.66],
      witch: [293.66, 440, 622.25],
      crimson: [261.63, 392, 523.25]
    };
    const freqs = chords[tone] || chords.gold;
    // 날카로운 슬래시 스위프 + 임팩트 코드
    this._tone({ type: 'sawtooth', freq: 180, endFreq: 720, duration: 0.14, gain: 0.055 });
    freqs.forEach((f, idx) => {
      this._tone({ type: 'triangle', freq: f, endFreq: f * 1.03, duration: 0.28, gain: 0.055, delay: 0.04 + idx * 0.03 });
    });
  }
};
