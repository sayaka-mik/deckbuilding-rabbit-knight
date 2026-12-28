import { getCharacterVisual } from '../config/assets.js';
import { resolveStageTheme } from './stageThemes.js';
import { buildNaturalField, updateNaturalField } from './fieldBuilders.js';
import { EffectVisualsManager } from './effectVisuals.js';

/**
 * ============================================================================
 * BattleStage (Three.js 접지 빌보드 캐릭터 + 랜덤 공전 3D 월드 + 규칙 정밀 연출)
 * - 캐릭터를 둥둥 띄우지 않고 발바닥을 정확히 지면(GROUND_Y)에 접지 고정!
 * - Y축 원통형 빌보드로 카메라가 공전해도 캐릭터가 3D 세상 속에서 항상 정면을 바라봄
 * - 배경/카메라가 랜덤하고 부드럽게 공전·이동하여 살아있는 3D 공간감 구현
 * - 공격 / 반격 / 자해 / 상태이상 도트 / 방어 차단 / 빗나감 연출을 규칙대로 엄격 분리
 * ============================================================================
 */
const FX_COLOR_MAP = {
  'fx-red': 0xff6b86,
  'fx-blue': 0x6fd4ff,
  'fx-green': 0x7ee787,
  'fx-purple': 0xc59bff,
  'fx-yellow': 0xf2c16b
};

const GROUND_Y = -0.11; // 자연 필드 중앙 결투 공터 지면 높이

export class BattleStage {
  constructor({ events, backgroundOnly = false }) {
    this.events = events;
    this.backgroundOnly = Boolean(backgroundOnly);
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
    this.targetReticle = null;
    this.targetHighlightActive = false;
    this.bursts = [];
    this.vfxRings = [];
    this.textureCache = new Map();
    this.glowTexture = null;

    // 상황 연동 시네마틱 카메라 디렉터 (랜덤 회전 제거 -> 턴/조준/액션/승리 반응형 구도)
    this.baseCamRadius = 8.9;
    this.baseCamLookY = 1.04;
    this.camRig = {
      azimuth: -0.04,
      elevation: 2.24,
      radiusOffset: 0,
      lookX: 0,
      lookY: 1.04
    };
    this.camActionShot = null;
    this.camActionTimer = 0;
    this.isCardSelected = false;
    this.selectedCardType = null;
    this.combatVictory = false;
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
      if (this.backgroundOnly) {
        this.screenEl.classList.add('three-bg-only');
        this.container.classList.add('is-bg-only');
      }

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
      this.events.on('stage:fx', ({ side, fxClass, meta }) => {
        if (this.isReady) this.triggerFx(side, fxClass, meta || {});
      }),
      this.events.on('stage:cardPlay', ({ cardId, cardType }) => {
        if (this.isReady) this._handleCardPlay(cardId, cardType);
      }),
      this.events.on('stage:selectCard', ({ selected, cardType }) => {
        this.isCardSelected = Boolean(selected);
        this.selectedCardType = selected ? (cardType || null) : null;
      }),
      this.events.on('stage:targetHighlight', ({ active }) => {
        this.targetHighlightActive = Boolean(active);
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
    if (THREE.ACESFilmicToneMapping !== undefined) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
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

    // 2A: 배경 전용 모드에서는 3D 캐릭터 빌보드를 숨기고 DOM POVStage가 고화질 적 포트레이트를 전담
    if (this.backgroundOnly) {
      this.actors.player.root.visible = false;
      this.actors.enemy.root.visible = false;
    }

    // 카드 드래그 타겟팅 시 적 발밑에 은은하게 점등되는 3D 바닥 조준 링 (레거시 사각 박스 대체)
    const retMat = new THREE.MeshBasicMaterial({
      color: 0xff6b86,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.targetReticle = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.48, 32), retMat);
    this.targetReticle.rotation.x = -Math.PI / 2;
    this.targetReticle.position.y = 0.03;
    this.actors.enemy.root.add(this.targetReticle);

    this.effectVisuals = new EffectVisualsManager(THREE, this.scene, this.lights, this.actors);
    if (this.backgroundOnly && this.effectVisuals?.actorAuras) {
      Object.values(this.effectVisuals.actorAuras).forEach((aura) => {
        if (aura?.group) aura.group.visible = false;
      });
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this._onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  _buildLights() {
    const THREE = this.THREE;
    const ambient = new THREE.AmbientLight(this.currentTheme.ambientHex, this.currentTheme.ambientIntensity * 0.72);
    this.scene.add(ambient);

    const hemiLight = typeof THREE.HemisphereLight === 'function'
      ? new THREE.HemisphereLight(this.currentTheme.skyMid || this.currentTheme.ambientHex, this.currentTheme.groundHex || 0x1a1e2e, 0.78)
      : null;
    if (hemiLight) this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(this.currentTheme.keyHex, this.currentTheme.keyIntensity);
    keyLight.position.set(2.2, 9.2, 5.5);
    this.scene.add(keyLight);

    const rimLight = new THREE.PointLight(this.currentTheme.rimHex, this.currentTheme.rimIntensity, 26, 1.4);
    rimLight.position.set(0, 4.4, -4.5);
    this.scene.add(rimLight);

    this.lights = {
      ambient,
      hemiLight,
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

  /**
   * 발이 정확히 지면(GROUND_Y)에 닿아있는 접지 빌보드 캐릭터 리그 생성
   */
  _createActorRig(side, baseX) {
    const THREE = this.THREE;
    const root = new THREE.Group();
    root.position.set(baseX, GROUND_Y, 0.22);

    // 발밑 밀착 접지 그림자 (항상 지면 바로 위에 붙음)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.12, 28), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    root.add(shadow);

    // 방어도 보유 시 바닥에 감도는 푸른 방어막 오라 링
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
    shieldRing.position.y = 0.025;
    root.add(shieldRing);

    // 하단 발바닥 피벗(y=0)이 지면에 정확히 고정된 3D 빌보드 평면
    // ★ 고화질 일러스트 선명도 보존: 톤매핑·안개 시각 효과는 공간에만 적용하고 캐릭터는 원색 그대로 렌더
    const spriteGeo = new THREE.PlaneGeometry(1, 1);
    spriteGeo.translate(0, 0.5, 0); // 바닥 중앙이 y=0!
    const spriteMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false
    });
    const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
    spriteMesh.position.y = 0.01; // 발이 지면에 딱 닿아있음!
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
      computedScale: { x: 2.05, y: 2.85 },
      offset: { x: 0, y: 0 },
      hasArmor: false,
      isDead: false,
      lungeTimer: 0,
      hitTimer: 0,
      flinchTimer: 0,
      evadeTimer: 0,
      tintTimer: 0,
      tintColor: new THREE.Color(0xffffff),
      breathPhase: side === 'player' ? 0 : Math.PI * 0.75
    };
  }

  _updateActorTexture(side, name) {
    if (this.backgroundOnly) return;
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
      const w = rig.baseScale.x * clampedAspect * signX;
      const h = rig.baseScale.y;
      rig.computedScale = { x: w, y: h };
      rig.spriteMesh.scale.set(w, h, 1);
      // 발을 땅에 닿게 유지 (y = 0.01 고정, 둥둥 뜨지 않음!)
      rig.spriteMesh.position.set(rig.offset.x, 0.01, 0);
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
          const maxAniso = this.renderer?.capabilities?.getMaxAnisotropy?.() || 4;
          tex.anisotropy = Math.min(8, maxAniso);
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
    this.lights.ambient.intensity = theme.ambientIntensity * 0.72;
    if (this.lights.hemiLight) {
      this.lights.hemiLight.color.set(theme.skyMid || theme.ambientHex);
      this.lights.hemiLight.groundColor.setHex(theme.groundHex || 0x1a1e2e);
    }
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
    this.isCardSelected = false;
    this.selectedCardType = null;
    this.combatVictory = false;
    this.camActionShot = null;
    this.camActionTimer = 0;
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
    this.cameraDollyOffset = 1.9;
    this.cameraPunchZ = 0;
    this.cameraBiasX = 0;
    this.camRig = { azimuth: -0.04, elevation: 2.26, radiusOffset: 0, lookX: 0, lookY: this.baseCamLookY };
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
    if (this.backgroundOnly) {
      // 배경 전용 모드: 3D 캐릭터 돌진 대신 배경 카메라 펄스 및 날씨/번개 컨셉 연출만 실행
      this.camActionShot = { azimuth: 0, elevation: 2.32, radiusOffset: -0.45, lookX: 0, lookY: 1.5 };
      this.camActionTimer = 0.48;
      if (this.effectVisuals && cardId === '047') {
        this.effectVisuals.triggerCardConceptVfx(cardId, cardType);
      }
      return;
    }
    // 자해/쌍방 마법 카드는 돌진 모션 금지 — 오직 적을 향한 직접 공격 카드만 가벼운 전진 준비
    if (cardType === 'ATTACK' && this.actors.player) {
      this.actors.player.lungeTimer = 0.24;
    }
    // 카드 발동 시 역동적인 시네마틱 샷 트리거 (공격: 로우앵글 적 포커스 / 마법: 영웅적 클로즈업)
    this.camActionShot = cardType === 'ATTACK'
      ? { azimuth: -0.15, elevation: 1.92, radiusOffset: -0.95, lookX: 0.42, lookY: 1.12 }
      : { azimuth: -0.11, elevation: 2.04, radiusOffset: -0.68, lookX: -0.22, lookY: 1.15 };
    this.camActionTimer = 0.72;
    if (this.effectVisuals) {
      this.effectVisuals.triggerCardConceptVfx(cardId, cardType);
    }
  }

  _handleCombatEnd(victory) {
    this.combatVictory = Boolean(victory);
    if (victory) {
      this._spawnMagicHalo('enemy', 0xf2c16b, 'expand');
      this._spawnBurst('enemy', 0xf2c16b, 'explode', 36);
      this._spawnBurst('player', 0x7ee787, 'rise', 24);
    } else {
      this._spawnBurst('player', 0xff6b86, 'fall', 26);
    }
  }

  /**
   * 게임 규칙 문맥(meta.kind)에 따라 정확히 분기되는 3D 연출
   * - ATTACK_STRIKE: 공격자만 돌진 + 참격 + 피격 반동
   * - COUNTER: 반격자 → 피격자 반사 에너지 빔 (공격 돌진 없음!)
   * - SELF_HARM: 본인만 내향 수축 펄스 + 움찔 (상대는 절대 움직이지 않음!)
   * - STATUS_DOT / HP_LOSS: 대상 자체 상태이상 파열 (누구도 돌진하지 않음!)
   * - BLOCKED: 방어막 튕겨냄 육각 플래시 (직접 타격이었다면 공격자가 방패에 막힘)
   * - MISS: 대상의 재빠른 회피 모션
   */
  triggerFx(side, fxClass, meta = {}) {
    if (this.backgroundOnly) {
      // 배경 전용 모드: 타격/피격 시 배경 카메라 미세 흔들림과 대기 림 라이트 반응만 수행
      const kind = meta.kind || '';
      if (kind === 'ATTACK_STRIKE' || kind === 'SKILL_BURST' || kind === 'COUNTER') {
        this.shakeIntensity = Math.min(0.24, this.shakeIntensity + 0.12);
      }
      return;
    }
    const rig = this.actors[side];
    if (!rig) return;

    const kind = meta.kind || '';
    const hex = FX_COLOR_MAP[fxClass] || 0xffffff;

    if (kind === 'MISS') {
      rig.evadeTimer = 0.28;
      return;
    }

    if (kind === 'BLOCKED') {
      rig.tintColor.setHex(0x7dcfff);
      rig.tintTimer = 0.26;
      if (meta.isStrike && meta.attackerSide && this.actors[meta.attackerSide] && !this.actors[meta.attackerSide].isDead) {
        this.actors[meta.attackerSide].lungeTimer = 0.2;
      }
      if (this.effectVisuals) this.effectVisuals.spawnBlockDeflect(side);
      this._spawnBurst(side, 0x7dcfff, 'explode', 14);
      return;
    }

    if (kind === 'SELF_HARM') {
      rig.tintColor.setHex(0xff5277);
      rig.tintTimer = 0.3;
      rig.flinchTimer = 0.28;
      if (this.effectVisuals) this.effectVisuals.spawnSelfHarmPulse(side);
      this._spawnBurst(side, 0xff5277, 'explode', 14);
      return;
    }

    if (kind === 'COUNTER') {
      const fromSide = meta.attackerSide || (side === 'player' ? 'enemy' : 'player');
      rig.tintColor.setHex(0x7ee787);
      rig.tintTimer = 0.32;
      rig.hitTimer = 0.28;
      this.shakeIntensity = Math.min(0.24, this.shakeIntensity + 0.12);
      if (this.effectVisuals) this.effectVisuals.spawnCounterBeam(fromSide, side, 0x7ee787);
      this._spawnBurst(side, 0x7ee787, 'explode', 18);
      return;
    }

    if (kind === 'STATUS_DOT' || kind === 'HP_LOSS') {
      const dotHex = kind === 'HP_LOSS' ? 0xff4d6d : 0xc59bff;
      rig.tintColor.setHex(dotHex);
      rig.tintTimer = 0.32;
      rig.flinchTimer = 0.26;
      if (this.effectVisuals) this.effectVisuals.spawnStatusAffliction(side, dotHex);
      this._spawnBurst(side, dotHex, 'fall', 16);
      return;
    }

    if (kind === 'ATTACK_STRIKE') {
      rig.tintColor.setHex(hex);
      rig.tintTimer = 0.34;
      rig.hitTimer = 0.32;
      if (meta.attackerSide && this.actors[meta.attackerSide] && !this.actors[meta.attackerSide].isDead) {
        this.actors[meta.attackerSide].lungeTimer = Math.max(this.actors[meta.attackerSide].lungeTimer, 0.25);
      }
      this.shakeIntensity = Math.min(0.32, this.shakeIntensity + 0.18);
      this.cameraPunchZ = -0.4;
      this.cameraBiasX = side === 'enemy' ? 0.3 : -0.3;
      this._spawnSlashArc(side, hex);
      this._spawnMagicHalo(side, hex, 'expand');
      this._spawnBurst(side, hex, 'explode', 22);
      return;
    }

    if (kind === 'SKILL_BURST' || fxClass === 'fx-red') {
      rig.tintColor.setHex(hex);
      rig.tintTimer = 0.32;
      rig.hitTimer = 0.28;
      this.shakeIntensity = Math.min(0.28, this.shakeIntensity + 0.14);
      this.cameraPunchZ = -0.3;
      this._spawnMagicHalo(side, hex, 'expand');
      this._spawnBurst(side, hex, 'explode', 20);
      return;
    }

    // 비피해 버프/회복/디버프/활력 연출
    rig.tintColor.setHex(hex);
    rig.tintTimer = 0.3;
    if (fxClass === 'fx-blue' || fxClass === 'fx-green') {
      this._spawnMagicHalo(side, hex, 'rise');
      this._spawnBurst(side, hex, 'rise', 18);
    } else if (fxClass === 'fx-purple') {
      this._spawnMagicHalo(side, hex, 'fall');
      this._spawnBurst(side, hex, 'fall', 18);
    } else {
      this._spawnMagicHalo(side, hex, 'expand');
      this._spawnBurst(side, hex, 'explode', 16);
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
    const startY = mode === 'fall' ? 2.6 : (GROUND_Y + 0.08);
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
    if (this.backgroundOnly) {
      this.camera.fov = aspect < 0.75 ? 52 : 44;
      this.baseCamRadius = aspect < 0.75 ? 7.6 : 8.4;
    } else {
      this.baseCamRadius = aspect < 1.45 ? 10.8 : (aspect > 2.0 ? 8.3 : 8.9);
    }
    this.camera.updateProjectionMatrix();
  }

  _resolveTargetCameraShot() {
    if (this.backgroundOnly) {
      // 2A: 아웃포커싱 3D 배경 전용 완만한 시네마틱 유영 구도
      const turnShift = this.isEnemyTurn ? 0.08 : -0.04;
      return {
        azimuth: turnShift + Math.sin(this.elapsed * 0.24) * 0.09,
        elevation: 2.38 + Math.sin(this.elapsed * 0.32) * 0.1,
        radiusOffset: Math.cos(this.elapsed * 0.2) * 0.25 + (this.camActionTimer > 0 ? -0.45 : 0),
        lookX: Math.sin(this.elapsed * 0.18) * 0.35,
        lookY: 1.48
      };
    }
    if (this.combatVictory) {
      return {
        azimuth: -0.22 + Math.sin(this.elapsed * 0.45) * 0.08,
        elevation: 2.52,
        radiusOffset: -0.45,
        lookX: -0.68,
        lookY: 1.14
      };
    }
    if (this.camActionTimer > 0 && this.camActionShot) {
      return this.camActionShot;
    }
    if (this.targetHighlightActive || this.isCardSelected) {
      const aimAtEnemy = this.targetHighlightActive || this.selectedCardType === 'ATTACK';
      return aimAtEnemy
        ? { azimuth: 0.09, elevation: 2.06, radiusOffset: -0.58, lookX: 0.42, lookY: 1.08 }
        : { azimuth: -0.07, elevation: 2.12, radiusOffset: -0.42, lookX: -0.18, lookY: 1.08 };
    }
    if (this.isEnemyTurn) {
      return {
        azimuth: 0.16,
        elevation: 2.14,
        radiusOffset: -0.42,
        lookX: 0.46,
        lookY: 1.08
      };
    }
    // 기본 내 턴 구도: 안정적인 영웅 시점 + 아주 미세한 호흡 스웨이(랜덤 회전 제거)
    return {
      azimuth: -0.04 + Math.sin(this.elapsed * 0.42) * 0.024,
      elevation: 2.24 + Math.sin(this.elapsed * 0.55) * 0.035,
      radiusOffset: Math.cos(this.elapsed * 0.36) * 0.08,
      lookX: 0,
      lookY: this.baseCamLookY
    };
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

    if (this.fieldHandle?.animated) {
      updateNaturalField(this.fieldHandle.animated, dt, this.elapsed);
    }
    const targetRim = this.isEnemyTurn ? this.lights.enemyRimColor : this.lights.playerRimColor;
    this.lights.rimLight.color.lerp(targetRim, Math.min(1, dt * 4));
    this.lights.keyLight.intensity += (this.lights.baseKeyIntensity - this.lights.keyLight.intensity) * Math.min(1, dt * 5);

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

    // 1) 카메라 공전을 먼저 갱신한 뒤
    this._updateCamera(dt);

    // 2) 발이 땅에 고정된 캐릭터들이 항상 카메라 정면을 바라보도록 빌보드 갱신 (배경 전용 모드에서는 생략)
    if (!this.backgroundOnly) {
      this._updateActorRig(this.actors.player, dt);
      this._updateActorRig(this.actors.enemy, dt);
    }

    // 3) 드래그 타겟팅 3D 바닥 조준 링 갱신
    if (this.targetReticle) {
      const targetOp = this.targetHighlightActive ? (0.55 + Math.sin(this.elapsed * 8) * 0.2) : 0;
      this.targetReticle.material.opacity += (targetOp - this.targetReticle.material.opacity) * Math.min(1, dt * 14);
      this.targetReticle.rotation.z += dt * 1.8;
    }

    if (this.effectVisuals) this.effectVisuals.update(dt, this.elapsed);
    this._updateBursts(dt);
    this._updateVfxRings(dt);

    this.renderer.render(this.scene, this.camera);
  }

  _updateActorRig(rig, dt) {
    if (!rig) return;
    const dir = rig.side === 'player' ? 1 : -1;

    let offsetX = 0;
    if (rig.lungeTimer > 0) {
      rig.lungeTimer = Math.max(0, rig.lungeTimer - dt);
      const t = rig.lungeTimer / 0.25;
      offsetX += dir * Math.sin(t * Math.PI) * 0.9;
    }

    if (rig.hitTimer > 0) {
      rig.hitTimer = Math.max(0, rig.hitTimer - dt);
      const t = rig.hitTimer / 0.32;
      offsetX += -dir * Math.sin(t * Math.PI) * 0.38 + Math.sin(t * Math.PI * 6) * 0.1;
    }

    if (rig.flinchTimer > 0) {
      rig.flinchTimer = Math.max(0, rig.flinchTimer - dt);
      const t = rig.flinchTimer / 0.28;
      offsetX += Math.sin(t * Math.PI * 5) * 0.08;
    }

    if (rig.evadeTimer > 0) {
      rig.evadeTimer = Math.max(0, rig.evadeTimer - dt);
      const t = rig.evadeTimer / 0.28;
      offsetX += -dir * Math.sin(t * Math.PI) * 0.55;
    }

    // 발은 지면(GROUND_Y)에 완전히 접지 고정! (둥둥 띄우지 않음)
    rig.root.position.set(rig.baseX + offsetX, GROUND_Y, 0.22);
    rig.spriteMesh.position.y = 0.01;

    // 발바닥(y=0) 고정 상태에서 미세한 호흡 스케일만 적용 (발 위치 불변)
    const breathScale = rig.isDead ? 0.92 : (1 + Math.sin(this.elapsed * 2.1 + rig.breathPhase) * 0.009);
    rig.spriteMesh.scale.set(
      rig.computedScale.x,
      rig.computedScale.y * breathScale,
      1
    );

    // Y축 원통형 빌보드: 3D 카메라가 공전해도 일러스트가 항상 정면을 바라봄
    if (this.camera) {
      const dx = this.camera.position.x - rig.root.position.x;
      const dz = this.camera.position.z - rig.root.position.z;
      rig.spriteMesh.rotation.y = Math.atan2(dx, dz);
    }

    // 고화질 캐릭터 일러스트 자체에는 색조 틴트를 덮지 않고 원색 유지 (시각 효과는 3D 공간 VFX로만 표현)
    rig.tintTimer = 0;
    rig.spriteMat.color.setHex(0xffffff);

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

    if (this.camActionTimer > 0) {
      this.camActionTimer = Math.max(0, this.camActionTimer - dt);
    }

    // 상황 연동 연출 카메라 목표 구도로 부드럽게 스프링 보간
    const shot = this._resolveTargetCameraShot();
    const followSpeed = this.camActionTimer > 0 ? 5.6 : 3.2;
    const blend = 1 - Math.exp(-followSpeed * dt);
    this.camRig.azimuth += (shot.azimuth - this.camRig.azimuth) * blend;
    this.camRig.elevation += (shot.elevation - this.camRig.elevation) * blend;
    this.camRig.radiusOffset += (shot.radiusOffset - this.camRig.radiusOffset) * blend;
    this.camRig.lookX += (shot.lookX - this.camRig.lookX) * blend;
    this.camRig.lookY += (shot.lookY - this.camRig.lookY) * blend;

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

    const totalRadius = this.baseCamRadius + this.camRig.radiusOffset + this.cameraDollyOffset + this.cameraPunchZ;
    const totalAz = this.camRig.azimuth + this.pointer.smoothX * 0.045;

    const camX = Math.sin(totalAz) * totalRadius + this.cameraBiasX + shakeX;
    const camZ = Math.cos(totalAz) * totalRadius;
    const camY = this.camRig.elevation - this.pointer.smoothY * 0.12 + shakeY;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.camRig.lookX + this.cameraBiasX * 0.35, this.camRig.lookY, 0);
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
