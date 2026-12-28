# SCREEN_AUDIT.md — 전 화면·모달·오버레이 9:16 전수 시각 감사표

> **작성/검수일:** 2026-12-28 (2.5단계 — 전 화면·모달 전역 9:16 단일 쉘 통일 및 Playwright 60장 전수 시각 감사)  
> **검증 해상도:** Desktop `1280×900` (`#app = 506×900`, 정확한 9:16 중앙 고정) · Mobile Portrait `430×932` (`#app = 430×932`, 엣지-투-엣지)  
> **자동 측정 결과:** **60 / 60 PASS** (콘솔·런타임 에러 `0건`, 가로 오버플로우 `0건`, 9:16 쉘 바깥 이탈 `0건`)  
> **육안 검수 결과:** 1차 검수에서 4건의 미세 레이아웃 이슈 발견 → 즉시 수정 → 2차 재실행 및 육안 재검수 **전 항목 PASS**

---

## 1. 전수 인벤토리 체크리스트 (총 30개 상태 × 2뷰포트 = 60장)

| # | ID / 트리거 함수 | 종류 | 9:16 대응 | 스샷 파일명 (Desktop / Mobile) | 검수 결과 |
|---|---|---|---|---|---|
| 01 | `#screen-start` (`AppUI.go('screen-start')`) | 화면 (로비) | 완료 | `01_lobby_desk.png` / `01_lobby_mob.png` | **PASS** (1열 세로 허브·이어하기 포함 정렬 정상) |
| 02 | `#screen-save` (`AppUI.go('screen-save')`) | 화면 (세이브) | 완료 | `02_save_desk.png` / `02_save_mob.png` | **PASS** (자동저장+3슬롯 1열 스택·고급코드 접이식 정상) |
| 03 | `#screen-story-list` (`AppUI.go('screen-story-list')`) | 화면 (스토리 목록) | 완료 | `03_story_list_desk.png` / `03_story_list_mob.png` | **PASS** (6챕터 1열 목록·여백 정상) |
| 04 | `#screen-vn` (`StorySequencer.startChapter('stage_1_2')`) | 화면 (스토리 VN 2인) | 완료 | `04_vn_dialogue_desk.png` / `04_vn_dialogue_mob.png` | **PASS** (2인 상반신·화자 강조/디밍·위치 배지 정상) |
| 05 | `#screen-vn` (`StorySequencer.startChapter('stage_1_1')` 선택지) | 화면 (스토리 VN 선택) | 완료 | `05_vn_choice_desk.png` / `05_vn_choice_mob.png` | **PASS** (선택지 1열 스택·터치 영역 정상) |
| 06 | `#screen-combat` (`RogueManager.startCombatNode('NORMAL')`) | 화면 (POV 전투 기본) | 완료 | `06_combat_normal_desk.png` / `06_combat_normal_mob.png` | **PASS** (1차 `ATTACK·2타` 줄바꿈 & 귀끝 근접 수정 완료) |
| 07 | `#screen-combat` (`AppUI.setHandSizeMode('EXPANDED')`) | 화면 (전투 손패 확대) | 완료 | `07_combat_expanded_desk.png` / `07_combat_expanded_mob.png` | **PASS** (1차 모바일 코스트 보석-제목 겹침 수정 완료) |
| 08 | `#screen-combat` + `#combat-vn-overlay` | 오버레이 (스토리 전투) | 완료 | `08_combat_story_vn_desk.png` / `08_combat_story_vn_mob.png` | **PASS** (적 얼굴·대사창·플레이어 HUD 분리 정상) |
| 09 | `#screen-choice` (`RogueManager.renderStartingTraitSelection()`) | 화면 (초기 특성 3택1) | 완료 | `09_choice_trait_start_desk.png` / `09_choice_trait_start_mob.png` | **PASS** (2열+3번 카드 중앙 역삼각 대칭 정렬 완료) |
| 10 | `#screen-choice` (`RogueManager.renderStartingCardDraft(1, 3)`) | 화면 (출발 보급 49종) | 완료 | `10_choice_draft_desk.png` / `10_choice_draft_mob.png` | **PASS** (필터/트레이 세로 정리·2열 카드 스크롤 정상) |
| 11 | `#screen-choice` (`RogueManager.renderPathSelection()`) | 화면 (갈림길 허브) | 완료 | `11_choice_hub_desk.png` / `11_choice_hub_mob.png` | **PASS** (10층 트랙·2열 포털·3노드 중앙 대칭 정상) |
| 12 | `#screen-choice` (`RogueManager.renderPathSelection()` 51층) | 화면 (몽중몽 6노드) | 완료 | `12_choice_dream_hub_desk.png` / `12_choice_dream_hub_mob.png` | **PASS** (6노드 2×3 그리드 깔끔히 수용) |
| 13 | `#screen-choice` (`RogueManager.renderCampView()`) | 화면 (야영지 캠프) | 완료 | `13_choice_camp_desk.png` / `13_choice_camp_mob.png` | **PASS** (휴식 히어로 세로화 + 2열 카드 제거 갤러리) |
| 14 | `#screen-choice` (`RogueManager.renderLakeView()`) | 화면 (고요한 호수) | 완료 | `14_choice_lake_desk.png` / `14_choice_lake_mob.png` | **PASS** (완전회복 + 2열 특성/유물 제거 + 복귀 버튼) |
| 15 | `#screen-choice` (`RogueManager.renderCardReward('', false)`) | 화면 (카드 보상 3~4택1) | 완료 | `15_choice_reward_card_desk.png` / `15_choice_reward_card_mob.png` | **PASS** (2열 카드 그리드 + 하단 건너뛰기 바 정상) |
| 16 | `#screen-choice` (`RogueManager.renderRelicReward()`) | 화면 (유물 보상 2택1) | 완료 | `16_choice_reward_relic_desk.png` / `16_choice_reward_relic_mob.png` | **PASS** (2열 유물 컬렉터블 카드 균형 정렬) |
| 17 | `#screen-choice` (`RogueManager.renderTraitReward()`) | 화면 (특성 보상 2택1) | 완료 | `17_choice_reward_trait_desk.png` / `17_choice_reward_trait_mob.png` | **PASS** (2열 특성 컬렉터블 카드 균형 정렬) |
| 18 | `#screen-choice` (`RogueManager.onCombatFinished(false, ...)`) | 화면 (패배/회귀) | 완료 | `18_choice_defeat_desk.png` / `18_choice_defeat_mob.png` | **PASS** (사망 원인·로비 복귀 카드 쉘 내 정돈) |
| 19 | `#screen-codex` (`AppUI.openCodex('CARD')`) | 화면 (도감: 카드 49종) | 완료 | `19_codex_card_desk.png` / `19_codex_card_mob.png` | **PASS** (2열 실물 카드·긴 설명 내부 스크롤 정상) |
| 20 | `#screen-codex` (`AppUI.openCodex('ENEMY')`) | 화면 (도감: 개체 22종) | 완료 | `20_codex_enemy_desk.png` / `20_codex_enemy_mob.png` | **PASS** (2열 개체 카드·내부 스크롤·푸터 고정 정상) |
| 21 | `#screen-codex` (`AppUI.openCodex('RELIC')`) | 화면 (도감: 유물/컬렉터블) | 완료 | `21_codex_relic_desk.png` / `21_codex_relic_mob.png` | **PASS** (2열 컬렉터블 카드·문장 정렬 정상) |
| 22 | `#screen-codex` (`AppUI.openCodex('RULE')`) | 화면 (도감: 룰북) | 완료 | `22_codex_rule_desk.png` / `22_codex_rule_mob.png` | **PASS** (1열 가이드 카드 가독성 정상) |
| 23 | `#screen-patch` (`AppUI.openPatchNotes()`) | 화면 (패치노트) | 완료 | `23_patch_notes_desk.png` / `23_patch_notes_mob.png` | **PASS** (1열 최신순 패치노트 스크롤 정상) |
| 24 | `#modal-info` (`AppUI.onActorBoxClick(ev, 'enemy')`) | 모달 (적 상세 상태) | 완료 | `24_modal_enemy_status_desk.png` / `24_modal_enemy_status_mob.png` | **PASS** (9:16 쉘 내부 완전 고정 — 기존 이탈 해소) |
| 25 | `#modal-info.wide-gallery` (`AppUI.openPileViewer('DECK')`) | 모달 (덱/묘지 갤러리) | 완료 | `25_modal_pile_gallery_desk.png` / `25_modal_pile_gallery_mob.png` | **PASS** (쉘 내부 2열 카드 갤러리·내부 스크롤 정상) |
| 26 | `#modal-info` (`AppUI.openFullLogModal()`) | 모달 (전투 로그 기록) | 완료 | `26_modal_combat_log_desk.png` / `26_modal_combat_log_mob.png` | **PASS** (쉘 내부 로그 모달 정상) |
| 27 | `#modal-info` (`AppUI.openEnemyIntentDetail()`) | 모달 (적 다음 행동) | 완료 | `27_modal_intent_detail_desk.png` / `27_modal_intent_detail_mob.png` | **PASS** (쉘 내부 인텐트 상세 모달 정상) |
| 28 | `#modal-menu` (`AppUI.openTacticalMenu()`) | 모달 (통합 전술 메뉴) | 완료 | `28_modal_menu_desk.png` / `28_modal_menu_mob.png` | **PASS** (1차 모바일 상단 5버튼 줄바꿈 1줄 정리 완료) |
| 29 | `#modal-audio` (`AppUI.openAudioModal()`) | 모달 (사운드 믹서) | 완료 | `29_modal_audio_desk.png` / `29_modal_audio_mob.png` | **PASS** (BGM/효과음 슬라이더·버튼 쉘 내부 정렬 정상) |
| 30 | `#combat-cutin-layer` + `#ui-toast` | 오버레이 (컷인·토스트) | 완료 | `30_overlay_cutin_toast_desk.png` / `30_overlay_cutin_toast_mob.png` | **PASS** (컷인 밴드·토스트 모두 9:16 쉘 내부 클리핑 정상) |

---

## 2. 감사 및 자가 수정 로그
- **1차 자동 실행 (`scripts/audit_screens.mjs`)**: 60/60 자동 지표 PASS (`app=506x900` 데스크톱 / `430x932` 모바일, 콘솔 에러 0건, 쉘 이탈 0건).
- **1차 육안 검수 발견 이슈 (4건 → 즉시 수정)**:
  1. `07_combat_expanded_mob.png`: 확대 손패에서 40px `.card-cost-gem`이 카드 제목 첫 글자를 침범 → `styles/povCombat.css`에서 확대 코스트 보석 `31px` + 헤더 좌측 패딩 `26px` 보정.
  2. `06_combat_normal_desk.png` / `30_overlay_cutin_toast_desk.png`: `ATTACK · 2타` 배지가 2줄로 줄바꿈 → `.pov-hand-dock .card-type-pill`에 `white-space: nowrap; font-size: 8px; padding: 1px 4px;` 적용.
  3. `06_combat_normal_mob.png`: 일부 직립 귀 캐릭터(`태엽토끼` 등) 귀끝이 `#box-enemy` 하단에 1px 근접 → `src/config/assets.js` `DEFAULT_POV_FRAME`을 `{ scale: 1.22, offsetY: 18 }`로 상향 보정.
  4. `28_modal_menu_mob.png` & `09_choice_trait_start_desk.png`: 모바일 전술 메뉴 `닫기` 버튼 단독 줄바꿈 및 3택 선택지 3번 카드 좌측 쏠림 → `styles/portraitShell.css`에서 모달 액션 버튼 패딩 축소 및 `:nth-child(3):last-child` 중앙 정렬 적용.
- **2차 재실행 및 육안 재검수**: 60/60 자동 지표 PASS + 수정 대상 전수 스샷 육안 확인 **PASS**.
