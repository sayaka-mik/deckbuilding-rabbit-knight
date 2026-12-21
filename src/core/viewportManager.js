import { SaveManager } from './saveManager.js';

/**
 * ============================================================================
 * ViewportManager (모바일 전체화면 토글 + 가로 잠금 + 16:9 비율 유지 스케일러)
 * - PC/모바일 GitHub Pages 환경에서 주소창·노치·짧은 가로 높이로 UI가 깨지지 않도록
 *   1280×720(16:9) 가상 해상도 비율 고정(FIT) 모드와 화면 채우기(FILL) 모드를 지원
 * - Fullscreen API + Screen Orientation Lock(landscape) + visualViewport 실시간 대응
 * ============================================================================
 */
const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

export const ViewportManager = {
  appEl: null,
  aspectMode: 'AUTO', // 'AUTO' | 'FIT' (16:9 비율 고정) | 'FILL' (전체 채우기)
  currentScale: 1,
  isFitActive: false,
  isCompactViewport: false,
  onToastCallback: null,
  onStateChangeCallback: null,

  init({ appEl, onToast = null, onStateChange = null } = {}) {
    this.appEl = appEl || document.getElementById('app');
    this.onToastCallback = onToast;
    this.onStateChangeCallback = onStateChange;

    const prefs = SaveManager.loadPrefs();
    if (['AUTO', 'FIT', 'FILL'].includes(prefs.aspectMode)) {
      this.aspectMode = prefs.aspectMode;
    }

    const update = () => this.applyLayout();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', () => setTimeout(update, 120));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', update);
    }

    ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) => {
      document.addEventListener(ev, () => {
        this.applyLayout();
        this._notifyState();
      });
    });

    this.applyLayout();
    this._notifyState();
  },

  isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  },

  isFullscreenSupported() {
    const el = document.documentElement;
    return Boolean(el && (el.requestFullscreen || el.webkitRequestFullscreen));
  },

  async toggleFullscreen() {
    const doc = document;
    const root = document.documentElement;

    if (this.isFullscreen()) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
        if (screen.orientation && screen.orientation.unlock) {
          try { screen.orientation.unlock(); } catch { /* ignore */ }
        }
      } catch {
        // ignore exit errors
      }
      this._notifyState();
      return false;
    }

    if (!this.isFullscreenSupported()) {
      this._toast('📱 iOS Safari는 공유 → [홈 화면에 추가]로 전체화면 실행을 지원합니다.');
      return false;
    }

    try {
      if (root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => root.requestFullscreen());
      } else if (root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen();
      }
      // 모바일 전체화면 진입 시 가로 방향 자동 잠금 시도 (지원 브라우저 한정)
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape').catch(() => {});
      }
      this._notifyState();
      this.applyLayout();
      return true;
    } catch {
      this._toast('전체화면 전환이 브라우저에서 차단되었습니다. 다시 한 번 눌러주세요.');
      return false;
    }
  },

  cycleAspectMode() {
    const order = ['AUTO', 'FIT', 'FILL'];
    const next = order[(order.indexOf(this.aspectMode) + 1) % order.length];
    this.aspectMode = next;
    SaveManager.savePrefs({ aspectMode: next });
    this.applyLayout();
    this._notifyState();

    const labels = {
      AUTO: '📐 화면 비율: 자동 (모바일 16:9 비율 유지)',
      FIT: '📐 화면 비율: 16:9 고정 (여백 유지)',
      FILL: '📐 화면 비율: 화면 꽉 채우기'
    };
    this._toast(labels[next]);
  },

  getAspectLabel() {
    if (this.aspectMode === 'FIT') return '📐 16:9 고정';
    if (this.aspectMode === 'FILL') return '📐 꽉 채우기';
    return this.isFitActive ? '📐 자동(16:9)' : '📐 자동(전체)';
  },

  getScale() {
    return this.currentScale || 1;
  },

  _getViewportSize() {
    const vv = window.visualViewport;
    const width = Math.max(1, Math.floor(vv ? vv.width : window.innerWidth));
    const height = Math.max(1, Math.floor(vv ? vv.height : window.innerHeight));
    return { width, height };
  },

  applyLayout() {
    if (!this.appEl) return;
    const { width, height } = this._getViewportSize();

    // 세로 방향 안내 배너 표시 여부 (모바일 세로 파지 시에만 비차단형 안내 표시)
    const isPortraitMobile = height > width && width < 760;
    document.body.classList.toggle('is-portrait-mobile', isPortraitMobile);

    // 모바일/컴팩트 뷰포트 여부 (손패 축소·확대 기본값 및 모바일 HUD 여백 보정용)
    const isCoarsePointer = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const isCompactViewport = height < 620 || width < 920 || (isCoarsePointer && width < 1060);
    this.isCompactViewport = isCompactViewport;
    document.body.classList.toggle('is-compact-viewport', isCompactViewport);

    // AUTO 모드: 모바일/짧은 높이(<620px) 또는 세로 화면에서는 16:9 비율 고정으로 UI 찌그러짐 방지
    const shouldFit =
      this.aspectMode === 'FIT' ||
      (this.aspectMode === 'AUTO' && (height < 620 || width < 820 || isPortraitMobile));

    this.isFitActive = shouldFit;

    if (shouldFit) {
      // 노치/안전영역 고려한 여유 마진
      const safeW = Math.max(1, width - 4);
      const safeH = Math.max(1, height - 4);
      const scale = Math.min(safeW / LOGICAL_WIDTH, safeH / LOGICAL_HEIGHT);
      this.currentScale = scale;

      this.appEl.classList.add('aspect-fit-mode');
      this.appEl.style.width = `${LOGICAL_WIDTH}px`;
      this.appEl.style.height = `${LOGICAL_HEIGHT}px`;
      this.appEl.style.transform = `scale(${scale.toFixed(4)})`;
    } else {
      this.currentScale = 1;
      this.appEl.classList.remove('aspect-fit-mode');
      this.appEl.style.width = '';
      this.appEl.style.height = '';
      this.appEl.style.transform = '';
    }

    this._notifyState();
  },

  _toast(msg) {
    if (this.onToastCallback) this.onToastCallback(msg);
  },

  _notifyState() {
    if (this.onStateChangeCallback) {
      this.onStateChangeCallback({
        isFullscreen: this.isFullscreen(),
        aspectMode: this.aspectMode,
        aspectLabel: this.getAspectLabel(),
        scale: this.currentScale,
        isCompactViewport: this.isCompactViewport,
        isFitActive: this.isFitActive
      });
    }
  }
};
