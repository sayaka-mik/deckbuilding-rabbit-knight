import { AppUI } from './ui/appUI.js';
import { SFX } from './audio/sfx.js';
import { AssetResolver } from './ui/assetResolver.js';
import { ShellViewport } from './ui/shellViewport.js';
import { POVStage } from './ui/povStage.js';
import { POVEffects } from './ui/povEffects.js';
import { CutinOverlay } from './ui/cutinOverlay.js';
import { CombatCardOverlay } from './ui/combatCardOverlay.js';
import { UiIconSync } from './ui/uiIconSync.js';
import { RogueManager } from './game/rogueManager.js';
import { StorySequencer } from './game/storySequencer.js';
import { CombatEvents } from './core/combatEvents.js';
import { BattleStage } from './stage/battleStage.js';
import { VNStage } from './stage/vnStage.js';

// HTML 인라인 핸들러 및 동적 렌더링 HTML(onclick/onerror) 호환용 전역 브릿지
window.AppUI = AppUI;
window.SFX = SFX;
window.AssetResolver = AssetResolver;
window.ShellViewport = ShellViewport;
window.RogueManager = RogueManager;
window.StorySequencer = StorySequencer;

// 1. 앱 UI 및 전투 엔진 초기화 + 전역 540×960 가상 해상도 쉘 + UI 인라인 SVG 아이콘 동기화
AppUI.init();
ShellViewport.mount();
UiIconSync.mount();

// 2. Three.js 전투 배경 연결 (2A: 아웃포커싱 블러·날씨/파티클 배경 전용 모드)
const battleStage = new BattleStage({ events: CombatEvents, backgroundOnly: true });
window.BattleStage = battleStage;
battleStage.mount(
  document.getElementById('combat-stage-canvas-wrap'),
  document.getElementById('screen-combat')
);

// 2-a. 1인칭 POV 2D 연출(POVEffects) + 적 3상태 스테이지(POVStage) + 3계층 컷인/환경 오버레이(CutinOverlay)
const combatScreenEl = document.getElementById('screen-combat');
const povEffects = new POVEffects();
window.POVEffects = povEffects;
povEffects.mount(combatScreenEl);

const povStage = new POVStage({
  events: CombatEvents,
  povEffects,
  getBattleSpeed: () => AppUI.battleSpeed
});
window.POVStage = povStage;
povStage.mount(combatScreenEl);

const cutinOverlay = new CutinOverlay({
  events: CombatEvents,
  povEffects,
  getBattleSpeed: () => AppUI.battleSpeed
});
window.CutinOverlay = cutinOverlay;
cutinOverlay.mount(combatScreenEl);

// 2-a2. 3단계 카드 2단 상세 프리뷰 + 좌상단 직전 사용 카드 썸네일 + 손패 겹침 자동 관리
const combatCardOverlay = new CombatCardOverlay({ events: CombatEvents });
window.CombatCardOverlay = combatCardOverlay;
combatCardOverlay.mount(combatScreenEl);

// 2-b. 스토리 비주얼 노벨 전용 Three.js 자연 필드 배경 연결
const vnStage = new VNStage({ events: CombatEvents });
window.VNStage = vnStage;
vnStage.mount(
  document.getElementById('vn-bg-canvas-wrap'),
  document.getElementById('screen-vn')
);

// 3. 에셋 지연 로딩(Lazy Preload):
// - 부팅 시 90MB 전량 선로딩 대신 로고·주인공 코어 에셋만 경량 프리로드
// - 전투 진입 시(stage:enter) 현재 조우한 적의 3상태(standing/attack/hit)만 지연 프리로드
AssetResolver.preloadCoreAssets();
CombatEvents.on('stage:enter', ({ enemyId, enemyName } = {}) => {
  if (enemyId || enemyName) {
    AssetResolver.preloadEnemyStates({ enemyId, enemyName });
  }
});

// 4. 로컬/모바일 테스트 중 런타임 자바스크립트 오류가 발생했을 때 줄 번호를 즉시 팝업으로 알림
window.onerror = (msg, src, line) => {
  alert(`오류 발생 (${src || ''} ${line}줄): ${msg}`);
};
