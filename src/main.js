import { AppUI } from './ui/appUI.js';
import { RogueManager } from './game/rogueManager.js';
import { StorySequencer } from './game/storySequencer.js';
import { CombatEvents } from './core/combatEvents.js';
import { BattleStage } from './stage/battleStage.js';
import { VNStage } from './stage/vnStage.js';
import { getAllAssetUrls } from './config/assets.js';

// HTML 인라인 핸들러 및 동적 렌더링 HTML(onclick="AppUI...") 호환용 전역 브릿지
window.AppUI = AppUI;
window.RogueManager = RogueManager;
window.StorySequencer = StorySequencer;

// 1. 앱 UI 및 전투 엔진 초기화
AppUI.init();

// 2. Three.js 가로 화면 전투 무대 연결 (게임 로직과 이벤트 버스로 분리, 실패 시 2D 자동 폴백)
const battleStage = new BattleStage({ events: CombatEvents });
window.BattleStage = battleStage;
battleStage.mount(
  document.getElementById('combat-stage-canvas-wrap'),
  document.getElementById('screen-combat')
);

// 2-b. 스토리 비주얼 노벨 전용 Three.js 자연 필드 배경 연결
const vnStage = new VNStage({ events: CombatEvents });
window.VNStage = vnStage;
vnStage.mount(
  document.getElementById('vn-bg-canvas-wrap'),
  document.getElementById('screen-vn')
);

// 3. SpriteMap에 등록된 모든 캐릭터 이미지를 백그라운드에서 미리 로드하여 전투 진입 시 깜빡임 방지
getAllAssetUrls().forEach((src) => {
  const img = new Image();
  img.src = src;
});

// 4. 로컬/모바일 테스트 중 런타임 자바스크립트 오류가 발생했을 때 줄 번호를 즉시 팝업으로 알림
window.onerror = (msg, src, line) => {
  alert(`오류 발생 (${src || ''} ${line}줄): ${msg}`);
};
