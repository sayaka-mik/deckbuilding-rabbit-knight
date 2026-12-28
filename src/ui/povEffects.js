/**
 * ============================================================================
 * POVEffects (4단계 — 1인칭 POV 2D 오버레이 FX & 화면 충격/왜곡/글리치 재생기)
 * - #pov-vfx-overlay 내부에 경량 SVG/DOM 원샷 이펙트를 생성·자동 회수
 * - 적 3상태(standing/attack/hit) 폴백 보완 및 (피해종류 × 대상) 정밀 연출 담당
 * - 540×960 가상 해상도 내부 좌표(%)로만 동작해 모든 배율에서 픽셀 동일성 유지
 * ============================================================================
 */
export class POVEffects {
  constructor() {
    this.stageFrameEl = null;
    this.vfxHostEl = null;
    this.activeTimers = new Set();
    this.screenFxTimer = null;
  }

  mount(screenEl) {
    if (!screenEl) return;
    this.stageFrameEl = screenEl.querySelector('.pov-stage-frame');
    this.vfxHostEl = document.getElementById('pov-vfx-overlay');
  }

  _schedule(fn, ms) {
    const id = setTimeout(() => {
      this.activeTimers.delete(id);
      fn();
    }, ms);
    this.activeTimers.add(id);
    return id;
  }

  _spawnNode(className, html = '', durationMs = 420, styleVars = null) {
    if (!this.vfxHostEl) return null;
    const el = document.createElement('div');
    el.className = `pov-fx-item ${className}`;
    if (html) el.innerHTML = html;
    if (styleVars) {
      Object.entries(styleVars).forEach(([k, v]) => el.style.setProperty(k, String(v)));
    }
    this.vfxHostEl.appendChild(el);
    this._schedule(() => {
      if (el.parentNode) el.remove();
    }, durationMs);
    return el;
  }

  _pulseStageClass(cls, durationMs = 300) {
    if (!this.stageFrameEl) return;
    this.stageFrameEl.classList.remove(cls);
    void this.stageFrameEl.offsetWidth;
    this.stageFrameEl.classList.add(cls);
    this._schedule(() => {
      this.stageFrameEl?.classList.remove(cls);
    }, durationMs);
  }

  /**
   * 적 피격 시 2D 사선 참격 + 스파크 오버레이 (isFallback 시 강도 증폭)
   */
  spawnEnemySlash({ color = '#ff8b9e', heavy = false, flip = false } = {}) {
    const rot = (flip ? -34 : 34) + (Math.random() * 14 - 7);
    const svg = `
      <svg viewBox="0 0 260 260" class="pov-slash-svg" aria-hidden="true">
        <path d="M22,220 Q126,120 238,34" fill="none" stroke="${color}" stroke-width="${heavy ? 11 : 7}" stroke-linecap="round"/>
        <path d="M36,208 Q128,124 226,44" fill="none" stroke="#ffffff" stroke-width="${heavy ? 4.5 : 3}" stroke-linecap="round"/>
        <circle cx="132" cy="126" r="${heavy ? 18 : 11}" fill="#ffffff" opacity="0.88"/>
        <path d="M132,74 L132,178 M80,126 L184,126" stroke="${color}" stroke-width="2.5" opacity="0.75"/>
      </svg>
    `;
    this._spawnNode(heavy ? 'fx-enemy-slash is-heavy' : 'fx-enemy-slash', svg, heavy ? 360 : 280, {
      '--fx-rot': `${rot.toFixed(1)}deg`,
      '--fx-col': color
    });
    if (heavy) {
      this._pulseStageClass('pov-stage-shake-heavy', 260);
    } else {
      this._pulseStageClass('pov-stage-shake', 180);
    }
  }

  /**
   * 적 직접 공격으로 플레이어 피격 시: 화면 사선 발톱/검격 + 붉은 비네팅 + 화면 흔들림
   */
  spawnPlayerHit({ color = '#ff4d68', heavy = false } = {}) {
    const svg = `
      <svg viewBox="0 0 320 320" class="pov-claw-svg" aria-hidden="true">
        <path d="M32,48 Q165,152 292,272" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"/>
        <path d="M74,30 Q188,136 296,232" fill="none" stroke="#ffd8df" stroke-width="4" stroke-linecap="round" opacity="0.88"/>
      </svg>
    `;
    this._spawnNode('fx-player-claw', svg, 320, { '--fx-col': color });
    this._pulseStageClass('player-hit-flash', 340);
    this._pulseStageClass(heavy ? 'pov-stage-shake-heavy' : 'pov-stage-shake', 240);
  }

  /**
   * 반격 전용(도깨비바늘 / 바바야가) 에메랄드 반사 광선 (direction: 'up'=적에게, 'down'=플레이어에게)
   */
  spawnCounterBeam(direction = 'up', color = '#7ee787') {
    const isUp = direction === 'up';
    const svg = `
      <svg viewBox="0 0 220 340" class="pov-beam-svg" aria-hidden="true">
        <polyline points="110,315 86,235 134,175 94,105 110,28" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="110,315 86,235 134,175 94,105 110,28" fill="none" stroke="#ecfff0" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        <polygon points="110,${isUp ? 12 : 328} 126,${isUp ? 42 : 298} 94,${isUp ? 42 : 298}" fill="${color}"/>
      </svg>
    `;
    this._spawnNode(isUp ? 'fx-counter-beam dir-up' : 'fx-counter-beam dir-down', svg, 360, {
      '--fx-col': color
    });
    if (!isUp) {
      this._pulseStageClass('player-hit-flash', 280);
    }
  }

  /**
   * 방어막 완전 차단(BLOCKED) 전용 청록 육각 방패 튕겨냄
   */
  spawnBlockDeflect(side = 'player') {
    const svg = `
      <svg viewBox="0 0 180 180" class="pov-shield-svg" aria-hidden="true">
        <polygon points="90,14 156,52 156,128 90,166 24,128 24,52" fill="rgba(111,212,255,0.22)" stroke="#8ae8ff" stroke-width="5"/>
        <polygon points="90,34 138,62 138,118 90,146 42,118 42,62" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.8"/>
      </svg>
    `;
    this._spawnNode(side === 'enemy' ? 'fx-block-deflect on-enemy' : 'fx-block-deflect on-player', svg, 340);
  }

  /**
   * 자해(SELF_HARM: 017 설산의 독배, 019, 045 피해망상) — 적은 정지, 플레이어 내향 진홍 펄스
   */
  spawnSelfHarmPulse() {
    this._spawnNode('fx-self-harm-pulse', '', 380);
    this._pulseStageClass('player-selfharm-flash', 320);
  }

  /**
   * 상태이상 지속 피해(STATUS_DOT) & 체력 상실(HP_LOSS)
   */
  spawnStatusAffliction(side = 'enemy', isHpLoss = false) {
    const col = isHpLoss ? '#ff5268' : '#c59bff';
    if (side === 'enemy') {
      const svg = `
        <svg viewBox="0 0 180 180" class="pov-afflict-svg" aria-hidden="true">
          <polygon points="90,18 162,90 90,162 18,90" fill="none" stroke="${col}" stroke-width="5"/>
          <polygon points="90,42 138,90 90,138 42,90" fill="${col}" opacity="0.24"/>
        </svg>
      `;
      this._spawnNode('fx-status-afflict on-enemy', svg, 380, { '--fx-col': col });
    } else {
      this._pulseStageClass(isHpLoss ? 'player-hit-flash' : 'player-dot-flash', 340);
    }
  }

  /**
   * 실명 회피(MISS) 바람 궤적
   */
  spawnEvadeSwoosh(side = 'enemy') {
    const svg = `
      <svg viewBox="0 0 220 90" class="pov-evade-svg" aria-hidden="true">
        <path d="M16,60 Q110,10 204,48" fill="none" stroke="#f2c16b" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 8"/>
        <path d="M36,72 Q122,30 198,62" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity="0.8"/>
      </svg>
    `;
    this._spawnNode(side === 'enemy' ? 'fx-evade-swoosh on-enemy' : 'fx-evade-swoosh on-player', svg, 320);
  }

  /**
   * 적 비공격 턴 시전 오라(방어/회복/강화/디버프)
   */
  spawnCastAura(color = '#6fd4ff') {
    this._spawnNode('fx-enemy-cast-aura', '', 420, { '--fx-col': color });
  }

  /**
   * 009 숭고 / 044 신성의식 / 040 희망의 기사: 깔끔한 흰색-성광 정화 파동 (Tier 0~2 공용)
   */
  spawnHolyPurge() {
    this._spawnNode('fx-holy-purge', '', 460);
  }

  /**
   * 3계층 카드 전용 즉발 / 화면 특수 FX 실행기
   */
  triggerNamedFx(fxName) {
    if (!fxName) return;
    switch (fxName) {
      case 'holy_purge':
        this.spawnHolyPurge();
        break;
      case 'holy_impact':
        this.spawnHolyPurge();
        this.spawnEnemySlash({ color: '#ffe599', heavy: true });
        break;
      case 'heavy_impact':
        this.spawnEnemySlash({ color: '#ff707c', heavy: true });
        break;
      case 'frost_ring':
        this._spawnNode('fx-frost-ring', '', 480);
        break;
      case 'frost_shock':
        this._spawnNode('fx-frost-ring is-heavy', '', 540);
        this._pulseStageClass('pov-stage-shake-heavy', 280);
        break;
      case 'refraction_invert':
        // 031 굴절: 순간 색조 반전/왜곡 + 보라 파동
        this._spawnNode('fx-arcane-surge', '', 520);
        this._pulseStageClass('pov-fx-refract', 420);
        break;
      case 'glitch_noise':
        // 045 피해망상 / 901 오류코드: 짧은 글리치 노이즈 오버레이
        this._spawnNode('fx-glitch-bars', '<span></span><span></span><span></span><span></span>', 380);
        this._pulseStageClass('pov-stage-shake', 220);
        break;
      case 'lightning_burst':
        this._spawnNode('fx-lightning-flash', '', 380);
        this._pulseStageClass('pov-stage-shake', 220);
        break;
      case 'arcane_surge':
      case 'arcane_pulse':
        this._spawnNode('fx-arcane-surge', '', 480);
        break;
      case 'brawl_warn':
        this._spawnNode('fx-brawl-warn', '', 440);
        break;
      case 'gold_spark':
        this._spawnNode('fx-gold-spark', '', 400);
        break;
      case 'shield_pulse':
        this.spawnBlockDeflect('player');
        break;
      default:
        break;
    }
  }

  clearAll() {
    this.activeTimers.forEach((id) => clearTimeout(id));
    this.activeTimers.clear();
    if (this.vfxHostEl) this.vfxHostEl.innerHTML = '';
    if (this.stageFrameEl) {
      this.stageFrameEl.classList.remove(
        'player-hit-flash',
        'player-selfharm-flash',
        'player-dot-flash',
        'pov-stage-shake',
        'pov-stage-shake-heavy',
        'pov-fx-refract'
      );
    }
  }
}
