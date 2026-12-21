import { STAGE_THEMES } from './stageThemes.js';
import { buildNaturalField, updateNaturalField } from './fieldBuilders.js';

/**
 * ============================================================================
 * VNStage (스토리 비주얼 노벨 전용 Three.js 자연 필드 3D 배경 렌더러)
 * - BattleStage와 동일한 7종 자연 필드 빌더(fieldBuilders.js)를 재사용
 * - 캐릭터가 서는 공간 뒤로 천천히 흐르는 파노라마 3D 풍경 & 대기 입자 제공
 * - #screen-vn 비활성 시 렌더링 루프를 자동 정지하여 GPU 자원 절약
 * ============================================================================
 */
export class VNStage {
  constructor({ events }) {
    this.events = events;
    this.THREE = null;
    this.container = null;
    this.screenEl = null;

    this.renderer = null;
    this.scene = null;
    this.camera = null;

    this.isReady = false;
    this.isVisible = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;

    this.lights = {};
    this.fieldHandle = null;
    this.currentFieldType = null;
    this.currentTheme = STAGE_THEMES.WASTELAND;
    this.ambientParticles = null;
    this.particleMat = null;
    this.glowTexture = null;

    this.pendingEnterCtx = null;
    this.resizeObserver = null;
    this.unsubscribers = [];

    this._onLoop = this._onLoop.bind(this);
    this._onResize = this._onResize.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);
  }

  async mount(containerEl, screenEl) {
    if (!containerEl || !screenEl) return;
    this.container = containerEl;
    this.screenEl = screenEl;

    this._bindEvents();

    try {
      const THREE = await import('three');
      this.THREE = THREE;
      this._initThree();
      this.isReady = true;
      this.screenEl.classList.add('vn-three-active');

      if (this.pendingEnterCtx) {
        this._handleEnter(this.pendingEnterCtx);
      } else if (this.screenEl.classList.contains('active')) {
        this._setVisible(true);
      }
    } catch (err) {
      console.warn('[VNStage] Three.js 배경 초기화 생략 (CSS 폴백 유지):', err?.message || err);
    }
  }

  _bindEvents() {
    this.unsubscribers.push(
      this.events.on('vn:enter', (ctx) => {
        this.pendingEnterCtx = ctx || {};
        if (this.isReady) this._handleEnter(this.pendingEnterCtx);
      }),
      this.events.on('vn:exit', () => {
        this._setVisible(false);
      })
    );

    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  _initThree() {
    const THREE = this.THREE;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    if (THREE.ACESFilmicToneMapping !== undefined) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
    }

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.currentTheme.bgHex);
    this.scene.fog = new THREE.FogExp2(this.currentTheme.fogHex, this.currentTheme.fogDensity);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    this.camera.position.set(0, 2.45, 7.4);
    this.camera.lookAt(0, 1.35, -4.0);

    this.glowTexture = this._createRadialGlowTexture();
    this._buildLights();
    this._buildAmbientParticles();
    this._rebuildNaturalField(this.currentTheme);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this._onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  _createRadialGlowTexture() {
    const THREE = this.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.52)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  _buildLights() {
    const THREE = this.THREE;
    const ambient = new THREE.AmbientLight(this.currentTheme.ambientHex, this.currentTheme.ambientIntensity * 0.72);
    this.scene.add(ambient);

    const hemiLight = typeof THREE.HemisphereLight === 'function'
      ? new THREE.HemisphereLight(this.currentTheme.skyMid || this.currentTheme.ambientHex, this.currentTheme.groundHex || 0x1a1e2e, 0.76)
      : null;
    if (hemiLight) this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(this.currentTheme.keyHex, this.currentTheme.keyIntensity);
    keyLight.position.set(2.5, 9.0, 5.2);
    this.scene.add(keyLight);

    const rimLight = new THREE.PointLight(this.currentTheme.rimHex, this.currentTheme.rimIntensity, 28, 1.4);
    rimLight.position.set(0, 4.6, -4.8);
    this.scene.add(rimLight);

    this.lights = { ambient, hemiLight, keyLight, rimLight };
  }

  _buildAmbientParticles() {
    const THREE = this.THREE;
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 6.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14 - 2.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.particleMat = new THREE.PointsMaterial({
      color: this.currentTheme.particleHex,
      size: 0.24,
      map: this.glowTexture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.ambientParticles = new THREE.Points(geo, this.particleMat);
    this.scene.add(this.ambientParticles);
  }

  _disposeGroup(group) {
    if (!group) return;
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map && m.map !== this.glowTexture) m.map.dispose();
          if (m.bumpMap && m.bumpMap !== this.glowTexture) m.bumpMap.dispose();
          m.dispose();
        });
      }
    });
  }

  _rebuildNaturalField(theme) {
    if (this.fieldHandle?.group) {
      this.scene.remove(this.fieldHandle.group);
      this._disposeGroup(this.fieldHandle.group);
      this.fieldHandle = null;
    }
    this.fieldHandle = buildNaturalField(this.THREE, theme);
    this.currentFieldType = theme.fieldType;
    this.scene.add(this.fieldHandle.group);
  }

  _handleEnter(ctx = {}) {
    const key = ctx.fieldType && STAGE_THEMES[ctx.fieldType] ? ctx.fieldType : 'WASTELAND';
    const theme = STAGE_THEMES[key];
    this.currentTheme = theme;

    if (this.scene) {
      this.scene.background.setHex(theme.bgHex);
      this.scene.fog.color.setHex(theme.fogHex);
      this.scene.fog.density = theme.fogDensity;
    }
    if (this.lights.ambient) {
      this.lights.ambient.color.setHex(theme.ambientHex);
      this.lights.ambient.intensity = theme.ambientIntensity * 0.72;
    }
    if (this.lights.hemiLight) {
      this.lights.hemiLight.color.set(theme.skyMid || theme.ambientHex);
      this.lights.hemiLight.groundColor.setHex(theme.groundHex || 0x1a1e2e);
    }
    if (this.lights.keyLight) {
      this.lights.keyLight.color.setHex(theme.keyHex);
      this.lights.keyLight.intensity = theme.keyIntensity;
    }
    if (this.lights.rimLight) {
      this.lights.rimLight.color.setHex(theme.rimHex);
      this.lights.rimLight.intensity = theme.rimIntensity;
    }
    if (this.particleMat) {
      this.particleMat.color.setHex(theme.particleHex);
    }
    if (this.currentFieldType !== theme.fieldType) {
      this._rebuildNaturalField(theme);
    }

    this._onResize();
    this._setVisible(true);
  }

  _setVisible(visible) {
    this.isVisible = Boolean(visible);
    if (this.isVisible && this.isReady && !document.hidden) {
      if (!this.rafId) {
        this.lastTime = performance.now();
        this.rafId = requestAnimationFrame(this._onLoop);
      }
    } else if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _onVisibilityChange() {
    if (document.hidden) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else if (this.isVisible && this.isReady && !this.rafId) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this._onLoop);
    }
  }

  _onResize() {
    if (!this.renderer || !this.camera || !this.container) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  _onLoop(now) {
    if (!this.isVisible || !this.isReady) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame(this._onLoop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // 1. 자연 필드 애니메이션 (물결·바람·마법진 등)
    if (this.fieldHandle?.animated) {
      updateNaturalField(this.fieldHandle.animated, dt, this.elapsed);
    }

    // 2. 대기 입자 부드러운 부유
    if (this.ambientParticles) {
      const posAttr = this.ambientParticles.geometry.attributes.position;
      const driftY = this.currentTheme.particleDriftY ?? 0.2;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + driftY * dt;
        const x = posAttr.getX(i) + Math.sin(this.elapsed * 0.55 + i) * 0.14 * dt;
        if (y > 6.8) y = 0.2;
        if (y < 0.1) y = 6.6;
        posAttr.setX(i, x);
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // 3. 비주얼 노벨용 느리고 차분한 시네마틱 파노라마 카메라 유영
    const t = this.elapsed;
    const camX = Math.sin(t * 0.21) * 1.15;
    const camY = 2.42 + Math.sin(t * 0.29) * 0.14;
    const camZ = 7.35 + Math.cos(t * 0.16) * 0.42;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(Math.sin(t * 0.14) * 0.55, 1.32, -4.0);

    this.renderer.render(this.scene, this.camera);
  }
}
