# DESIGN_PLAN.md — Sir Mad Boomer: Rabbit Knight 비주얼·연출 전면 개편 설계서

> **작성일:** 2026-12-28  
> **확정 방향:** `1A · 2A · 3A · 4A · 5A`  
> **절대 원칙:** 핵심 게임 로직 및 데이터(`src/core/*`, `src/data/*`) 동결 (Logic Freeze) — 오직 표현 계층만 단계적으로 교체한다.

---

## 1. 확정된 아키텍처 의사결정

| 항목 | 확정안 | 설계 상세 |
|---|---|---|
| **1. 뷰포트/비율 (2.8단계 영구 불변 규칙)** | **1A — 2-레이어 풀블리드 + `540×960` 고정 가상 해상도** | **Layer 0 (`#global-backdrop-layer`, `100vw × 100dvh`)**: Three.js 전투/VN 필드·로비 별빛·다크 비네팅이 브라우저 창 전체를 빈틈없이 채운다.<br>**Layer 1 (`#app`, 고정 `540px × 960px`)**: 모든 화면(`#screen-*`)·HUD·카드·모달·토스트를 `540×960` 고정 논리 도화지에 배치하고 `ShellViewport`가 `scale = Math.min(vw / 540, vh / 960)`으로 균일 스케일링한다. `#app` 내부에서는 `vw`/`vh`/`dvh`/`@media` 가변 레이아웃 및 `position: fixed` 이탈을 영구 금지하며, 포인터·드래그·FCT는 `ViewportManager.getScale()` 동기화로 모든 배율(`0.5x ~ 1.5x+`)에서 정밀 좌표를 보장한다. |
| **2. 렌더링 계층** | **2A — Three.js 배경 재활용 + DOM/2D POV 캐릭터·연출** | 기존 7종 Three.js 자연 필드(`fieldBuilders.js`)에서 캐릭터 리그만 분리해 심도 블러·비네팅·날씨/파티클 전용 배경 레이어로 재활용한다. 적 캐릭터 3상태 포트레이트와 타격·흔들림·돌진·참격 오버레이는 DOM + 2D Canvas/SVG 레이어(`src/ui/povStage.js`)로 분리해 고화질 선명도와 반응성을 확보한다. |
| **3. 카드 UI** | **3A — 일러스트 중심 2단 하이브리드** | 손패 대기 상태에서는 상단 코스트 + 대형 아트워크 슬롯(이미지 우선 → 다크 판타지 SVG 문장 폴백) + 하단 핵심 수치·1~2줄 요약(`src/ui/cardSummary.js`)을 표시한다. 호버·1회 탭(포커스)·사용 시 확대 프리뷰에 `CardDB` 원문 전체를 표시한다(`CardDB` 무수정). |
| **4. 1차 적용 범위** | **4A — 전투 화면 + 공용 카드 + 에셋 폴백** | `#screen-combat`, `cardRenderer.js`, 에셋 리졸버/지연 로딩, 전투 연출 상태 머신을 최우선 완성한다. |
| **5. 에셋 파이프라인** | **5A — 지연 로딩(Lazy Preload) + 확장 폴더 규격** | 부팅 시 90MB 일괄 프리로딩을 제거하고 조우 적의 3상태만 전투 진입 시 지연 프리로드한다. 기존 18종 `assets/*.png`를 100% 하위 호환하면서 향후 `assets/enemies/{slug}/{state}.webp|png`, `assets/cards/{id}.webp|png` 규격을 즉시 수용한다. |

---

## 2. 레퍼런스 자산 및 목표 톤

- **기존 화면 비교 기준:** `./refs/20261228_065558.png` (16:9 가로 대치 구도)
- **목표 레퍼런스 (`standing`):** `./refs/Screenshot_20261227_034429_Hunter_Bound.jpg`
  - 적 캐릭터 1인칭 정면 클로즈업 중앙 배치(화면 75~85% 점유)
  - 상단 중앙: 적 인텐트 + 지연 잔상 HP바, 우상단: 모따기 `적 상태` 버튼, 상단 바: 덱/가방/메뉴
  - 하단 전경 HUD: 좌(`활력 원` + `뽑을 더미`), 중앙(플레이어 HP바·방어도·상태이상), 우(모따기 `턴 끝` 버튼 + `버린 더미`), 최하단 부채꼴 일러스트 중심 손패
- **목표 레퍼런스 (`hit` 연출):** `./refs/Screenshot_20261227_034437_Hunter_Bound.jpg`
  - 피격 일러스트 전환 + 모션 블러/참격 스파크 + 중앙 대형 데미지 숫자 + 좌측 상단 직전 사용 카드 미니 프리뷰
- **시각 톤:** 모따기(`clip-path: polygon(...)`) 메탈릭 골드/다크 슬레이트 프레임, 묵직한 상하 비네팅, 고대비 타이포그래피

---

## 3. 모듈 분리 원칙 (`appUI.js` 비대화 금지)

`src/ui/appUI.js`(2,100줄+)에 신규 POV/에셋/요약 로직을 추가하지 않고 아래 독립 모듈로 분리한다.

| 모듈 경로 | 책임 | 투입 단계 |
|---|---|---|
| `src/config/assets.js` | 기존 `SpriteMap` 하위 호환 + `ENEMY_ASSET_ALIASES` + `ENEMY_STATE_ASSETS` / `CARD_ART_ASSETS` 매니페스트 + 캐릭터별 `povFrame: { scale, offsetY, anchorY }` 메타 | **1단계** |
| `src/ui/assetResolver.js` | 적 3상태(`standing`/`attack`/`hit`) 2단 폴백 리졸버(`enemyId` → `baseSlug` → `standing`), 카드 아트워크 폴백 리졸버(이미지 → SVG 문장), 지연 프리로더(Lazy Preload), 런타임 로드 실패 캐시 | **1단계** |
| `src/ui/cardSummary.js` | `CardDB` 49종을 수정하지 않고 손패 축약 표시용 `{ statBadge, shortDesc }` + 동적 수치 포맷터를 제공하는 뷰 전용 메타 테이블 | **1단계** |
| `src/ui/cardRenderer.js` | `AssetResolver` 기반 일러스트 슬롯(`assets/cards/`) + 프레임 슬롯(`assets/frames/`) + SVG 문장 폴백 렌더링, 일러스트 중심 2단 하이브리드 카드 마크업 | **1단계 · 3단계** |
| `src/ui/combatCardOverlay.js` | 손패 호버/탭 2단 확대 원문 프리뷰(`#pov-card-inspect-preview`), 좌상단 직전 사용 카드 썸네일(`#pov-last-played-card`), `540px` 전폭 손패 장수별 자동 겹침(`3~5장` 전폭 / `6장+` 가변 겹침) | **3단계** |
| `src/ui/uiIconSync.js` | 리눅스/헤드리스 `☒` 깨짐 방지를 위한 시스템 이모지 → `iconLibrary.js` 인라인 SVG 자동 치환기 | **3단계** |
| `src/ui/cardVfxConfig.js` | 3계층 카드 컷인(Tier 0/1/2 + 조건부 Tier 2 8종) 선언 테이블 및 기존 스냅샷·로그 기반 조건 판별기 (`DB` 무수정) | **4단계** |
| `src/ui/povEffects.js` | `#pov-vfx-overlay` 2D SVG/DOM 원샷 연출(참격·발톱·반격 광선·방패 튕겨냄·자해·도트·회피·시전·정화 파동·색조 반전·글리치) | **4단계** |
| `src/ui/cutinOverlay.js` | Tier 1 선언 띠지(`008` 0.35초 슬림 포함) + Tier 2 사선 일러스트 슬라이드인 + `#pov-env-overlay` 지속 환경 필터(`CTX_SEEKER`/`CTX_MIST_FORTRESS`/`CTX_TEMPEST`) 통합 제어 | **4단계** |
| `src/ui/povStage.js` | 1인칭 POV 적 DOM 스테이지, `povFrame` 프레이밍 적용, `standing`/`attack`/`hit` 상태 머신, `isFallback` 강도 이원화 + `(피해종류×대상)` 1인칭 정밀 매핑 | **2단계 · 4단계** |
| `src/ui/shellViewport.js` | 2-레이어 풀블리드 배경 전환(`body[data-active-screen]`) + `540×960` 고정 가상 해상도 균일 스케일러(`ResizeObserver` + `visualViewport`) + `ViewportManager.currentScale` 런타임 동기화 | **2.5단계 · 2.8단계** |
| `src/stage/battleStage.js` | 2단계에서 캐릭터 3D 리그를 비활성화/제거하고 아웃포커싱 블러·날씨·파티클 전용 3D 배경 모드로 전환 (2.8단계에서 Layer 0 풀블리드 캔버스 호스트에 연결) | **2단계 · 2.8단계** |

---

## 4. 에셋 규격 및 토끼귀 프레이밍 (`povFrame`) 설계

### ① 적 3상태 에셋 폴더 규격 및 폴백 순서
- **향후 추가 규격:**
  - 변종/보스 전용: `./assets/enemies/{enemyId_slug}/{state}.webp` (또는 `.png`)
  - 공통 캐릭터용: `./assets/enemies/{char_slug}/{state}.webp` (또는 `.png`)
  - 지원 상태: `'standing'`, `'attack'`, `'hit'` (향후 `'defend'`, `'phase2'` 등 임의 상태 확장 가능)
- **해석(Resolve) 우선순위:**
  1. `ENEMY_STATE_ASSETS[enemyId]?.[state]` (런타임 실패 캐시에 없을 때)
  2. `ENEMY_STATE_ASSETS[charSlug]?.[state]`
  3. 요청 상태가 `'standing'`이 아닐 경우, 자동으로 `'standing'` 경로로 폴백하고 `isFallback: true` 반환 (→ 4단계에서 연출 강도 자동 보강)
  4. 최종 폴백: 기존 `SpriteMap[enemyName]` (`./assets/*.png`)
- **공유 에셋 대응:** 22종 `EnemyDB` 중 6개 PNG를 12종이 공유하므로(`grabbit`, `taprabbit`, `jena`, `nael`, `baba`, `witchrabbit`), `enemyId` 우선 조회로 변종/보스별 독립 에셋 확장을 보장한다.

### ② 카드 표준 픽셀 크기(`W × H`) 및 아트워크·프레임 폴더 규격 (3단계 확정)
- **가상 해상도(`540px × 960px`) 기준 카드 표준 규격:**
  | 용도 | 논리 픽셀 크기 (`W × H`) | 비율 (`W/H`) | 중앙 아트워크 슬롯 높이 (비율) | 비고 |
  |---|---:|---:|---:|---|
  | **전투 손패 기본 (`NORMAL`)** | **`104px × 162px`** | `0.642` | `~92px` (**약 58%**) | `540px` 하단 100% 도크에 3~5장 시원하게 배치, 6장+ 자동 겹침 |
  | **전투 손패 작게 (`COMPACT`)** | `90px × 132px` | `0.682` | `~74px` (약 56%) | 손패 크기 토글 축소 모드 |
  | **전투 손패 크게 (`EXPANDED`)** | `146px × 222px` | `0.658` | `~128px` (약 58%) | 손패 확대 읽기 모드 |
  | **2단 포커스 확대 프리뷰** | `224px × auto` (`252~360px`) | — | `88px` 고정 | `CardDB` 원문 전체 무잘림 표시 |
  | **좌상단 직전 사용 썸네일** | `96px × 146px` | `0.658` | `~82px` (약 56%) | 카드 발동 시 좌상단 1.85초 표시 |
  | **카드 보상 / 더미 모달 (2열)** | `224px × 266px` | `0.842` | `98px` 고정 | `540px` 2열 그리드 + `CardDB` 원문 전체 표시 |
- **외부 일러스트 규격 (`assets/cards/`):**
  - 파일 경로: `./assets/cards/{cardId}.webp` (또는 `.png`, 예: `./assets/cards/001.webp`, `./assets/cards/047.png`)
  - 권장 제작 해상도: **`256 × 224` (`@2x: 512 × 448`)**, `object-fit: cover` 중앙 크롭 (`focalY` 개별 조정 지원)
  - 해석 우선순위: `CARD_ART_ASSETS[cardId]` 등록 이미지 → 로드 실패/미등록 시 `iconLibrary.js` 49종 SVG를 `56~64px` 다크 판타지 문장 배경 위에 자동 폴백.
- **외부 카드 프레임 규격 (`assets/frames/`):**
  - 파일 경로: `./assets/frames/{type}.webp` (또는 `.png`) — 지원 타입 키: `attack`, `magic`, `skill`, `token`
  - 권장 제작 해상도: **`208 × 324` (`104×162` @2x 기준, 중앙 아트워크 영역 알파 투명 PNG/WebP)**
  - 해석 우선순위: `AssetResolver.resolveCardFrame(type)` (`CARD_FRAME_ASSETS[type]`) 등록·로드 성공 시 `.game-card.has-image-frame`으로 자동 전환되어 CSS 테두리 대신 이미지 프레임 레이어가 렌더링되며, 미등록/실패 시 다크 판타지 CSS 모따기 프레임으로 즉시 폴백.

### ③ 토끼귀 프레이밍 메타 (`povFrame`)
- 기존 캐릭터 PNG 규격: `1662×2432` (세로 비율 `0.683`, 전신 누끼, 상단 긴 토끼귀 포함).
- 1인칭 POV 클로즈업 시 상단 적 HP바/인텐트 영역(상단 ~14~16%)과 토끼귀가 겹치지 않도록 캐릭터별 메타를 정의한다:
  ```js
  povFrame: {
    scale: 1.21,   // 클로즈업 확대 배율 (540×960 고정 도화지 기준 상반신~무릎 위)
    offsetY: 20.5, // 상단 여백 보정 (%, 패시브 바 + 인텐트 + 적 HP바 아래로 토끼귀·얼굴 여유 확보)
    anchorY: 0     // transform-origin Y 기준 (%)
  }
  ```

---

## 5. 단계별 구현 로드맵 (단계별 확인 후 진행)

- **1단계 — 에셋 추상화·폴백 계층 + `povFrame` 메타 + 카드 요약 테이블 + Lazy Preload** *(완료)*
  - `src/config/assets.js`, `src/ui/assetResolver.js`, `src/ui/cardSummary.js`, `src/ui/cardRenderer.js`, `src/main.js`
- **2단계 — 1인칭 POV 전투 스테이지 & 9:16 세로 중앙 뷰포트 전환** *(완료)*
  - `src/ui/povStage.js` 신설, `BattleStage` 배경 전용 모드(심도 블러/비네팅), `#screen-combat` 1인칭 마크업 전환 (스토리 `#combat-vn-overlay` 호환 유지)
- **2.5단계 — 전 화면·모달(30종) 9:16 단일 쉘 통일 & 자동 전수 감사** *(완료)*
  - `src/ui/shellViewport.js`, `styles/portraitShell.css`, `SCREEN_AUDIT.md`, `scripts/audit_screens.mjs` (60/60 PASS)
- **2.8단계 — 2-레이어 풀블리드 배경 + `540×960` 고정 가상 해상도 균일 스케일링 전환** *(완료)*
  - `#global-backdrop-layer`(`100vw × 100dvh`) 분리 + `#app`(`540×960`, `transform: scale`) 고정 + 내부 `vw`/`vh`/`@media`/`position: fixed` 완전 제거 + 5개 극단 비율 스트레스·드래그 좌표 검증 (35/35 + 5/5 드래그 + 0px 드리프트)
- **3단계 — 다크 판타지 모따기 HUD & 일러스트 중심 2단 카드 UI 리스킨** *(완료)*
  - `styles/tokens.css`, `styles/povCombat.css`, `styles/portraitShell.css`, `src/ui/cardRenderer.js`, `src/ui/combatCardOverlay.js`, `src/ui/uiIconSync.js`, `src/ui/assetResolver.js` (`resolveCardFrame`)
  - 전투 하단 2단 적층 구조(중하단 전경 플레이어 바 + 최하단 `540px` 100% 손패 도크), 모따기 청동·금·청록 HUD, UI 인라인 SVG 아이콘 전량 교체, 포커스 2단 확대 프리뷰 + 좌상단 직전 사용 카드 썸네일 완료
- **4단계 — 적 3상태 연동 전투 연출 & 3계층 컷인·환경 연출 통합** *(완료)*
  - `src/ui/cardVfxConfig.js`, `src/ui/povEffects.js`, `src/ui/cutinOverlay.js` 신설, `src/ui/povStage.js` 3상태 `isFallback` 강도 이원화 + `(피해×대상)` 정밀 매핑, `src/ui/appUI.js` 구 `CARD_CUTIN_META` 제거 및 `stage:cardPlay` 위임 정리
  - 스토리 1-1(양쪽 분기)~1-6 회귀 + 조건부 8종 긍정/부정 매트릭스 + 3상태/방향 검증 (`verify_stage4.mjs` 33/33 PASS) + 5개 뷰포트 회귀 (`audit_screens.mjs --stress` 35/35 PASS, 0px 드리프트) 완료
