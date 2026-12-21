/**
 * ============================================================================
 * LobbyBackdrop (타이틀 로비 전용 경량 별빛/달빛 라이브 캔버스)
 * - HSR/포켓몬 타이틀처럼 정적 웹페이지 느낌이 아닌 살아있는 우주/꿈속 분위기 연출
 * - #screen-start가 비활성화되면 자동으로 루프를 정지해 CPU/배터리 낭비 없음
 * ============================================================================
 */
export class LobbyBackdrop {
  constructor(canvasEl, screenEl) {
    this.canvas = canvasEl;
    this.screenEl = screenEl;
    this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
    this.stars = [];
    this.rafId = null;
    this.running = false;
    this._tick = this._tick.bind(this);
    this._onResize = this._onResize.bind(this);
  }

  start() {
    if (!this.canvas || !this.ctx) return;
    this._onResize();
    this._seedStars();
    window.addEventListener('resize', this._onResize);
    this.setActive(true);
  }

  setActive(flag) {
    if (!this.ctx) return;
    if (flag && !this.running) {
      this.running = true;
      this.rafId = requestAnimationFrame(this._tick);
    } else if (!flag && this.running) {
      this.running = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }
  }

  _onResize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.w = w;
    this.h = h;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _seedStars() {
    this.stars = Array.from({ length: 72 }, () => ({
      x: Math.random() * (this.w || 1280),
      y: Math.random() * (this.h || 720),
      r: 0.7 + Math.random() * 2.1,
      vy: -(0.12 + Math.random() * 0.34),
      vx: (Math.random() - 0.5) * 0.14,
      phase: Math.random() * Math.PI * 2,
      hue: Math.random() < 0.38 ? '242, 193, 107' : (Math.random() < 0.7 ? '122, 162, 247' : '197, 155, 255')
    }));
  }

  _tick(now) {
    if (!this.running) return;
    if (this.screenEl && !this.screenEl.classList.contains('active')) {
      this.running = false;
      this.rafId = null;
      return;
    }

    this.rafId = requestAnimationFrame(this._tick);
    const ctx = this.ctx;
    const w = this.w || 1280;
    const h = this.h || 720;

    ctx.clearRect(0, 0, w, h);

    // 은은한 달빛 오라 링
    const t = now * 0.001;
    const moonX = w * 0.25;
    const moonY = h * 0.48;
    const rad = Math.min(w, h) * 0.42;
    const grad = ctx.createRadialGradient(moonX, moonY, rad * 0.08, moonX, moonY, rad);
    grad.addColorStop(0, 'rgba(242, 193, 107, 0.11)');
    grad.addColorStop(0.55, 'rgba(122, 162, 247, 0.06)');
    grad.addColorStop(1, 'rgba(7, 9, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 별빛 파티클 업데이트 & 그리기
    for (const s of this.stars) {
      s.x += s.vx;
      s.y += s.vy;
      if (s.y < -10) {
        s.y = h + 10;
        s.x = Math.random() * w;
      }
      if (s.x < -10) s.x = w + 10;
      if (s.x > w + 10) s.x = -10;

      const alpha = 0.22 + (Math.sin(t * 1.8 + s.phase) * 0.5 + 0.5) * 0.65;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${s.hue}, ${alpha.toFixed(3)})`;
      ctx.fill();
    }
  }
}
