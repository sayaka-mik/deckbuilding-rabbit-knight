import { ViewportManager } from '../core/viewportManager.js';

/**
 * ============================================================================
 * ShellViewport (상용 게임 표준 2-레이어 뷰포트 & 고정 가상 해상도 스케일러)
 * - Layer 0 (#global-backdrop-layer): 100vw × 100dvh 풀블리드 배경 (Three.js / 별빛 / 비네팅)
 * - Layer 1 (#app): 고정 논리 해상도 540px × 960px (9:16) 단일 쉘, 균일 transform: scale
 *   scale = Math.min(vw / 540, vh / 960)
 * - src/core/viewportManager.js(로직 동결 영역)를 수정하지 않고 런타임 applyLayout을
 *   540×960 가상 해상도 스케일러로 통합하여 드래그/포인터/FCT 좌표계(ViewportManager.getScale())를
 *   모든 배율(0.5x ~ 1.5x+)에서 100% 일치시킴
 * ============================================================================
 */
export const VIRTUAL_WIDTH = 540;
export const VIRTUAL_HEIGHT = 960;

export const ShellViewport = {
  mounted: false,
  scale: 1,
  resizeObserver: null,
  screenObserver: null,

  mount() {
    if (this.mounted || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.mounted = true;

    // 로직 동결 파일(src/core/viewportManager.js) 무수정 상태로 applyLayout/toggleFullscreen을 540×960 세로 쉘로 통합
    ViewportManager.applyLayout = () => this.applyVirtualResolution();
    ViewportManager.getAspectLabel = () => '📐 9:16 고정 (540×960)';
    ViewportManager.toggleFullscreen = () => this.toggleFullscreen();

    const sync = () => this.applyVirtualResolution();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', () => setTimeout(sync, 120));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', sync);
      window.visualViewport.addEventListener('scroll', sync);
    }
    ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) => {
      document.addEventListener(ev, sync);
    });

    if (typeof ResizeObserver !== 'undefined' && document.documentElement) {
      this.resizeObserver = new ResizeObserver(sync);
      this.resizeObserver.observe(document.documentElement);
    }

    this._observeActiveScreen();
    this.syncActiveScreen();
    this.applyVirtualResolution();

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        this.syncActiveScreen();
        this.applyVirtualResolution();
      });
    }
  },

  getViewportSize() {
    const vv = window.visualViewport;
    const width = Math.max(1, vv ? vv.width : window.innerWidth);
    const height = Math.max(1, vv ? vv.height : window.innerHeight);
    return { width, height };
  },

  applyPortraitShell() {
    this.applyVirtualResolution();
  },

  async toggleFullscreen() {
    const doc = document;
    const root = document.documentElement;

    if (ViewportManager.isFullscreen()) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
        if (screen.orientation && screen.orientation.unlock) {
          try { screen.orientation.unlock(); } catch { /* ignore */ }
        }
      } catch {
        // ignore exit errors
      }
      this.applyVirtualResolution();
      setTimeout(() => this.applyVirtualResolution(), 120);
      return false;
    }

    if (!ViewportManager.isFullscreenSupported()) {
      ViewportManager._toast('📱 iOS Safari는 공유 → [홈 화면에 추가]로 전체화면 실행을 지원합니다.');
      return false;
    }

    try {
      if (root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => root.requestFullscreen());
      } else if (root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen();
      }
      // 9:16 세로 쉘 기준: 레거시 가로 잠금(landscape) 제거 — 모바일 기기에서만 세로(portrait) 방향 유지 시도
      const { width, height } = this.getViewportSize();
      const isPhonePortraitTarget = height >= width || Math.min(width, height) < 600;
      if (isPhonePortraitTarget && screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('portrait').catch(() => {});
      }
      this.applyVirtualResolution();
      setTimeout(() => this.applyVirtualResolution(), 120);
      return true;
    } catch {
      ViewportManager._toast('전체화면 전환이 브라우저에서 차단되었습니다. 다시 한 번 눌러주세요.');
      return false;
    }
  },

  applyVirtualResolution() {
    if (typeof document === 'undefined') return;
    const { width, height } = this.getViewportSize();
    const scale = Math.min(width / VIRTUAL_WIDTH, height / VIRTUAL_HEIGHT);
    this.scale = scale;

    document.body.classList.add('shell-portrait-9x16');
    document.body.classList.remove('is-portrait-mobile');
    document.body.classList.remove('is-compact-viewport');

    const appEl = document.getElementById('app');
    if (appEl) {
      appEl.classList.remove('aspect-fit-mode');
      appEl.style.width = `${VIRTUAL_WIDTH}px`;
      appEl.style.height = `${VIRTUAL_HEIGHT}px`;
      appEl.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(6)})`;
      appEl.dataset.virtualWidth = String(VIRTUAL_WIDTH);
      appEl.dataset.virtualHeight = String(VIRTUAL_HEIGHT);
      appEl.dataset.virtualScale = scale.toFixed(6);
    }

    // 드래그 화살표·타겟 판정·플로팅 텍스트 좌표 보정용 스케일 동기화
    ViewportManager.currentScale = scale;
    ViewportManager.isFitActive = true;
    ViewportManager.isCompactViewport = false;
    ViewportManager.aspectMode = 'FIT';

    if (typeof ViewportManager._notifyState === 'function') {
      ViewportManager._notifyState();
    }
  },

  _observeActiveScreen() {
    if (typeof MutationObserver === 'undefined') return;
    const appEl = document.getElementById('app');
    if (!appEl) return;

    const screens = appEl.querySelectorAll('.screen');
    this.screenObserver = new MutationObserver(() => this.syncActiveScreen());
    screens.forEach((screenEl) => {
      this.screenObserver.observe(screenEl, { attributes: true, attributeFilter: ['class'] });
    });
  },

  syncActiveScreen() {
    if (typeof document === 'undefined') return;
    const active = document.querySelector('#app > .screen.active');
    const activeId = active ? active.id : 'screen-start';
    if (document.body.dataset.activeScreen !== activeId) {
      document.body.dataset.activeScreen = activeId;
    }
  }
};
