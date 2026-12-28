#!/usr/bin/env node
/**
 * ============================================================================
 * scripts/audit_screens.mjs — 전 화면·모달 9:16 자동 전수 스샷 & 레이아웃 감사 스크립트
 * - SCREEN_AUDIT.md의 30개 화면/모달/오버레이 상태를 Desktop(1280x900)과
 *   Mobile Portrait(430x932)에서 모두 캡처해 ./tmp/audit/*.png 생성
 * - 콘솔 에러, 가로 오버플로우(scrollWidth > clientWidth), 9:16 쉘 바깥 이탈 자동 계측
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
  const candidates = [
    'playwright',
    'playwright-core',
    '/usr/lib/python3.14/site-packages/playwright/driver/package'
  ];
  for (const id of candidates) {
    try {
      return require(id);
    } catch {
      // try next
    }
  }
  throw new Error('Playwright package not found');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg'
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(cleanUrl === '/' ? '/index.html' : cleanUrl);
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
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

// 30개 전수 감사 시나리오 정의 (SCREEN_AUDIT.md 01~30과 1:1 매칭)
const SCENARIOS = [
  {
    id: '01', key: '01_lobby', label: '#screen-start (로비)',
    setup: () => {
      window.AppUI.toggleModal('modal-menu', false);
      window.AppUI.toggleModal('modal-info', false);
      window.AppUI.toggleModal('modal-audio', false);
      // 이어하기 버튼도 같이 검증하기 위해 활성 런 상태 세팅
      window.RogueManager.state.active = true;
      window.RogueManager.state.floor = 7;
      window.RogueManager.state.hp = 128;
      window.RogueManager.state.maxHp = 150;
      window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK, '004', '047', '008'];
      window.RogueManager.state.relics = ['001', '006'];
      window.RogueManager.state.traits = ['001'];
      window.RogueManager.syncToSaveLedger();
      window.AppUI.go('screen-start');
      window.AppUI.renderLobbyLists();
    }
  },
  {
    id: '02', key: '02_save', label: '#screen-save (세이브 슬롯)',
    setup: () => {
      window.AppUI.go('screen-save');
      window.AppUI.renderSaveSlots();
    }
  },
  {
    id: '03', key: '03_story_list', label: '#screen-story-list (스토리 목록)',
    setup: () => {
      window.AppUI.go('screen-story-list');
      window.AppUI.renderLobbyLists();
    }
  },
  {
    id: '04', key: '04_vn_dialogue', label: '#screen-vn (2인 대사)',
    setup: () => {
      window.StorySequencer.startChapter('stage_1_2');
      window.StorySequencer.onUserClickDialogue(); // 석궁병 제나 등장 대사
    }
  },
  {
    id: '05', key: '05_vn_choice', label: '#screen-vn (선택지)',
    setup: () => {
      window.StorySequencer.startChapter('stage_1_1');
      window.StorySequencer.onUserClickDialogue(); // CHOICE 화면
    }
  },
  {
    id: '06', key: '06_combat_normal', label: '#screen-combat (POV 전투 기본)',
    setup: () => {
      window.RogueManager.state.active = true;
      window.RogueManager.state.floor = 1;
      window.RogueManager.state.hp = 120;
      window.RogueManager.state.maxHp = 150;
      window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK, '004', '047', '008'];
      window.RogueManager.state.relics = ['001', '005', '037'];
      window.RogueManager.state.traits = ['001'];
      window.RogueManager.startCombatNode('NORMAL');
      window.AppUI.flushAllLogs();
      window.AppUI.setHandSizeMode('NORMAL');
    }
  },
  {
    id: '07', key: '07_combat_expanded', label: '#screen-combat (손패 크게 확대)',
    setup: () => {
      window.AppUI.setHandSizeMode('EXPANDED');
    }
  },
  {
    id: '08', key: '08_combat_story_vn', label: '#screen-combat + #combat-vn-overlay',
    setup: () => {
      window.AppUI.collapseExpandedHand();
      window.StorySequencer.startChapter('stage_1_3');
      // SETUP_STAGE까지 진행 후 스토리 대사 오버레이 노출
      while (!window.StorySequencer.inCombatStage && window.StorySequencer.queue.length > 0) {
        window.StorySequencer.onUserClickDialogue();
      }
      window.AppUI.flushAllLogs();
      window.AppUI.showStoryText('토끼기사', '묘지에 묻혔다고 끝이 아니다! [토끼기사의 지혜]는 묘지로 갈 때 비로소 40의 일격과 [의념:기사도]를 남기지!', true);
    }
  },
  {
    id: '09', key: '09_choice_trait_start', label: '#screen-choice (초기 특성 3택1)',
    setup: () => {
      window.AppUI.hideCombatVnOverlay();
      window.AppUI.mode = 'ROGUE_HUB';
      window.AppUI.go('screen-choice');
      window.RogueManager.renderStartingTraitSelection();
    }
  },
  {
    id: '10', key: '10_choice_draft', label: '#screen-choice (출발 보급 49종)',
    setup: () => {
      window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK];
      window.RogueManager.renderStartingCardDraft(1, 3);
    }
  },
  {
    id: '11', key: '11_choice_hub', label: '#screen-choice (갈림길 허브)',
    setup: () => {
      window.RogueManager.state.floor = 4;
      window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK, '004', '047', '008'];
      window.RogueManager.state.relics = ['001', '006', '037'];
      window.RogueManager.state.traits = ['001', '003'];
      window.RogueManager.enterHubForCurrentFloor();
    }
  },
  {
    id: '12', key: '12_choice_dream_hub', label: '#screen-choice (51층 몽중몽 6노드)',
    setup: () => {
      window.RogueManager.state.floor = 51;
      window.RogueManager.state.dreamUnlocked = true;
      window.RogueManager.state.dreamStars = 1;
      window.RogueManager.enterHubForCurrentFloor();
    }
  },
  {
    id: '13', key: '13_choice_camp', label: '#screen-choice (야영지 캠프)',
    setup: () => {
      window.RogueManager.state.floor = 9;
      window.RogueManager.renderCampView();
    }
  },
  {
    id: '14', key: '14_choice_lake', label: '#screen-choice (고요한 호수)',
    setup: () => {
      window.RogueManager.state.floor = 52;
      window.RogueManager.renderLakeView();
    }
  },
  {
    id: '15', key: '15_choice_reward_card', label: '#screen-choice (카드 보상 3택1)',
    setup: () => {
      window.AppUI.collapseExpandedHand();
      window.AppUI.mode = 'ROGUE_HUB';
      window.AppUI.go('screen-choice');
      window.RogueManager.state.floor = 3;
      window.RogueManager.renderCardReward('', false);
    }
  },
  {
    id: '16', key: '16_choice_reward_relic', label: '#screen-choice (유물 보상 2택1)',
    setup: () => {
      window.RogueManager.renderRelicReward('🏺 엘리트 격파 보상!');
    }
  },
  {
    id: '17', key: '17_choice_reward_trait', label: '#screen-choice (특성 보상 2택1)',
    setup: () => {
      window.RogueManager.renderTraitReward();
    }
  },
  {
    id: '18', key: '18_choice_defeat', label: '#screen-choice (등반 실패)',
    setup: () => {
      window.RogueManager.state.floor = 12;
      window.RogueManager.state.dreamUnlocked = false;
      window.AppUI.engine.player.hp = 0;
      window.AppUI.engine.player.lastHitReason = '서리 창 찌르기';
      window.RogueManager.onCombatFinished(false, 'ELITE', 'ELITE_MIRROR_KNIGHT');
    }
  },
  {
    id: '19', key: '19_codex_card', label: '#screen-codex (카드 도감)',
    setup: () => {
      window.AppUI.openCodex('CARD');
    }
  },
  {
    id: '20', key: '20_codex_enemy', label: '#screen-codex (개체 도감)',
    setup: () => {
      window.AppUI.openCodex('ENEMY');
    }
  },
  {
    id: '21', key: '21_codex_relic', label: '#screen-codex (유물/컬렉터블 도감)',
    setup: () => {
      window.AppUI.openCodex('RELIC');
    }
  },
  {
    id: '22', key: '22_codex_rule', label: '#screen-codex (룰북)',
    setup: () => {
      window.AppUI.openCodex('RULE');
    }
  },
  {
    id: '23', key: '23_patch_notes', label: '#screen-patch (패치노트)',
    setup: () => {
      window.AppUI.openPatchNotes();
    }
  },
  {
    id: '24', key: '24_modal_enemy_status', label: '#modal-info (적 상세 상태)',
    setup: () => {
      window.RogueManager.state.floor = 1;
      window.RogueManager.state.hp = 120;
      window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK, '004', '047', '008'];
      window.RogueManager.startCombatNode('BOSS');
      window.AppUI.flushAllLogs();
      window.AppUI.setHandSizeMode('NORMAL');
      window.AppUI.onActorBoxClick({ target: document.body, stopPropagation() {} }, 'enemy');
    }
  },
  {
    id: '25', key: '25_modal_pile_gallery', label: '#modal-info.wide-gallery (뽑을 덱)',
    setup: () => {
      window.AppUI.openPileViewer('DECK');
    }
  },
  {
    id: '26', key: '26_modal_combat_log', label: '#modal-info (전투 로그 기록)',
    setup: () => {
      window.AppUI.openFullLogModal();
    }
  },
  {
    id: '27', key: '27_modal_intent_detail', label: '#modal-info (적 다음 행동 예고)',
    setup: () => {
      window.AppUI.openEnemyIntentDetail({ stopPropagation() {} });
    }
  },
  {
    id: '28', key: '28_modal_menu', label: '#modal-menu (전술 메뉴)',
    setup: () => {
      window.AppUI.toggleModal('modal-info', false);
      window.AppUI.openTacticalMenu();
    }
  },
  {
    id: '29', key: '29_modal_audio', label: '#modal-audio (사운드 믹서)',
    setup: () => {
      window.AppUI.toggleModal('modal-menu', false);
      window.AppUI.openAudioModal();
    }
  },
  {
    id: '30', key: '30_overlay_cutin_toast', label: '#combat-cutin-layer + #ui-toast',
    setup: () => {
      window.AppUI.toggleModal('modal-audio', false);
      window.AppUI.triggerCutIn({
        eyebrow: 'TEMPEST BLADE // STORM CALL',
        title: '폭풍검',
        tone: 'storm',
        accent: '#7dcfff',
        bg: 'rgba(12, 28, 48, 0.95)',
        glow: 'rgba(125, 207, 255, 0.6)'
      });
      window.AppUI.showToast('💾 자동 저장 완료 · 9:16 전역 쉘 감사 테스트');
    }
  }
];

async function measureLayout(page) {
  return page.evaluate(() => {
    const app = document.getElementById('app');
    const appRect = app.getBoundingClientRect();
    const activeScreen = document.querySelector('.screen.active');
    const openModal = document.querySelector('.modal-overlay.open .modal-card');
    const issues = [];

    if (app.scrollWidth > app.clientWidth + 2) {
      issues.push(`#app horizontal overflow (${app.scrollWidth} > ${app.clientWidth})`);
    }
    if (activeScreen && activeScreen.scrollWidth > activeScreen.clientWidth + 2) {
      issues.push(`#${activeScreen.id} horizontal overflow (${activeScreen.scrollWidth} > ${activeScreen.clientWidth})`);
    }
    if (openModal && openModal.scrollWidth > openModal.clientWidth + 2) {
      issues.push(`modal horizontal overflow (${openModal.scrollWidth} > ${openModal.clientWidth})`);
    }

    // 9:16 쉘 바깥 이탈 요소 검사
    const checkSelectors = [
      '.modal-overlay.open .modal-card',
      '.screen.active .screen-header',
      '.screen.active .run-topbar',
      '.screen.active .combat-topbar',
      '.screen.active .pov-enemy-status-btn',
      '.screen.active .actor-battle-plate',
      '.screen.active .enemy-intent-pill',
      '.screen.active .sanctuary-hero-card',
      '.screen.active .node-portal-card',
      '.screen.active .combat-vn-overlay:not(.hidden)',
      '#ui-toast.show'
    ];
    for (const sel of checkSelectors) {
      for (const el of document.querySelectorAll(sel)) {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.left < appRect.left - 3 || r.right > appRect.right + 3) {
          issues.push(`escape-X [${sel}] (${Math.round(r.left)}..${Math.round(r.right)} vs app ${Math.round(appRect.left)}..${Math.round(appRect.right)})`);
        }
      }
    }

    // 모달이 열린 상태라면 모달 자체 높이가 #app을 뚫지 않았는지도 점검
    if (openModal) {
      const mr = openModal.getBoundingClientRect();
      if (mr.left < appRect.left - 2 || mr.right > appRect.right + 2 || mr.top < appRect.top - 2 || mr.bottom > appRect.bottom + 2) {
        issues.push(`modal outside #app bounds`);
      }
      // 2열 카드 갤러리(.pile-card-gallery) 내 모든 카드 너비 균일성 검증 (짧은 텍스트 카드 축소 방지)
      const galleryCards = Array.from(openModal.querySelectorAll('.pile-card-gallery .game-card'));
      if (galleryCards.length >= 2) {
        const widths = galleryCards.map((el) => el.getBoundingClientRect().width);
        const minW = Math.min(...widths);
        const maxW = Math.max(...widths);
        if (maxW - minW > 2) {
          issues.push(`pile gallery inconsistent card widths (${minW.toFixed(1)}px vs ${maxW.toFixed(1)}px)`);
        }
      }
    }

    // Layer 0 풀블리드 배경 검사
    const bgEl = document.getElementById('global-backdrop-layer');
    let bgBox = null;
    if (bgEl) {
      const br = bgEl.getBoundingClientRect();
      bgBox = { left: Math.round(br.left), top: Math.round(br.top), w: Math.round(br.width), h: Math.round(br.height) };
      if (Math.abs(br.left) > 1 || Math.abs(br.top) > 1 || Math.abs(br.width - window.innerWidth) > 2 || Math.abs(br.height - window.innerHeight) > 2) {
        issues.push(`backdrop not full-bleed (${br.width}x${br.height} vs ${window.innerWidth}x${window.innerHeight})`);
      }
    }

    // #app 내부 position: fixed 이탈 요소 검사
    for (const el of app.querySelectorAll('*')) {
      const st = getComputedStyle(el);
      if (st.display === 'none') continue;
      if (st.position === 'fixed') {
        issues.push(`position:fixed inside #app (${el.id || el.className || el.tagName})`);
      }
    }

    // 540×960 가상 해상도 논리 좌표 스냅샷 (다중 비율 픽셀 동일성 검증용)
    const scale = parseFloat(app.dataset.virtualScale || '1') || 1;
    const probeSelectors = [
      '#box-enemy',
      '#box-player',
      '#enemy-intent-pill',
      '.pov-enemy-status-btn',
      '#player-energy-orb',
      '#btn-end-turn',
      '#hand-grid .game-card:first-child',
      '.lobby-title',
      '.lobby-cta-card:first-child',
      '.modal-overlay.open .modal-card',
      '.reward-card-wrap:first-child .game-card',
      '.vn-textbox'
    ];
    const probes = {};
    for (const sel of probeSelectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      // 활성 화면(#screen-combat 등) 내부 요소가 비활성 화면에 속해 있으면 건너뜀
      const ownerScreen = el.closest('.screen');
      if (ownerScreen && !ownerScreen.classList.contains('active')) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      probes[sel] = {
        x: Number(((r.left - appRect.left) / scale).toFixed(2)),
        y: Number(((r.top - appRect.top) / scale).toFixed(2)),
        w: Number((r.width / scale).toFixed(2)),
        h: Number((r.height / scale).toFixed(2))
      };
    }

    return {
      appBox: {
        left: Number(appRect.left.toFixed(1)),
        top: Number(appRect.top.toFixed(1)),
        w: Number(appRect.width.toFixed(1)),
        h: Number(appRect.height.toFixed(1)),
        ratio: Number((appRect.width / Math.max(1, appRect.height)).toFixed(4)),
        scale: Number(scale.toFixed(4))
      },
      bgBox,
      probes,
      activeScreenId: activeScreen?.id || null,
      hasOpenModal: Boolean(openModal),
      issues
    };
  });
}

async function testCardDragAtScale(page) {
  // 전투 상태 세팅 후 첫 번째 사용 가능 카드를 적 중앙으로 드래그해 타겟 화살표 좌표 및 실제 실행 검증
  await page.evaluate(() => {
    window.AppUI.toggleModal('modal-menu', false);
    window.AppUI.toggleModal('modal-info', false);
    window.AppUI.toggleModal('modal-audio', false);
    window.RogueManager.state.active = true;
    window.RogueManager.state.floor = 1;
    window.RogueManager.state.hp = 120;
    window.RogueManager.state.maxHp = 150;
    window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK];
    window.RogueManager.startCombatNode('NORMAL');
    window.AppUI.flushAllLogs();
    window.AppUI.setHandSizeMode('NORMAL');
  });
  await page.waitForTimeout(160);

  const before = await page.evaluate(() => {
    const card = document.querySelector('#hand-grid .game-card[data-playable="1"]');
    const enemyZone = document.getElementById('arena-actor-enemy');
    const app = document.getElementById('app');
    if (!card || !enemyZone || !app) return null;
    const cr = card.getBoundingClientRect();
    const er = enemyZone.getBoundingClientRect();
    const ar = app.getBoundingClientRect();
    const scale = parseFloat(app.dataset.virtualScale || '1') || 1;
    return {
      handCount: window.AppUI.engine.player.hand.length,
      energy: window.AppUI.engine.player.energy,
      scale,
      appLeft: ar.left,
      appTop: ar.top,
      startX: cr.left + cr.width / 2,
      startY: cr.top + cr.height / 2,
      targetX: er.left + er.width / 2,
      targetY: er.top + er.height * 0.45
    };
  });

  if (!before) return { pass: false, reason: 'no playable card found' };

  await page.mouse.move(before.startX, before.startY);
  await page.mouse.down();
  await page.mouse.move(before.targetX, before.targetY, { steps: 10 });
  await page.waitForTimeout(80);

  const mid = await page.evaluate(() => {
    const svg = document.getElementById('combat-target-svg');
    const pathEl = document.getElementById('combat-target-path');
    const visible = Boolean(svg && !svg.classList.contains('hidden'));
    const d = pathEl ? pathEl.getAttribute('d') || '' : '';
    const m = d.match(/Q\s+[-\d.]+\s+[-\d.]+\s+([-\d.]+)\s+([-\d.]+)/);
    return {
      visible,
      endX: m ? parseFloat(m[1]) : null,
      endY: m ? parseFloat(m[2]) : null
    };
  });

  await page.mouse.up();
  await page.waitForTimeout(260);
  await page.evaluate(() => window.AppUI.flushAllLogs());
  await page.waitForTimeout(100);

  const after = await page.evaluate(() => ({
    handCount: window.AppUI.engine.player.hand.length,
    energy: window.AppUI.engine.player.energy
  }));

  const expectedLogicalX = (before.targetX - before.appLeft) / before.scale;
  const expectedLogicalY = (before.targetY - before.appTop) / before.scale;
  const errX = mid.endX !== null ? Math.abs(mid.endX - expectedLogicalX) : 999;
  const errY = mid.endY !== null ? Math.abs(mid.endY - expectedLogicalY) : 999;
  const executed = after.handCount < before.handCount || after.energy < before.energy;

  const pass = mid.visible && errX <= 2.5 && errY <= 2.5 && executed;
  return {
    pass,
    scale: Number(before.scale.toFixed(4)),
    arrowVisible: mid.visible,
    arrowErrPx: { x: Number(errX.toFixed(2)), y: Number(errY.toFixed(2)) },
    executed,
    before: { hand: before.handCount, energy: before.energy },
    after: { hand: after.handCount, energy: after.energy }
  };
}

async function run() {
  // 5단계 타이틀(로비) 개편 & 통합 설정 모달 검증 시나리오
  const isStage5 = process.argv.includes('--stage5');
  const STAGE5_SCENARIOS = [
    {
      id: 'L1', key: 'stage5_lobby_continue', label: '5단계 로비 (세이브 있음 — 이어하기 1순위)',
      setup: () => {
        window.AppUI.toggleModal('modal-menu', false);
        window.AppUI.toggleModal('modal-info', false);
        window.AppUI.toggleModal('modal-audio', false);
        window.RogueManager.state.active = true;
        window.RogueManager.state.floor = 12;
        window.RogueManager.state.hp = 132;
        window.RogueManager.state.maxHp = 150;
        window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK, '004', '047', '008'];
        window.RogueManager.state.relics = ['001', '006'];
        window.RogueManager.state.traits = ['001'];
        window.RogueManager.syncToSaveLedger();
        window.AppUI.go('screen-start');
        window.AppUI.renderLobbyLists();
      }
    },
    {
      id: 'L2', key: 'stage5_lobby_fresh', label: '5단계 로비 (세이브 없음 — 새 출정 1순위 승격)',
      setup: () => {
        window.AppUI.toggleModal('modal-audio', false);
        window.RogueManager.state.active = false;
        window.RogueManager.syncToSaveLedger();
        window.AppUI.go('screen-start');
        window.AppUI.renderLobbyLists();
      }
    },
    {
      id: 'L3', key: 'stage5_settings_modal', label: '5단계 통합 설정 모달 (오디오 + 전체화면)',
      setup: () => {
        window.RogueManager.state.active = true;
        window.RogueManager.syncToSaveLedger();
        window.AppUI.go('screen-start');
        window.AppUI.renderLobbyLists();
        window.AppUI.openAudioModal();
      }
    }
  ];

  // 3단계 집중 시각 감사 시나리오 (전투 3/5/7장, 카드 포커스, 사용 썸네일, 보상, 더미 모달, 적 상태, 로비)
  const isStage3 = process.argv.includes('--stage3');
  const STAGE3_SCENARIOS = [
    {
      id: 'S1', key: 'stage3_combat_3cards', label: '3단계 전투 (손패 3장)',
      setup: () => {
        window.AppUI.toggleModal('modal-menu', false);
        window.AppUI.toggleModal('modal-info', false);
        window.AppUI.toggleModal('modal-audio', false);
        window.RogueManager.state.active = true;
        window.RogueManager.state.floor = 1;
        window.RogueManager.state.hp = 120;
        window.RogueManager.state.maxHp = 150;
        window.RogueManager.state.deck = [...window.RogueManager.STARTER_DECK, '004', '047', '008'];
        window.RogueManager.state.relics = ['001', '005', '037'];
        window.RogueManager.state.traits = ['001'];
        window.RogueManager.startCombatNode('NORMAL');
        window.AppUI.flushAllLogs();
        window.AppUI.setHandSizeMode('NORMAL');
      }
    },
    {
      id: 'S2', key: 'stage3_combat_5cards', label: '3단계 전투 (손패 5장 전폭 + 신규 일러스트)',
      setup: () => {
        const eng = window.AppUI.engine;
        // 신규 일러스트가 적용된 카드(001, 002, 008, 009, 021)를 손패에 배치해 시각 검증
        const testIds = ['001', '002', '008', '009', '021'];
        eng.player.hand = testIds.map((id) => window.AppUI.engine.createCardInstance
          ? window.AppUI.engine.createCardInstance(id)
          : ({ ...eng.player.hand[0], id }));
        window.AppUI.renderStageActors();
      }
    },
    {
      id: 'S3', key: 'stage3_combat_7cards', label: '3단계 전투 (손패 7장 자동 겹침)',
      setup: () => {
        const eng = window.AppUI.engine;
        while (eng.player.hand.length < 7 && eng.player.deck.length > 0) {
          eng.player.hand.push(eng.player.deck.shift());
        }
        window.AppUI.renderStageActors();
      }
    },
    {
      id: 'S4', key: 'stage3_combat_focus', label: '3단계 전투 (카드 포커스 2단 확대 프리뷰)',
      setup: () => {
        const eng = window.AppUI.engine;
        eng.player.hand = eng.player.hand.slice(0, 5);
        window.AppUI.selectedCardIdx = null;
        window.AppUI.renderStageActors();
        window.AppUI.selectCard(2, false);
      }
    },
    {
      id: 'S5', key: 'stage3_combat_lastplayed', label: '3단계 전투 (좌상단 직전 사용 카드 썸네일)',
      setup: () => {
        window.AppUI.selectedCardIdx = null;
        window.AppUI.renderStageActors();
        window.CombatCardOverlay.showLastPlayedCard({ cardId: '047', cardType: 'MAGIC', cardName: '폭풍검' });
      }
    },
    {
      id: 'S6', key: 'stage3_reward_cards', label: '3단계 카드 보상 (3택1)',
      setup: () => {
        window.CombatCardOverlay.reset();
        window.AppUI.collapseExpandedHand();
        window.AppUI.mode = 'ROGUE_HUB';
        window.AppUI.go('screen-choice');
        window.RogueManager.state.floor = 3;
        window.RogueManager.renderCardReward('', false);
      }
    },
    {
      id: 'S7', key: 'stage3_modal_pile', label: '3단계 뽑을 더미 모달 (짧은/긴 카드 균일 폭 + 일러스트)',
      setup: () => {
        window.RogueManager.state.deck = ['002', '003', '010', '011', '001', '008', '009', '020', '021', '023'];
        window.AppUI.openPileViewer('MASTER');
      }
    },
    {
      id: 'S8', key: 'stage3_modal_enemy', label: '3단계 적 상태 모달',
      setup: () => {
        window.AppUI.toggleModal('modal-info', false);
        window.RogueManager.startCombatNode('BOSS');
        window.AppUI.flushAllLogs();
        window.AppUI.onActorBoxClick({ target: document.body, stopPropagation() {} }, 'enemy');
      }
    },
    {
      id: 'S9', key: 'stage3_lobby', label: '3단계 타이틀 로비',
      setup: () => {
        window.AppUI.toggleModal('modal-info', false);
        window.AppUI.go('screen-start');
        window.AppUI.renderLobbyLists();
      }
    }
  ];

  const isStress = process.argv.includes('--stress');
  const pw = loadPlaywright();
  const { server, baseUrl } = await startStaticServer();
  const browser = await pw.chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader']
  });

  const viewports = (isStage3 || isStage5)
    ? [
        { tag: '1280x720', width: 1280, height: 720 },
        { tag: '390x844', width: 390, height: 844 }
      ]
    : (isStress
      ? [
          { tag: '1280x720', width: 1280, height: 720 },
          { tag: '600x1000', width: 600, height: 1000 },
          { tag: '1400x550', width: 1400, height: 550 },
          { tag: '390x844', width: 390, height: 844 },
          { tag: '768x1024', width: 768, height: 1024 }
        ]
      : [
          { tag: 'desk', width: 1280, height: 900 },
          { tag: 'mob', width: 430, height: 932 }
        ]);

  const stressKeys = new Set([
    '01_lobby',
    '04_vn_dialogue',
    '06_combat_normal',
    '07_combat_expanded',
    '15_choice_reward_card',
    '24_modal_enemy_status',
    '25_modal_pile_gallery'
  ]);
  const scenarios = isStage5
    ? STAGE5_SCENARIOS
    : (isStage3
      ? STAGE3_SCENARIOS
      : (isStress ? SCENARIOS.filter((s) => stressKeys.has(s.key)) : SCENARIOS));
  const results = [];
  const dragResults = [];

  try {
    for (const vp of viewports) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();

      if (isStress || isStage3) {
        // 뷰포트 간 동일 적/손패/보상을 비교할 수 있도록 결정적 난수 시드 주입
        await page.addInitScript(() => {
          let seed = 20261228;
          window.__resetAuditSeed = (s = 20261228) => { seed = s >>> 0; };
          Math.random = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
          };
        });
      }

      // 외부 CDN(three.js) 접속 지연 방지: 오프라인 환경이면 즉시 abort해 2D 폴백으로 안정 테스트
      await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());

      const consoleErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));

      await page.goto(baseUrl + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(260);

      for (const sc of scenarios) {
        const errStart = consoleErrors.length;
        if (isStress || isStage3) {
          const seedNum = Number(String(sc.id).replace(/\D/g, '')) || 1;
          await page.evaluate((s) => window.__resetAuditSeed && window.__resetAuditSeed(s), 20261228 + seedNum * 997);
        }
        await page.evaluate(sc.setup);
        await page.waitForTimeout(380);

        const prefix = isStress ? 'stress_' : '';
        const fileName = `${prefix}${sc.key}_${vp.tag}.png`;
        const outPath = path.join(OUT_DIR, fileName);
        await page.screenshot({ path: outPath });

        const metrics = await measureLayout(page);
        const newErrors = consoleErrors.slice(errStart);
        const expectedScale = Math.min(vp.width / 540, vp.height / 960);
        if (Math.abs(metrics.appBox.scale - expectedScale) > 0.002) {
          metrics.issues.push(`scale mismatch (${metrics.appBox.scale} vs ${expectedScale.toFixed(4)})`);
        }
        if (Math.abs(metrics.appBox.ratio - 540 / 960) > 0.005) {
          metrics.issues.push(`aspect ratio mismatch (${metrics.appBox.ratio} vs 0.5625)`);
        }

        const pass = metrics.issues.length === 0 && newErrors.length === 0;
        results.push({
          id: sc.id,
          key: sc.key,
          label: sc.label,
          viewport: vp.tag,
          fileName,
          pass,
          appBox: metrics.appBox,
          bgBox: metrics.bgBox,
          probes: metrics.probes,
          issues: metrics.issues,
          consoleErrors: newErrors
        });
      }

      if (isStage5) {
        const sfxCheck = await page.evaluate(() => {
          // 10연타 다단히트 + 컷인 동시 발동 시뮬레이션 후 컴프레서·소프트클리퍼·볼륨 저장 호환 검증
          window.AppUI.setSfxVolume(100);
          for (let i = 0; i < 10; i++) window.SFX.hit();
          window.SFX.cutIn('gold');
          window.SFX.blockDeflect();
          const specs100 = window.SFX.getBusSpecs();
          window.AppUI.setSfxVolume(85);
          const specs85 = window.SFX.getBusSpecs();
          return { specs100, specs85 };
        });
        console.log(`[SFX CHECK ${vp.tag}]`, JSON.stringify(sfxCheck.specs100));
        if (!sfxCheck.specs100.hasCompressor || !sfxCheck.specs100.hasSafetyClipper || sfxCheck.specs100.multiplier < 6) {
          throw new Error('SFX bus verification failed: ' + JSON.stringify(sfxCheck));
        }
      }

      if (isStress || isStage3) {
        const drag = await testCardDragAtScale(page);
        dragResults.push({ viewport: vp.tag, ...drag });
      }

      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  // 다중 뷰포트 간 540×960 내부 논리 좌표 100% 동일성(<= 1.0px) 교차 검증
  const driftFailures = [];
  if (isStress) {
    const byKey = new Map();
    for (const r of results) {
      if (!byKey.has(r.key)) byKey.set(r.key, []);
      byKey.get(r.key).push(r);
    }
    for (const [key, list] of byKey.entries()) {
      const base = list[0];
      for (let i = 1; i < list.length; i++) {
        const cur = list[i];
        const allProbes = new Set([...Object.keys(base.probes), ...Object.keys(cur.probes)]);
        for (const sel of allProbes) {
          const a = base.probes[sel];
          const b = cur.probes[sel];
          if (!a || !b) {
            driftFailures.push(`${key} [${sel}] missing between ${base.viewport} and ${cur.viewport}`);
            continue;
          }
          const isAnimatedBob = sel === '#enemy-intent-pill';
          const maxDiff = Math.max(
            Math.abs(a.x - b.x),
            isAnimatedBob ? 0 : Math.abs(a.y - b.y),
            Math.abs(a.w - b.w),
            Math.abs(a.h - b.h)
          );
          if (maxDiff > 1.2 || (isAnimatedBob && Math.abs(a.y - b.y) > 4.5)) {
            driftFailures.push(
              `${key} [${sel}] drift=${maxDiff.toFixed(2)}px (${base.viewport} ${JSON.stringify(a)} vs ${cur.viewport} ${JSON.stringify(b)})`
            );
          }
        }
      }
    }
  }

  const reportName = isStage5 ? 'stage5_report.json' : (isStage3 ? 'stage3_report.json' : (isStress ? 'stress_report.json' : 'report.json'));
  fs.writeFileSync(path.join(OUT_DIR, reportName), JSON.stringify({ results, dragResults, driftFailures }, null, 2));

  const failed = results.filter((r) => !r.pass);
  const dragFailed = dragResults.filter((d) => !d.pass);
  const modeTitle = isStage5 ? 'STAGE 5 LOBBY & SETTINGS AUDIT' : (isStage3 ? 'STAGE 3 VISUAL AUDIT' : (isStress ? '5-VIEWPORT STRESS' : 'FULL AUDIT'));
  console.log(`\n=== ${modeTitle} SUMMARY: ${results.length - failed.length}/${results.length} PASS ===`);
  for (const r of results) {
    const status = r.pass ? 'PASS' : 'FAIL';
    const detail = r.pass
      ? `app=${r.appBox.w}x${r.appBox.h} scale=${r.appBox.scale} bg=${r.bgBox?.w}x${r.bgBox?.h}`
      : `ISSUES=[${r.issues.join('; ')}] ERRS=[${r.consoleErrors.join('; ')}]`;
    console.log(`[${status}] ${r.id} (${r.viewport.padEnd(8)}) ${r.fileName.padEnd(42)} ${detail}`);
  }
  if (isStress || isStage3) {
    console.log(`\n=== CARD DRAG SCALE TEST: ${dragResults.length - dragFailed.length}/${dragResults.length} PASS ===`);
    for (const d of dragResults) {
      console.log(
        `[${d.pass ? 'PASS' : 'FAIL'}] ${d.viewport.padEnd(8)} scale=${d.scale} arrow=${d.arrowVisible} err=(${d.arrowErrPx?.x},${d.arrowErrPx?.y})px exec=${d.executed}`
      );
    }
    if (isStress) {
      console.log(`\n=== CROSS-VIEWPORT PIXEL INVARIANCE DRIFT: ${driftFailures.length} issues ===`);
      for (const df of driftFailures) console.log(`  [DRIFT] ${df}`);
    }
  }

  if (failed.length > 0 || dragFailed.length > 0 || driftFailures.length > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
