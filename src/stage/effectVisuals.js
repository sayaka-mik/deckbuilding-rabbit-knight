/**
 * ============================================================================
 * Three.js 컨셉 카드 · 의념 · 상태이상 · 규칙 정밀 연출 모듈 (src/stage/effectVisuals.js)
 * - 쌍방 효과(희망의 기사, 얼어붙은 바다여, 무지몽매, 실명)는 양측 모두 연출
 * - 반격(도깨비바늘/바바야가), 자해(설산의 독배/피해망상), 상태이상 도트, 완전 방어 분리 연출
 * ============================================================================
 */

export class EffectVisualsManager {
  constructor(THREE, scene, lights, actors) {
    this.THREE = THREE;
    this.scene = scene;
    this.lights = lights;
    this.actors = actors;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.tempestActive = false;
    this.lightningCooldown = 2.0;
    this.lightningFlash = 0;
    this.rainLines = this._createRainSystem();
    this.rainLines.visible = false;
    this.root.add(this.rainLines);

    this.actorAuras = {
      player: this._createActorAuraSet('player'),
      enemy: this._createActorAuraSet('enemy')
    };

    this.oneshots = [];
  }

  _createRainSystem() {
    const THREE = this.THREE;
    const dropCount = 260;
    const positions = new Float32Array(dropCount * 2 * 3);
    for (let i = 0; i < dropCount; i++) {
      const x = (Math.random() - 0.5) * 20;
      const y = Math.random() * 10;
      const z = (Math.random() - 0.5) * 12 - 1;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x - 0.16;
      positions[i * 6 + 4] = y - 0.72;
      positions[i * 6 + 5] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xaad8ff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false
    });
    return new THREE.LineSegments(geo, mat);
  }

  _createActorAuraSet(side) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    const group = new THREE.Group();
    rig.root.add(group);

    // A) 안개얼음성채: 반투명 육각 빙벽
    const iceWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.48, 2.35, 6, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x8be5ff,
        emissive: 0x1a5f82,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        flatShading: true,
        depthWrite: false
      })
    );
    iceWall.position.y = 1.18;
    iceWall.visible = false;
    group.add(iceWall);

    // B) 기사도: 바닥 황금 문양 링
    const chivalryRing = new THREE.Mesh(
      new THREE.RingGeometry(1.32, 1.52, 8),
      new THREE.MeshBasicMaterial({
        color: 0xf2c16b,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    chivalryRing.rotation.x = -Math.PI / 2;
    chivalryRing.position.y = 0.03;
    chivalryRing.visible = false;
    group.add(chivalryRing);

    // C) 구도자 / 승천자: 머리 위 성광 후광
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.74, 0.045, 8, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffe89e,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending
      })
    );
    halo.rotation.x = Math.PI / 2 - 0.18;
    halo.position.y = 3.1;
    halo.visible = false;
    group.add(halo);

    // D) 도깨비바늘: 회전 가시 결정 6개
    const thornsGroup = new THREE.Group();
    thornsGroup.position.y = 1.0;
    const thornMat = new THREE.MeshBasicMaterial({ color: 0x7ee787 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 4), thornMat);
      spike.position.set(Math.cos(ang) * 1.25, 0, Math.sin(ang) * 1.25);
      spike.rotation.z = -Math.PI / 2;
      spike.rotation.y = -ang;
      thornsGroup.add(spike);
    }
    thornsGroup.visible = false;
    group.add(thornsGroup);

    // E) 바바야가: 공전 반사 구체 3개
    const babayagaGroup = new THREE.Group();
    babayagaGroup.position.y = 1.5;
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xff8a75 });
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), orbMat);
      orb.position.set(Math.cos(ang) * 1.32, Math.sin(ang) * 0.22, Math.sin(ang) * 1.32);
      babayagaGroup.add(orb);
    }
    babayagaGroup.visible = false;
    group.add(babayagaGroup);

    // F) 디버프(저주/출혈/착란) 바닥 소용돌이 링
    const debuffRing = new THREE.Mesh(
      new THREE.RingGeometry(1.02, 1.28, 6),
      new THREE.MeshBasicMaterial({
        color: 0xc59bff,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    debuffRing.rotation.x = -Math.PI / 2;
    debuffRing.position.y = 0.04;
    debuffRing.visible = false;
    group.add(debuffRing);

    // G) 송곳니 / 언데드 링
    const fangRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.04, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xff4d6d,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending
      })
    );
    fangRing.rotation.x = Math.PI / 2;
    fangRing.position.y = 0.16;
    fangRing.visible = false;
    group.add(fangRing);

    // H) 실명 연막 구체
    const blindCloud = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0x262038,
        transparent: true,
        opacity: 0.52,
        depthWrite: false
      })
    );
    blindCloud.position.set(0, 2.3, 0.32);
    blindCloud.visible = false;
    group.add(blindCloud);

    return {
      group,
      iceWall,
      chivalryRing,
      halo,
      thornsGroup,
      babayagaGroup,
      debuffRing,
      fangRing,
      blindCloud
    };
  }

  syncFromCombatState(playerData, enemyData) {
    const allStatuses = [...(playerData?.statuses || []), ...(enemyData?.statuses || [])];
    const hasTempest = allStatuses.some(s => s.id === 'CTX_TEMPEST' && s.stacks > 0);
    this.tempestActive = hasTempest;
    this.rainLines.visible = hasTempest;

    this._syncSideAuras('player', playerData?.statuses || []);
    this._syncSideAuras('enemy', enemyData?.statuses || []);
  }

  _syncSideAuras(side, statuses) {
    const aura = this.actorAuras[side];
    if (!aura) return;
    const has = (id) => statuses.some(s => s.id === id && s.stacks > 0);

    aura.iceWall.visible = has('CTX_MIST_FORTRESS');
    aura.chivalryRing.visible = has('CTX_CHIVALRY');
    aura.halo.visible = has('CTX_SEEKER') || has('CTX_ASCENDANT');
    aura.thornsGroup.visible = has('THORNS');
    aura.babayagaGroup.visible = has('BABA_YAGA');
    aura.fangRing.visible = has('CTX_FANG') || has('UNDEAD');
    aura.blindCloud.visible = has('BLIND');

    const hasCurse = has('CURSE') || has('DELIRIUM');
    const hasBleed = has('BLEED');
    aura.debuffRing.visible = hasCurse || hasBleed;
    if (aura.debuffRing.visible) {
      aura.debuffRing.material.color.setHex(hasBleed && !hasCurse ? 0xff4d6d : 0xc59bff);
    }
  }

  /**
   * 게임 규칙과 1:1 일치하는 컨셉 카드 발동 3D 연출
   */
  triggerCardConceptVfx(cardId, cardType) {
    // 047 폭풍검 -> 하늘에서 내리꽂히는 3D 번개 + 즉각 폭우
    if (cardId === '047') {
      this.spawnLightningBolt('enemy', 0x9ee6ff);
      this.lightningFlash = 1.0;
      return;
    }

    // 040 희망의 기사 -> 자신과 적 "모두"의 버프/디버프 정화 -> 양측 모두에게 성광 기둥!
    if (cardId === '040') {
      this.spawnHolyPillar('player');
      this.spawnHolyPillar('enemy');
      return;
    }

    // 044 신성의식 / 009 숭고 / 042 생명보험 -> 아군 성광 기둥
    if (['044', '009', '042'].includes(cardId)) {
      this.spawnHolyPillar('player');
      return;
    }

    // 019 얼어붙은 바다여 -> 양측 모두 피해 + 아군 방어도 -> 양측 빙결 파동!
    if (cardId === '019') {
      this.spawnIceWave('player');
      this.spawnIceWave('enemy');
      return;
    }

    // 029 눈사태 / 010 얼음방패 / 030 안개얼음성채 -> 아군 빙결 파동
    if (['029', '010', '030'].includes(cardId)) {
      this.spawnIceWave('player');
      return;
    }

    // 020 무지몽매 / 026 실명 -> 양측 모두에게 상태이상 -> 양측 파동!
    if (['020', '026'].includes(cardId)) {
      this.spawnWitchVortex('player', 0xc59bff);
      this.spawnWitchVortex('enemy', 0xc59bff);
      return;
    }

    // 017 설산의 독배 / 045 피해망상 -> 자해 스킬 (적은 움직이지 않음!)
    if (['017', '045'].includes(cardId)) {
      this.spawnSelfHarmPulse('player');
      return;
    }

    // 004 강제정산 / 031 굴절 / 039 토끼마녀의 금고 / 003 저주 / 012 착란 -> 마녀 소용돌이
    if (['004', '031', '039', '003', '012'].includes(cardId)) {
      this.spawnWitchVortex('enemy', 0xc88cff);
      return;
    }

    // 008 토끼기사의 지혜 / 013 복수 / 011 용자의 행운 -> X자 대형 검기
    if (['008', '013', '011'].includes(cardId)) {
      const col = cardId === '013' ? 0xff4d6d : 0xf2c16b;
      this.spawnCrossSlash('enemy', col);
      return;
    }

    // 901 오류코드 -> 글리치 큐브 폭발
    if (cardId === '901') {
      this.spawnGlitchBurst('enemy');
      return;
    }

    if (cardType === 'ATTACK') {
      this.spawnCrossSlash('enemy', 0xff9eb0, 0.72);
    }
  }

  /**
   * 반격 전용 3D 반사 에너지 빔 (도깨비바늘 / 바바야가 — 때리는 모션 대신 반사 광선!)
   */
  spawnCounterBeam(fromSide, toSide, colorHex = 0x7ee787) {
    const THREE = this.THREE;
    const fromRig = this.actors[fromSide];
    const toRig = this.actors[toSide];
    if (!fromRig || !toRig) return;

    const pts = [];
    const x1 = fromRig.root.position.x;
    const x2 = toRig.root.position.x;
    const segs = 10;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const arcY = 1.25 + Math.sin(t * Math.PI) * 0.75 + (i > 0 && i < segs ? (Math.random() - 0.5) * 0.35 : 0);
      pts.push(new THREE.Vector3(x1 + (x2 - x1) * t, arcY, 0.35));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.root.add(line);
    this.oneshots.push({ obj: line, geo, mat, age: 0, maxAge: 0.32, kind: 'fade' });
  }

  /**
   * 자해 전용 내향 수축 펄스 (설산의 독배 / 피해망상 — 적이 때리지 않음!)
   */
  spawnSelfHarmPulse(side) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const geo = new THREE.RingGeometry(1.15, 1.45, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff4d6d,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(rig.root.position.x, 1.35, rig.root.position.z + 0.35);
    this.root.add(mesh);
    this.oneshots.push({ obj: mesh, geo, mat, age: 0, maxAge: 0.38, kind: 'implode' });
  }

  /**
   * 상태이상 도트(저주/출혈/착란/인내 폭발) 및 HP 상실 전용 내부 파열 연출
   */
  spawnStatusAffliction(side, colorHex = 0xc59bff) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const geo = new THREE.OctahedronGeometry(0.9, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      wireframe: true,
      transparent: true,
      opacity: 0.85
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(rig.root.position.x, 1.35, rig.root.position.z + 0.3);
    this.root.add(mesh);
    this.oneshots.push({ obj: mesh, geo, mat, age: 0, maxAge: 0.42, kind: 'vortex' });
  }

  /**
   * 방어막 완전 차단(BLOCKED) 전용 육각 쉴드 튕겨냄 연출
   */
  spawnBlockDeflect(side) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const geo = new THREE.RingGeometry(0.8, 1.15, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x7dcfff,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    const frontX = rig.root.position.x + (side === 'player' ? 0.55 : -0.55);
    mesh.position.set(frontX, 1.35, rig.root.position.z + 0.45);
    this.root.add(mesh);
    this.oneshots.push({ obj: mesh, geo, mat, age: 0, maxAge: 0.32, kind: 'cross' });
  }

  spawnLightningBolt(side, colorHex = 0xc2f0ff) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const pts = [];
    const baseX = rig.root.position.x + (Math.random() - 0.5) * 0.6;
    const baseZ = rig.root.position.z + 0.3;
    const segments = 9;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const jitter = (i === 0 || i === segments) ? 0 : (Math.random() - 0.5) * 0.95;
      pts.push(new THREE.Vector3(baseX + jitter, 7.6 * (1 - t) + 0.1, baseZ + jitter * 0.3));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.root.add(line);
    this.oneshots.push({ obj: line, geo, mat, age: 0, maxAge: 0.28, kind: 'fade' });
  }

  spawnIceWave(side) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const group = new THREE.Group();
    group.position.set(rig.root.position.x, -0.05, rig.root.position.z);
    const mat = new THREE.MeshBasicMaterial({ color: 0x8ae8ff, transparent: true, opacity: 0.85 });
    const geos = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const g = new THREE.ConeGeometry(0.22, 1.35, 5);
      geos.push(g);
      const shard = new THREE.Mesh(g, mat);
      shard.position.set(Math.cos(ang) * 1.15, 0.55, Math.sin(ang) * 1.15);
      shard.rotation.z = -Math.cos(ang) * 0.35;
      shard.rotation.x = Math.sin(ang) * 0.35;
      group.add(shard);
    }
    this.root.add(group);
    this.oneshots.push({ obj: group, geos, mat, age: 0, maxAge: 0.55, kind: 'iceWave' });
  }

  spawnHolyPillar(side) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const geo = new THREE.CylinderGeometry(1.1, 1.35, 9.5, 20, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe69c,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const pillar = new THREE.Mesh(geo, mat);
    pillar.position.set(rig.root.position.x, 4.5, rig.root.position.z);
    this.root.add(pillar);
    this.oneshots.push({ obj: pillar, geo, mat, age: 0, maxAge: 0.62, kind: 'pillar' });
  }

  spawnWitchVortex(side, colorHex = 0xc88cff) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const geo = new THREE.TorusGeometry(1.35, 0.12, 8, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.position.set(rig.root.position.x, 1.4, rig.root.position.z + 0.3);
    this.root.add(ring);
    this.oneshots.push({ obj: ring, geo, mat, age: 0, maxAge: 0.52, kind: 'vortex' });
  }

  spawnCrossSlash(side, colorHex = 0xf2c16b, scale = 1.0) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const group = new THREE.Group();
    group.position.set(rig.root.position.x, 1.35, rig.root.position.z + 0.48);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const g1 = new THREE.PlaneGeometry(2.6 * scale, 0.22 * scale);
    const g2 = new THREE.PlaneGeometry(2.6 * scale, 0.22 * scale);
    const s1 = new THREE.Mesh(g1, mat);
    s1.rotation.z = 0.72;
    const s2 = new THREE.Mesh(g2, mat);
    s2.rotation.z = -0.72;
    group.add(s1, s2);
    this.root.add(group);
    this.oneshots.push({ obj: group, geos: [g1, g2], mat, age: 0, maxAge: 0.34, kind: 'cross' });
  }

  spawnGlitchBurst(side) {
    const THREE = this.THREE;
    const rig = this.actors[side];
    if (!rig) return;

    const group = new THREE.Group();
    group.position.set(rig.root.position.x, 1.3, rig.root.position.z + 0.35);
    const mat = new THREE.MeshBasicMaterial({ color: 0xd08cff, wireframe: true, transparent: true, opacity: 0.95 });
    const geos = [];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.BoxGeometry(0.28, 0.28, 0.28);
      geos.push(g);
      const cube = new THREE.Mesh(g, mat);
      cube.position.set((Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 0.8);
      group.add(cube);
    }
    this.root.add(group);
    this.oneshots.push({ obj: group, geos, mat, age: 0, maxAge: 0.45, kind: 'vortex' });
  }

  update(dt, elapsed) {
    if (this.tempestActive) {
      const pos = this.rainLines.geometry.attributes.position;
      const fallSpeed = 14.5 * dt;
      const windX = -3.2 * dt;
      for (let i = 0; i < pos.count; i += 2) {
        let x = pos.getX(i) + windX;
        let y = pos.getY(i) - fallSpeed;
        if (y < -0.2) {
          y = 9.5 + Math.random() * 1.5;
          x = (Math.random() - 0.5) * 21;
        }
        pos.setXY(i, x, y);
        pos.setXY(i + 1, x - 0.16, y - 0.72);
      }
      pos.needsUpdate = true;

      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 2.6 + Math.random() * 2.8;
        this.lightningFlash = 0.85;
        this.spawnLightningBolt(Math.random() < 0.75 ? 'enemy' : 'player', 0xbde8ff);
      }
    }

    if (this.lightningFlash > 0.01 && this.lights?.keyLight) {
      this.lightningFlash *= Math.pow(0.015, dt);
      this.lights.keyLight.intensity = Math.max(this.lights.keyLight.intensity, 1.8 + this.lightningFlash * 3.0);
    }

    ['player', 'enemy'].forEach((side) => {
      const aura = this.actorAuras[side];
      if (!aura) return;
      if (aura.iceWall.visible) aura.iceWall.rotation.y += dt * 0.45;
      if (aura.chivalryRing.visible) aura.chivalryRing.rotation.z += dt * 0.8;
      if (aura.halo.visible) {
        aura.halo.rotation.z += dt * 1.2;
        aura.halo.position.y = 3.1 + Math.sin(elapsed * 2.6) * 0.06;
      }
      if (aura.thornsGroup.visible) aura.thornsGroup.rotation.y += dt * 2.1;
      if (aura.babayagaGroup.visible) aura.babayagaGroup.rotation.y -= dt * 2.4;
      if (aura.debuffRing.visible) aura.debuffRing.rotation.z -= dt * 1.3;
      if (aura.fangRing.visible) {
        const s = 1 + Math.sin(elapsed * 4.5) * 0.07;
        aura.fangRing.scale.set(s, s, 1);
      }
      if (aura.blindCloud.visible) {
        aura.blindCloud.position.x = Math.sin(elapsed * 2.2) * 0.16;
      }
    });

    for (let i = this.oneshots.length - 1; i >= 0; i--) {
      const fx = this.oneshots[i];
      fx.age += dt;
      if (fx.age >= fx.maxAge) {
        this.root.remove(fx.obj);
        if (fx.geo) fx.geo.dispose();
        if (fx.geos) fx.geos.forEach(g => g.dispose());
        if (fx.mat) fx.mat.dispose();
        this.oneshots.splice(i, 1);
        continue;
      }
      const p = fx.age / fx.maxAge;
      if (fx.kind === 'iceWave') {
        const s = 0.65 + p * 0.9;
        fx.obj.scale.set(s, 0.5 + Math.sin(p * Math.PI) * 0.9, s);
        fx.mat.opacity = Math.max(0, (1 - p) * 0.88);
      } else if (fx.kind === 'pillar') {
        const s = 1.15 - p * 0.45;
        fx.obj.scale.set(s, 1, s);
        fx.mat.opacity = Math.max(0, (1 - p) * 0.72);
      } else if (fx.kind === 'implode') {
        const s = Math.max(0.15, 1.35 - p * 1.15);
        fx.obj.scale.set(s, s, 1);
        fx.mat.opacity = Math.max(0, (1 - p) * 0.9);
      } else if (fx.kind === 'vortex') {
        fx.obj.rotation.z += dt * 7.5;
        fx.obj.rotation.y += dt * 5.0;
        const s = 0.6 + p * 1.4;
        fx.obj.scale.set(s, s, s);
        fx.mat.opacity = Math.max(0, (1 - p) * 0.92);
      } else if (fx.kind === 'cross') {
        const s = 0.7 + p * 0.85;
        fx.obj.scale.set(s, s, 1);
        fx.mat.opacity = Math.max(0, 1 - p * p);
      } else {
        fx.mat.opacity = Math.max(0, 1 - p);
      }
    }
  }
}
