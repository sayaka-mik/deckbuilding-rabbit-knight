#!/usr/bin/env node
/**
 * ============================================================================
 * scripts/verify_stage8.mjs — 8단계 비전투 화면(1A/2A/3A + 1~6개 동적 레이아웃 +
 *   별빛 배경 + 모따기 통일) 전수 Playwright 자동 검증 & 스샷 캡처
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
    await page.waitForTimeout(260);

    const checkNoOverflow = async (label, fileName) => {
      await page.evaluate(async () => {
        const imgs = Array.from(document.querySelectorAll('#app > .screen.active img'));
        await Promise.all(imgs.map((img) => {
          if (img.complete && img.naturalWidth > 0) return img.decode?.().catch(() => {});
          return new Promise((res) => {
            img.addEventListener('load', () => (img.decode ? img.decode().catch(() => {}).finally(res) : res()), { once: true });
            img.addEventListener('error', res, { once: true });
            setTimeout(res, 1500);
          });
        }));
      });
      await page.waitForTimeout(140);
      await page.screenshot({ path: path.join(OUT_DIR, fileName) });
      const m = await page.evaluate(() => {
        const active = document.querySelector('#app > .screen.active');
        const list = active?.querySelector('.scroll-list');
        return {
          screenId: active?.id || '',
          screenOverflowX: active ? active.scrollWidth > active.clientWidth + 2 : false,
          listOverflowX: list ? list.scrollWidth > list.clientWidth + 2 : false,
          backdropRunning: Boolean(window.AppUI.lobbyBackdrop?.running)
        };
      });
      assertCheck(
        `${label} (오버플로우 0 & 별빛 가동)`,
        !m.screenOverflowX && !m.listOverflowX && m.backdropRunning,
        `${fileName} | screen=${m.screenId} bg=${m.backdropRunning}`
      );
      return m;
    };

    // 1) 카드 보상 3장 (1A: 1행 3열 트리오, 동일 폭/동일 Y)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.active = true;
      rm.state.floor = 2;
      rm.state.hp = 118;
      rm.state.maxHp = 150;
      rm.state.traits = ['015']; // 검은 체질 (기본 3장)
      rm.state.relics = [];
      rm.state.deck = [...rm.STARTER_DECK, '001', '008', '013'];
      window.AppUI.go('screen-choice');
      rm.renderCardReward('', false);
    });
    await checkNoOverflow('1A 카드 보상 3장 (3열 트리오)', 'stage8_card_reward_3.png');
    const card3Geo = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('#choice-list .reward-card-wrap'));
      const rects = cards.map((c) => c.getBoundingClientRect());
      const sameRow = rects.length === 3 && Math.abs(rects[0].y - rects[1].y) <= 2 && Math.abs(rects[1].y - rects[2].y) <= 2;
      const sameWidth = rects.length === 3 && Math.abs(rects[0].width - rects[2].width) <= 2;
      return { count: rects.length, sameRow, sameWidth, widths: rects.map((r) => Math.round(r.width)) };
    });
    assertCheck('1A 카드 보상 3장 1행 3열 대칭 정렬', card3Geo.sameRow && card3Geo.sameWidth, JSON.stringify(card3Geo));

    // 2) 카드 보상 4장 (학자안경 003: 2×2 사각 대칭 그리드)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.traits = ['003', '015']; // 학자안경 -> 4택 1
      rm.renderCardReward('', false);
    });
    await checkNoOverflow('1A 카드 보상 4장 (학자안경 2×2)', 'stage8_card_reward_4.png');
    const card4Geo = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('#choice-list .reward-card-wrap'));
      const rects = cards.map((c) => c.getBoundingClientRect());
      const row1 = rects.length === 4 && Math.abs(rects[0].y - rects[1].y) <= 2;
      const row2 = rects.length === 4 && Math.abs(rects[2].y - rects[3].y) <= 2;
      const sameW = rects.length === 4 && Math.abs(rects[0].width - rects[3].width) <= 2;
      return { count: rects.length, row1, row2, sameW, widths: rects.map((r) => Math.round(r.width)) };
    });
    assertCheck('1A 카드 보상 4장(학자안경) 2×2 대칭 정렬', card4Geo.row1 && card4Geo.row2 && card4Geo.sameW, JSON.stringify(card4Geo));

    // 3) 갈림길 3노드 (가로형 3단 배너)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.floor = 2;
      rm.state.dreamUnlocked = false;
      rm.currentPaths = ['ELITE', 'NORMAL', 'CAMP'];
      rm.renderPathSelection();
    });
    await checkNoOverflow('갈림길 3노드 (가로 3단 배너)', 'stage8_nodes_3.png');

    // 4) 갈림길 2노드 (가로형 2단 배너)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.floor = 4;
      rm.currentPaths = ['CAMP', 'ELITE'];
      rm.renderPathSelection();
    });
    await checkNoOverflow('갈림길 2노드 (가로 2단 배너)', 'stage8_nodes_2.png');

    // 5) 갈림길 1노드 (10층 보스 결전 단독 히어로 포털)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.floor = 10;
      rm.currentPaths = ['BOSS'];
      rm.renderPathSelection();
    });
    await checkNoOverflow('갈림길 1노드 (10F 보스 히어로)', 'stage8_nodes_1_boss.png');

    // 6) 몽중몽 6노드 (2×3 균형 그리드)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.floor = 51;
      rm.state.dreamUnlocked = true;
      rm.state.dreamStars = 1;
      rm.currentPaths = ['NORMAL', 'ELITE', 'CAMP', 'LAKE', 'BOSS', 'DREAM_BOSS'];
      rm.renderPathSelection();
    });
    await checkNoOverflow('몽중몽 6노드 (2×3 그리드)', 'stage8_nodes_6_dream.png');

    // 7) 2A 유물 보상 (2택 1 가로 성물 배너)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.floor = 12;
      rm.state.dreamUnlocked = false;
      rm.state.relics = ['005'];
      rm.renderRelicReward('엘리트 격파 보상!');
    });
    await checkNoOverflow('2A 유물 보상 2장 (가로 성물 배너)', 'stage8_relic_reward_2.png');

    // 8) 2A 초기 특성 선택 (3택 1 가로 성물 배너)
    await page.evaluate(() => {
      window.RogueManager.renderStartingTraitSelection();
    });
    await checkNoOverflow('2A 초기 특성 3장 (가로 성물 배너)', 'stage8_trait_start_3.png');

    // 9) 3A 일반 등반 실패 (knight/hit.webp + 스탯 4칸 + 여정 로그 + 모따기 CTA)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.floor = 12;
      rm.state.dreamUnlocked = false;
      rm.state.hp = 0;
      rm.state.maxHp = 150;
      rm.state.hitTakenCount = 19;
      rm.state.relics = ['005', '037'];
      rm.state.traits = ['003', '015'];
      rm.state.runLog = [
        '1F:굴토끼(승/3T/HP:142)',
        '2F:석궁병 제나(승/4T/HP:126)',
        '3F:좀비토끼 나나(승/5T/HP:98)',
        '10F:두더지파 보스 주리(승/7T/HP:121)',
        '12F:설산의 기사(패/6T)'
      ];
      rm.state.deathCause = '12F 설산의 기사 (6턴) - [서리 창 찌르기]';
      window.AppUI.setChoiceScreen('💀 기사도 등반 실패', `${rm.state.deathCause}에 의해 쓰러졌습니다.`, [
        { title: '🏠 타이틀로 돌아가기', desc: '세이브를 정리하고 메인 화면으로 이동합니다.', borderColor: 'var(--fx-red)', iconName: 'home', onClick: () => window.AppUI.returnToLobby() }
      ], {
        layout: 'run-result',
        resultMeta: {
          variant: 'defeat',
          isDream: false,
          floor: rm.state.floor,
          maxFloor: 50,
          deckCount: rm.state.deck.length,
          relicCount: rm.state.relics.length,
          traitCount: rm.state.traits.length,
          hitTakenCount: rm.state.hitTakenCount,
          deathCause: rm.state.deathCause,
          runLog: [...rm.state.runLog]
        }
      });
    });
    await checkNoOverflow('3A 기사도 등반 실패 화면', 'stage8_defeat.png');
    const defeatCheck = await page.evaluate(() => {
      const img = document.querySelector('.run-result-portrait');
      const tiles = document.querySelectorAll('.run-stat-tile').length;
      const logs = document.querySelectorAll('.run-log-row').length;
      const cta = document.querySelector('.choice-action-banner');
      const clip = cta ? getComputedStyle(cta).clipPath : 'none';
      return {
        src: img?.getAttribute('src') || '',
        imgOk: Boolean(img?.complete && img.naturalWidth === 1100),
        tiles, logs,
        chamferedCta: clip && clip !== 'none'
      };
    });
    assertCheck(
      '3A 패배 화면 주인공 실루엣(hit.webp)·4스탯·여정로그·모따기 CTA',
      defeatCheck.src.endsWith('knight/hit.webp') && defeatCheck.imgOk && defeatCheck.tiles === 4 && defeatCheck.logs === 5 && defeatCheck.chamferedCta,
      JSON.stringify(defeatCheck)
    );

    // 10) 3A 최고층 50층 돌파 완료 (knight/standing.webp)
    await page.evaluate(() => {
      const rm = window.RogueManager;
      rm.state.floor = 50;
      rm.state.hp = 132;
      rm.renderMaxFloorReached(50);
    });
    await checkNoOverflow('3A 최고층 50층 돌파 화면', 'stage8_victory_50f.png');

    // 11) 스토리 에피소드 목록 (진척도 바 + 6챕터 모따기 배너)
    await page.evaluate(() => {
      window.AppUI.go('screen-story-list');
    });
    await checkNoOverflow('스토리 에피소드 목록 (모따기 + 진척도)', 'stage8_story_list.png');

    // 12) 패치노트 (모따기 카드 + LATEST 배지)
    await page.evaluate(() => {
      window.AppUI.openPatchNotes();
    });
    await checkNoOverflow('패치노트 모따기 통일', 'stage8_patch_notes.png');

    assertCheck('8단계 전수 콘솔 에러 & 404 0건', consoleErrors.length === 0 && failedRequests.length === 0, consoleErrors.concat(failedRequests).join(' | ') || 'clean');

    await context.close();
  } finally {
    await browser.close();
    server.close();
  }

  const passed = checks.filter((c) => c.ok).length;
  console.log(`\n=== STAGE 8 VERIFICATION SUMMARY: ${passed}/${checks.length} PASS ===`);
  if (passed !== checks.length) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
