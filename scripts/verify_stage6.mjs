#!/usr/bin/env node
/**
 * ============================================================================
 * scripts/verify_stage6.mjs — 6단계 나나 4상태(standing/attack/hit/guard) +
 *   경량 WebP 전환 + 무깜빡임 멀티 레이어 + 동기 버스트 큐 + 하위 호환 자동 검증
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
    const viewports = [
      { tag: '1280x720', width: 1280, height: 720 },
      { tag: '390x844', width: 390, height: 844 }
    ];

    for (const vp of viewports) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.route('https://cdn.jsdelivr.net/**', (r) => r.abort());

      const consoleErrors = [];
      const failedRequests = [];
      page.on('console', (m) => {
        if (m.type() === 'error') {
          const txt = m.text();
          if (txt.includes('net::ERR_FAILED')) return; // CDN abort에 의한 의도된 오프라인 로그 제외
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
      await page.waitForTimeout(300);

      // 1) 로비 경량 WebP 키 비주얼 로드 확인
      const lobbyInfo = await page.evaluate(() => {
        const img = document.querySelector('.lobby-key-img');
        return {
          src: img?.getAttribute('src') || '',
          complete: Boolean(img?.complete),
          w: img?.naturalWidth || 0,
          h: img?.naturalHeight || 0
        };
      });
      assertCheck(
        `[${vp.tag}] 로비 WebP 키 비주얼 로드`,
        lobbyInfo.src.endsWith('knight.webp') && lobbyInfo.complete && lobbyInfo.w === 1100 && lobbyInfo.h === 1610,
        `${lobbyInfo.src} (${lobbyInfo.w}x${lobbyInfo.h})`
      );

      // 2) 좀비토끼 나나(ELITE_ZOMBIE_NANA) 전투 즉시 진입 + 4레이어 선마운트 검증
      await page.evaluate(async () => {
        window.RogueManager.state.floor = 15;
        window.RogueManager.state.hp = 120;
        window.RogueManager.state.maxHp = 150;
        window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK, '001', '005', '008'];
        window.RogueManager.startCombatNode('ELITE');
        const eng = window.AppUI.engine;
        eng.enemy.enemyId = 'ELITE_ZOMBIE_NANA';
        eng.enemy.name = '좀비토끼 나나';
        eng.enemy.maxHp = 135;
        eng.enemy.hp = 135;
        eng.enemy.armor = 22;
        window.AppUI.enterRogueCombatView({
          floor: 15,
          isDream: false,
          nodeType: 'ELITE',
          enemyId: 'ELITE_ZOMBIE_NANA',
          isBoss: false,
          isElite: true,
          isDreamBoss: false
        });
        window.AppUI.flushAllLogs();
        window.AppUI.setHandSizeMode('NORMAL');
        await window.AssetResolver.preloadEnemyStates({ enemyId: 'ELITE_ZOMBIE_NANA', enemyName: '좀비토끼 나나' });
      });
      await page.waitForTimeout(350);

      const nanaMount = await page.evaluate(() => {
        const wrap = document.getElementById('pov-enemy-wrap');
        const layers = Array.from(wrap.querySelectorAll('.pov-enemy-state-img'));
        const boxes = layers.map((img) => {
          const r = img.getBoundingClientRect();
          return {
            role: img.dataset.layerRole,
            src: img.getAttribute('src'),
            complete: img.complete,
            natW: img.naturalWidth,
            natH: img.naturalHeight,
            x: +r.x.toFixed(1),
            y: +r.y.toFixed(1),
            w: +r.width.toFixed(1),
            h: +r.height.toFixed(1)
          };
        });
        const base = boxes[0];
        const maxDrift = boxes.reduce((acc, b) => Math.max(
          acc,
          Math.abs(b.x - base.x),
          Math.abs(b.y - base.y),
          Math.abs(b.w - base.w),
          Math.abs(b.h - base.h)
        ), 0);
        return {
          mountedLayers: wrap.dataset.mountedLayers,
          layerCount: layers.length,
          allDecoded: boxes.every((b) => b.complete && b.natW === 1100 && b.natH === 1610),
          maxDrift: +maxDrift.toFixed(2),
          boxes
        };
      });

      assertCheck(
        `[${vp.tag}] 나나 4상태 멀티 레이어 선마운트 & 0px 정렬`,
        nanaMount.layerCount === 4 && nanaMount.mountedLayers === '4' && nanaMount.allDecoded && nanaMount.maxDrift <= 1.0,
        `layers=${nanaMount.layerCount}, drift=${nanaMount.maxDrift}px`
      );

      // 3) 4상태 스냅샷 캡처 (standing / guard / attack / hit)
      const captureState = async (key, setupFn) => {
        const meta = await page.evaluate(setupFn);
        await page.waitForTimeout(70);
        const fileName = `stage6_nana_${key}_${vp.tag}.png`;
        await page.screenshot({ path: path.join(OUT_DIR, fileName) });
        return { fileName, ...meta };
      };

      const stStanding = await captureState('standing', () => {
        window.POVStage._clearQueue();
        window.POVStage.triggerEnemyState('standing', 0);
        const wrap = document.getElementById('pov-enemy-wrap');
        return { resolved: wrap.dataset.resolvedState, isFallback: wrap.dataset.isFallback };
      });
      assertCheck(`[${vp.tag}] 나나 standing 스냅샷`, stStanding.resolved === 'standing' && stStanding.isFallback === '0', stStanding.fileName);

      const stGuard = await captureState('guard', () => {
        window.POVStage._clearQueue();
        window.POVStage.lastBurstActionTs = 0;
        window.POVStage._handleFx({ side: 'enemy', fxClass: 'fx-blue', meta: { kind: 'BLOCKED', attackerSide: 'player' } });
        const wrap = document.getElementById('pov-enemy-wrap');
        const activeLayer = wrap.querySelector('.pov-enemy-state-img.is-active');
        return {
          resolved: wrap.dataset.resolvedState,
          isFallback: wrap.dataset.isFallback,
          activeSrc: activeLayer?.getAttribute('src') || '',
          hasShieldFx: Boolean(document.querySelector('#pov-vfx-overlay .fx-block-deflect.on-enemy'))
        };
      });
      assertCheck(
        `[${vp.tag}] 나나 BLOCKED → guard 전환 & 육각 방패 FX`,
        stGuard.resolved === 'guard' && stGuard.isFallback === '0' && stGuard.activeSrc.endsWith('/guard.webp') && stGuard.hasShieldFx,
        `${stGuard.activeSrc} (${stGuard.fileName})`
      );

      const stAttack = await captureState('attack', () => {
        window.POVStage._clearQueue();
        window.POVStage.lastBurstActionTs = 0;
        window.POVStage._handleFx({ side: 'player', fxClass: 'fx-red', meta: { kind: 'ATTACK_STRIKE', attackerSide: 'enemy' } });
        const wrap = document.getElementById('pov-enemy-wrap');
        const activeLayer = wrap.querySelector('.pov-enemy-state-img.is-active');
        return {
          resolved: wrap.dataset.resolvedState,
          isFallback: wrap.dataset.isFallback,
          activeSrc: activeLayer?.getAttribute('src') || ''
        };
      });
      assertCheck(
        `[${vp.tag}] 나나 ATTACK_STRIKE(플레이어 피격) → attack 전환`,
        stAttack.resolved === 'attack' && stAttack.isFallback === '0' && stAttack.activeSrc.endsWith('/attack.webp'),
        `${stAttack.activeSrc} (${stAttack.fileName})`
      );

      const stHit = await captureState('hit', () => {
        window.POVStage._clearQueue();
        window.POVStage.lastBurstActionTs = 0;
        window.POVStage._handleFx({ side: 'enemy', fxClass: 'fx-red', meta: { kind: 'ATTACK_STRIKE', attackerSide: 'player' } });
        const wrap = document.getElementById('pov-enemy-wrap');
        const activeLayer = wrap.querySelector('.pov-enemy-state-img.is-active');
        return {
          resolved: wrap.dataset.resolvedState,
          isFallback: wrap.dataset.isFallback,
          activeSrc: activeLayer?.getAttribute('src') || '',
          hasSlashFx: Boolean(document.querySelector('#pov-vfx-overlay .fx-enemy-slash'))
        };
      });
      assertCheck(
        `[${vp.tag}] 나나 ATTACK_STRIKE(적 피격) → hit 전환 & 참격 FX`,
        stHit.resolved === 'hit' && stHit.isFallback === '0' && stHit.activeSrc.endsWith('/hit.webp') && stHit.hasSlashFx,
        `${stHit.activeSrc} (${stHit.fileName})`
      );

      // 4) 1A/3A 세부 트리거 검증 (ARMOR → guard, COUNTER → attack, STATUS_DOT/HP_LOSS → hit dot-hit)
      if (vp.tag === '1280x720') {
        const triggerMatrix = await page.evaluate(() => {
          const pov = window.POVStage;
          const wrap = document.getElementById('pov-enemy-wrap');
          const reset = () => { pov._clearQueue(); pov.lastBurstActionTs = 0; };

          reset();
          pov._handleFx({ side: 'enemy', fxClass: 'fx-blue', meta: { kind: 'ARMOR' } });
          const armorGuard = wrap.dataset.resolvedState === 'guard' && wrap.dataset.isFallback === '0' && wrap.classList.contains('state-guard');

          reset();
          pov._handleFx({ side: 'player', fxClass: 'fx-red', meta: { kind: 'COUNTER', attackerSide: 'enemy' } });
          const counterAtk = wrap.dataset.resolvedState === 'attack' && wrap.dataset.isFallback === '0' && wrap.classList.contains('state-attack');

          reset();
          pov._handleFx({ side: 'enemy', fxClass: 'fx-red', meta: { kind: 'STATUS_DOT' } });
          const dotHit = wrap.dataset.resolvedState === 'hit' && wrap.dataset.isFallback === '0' && wrap.classList.contains('state-dot-hit');

          reset();
          pov._handleFx({ side: 'enemy', fxClass: 'fx-red', meta: { kind: 'HP_LOSS' } });
          const hpLossHit = wrap.dataset.resolvedState === 'hit' && wrap.dataset.isFallback === '0' && wrap.classList.contains('state-dot-hit');

          return { armorGuard, counterAtk, dotHit, hpLossHit };
        });

        assertCheck('나나 1A ARMOR → guard', triggerMatrix.armorGuard);
        assertCheck('나나 3A COUNTER(적 반격) → attack', triggerMatrix.counterAtk);
        assertCheck('나나 3A STATUS_DOT → hit(경량 dot-hit)', triggerMatrix.dotHit);
        assertCheck('나나 3A HP_LOSS → hit(경량 dot-hit)', triggerMatrix.hpLossHit);

        // 5) 동기 다단히트 버스트 스태거 검증 (BLOCKED → BLOCKED → ATTACK_STRIKE 동일 틱 발화)
        const t0State = await page.evaluate(() => {
          const pov = window.POVStage;
          const wrap = document.getElementById('pov-enemy-wrap');
          pov._clearQueue();
          pov.lastBurstActionTs = 0;
          pov._handleFx({ side: 'enemy', fxClass: 'fx-blue', meta: { kind: 'BLOCKED', attackerSide: 'player' } });
          pov._handleFx({ side: 'enemy', fxClass: 'fx-blue', meta: { kind: 'BLOCKED', attackerSide: 'player' } });
          pov._handleFx({ side: 'enemy', fxClass: 'fx-red', meta: { kind: 'ATTACK_STRIKE', attackerSide: 'player' } });
          return { state: wrap.dataset.resolvedState, queueLen: pov.fxQueue.length, hasTimer: Boolean(pov.fxQueueTimer) };
        });
        await page.waitForTimeout(260);
        const t1State = await page.evaluate(() => document.getElementById('pov-enemy-wrap').dataset.resolvedState);
        await page.waitForTimeout(550);
        const t2State = await page.evaluate(() => document.getElementById('pov-enemy-wrap').dataset.resolvedState);

        assertCheck(
          '동기 다단히트(BLOCKED×2 → ATTACK_STRIKE) 스태거 전환 (guard → hit → standing)',
          t0State.state === 'guard' && t0State.hasTimer && t0State.queueLen === 1 && t1State === 'hit' && t2State === 'standing',
          `t0=${t0State.state}(activeTimer=${t0State.hasTimer}, q=${t0State.queueLen}) → t1=${t1State} → t2=${t2State}`
        );

        // 5-b) 복합 스킬(공격+디버프 / 방어+버프 / 피격+패시브) 이후 standing 자동 복귀 회귀 검증
        const comboAttack0 = await page.evaluate(() => {
          const pov = window.POVStage;
          const wrap = document.getElementById('pov-enemy-wrap');
          pov._clearQueue();
          pov.lastBurstActionTs = 0;
          pov.isEnemyTurn = true;
          // 부패한 이빨: ATTACK_STRIKE + BLEED(fx-purple)
          pov._handleFx({ side: 'player', fxClass: 'fx-red', meta: { kind: 'ATTACK_STRIKE', attackerSide: 'enemy' } });
          pov._handleFx({ side: 'player', fxClass: 'fx-purple', meta: {} });
          return wrap.dataset.resolvedState;
        });
        await page.waitForTimeout(600);
        const comboAttackAfter = await page.evaluate(() => {
          window.POVStage.isEnemyTurn = false;
          return document.getElementById('pov-enemy-wrap').dataset.resolvedState;
        });
        assertCheck(
          '복합 공격(부패한 이빨: attack + fx-purple) → standing 자동 복귀',
          comboAttack0 === 'attack' && comboAttackAfter === 'standing',
          `now=${comboAttack0} → after=${comboAttackAfter}`
        );

        const comboArmor0 = await page.evaluate(() => {
          const pov = window.POVStage;
          const wrap = document.getElementById('pov-enemy-wrap');
          pov._clearQueue();
          pov.lastBurstActionTs = 0;
          // 시체 껍질: ARMOR + REGEN(fx-green)
          pov._handleFx({ side: 'enemy', fxClass: 'fx-blue', meta: { kind: 'ARMOR' } });
          pov._handleFx({ side: 'enemy', fxClass: 'fx-green', meta: {} });
          return wrap.dataset.resolvedState;
        });
        await page.waitForTimeout(580);
        const comboArmorAfter = await page.evaluate(() => document.getElementById('pov-enemy-wrap').dataset.resolvedState);
        assertCheck(
          '복합 방어(시체 껍질: guard + fx-green) → standing 자동 복귀',
          comboArmor0 === 'guard' && comboArmorAfter === 'standing',
          `now=${comboArmor0} → after=${comboArmorAfter}`
        );

        const comboHit0 = await page.evaluate(() => {
          const pov = window.POVStage;
          const wrap = document.getElementById('pov-enemy-wrap');
          pov._clearQueue();
          pov.lastBurstActionTs = 0;
          // 플레이어 공격 + 적 패시브/상태(fx-yellow) 동시 발화
          pov._handleFx({ side: 'enemy', fxClass: 'fx-red', meta: { kind: 'ATTACK_STRIKE', attackerSide: 'player' } });
          pov._handleFx({ side: 'enemy', fxClass: 'fx-yellow', meta: {} });
          return wrap.dataset.resolvedState;
        });
        await page.waitForTimeout(620);
        const comboHitAfter = await page.evaluate(() => document.getElementById('pov-enemy-wrap').dataset.resolvedState);
        assertCheck(
          '복합 피격(ATTACK_STRIKE + fx-yellow) → standing 자동 복귀',
          comboHit0 === 'hit' && comboHitAfter === 'standing',
          `now=${comboHit0} → after=${comboHitAfter}`
        );

        // 6) 스탠딩 1장 폴백 적(COAL_MOLE 굴토끼) 하위 호환 회귀 검증
        await page.evaluate(() => {
          const eng = window.AppUI.engine;
          eng.enemy.enemyId = 'COAL_MOLE';
          eng.enemy.name = '굴토끼';
          eng.enemy.maxHp = 85;
          eng.enemy.hp = 85;
          eng.enemy.armor = 14;
          window.AppUI.enterRogueCombatView({
            floor: 1,
            isDream: false,
            nodeType: 'NORMAL',
            enemyId: 'COAL_MOLE',
            isBoss: false,
            isElite: false,
            isDreamBoss: false
          });
          window.AppUI.flushAllLogs();
        });
        await page.waitForTimeout(220);

        const fallbackChecks = await page.evaluate(() => {
          const pov = window.POVStage;
          const wrap = document.getElementById('pov-enemy-wrap');
          const reset = () => { pov._clearQueue(); pov.lastBurstActionTs = 0; };
          const layers = wrap.querySelectorAll('.pov-enemy-state-img').length;

          reset();
          pov._handleFx({ side: 'enemy', fxClass: 'fx-blue', meta: { kind: 'BLOCKED', attackerSide: 'player' } });
          const guardFallback = wrap.dataset.resolvedState === 'standing' && wrap.dataset.isFallback === '1' && wrap.classList.contains('is-fallback-motion');

          reset();
          pov._handleFx({ side: 'enemy', fxClass: 'fx-blue', meta: { kind: 'ARMOR' } });
          const armorFallbackCast = wrap.dataset.resolvedState === 'standing' && wrap.classList.contains('state-cast');

          reset();
          pov._handleFx({ side: 'enemy', fxClass: 'fx-red', meta: { kind: 'STATUS_DOT' } });
          const dotFallbackFlinch = wrap.dataset.resolvedState === 'standing' && wrap.classList.contains('state-flinch') && !wrap.classList.contains('state-hit');

          reset();
          pov._handleFx({ side: 'player', fxClass: 'fx-red', meta: { kind: 'COUNTER', attackerSide: 'enemy' } });
          const counterFallbackAtk = wrap.dataset.requestedState === 'attack' && wrap.dataset.resolvedState === 'standing' && wrap.dataset.isFallback === '1' && wrap.classList.contains('state-attack');

          return { layers, guardFallback, armorFallbackCast, dotFallbackFlinch, counterFallbackAtk };
        });

        assertCheck('폴백 적(굴토끼) 단일 레이어 마운트', fallbackChecks.layers === 1, `layers=${fallbackChecks.layers}`);
        assertCheck('폴백 적 BLOCKED → standing 폴백', fallbackChecks.guardFallback);
        assertCheck('폴백 적 ARMOR → standing + cast 유지', fallbackChecks.armorFallbackCast);
        assertCheck('폴백 적 3A STATUS_DOT → standing + flinch 유지', fallbackChecks.dotFallbackFlinch);
        assertCheck('폴백 적 3A COUNTER → attack 폴백 돌진', fallbackChecks.counterFallbackAtk);
      }

      assertCheck(
        `[${vp.tag}] 콘솔 에러 & 404 리소스 실패 0건`,
        consoleErrors.length === 0 && failedRequests.length === 0,
        consoleErrors.concat(failedRequests).join(' | ') || 'clean'
      );

      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  const passed = checks.filter((c) => c.ok).length;
  console.log(`\n=== STAGE 6 VERIFICATION SUMMARY: ${passed}/${checks.length} PASS ===`);
  if (passed !== checks.length) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
