import { AssetResolver } from './assetResolver.js';
import { ShellViewport } from './shellViewport.js';

/**
 * ============================================================================
 * POVStage (1인칭 POV 전투 스테이지 · 9:16 뷰포트 제어 · 적 3상태 포트레이트 모듈)
 * - src/ui/appUI.js와 완전히 분리되어 CombatEvents 이벤트 버스로만 연동
 * - 1A: 데스크톱/모바일 모두 9:16 세로 중앙 전투 스테이지 활성화 & 모바일 세로 풀스크린 대응
 * - 2A: 적 캐릭터를 DOM 고화질 <img>로 렌더링 + 캐릭터별 povFrame(토끼귀 여백) 자동 적용
 * - 4단계에서 3상태(standing/attack/hit) 물리 연출 및 폴백 보완 2D 오버레이를 이 모듈에서 확장
 * ============================================================================
 */
export class POVStage {
  constructor({ events }) {
    this.events = events;
    this.screenEl = null;
    this.stageFrameEl = null;
    this.enemyWrapEl = null;
    this.enemyImgEl = null;
    this.vfxOverlayEl = null;

    this.active = false;
    this.currentEnemy = { enemyId: null, enemyName: '' };
    this.currentState = 'standing';
    this.stateResetTimer = null;
    this.playerFlashTimer = null;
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
        if (this.stageFrameEl) {
          this.stageFrameEl.classList.toggle('is-enemy-turn', side === 'enemy');
        }
      }),
      this.events.on('stage:combatEnd', ({ victory } = {}) => {
        if (this.enemyWrapEl && victory) {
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

  /**
   * 1A: 전투 진입 시 9:16 세로 POV 뷰포트 활성화
   * - 모바일 세로/가로에서도 ViewportManager의 16:9 축소를 일시 해제해 9:16 스테이지가
   *   선명한 1:1 좌표계로 꽉 차게 렌더링되도록 보장(드래그 화살표·FCT 좌표계 100% 일치)
   */
  _syncCombatViewport() {
    if (!this.active) return;
    if (typeof document === 'undefined') return;
    document.body.classList.add('pov-combat-active');
    ShellViewport.applyVirtualResolution();
  }

  _onResize() {
    if (!this.active) return;
    // ViewportManager의 resize 리스너 이후에 전투 9:16 좌표계를 안정적으로 재보정
    this._syncCombatViewport();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => this._syncCombatViewport());
    }
  }

  _handleEnter(ctx) {
    this.active = true;
    this._syncCombatViewport();

    this.currentEnemy = {
      enemyId: ctx.enemyId || null,
      enemyName: ctx.enemyName || ''
    };
    this.currentState = 'standing';
    this._clearTimers();

    if (this.enemyWrapEl) {
      this.enemyWrapEl.classList.remove('is-dead', 'is-targeted', 'has-armor', 'state-hit', 'state-attack');
    }
    if (this.stageFrameEl) {
      this.stageFrameEl.classList.remove('is-enemy-turn', 'player-hit-flash');
    }

    this.renderEnemyPortrait('standing');
  }

  _handleExit() {
    this.active = false;
    this._clearTimers();
    if (typeof document !== 'undefined') {
      document.body.classList.remove('pov-combat-active');
    }
    if (this.enemyWrapEl) {
      this.enemyWrapEl.classList.remove('is-targeted', 'state-hit', 'state-attack');
    }
    ShellViewport.applyPortraitShell();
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
      this.renderEnemyPortrait(this.currentState);
    }

    if (this.enemyWrapEl) {
      this.enemyWrapEl.classList.toggle('is-dead', (e.hp || 0) <= 0);
      this.enemyWrapEl.classList.toggle('has-armor', (e.armor || 0) > 0 && (e.hp || 0) > 0);
    }
  }

  /**
   * 적 3상태 포트레이트 렌더링 + 캐릭터별 토끼귀 프레이밍(povFrame) 적용
   */
  renderEnemyPortrait(state = 'standing') {
    const resolved = AssetResolver.resolveEnemyPortrait({
      enemyId: this.currentEnemy.enemyId,
      enemyName: this.currentEnemy.enemyName,
      state
    });

    this.currentState = resolved.resolvedState;

    if (this.enemyWrapEl && resolved.povFrame) {
      const { scale = 1.32, offsetY = 8, anchorY = 0 } = resolved.povFrame;
      this.enemyWrapEl.style.setProperty('--pov-scale', String(scale));
      this.enemyWrapEl.style.setProperty('--pov-offset-y', `${offsetY}%`);
      this.enemyWrapEl.style.setProperty('--pov-anchor-y', `${anchorY}%`);
      this.enemyWrapEl.dataset.requestedState = resolved.requestedState;
      this.enemyWrapEl.dataset.resolvedState = resolved.resolvedState;
      this.enemyWrapEl.dataset.isFallback = resolved.isFallback ? '1' : '0';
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
        };
      } else {
        this.enemyImgEl.removeAttribute('src');
      }
    }

    return resolved;
  }

  /**
   * 2단계 기본 상태 전환 훅 (4단계에서 히트스톱·스쿼시·참격 2D 오버레이 본격 확장)
   */
  triggerEnemyState(state, durationMs = 360) {
    if (!this.enemyWrapEl) return null;
    const resolved = this.renderEnemyPortrait(state);
    this.enemyWrapEl.classList.remove('state-hit', 'state-attack');
    void this.enemyWrapEl.offsetWidth;
    if (state === 'hit') this.enemyWrapEl.classList.add('state-hit');
    else if (state === 'attack') this.enemyWrapEl.classList.add('state-attack');

    if (this.stateResetTimer) clearTimeout(this.stateResetTimer);
    if (state !== 'standing') {
      this.stateResetTimer = setTimeout(() => {
        this.stateResetTimer = null;
        if (this.enemyWrapEl) {
          this.enemyWrapEl.classList.remove('state-hit', 'state-attack');
        }
        this.renderEnemyPortrait('standing');
      }, durationMs);
    }
    return resolved;
  }

  _handleFx({ side, fxClass, meta = {} }) {
    const kind = meta.kind || '';

    // 적이 피격된 경우 -> 적 hit 상태 전환
    if (side === 'enemy' && (kind === 'ATTACK_STRIKE' || kind === 'SKILL_BURST' || kind === 'COUNTER' || kind === 'STATUS_DOT' || kind === 'HP_LOSS' || fxClass === 'fx-red')) {
      this.triggerEnemyState('hit', 360);
      return;
    }

    // 플레이어가 적에게 피격된 경우 -> 적 attack 상태 전환 + 1인칭 화면 가장자리 붉은 피격 플래시
    if (side === 'player' && (kind === 'ATTACK_STRIKE' || kind === 'SKILL_BURST' || kind === 'BLOCKED')) {
      if (meta.attackerSide === 'enemy' || kind !== 'BLOCKED') {
        this.triggerEnemyState('attack', 380);
      }
      if (kind !== 'BLOCKED' && this.stageFrameEl) {
        this.stageFrameEl.classList.remove('player-hit-flash');
        void this.stageFrameEl.offsetWidth;
        this.stageFrameEl.classList.add('player-hit-flash');
        if (this.playerFlashTimer) clearTimeout(this.playerFlashTimer);
        this.playerFlashTimer = setTimeout(() => {
          this.stageFrameEl?.classList.remove('player-hit-flash');
        }, 320);
      }
    }
  }

  _clearTimers() {
    if (this.stateResetTimer) {
      clearTimeout(this.stateResetTimer);
      this.stateResetTimer = null;
    }
    if (this.playerFlashTimer) {
      clearTimeout(this.playerFlashTimer);
      this.playerFlashTimer = null;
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
