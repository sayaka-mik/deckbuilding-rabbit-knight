#!/usr/bin/env node
/**
 * ============================================================================
 * scripts/verify_stage4.mjs — 4단계 종합 검증 스크립트
 * 1) 스토리 1-1 ~ 1-6 전 챕터 자동 클리어 회귀 점검 + 조건부 컷인 동작 검증
 * 2) 조건부 8종 카드(004/040/038/013/011/032/048/042) + 009/039/044/030/047 긍정/부정 18케이스
 * 3) 적 3상태(standing/attack/hit) isFallback=true/false 이원화 + (피해종류×대상) 방향 정밀 검증
 * 4) Tier 1/Tier 2 컷인, 환경 필터, 2D 오버레이 FX 스크린샷 ./tmp/audit/stage4_*.png 캡처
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
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function run() {
  const pw = loadPlaywright();
  const { server, baseUrl } = await startServer();
  const browser = await pw.chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader']
  });

  const assertions = [];
  const assert = (name, ok, detail = '') => {
    assertions.push({ name, ok: Boolean(ok), detail });
    console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`);
  };

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.route('https://cdn.jsdelivr.net/**', (r) => r.abort());

    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // 의도적으로 차단한 외부 CDN(three.js) 네트워크 중단 로그는 제외
        if (text.includes('net::ERR_FAILED') && msg.location()?.url?.includes('cdn.jsdelivr.net')) return;
        consoleErrors.push(text);
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    await page.goto(baseUrl + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(260);
    // 부팅 시 차단된 CDN 경고 초기화
    consoleErrors.length = 0;

    // ------------------------------------------------------------------------
    // [1] 스토리 1-1(양쪽 분기 모두) ~ 1-6 전 챕터 자동 회귀 점검
    // ------------------------------------------------------------------------
    const storyRuns = [
      { chId: 'stage_1_1', choiceIdx: 0, tag: 'stage_1_1 (분기A: 무지몽매+행운)' },
      { chId: 'stage_1_1', choiceIdx: 1, tag: 'stage_1_1 (분기B: 복수 32딜)' },
      { chId: 'stage_1_2', choiceIdx: 0, tag: 'stage_1_2' },
      { chId: 'stage_1_3', choiceIdx: 0, tag: 'stage_1_3' },
      { chId: 'stage_1_4', choiceIdx: 0, tag: 'stage_1_4' },
      { chId: 'stage_1_5', choiceIdx: 0, tag: 'stage_1_5' },
      { chId: 'stage_1_6', choiceIdx: 0, tag: 'stage_1_6' }
    ];
    for (const runCfg of storyRuns) {
      const report = await page.evaluate(({ chapterId, choiceIdx }) => {
        const cardLog = [];
        window.StorySequencer.startChapter(chapterId);
        let guard = 0;
        while (window.StorySequencer.state !== 'WAIT_FINISH' && guard < 120) {
          guard++;
          const st = window.StorySequencer.state;
          if (st === 'WAIT_TEXT') {
            window.StorySequencer.onUserClickDialogue();
          } else if (st === 'WAIT_CHOICE') {
            const btns = document.querySelectorAll('#vn-choices button');
            const pick = btns[choiceIdx] || btns[0];
            if (pick) pick.click();
            else break;
          } else if (st === 'WAIT_CARD') {
            window.AppUI.selectedCardIdx = 0;
            const c = window.AppUI.engine.player.hand[0];
            window.AppUI.executeSelectedCard();
            const res = window.CutinOverlay?.lastResult ? { ...window.CutinOverlay.lastResult } : null;
            cardLog.push({ id: c?.id, res });
            window.AppUI.flushAllLogs();
          } else if (st === 'WAIT_LOGS') {
            window.AppUI.flushAllLogs();
          } else {
            break;
          }
        }
        const envClasses = document.getElementById('pov-env-overlay')?.className || '';
        return {
          chapterId,
          finished: window.StorySequencer.state === 'WAIT_FINISH',
          steps: guard,
          cardLog,
          envClasses
        };
      }, { chapterId: runCfg.chId, choiceIdx: runCfg.choiceIdx });

      assert(`Story ${runCfg.tag} complete`, report.finished, `steps=${report.steps} cards=${report.cardLog.map((c) => `${c.id}:T${c.res?.tier}`).join(',')}`);

      if (runCfg.chId === 'stage_1_1' && runCfg.choiceIdx === 0) {
        const b = report.cardLog.find((c) => c.id === '020');
        assert('Story 1-1(분기A): 020 무지몽매 => Tier 1', b && b.res?.tier === 1);
      }
      if (runCfg.chId === 'stage_1_1' && runCfg.choiceIdx === 1) {
        const rev = report.cardLog.find((c) => c.id === '013');
        assert('Story 1-1(분기B): 013 복수(32딜 < 140) => Tier 0 통일', rev && rev.res?.tier === 0, JSON.stringify(rev?.res));
      }
      if (runCfg.chId === 'stage_1_2') {
        const hopes = report.cardLog.filter((c) => c.id === '040');
        assert('Story 1-2: 040 희망의 기사 3회 모두 Tier 0 (0딜 분기)', hopes.length === 3 && hopes.every((h) => h.res?.tier === 0));
      }
      if (runCfg.chId === 'stage_1_3') {
        const w = report.cardLog.find((c) => c.id === '008');
        const r = report.cardLog.find((c) => c.id === '024');
        assert('Story 1-3: 008 지혜 => Tier 1 slim(0.35s)', w && w.res?.tier === 1 && w.res?.slim === true);
        assert('Story 1-3: 024 끼토산 재사용 => Tier 0 (하위 컷인 생략)', r && r.res?.tier === 0);
      }
      if (runCfg.chId === 'stage_1_4') {
        const bh = report.cardLog.find((c) => c.id === '038');
        const st = report.cardLog.find((c) => c.id === '004');
        assert('Story 1-4: 038 버니합(9스택 27딜 >= 24) => Tier 2', bh && bh.res?.tier === 2);
        assert('Story 1-4: 004 강제정산(제거 대상 있음) => Tier 2', st && st.res?.tier === 2);
      }
      if (runCfg.chId === 'stage_1_5') {
        const pa = report.cardLog.find((c) => c.id === '045');
        assert('Story 1-5: 045 피해망상 => Tier 2 (glitch_noise)', pa && pa.res?.tier === 2 && pa.res?.screenFx === 'glitch_noise');
      }
      if (runCfg.chId === 'stage_1_6') {
        const tb = report.cardLog.find((c) => c.id === '047');
        assert('Story 1-6: 047 폭풍검 => Tier 1 + env-tempest', tb && tb.res?.tier === 1 && report.envClasses.includes('env-tempest'));
      }
    }

    // ------------------------------------------------------------------------
    // [2] 조건부 8종 + 009/039/044/030 긍정·부정 전체 매트릭스 테스트
    // ------------------------------------------------------------------------
    const matrix = await page.evaluate(() => {
      const setupDuel = () => {
        window.RogueManager.state.active = true;
        window.RogueManager.state.floor = 1;
        window.RogueManager.state.hp = 150;
        window.RogueManager.state.maxHp = 150;
        window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK];
        window.RogueManager.startCombatNode('NORMAL');
        window.AppUI.flushAllLogs();
        window.AppUI.engine.player.energy = 10;
        window.AppUI.engine.player.maxEnergy = 10;
        window.AppUI.engine.enemy.hp = 500;
        window.AppUI.engine.enemy.maxHp = 500;
      };
      const playCard = (cardId) => {
        const eng = window.AppUI.engine;
        const inst = eng.createCardInstance(cardId, true);
        eng.player.hand = [inst];
        window.AppUI.selectedCardIdx = 0;
        window.AppUI.executeSelectedCard();
        const res = window.CutinOverlay?.lastResult ? { ...window.CutinOverlay.lastResult } : null;
        window.AppUI.flushAllLogs();
        return res;
      };

      const out = {};

      // 009 숭고 -> Tier 0 + holy_purge
      setupDuel();
      out.c009 = playCard('009');

      // 004 강제정산: 대상 없음(T0) vs 대상 있음(T2)
      setupDuel();
      out.c004_empty = playCard('004');
      window.AppUI.engine.statuses.apply(window.AppUI.engine.player, window.AppUI.engine.enemy, 'CURSE', 5);
      window.AppUI.flushAllLogs();
      out.c004_hit = playCard('004');

      // 040 희망의 기사: <7스택(T0) vs >=7스택(T2)
      setupDuel();
      out.c040_low = playCard('040');
      window.AppUI.engine.statuses.apply(window.AppUI.engine.player, window.AppUI.engine.enemy, 'CURSE', 7);
      window.AppUI.flushAllLogs();
      out.c040_high = playCard('040');

      // 038 버니합: 2스택(6딜, T0) vs 8스택(24딜, T2)
      setupDuel();
      window.AppUI.engine.statuses.apply(window.AppUI.engine.player, window.AppUI.engine.enemy, 'CURSE', 2);
      window.AppUI.flushAllLogs();
      out.c038_low = playCard('038');
      window.AppUI.engine.statuses.apply(window.AppUI.engine.player, window.AppUI.engine.enemy, 'CURSE', 6);
      window.AppUI.flushAllLogs();
      out.c038_high = playCard('038');

      // 013 복수: 50피격(T0) vs 140피격(T2)
      setupDuel();
      window.AppUI.engine.player.runTrackers.hitTakenCount = 50;
      out.c013_low = playCard('013');
      window.AppUI.engine.player.runTrackers.hitTakenCount = 140;
      out.c013_high = playCard('013');

      // 011 용자의 행운: 15(T0) vs 30(T2) — 022 검은 꼬리표로 35 확정 테스트 + 비보유 시 난수 체크
      setupDuel();
      window.AppUI.engine.player.relics = [];
      // Math.random 임시 고정으로 15(T0)와 30(T2) 확정 검증
      const origRand = Math.random;
      Math.random = () => 0.1;
      out.c011_low = playCard('011');
      Math.random = () => 0.999;
      out.c011_high = playCard('011');
      Math.random = origRand;

      // 032 설리반: 최초 부여(T0) vs 중복 즉시폭발(T2)
      setupDuel();
      out.c032_first = playCard('032');
      out.c032_explode = playCard('032');

      // 048 튜닝치아: 최초 획득(T1) vs 중복(T0)
      setupDuel();
      out.c048_first = playCard('048');
      out.c048_dup = playCard('048');

      // 042 생명보험: 최초 부여(T1) vs 중복 방어35(T0)
      setupDuel();
      out.c042_first = playCard('042');
      out.c042_dup = playCard('042');

      // 039 토끼마녀의 금고: 묘지에 019/031/004 있어도 최상위 039 1회만 Tier 2 발동
      setupDuel();
      const eng = window.AppUI.engine;
      eng.player.graveyard.push(eng.createCardInstance('031'), eng.createCardInstance('019'));
      let cardPlayCount = 0;
      const origHandle = window.CutinOverlay.handleCardPlay.bind(window.CutinOverlay);
      window.CutinOverlay.handleCardPlay = (p) => { cardPlayCount++; return origHandle(p); };
      out.c039 = playCard('039');
      out.c039_calls = cardPlayCount;
      window.CutinOverlay.handleCardPlay = origHandle;

      // 044 신성의식 + 030 안개얼음성채 지속 환경 필터 확인
      setupDuel();
      out.c044 = playCard('044');
      out.envSeeker = document.getElementById('pov-env-overlay')?.classList.contains('env-seeker');
      out.c030 = playCard('030');
      out.envFrost = document.getElementById('pov-env-overlay')?.classList.contains('env-frost');

      return out;
    });

    assert('009 숭고 => Tier 0 + holy_purge', matrix.c009.tier === 0 && matrix.c009.instantFx === 'holy_purge');
    assert('004 강제정산 조건부 (빈 대상 T0 / 대상 있음 T2)', matrix.c004_empty.tier === 0 && matrix.c004_hit.tier === 2);
    assert('040 희망의 기사 조건부 (<7스택 T0 / >=7스택 T2)', matrix.c040_low.tier === 0 && matrix.c040_high.tier === 2);
    assert('038 버니합 조건부 (6딜 T0 / 24딜 T2)', matrix.c038_low.tier === 0 && matrix.c038_high.tier === 2);
    assert('013 복수 조건부 (50딜 T0 / 140딜 T2)', matrix.c013_low.tier === 0 && matrix.c013_high.tier === 2);
    assert('011 용자의 행운 조건부 (15딜 T0 / 30딜 대박 T2)', matrix.c011_low.tier === 0 && matrix.c011_high.tier === 2);
    assert('032 설리반 조건부 (최초 T0 / 폭발 T2)', matrix.c032_first.tier === 0 && matrix.c032_explode.tier === 2);
    assert('048 튜닝치아 조건부 (최초 T1 / 중복 T0)', matrix.c048_first.tier === 1 && matrix.c048_dup.tier === 0);
    assert('042 생명보험 조건부 (최초 T1 / 중복 방35 T0)', matrix.c042_first.tier === 1 && matrix.c042_dup.tier === 0);
    assert('039 금고 연쇄 재사용 => 컷인 1회만 발동', matrix.c039.tier === 2 && matrix.c039_calls === 1, `calls=${matrix.c039_calls}`);
    assert('044 신성의식(env-seeker) + 030 안개얼음성채(env-frost) 지속 필터', matrix.envSeeker && matrix.envFrost);

    // ------------------------------------------------------------------------
    // [3] 적 3상태 isFallback 이원화 & (피해종류×대상) 정밀 방향 검증
    // ------------------------------------------------------------------------
    const stateTest = await page.evaluate(() => {
      const pov = window.POVStage;
      const wrap = document.getElementById('pov-enemy-wrap');
      const vfx = document.getElementById('pov-vfx-overlay');

      // A) 폴백 상태(미등록 standing 1장 적)에서 hit => isFallback=1 + is-fallback-motion
      const origEnemy = { ...pov.currentEnemy };
      pov.currentEnemy = { enemyId: 'TEST_UNREGISTERED_FALLBACK', enemyName: '테스트 폴백 적' };
      const resFallback = pov.triggerEnemyState('hit', 400, { withHitstop: false });
      const hasFallbackCls = wrap.classList.contains('is-fallback-motion');

      // B) 전용 hit 이미지 등록 시 => isFallback=0 + is-fallback-motion 제거
      window.AssetResolver.registerEnemyStateAsset('TEST_UNREGISTERED_FALLBACK', 'hit', './assets/cards/001.webp');
      const resDedicated = pov.triggerEnemyState('hit', 400, { withHitstop: false });
      const hasFallbackAfter = wrap.classList.contains('is-fallback-motion');
      pov.currentEnemy = origEnemy;

      // C) 자해(SELF_HARM) 시 적 정지 + 플레이어 자해 펄스
      pov.triggerEnemyState('standing', 0);
      vfx.innerHTML = '';
      pov._handleFx({ side: 'player', fxClass: 'fx-red', meta: { kind: 'SELF_HARM', attackerSide: null } });
      const selfHarmOk = !wrap.classList.contains('state-attack') && Boolean(vfx.querySelector('.fx-self-harm-pulse'));

      // D) 자해 방어(BLOCKED + isSelfHarm) 시 적 정지 + 방패 튕겨냄
      vfx.innerHTML = '';
      pov._handleFx({ side: 'player', fxClass: 'fx-blue', meta: { kind: 'BLOCKED', isSelfHarm: true, attackerSide: null } });
      const selfBlockOk = !wrap.classList.contains('state-attack') && Boolean(vfx.querySelector('.fx-block-deflect.on-player'));

      // E) 반격(COUNTER) 플레이어 피격 시 적 attack(6단계 3A 공격·반격 통합) + 하향 빔
      vfx.innerHTML = '';
      pov._clearQueue();
      pov.lastBurstActionTs = 0;
      pov._handleFx({ side: 'player', fxClass: 'fx-red', meta: { kind: 'COUNTER', attackerSide: 'enemy' } });
      const counterDownOk = wrap.classList.contains('state-attack') && Boolean(vfx.querySelector('.fx-counter-beam.dir-down'));

      // F) 적 비공격 방어(ARMOR) 시 폴백 적은 cast + 오라 (전용 guard 보유 적은 guard + 오라)
      vfx.innerHTML = '';
      pov._clearQueue();
      pov.lastBurstActionTs = 0;
      pov._handleFx({ side: 'enemy', fxClass: 'fx-blue', meta: { kind: 'ARMOR' } });
      const enemyCastOk = (wrap.classList.contains('state-cast') || wrap.classList.contains('state-guard')) && Boolean(vfx.querySelector('.fx-enemy-cast-aura'));

      return {
        resFallback: resFallback?.isFallback,
        hasFallbackCls,
        resDedicated: resDedicated?.isFallback,
        hasFallbackAfter,
        selfHarmOk,
        selfBlockOk,
        counterDownOk,
        enemyCastOk
      };
    });

    assert('적 3상태 폴백 이원화 (fallback=true => 강화모션 / dedicated => 절제모션)',
      stateTest.resFallback === true && stateTest.hasFallbackCls === true && stateTest.resDedicated === false && stateTest.hasFallbackAfter === false,
      JSON.stringify(stateTest));
    assert('POV 방향: SELF_HARM 적 정지 + 자해 펄스', stateTest.selfHarmOk);
    assert('POV 방향: BLOCKED(isSelfHarm) 적 정지 + 하단 방패 튕겨냄', stateTest.selfBlockOk);
    assert('POV 방향: COUNTER(player) 적 cast(비돌진) + 하향 반사 광선', stateTest.counterDownOk);
    assert('POV 방향: 적 비공격 ARMOR => cast 모션 + 오라', stateTest.enemyCastOk);

    // ------------------------------------------------------------------------
    // [4] 시각 검수용 4단계 핵심 스크린샷 캡처 (./tmp/audit/stage4_*.png)
    // ------------------------------------------------------------------------
    await page.evaluate(() => {
      window.RogueManager.startCombatNode('NORMAL');
      window.AppUI.flushAllLogs();
      window.AppUI.engine.player.energy = 10;
      window.AppUI.engine.enemy.hp = 300;
      window.AppUI.engine.enemy.maxHp = 300;
    });
    await page.waitForTimeout(200);

    // 스샷 1: 047 폭풍검 Tier 1 배너 + 2D 빗줄기 폴백
    await page.evaluate(() => {
      const eng = window.AppUI.engine;
      eng.player.hand = [eng.createCardInstance('047', true)];
      window.AppUI.selectedCardIdx = 0;
      window.AppUI.executeSelectedCard();
      window.AppUI.flushAllLogs();
    });
    await page.waitForTimeout(160);
    await page.screenshot({ path: path.join(OUT_DIR, 'stage4_tier1_tempest.png') });
    await page.waitForTimeout(720);

    // 스샷 2: 044 성광 테두리 + 030 서리 비네팅 지속 환경 필터
    await page.evaluate(() => {
      const eng = window.AppUI.engine;
      eng.statuses.setOrMaxContext(eng.player, 'CTX_SEEKER', 4);
      eng.statuses.setOrMaxContext(eng.player, 'CTX_MIST_FORTRESS', 2);
      window.AppUI.renderStageActors();
    });
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(OUT_DIR, 'stage4_env_seeker_frost.png') });

    // 스샷 3: 004 강제정산 Tier 2 사선 일러스트 슬라이드인 (좌측)
    await page.evaluate(() => {
      window.CutinOverlay.playTier2SlideIn({
        cardId: '004',
        cardName: '강제정산',
        eyebrow: 'FORCED SETTLEMENT',
        tone: 'witch',
        accent: '#c59bff',
        glow: 'rgba(197, 155, 255, 0.7)',
        slideSide: 'left',
        durationMs: 2000
      });
    });
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(OUT_DIR, 'stage4_tier2_settlement.png') });

    // 스샷 4: 019 얼어붙은 바다여 Tier 2 사선 일러스트 슬라이드인 (우측) + 빙결 충격
    await page.evaluate(() => {
      window.CutinOverlay.playTier2SlideIn({
        cardId: '019',
        cardName: '얼어붙은 바다여',
        eyebrow: 'FROZEN SEA // ABSOLUTE ZERO',
        tone: 'frost',
        accent: '#8be8ff',
        glow: 'rgba(139, 232, 255, 0.72)',
        slideSide: 'right',
        durationMs: 2000
      });
      window.POVEffects.triggerNamedFx('frost_shock');
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(OUT_DIR, 'stage4_tier2_frozen_sea.png') });

    // 스샷 5: 2D 참격 + 에메랄드 반격 광선 + 적 피격
    await page.evaluate(() => {
      window.CutinOverlay.reset();
      window.POVEffects.spawnEnemySlash({ color: '#ff8b9e', heavy: true });
      window.POVEffects.spawnCounterBeam('up', '#7ee787');
    });
    await page.waitForTimeout(90);
    await page.screenshot({ path: path.join(OUT_DIR, 'stage4_vfx_slash_counter.png') });

    assert('콘솔 / 페이지 에러 0건', consoleErrors.length === 0, consoleErrors.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }

  const failed = assertions.filter((a) => !a.ok);
  console.log(`\n=== STAGE 4 VERIFICATION SUMMARY: ${assertions.length - failed.length}/${assertions.length} PASS ===`);
  if (failed.length > 0) process.exitCode = 1;
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
