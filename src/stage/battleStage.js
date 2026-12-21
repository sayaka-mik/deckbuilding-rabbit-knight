import { getCharacterVisual } from '../config/assets.js';
import { resolveStageTheme } from './stageThemes.js';
import { buildNaturalField, updateNaturalField } from './fieldBuilders.js';
import { EffectVisualsManager } from './effectVisuals.js';

/**
 * ============================================================================
 * BattleStage (Three.js 자연 필드 + 컨셉 카드/의념/상태이상 연출 통합 렌더러)
 * - 적별로 자연 3D 필드(들판·황야·호수가·설산·마탑·성소·성좌)를 동적 생성
 * - 의념:폭풍우(비+번개), 안개얼음성채(빙벽), 도깨비바늘/바바야가/기사도/성광 등 실시간 반영
 * ============================================================================
 */
const FX_COLOR_MAP = {
  'fx-red': 0xff6b86,
  'fx-blue': 0x6fd4ff,
  'fx-green': 0x7ee787,
  'fx-purple': 0xc59bff,
  'fx-yellow': 0xf2c16b
};

export class BattleStage {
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
    this.ambientParticles = null;
    this.particleMat = null;
    this.actors = { player: null, enemy: null };
    this.effectVisuals = null;
    this.bursts = [];
    this.vfxRings = [];
    this.textureCache = new Map();
    this.glowTexture = null;

    this.baseCamPos = { x: 0, y: 2.35, z: 8.9 };
    this.baseCamLookY = 0.85;
    this.pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
    this.shakeIntensity = 0;
    this.cameraDollyOffset = 0;
    this.cameraPunchZ = 0;
    this.cameraBiasX = 0;
    this.isEnemyTurn = false;

    this.currentTheme = resolveStageTheme({});
    this.pendingEnterCtx = null;
    this.pendingSyncData = null;

    this.resizeObserver = null;
    this.unsubscribers = [];

    this._onLoop = this._onLoop.bind(this);
    this._onResize = this._onResize.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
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
      this.screenEl.classList.add('three-active');

      if (this.pendingEnterCtx) this._handleStageEnter(this.pendingEnterCtx);
      if (this.pendingSyncData) this._handleStageSync(this.pendingSyncData);
      if (this.screenEl.classList.contains('active')) this._setVisible(true);
    } catch (err) {
      console.warn('[BattleStage] Three.js 초기화 생략 (2D 가로 무대 폴백 유지):', err?.message || err);
    }
  }

  _bindEvents() {
    this.unsubscribers.push(
      this.events.on('stage:enter', (ctx) => {
        this.pendingEnterCtx = ctx;
        if (this.isReady) this._handleStageEnter(ctx);
      }),
      this.events.on('stage:exit', () => {
        this._setVisible(false);
      }),
      this.events.on('stage:sync', (data) => {
        this.pendingSyncData = data;
        if (this.isReady) this._handleStageSync(data);
      }),
      this.events.on('stage:fx', ({ side, fxClass }) => {
        if (this.isReady) this.triggerFx(side, fxClass);
      }),
      this.events.on('stage:cardPlay', ({ cardId, cardType }) => {
        if (this.isReady) this._handleCardPlay(cardId, cardType);
      }),
      this.events.on('stage:turnChange', ({ side }) => {
        this.isEnemyTurn = side === 'enemy';
      }),
      this.events.on('stage:combatEnd', ({ victory }) => {
        if (this.isReady) this._handleCombatEnd(victory);
      })
    );

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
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

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.currentTheme.bgHex);
    this.scene.fog = new THREE.FogExp2(this.currentTheme.fogHex, this.currentTheme.fogDensity);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    this._updateCameraFraming(width, height);

    this.glowTexture = this._createRadialGlowTexture();
    this._buildLights();
    this._buildAmbientParticles();
    this._rebuildNaturalField(this.currentTheme);

    this.actors.player = this._createActorRig('player', -2.35);
    this.actors.enemy = this._createActorRig('enemy', 2.35);
    this.effectVisuals = new EffectVisualsManager(THREE, this.scene, this.lights, this.actors);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this._onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  _buildLights() {
    const THREE = this.THREE;
    const ambient = new THREE.AmbientLight(this.currentTheme.ambientHex, this.currentTheme.ambientIntensity);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(this.currentTheme.keyHex, this.currentTheme.keyIntensity);
    keyLight.position.set(2.2, 9.2, 5.5);
    this.scene.add(keyLight);

    const rimLight = new THREE.PointLight(this.currentTheme.rimHex, this.currentTheme.rimIntensity, 26, 1.4);
    rimLight.position.set(0, 4.4, -4.5);
    this.scene.add(rimLight);

    this.lights = {
      ambient,
      keyLight,
      rimLight,
      baseKeyIntensity: this.currentTheme.keyIntensity,
      playerRimColor: new THREE.Color(this.currentTheme.rimHex),
      enemyRimColor: new THREE.Color(0xff5277)
    };
  }

  _buildAmbientParticles() {
    const THREE = this.THREE;
    const particleCount = 110;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 6.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 12 - 1.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.particleMat = new THREE.PointsMaterial({
      color: this.currentTheme.particleHex,
      size: 0.24,
      map: this.glowTexture,
      transparent: true,
      opacity: 0.78,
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

  _createActorRig(side, baseX) {
    const THREE = this.THREE;
    const root = new THREE.Group();
    root.position.set(baseX, 0.22, 0.25);

    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.12, 28), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.31;
    root.add(shadow);

    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x6fd4ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const shieldRing = new THREE.Mesh(new THREE.RingGeometry(1.16, 1.38, 32), shieldMat);
    shieldRing.rotation.x = -Math.PI / 2;
    shieldRing.position.y = -0.29;
    root.add(shieldRing);

    const spriteGeo = new THREE.PlaneGeometry(1, 1);
    spriteGeo.translate(0, 0.5, 0);
    const spriteMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      alphaTest: 0.08,
      side: THREE.DoubleSide
    });
    const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
    spriteMesh.position.y = -0.28;
    root.add(spriteMesh);

    this.scene.add(root);

    return {
      side,
      baseX,
      root,
      spriteMesh,
      spriteMat,
      shieldRing,
      shieldMat,
      shadow,
      currentName: null,
      visual: null,
      baseScale: { x: 2.85, y: 2.85 },
      offset: { x: 0, y: 0 },
      hasArmor: false,
      isDead: false,
      lungeTimer: 0,
      hitTimer: 0,
      tintTimer: 0,
      tintColor: new THREE.Color(0xffffff),
      bobPhase: side === 'player' ? 0 : Math.PI * 0.8
    };
  }

  _updateActorTexture(side, name) {
    const rig = this.actors[side];
    if (!rig || !name || rig.currentName === name) return;

    const THREE = this.THREE;
    const visual = getCharacterVisual(name, side);
    rig.currentName = name;
    rig.visual = visual;
    rig.baseScale = { x: visual.stageScale[0], y: visual.stageScale[1] };
    rig.offset = { x: visual.stageOffset[0], y: visual.stageOffset[1] };
    rig.isDead = false;
    rig.spriteMat.opacity = 1;

    const applyScale = (aspect = 0.72) => {
      const signX = visual.flipX ? -1 : 1;
      const clampedAspect = Math.max(0.55, Math.min(1.15, aspect));
      const w = rig.baseScale.x * clampedAspect;
      const h = rig.baseScale.y;
      rig.spriteMesh.scale.set(w * signX, h, 1);
      rig.spriteMesh.position.set(rig.offset.x, -0.28 + rig.offset.y, 0);
    };

    if (!visual.src) {
      rig.spriteMat.map = null;
      rig.spriteMat.needsUpdate = true;
      applyScale(0.75);
      return;
    }

    const cacheKey = `${visual.src}::${visual.pixelated ? 'px' : 'smooth'}`;
    if (this.textureCache.has(cacheKey)) {
      const cached = this.textureCache.get(cacheKey);
      rig.spriteMat.map = cached.tex;
      rig.spriteMat.needsUpdate = true;
      applyScale(cached.aspect);
      return;
    }

    const loader = new THREE.TextureLoader();
    loader.load(
      visual.src,
      (tex) => {
        if ('colorSpace' in tex && THREE.SRGBColorSpace) {
          tex.colorSpace = THREE.SRGBColorSpace;
        }
        if (visual.pixelated) {
          tex.magFilter = THREE.NearestFilter;
          tex.minFilter = THREE.NearestFilter;
          tex.generateMipmaps = false;
        } else {
          tex.magFilter = THREE.LinearFilter;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
        }
        const img = tex.image;
        const aspect = (img && img.width && img.height) ? (img.width / img.height) : 0.72;
        this.textureCache.set(cacheKey, { tex, aspect });
        if (rig.currentName === name) {
          rig.spriteMat.map = tex;
          rig.spriteMat.needsUpdate = true;
          applyScale(aspect);
        }
      },
      undefined,
      () => applyScale(0.75)
    );
  }

  setTheme(ctx) {
    const theme = resolveStageTheme(ctx);
    this.currentTheme = theme;
    if (!this.isReady) return;

    const THREE = this.THREE;
    this.scene.background = new THREE.Color(theme.bgHex);
    this.scene.fog.color.setHex(theme.fogHex);
    this.scene.fog.density = theme.fogDensity;

    this.lights.ambient.color.setHex(theme.ambientHex);
    this.lights.ambient.intensity = theme.ambientIntensity;
    this.lights.keyLight.color.setHex(theme.keyHex);
    this.lights.keyLight.intensity = theme.keyIntensity;
    this.lights.baseKeyIntensity = theme.keyIntensity;
    this.lights.playerRimColor.setHex(theme.rimHex);
    this.lights.rimLight.color.setHex(theme.rimHex);
    this.lights.rimLight.intensity = theme.rimIntensity;

    if (this.particleMat) {
      this.particleMat.color.setHex(theme.particleHex);
    }

    if (this.currentFieldType !== theme.fieldType) {
      this._rebuildNaturalField(theme);
    }
  }

  _handleStageEnter(ctx) {
    this.isEnemyTurn = false;
    this.setTheme(ctx);
    if (ctx.playerName) this._updateActorTexture('player', ctx.playerName);
    if (ctx.enemyName) this._updateActorTexture('enemy', ctx.enemyName);
    this.actors.player.isDead = false;
    this.actors.enemy.isDead = false;
    this.actors.player.spriteMat.opacity = 1;
    this.actors.enemy.spriteMat.opacity = 1;
    if (this.effectVisuals) {
      this.effectVisuals.syncFromCombatState({ statuses: [] }, { statuses: [] });
    }
    this.cameraDollyOffset = 2.0;
    this.cameraPunchZ = 0;
    this.cameraBiasX = 0;
    this._setVisible(true);
    this._onResize();
  }

  _handleStageSync(data) {
    if (!data) return;
    if (data.player?.name) {
      this._updateActorTexture('player', data.player.name);
      this.actors.player.hasArmor = (data.player.armor || 0) > 0;
      this.actors.player.isDead = (data.player.hp || 0) <= 0;
    }
    if (data.enemy?.name) {
      this._updateActorTexture('enemy', data.enemy.name);
      this.actors.enemy.hasArmor = (data.enemy.armor || 0) > 0;
      this.actors.enemy.isDead = (data.enemy.hp || 0) <= 0;
    }
    if (this.effectVisuals) {
      this.effectVisuals.syncFromCombatState(data.player, data.enemy);
    }
  }

  _handleCardPlay(cardId, cardType) {
    const player = this.actors.player;
    if (!player) return;
    if (cardType === 'ATTACK') {
      player.lungeTimer = 0.28;
      this._spawnSlashArc('enemy', 0xffb870);
    } else {
      this._spawnMagicHalo('player', 0x6fd4ff, 'rise');
      this._spawnBurst('player', 0x6fd4ff, 'rise', 16);
    }
    if (this.effectVisuals) {
      this.effectVisuals.triggerCardConceptVfx(cardId, cardType);
    }
  }

  _handleCombatEnd(victory) {
    if (victory) {
      this._spawnMagicHalo('enemy', 0xf2c16b, 'expand');
      this._spawnBurst('enemy', 0xf2c16b, 'explode', 36);
      this._spawnBurst('player', 0x7ee787, 'rise', 24);
    } else {
      this._spawnBurst('player', 0xff6b86, 'fall', 26);
    }
  }

  triggerFx(side, fxClass) {
    const rig = this.actors[side];
    const opp = this.actors[side === 'player' ? 'enemy' : 'player'];
    if (!rig) return;

    const hex = FX_COLOR_MAP[fxClass] || 0xffffff;
    rig.tintColor.setHex(hex);
    rig.tintTimer = 0.34;

    if (fxClass === 'fx-red') {
      rig.hitTimer = 0.32;
      if (opp && !opp.isDead) opp.lungeTimer = Math.max(opp.lungeTimer, 0.24);
      this.shakeIntensity = Math.min(0.32, this.shakeIntensity + 0.18);
      this.cameraPunchZ = -0.42;
      this.cameraBiasX = side === 'enemy' ? 0.32 : -0.32;
      this._spawnSlashArc(side, hex);
      this._spawnMagicHalo(side, hex, 'expand');
      this._spawnBurst(side, hex, 'explode', 24);
    } else if (fxClass === 'fx-blue') {
      this._spawnMagicHalo(side, hex, 'rise');
      this._spawnBurst(side, hex, 'rise', 18);
    } else if (fxClass === 'fx-green') {
      this._spawnMagicHalo(side, hex, 'rise');
      this._spawnBurst(side, hex, 'rise', 20);
    } else if (fxClass === 'fx-purple') {
      this._spawnMagicHalo(side, hex, 'fall');
      this._spawnBurst(side, hex, 'fall', 20);
    } else if (fxClass === 'fx-yellow') {
      this._spawnMagicHalo(side, hex, 'expand');
      this._spawnBurst(side, hex, 'explode', 18);
    }
  }

  _spawnSlashArc(side, colorHex) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig || !this.scene) return;

    const geo = new THREE.RingGeometry(0.85, 1.18, 24, 1, -0.5, Math.PI * 0.92);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(rig.root.position.x, 1.35, rig.root.position.z + 0.45);
    mesh.rotation.z = (Math.random() - 0.5) * 1.4 + (side === 'enemy' ? -0.45 : 0.45);
    mesh.scale.set(0.35, 0.35, 1);
    this.scene.add(mesh);

    this.vfxRings.push({
      mesh, geo, mat,
      age: 0, maxAge: 0.26,
      mode: 'slash',
      rotSpeed: side === 'enemy' ? -6.5 : 6.5
    });
  }

  _spawnMagicHalo(side, colorHex, mode = 'expand') {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig || !this.scene) return;

    const geo = new THREE.RingGeometry(0.7, 0.92, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    const startY = mode === 'fall' ? 2.6 : 0.08;
    mesh.position.set(rig.root.position.x, startY, rig.root.position.z);
    mesh.scale.set(0.6, 0.6, 1);
    this.scene.add(mesh);

    this.vfxRings.push({
      mesh, geo, mat,
      age: 0, maxAge: 0.52,
      mode,
      rotSpeed: 2.4
    });
  }

  _spawnBurst(side, colorHex, mode = 'explode', count = 18) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig || !this.scene) return;

    const originX = rig.root.position.x;
    const originY = 1.3;
    const originZ = rig.root.position.z + 0.3;

    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.25 + Math.random() * 0.65;
      positions[i * 3] = originX + Math.cos(angle) * spread * 0.6;
      positions[i * 3 + 1] = originY + (Math.random() - 0.5) * 0.9;
      positions[i * 3 + 2] = originZ + Math.sin(angle) * 0.4;

      if (mode === 'rise') {
        velocities[i * 3] = Math.cos(angle) * 0.85;
        velocities[i * 3 + 1] = 1.7 + Math.random() * 1.9;
        velocities[i * 3 + 2] = Math.sin(angle) * 0.5;
      } else if (mode === 'fall') {
        positions[i * 3 + 1] += 1.1;
        velocities[i * 3] = Math.cos(angle) * 1.1;
        velocities[i * 3 + 1] = -(1.5 + Math.random() * 1.5);
        velocities[i * 3 + 2] = Math.sin(angle) * 0.8;
      } else {
        const speed = 2.0 + Math.random() * 3.1;
        velocities[i * 3] = Math.cos(angle) * speed;
        velocities[i * 3 + 1] = (Math.random() - 0.2) * speed;
        velocities[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.36,
      map: this.glowTexture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.bursts.push({ points, geo, mat, velocities, age: 0, maxAge: 0.6 });
  }

  _createRadialGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.72)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const tex = new this.THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  _updateCameraFraming(width, height) {
    if (!this.camera) return;
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.baseCamPos.z = aspect < 1.45 ? 10.9 : (aspect > 2.0 ? 8.3 : 8.9);
    this.camera.updateProjectionMatrix();
  }

  _setVisible(visible) {
    this.isVisible = visible;
    if (visible && this.isReady && !this.rafId && !document.hidden) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this._onLoop);
    } else if (!visible && this.rafId) {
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
    if (!this.isReady || !this.container || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this._updateCameraFraming(width, height);
  }

  _onPointerMove(e) {
    if (!this.isVisible) return;
    this.pointer.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    this.pointer.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  }

  _onLoop(now) {
    if (!this.isVisible || !this.isReady) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame(this._onLoop);

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    // 1) 자연 필드 애니메이션 & 턴 조명 전환
    if (this.fieldHandle?.animated) {
      updateNaturalField(this.fieldHandle.animated, dt, this.elapsed);
    }
    const targetRim = this.isEnemyTurn ? this.lights.enemyRimColor : this.lights.playerRimColor;
    this.lights.rimLight.color.lerp(targetRim, Math.min(1, dt * 4));
    this.lights.keyLight.intensity += (this.lights.baseKeyIntensity - this.lights.keyLight.intensity) * Math.min(1, dt * 5);

    // 2) 배경 분위기 파티클
    if (this.ambientParticles) {
      const posAttr = this.ambientParticles.geometry.getAttribute('position');
      const driftY = this.currentTheme.particleDriftY ?? 0.16;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + driftY * dt;
        if (y > 6.6) y = 0.1;
        if (y < 0.05) y = 6.5;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // 3) 캐릭터 리그 & 의념/카드 컨셉 이펙트 & 버스트/링 & 카메라
    this._updateActorRig(this.actors.player, dt);
    this._updateActorRig(this.actors.enemy, dt);
    if (this.effectVisuals) this.effectVisuals.update(dt, this.elapsed);
    this._updateBursts(dt);
    this._updateVfxRings(dt);
    this._updateCamera(dt);

    this.renderer.render(this.scene, this.camera);
  }

  _updateActorRig(rig, dt) {
    if (!rig) return;
    const dir = rig.side === 'player' ? 1 : -1;

    let offsetX = 0;
    const offsetY = Math.sin(this.elapsed * 2.4 + rig.bobPhase) * 0.05;

    if (rig.lungeTimer > 0) {
      rig.lungeTimer = Math.max(0, rig.lungeTimer - dt);
      const t = rig.lungeTimer / 0.28;
      offsetX += dir * Math.sin(t * Math.PI) * 0.92;
    }

    if (rig.hitTimer > 0) {
      rig.hitTimer = Math.max(0, rig.hitTimer - dt);
      const t = rig.hitTimer / 0.32;
      offsetX += -dir * Math.sin(t * Math.PI) * 0.38 + Math.sin(t * Math.PI * 6) * 0.11;
    }

    rig.root.position.x = rig.baseX + offsetX;
    rig.spriteMesh.position.y = -0.28 + rig.offset.y + (rig.isDead ? -0.18 : offsetY);

    if (rig.tintTimer > 0) {
      rig.tintTimer = Math.max(0, rig.tintTimer - dt);
      const mix = rig.tintTimer / 0.34;
      rig.spriteMat.color.setRGB(
        1 + (rig.tintColor.r - 1) * mix,
        1 + (rig.tintColor.g - 1) * mix,
        1 + (rig.tintColor.b - 1) * mix
      );
    } else {
      rig.spriteMat.color.setHex(0xffffff);
    }

    const targetOpacity = rig.isDead ? 0.2 : 1;
    rig.spriteMat.opacity += (targetOpacity - rig.spriteMat.opacity) * Math.min(1, dt * 6);

    const targetShield = (rig.hasArmor && !rig.isDead) ? (0.5 + Math.sin(this.elapsed * 3.5) * 0.14) : 0;
    rig.shieldMat.opacity += (targetShield - rig.shieldMat.opacity) * Math.min(1, dt * 8);
    rig.shieldRing.rotation.z += dt * 0.9;
  }

  _updateBursts(dt) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.points);
        b.geo.dispose();
        b.mat.dispose();
        this.bursts.splice(i, 1);
        continue;
      }

      const posAttr = b.geo.getAttribute('position');
      for (let j = 0; j < posAttr.count; j++) {
        posAttr.setXYZ(
          j,
          posAttr.getX(j) + b.velocities[j * 3] * dt,
          posAttr.getY(j) + b.velocities[j * 3 + 1] * dt,
          posAttr.getZ(j) + b.velocities[j * 3 + 2] * dt
        );
      }
      posAttr.needsUpdate = true;
      b.mat.opacity = Math.max(0, 1 - b.age / b.maxAge);
    }
  }

  _updateVfxRings(dt) {
    for (let i = this.vfxRings.length - 1; i >= 0; i--) {
      const r = this.vfxRings[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.scene.remove(r.mesh);
        r.geo.dispose();
        r.mat.dispose();
        this.vfxRings.splice(i, 1);
        continue;
      }
      const p = r.age / r.maxAge;
      if (r.mode === 'slash') {
        const s = 0.55 + p * 1.45;
        r.mesh.scale.set(s, s, 1);
        r.mesh.rotation.z += dt * r.rotSpeed;
        r.mat.opacity = Math.max(0, 1 - p * p);
      } else if (r.mode === 'rise') {
        r.mesh.position.y += dt * 3.2;
        const s = 0.9 + p * 0.7;
        r.mesh.scale.set(s, s, 1);
        r.mat.opacity = Math.max(0, (1 - p) * 0.85);
      } else if (r.mode === 'fall') {
        r.mesh.position.y -= dt * 3.0;
        const s = 1.4 - p * 0.4;
        r.mesh.scale.set(s, s, 1);
        r.mat.opacity = Math.max(0, (1 - p) * 0.85);
      } else {
        const s = 0.7 + p * 2.1;
        r.mesh.scale.set(s, s, 1);
        r.mat.opacity = Math.max(0, (1 - p) * 0.85);
      }
    }
  }

  _updateCamera(dt) {
    this.pointer.smoothX += (this.pointer.x - this.pointer.smoothX) * Math.min(1, dt * 3.5);
    this.pointer.smoothY += (this.pointer.y - this.pointer.smoothY) * Math.min(1, dt * 3.5);

    this.cameraDollyOffset *= Math.pow(0.03, dt);
    this.cameraPunchZ *= Math.pow(0.015, dt);
    this.cameraBiasX *= Math.pow(0.03, dt);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.002) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.04, dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(
      this.baseCamPos.x + this.pointer.smoothX * 0.35 + this.cameraBiasX + shakeX,
      this.baseCamPos.y - this.pointer.smoothY * 0.18 + shakeY,
      this.baseCamPos.z + this.cameraDollyOffset + this.cameraPunchZ
    );
    this.camera.lookAt(this.cameraBiasX * 0.45, this.baseCamLookY, 0);
  }

  destroy() {
    this._setVisible(false);
    this.unsubscribers.forEach(fn => fn());
    this.unsubscribers = [];
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    if (this.renderer) this.renderer.dispose();
  }
}
