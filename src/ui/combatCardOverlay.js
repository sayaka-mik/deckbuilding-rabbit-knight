import { CardDB } from '../data/cards.js';
import { renderGameCardHtml } from './cardRenderer.js';

/**
 * ============================================================================
 * CombatCardOverlay (3단계 — 2단 카드 상세 프리뷰 · 좌상단 직전 사용 카드 썸네일 · 손패 자동 겹침)
 * - appUI.js를 비대화하지 않고 독립 모듈로 동작
 * - 기능 1: 손패 카드 호버/탭(포커스) 시 확대 프리뷰(#pov-card-inspect-preview)에 CardDB 원문 전체 표시
 * - 기능 2: stage:cardPlay 이벤트 수신 시 좌상단(#pov-last-played-card)에 직전 사용 카드 썸네일 표시
 *   (레퍼런스 Screenshot_20261227_034437_Hunter_Bound.jpg 좌상단 카드 프리뷰 감성)
 * - 기능 3: 540px 가로 100% 손패 도크에서 3~5장은 시원하게, 6장 이상은 자동 겹침(overlap) 계산
 * ============================================================================
 */
export class CombatCardOverlay {
  constructor({ events }) {
    this.events = events;
    this.screenEl = null;
    this.handGridEl = null;
    this.previewHostEl = null;
    this.lastPlayedHostEl = null;

    this.hoveredCardEl = null;
    this.lastPlayedTimer = null;
    this.handObserver = null;
    this._syncingHand = false;

    this._onPointerOver = this._onPointerOver.bind(this);
    this._onPointerOut = this._onPointerOut.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
  }

  mount(screenEl) {
    if (!screenEl) return;
    this.screenEl = screenEl;
    this.handGridEl = screenEl.querySelector('#hand-grid');
    this.previewHostEl = screenEl.querySelector('#pov-card-inspect-preview');
    this.lastPlayedHostEl = screenEl.querySelector('#pov-last-played-card');

    if (this.handGridEl) {
      this.handGridEl.addEventListener('pointerover', this._onPointerOver);
      this.handGridEl.addEventListener('pointerout', this._onPointerOut);
      this.handGridEl.addEventListener('pointerdown', this._onPointerDown);

      if (typeof MutationObserver !== 'undefined') {
        this.handObserver = new MutationObserver(() => {
          if (this._syncingHand) return;
          this._syncHandLayout();
          this._syncSelectedPreview();
        });
        this.handObserver.observe(this.handGridEl, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class']
        });
      }
      this._syncHandLayout();
    }

    if (this.events) {
      this.events.on('stage:cardPlay', (payload) => this.showLastPlayedCard(payload));
      this.events.on('stage:exit', () => this.reset());
      this.events.on('stage:enter', () => this.reset());
    }
  }

  reset() {
    this.hoveredCardEl = null;
    this.hideInspectPreview();
    this.hideLastPlayedCard();
  }

  /**
   * 540px 가로 100% 도크에 맞춘 손패 장수별 자동 겹침 & 미세 부채꼴 보정
   * - 1~3장: 겹침 없이 큼직하고 깔끔하게 정돈
   * - 4~5장: 540px 전폭에 딱 맞게 배치 (5장 × 104px = 520px, 미세 간격)
   * - 6장 이상: 카드 수에 비례해 자동으로 음수 겹침(overlap)을 조절해 540px 바깥 잘림 방지
   */
  _syncHandLayout() {
    if (!this.handGridEl) return;
    const cards = Array.from(this.handGridEl.querySelectorAll(':scope > .game-card'));
    const total = cards.length;
    this._syncingHand = true;
    try {
      this.handGridEl.dataset.handCount = String(total);
      if (total === 0) return;

      const isExpanded = this.screenEl?.classList.contains('hand-expanded');
      const isCompact = this.screenEl?.classList.contains('hand-compact');
      const cardW = isExpanded ? 146 : (isCompact ? 90 : 104);
      const maxDockW = 514;

      let overlap = 4; // 기본 4px 여백
      if (total >= 2) {
        const neededW = total * cardW + (total - 1) * 4;
        if (neededW > maxDockW) {
          // 540px 내부에 좌우 코스트 배지 여백 포함해 정확히 수용되도록 음수 겹침 자동 산출
          const perGap = Math.floor((maxDockW - total * cardW) / (total - 1));
          overlap = Math.max(-58, Math.min(2, perGap));
        }
      }

      const mid = (total - 1) / 2;
      cards.forEach((el, idx) => {
        const offset = idx - mid;
        const maxAngle = total <= 3 ? 2.2 : (total <= 5 ? 3.0 : 3.8);
        const angle = total <= 1 ? 0 : (offset / Math.max(1, mid)) * maxAngle;
        const yLift = total <= 1 ? 0 : Math.abs(offset) * Math.abs(offset) * (total >= 6 ? 1.1 : 1.5);
        el.style.setProperty('--fan-overlap', `${overlap}px`);
        el.style.setProperty('--fan-angle', `${angle.toFixed(2)}deg`);
        el.style.setProperty('--fan-y', `${yLift.toFixed(1)}px`);
        el.style.setProperty('--fan-z', String(idx + 1));
      });
    } finally {
      this._syncingHand = false;
    }
  }

  _onPointerOver(e) {
    if (e.pointerType === 'touch') return;
    const cardEl = e.target.closest('.game-card[data-card-id]');
    if (!cardEl || cardEl.classList.contains('is-dragging')) return;
    this.hoveredCardEl = cardEl;
    this._renderInspectFromEl(cardEl);
  }

  _onPointerOut(e) {
    if (e.pointerType === 'touch') return;
    const cardEl = e.target.closest('.game-card[data-card-id]');
    if (!cardEl) return;
    const nextCard = e.relatedTarget?.closest?.('.game-card[data-card-id]');
    if (nextCard === cardEl) return;
    if (this.hoveredCardEl === cardEl) {
      this.hoveredCardEl = null;
    }
    this._syncSelectedPreview();
  }

  _onPointerDown() {
    // 드래그 시작 시에는 프리뷰를 잠시 치워 시야 확보
    if (this.hoveredCardEl?.classList.contains('is-dragging')) {
      this.hideInspectPreview();
    }
  }

  _syncSelectedPreview() {
    if (!this.handGridEl) return;
    const dragging = this.handGridEl.querySelector('.game-card.is-dragging');
    if (dragging) {
      this.hideInspectPreview();
      return;
    }
    const selected = this.handGridEl.querySelector('.game-card.selected');
    const target = selected || (this.hoveredCardEl && this.hoveredCardEl.isConnected ? this.hoveredCardEl : null);
    if (target) {
      this._renderInspectFromEl(target);
    } else {
      this.hideInspectPreview();
    }
  }

  _renderInspectFromEl(cardEl) {
    if (!this.previewHostEl || !cardEl) return;
    const cardId = cardEl.dataset.cardId;
    const baseCard = CardDB[cardId];
    if (!baseCard) return;

    const effCost = Number.isFinite(Number(cardEl.dataset.effCost))
      ? Number(cardEl.dataset.effCost)
      : baseCard.cost;
    const effHits = Number.isFinite(Number(cardEl.dataset.effHits))
      ? Number(cardEl.dataset.effHits)
      : (baseCard.hits || 0);

    const cardHtml = renderGameCardHtml(baseCard, {
      effCost,
      effHits,
      forceFullDesc: true,
      compactSummary: false,
      svgSize: 54,
      isPlayable: cardEl.dataset.playable === '1',
      isSelected: false,
      footerLeft: `#${baseCard.id}`,
      footerRight: baseCard.type === 'ATTACK' ? '공격 카드' : '마법 카드',
      extraClass: 'is-inspect-preview-card'
    });

    this.previewHostEl.innerHTML = cardHtml;
    this.previewHostEl.classList.add('show');
  }

  hideInspectPreview() {
    if (!this.previewHostEl) return;
    this.previewHostEl.classList.remove('show');
    this.previewHostEl.innerHTML = '';
  }

  /**
   * 레퍼런스(...437...jpg) 좌상단 직전 사용 카드 미니 프리뷰 표시
   */
  showLastPlayedCard({ cardId } = {}) {
    if (!this.lastPlayedHostEl || !cardId) return;
    const baseCard = CardDB[String(cardId)];
    if (!baseCard) return;

    if (this.lastPlayedTimer) {
      clearTimeout(this.lastPlayedTimer);
      this.lastPlayedTimer = null;
    }

    // 사용 직후 호버/선택 프리뷰 정리
    this.hoveredCardEl = null;
    this.hideInspectPreview();

    const thumbHtml = renderGameCardHtml(baseCard, {
      effCost: baseCard.cost,
      effHits: baseCard.hits || 0,
      compactSummary: true,
      svgSize: 44,
      isPlayable: true,
      extraClass: 'is-last-played-thumb'
    });

    this.lastPlayedHostEl.innerHTML = thumbHtml;
    this.lastPlayedHostEl.classList.remove('show');
    void this.lastPlayedHostEl.offsetWidth;
    this.lastPlayedHostEl.classList.add('show');

    this.lastPlayedTimer = setTimeout(() => {
      this.hideLastPlayedCard();
    }, 1850);
  }

  hideLastPlayedCard() {
    if (this.lastPlayedTimer) {
      clearTimeout(this.lastPlayedTimer);
      this.lastPlayedTimer = null;
    }
    if (!this.lastPlayedHostEl) return;
    this.lastPlayedHostEl.classList.remove('show');
    this.lastPlayedHostEl.innerHTML = '';
  }
}
