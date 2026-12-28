import {
  ENEMY_PORTRAIT_STATES,
  ENEMY_STATE_ASSETS,
  CARD_ART_ASSETS,
  CARD_FRAME_ASSETS,
  getAssetUrl,
  getEnemyBaseSlug,
  getPovFrame,
  getCharacterVisual,
  getCoreAssetUrls
} from '../config/assets.js';
import { getCardSvgIcon } from './iconLibrary.js';

/**
 * ============================================================================
 * AssetResolver (적 3상태 폴백 · 카드 아트워크 폴백 · 지연 로딩 전담 모듈)
 * - appUI.js와 완전히 독립된 에셋 표현 계층
 * - 적 3상태(standing / attack / hit) 해석 우선순위:
 *   1) ENEMY_STATE_ASSETS[enemyId]?.[state]
 *   2) ENEMY_STATE_ASSETS[baseSlug]?.[state]
 *   3) 미등록/로드 실패 시 standing으로 자동 폴백 + isFallback: true 반환
 * - 카드 일러스트 해석 우선순위:
 *   1) CARD_ART_ASSETS[cardId] 등록 이미지 (로드 실패 시 즉시 SVG 폴백 전환)
 *   2) 미등록 시 iconLibrary.js 고유 SVG 문장 즉시 렌더링
 * - Lazy Preload: 부팅 시 90MB 전량 로드 대신 코어 에셋만 선로딩, 전투 진입 시 해당 적만 프리로드
 * ============================================================================
 */

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export const AssetResolver = {
  ENEMY_STATES: ENEMY_PORTRAIT_STATES,

  loadedUrls: new Set(),
  failedUrls: new Set(),
  inflightPromises: new Map(),

  // 런타임/동적 에셋 등록 (추후 외부 JSON 매니페스트나 테스트 주입용)
  registerEnemyStateAsset(key, state, url) {
    if (!key || !state || !url) return;
    if (!ENEMY_STATE_ASSETS[key]) ENEMY_STATE_ASSETS[key] = {};
    ENEMY_STATE_ASSETS[key][state] = url;
    this.failedUrls.delete(url);
  },

  registerCardArtAsset(cardId, entry) {
    if (!cardId || !entry) return;
    CARD_ART_ASSETS[String(cardId)] = entry;
    const url = typeof entry === 'string' ? entry : entry.src;
    if (url) this.failedUrls.delete(url);
  },

  registerCardFrameAsset(cardType, url) {
    if (!cardType || !url) return;
    const key = String(cardType).toLowerCase();
    CARD_FRAME_ASSETS[key] = url;
    this.failedUrls.delete(url);
  },

  markUrlFailed(url) {
    if (!url) return;
    this.failedUrls.add(url);
    this.loadedUrls.delete(url);
  },

  _lookupStateUrl(enemyId, baseSlug, state) {
    const candidates = [
      enemyId ? ENEMY_STATE_ASSETS[enemyId]?.[state] : null,
      baseSlug ? ENEMY_STATE_ASSETS[baseSlug]?.[state] : null
    ].filter(Boolean);

    for (const url of candidates) {
      if (!this.failedUrls.has(url)) return url;
    }
    return null;
  },

  /**
   * 적 캐릭터 상태별 포트레이트 해석 (미구현 상태 요청 시 standing으로 자동 폴백)
   * @param {{ enemyId?: string|null, enemyName?: string, state?: string }} params
   */
  resolveEnemyPortrait({ enemyId = null, enemyName = '', state = 'standing' } = {}) {
    const requestedState = String(state || 'standing');
    const baseSlug = getEnemyBaseSlug(enemyId, enemyName);
    const povFrame = getPovFrame(enemyName, enemyId, requestedState);
    const visual = getCharacterVisual(enemyName, 'enemy');

    // 기준 standing URL 결정 (확장 매니페스트 우선 -> 기존 SpriteMap 폴백)
    const standingUrl =
      this._lookupStateUrl(enemyId, baseSlug, 'standing') ||
      getAssetUrl(enemyName) ||
      null;

    // 요청 상태 URL 조회
    const exactStateUrl = this._lookupStateUrl(enemyId, baseSlug, requestedState);

    if (exactStateUrl) {
      return {
        src: exactStateUrl,
        fallbackSrc: standingUrl,
        requestedState,
        resolvedState: requestedState,
        isFallback: false,
        assetKey: enemyId || baseSlug || enemyName,
        baseSlug,
        povFrame,
        visual
      };
    }

    // 요청 상태 에셋이 없거나 로드 실패한 경우 standing으로 자동 폴백
    return {
      src: standingUrl,
      fallbackSrc: standingUrl,
      requestedState,
      resolvedState: 'standing',
      isFallback: requestedState !== 'standing',
      assetKey: enemyId || baseSlug || enemyName,
      baseSlug,
      povFrame,
      visual
    };
  },

  /**
   * 적 4상태(standing / attack / hit / guard) 전체 해석 결과 + 고유 URL 목록 반환
   * - POVStage가 고유 URL만 선마운트(나나=4장, 기존 적=1장)하여 무깜빡임 스왑을 구현할 때 사용
   */
  resolveAllEnemyStates({ enemyId = null, enemyName = '', states = ENEMY_PORTRAIT_STATES } = {}) {
    const byState = {};
    const uniqueUrlMap = new Map();
    states.forEach((st) => {
      const res = this.resolveEnemyPortrait({ enemyId, enemyName, state: st });
      byState[st] = res;
      if (res.src && !uniqueUrlMap.has(res.src)) {
        uniqueUrlMap.set(res.src, res);
      }
    });
    return {
      byState,
      uniqueEntries: [...uniqueUrlMap.values()],
      hasDedicatedMultiState: uniqueUrlMap.size > 1
    };
  },

  /**
   * 카드 일러스트 해석 (등록 이미지 우선 -> 미등록/실패 시 기존 SVG 아이콘 폴백)
   */
  resolveCardArtwork(card, { svgSize = 30 } = {}) {
    const cardId = String(card?.id || '');
    const entry = CARD_ART_ASSETS[cardId] || null;
    const rawSrc = typeof entry === 'string' ? entry : (entry?.src || null);
    const focalX = typeof entry === 'object' && entry && Number.isFinite(entry.focalX) ? entry.focalX : 50;
    const focalY = typeof entry === 'object' && entry && Number.isFinite(entry.focalY) ? entry.focalY : 35;
    const zoom = typeof entry === 'object' && entry && Number.isFinite(entry.zoom) ? entry.zoom : 1;
    const hasImage = Boolean(rawSrc && !this.failedUrls.has(rawSrc));
    const fallbackSvg = getCardSvgIcon(card, svgSize);

    return {
      cardId,
      hasImage,
      src: hasImage ? rawSrc : null,
      focalX,
      focalY,
      zoom,
      fallbackSvg
    };
  },

  /**
   * 카드 아트워크 슬롯 HTML 생성 (이미지 존재 시 <img> + 숨김 SVG 폴백, 미존재 시 SVG 즉시 출력)
   */
  renderCardArtworkSlotHtml(card, { svgSize = 30, extraClass = '' } = {}) {
    const art = this.resolveCardArtwork(card, { svgSize });
    const safeName = escapeAttr(card?.name || '카드');
    const cls = ['card-art-slot', art.hasImage ? 'has-image' : 'is-svg-fallback', extraClass].filter(Boolean).join(' ');

    if (art.hasImage) {
      const safeSrc = escapeAttr(art.src);
      const safeId = escapeAttr(art.cardId);
      const transformStyle = art.zoom !== 1 ? ` transform: scale(${art.zoom}); transform-origin: ${art.focalX}% ${art.focalY}%;` : '';
      return `
        <div class="${cls}" data-card-art-id="${safeId}">
          <img class="card-art-img" src="${safeSrc}" alt="${safeName}" loading="lazy" decoding="async" style="object-position: ${art.focalX}% ${art.focalY}%;${transformStyle}" onerror="window.AssetResolver && window.AssetResolver.handleCardImgError(this, '${safeId}', '${safeSrc}')">
          <span class="card-art-emblem card-art-fallback hidden">${art.fallbackSvg}</span>
        </div>
      `;
    }

    return `
      <div class="${cls}" data-card-art-id="${escapeAttr(art.cardId)}">
        <span class="card-art-emblem">${art.fallbackSvg}</span>
      </div>
    `;
  },

  /**
   * 카드 타입별 외부 프레임 이미지 해석 (assets/frames/{type}.webp|png 등록 시 CSS 프레임 대체)
   * - 지원 타입: 'attack' | 'magic' | 'skill' | 'token'
   */
  resolveCardFrame(cardType = 'attack') {
    const norm = String(cardType || 'attack').toLowerCase();
    const candidates = norm === 'magic' ? ['magic', 'skill'] : [norm];
    for (const key of candidates) {
      const entry = CARD_FRAME_ASSETS[key];
      const rawSrc = typeof entry === 'string' ? entry : (entry?.src || null);
      if (rawSrc && !this.failedUrls.has(rawSrc)) {
        return { cardType: norm, hasFrameImage: true, src: rawSrc };
      }
    }
    return { cardType: norm, hasFrameImage: false, src: null };
  },

  /**
   * 카드 프레임 이미지 오버레이 HTML 생성 (미등록 시 빈 문자열 반환 → CSS 다크 판타지 프레임 유지)
   */
  renderCardFrameOverlayHtml(cardType = 'attack') {
    const frame = this.resolveCardFrame(cardType);
    if (!frame.hasFrameImage) return '';
    const safeSrc = escapeAttr(frame.src);
    const safeType = escapeAttr(frame.cardType);
    return `<img class="card-frame-overlay-img" src="${safeSrc}" alt="" aria-hidden="true" decoding="async" onerror="window.AssetResolver && window.AssetResolver.handleCardFrameError(this, '${safeType}', '${safeSrc}')">`;
  },

  /**
   * 카드 프레임 이미지 로드 실패 시 즉시 CSS 다크 판타지 프레임으로 자동 폴백
   */
  handleCardFrameError(imgEl, cardType, failedUrl) {
    this.markUrlFailed(failedUrl);
    if (!imgEl) return;
    const cardEl = imgEl.closest('.game-card');
    if (cardEl) cardEl.classList.remove('has-image-frame');
    imgEl.remove();
  },

  /**
   * 카드 이미지 런타임 로드 실패 시 즉시 SVG 폴백으로 전환
   */
  handleCardImgError(imgEl, cardId, failedUrl) {
    this.markUrlFailed(failedUrl);
    if (!imgEl) return;
    imgEl.classList.add('hidden');
    const slot = imgEl.closest('.card-art-slot');
    if (slot) {
      slot.classList.remove('has-image');
      slot.classList.add('is-svg-fallback');
      const fallbackEl = slot.querySelector('.card-art-fallback');
      if (fallbackEl) fallbackEl.classList.remove('hidden');
    }
  },

  /**
   * 적 상태 이미지 런타임 로드 실패 시 standing 이미지로 즉시 폴백
   */
  handleEnemyImgError(imgEl, failedUrl, fallbackSrc) {
    this.markUrlFailed(failedUrl);
    if (!imgEl) return;
    if (fallbackSrc && fallbackSrc !== failedUrl && imgEl.getAttribute('src') !== fallbackSrc) {
      imgEl.src = fallbackSrc;
      imgEl.dataset.resolvedState = 'standing';
      imgEl.dataset.isFallback = '1';
    }
  },

  /**
   * 단일 이미지 중복 방지 비동기 프리로드 (실패해도 예외를 던지지 않음)
   */
  preloadImage(url) {
    if (!url) return Promise.resolve({ url: null, ok: false });
    if (this.loadedUrls.has(url)) return Promise.resolve({ url, ok: true, cached: true });
    if (this.failedUrls.has(url)) return Promise.resolve({ url, ok: false, cached: true });
    if (this.inflightPromises.has(url)) return this.inflightPromises.get(url);

    if (typeof Image === 'undefined') {
      return Promise.resolve({ url, ok: true, skipped: true });
    }

    const p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      const finishOk = () => {
        this.loadedUrls.add(url);
        this.inflightPromises.delete(url);
        resolve({ url, ok: true });
      };
      img.onload = () => {
        // 사전 디코딩(img.decode)으로 전투 중 최초 포즈 전환 시 1프레임 깜빡임 방지
        if (typeof img.decode === 'function') {
          img.decode().catch(() => {}).finally(finishOk);
        } else {
          finishOk();
        }
      };
      img.onerror = () => {
        this.markUrlFailed(url);
        this.inflightPromises.delete(url);
        resolve({ url, ok: false });
      };
      img.src = url;
    });

    this.inflightPromises.set(url, p);
    return p;
  },

  /**
   * 부팅 시 경량 코어 에셋만 선로딩 (90MB 일괄 선로딩 대체)
   */
  preloadCoreAssets() {
    const urls = getCoreAssetUrls();
    return Promise.all(urls.map((u) => this.preloadImage(u)));
  },

  /**
   * 전투 진입 시 현재 조우한 적의 상태 일러스트만 지연 프리로드(Lazy Preload)
   */
  preloadEnemyStates({ enemyId = null, enemyName = '', states = ENEMY_PORTRAIT_STATES } = {}) {
    const uniqueUrls = new Set();
    states.forEach((st) => {
      const res = this.resolveEnemyPortrait({ enemyId, enemyName, state: st });
      if (res.src) uniqueUrls.add(res.src);
      if (res.fallbackSrc) uniqueUrls.add(res.fallbackSrc);
    });
    return Promise.all([...uniqueUrls].map((u) => this.preloadImage(u)));
  },

  /**
   * 덱/손패에 등록된 커스텀 카드 일러스트만 지연 프리로드
   */
  preloadCardArtworks(cardIds = []) {
    const uniqueUrls = new Set();
    cardIds.forEach((cid) => {
      const entry = CARD_ART_ASSETS[String(cid)];
      const url = typeof entry === 'string' ? entry : entry?.src;
      if (url && !this.failedUrls.has(url)) uniqueUrls.add(url);
    });
    return Promise.all([...uniqueUrls].map((u) => this.preloadImage(u)));
  },

  getPreloadStats() {
    return {
      loadedCount: this.loadedUrls.size,
      failedCount: this.failedUrls.size,
      inflightCount: this.inflightPromises.size
    };
  }
};
