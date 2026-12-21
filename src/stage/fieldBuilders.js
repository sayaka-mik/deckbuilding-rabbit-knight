/**
 * ============================================================================
 * Three.js 자연 필드 빌더 (src/stage/fieldBuilders.js)
 * - 들판(MEADOW), 황야(WASTELAND), 호수가(LAKESIDE), 설산(SNOWFIELD),
 *   마탑(MAGE_TOWER), 성소(SANCTUARY), 별빛 성좌(STARLIGHT) 3D 지형 & 소품 생성
 * ============================================================================
 */

function createSkyTexture(THREE, topHex, midHex, botHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, midHex);
  grad.addColorStop(1, botHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 중앙 결투 공간(반경 ~4.2)은 평평하게 유지하고 외곽만 자연스럽게 기복을 주는 지형 생성
 */
function createTerrainMesh(THREE, colorHex, hillHeight = 1.4, roughness = 0.92, seed = 1) {
  const geo = new THREE.PlaneGeometry(54, 42, 38, 30);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x * 0.85, z + 0.2);
    const flatBlend = Math.max(0, Math.min(1, (dist - 4.4) / 4.2));
    const wave =
      Math.sin(x * 0.26 + seed) * Math.cos(z * 0.24 - seed * 0.5) * hillHeight +
      Math.sin(x * 0.55 - z * 0.4 + seed) * (hillHeight * 0.32);
    // 뒤쪽(z < -4) 언덕은 시야 배경이 되도록 살짝 높임
    const backRise = z < -5 ? Math.min(2.8, (-z - 5) * 0.16) * hillHeight * 0.65 : 0;
    pos.setY(i, (wave + backRise) * flatBlend - 0.14);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness,
    metalness: 0.06,
    flatShading: true
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * 선택한 테마에 맞는 자연 필드 Group + 애니메이션 훅 객체 생성
 */
export function buildNaturalField(THREE, theme) {
  const group = new THREE.Group();
  const animated = {
    waterMesh: null,
    swayObjects: [],
    orbitObjects: [],
    pulseMaterials: []
  };

  // 1) 부드러운 그라데이션 하늘 배경 돔
  const skyTex = createSkyTexture(THREE, theme.skyTop, theme.skyMid, theme.skyBot);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(36, 20, 14), skyMat);
  group.add(skyDome);

  const type = theme.fieldType || 'MEADOW';

  // --------------------------------------------------------------------------
  // [1] MEADOW — 황혼의 초원 들판 (언덕, 흙길 공터, 흔들리는 풀숲/꽃, 원경 나무)
  // --------------------------------------------------------------------------
  if (type === 'MEADOW') {
    group.add(createTerrainMesh(THREE, theme.groundHex, 1.35, 0.94, 1.2));

    // 중앙 흙길 공터
    const clearing = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 36),
      new THREE.MeshStandardMaterial({ color: theme.groundAccentHex, roughness: 0.96 })
    );
    clearing.rotation.x = -Math.PI / 2;
    clearing.position.y = -0.11;
    group.add(clearing);

    // 풀숲 & 야생화 클러스터
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x437844, roughness: 0.9, flatShading: true });
    const flowerColors = [0xffe082, 0xffa6c9, 0xa8e0ff, 0xffffff];
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2 + (i % 3) * 0.14;
      const rad = 4.7 + (i % 5) * 1.45;
      const x = Math.cos(ang) * rad * 1.25;
      const z = Math.sin(ang) * rad * 0.8 - 1.5;
      if (z > 3.2) continue;

      const tuft = new THREE.Group();
      tuft.position.set(x, -0.08, z);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.52 + (b % 2) * 0.18, 4), grassMat);
        blade.position.set((b - 1) * 0.1, 0.24, (b % 2) * 0.08);
        blade.rotation.z = (b - 1) * 0.18;
        tuft.add(blade);
      }
      if (i % 3 === 0) {
        const bud = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.09, 0),
          new THREE.MeshBasicMaterial({ color: flowerColors[i % flowerColors.length] })
        );
        bud.position.set(0, 0.56, 0);
        tuft.add(bud);
      }
      tuft.userData = { phase: i * 0.7, amp: 0.07 };
      group.add(tuft);
      animated.swayObjects.push(tuft);
    }

    // 원경 나무 실루엣 (양쪽 언덕)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453124, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x264d2d, roughness: 0.9, flatShading: true });
    const treeCoords = [
      [-9.5, -6.5, 1.3], [-6.2, -9.2, 1.5], [-1.8, -11.4, 1.15],
      [3.5, -10.8, 1.35], [7.8, -8.5, 1.55], [10.4, -5.8, 1.2]
    ];
    treeCoords.forEach(([tx, tz, sc], idx) => {
      const tree = new THREE.Group();
      tree.position.set(tx, -0.1, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.28 * sc, 1.8 * sc, 6), trunkMat);
      trunk.position.y = 0.9 * sc;
      const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.15 * sc, 2.2 * sc, 7), leafMat);
      crown1.position.y = 2.4 * sc;
      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.85 * sc, 1.8 * sc, 7), leafMat);
      crown2.position.y = 3.5 * sc;
      tree.add(trunk, crown1, crown2);
      tree.userData = { phase: idx * 1.1, amp: 0.025 };
      group.add(tree);
      animated.swayObjects.push(tree);
    });
  }

  // --------------------------------------------------------------------------
  // [2] WASTELAND — 노을빛 황야와 탄광 외곽 (암석 군락, 낡은 목책/폐허 기둥)
  // --------------------------------------------------------------------------
  else if (type === 'WASTELAND') {
    group.add(createTerrainMesh(THREE, theme.groundHex, 1.85, 0.96, 3.7));

    const dirt = new THREE.Mesh(
      new THREE.CircleGeometry(4.6, 32),
      new THREE.MeshStandardMaterial({ color: theme.groundAccentHex, roughness: 0.98 })
    );
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.y = -0.11;
    group.add(dirt);

    // 거친 황야 바위 군락
    const rockMat = new THREE.MeshStandardMaterial({ color: theme.propHex, roughness: 0.94, flatShading: true });
    const rockCoords = [
      [-6.8, -3.2, 1.4], [-5.2, -6.8, 2.0], [-1.5, -8.6, 1.7],
      [2.6, -8.2, 2.2], [6.4, -6.2, 1.8], [7.4, -2.5, 1.3], [-8.8, -7.8, 2.5], [9.2, -7.5, 2.4]
    ];
    rockCoords.forEach(([rx, rz, sc], idx) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78 * sc, 0), rockMat);
      rock.position.set(rx, 0.32 * sc, rz);
      rock.scale.set(1.2, 0.85 + (idx % 3) * 0.25, 1.0);
      rock.rotation.set(idx * 0.5, idx * 0.9, 0.2);
      group.add(rock);
    });

    // 낡은 탄광 나무 울타리 & 횃불 기둥
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b261a, roughness: 0.95 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff944d });
    [-4.6, -2.2, 2.2, 4.6].forEach((px, idx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.1, 0.24), woodMat);
      post.position.set(px, 0.85, -4.8 - (idx % 2) * 0.6);
      post.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
      group.add(post);

      if (idx === 0 || idx === 3) {
        const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), emberMat);
        lantern.position.set(px, 2.05, post.position.z);
        group.add(lantern);
      }
    });
  }

  // --------------------------------------------------------------------------
  // [3] LAKESIDE — 달빛 호수가 (일렁이는 반사 수면, 모래톱 결투지, 갈대밭)
  // --------------------------------------------------------------------------
  else if (type === 'LAKESIDE') {
    // 모래톱/자갈 결투지 섬
    const shore = new THREE.Mesh(
      new THREE.CylinderGeometry(4.65, 5.4, 0.34, 36),
      new THREE.MeshStandardMaterial({ color: theme.groundHex, roughness: 0.9, flatShading: true })
    );
    shore.position.set(0, -0.22, 0.4);
    group.add(shore);

    // 넓게 펼쳐진 호수 수면 (매 프레임 일렁이는 웨이브 애니메이션)
    const waterGeo = new THREE.PlaneGeometry(54, 42, 32, 24);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x164466,
      emissive: 0x0b253d,
      roughness: 0.22,
      metalness: 0.58,
      flatShading: true
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -0.18;
    group.add(waterMesh);
    animated.waterMesh = waterMesh;

    // 호수 위 달빛 반사 띠 & 원경 달
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 28),
      new THREE.MeshBasicMaterial({ color: 0xeaf6ff, fog: false })
    );
    moon.position.set(0, 7.2, -22);
    group.add(moon);

    const reflMat = new THREE.MeshBasicMaterial({
      color: 0x9be3ff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide
    });
    const refl = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 16), reflMat);
    refl.rotation.x = -Math.PI / 2;
    refl.position.set(0, -0.13, -10.5);
    group.add(refl);
    animated.pulseMaterials.push({ mat: reflMat, base: 0.22, amp: 0.08 });

    // 물가 갈대숲 군락
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x45735c, roughness: 0.9 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x8a6d48, roughness: 0.95 });
    for (let i = 0; i < 24; i++) {
      const side = i < 12 ? -1 : 1;
      const k = i % 12;
      const rx = side * (4.1 + (k % 4) * 0.72);
      const rz = -3.8 + Math.floor(k / 4) * 1.45;
      const reed = new THREE.Group();
      reed.position.set(rx, -0.14, rz);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1.35 + (k % 3) * 0.25, 5), reedMat);
      stalk.position.y = 0.68;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.24, 5), tipMat);
      head.position.y = 1.36 + (k % 3) * 0.2;
      reed.add(stalk, head);
      reed.userData = { phase: i * 0.65, amp: 0.09 };
      group.add(reed);
      animated.swayObjects.push(reed);
    }
  }

  // --------------------------------------------------------------------------
  // [4] SNOWFIELD — 만년설의 설산 (눈 언덕, 반투명 빙하 결정 기둥)
  // --------------------------------------------------------------------------
  else if (type === 'SNOWFIELD') {
    group.add(createTerrainMesh(THREE, theme.groundHex, 1.75, 0.88, 5.4));

    const snowPad = new THREE.Mesh(
      new THREE.CircleGeometry(4.6, 36),
      new THREE.MeshStandardMaterial({ color: 0xdbeaf7, roughness: 0.85 })
    );
    snowPad.rotation.x = -Math.PI / 2;
    snowPad.position.y = -0.11;
    group.add(snowPad);

    // 반투명 얼음 결정 기둥
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x8be2ff,
      emissive: 0x16496b,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.82,
      flatShading: true
    });
    const spireCoords = [
      [-6.8, -4.5, 3.2], [-4.5, -7.8, 4.4], [-0.8, -9.8, 3.6],
      [3.2, -8.9, 4.8], [6.2, -6.2, 3.8], [7.6, -3.4, 2.7]
    ];
    spireCoords.forEach(([ix, iz, h], idx) => {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.62 + (idx % 2) * 0.22, h, 5), iceMat);
      spire.position.set(ix, h * 0.42, iz);
      spire.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.14;
      group.add(spire);
    });
  }

  // --------------------------------------------------------------------------
  // [5] MAGE_TOWER — 고대 마탑 테라스 (석조 아치/기둥, 마법진, 부유 룬 & 양초)
  // --------------------------------------------------------------------------
  else if (type === 'MAGE_TOWER') {
    const stoneFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 7.6, 0.4, 12),
      new THREE.MeshStandardMaterial({ color: theme.groundHex, roughness: 0.8, metalness: 0.2 })
    );
    stoneFloor.position.set(0, -0.32, -0.4);
    group.add(stoneFloor);

    const runeRingMat = new THREE.MeshBasicMaterial({
      color: theme.propAccentHex,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide
    });
    const runeOuter = new THREE.Mesh(new THREE.RingGeometry(4.1, 4.28, 48), runeRingMat);
    runeOuter.rotation.x = -Math.PI / 2;
    runeOuter.position.y = -0.09;
    group.add(runeOuter);
    animated.orbitObjects.push({ obj: runeOuter, axis: 'z', speed: 0.2 });

    const pillarMat = new THREE.MeshStandardMaterial({ color: theme.propHex, roughness: 0.82, metalness: 0.22 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xe2b8ff });
    [-2.5, -1.9, -1.25, -0.65].forEach((ang) => {
      const r = 6.2;
      const px = Math.cos(ang) * r;
      const pz = Math.sin(ang) * r - 0.5;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 5.6, 8), pillarMat);
      col.position.set(px, 2.5, pz);
      group.add(col);

      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), flameMat);
      orb.position.set(px, 5.6, pz);
      group.add(orb);
      animated.orbitObjects.push({ obj: orb, axis: 'y', speed: 1.2 });
    });
  }

  // --------------------------------------------------------------------------
  // [6] SANCTUARY — 빛이 스미는 성소 (대리석 회랑 + 신성한 빛기둥 God-Rays)
  // --------------------------------------------------------------------------
  else if (type === 'SANCTUARY') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 34),
      new THREE.MeshStandardMaterial({ color: theme.groundHex, roughness: 0.52, metalness: 0.18 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.14;
    group.add(floor);

    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 4.6),
      new THREE.MeshStandardMaterial({ color: 0x5c2334, roughness: 0.85 })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, -0.12, 0.1);
    group.add(carpet);

    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xd2d0da, roughness: 0.45, metalness: 0.12 });
    [-6.2, -3.2, 3.2, 6.2].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 7.2, 12), marbleMat);
      col.position.set(px, 3.4, -5.2);
      group.add(col);
    });

    // 사선으로 쏟아지는 성광(God-ray)
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0xfff0ba,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    [-2.4, 0.4, 2.8].forEach((rx) => {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.85, 11, 14, 1, true), rayMat);
      cone.position.set(rx, 4.5, -2.5);
      cone.rotation.z = -0.28;
      group.add(cone);
    });
    animated.pulseMaterials.push({ mat: rayMat, base: 0.11, amp: 0.04 });
  }

  // --------------------------------------------------------------------------
  // [7] STARLIGHT — 몽중몽 별빛 성좌 (거울 바닥 + 공전하는 황금 성좌 링)
  // --------------------------------------------------------------------------
  else {
    const mirror = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({ color: 0x11102a, roughness: 0.25, metalness: 0.65 })
    );
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.y = -0.14;
    group.add(mirror);

    const goldRingMat = new THREE.MeshBasicMaterial({
      color: 0xf2c16b,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide
    });
    const r1 = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.34, 64), goldRingMat);
    r1.rotation.x = -Math.PI / 2;
    r1.position.y = -0.11;
    group.add(r1);
    animated.orbitObjects.push({ obj: r1, axis: 'z', speed: 0.18 });

    const astroRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.05, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.45 })
    );
    astroRing.position.set(0, 2.2, -5.8);
    astroRing.rotation.x = 0.55;
    group.add(astroRing);
    animated.orbitObjects.push({ obj: astroRing, axis: 'z', speed: 0.24 });

    const astroRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(4.9, 0.04, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xc59bff, transparent: true, opacity: 0.4 })
    );
    astroRing2.position.set(0, 2.2, -5.8);
    astroRing2.rotation.y = 0.7;
    group.add(astroRing2);
    animated.orbitObjects.push({ obj: astroRing2, axis: 'y', speed: -0.32 });
  }

  return { group, animated };
}

/**
 * 매 프레임 자연 필드 애니메이션(호수 일렁임, 풀/갈대 흔들림, 성좌 공전) 갱신
 */
export function updateNaturalField(target, dt, elapsed) {
  const animated = target?.animated || target;
  if (!animated) return;

  if (animated.waterMesh) {
    const pos = animated.waterMesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = Math.sin(x * 0.45 + elapsed * 1.6) * 0.055 + Math.cos(z * 0.55 - elapsed * 1.3) * 0.045;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }

  if (Array.isArray(animated.swayObjects)) {
    for (const obj of animated.swayObjects) {
      const { phase = 0, amp = 0.06 } = obj.userData || {};
      obj.rotation.z = Math.sin(elapsed * 1.9 + phase) * amp;
    }
  }

  if (Array.isArray(animated.orbitObjects)) {
    for (const item of animated.orbitObjects) {
      item.obj.rotation[item.axis] += dt * item.speed;
    }
  }

  if (Array.isArray(animated.pulseMaterials)) {
    for (const p of animated.pulseMaterials) {
      p.mat.opacity = p.base + Math.sin(elapsed * 2.1) * p.amp;
    }
  }
}
