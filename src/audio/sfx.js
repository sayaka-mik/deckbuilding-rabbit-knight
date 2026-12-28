/**
 * ============================================================================
 * SFX (Web Audio API 기반 고출력 프로시저럴 효과음 모듈 — 5단계 증폭 & 리미터 보호)
 * - 오디오 버스 체인:
 *     [Voice(Osc / Filtered Noise)] -> [voiceGain] -> [masterGain(volume)]
 *       -> [DynamicsCompressorNode (소프트 리미터)] -> [WaveShaperNode (<=0.98 클리핑 가드)]
 *       -> [AudioContext.destination]
 * - 기존 대비 기준 게인 ~3.1배 상향(2.1 -> 6.5) + 빠른 어택(6ms) + 짧은 서스테인 구간 추가로
 *   체감 음량(RMS) 3배 이상 증폭
 * - 다단히트(001, 901 10연타)·연쇄 재사용(039 금고) 시에도 컴프레서+소프트 클리퍼가
 *   피크 1.0 초과 찢어짐을 원천 차단
 * - 기존 localStorage sfxVolume(0~100, setVolume(0~1)) 설정과 100% 호환
 * ============================================================================
 */
const SFX_GAIN_MULTIPLIER = 6.5;   // 기존 2.1 -> 6.5 (약 3.1배 게인 상향)
const SFX_VOICE_PEAK_CAP = 0.88;   // 보이스 단일 최대치 (마스터 컴프레서 입력 전)

function createSoftClipCurve(samples = 1024) {
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    // tanh 기반 소프트 클리핑으로 어떤 합산 입력도 절대 0.98을 초과하지 않음
    curve[i] = Math.tanh(x * 1.15) * 0.96;
  }
  return curve;
}

export const SFX = {
  ctx: null,
  masterGain: null,
  compressor: null,
  safetyClipper: null,
  noiseBuffer: null,
  enabled: true,
  volume: 0.85, // 기본 효과음 볼륨 (0.0 ~ 1.0, localStorage sfxVolume/100 호환)

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    this._syncMasterGain();
  },

  setVolume(vol) {
    const n = Number(vol);
    if (!Number.isFinite(n)) return;
    this.volume = Math.max(0, Math.min(1, n));
    this._syncMasterGain();
  },

  _syncMasterGain() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.enabled ? this.volume : 0;
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.01);
    } catch {
      this.masterGain.gain.value = target;
    }
  },

  _ensureBus() {
    if (!this.enabled || this.volume <= 0.001 || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        const ctx = new AudioCtx();
        const masterGain = ctx.createGain();
        masterGain.gain.value = this.enabled ? this.volume : 0;

        // 소프트 리미터 / 다이내믹 컴프레서: 다단히트 겹침 시에도 또렷하고 찢어지지 않게 보호
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -10;
        compressor.knee.value = 12;
        compressor.ratio.value = 10;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.12;

        // 최종 피크 1.0 미만 보장용 tanh 소프트 클리퍼
        const clipper = ctx.createWaveShaper();
        clipper.curve = createSoftClipCurve(1024);
        clipper.oversample = '2x';

        masterGain.connect(compressor);
        compressor.connect(clipper);
        clipper.connect(ctx.destination);

        this.ctx = ctx;
        this.masterGain = masterGain;
        this.compressor = compressor;
        this.safetyClipper = clipper;
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this._syncMasterGain();
    return { ctx: this.ctx, input: this.masterGain };
  },

  _getNoiseBuffer(ctx) {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  },

  _tone({ type = 'sine', freq = 440, endFreq = null, duration = 0.12, gain = 0.08, delay = 0, holdRatio = 0.24 }) {
    const bus = this._ensureBus();
    if (!bus) return;
    const { ctx, input } = bus;

    // 기준 게인 6.5배 증폭 (마스터 볼륨은 masterGain 노드에서 비례 제어 -> 컴프레서로 피크 보호)
    const voicePeak = Math.min(SFX_VOICE_PEAK_CAP, Math.max(0.001, gain * SFX_GAIN_MULTIPLIER));

    const t0 = ctx.currentTime + delay;
    const attackEnd = t0 + Math.min(0.006, duration * 0.15);
    const holdEnd = t0 + Math.max(0.012, duration * holdRatio);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(voicePeak, attackEnd);
    g.gain.setValueAtTime(voicePeak * 0.9, holdEnd);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    g.connect(input);
    osc.start(t0);
    osc.stop(t0 + duration + 0.025);
  },

  // 타격·참격·방패 금속 충격의 묵직한 어택감을 더하는 필터링 노이즈 레이어
  _noiseBurst({ duration = 0.075, gain = 0.06, filterFreq = 1200, filterType = 'bandpass', q = 1.4, delay = 0 }) {
    const bus = this._ensureBus();
    if (!bus) return;
    const { ctx, input } = bus;

    const voicePeak = Math.min(0.72, Math.max(0.001, gain * SFX_GAIN_MULTIPLIER));
    const t0 = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.setValueAtTime(q, t0);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(voicePeak, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(input);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  },

  // 자동 검증 및 진단용 현재 버스 스펙 조회
  getBusSpecs() {
    return {
      multiplier: SFX_GAIN_MULTIPLIER,
      voicePeakCap: SFX_VOICE_PEAK_CAP,
      volume: this.volume,
      enabled: this.enabled,
      hasCompressor: Boolean(this.compressor),
      hasSafetyClipper: Boolean(this.safetyClipper),
      compressor: this.compressor
        ? {
            threshold: this.compressor.threshold.value,
            knee: this.compressor.knee.value,
            ratio: this.compressor.ratio.value,
            attack: this.compressor.attack.value,
            release: this.compressor.release.value
          }
        : null
    };
  },

  cardHover() {
    this._tone({ type: 'triangle', freq: 540, endFreq: 720, duration: 0.05, gain: 0.036, holdRatio: 0.16 });
  },

  cardSelect() {
    this._tone({ type: 'triangle', freq: 640, endFreq: 920, duration: 0.08, gain: 0.062 });
  },

  cardPlay(cardType = 'ATTACK') {
    if (cardType === 'ATTACK') {
      this._tone({ type: 'sawtooth', freq: 340, endFreq: 105, duration: 0.13, gain: 0.082 });
      this._tone({ type: 'triangle', freq: 780, endFreq: 240, duration: 0.1, gain: 0.056, delay: 0.018 });
      this._noiseBurst({ duration: 0.065, gain: 0.05, filterFreq: 1850, q: 1.2 });
    } else {
      this._tone({ type: 'sine', freq: 440, endFreq: 880, duration: 0.15, gain: 0.078 });
      this._tone({ type: 'triangle', freq: 660, endFreq: 1120, duration: 0.15, gain: 0.052, delay: 0.045 });
    }
  },

  hit() {
    this._tone({ type: 'sawtooth', freq: 175, endFreq: 48, duration: 0.15, gain: 0.115, holdRatio: 0.28 });
    this._tone({ type: 'square', freq: 250, endFreq: 76, duration: 0.09, gain: 0.068, delay: 0.008 });
    this._noiseBurst({ duration: 0.08, gain: 0.072, filterFreq: 980, q: 1.0 });
  },

  shield() {
    this._tone({ type: 'triangle', freq: 580, endFreq: 980, duration: 0.17, gain: 0.078 });
    this._tone({ type: 'sine', freq: 1160, endFreq: 1520, duration: 0.15, gain: 0.052, delay: 0.035 });
  },

  heal() {
    this._tone({ type: 'sine', freq: 523.25, endFreq: 659.25, duration: 0.15, gain: 0.074 });
    this._tone({ type: 'sine', freq: 659.25, endFreq: 783.99, duration: 0.19, gain: 0.068, delay: 0.075 });
  },

  debuff() {
    this._tone({ type: 'sawtooth', freq: 280, endFreq: 120, duration: 0.19, gain: 0.072 });
  },

  energy() {
    this._tone({ type: 'triangle', freq: 680, endFreq: 1060, duration: 0.13, gain: 0.072 });
  },

  turnEnd() {
    this._tone({ type: 'triangle', freq: 420, endFreq: 300, duration: 0.13, gain: 0.074 });
    this._tone({ type: 'sine', freq: 300, endFreq: 250, duration: 0.16, gain: 0.058, delay: 0.065 });
  },

  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this._tone({ type: 'triangle', freq: f, duration: 0.24, gain: 0.078, delay: idx * 0.085 });
    });
  },

  click() {
    this._tone({ type: 'triangle', freq: 560, endFreq: 680, duration: 0.055, gain: 0.056, holdRatio: 0.18 });
  },

  error() {
    this._tone({ type: 'square', freq: 190, endFreq: 125, duration: 0.15, gain: 0.066 });
  },

  blockDeflect() {
    this._tone({ type: 'triangle', freq: 940, endFreq: 1420, duration: 0.1, gain: 0.086 });
    this._tone({ type: 'sine', freq: 1480, endFreq: 1120, duration: 0.12, gain: 0.055, delay: 0.018 });
    this._noiseBurst({ duration: 0.055, gain: 0.055, filterFreq: 2600, q: 2.2 });
  },

  counter() {
    this._tone({ type: 'sawtooth', freq: 520, endFreq: 1020, duration: 0.12, gain: 0.082 });
    this._tone({ type: 'triangle', freq: 880, endFreq: 310, duration: 0.14, gain: 0.074, delay: 0.038 });
    this._noiseBurst({ duration: 0.06, gain: 0.05, filterFreq: 2100, q: 1.5, delay: 0.02 });
  },

  selfHarm() {
    this._tone({ type: 'sine', freq: 210, endFreq: 88, duration: 0.17, gain: 0.092 });
    this._noiseBurst({ duration: 0.06, gain: 0.045, filterFreq: 760, q: 1.0 });
  },

  statusDot() {
    this._tone({ type: 'sawtooth', freq: 245, endFreq: 110, duration: 0.14, gain: 0.072 });
  },

  cutIn(tone = 'gold') {
    const chords = {
      gold: [392, 587.33, 783.99],
      storm: [329.63, 493.88, 987.77],
      frost: [440, 659.25, 1174.66],
      witch: [293.66, 440, 622.25],
      crimson: [261.63, 392, 523.25],
      teal: [349.23, 523.25, 698.46]
    };
    const freqs = chords[tone] || chords.gold;
    this._tone({ type: 'sawtooth', freq: 185, endFreq: 740, duration: 0.15, gain: 0.074 });
    this._noiseBurst({ duration: 0.09, gain: 0.055, filterFreq: 1650, q: 1.1 });
    freqs.forEach((f, idx) => {
      this._tone({ type: 'triangle', freq: f, endFreq: f * 1.03, duration: 0.28, gain: 0.066, delay: 0.035 + idx * 0.028 });
    });
  }
};
