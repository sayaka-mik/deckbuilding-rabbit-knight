import { AssetResolver } from './assetResolver.js';
import { ShellViewport } from './shellViewport.js';

/**
 * ============================================================================
 * POVStage (4단계 — 1인칭 POV 전투 스테이지 · 적 3상태 강도 이원화 · (피해×대상) 정밀 매핑)
 * - src/ui/appUI.js와 완전히 분리되어 CombatEvents 이벤트 버스로만 연동
 * - 적 3상태(standing / attack / hit) 상태 머신 + 경량 모션(flinch / evade / cast / block)
 * - isFallback === true(standing 1장 폴백) 시 히트스톱·고주파 흔들림·스쿼시&스트레치·돌진 줌인 강화,
 *   isFallback === false(전용 hit/attack 일러 존재) 시 일러스트를 살리는 절제된 모션 적용
 * - 모든 피해/상태이상/반격/자해/방어/회피/비공격 턴을 1인칭 POV 방향에 1:1 매핑
 * ============================================================================
 */
export class POVStage {
  constructor({ events, povEffects = null, getBattleSpeed = () => 1 }) {
    this.events = events;
    this.povEffects = povEffects;
    this.getBattleSpeed = getBattleSpeed;

    this.screenEl = null;
    this.stageFrameEl = null;
    this.enemyWrapEl = null;
    this.enemyImgEl = null;
    this.vfxOverlayEl = null;

    this.active = false;
    this.isEnemyTurn = false;
    this.currentEnemy = { enemyId: null, enemyName: '' };
    this.currentState = 'standing';
    this.lastIsFallback = true;
    this.hitAltToggle = false;
    this.stateResetTimer = null;
    this.hitstopTimer = null;
    this.unsubscribers = [];

    this._onResize = this._onResize.bind(this);
  }

  mount(screenEl) {
    if (!screenEl) return;
    this.screenEl = screenEl;
    this.stageFrameEl = screenEl.querySelector('.pov-stage-frame');
    this.enemyWrapEl = document.getElementById('pov-enemy-wrap');
    this.enemyImgEl = document.getElementById('pov-enemy-img');
    this.vfxOverlayEl = document.getElementById('pov-vfx-overlay');

    this.screenEl.classList.add('pov-active');
    this._bindEvents();
  }

  _bindEvents() {
    this.unsubscribers.push(
      this.events.on('stage:enter', (ctx) => this._handleEnter(ctx || {})),
      this.events.on('stage:exit', () => this._handleExit()),
      this.events.on('stage:sync', (data) => this._handleSync(data || {})),
      this.events.on('stage:fx', (payload) => this._handleFx(payload || {})),
      this.events.on('stage:targetHighlight', ({ active } = {}) => {
        if (this.enemyWrapEl) {
          this.enemyWrapEl.classList.toggle('is-targeted', Boolean(active));
        }
      }),
      this.events.on('stage:turnChange', ({ side } = {}) => {
        this.isEnemyTurn = side === 'enemy';
        if (this.stageFrameEl) {
          this.stageFrameEl.classList.toggle('is-enemy-turn', this.isEnemyTurn);
        }
      }),
      this.events.on('stage:combatEnd', ({ victory } = {}) => {
        if (this.enemyWrapEl && victory) {
          this._clearTimers();
          this._clearMotionClasses();
          this.enemyWrapEl.classList.add('is-dead');
        }
      })
    );

    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this._onResize);
    }
  }

  _scaleDuration(ms) {
    const speed = Number(this.getBattleSpeed?.() || 1);
    return speed === 2 ? Math.max(160, Math.round(ms * 0.62)) : ms;
  }

  _syncCombatViewport() {
    if (!this.active || typeof document === 'undefined') return;
    document.body.classList.add('pov-combat-active');
    ShellViewport.applyVirtualResolution();
  }

  _onResize() {
    if (!this.active) return;
    this._syncCombatViewport();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => this._syncCombatViewport());
    }
  }

  _clearMotionClasses() {
    if (!this.enemyWrapEl) return;
    this.enemyWrapEl.classList.remove(
      'state-hit',
      'state-attack',
      'state-flinch',
      'state-evade',
      'state-cast',
      'state-block',
      'state-hitstop',
      'hit-alt'
    );
  }

  _handleEnter(ctx) {
    this.active = true;
    this.isEnemyTurn = false;
    this._syncCombatViewport();

    this.currentEnemy = {
      enemyId: ctx.enemyId || null,
      enemyName: ctx.enemyName || ''
    };
    this.currentState = 'standing';
    this._clearTimers();
    this._clearMotionClasses();
    this.povEffects?.clearAll();

    if (this.enemyWrapEl) {
      this.enemyWrapEl.classList.remove('is-dead', 'is-targeted', 'has-armor', 'is-fallback-motion');
    }
    if (this.stageFrameEl) {
      this.stageFrameEl.classList.remove('is-enemy-turn', 'player-hit-flash');
    }

    this.renderEnemyPortrait('standing');
  }

  _handleExit() {
    this.active = false;
    this.isEnemyTurn = false;
    this._clearTimers();
    this._clearMotionClasses();
    this.povEffects?.clearAll();
    if (typeof document !== 'undefined') {
      document.body.classList.remove('pov-combat-active');
    }
    if (this.enemyWrapEl) {
      this.enemyWrapEl.classList.remove('is-targeted', 'is-fallback-motion');
    }
    ShellViewport.applyVirtualResolution();
  }

  _handleSync(data) {
    if (!data?.enemy) return;
    const e = data.enemy;
    const changed = (e.enemyId && e.enemyId !== this.currentEnemy.enemyId) ||
                    (e.name && e.name !== this.currentEnemy.enemyName);
    if (changed) {
      this.currentEnemy = {
        enemyId: e.enemyId || this.currentEnemy.enemyId,
        enemyName: e.name || this.currentEnemy.enemyName
      };
      this.renderEnemyPortrait('standing');
    }

    if (this.enemyWrapEl) {
      const dead = (e.hp || 0) <= 0;
      this.enemyWrapEl.classList.toggle('is-dead', dead);
      this.enemyWrapEl.classList.toggle('has-armor', (e.armor || 0) > 0 && !dead);
    }
  }

  /**
   * 적 3상태 포트레이트 렌더링 + 캐릭터별 토끼귀 프레이밍(povFrame) + isFallback 메타 반영
   */
  renderEnemyPortrait(state = 'standing') {
    const resolved = AssetResolver.resolveEnemyPortrait({
      enemyId: this.currentEnemy.enemyId,
      enemyName: this.currentEnemy.enemyName,
      state
    });

    this.currentState = resolved.resolvedState;
    this.lastIsFallback = Boolean(resolved.isFallback);

    if (this.enemyWrapEl && resolved.povFrame) {
      const { scale = 1.21, offsetY = 20.5, anchorY = 0 } = resolved.povFrame;
      this.enemyWrapEl.style.setProperty('--pov-scale', String(scale));
      this.enemyWrapEl.style.setProperty('--pov-offset-y', `${offsetY}%`);
      this.enemyWrapEl.style.setProperty('--pov-anchor-y', `${anchorY}%`);
      this.enemyWrapEl.dataset.requestedState = resolved.requestedState;
      this.enemyWrapEl.dataset.resolvedState = resolved.resolvedState;
      this.enemyWrapEl.dataset.isFallback = resolved.isFallback ? '1' : '0';
      this.enemyWrapEl.classList.toggle('is-fallback-motion', Boolean(resolved.isFallback));
    }

    if (this.enemyImgEl) {
      if (resolved.src) {
        if (this.enemyImgEl.getAttribute('src') !== resolved.src) {
          this.enemyImgEl.src = resolved.src;
        }
        this.enemyImgEl.alt = this.currentEnemy.enemyName || '적';
        this.enemyImgEl.dataset.resolvedState = resolved.resolvedState;
        this.enemyImgEl.dataset.isFallback = resolved.isFallback ? '1' : '0';
        this.enemyImgEl.onerror = () => {
          AssetResolver.handleEnemyImgError(this.enemyImgEl, resolved.src, resolved.fallbackSrc);
          if (this.enemyWrapEl) {
            this.enemyWrapEl.dataset.isFallback = '1';
            this.enemyWrapEl.classList.add('is-fallback-motion');
          }
        };
      } else {
        this.enemyImgEl.removeAttribute('src');
      }
    }

    return resolved;
  }

  /**
   * 적 3상태 전환 (standing / hit / attack) + isFallback 강도 이원화 + 히트스톱 + 다단히트 교차 흔들림
   */
  triggerEnemyState(state, durationMs = 360, { withHitstop = false } = {}) {
    if (!this.enemyWrapEl || this.enemyWrapEl.classList.contains('is-dead')) return null;

    const resolved = this.renderEnemyPortrait(state);
    const scaledMs = this._scaleDuration(durationMs);

    this._clearTimers();
    this._clearMotionClasses();

    const applyMotion = () => {
      if (!this.enemyWrapEl || this.enemyWrapEl.classList.contains('is-dead')) return;
      this.enemyWrapEl.classList.remove('state-hitstop');
      void this.enemyWrapEl.offsetWidth;
      if (state === 'hit') {
        this.hitAltToggle = !this.hitAltToggle;
        this.enemyWrapEl.classList.add('state-hit');
        if (this.hitAltToggle) this.enemyWrapEl.classList.add('hit-alt');
      } else if (state === 'attack') {
        this.enemyWrapEl.classList.add('state-attack');
      }
    };

    if (withHitstop && state === 'hit') {
      this.enemyWrapEl.classList.add('state-hitstop');
      this.hitstopTimer = setTimeout(() => {
        this.hitstopTimer = null;
        applyMotion();
      }, 45);
    } else {
      applyMotion();
    }

    if (state !== 'standing') {
      this.stateResetTimer = setTimeout(() => {
        this.stateResetTimer = null;
        this._clearMotionClasses();
        if (!this.enemyWrapEl?.classList.contains('is-dead')) {
          this.renderEnemyPortrait('standing');
        }
      }, scaledMs + (withHitstop ? 45 : 0));
    }
    return resolved;
  }

  /**
   * 비공격/도트/방어/회피용 경량 모션 (standing 유지 + 전용 미세 모션)
   */
  triggerEnemyMicroMotion(motionKey, durationMs = 320) {
    if (!this.enemyWrapEl || this.enemyWrapEl.classList.contains('is-dead')) return;
    const scaledMs = this._scaleDuration(durationMs);
    this._clearTimers();
    this._clearMotionClasses();
    void this.enemyWrapEl.offsetWidth;
    this.enemyWrapEl.classList.add(`state-${motionKey}`);

    this.stateResetTimer = setTimeout(() => {
      this.stateResetTimer = null;
      this._clearMotionClasses();
    }, scaledMs);
  }

  /**
   * 4단계 표준 (피해종류 × 대상) 1인칭 POV 정밀 매핑
   */
  _handleFx({ side, fxClass, meta = {} }) {
    const kind = meta.kind || '';
    const attackerSide = meta.attackerSide || null;

    // ── 1) 실명 회피 (MISS) ──
    if (kind === 'MISS') {
      if (side === 'enemy') {
        this.triggerEnemyMicroMotion('evade', 300);
        this.povEffects?.spawnEvadeSwoosh('enemy');
      } else {
        if (attackerSide === 'enemy' || this.isEnemyTurn) {
          this.triggerEnemyState('attack', 300);
        }
        this.povEffects?.spawnEvadeSwoosh('player');
      }
      return;
    }

    // ── 2) 방어막 완전 차단 (BLOCKED) ──
    if (kind === 'BLOCKED') {
      if (side === 'enemy') {
        this.triggerEnemyMicroMotion('block', 280);
        this.povEffects?.spawnBlockDeflect('enemy');
      } else {
        // 적의 공격을 방어했을 때만 적 돌진 (자해 045 방어 시에는 적 정지!)
        if (attackerSide === 'enemy' && !meta.isSelfHarm) {
          this.triggerEnemyState('attack', 340);
        }
        this.povEffects?.spawnBlockDeflect('player');
      }
      return;
    }

    // ── 3) 자해 (SELF_HARM: 017 설산의 독배, 019, 045 피해망상) — 적은 절대 움직이지 않음! ──
    if (kind === 'SELF_HARM') {
      if (side === 'player') {
        this.povEffects?.spawnSelfHarmPulse();
      } else {
        this.triggerEnemyMicroMotion('flinch', 280);
      }
      return;
    }

    // ── 4) 반격 (COUNTER: 도깨비바늘 / 바바야가) ──
    if (kind === 'COUNTER') {
      if (side === 'enemy') {
        this.triggerEnemyState('hit', 290, { withHitstop: false });
        this.povEffects?.spawnCounterBeam('up', '#7ee787');
      } else {
        this.triggerEnemyMicroMotion('cast', 280);
        this.povEffects?.spawnCounterBeam('down', '#ff8a75');
      }
      return;
    }

    // ── 5) 상태이상 지속 피해 (STATUS_DOT) & 체력 상실 (HP_LOSS) ──
    if (kind === 'STATUS_DOT' || kind === 'HP_LOSS') {
      const isHpLoss = kind === 'HP_LOSS';
      if (side === 'enemy') {
        this.triggerEnemyMicroMotion('flinch', 300);
        this.povEffects?.spawnStatusAffliction('enemy', isHpLoss);
      } else {
        // 플레이어가 도트/상실 피해를 입을 때 적은 움직이지 않고 가장자리 맥동만 재생
        this.povEffects?.spawnStatusAffliction('player', isHpLoss);
      }
      return;
    }

    // ── 6) 직접 공격 타격 (ATTACK_STRIKE) ──
    if (kind === 'ATTACK_STRIKE') {
      if (side === 'enemy') {
        const res = this.triggerEnemyState('hit', 360, { withHitstop: true });
        this.povEffects?.spawnEnemySlash({
          color: '#ff8b9e',
          heavy: Boolean(res?.isFallback),
          flip: this.hitAltToggle
        });
      } else {
        const res = attackerSide === 'enemy' ? this.triggerEnemyState('attack', 380) : null;
        this.povEffects?.spawnPlayerHit({ color: '#ff4d68', heavy: Boolean(res?.isFallback) });
      }
      return;
    }

    // ── 7) 비타격 스킬 피해 (SKILL_BURST / 일반 fx-red) ──
    if (kind === 'SKILL_BURST' || fxClass === 'fx-red') {
      if (side === 'enemy') {
        this.triggerEnemyState('hit', 340, { withHitstop: false });
        this.povEffects?.spawnEnemySlash({ color: '#f2c16b', heavy: false, flip: this.hitAltToggle });
      } else {
        if (attackerSide === 'enemy') {
          this.triggerEnemyState('attack', 360);
        }
        this.povEffects?.spawnPlayerHit({ color: '#ff5268', heavy: false });
      }
      return;
    }

    // ── 8) 적 비공격 턴 (방어/회복/버프/디버프 스킬) ──
    if (side === 'enemy' && (kind === 'ARMOR' || kind === 'HEAL' || fxClass === 'fx-blue' || fxClass === 'fx-green' || fxClass === 'fx-yellow')) {
      const col = kind === 'HEAL' || fxClass === 'fx-green'
        ? '#7ee787'
        : (fxClass === 'fx-yellow' ? '#f2c16b' : '#6fd4ff');
      this.triggerEnemyMicroMotion('cast', 360);
      this.povEffects?.spawnCastAura(col);
      return;
    }

    if (side === 'player' && fxClass === 'fx-purple' && this.isEnemyTurn) {
      this.triggerEnemyMicroMotion('cast', 340);
      this.povEffects?.spawnStatusAffliction('player', false);
    }
  }

  _clearTimers() {
    if (this.stateResetTimer) {
      clearTimeout(this.stateResetTimer);
      this.stateResetTimer = null;
    }
    if (this.hitstopTimer) {
      clearTimeout(this.hitstopTimer);
      this.hitstopTimer = null;
    }
  }

  destroy() {
    this._handleExit();
    this.unsubscribers.forEach((fn) => fn());
    this.unsubscribers = [];
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener('resize', this._onResize);
    }
  }
}
