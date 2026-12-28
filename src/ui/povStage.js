import { AssetResolver } from './assetResolver.js';
import { ShellViewport } from './shellViewport.js';
import { getEnemyMotionProfile } from '../config/assets.js';

/**
 * ============================================================================
 * POVStage (6단계 — 1인칭 POV 전투 스테이지 · 적 4상태 무깜빡임 스택 · 동기 버스트 스태거 큐)
 * - src/ui/appUI.js와 완전히 분리되어 CombatEvents 이벤트 버스로만 연동
 * - 적 4상태(standing / attack / hit / guard) 상태 머신 + 경량 모션(flinch / evade / cast / block / dot-hit)
 * - 고유 URL 멀티 레이어 선마운트(나나=4장, 기존 적=1장) + opacity/visibility 토글로 src 교체 깜빡임 0화
 * - 1A(BLOCKED + ARMOR → guard), 3A(전용 일러 보유 시 STATUS_DOT/HP_LOSS → hit 경량 반동,
 *   적 COUNTER → attack), 동기 다단히트·반격 버스트 스태거 큐로 0ms 덮어쓰기 방지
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

    // url -> <img> 레이어 매핑 (standing은 기본 #pov-enemy-img 재사용, 추가 전용 상태만 형제 레이어 마운트)
    this.stateLayerMap = new Map();
    this.extraLayerEls = [];
    this.mountedEnemyKey = '';

    this.active = false;
    this.isEnemyTurn = false;
    this.currentEnemy = { enemyId: null, enemyName: '' };
    this.currentMotionProfile = getEnemyMotionProfile();
    this.currentState = 'standing';
    this.lastIsFallback = true;
    this.hitAltToggle = false;
    this.stateResetTimer = null;
    this.hitstopTimer = null;

    // 동기 다단히트(001/901) · 피격 직후 반격(COUNTER) 0ms 덮어쓰기 방지용 스태거 큐
    this.fxQueue = [];
    this.fxQueueTimer = null;
    this.lastBurstActionTs = 0;
    this.lastScheduledTag = '';
    this.sameTagBurstCount = 0;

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

    if (this.enemyImgEl) {
      this.enemyImgEl.classList.add('pov-enemy-state-img', 'is-active');
      this.enemyImgEl.dataset.layerRole = 'standing';
    }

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
        // 턴 전환 시 비정상적으로 스탠딩 외 상태가 남아있다면 즉시 복귀 보장
        if (!this.stateResetTimer && !this.fxQueueTimer && this.fxQueue.length === 0 && this.currentState !== 'standing') {
          this._clearMotionClasses();
          if (!this.enemyWrapEl?.classList.contains('is-dead')) {
            this.renderEnemyPortrait('standing');
          }
        }
      }),
      this.events.on('stage:combatEnd', ({ victory } = {}) => {
        if (this.enemyWrapEl && victory) {
          this._clearQueue();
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

  _scaleDuration(ms, { isDedicated = false } = {}) {
    const speed = Number(this.getBattleSpeed?.() || 1);
    const profScale = isDedicated ? Number(this.currentMotionProfile?.durScale || 1) : 1;
    const baseMs = Math.round(ms * profScale);
    if (speed !== 2) return baseMs;
    const minFloor = isDedicated ? 200 : 160;
    return Math.max(minFloor, Math.round(baseMs * 0.62));
  }

  /**
   * 7단계 B안: 적 아키타입 프로필 + 캐릭터별 CSS 변수 오버라이드를 #pov-enemy-wrap에 주입
   * - povFrame(--pov-offset-x/y, --pov-scale) 변수는 절대 건드리지 않고 모션 변수만 독립 갱신
   */
  _applyMotionProfile() {
    const profile = getEnemyMotionProfile(this.currentEnemy.enemyId, this.currentEnemy.enemyName);
    this.currentMotionProfile = profile;
    if (!this.enemyWrapEl) return profile;

    this.enemyWrapEl.dataset.motionProfile = profile.profileName;
    this.enemyWrapEl.style.setProperty('--motion-dur-scale', String(profile.durScale));
    Object.entries(profile.vars || {}).forEach(([k, v]) => {
      this.enemyWrapEl.style.setProperty(k, String(v));
    });
    return profile;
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
      'state-guard',
      'state-dot-hit',
      'state-flinch',
      'state-evade',
      'state-cast',
      'state-block',
      'state-hitstop',
      'hit-alt'
    );
  }

  _clearExtraLayers() {
    this.extraLayerEls.forEach((el) => {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    this.extraLayerEls = [];
    this.stateLayerMap.clear();
  }

  /**
   * 현재 조우한 적의 고유 상태 URL만 선마운트 (나나=4장, 기존 적=1장)
   * - 모든 레이어를 동일 위치에 중첩하고 .is-active 토글로 0프레임 무깜빡임 스왑 보장
   */
  _mountEnemyLayers() {
    if (!this.enemyWrapEl || !this.enemyImgEl) return;
    this._clearExtraLayers();

    const { byState, uniqueEntries } = AssetResolver.resolveAllEnemyStates({
      enemyId: this.currentEnemy.enemyId,
      enemyName: this.currentEnemy.enemyName
    });

    const standingRes = byState.standing;
    const standingUrl = standingRes?.src || null;
    this.mountedEnemyKey = `${this.currentEnemy.enemyId || ''}::${this.currentEnemy.enemyName || ''}`;

    // 기본 standing 레이어 (#pov-enemy-img 재사용)
    if (standingUrl) {
      if (this.enemyImgEl.getAttribute('src') !== standingUrl) {
        this.enemyImgEl.src = standingUrl;
      }
      this.enemyImgEl.alt = this.currentEnemy.enemyName || '적';
      this.enemyImgEl.classList.add('pov-enemy-state-img', 'is-active');
      this.enemyImgEl.dataset.layerUrl = standingUrl;
      this.enemyImgEl.dataset.resolvedState = 'standing';
      this.enemyImgEl.dataset.isFallback = '0';
      this.stateLayerMap.set(standingUrl, this.enemyImgEl);
      if (typeof this.enemyImgEl.decode === 'function') {
        this.enemyImgEl.decode().catch(() => {});
      }
    } else {
      this.enemyImgEl.removeAttribute('src');
    }

    // 추가 전용 상태 레이어만 선마운트 (중복 URL은 마운트하지 않음)
    uniqueEntries.forEach((entry) => {
      if (!entry.src || entry.src === standingUrl) return;
      this._ensureStateLayer(entry.src, entry.resolvedState, standingUrl);
    });

    this.enemyWrapEl.dataset.mountedLayers = String(this.stateLayerMap.size);
  }

  _ensureStateLayer(url, stateName, fallbackUrl) {
    if (!url || !this.enemyWrapEl) return null;
    if (this.stateLayerMap.has(url)) return this.stateLayerMap.get(url);

    const img = document.createElement('img');
    img.className = 'pov-enemy-img pov-enemy-state-img';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.decoding = 'async';
    img.dataset.layerRole = stateName || 'extra';
    img.dataset.layerUrl = url;
    img.src = url;
    img.onerror = () => {
      AssetResolver.markUrlFailed(url);
      this.stateLayerMap.delete(url);
      if (img.parentNode) img.parentNode.removeChild(img);
      const idx = this.extraLayerEls.indexOf(img);
      if (idx >= 0) this.extraLayerEls.splice(idx, 1);
      if (this.enemyWrapEl) {
        this.enemyWrapEl.dataset.mountedLayers = String(this.stateLayerMap.size);
        this.enemyWrapEl.dataset.isFallback = '1';
        this.enemyWrapEl.classList.add('is-fallback-motion');
      }
      if (fallbackUrl && this.stateLayerMap.has(fallbackUrl)) {
        this._activateLayerUrl(fallbackUrl);
      }
    };

    this.enemyWrapEl.appendChild(img);
    this.extraLayerEls.push(img);
    this.stateLayerMap.set(url, img);
    this.enemyWrapEl.dataset.mountedLayers = String(this.stateLayerMap.size);

    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
    return img;
  }

  _activateLayerUrl(targetUrl) {
    let activated = false;
    this.stateLayerMap.forEach((imgEl, url) => {
      const match = url === targetUrl;
      imgEl.classList.toggle('is-active', match);
      if (match) activated = true;
    });
    if (!activated && this.enemyImgEl) {
      this.enemyImgEl.classList.add('is-active');
    }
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
    this._clearQueue();
    this._clearTimers();
    this._clearMotionClasses();
    this.povEffects?.clearAll();

    if (this.enemyWrapEl) {
      this.enemyWrapEl.classList.remove('is-dead', 'is-targeted', 'has-armor', 'is-fallback-motion');
    }
    if (this.stageFrameEl) {
      this.stageFrameEl.classList.remove('is-enemy-turn', 'player-hit-flash');
    }

    this._applyMotionProfile();
    this._mountEnemyLayers();
    this.renderEnemyPortrait('standing');
  }

  _handleExit() {
    this.active = false;
    this.isEnemyTurn = false;
    this._clearQueue();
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
      this._clearQueue();
      this._applyMotionProfile();
      this._mountEnemyLayers();
      this.renderEnemyPortrait('standing');
    }

    if (this.enemyWrapEl) {
      const dead = (e.hp || 0) <= 0;
      this.enemyWrapEl.classList.toggle('is-dead', dead);
      this.enemyWrapEl.classList.toggle('has-armor', (e.armor || 0) > 0 && !dead);
    }
  }

  /**
   * 적 4상태 포트레이트 전환 + 캐릭터별/상태별 프레이밍(povFrame) + 무깜빡임 레이어 활성화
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
      const { scale = 1.21, offsetX = 0, offsetY = 20.5, anchorY = 0 } = resolved.povFrame;
      this.enemyWrapEl.style.setProperty('--pov-scale', String(scale));
      this.enemyWrapEl.style.setProperty('--pov-offset-x', `${offsetX}%`);
      this.enemyWrapEl.style.setProperty('--pov-offset-y', `${offsetY}%`);
      this.enemyWrapEl.style.setProperty('--pov-anchor-y', `${anchorY}%`);
      this.enemyWrapEl.dataset.requestedState = resolved.requestedState;
      this.enemyWrapEl.dataset.resolvedState = resolved.resolvedState;
      this.enemyWrapEl.dataset.isFallback = resolved.isFallback ? '1' : '0';
      this.enemyWrapEl.classList.toggle('is-fallback-motion', Boolean(resolved.isFallback));
    }

    if (this.enemyImgEl) {
      if (resolved.src) {
        // 런타임 동적 등록(테스트/핫로드)된 신규 URL도 즉시 멀티 레이어에 편입
        if (!this.stateLayerMap.has(resolved.src)) {
          if (this.stateLayerMap.size === 0) {
            this.enemyImgEl.src = resolved.src;
            this.enemyImgEl.dataset.layerUrl = resolved.src;
            this.stateLayerMap.set(resolved.src, this.enemyImgEl);
            if (this.enemyWrapEl) this.enemyWrapEl.dataset.mountedLayers = '1';
          } else {
            this._ensureStateLayer(resolved.src, resolved.resolvedState, resolved.fallbackSrc);
          }
        }
        this._activateLayerUrl(resolved.src);
        this.enemyImgEl.alt = this.currentEnemy.enemyName || '적';
        this.enemyImgEl.dataset.resolvedState = resolved.resolvedState;
        this.enemyImgEl.dataset.isFallback = resolved.isFallback ? '1' : '0';
      } else {
        this.enemyImgEl.removeAttribute('src');
      }
    }

    return resolved;
  }

  /**
   * 적 4상태 전환 (standing / attack / hit / guard) + isFallback 강도 이원화 + 히트스톱 + 다단히트 교차 흔들림
   */
  triggerEnemyState(state, durationMs = 380, { withHitstop = false, motionOverride = null } = {}) {
    if (!this.enemyWrapEl || this.enemyWrapEl.classList.contains('is-dead')) return null;

    const resolved = this.renderEnemyPortrait(state);
    const isDedicated = !resolved.isFallback && state !== 'standing';
    const scaledMs = this._scaleDuration(durationMs, { isDedicated });

    this._clearTimers();
    this._clearMotionClasses();

    const applyMotion = () => {
      if (!this.enemyWrapEl || this.enemyWrapEl.classList.contains('is-dead')) return;
      this.enemyWrapEl.classList.remove('state-hitstop');
      void this.enemyWrapEl.offsetWidth;

      if (motionOverride) {
        this.enemyWrapEl.classList.add(`state-${motionOverride}`);
        return;
      }
      if (state === 'hit') {
        this.hitAltToggle = !this.hitAltToggle;
        this.enemyWrapEl.classList.add('state-hit');
        if (this.hitAltToggle) this.enemyWrapEl.classList.add('hit-alt');
      } else if (state === 'attack') {
        this.enemyWrapEl.classList.add('state-attack');
      } else if (state === 'guard') {
        this.enemyWrapEl.classList.add('state-guard');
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
   * 비공격/도트(폴백)/회피용 경량 모션 (타이머 종료 시 반드시 standing 상태 복귀 보장)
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
      if (!this.enemyWrapEl?.classList.contains('is-dead') && this.currentState !== 'standing') {
        this.renderEnemyPortrait('standing');
      }
    }, scaledMs);
  }

  _hasActiveExpressivePose() {
    return this.currentState !== 'standing' || this.fxQueue.length > 0 || Boolean(this.fxQueueTimer);
  }

  /**
   * 동기 다단히트(001/901) 및 피격→반격 버스트 스태거 스케줄러
   * - 일반 단타는 0ms 즉시 실행
   * - 40ms 이내 연속 도착 시: 서로 다른 상태(guard→hit, hit→attack)는 130ms(2배속 85ms) 간격으로 순차 표시,
   *   동일 상태 다단히트는 최대 3회 펄스(75ms/50ms)로 압축해 끊김 없이 유지
   */
  _dispatchEnemyAction(tag, fn) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const isBurst = (now - this.lastBurstActionTs) < 40 || this.fxQueue.length > 0 || Boolean(this.fxQueueTimer);

    if (!isBurst) {
      this.lastBurstActionTs = now;
      this.lastScheduledTag = tag;
      this.sameTagBurstCount = 1;
      return fn();
    }

    const speed = Number(this.getBattleSpeed?.() || 1);
    const sameTag = tag === this.lastScheduledTag;

    if (sameTag) {
      this.sameTagBurstCount += 1;
      // 10연타(901) 등 동일 상태 폭발 시 최대 3회 스태거 펄스까지만 적재해 과부하 방지
      if (this.sameTagBurstCount > 3) return null;
      const delay = speed === 2 ? 50 : 75;
      this.fxQueue.push({ tag, delay, fn });
    } else {
      this.lastScheduledTag = tag;
      this.sameTagBurstCount = 1;
      const delay = speed === 2 ? 85 : 130;
      this.fxQueue.push({ tag, delay, fn });
    }

    this.lastBurstActionTs = now;
    this._pumpFxQueue();
    return null;
  }

  _pumpFxQueue() {
    if (this.fxQueueTimer || this.fxQueue.length === 0) return;
    const next = this.fxQueue.shift();
    this.fxQueueTimer = setTimeout(() => {
      this.fxQueueTimer = null;
      if (!this.active || this.enemyWrapEl?.classList.contains('is-dead')) {
        this._clearQueue();
        return;
      }
      next.fn();
      this._pumpFxQueue();
    }, next.delay);
  }

  _clearQueue() {
    if (this.fxQueueTimer) {
      clearTimeout(this.fxQueueTimer);
      this.fxQueueTimer = null;
    }
    this.fxQueue = [];
    this.lastScheduledTag = '';
    this.sameTagBurstCount = 0;
  }

  /**
   * 6단계 표준 4상태(standing / attack / hit / guard) × (피해종류 × 대상) 정밀 매핑
   */
  _handleFx({ side, fxClass, meta = {} }) {
    const kind = meta.kind || '';
    const attackerSide = meta.attackerSide || null;

    // ── 1) 실명 회피 (MISS) ──
    if (kind === 'MISS') {
      if (side === 'enemy') {
        this._dispatchEnemyAction('evade', () => {
          this.triggerEnemyMicroMotion('evade', 300);
          this.povEffects?.spawnEvadeSwoosh('enemy');
        });
      } else {
        if (attackerSide === 'enemy' || this.isEnemyTurn) {
          this._dispatchEnemyAction('attack', () => {
            this.triggerEnemyState('attack', 340);
            this.povEffects?.spawnEvadeSwoosh('player');
          });
        } else {
          this.povEffects?.spawnEvadeSwoosh('player');
        }
      }
      return;
    }

    // ── 2) 방어막 완전 차단 (BLOCKED) — 1A: 적 방어 성공 시 guard 상태 발동 ──
    if (kind === 'BLOCKED') {
      if (side === 'enemy') {
        this._dispatchEnemyAction('guard', () => {
          const probe = AssetResolver.resolveEnemyPortrait({
            enemyId: this.currentEnemy.enemyId,
            enemyName: this.currentEnemy.enemyName,
            state: 'guard'
          });
          this.triggerEnemyState('guard', probe.isFallback ? 320 : 440);
          this.povEffects?.spawnBlockDeflect('enemy');
        });
      } else {
        // 적의 공격을 방어했을 때만 적 돌진 (자해 045 방어 시에는 적 정지!)
        if (attackerSide === 'enemy' && !meta.isSelfHarm) {
          this._dispatchEnemyAction('attack', () => {
            this.triggerEnemyState('attack', 440);
            this.povEffects?.spawnBlockDeflect('player');
          });
        } else {
          this.povEffects?.spawnBlockDeflect('player');
        }
      }
      return;
    }

    // ── 3) 자해 (SELF_HARM: 017 설산의 독배, 019, 045 피해망상) — 플레이어 자해 시 적 정지! ──
    if (kind === 'SELF_HARM') {
      if (side === 'player') {
        this.povEffects?.spawnSelfHarmPulse();
      } else {
        this._dispatchEnemyAction('dot-hit', () => {
          const probe = AssetResolver.resolveEnemyPortrait({
            enemyId: this.currentEnemy.enemyId,
            enemyName: this.currentEnemy.enemyName,
            state: 'hit'
          });
          if (!probe.isFallback) {
            this.triggerEnemyState('hit', 400, { withHitstop: false, motionOverride: 'dot-hit' });
          } else {
            this.triggerEnemyMicroMotion('flinch', 300);
          }
        });
      }
      return;
    }

    // ── 4) 반격 (COUNTER: 도깨비바늘 / 바바야가) — 3A: 적 반격 시 attack 포즈 발동 ──
    if (kind === 'COUNTER') {
      if (side === 'enemy') {
        this._dispatchEnemyAction('hit', () => {
          this.triggerEnemyState('hit', 420, { withHitstop: false });
          this.povEffects?.spawnCounterBeam('up', '#7ee787');
        });
      } else {
        this._dispatchEnemyAction('attack', () => {
          this.triggerEnemyState('attack', 440);
          this.povEffects?.spawnCounterBeam('down', '#ff8a75');
        });
      }
      return;
    }

    // ── 5) 상태이상 지속 피해 (STATUS_DOT) & 체력 상실 (HP_LOSS) — 3A ──
    if (kind === 'STATUS_DOT' || kind === 'HP_LOSS') {
      const isHpLoss = kind === 'HP_LOSS';
      if (side === 'enemy') {
        this._dispatchEnemyAction('dot-hit', () => {
          const probe = AssetResolver.resolveEnemyPortrait({
            enemyId: this.currentEnemy.enemyId,
            enemyName: this.currentEnemy.enemyName,
            state: 'hit'
          });
          if (!probe.isFallback) {
            // 전용 hit 일러스트 보유 적(나나 등): 움찔 표정 노출 + 뒤로 살짝 기울었다 복귀(히트스톱 없음)
            this.triggerEnemyState('hit', 400, { withHitstop: false, motionOverride: 'dot-hit' });
          } else {
            // 스탠딩 1장 폴백 적: 기존 경량 flinch 유지 (과한 흔들림 방지)
            this.triggerEnemyMicroMotion('flinch', 300);
          }
          this.povEffects?.spawnStatusAffliction('enemy', isHpLoss);
        });
      } else {
        // 플레이어가 도트/상실 피해를 입을 때 적은 움직이지 않고 가장자리 맥동만 재생
        this.povEffects?.spawnStatusAffliction('player', isHpLoss);
      }
      return;
    }

    // ── 6) 직접 공격 타격 (ATTACK_STRIKE) ──
    if (kind === 'ATTACK_STRIKE') {
      if (side === 'enemy') {
        this._dispatchEnemyAction('hit', () => {
          const probe = AssetResolver.resolveEnemyPortrait({
            enemyId: this.currentEnemy.enemyId,
            enemyName: this.currentEnemy.enemyName,
            state: 'hit'
          });
          const res = this.triggerEnemyState('hit', probe.isFallback ? 420 : 460, { withHitstop: true });
          this.povEffects?.spawnEnemySlash({
            color: '#ff8b9e',
            heavy: Boolean(res?.isFallback),
            flip: this.hitAltToggle
          });
        });
      } else {
        if (attackerSide === 'enemy') {
          this._dispatchEnemyAction('attack', () => {
            const probe = AssetResolver.resolveEnemyPortrait({
              enemyId: this.currentEnemy.enemyId,
              enemyName: this.currentEnemy.enemyName,
              state: 'attack'
            });
            const res = this.triggerEnemyState('attack', probe.isFallback ? 440 : 480);
            this.povEffects?.spawnPlayerHit({ color: '#ff4d68', heavy: Boolean(res?.isFallback) });
          });
        } else {
          this.povEffects?.spawnPlayerHit({ color: '#ff4d68', heavy: false });
        }
      }
      return;
    }

    // ── 7) 비타격 스킬 피해 (SKILL_BURST / 일반 fx-red) ──
    if (kind === 'SKILL_BURST' || fxClass === 'fx-red') {
      if (side === 'enemy') {
        this._dispatchEnemyAction('hit', () => {
          const probe = AssetResolver.resolveEnemyPortrait({
            enemyId: this.currentEnemy.enemyId,
            enemyName: this.currentEnemy.enemyName,
            state: 'hit'
          });
          this.triggerEnemyState('hit', probe.isFallback ? 400 : 440, { withHitstop: false });
          this.povEffects?.spawnEnemySlash({ color: '#f2c16b', heavy: false, flip: this.hitAltToggle });
        });
      } else {
        if (attackerSide === 'enemy') {
          this._dispatchEnemyAction('attack', () => {
            this.triggerEnemyState('attack', 460);
            this.povEffects?.spawnPlayerHit({ color: '#ff5268', heavy: false });
          });
        } else {
          this.povEffects?.spawnPlayerHit({ color: '#ff5268', heavy: false });
        }
      }
      return;
    }

    // ── 8) 적 방어 스킬 시전 (ARMOR) — 1A: 전용 guard 일러 보유 시 guard 포즈 + 방어 오라 ──
    if (side === 'enemy' && kind === 'ARMOR') {
      this._dispatchEnemyAction('guard', () => {
        const probe = AssetResolver.resolveEnemyPortrait({
          enemyId: this.currentEnemy.enemyId,
          enemyName: this.currentEnemy.enemyName,
          state: 'guard'
        });
        if (!probe.isFallback) {
          this.triggerEnemyState('guard', 440);
        } else {
          this.triggerEnemyMicroMotion('cast', 360);
        }
        this.povEffects?.spawnCastAura('#6fd4ff');
      });
      return;
    }

    // ── 9) 적 비공격 턴 (회복/버프/디버프 스킬) ──
    // ※ 이미 attack/hit/guard 등 전용 포즈가 진행·예약 중이면 부가 상태이상 적용이 포즈 복귀 타이머를
    //    가로채거나 끊지 않도록 2D 오라/비네팅만 중첩 재생한다 (부패한 이빨·시체 껍질 멈춤 근본 해결).
    if (side === 'enemy' && (kind === 'HEAL' || fxClass === 'fx-blue' || fxClass === 'fx-green' || fxClass === 'fx-yellow')) {
      const col = kind === 'HEAL' || fxClass === 'fx-green'
        ? '#7ee787'
        : (fxClass === 'fx-yellow' ? '#f2c16b' : '#6fd4ff');
      if (this._hasActiveExpressivePose()) {
        this.povEffects?.spawnCastAura(col);
      } else {
        this._dispatchEnemyAction('cast', () => {
          this.triggerEnemyMicroMotion('cast', 360);
          this.povEffects?.spawnCastAura(col);
        });
      }
      return;
    }

    if (side === 'player' && fxClass === 'fx-purple' && this.isEnemyTurn) {
      if (this._hasActiveExpressivePose()) {
        this.povEffects?.spawnStatusAffliction('player', false);
      } else {
        this._dispatchEnemyAction('cast', () => {
          this.triggerEnemyMicroMotion('cast', 340);
          this.povEffects?.spawnStatusAffliction('player', false);
        });
      }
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
    this._clearExtraLayers();
    this.unsubscribers.forEach((fn) => fn());
    this.unsubscribers = [];
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener('resize', this._onResize);
    }
  }
}
