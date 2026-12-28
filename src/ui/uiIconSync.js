import { getUiSvgIcon } from './iconLibrary.js';

/**
 * ============================================================================
 * UiIconSync (시스템 이모지 → 다크 판타지 인라인 SVG 자동 치환기)
 * - 리눅스/헤드리스 Chromium에서 ☒로 깨지는 UI 이모지(층수, HP, 덱, 유물, 보상 등)를
 *   appUI.js / rogueManager.js를 비대화하지 않고 통일된 인라인 SVG로 자동 치환
 * - [data-ui-icon="..."] 정적 슬롯도 초기 마운트 시 일괄 렌더링
 * ============================================================================
 */

const EMOJI_TO_ICON = new Map([
  ['⚔️', 'sword'], ['⚔', 'sword'],
  ['🛡️', 'shield'], ['🛡', 'shield'],
  ['📜', 'scroll'],
  ['📋', 'menu'],
  ['⏩', 'speed'],
  ['⏭️', 'skip'], ['⏭', 'skip'],
  ['⛶', 'fullscreen'], ['🗗', 'fullscreen'],
  ['📚', 'book'],
  ['📖', 'book'],
  ['💾', 'save'],
  ['🔊', 'audioOn'],
  ['🔇', 'audioOff'],
  ['🎚️', 'mixer'], ['🎚', 'mixer'],
  ['🎵', 'audioOn'],
  ['🏰', 'castle'],
  ['🏛️', 'floor'], ['🏛', 'floor'],
  ['❤️', 'heart'], ['❤', 'heart'], ['💔', 'heart'],
  ['🃏', 'deck'],
  ['🪦', 'grave'],
  ['🏺', 'relic'],
  ['🧬', 'trait'],
  ['🏠', 'home'],
  ['🧭', 'compass'],
  ['📍', 'location'],
  ['🏆', 'trophy'],
  ['👾', 'enemy'],
  ['💀', 'skull'],
  ['☠️', 'skull'], ['☠', 'skull'],
  ['⚡', 'bolt'],
  ['✨', 'sparkle'],
  ['🔥', 'flame'],
  ['🩸', 'drop'],
  ['🚫', 'ban'],
  ['⭐', 'star'], ['🌟', 'star'], ['💫', 'star'],
  ['🔮', 'sparkle'],
  ['💢', 'flame'],
  ['💤', 'sparkle'],
  ['🔧', 'mixer'],
  ['🎁', 'trophy'],
  ['🎉', 'trophy'],
  ['⛺', 'castle'],
  ['🌊', 'drop'],
  ['👑', 'star'],
  ['🌙', 'star'],
  ['🗑️', 'ban'], ['🗑', 'ban'],
  ['🔄', 'speed'],
  ['🚩', 'compass'],
  ['🔍', 'compass'],
  ['📂', 'save'],
  ['📌', 'location'],
  ['💥', 'flame'],
  ['💠', 'sparkle'],
  ['💚', 'heart'],
  ['💡', 'sparkle'],
  ['🎒', 'deck'],
  ['🃏', 'deck'],
  ['✝️', 'sparkle'], ['✝', 'sparkle'],
  ['🕯️', 'sparkle'], ['🕯', 'sparkle'],
  ['🙏', 'sparkle'],
  ['🌪️', 'bolt'], ['🌪', 'bolt'],
  ['❄️', 'shield'], ['❄', 'shield'],
  ['🦷', 'drop'],
  ['🌀', 'skull'],
  ['🌑', 'skull'],
  ['🌿', 'thorn'],
  ['🧟', 'skull'],
  ['⚙️', 'mixer'], ['⚙', 'mixer'],
  ['🐍', 'drop'],
  ['🍀', 'heart'],
  ['🏛️', 'floor']
]);

// 긴 이모지(변형 선택자 포함) 우선 매칭 정규식 생성
const EMOJI_KEYS = [...EMOJI_TO_ICON.keys()].sort((a, b) => b.length - a.length);
const EMOJI_REGEX = new RegExp(
  EMOJI_KEYS.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
  'g'
);

const WATCH_SELECTORS = [
  '#combat-floor-pill',
  '#combat-passives-bar',
  '#enemy-intent-icon',
  '#enemy-armor-badge',
  '#player-armor-badge',
  '#player-status-list',
  '#enemy-status-list',
  '#combat-action-banner',
  '#btn-speed-toggle',
  '#btn-skip-logs',
  '#btn-fullscreen-combat',
  '#btn-hand-size',
  '#btn-exec-card',
  '#choice-run-stats',
  '#choice-passives-bar',
  '#choice-header-title',
  '#choice-filter-bar',
  '#choice-footer-bar',
  '#info-title',
  '#info-desc',
  '#vn-location-badge',
  '#start-subtitle',
  '#continue-cta-title',
  '.lobby-tools',
  '#modal-menu',
  '#modal-audio',
  '#ui-toast',
  '#autosave-card',
  '#save-slots-grid',
  '#story-chapter-list',
  '#codex-list'
];

export const UiIconSync = {
  mounted: false,
  observer: null,
  _syncing: false,

  mount() {
    if (this.mounted || typeof document === 'undefined') return;
    this.mounted = true;

    this.hydrateStaticSlots();
    this.sweepAll();

    const appEl = document.getElementById('app');
    if (appEl && typeof MutationObserver !== 'undefined') {
      this.observer = new MutationObserver(() => {
        if (this._syncing) return;
        this.sweepAll();
      });
      this.observer.observe(appEl, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }
  },

  hydrateStaticSlots() {
    document.querySelectorAll('[data-ui-icon]').forEach((el) => {
      const iconName = el.getAttribute('data-ui-icon');
      const size = Number(el.getAttribute('data-ui-size')) || 14;
      if (iconName) {
        el.innerHTML = getUiSvgIcon(iconName, size);
      }
    });
  },

  sweepAll() {
    if (this._syncing) return;
    this._syncing = true;
    try {
      for (const sel of WATCH_SELECTORS) {
        document.querySelectorAll(sel).forEach((root) => this._replaceTextNodes(root));
      }
    } finally {
      this._syncing = false;
    }
  },

  _replaceTextNodes(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const targets = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue) continue;
      const parentTag = node.parentElement?.tagName;
      if (parentTag === 'TEXTAREA' || parentTag === 'SCRIPT' || parentTag === 'STYLE') continue;
      if (EMOJI_REGEX.test(node.nodeValue)) {
        EMOJI_REGEX.lastIndex = 0;
        targets.push(node);
      }
    }

    for (const textNode of targets) {
      const text = textNode.nodeValue || '';
      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      EMOJI_REGEX.lastIndex = 0;
      let match;
      while ((match = EMOJI_REGEX.exec(text))) {
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
        }
        const iconName = EMOJI_TO_ICON.get(match[0]) || 'sparkle';
        const span = document.createElement('span');
        span.className = 'ui-inline-ico';
        const isIntent = Boolean(textNode.parentElement?.id === 'enemy-intent-icon');
        span.innerHTML = getUiSvgIcon(iconName, isIntent ? 18 : 13);
        frag.appendChild(span);
        lastIdx = match.index + match[0].length;
      }
      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }
};
