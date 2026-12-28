import { CardDB } from '../data/cards.js';
import { SFX } from '../audio/sfx.js';
import { AssetResolver } from './assetResolver.js';
import { resolveCardVfxPlan } from './cardVfxConfig.js';

/**
 * ============================================================================
 * CutinOverlay (4단계 — 3계층 카드 컷인 & 지속 환경 필터 통합 컨트롤러)
 * - Tier 0: 컷인 생략, 즉발 FX + 일반 카드 SFX만 재생 (009 숭고 흰색 정화 파동 포함)
 * - Tier 1: 기존 #combat-cutin-layer 가로 띠지 배너 통합 (008은 0.35초 슬림 단축)
 * - Tier 2: #pov-tier2-cutin 사선/모따기 일러스트 박스 슬라이드인 (누끼 불필요, object-fit: cover)
 *   · AssetResolver.resolveCardArtwork() 자동 연동 (이미지 → SVG 문장 자동 폴백)
 * - 지속 환경 오버레이 (#pov-env-overlay): stage:sync의 player.statuses에 자동 연동
 *   · CTX_SEEKER (044 신성의식 4턴): 화면 외곽 은은한 황금 성광 테두리
 *   · CTX_MIST_FORTRESS (030 안개얼음성채 2턴): 화면 외곽 서리(Frost) 비네팅
 *   · CTX_TEMPEST (047 폭풍검): Three.js 3D 폭우와 공존 (WebGL 미사용 시 2D 빗줄기 자동 폴백)
 * ============================================================================
 */
export class CutinOverlay {
  constructor({ events, povEffects = null, getBattleSpeed = () => 1 } = {}) {
    this.events = events;
    this.povEffects = povEffects;
    this.getBattleSpeed = getBattleSpeed;

    this.screenEl = null;
    this.tier1El = null;
    this.tier2El = null;
    this.envEl = null;

    this.tier1Timer = null;
    this.tier2Timer = null;
    this.lastResult = null;
    this.unsubscribers = [];
  }

  mount(screenEl) {
    if (!screenEl) return;
    this.screenEl = screenEl;
    this.tier1El = document.getElementById('combat-cutin-layer');
    this.tier2El = document.getElementById('pov-tier2-cutin');
    this.envEl = document.getElementById('pov-env-overlay');

    if (this.events) {
      this.unsubscribers.push(
        this.events.on('stage:cardPlay', (payload) => this.handleCardPlay(payload || {})),
        this.events.on('stage:bossCutIn', (payload) => this.playTier1Banner({
          eyebrow: payload?.eyebrow || 'BOSS OVERDRIVE // WARNING',
          title: payload?.title || '페이즈 전환',
          tone: payload?.tone || 'crimson',
          accent: payload?.accent || '#ff6b86',
          bg: payload?.bg || 'rgba(46, 12, 22, 0.96)',
          glow: payload?.glow || 'rgba(255, 107, 134, 0.65)',
          durationMs: payload?.durationMs || 760
        })),
        this.events.on('stage:sync', (data) => this.syncEnvironment(data || {})),
        this.events.on('stage:enter', () => this.reset()),
        this.events.on('stage:exit', () => this.reset())
      );
    }
  }

  _scaleDuration(ms) {
    const speed = Number(this.getBattleSpeed?.() || 1);
    return speed === 2 ? Math.max(240, Math.round(ms * 0.68)) : ms;
  }

  handleCardPlay(payload) {
    const cardId = String(payload.cardId || '');
    const cardType = payload.cardType || CardDB[cardId]?.type || 'MAGIC';
    const cardName = payload.cardName || CardDB[cardId]?.name || '';

    const plan = resolveCardVfxPlan(cardId, payload);
    this.lastResult = {
      cardId,
      cardName,
      tier: plan.tier,
      slim: Boolean(plan.slim),
      conditionSkipped: plan.conditionSkipped || null,
      instantFx: plan.instantFx || null,
      screenFx: plan.screenFx || null,
      ts: Date.now()
    };

    if (plan.tier === 0) {
      SFX.cardPlay(cardType);
      if (plan.instantFx && this.povEffects) {
        this.povEffects.triggerNamedFx(plan.instantFx);
      }
      return this.lastResult;
    }

    if (plan.tier === 1) {
      this.playTier1Banner({
        eyebrow: plan.eyebrow,
        title: cardName,
        tone: plan.tone,
        accent: plan.accent,
        bg: plan.bg,
        glow: plan.glow,
        durationMs: plan.durationMs || 680,
        slim: Boolean(plan.slim)
      });
      if (plan.instantFx && this.povEffects) {
        this.povEffects.triggerNamedFx(plan.instantFx);
      }
      return this.lastResult;
    }

    if (plan.tier === 2) {
      this.playTier2SlideIn({
        cardId,
        cardName,
        eyebrow: plan.eyebrow,
        tone: plan.tone,
        accent: plan.accent,
        glow: plan.glow,
        slideSide: plan.slideSide || 'left',
        durationMs: plan.durationMs || 620
      });
      if (plan.screenFx && this.povEffects) {
        this.povEffects.triggerNamedFx(plan.screenFx);
      }
      return this.lastResult;
    }

    return this.lastResult;
  }

  /**
   * Tier 1: 가로 선언형 띠지 배너 (#combat-cutin-layer, 008은 0.35초 슬림 단축 지원)
   */
  playTier1Banner({
    eyebrow = 'SIGNATURE ART',
    title = '',
    tone = 'gold',
    accent = '#f2c16b',
    bg = 'rgba(28, 22, 16, 0.94)',
    glow = 'rgba(242, 193, 107, 0.55)',
    durationMs = 680,
    slim = false
  } = {}) {
    if (!this.tier1El || !title) return;
    const eyeEl = document.getElementById('cutin-eyebrow');
    const titleEl = document.getElementById('cutin-title');
    if (!titleEl) return;

    const scaledMs = this._scaleDuration(durationMs);
    const durSec = (scaledMs / 1000).toFixed(2);

    this.tier1El.style.setProperty('--cutin-accent', accent);
    this.tier1El.style.setProperty('--cutin-bg', bg);
    this.tier1El.style.setProperty('--cutin-glow', glow);
    this.tier1El.style.setProperty('--cutin-dur', `${durSec}s`);
    this.tier1El.classList.toggle('is-slim', Boolean(slim));
    if (eyeEl) eyeEl.textContent = eyebrow;
    titleEl.textContent = title;

    this.tier1El.classList.remove('active');
    void this.tier1El.offsetWidth;
    this.tier1El.classList.add('active');

    if (slim) SFX.cardPlay('ATTACK');
    else SFX.cutIn(tone);

    if (this.tier1Timer) clearTimeout(this.tier1Timer);
    this.tier1Timer = setTimeout(() => {
      this.tier1Timer = null;
      this.tier1El?.classList.remove('active', 'is-slim');
    }, scaledMs + 40);
  }

  /**
   * Tier 2: 중하단 좌/우 각진 사선 일러스트 박스 슬라이드인 (누끼 불필요, object-fit: cover 크롭)
   */
  playTier2SlideIn({
    cardId,
    cardName = '',
    eyebrow = 'OVERDRIVE',
    tone = 'gold',
    accent = '#f2c16b',
    glow = 'rgba(242, 193, 107, 0.72)',
    slideSide = 'left',
    durationMs = 620
  } = {}) {
    if (!this.tier2El) return;
    const cardDef = CardDB[String(cardId)] || { id: cardId, name: cardName, type: 'MAGIC' };
    const art = AssetResolver.resolveCardArtwork(cardDef, { svgSize: 78 });
    const scaledMs = this._scaleDuration(durationMs);
    const durSec = (scaledMs / 1000).toFixed(2);

    const artVisualHtml = art.hasImage
      ? `<img class="tier2-art-img" src="${art.src}" alt="${cardName}" style="object-position: ${art.focalX}% ${art.focalY}%; transform: scale(${Math.max(1.12, art.zoom || 1)}); transform-origin: ${art.focalX}% ${art.focalY}%;">`
      : `<div class="tier2-art-svg-fallback">${art.fallbackSvg}</div>`;

    this.tier2El.innerHTML = `
      <div class="tier2-cutin-box from-${slideSide}">
        <div class="tier2-art-frame">
          ${artVisualHtml}
          <div class="tier2-art-vignette"></div>
        </div>
        <div class="tier2-caption">
          <span class="tier2-eyebrow">${eyebrow}</span>
          <strong class="tier2-title">${cardName || cardDef.name}</strong>
        </div>
      </div>
    `;

    this.tier2El.style.setProperty('--t2-accent', accent);
    this.tier2El.style.setProperty('--t2-glow', glow);
    this.tier2El.style.setProperty('--t2-dur', `${durSec}s`);

    this.tier2El.classList.remove('active', 'from-left', 'from-right');
    void this.tier2El.offsetWidth;
    this.tier2El.classList.add('active', `from-${slideSide}`);

    SFX.cutIn(tone);

    if (this.tier2Timer) clearTimeout(this.tier2Timer);
    this.tier2Timer = setTimeout(() => {
      this.tier2Timer = null;
      if (this.tier2El) {
        this.tier2El.classList.remove('active', 'from-left', 'from-right');
        this.tier2El.innerHTML = '';
      }
    }, scaledMs + 60);
  }

  /**
   * 지속 환경 필터 동기화 (stage:sync의 player.statuses 기반 — 턴 만료·해제 자동 동기화)
   */
  syncEnvironment(data) {
    if (!this.envEl) return;
    const pStatuses = data?.player?.statuses || [];
    const eStatuses = data?.enemy?.statuses || [];
    const hasPlayer = (id) => pStatuses.some((s) => s.id === id && (s.stacks || 0) > 0);
    const hasAny = (id) => hasPlayer(id) || eStatuses.some((s) => s.id === id && (s.stacks || 0) > 0);

    const hasSeeker = hasPlayer('CTX_SEEKER');
    const hasFrost = hasPlayer('CTX_MIST_FORTRESS');
    const hasTempest = hasAny('CTX_TEMPEST');
    const webglActive = Boolean(this.screenEl?.classList.contains('three-active'));

    this.envEl.classList.toggle('env-seeker', hasSeeker);
    this.envEl.classList.toggle('env-frost', hasFrost);
    this.envEl.classList.toggle('env-tempest', hasTempest);
    // WebGL 3D 폭우가 활성화되지 않은 폴백 환경에서만 2D 빗줄기 레이어 활성화 (중복 방지)
    this.envEl.classList.toggle('env-tempest-2d', hasTempest && !webglActive);
  }

  reset() {
    if (this.tier1Timer) { clearTimeout(this.tier1Timer); this.tier1Timer = null; }
    if (this.tier2Timer) { clearTimeout(this.tier2Timer); this.tier2Timer = null; }
    this.tier1El?.classList.remove('active', 'is-slim');
    if (this.tier2El) {
      this.tier2El.classList.remove('active', 'from-left', 'from-right');
      this.tier2El.innerHTML = '';
    }
    this.envEl?.classList.remove('env-seeker', 'env-frost', 'env-tempest', 'env-tempest-2d');
  }
}
