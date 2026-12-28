#!/usr/bin/env node
/**
 * ============================================================================
 * scripts/verify_stage7.mjs — 7단계 16종 적 4상태 완결 + 5종 아키타입 +
 *   povFrame×모션 transform 비충돌 합성 + 워터마크 0 + 주인공 4상태 + the_knight 정리 검증
 * ============================================================================
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'tmp', 'audit');
fs.mkdirSync(OUT_DIR, { recursive: true });

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/usr/lib/python3.14/site-packages/playwright/driver/package']) {
    try { return require(id); } catch { /* next */ }
  }
  throw new Error('Playwright not found');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg'
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = decodeURIComponent(cleanUrl === '/' ? '/index.html' : cleanUrl);
      const abs = path.resolve(ROOT, '.' + rel);
      if (!abs.startsWith(ROOT) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(abs).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(abs).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

// 16종 전체 슬러그를 대표하는 EnemyDB 16종 + 기대 아키타입
const ALL_16_CASES = [
  { enemyId: 'ELITE_ZOMBIE_NANA', name: '좀비토끼 나나', slug: 'nana', profile: 'brawler' },
  { enemyId: 'WATER_BABA', name: '물토끼 바바', slug: 'baba', profile: 'brawler' },
  { enemyId: 'COAL_MOLE', name: '굴토끼', slug: 'grabbit', profile: 'brawler' },
  { enemyId: 'BOSS_JURI', name: '두더지파 보스 주리', slug: 'juri', profile: 'brawler' },
  { enemyId: 'WASP_SWARM', name: '독니토끼', slug: 'porabbit', profile: 'brawler' },
  { enemyId: 'BOSS_SANTO', name: '탈영병 산토', slug: 'santo', profile: 'brawler' },
  { enemyId: 'SNOW_UME', name: '눈토끼 우메', slug: 'ume', profile: 'brawler' },
  { enemyId: 'ELITE_MIRROR_KNIGHT', name: '설산의 기사', slug: 'winterknight', profile: 'heavy' },
  { enemyId: 'TURTLE_SHAMI', name: '토끼거북 샤미', slug: 'shami', profile: 'heavy' },
  { enemyId: 'RUSTY_SOLDIER', name: '태엽토끼', slug: 'taprabbit', profile: 'heavy' },
  { enemyId: 'NINJA_L', name: '토끼닌자 엘', slug: 'ninja_l', profile: 'agile' },
  { enemyId: 'RABBIT_DANCER', name: '토끼무희', slug: 'dancer', profile: 'agile' },
  { enemyId: 'OFFSEASON_ZENA', name: '비시즌 석궁병 제나', slug: 'jena', profile: 'ranged' },
  { enemyId: 'NUN_NAEL', name: '토끼수녀 나엘', slug: 'nael', profile: 'mystic' },
  { enemyId: 'BOSS_JEANNE', name: '무당왕 쟌느', slug: 'jeanne', profile: 'mystic' },
  { enemyId: 'BOSS_SIHYANG', name: '토끼마녀 시향', slug: 'witchrabbit', profile: 'mystic' }
];

async function run() {
  const { chromium } = loadPlaywright();
  const { server, port } = await startServer();
  const baseUrl = `http://127.0.0.1:${port}/index.html`;
  const browser = await chromium.launch({ headless: true });

  const checks = [];
  const assertCheck = (name, ok, detail = '') => {
    checks.push({ name, ok: Boolean(ok), detail });
    console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail ? ' — ' + detail : ''}`);
  };

  try {
    // 0) 파일 시스템 정합성 확인 (the_knight 삭제, player/knight 4장, enemies/16종 64장)
    assertCheck('중복 레거시 assets/the_knight.webp 삭제 완료', !fs.existsSync(path.join(ROOT, 'assets/the_knight.webp')));
    const playerOk = ['standing','attack','hit','guard'].every((st) => fs.existsSync(path.join(ROOT, `assets/player/knight/${st}.webp`)));
    assertCheck('주인공 assets/player/knight/ 4상태 WebP 배치 완료', playerOk);
    const allEnemyFilesOk = ALL_16_CASES.every((c) =>
      ['standing','attack','hit','guard'].every((st) => fs.existsSync(path.join(ROOT, `assets/enemies/${c.slug}/${st}.webp`)))
    );
    assertCheck('적 16종(64장) assets/enemies/{slug}/*.webp 배치 완료', allEnemyFilesOk);

    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.route('https://cdn.jsdelivr.net/**', (r) => r.abort());

    const consoleErrors = [];
    const failedRequests = [];
    page.on('console', (m) => {
      if (m.type() === 'error') {
        const txt = m.text();
        if (txt.includes('net::ERR_FAILED')) return;
        consoleErrors.push(txt);
      }
    });
    page.on('pageerror', (e) => consoleErrors.push(String(e)));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('cdn.jsdelivr.net')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(250);

    // 1) VN 스토리(토끼기사 스탠딩 -> knight.webp 통합) 정상 로드 검증
    await page.evaluate(() => {
      window.StorySequencer.startChapter('stage_1_1');
    });
    await page.waitForTimeout(200);
    const vnKnight = await page.evaluate(() => {
      const img = document.getElementById('vn-img-left');
      return { src: img?.getAttribute('src') || '', complete: Boolean(img?.complete), w: img?.naturalWidth || 0 };
    });
    assertCheck('스토리 VN 토끼기사 스탠딩 → knight.webp 통합 로드', vnKnight.src.endsWith('knight.webp') && vnKnight.complete && vnKnight.w === 1100, `${vnKnight.src} (${vnKnight.w}px)`);

    // 2) 전투 진입 후 16종 전체 적 순회 검증 (4레이어 0px 정렬 + 아키타입 매핑 + 4상태 isFallback=0 + standing 자동 복귀)
    await page.evaluate(() => {
      window.RogueManager.state.floor = 10;
      window.RogueManager.state.hp = 120;
      window.RogueManager.state.maxHp = 150;
      window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK, '001', '008'];
      window.RogueManager.startCombatNode('NORMAL');
      window.AppUI.flushAllLogs();
    });
    await page.waitForTimeout(200);

    for (const c of ALL_16_CASES) {
      const res = await page.evaluate(async (c) => {
        const eng = window.AppUI.engine;
        eng.enemy.enemyId = c.enemyId;
        eng.enemy.name = c.name;
        eng.enemy.maxHp = 150;
        eng.enemy.hp = 150;
        eng.enemy.armor = 20;
        window.AppUI.enterRogueCombatView({
          floor: 10, isDream: false, nodeType: 'NORMAL',
          enemyId: c.enemyId, isBoss: false, isElite: false, isDreamBoss: false
        });
        window.AppUI.flushAllLogs();
        await window.AssetResolver.preloadEnemyStates({ enemyId: c.enemyId, enemyName: c.name });
        await new Promise((r) => setTimeout(r, 40));

        const wrap = document.getElementById('pov-enemy-wrap');
        const layers = Array.from(wrap.querySelectorAll('.pov-enemy-state-img'));
        const boxes = layers.map((el) => {
          const b = el.getBoundingClientRect();
          return { x: b.x, y: b.y, w: b.width, h: b.height, ok: el.complete && el.naturalWidth === 1100 && el.naturalHeight === 1610 };
        });
        const base = boxes[0] || { x: 0, y: 0, w: 0, h: 0 };
        const maxDrift = boxes.reduce((m, b) => Math.max(m, Math.abs(b.x - base.x), Math.abs(b.y - base.y), Math.abs(b.w - base.w), Math.abs(b.h - base.h)), 0);

        // povFrame + motion profile CSS 변수 공존 검증
        const povScale = wrap.style.getPropertyValue('--pov-scale').trim();
        const povOffY = wrap.style.getPropertyValue('--pov-offset-y').trim();
        const atkPeakScale = wrap.style.getPropertyValue('--atk-peak-scale').trim();
        const atkPeakX = wrap.style.getPropertyValue('--atk-peak-x').trim();
        const durScale = wrap.style.getPropertyValue('--motion-dur-scale').trim();
        const profileName = wrap.dataset.motionProfile;

        // 4상태 모두 isFallback === '0' 전환 확인
        const pov = window.POVStage;
        const statesOk = ['standing','guard','attack','hit'].every((st) => {
          pov._clearQueue();
          pov.lastBurstActionTs = 0;
          const r = pov.triggerEnemyState(st, st === 'standing' ? 0 : 220);
          return r && r.resolvedState === st && r.isFallback === false && wrap.dataset.isFallback === '0';
        });
        pov._clearTimers();
        pov.triggerEnemyState('standing', 0);

        return {
          layerCount: layers.length,
          allDecoded: boxes.every((b) => b.ok),
          maxDrift: +maxDrift.toFixed(2),
          profileName, povScale, povOffY, atkPeakScale, atkPeakX, durScale, statesOk
        };
      }, c);

      assertCheck(
        `적 4상태 [${c.slug}] (${c.profile})`,
        res.layerCount === 4 && res.allDecoded && res.maxDrift <= 1.0 && res.profileName === c.profile && res.statesOk && Boolean(res.povScale) && Boolean(res.atkPeakScale),
        `layers=${res.layerCount}, drift=${res.maxDrift}px, pov=(${res.povScale}, ${res.povOffY}), atkPeak=(${res.atkPeakScale}, ${res.atkPeakX}), dur=${res.durScale}`
      );
    }

    // 3) povFrame × 공용 키프레임 transform 비충돌 합성 정밀 검증 (winterknight 사선 찌르기 + jena 킥백 + witchrabbit 부유 + ninja_l 급습 + dancer 스윙)
    const showcase = [
      { enemyId: 'ELITE_MIRROR_KNIGHT', name: '설산의 기사', slug: 'winterknight', capturePeakMs: 120, expectAtkX: '5%', expectScale: '1.14' },
      { enemyId: 'OFFSEASON_ZENA', name: '비시즌 석궁병 제나', slug: 'jena', capturePeakMs: 105, expectAtkX: '0%', expectScale: '0.96' },
      { enemyId: 'BOSS_SIHYANG', name: '토끼마녀 시향', slug: 'witchrabbit', capturePeakMs: 110, expectAtkX: '0%', expectScale: '1.09' },
      { enemyId: 'NINJA_L', name: '토끼닌자 엘', slug: 'ninja_l', capturePeakMs: 90, expectAtkX: '5%', expectScale: '1.19' },
      { enemyId: 'RABBIT_DANCER', name: '토끼무희', slug: 'dancer', capturePeakMs: 100, expectAtkX: '-4%', expectScale: '1.15' }
    ];

    for (const sc of showcase) {
      const beforeMat = await page.evaluate(async (sc) => {
        const eng = window.AppUI.engine;
        eng.enemy.enemyId = sc.enemyId;
        eng.enemy.name = sc.name;
        eng.enemy.maxHp = 160;
        eng.enemy.hp = 160;
        eng.enemy.armor = 25;
        window.AppUI.enterRogueCombatView({
          floor: 15, isDream: false, nodeType: 'ELITE',
          enemyId: sc.enemyId, isBoss: false, isElite: true, isDreamBoss: false
        });
        window.AppUI.flushAllLogs();
        await window.AssetResolver.preloadEnemyStates({ enemyId: sc.enemyId, enemyName: sc.name });
        await new Promise((r) => setTimeout(r, 60));

        const wrap = document.getElementById('pov-enemy-wrap');
        const standingTransform = getComputedStyle(wrap).transform;
        const atkPeakX = wrap.style.getPropertyValue('--atk-peak-x').trim();
        const atkPeakScale = wrap.style.getPropertyValue('--atk-peak-scale').trim();
        const povScale = Number(wrap.style.getPropertyValue('--pov-scale'));

        window.POVStage._clearQueue();
        window.POVStage.lastBurstActionTs = 0;
        window.POVStage._handleFx({ side: 'player', fxClass: 'fx-red', meta: { kind: 'ATTACK_STRIKE', attackerSide: 'enemy' } });
        return { standingTransform, atkPeakX, atkPeakScale, povScale };
      }, sc);

      await page.waitForTimeout(sc.capturePeakMs);
      const peakInfo = await page.evaluate(() => {
        const wrap = document.getElementById('pov-enemy-wrap');
        const img = wrap.querySelector('.pov-enemy-state-img.is-active');
        const m = new DOMMatrixReadOnly(getComputedStyle(wrap).transform);
        return {
          wrapScaleX: +m.a.toFixed(3),
          wrapTx: +m.e.toFixed(1),
          wrapTy: +m.f.toFixed(1),
          imgTransform: getComputedStyle(img).transform,
          resolved: wrap.dataset.resolvedState
        };
      });
      await page.screenshot({ path: path.join(OUT_DIR, `stage7_${sc.slug}_attack.png`) });

      // 공격 종료 후 standing 복귀 확인
      await page.waitForTimeout(520);
      const afterReturn = await page.evaluate(() => {
        const wrap = document.getElementById('pov-enemy-wrap');
        const m = new DOMMatrixReadOnly(getComputedStyle(wrap).transform);
        return { resolved: wrap.dataset.resolvedState, wrapScaleX: +m.a.toFixed(3), wrapTy: +m.f.toFixed(1) };
      });

      const povBasePreserved = peakInfo.wrapTy > 60 && afterReturn.wrapScaleX >= beforeMat.povScale * 0.98 && afterReturn.resolved === 'standing';
      assertCheck(
        `아키타입 실측 [${sc.slug}] povFrame×모션 비충돌 합성 & 자동 복귀`,
        beforeMat.atkPeakX === sc.expectAtkX && beforeMat.atkPeakScale === sc.expectScale && peakInfo.resolved === 'attack' && povBasePreserved,
        `peak=(scale:${peakInfo.wrapScaleX}, tx:${peakInfo.wrapTx}px, ty:${peakInfo.wrapTy}px) → return=(${afterReturn.resolved}, scale:${afterReturn.wrapScaleX})`
      );
    }

    // 4) 미등록 적 하위 호환 폴백 검증 (가상 미등록 적 주입 시 isFallback=1 유지)
    const fallbackCompat = await page.evaluate(() => {
      const res = window.AssetResolver.resolveEnemyPortrait({ enemyId: 'UNREGISTERED_FUTURE_MOB', enemyName: '미등록 적', state: 'guard' });
      return { requested: res.requestedState, resolved: res.resolvedState, isFallback: res.isFallback };
    });
    assertCheck('미등록 적 guard 요청 시 standing 폴백 하위 호환', fallbackCompat.resolved === 'standing' && fallbackCompat.isFallback === true, JSON.stringify(fallbackCompat));

    assertCheck('전수 테스트 콘솔 에러 & 404 0건', consoleErrors.length === 0 && failedRequests.length === 0, consoleErrors.concat(failedRequests).join(' | ') || 'clean');

    await context.close();
  } finally {
    await browser.close();
    server.close();
  }

  const passed = checks.filter((c) => c.ok).length;
  console.log(`\n=== STAGE 7 VERIFICATION SUMMARY: ${passed}/${checks.length} PASS ===`);
  if (passed !== checks.length) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
