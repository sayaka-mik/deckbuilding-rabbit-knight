/**
 * ============================================================================
 * 캐릭터·카드 에셋 경로, 3상태 매니페스트 및 1인칭 POV 프레이밍 설정 (src/config/assets.js)
 * - 기존 SpriteMap / getAssetUrl / getCharacterVisual 100% 하위 호환 유지
 * - 추후 확장 폴더 규격:
 *   · 적 3상태: ./assets/enemies/{slug_or_enemyId}/{standing|attack|hit}.webp|png
 *   · 카드 일러: ./assets/cards/{cardId}.webp|png
 * - 토끼귀가 상단 적 HP바·인텐트와 겹치지 않도록 캐릭터별 povFrame 메타 제공
 * ============================================================================
 */

// 지원하는 적 포트레이트 표준 4상태 목록 (스탠딩 / 공격·반격 / 피격·도트 / 방어 성공·방어 시전)
export const ENEMY_PORTRAIT_STATES = ['standing', 'attack', 'hit', 'guard'];

// 1인칭 POV 클로즈업 기본 프레이밍 메타 (전신 누끼 기준, 상단 적 HP바·얼굴/토끼귀 겹침 방지)
export const DEFAULT_POV_FRAME = {
  scale: 1.21,   // 클로즈업 확대 배율
  offsetX: 0,    // 수평 미세 보정 (%, 상태별 중심축 편차 보정용)
  offsetY: 20.5, // 상단 여백 보정 (%, 540×960 기준 패시브 바 포함 상단 HP바 아래로 토끼귀·얼굴 여유 확보)
  anchorY: 0     // transform-origin Y 기준 (%)
};

// 기본 캐릭터 표시 프리셋 (고해상도 전신 일러스트 기준)
export const DEFAULT_VISUAL_PRESET = {
  pixelated: false,          // 고해상도 일러스트 선명 보간 (도트 사용 시에만 true)
  domPosition: 'center 18%', // DOM 초상화 영역 배경 정렬 위치
  domSize: 'contain',        // DOM 표시 크기 ('cover' | 'contain')
  stageScale: [2.85, 2.85],  // Three.js 전투 무대 위 스프라이트 기준 높이/비율
  stageOffset: [0, 0.04],    // Three.js 무대 위 미세 좌표 보정 [x, y]
  flipX: false,              // 좌우 반전 여부
  povFrame: { ...DEFAULT_POV_FRAME }
};

// 캐릭터명 <-> 경량 WebP 스탠딩 이미지 파일 경로 매핑 사전 (원본 PNG는 assets_originals/ 보관)
export const SpriteMap = {
  '메인 로고': './assets/logo.png',
  '토끼기사 스탠딩': './assets/knight.webp',
  '토끼기사': './assets/knight.webp',
  '석궁병 제나': './assets/jena.webp',
  '굴토끼': './assets/grabbit.webp',
  '태엽토끼': './assets/taprabbit.webp',
  '독니토끼': './assets/porabbit.webp',
  '설산의 기사': './assets/winterknight.webp',
  '토끼마녀 시향': './assets/witchrabbit.webp',
  '비시즌 석궁병 제나': './assets/jena.webp',
  '시즌 제나': './assets/jena.webp',
  '두더지파 보스 주리': './assets/juri.webp',
  '탈영병 산토': './assets/santo.webp',
  '토끼수녀 나엘': './assets/nael.webp',
  '물토끼 바바': './assets/baba.webp',
  '눈토끼 우메': './assets/ume.webp',
  '토끼닌자 엘': './assets/ninja_l.webp',
  '토끼거북 샤미': './assets/shami.webp',
  '토끼무희': './assets/dancer.webp',
  '무당왕 쟌느': './assets/jeanne.webp',
  '좀비토끼 나나': './assets/nana.webp',
  '어뢰 바바': './assets/baba.webp',
  '대천사토끼 나엘': './assets/nael.webp',
  '토끼굴의 마피아': './assets/grabbit.webp',
  '부귀영화': './assets/witchrabbit.webp',
  '데우스 엑스 마키나': './assets/taprabbit.webp'
};

/**
 * EnemyDB ID / 캐릭터명 -> 기본 캐릭터 에셋 슬러그 매핑
 * - 6개 PNG를 12종 적이 공유하므로 enemyId 우선 조회 후 baseSlug로 폴백할 때 사용
 */
export const ENEMY_BASE_SLUGS = {
  // EnemyDB IDs (22종)
  COAL_MOLE: 'grabbit',
  RUSTY_SOLDIER: 'taprabbit',
  WASP_SWARM: 'porabbit',
  OFFSEASON_ZENA: 'jena',
  NUN_NAEL: 'nael',
  WATER_BABA: 'baba',
  SNOW_UME: 'ume',
  ELITE_SEASON_ZENA: 'jena',
  ELITE_MIRROR_KNIGHT: 'winterknight',
  ELITE_ZOMBIE_NANA: 'nana',
  ELITE_TORPEDO_BABA: 'baba',
  BOSS_JURI: 'juri',
  BOSS_SANTO: 'santo',
  NINJA_L: 'ninja_l',
  TURTLE_SHAMI: 'shami',
  RABBIT_DANCER: 'dancer',
  BOSS_JEANNE: 'jeanne',
  BOSS_SIHYANG: 'witchrabbit',
  BOSS_ARCHANGEL_NAEL: 'nael',
  DREAM_BOSS_MAFIA_MOLE: 'grabbit',
  DREAM_BOSS_WEALTH_GLORY: 'witchrabbit',
  DREAM_BOSS_DEUS_EX_MACHINA: 'taprabbit',
  // 스토리 등 enemyId 미지정 시 캐릭터명 폴백용
  '토끼기사': 'knight',
  '석궁병 제나': 'jena',
  '비시즌 석궁병 제나': 'jena',
  '시즌 제나': 'jena',
  '굴토끼': 'grabbit',
  '토끼굴의 마피아': 'grabbit',
  '태엽토끼': 'taprabbit',
  '데우스 엑스 마키나': 'taprabbit',
  '독니토끼': 'porabbit',
  '설산의 기사': 'winterknight',
  '토끼마녀 시향': 'witchrabbit',
  '부귀영화': 'witchrabbit',
  '두더지파 보스 주리': 'juri',
  '탈영병 산토': 'santo',
  '토끼수녀 나엘': 'nael',
  '대천사토끼 나엘': 'nael',
  '물토끼 바바': 'baba',
  '어뢰 바바': 'baba',
  '눈토끼 우메': 'ume',
  '토끼닌자 엘': 'ninja_l',
  '토끼거북 샤미': 'shami',
  '토끼무희': 'dancer',
  '무당왕 쟌느': 'jeanne',
  '좀비토끼 나나': 'nana'
};

/**
 * 적 4상태(standing / attack / hit / guard) 일러스트 매니페스트
 * - 16종 전체 적 슬러그(22종 EnemyDB 100% 커버)를 1줄 배열에서 자동 등록
 * - 미등록 상태/적은 자동으로 standing 폴백(isFallback: true)으로 동작합니다.
 */
export const ENEMY_FOUR_STATE_SLUGS = [
  'baba', 'dancer', 'grabbit', 'jeanne', 'jena', 'juri', 'nael', 'nana',
  'ninja_l', 'porabbit', 'santo', 'shami', 'taprabbit', 'ume', 'winterknight', 'witchrabbit'
];

export const ENEMY_STATE_ASSETS = Object.fromEntries(
  ENEMY_FOUR_STATE_SLUGS.map((slug) => [
    slug,
    {
      standing: `./assets/enemies/${slug}/standing.webp`,
      attack: `./assets/enemies/${slug}/attack.webp`,
      hit: `./assets/enemies/${slug}/hit.webp`,
      guard: `./assets/enemies/${slug}/guard.webp`
    }
  ])
);

/**
 * 주인공(플레이어) 4상태 에셋 예약 슬롯 (적 폴더와 분리 보관 — 추후 VN/컷인/리액션 확장용)
 */
export const PLAYER_STATE_ASSETS = {
  knight: {
    standing: './assets/player/knight/standing.webp',
    attack: './assets/player/knight/attack.webp',
    hit: './assets/player/knight/hit.webp',
    guard: './assets/player/knight/guard.webp'
  }
};

/**
 * 7단계 B안: 5종 아키타입(체급·전투 성향) CSS 변수 기반 모션 프리셋
 * - 공용 4박자 키프레임(styles/povCombat.css)을 유지한 채 CSS 변수만 치환하여
 *   povFrame(--pov-offset-x/y, --pov-scale)과 충돌 없이 가산/승산 합성됨
 */
export const MOTION_PROFILES = {
  // 1) 정면 펀치 근접형 (표준 · 기존 나나 기준)
  brawler: {
    durScale: 1.0,
    vars: {
      '--atk-pre-x': '0%', '--atk-pre-y': '-1.8%', '--atk-pre-scale': '0.94',
      '--atk-peak-x': '0%', '--atk-peak-y': '5.2%', '--atk-peak-scale': '1.24', '--atk-peak-bright': '1.16',
      '--atk-hold-x': '0%', '--atk-hold-y': '3.6%', '--atk-hold-scale': '1.18',
      '--atk-pre-tilt-x': '5deg', '--atk-pre-tilt-z': '-2.4deg',
      '--atk-tilt-x': '-9deg', '--atk-tilt-z': '2.8deg',
      '--hit-x': '13px', '--hit-x-peak': '10px', '--hit-rebound-x': '5px',
      '--hit-y': '-2.2%', '--hit-y-peak': '-2.8%',
      '--hit-scale-0': '0.90', '--hit-scale': '0.88',
      '--hit-tilt-x': '14deg', '--hit-tilt-z': '7.5deg',
      '--guard-y': '-1.2%', '--guard-scale': '0.935',
      '--guard-tilt-x': '6deg', '--guard-tilt-z': '-2.2deg'
    }
  },
  // 2) 중갑·장병기·탱커형 (묵직한 템포 · 대형 무기 잘림 방지 · 저반동)
  heavy: {
    durScale: 1.12,
    vars: {
      '--atk-pre-x': '0%', '--atk-pre-y': '-1.0%', '--atk-pre-scale': '0.96',
      '--atk-peak-x': '0%', '--atk-peak-y': '2.6%', '--atk-peak-scale': '1.13', '--atk-peak-bright': '1.13',
      '--atk-hold-x': '0%', '--atk-hold-y': '1.8%', '--atk-hold-scale': '1.09',
      '--atk-pre-tilt-x': '3deg', '--atk-pre-tilt-z': '-1.5deg',
      '--atk-tilt-x': '-5deg', '--atk-tilt-z': '1.8deg',
      '--hit-x': '8px', '--hit-x-peak': '6px', '--hit-rebound-x': '3px',
      '--hit-y': '-1.2%', '--hit-y-peak': '-1.5%',
      '--hit-scale-0': '0.945', '--hit-scale': '0.93',
      '--hit-tilt-x': '8deg', '--hit-tilt-z': '4.2deg',
      '--guard-y': '-0.6%', '--guard-scale': '0.96',
      '--guard-tilt-x': '3.5deg', '--guard-tilt-z': '-1.2deg'
    }
  },
  // 3) 경량·민첩 암살/무희형 (빠른 템포 · 횡스윙 · 경쾌하고 큰 틸트)
  agile: {
    durScale: 0.84,
    vars: {
      '--atk-pre-x': '-3%', '--atk-pre-y': '-1.2%', '--atk-pre-scale': '0.95',
      '--atk-peak-x': '4%', '--atk-peak-y': '3.4%', '--atk-peak-scale': '1.19', '--atk-peak-bright': '1.15',
      '--atk-hold-x': '2%', '--atk-hold-y': '2.2%', '--atk-hold-scale': '1.13',
      '--atk-pre-tilt-x': '4deg', '--atk-pre-tilt-z': '-3.4deg',
      '--atk-tilt-x': '-7deg', '--atk-tilt-z': '3.8deg',
      '--hit-x': '15px', '--hit-x-peak': '12px', '--hit-rebound-x': '6px',
      '--hit-y': '-2.4%', '--hit-y-peak': '-3.1%',
      '--hit-scale-0': '0.885', '--hit-scale': '0.86',
      '--hit-tilt-x': '15deg', '--hit-tilt-z': '8.5deg',
      '--guard-y': '-1.4%', '--guard-scale': '0.92',
      '--guard-tilt-x': '7deg', '--guard-tilt-z': '-2.6deg'
    }
  },
  // 4) 원거리 석궁 사격 킥백형 (3B: 조준 → 발사 순간 뒤로 톡 튀는 반동 킥백)
  ranged: {
    durScale: 0.94,
    vars: {
      '--atk-pre-x': '0%', '--atk-pre-y': '0.4%', '--atk-pre-scale': '1.04',
      '--atk-peak-x': '0%', '--atk-peak-y': '-1.6%', '--atk-peak-scale': '0.96', '--atk-peak-bright': '1.18',
      '--atk-hold-x': '0%', '--atk-hold-y': '-0.9%', '--atk-hold-scale': '0.985',
      '--atk-pre-tilt-x': '-3deg', '--atk-pre-tilt-z': '0.8deg',
      '--atk-tilt-x': '7deg', '--atk-tilt-z': '-1.6deg',
      '--hit-x': '13px', '--hit-x-peak': '10px', '--hit-rebound-x': '5px',
      '--hit-y': '-2.0%', '--hit-y-peak': '-2.6%',
      '--hit-scale-0': '0.905', '--hit-scale': '0.89',
      '--hit-tilt-x': '14deg', '--hit-tilt-z': '7.2deg',
      '--guard-y': '-1.0%', '--guard-scale': '0.94',
      '--guard-tilt-x': '5deg', '--guard-tilt-z': '-1.8deg'
    }
  },
  // 5) 마도서·성서·주술 부유 시전형 (3B: 근접 돌진 없이 우아한 상승 부유 시전)
  mystic: {
    durScale: 0.98,
    vars: {
      '--atk-pre-x': '0%', '--atk-pre-y': '0.2%', '--atk-pre-scale': '0.99',
      '--atk-peak-x': '0%', '--atk-peak-y': '-2.2%', '--atk-peak-scale': '1.09', '--atk-peak-bright': '1.22',
      '--atk-hold-x': '0%', '--atk-hold-y': '-1.4%', '--atk-hold-scale': '1.06',
      '--atk-pre-tilt-x': '2deg', '--atk-pre-tilt-z': '-0.8deg',
      '--atk-tilt-x': '-4deg', '--atk-tilt-z': '1.2deg',
      '--hit-x': '11px', '--hit-x-peak': '9px', '--hit-rebound-x': '4px',
      '--hit-y': '-1.8%', '--hit-y-peak': '-2.3%',
      '--hit-scale-0': '0.915', '--hit-scale': '0.90',
      '--hit-tilt-x': '11deg', '--hit-tilt-z': '6.0deg',
      '--guard-y': '-1.0%', '--guard-scale': '0.94',
      '--guard-tilt-x': '5deg', '--guard-tilt-z': '-1.6deg'
    }
  }
};

// 슬러그별 기본 모션 아키타입 매핑 (16종 전체 적 커버)
export const ENEMY_MOTION_PROFILES = {
  nana: 'brawler',
  baba: 'brawler',
  grabbit: 'brawler',
  juri: 'brawler',
  porabbit: 'brawler',
  santo: 'brawler',
  ume: 'brawler',
  winterknight: 'heavy',
  shami: 'heavy',
  taprabbit: 'heavy',
  ninja_l: 'agile',
  dancer: 'agile',
  jena: 'ranged',
  nael: 'mystic',
  jeanne: 'mystic',
  witchrabbit: 'mystic'
};

// 캐릭터별 개별 CSS 변수 미세 오버라이드 (B안 기반 단계적 커스텀 확장 슬롯)
export const ENEMY_MOTION_OVERRIDES = {
  // 설산의 기사: 좌하단으로 창을 당겼다가 우상단 사선으로 찌르며 얼음 창끝과 얼굴 동시 부각
  winterknight: {
    vars: {
      '--atk-pre-x': '-6%', '--atk-pre-y': '3.2%', '--atk-pre-scale': '0.96',
      '--atk-peak-x': '5%', '--atk-peak-y': '-1.4%', '--atk-peak-scale': '1.14',
      '--atk-hold-x': '3%', '--atk-hold-y': '-0.6%', '--atk-hold-scale': '1.10',
      '--atk-pre-tilt-x': '4deg', '--atk-pre-tilt-z': '-3.2deg',
      '--atk-tilt-x': '-6deg', '--atk-tilt-z': '3.4deg'
    }
  },
  // 토끼닌자 엘: 좌→우 날카로운 쿠나이 급습
  ninja_l: {
    durScale: 0.82,
    vars: {
      '--atk-pre-x': '-4.5%', '--atk-pre-y': '-1.0%',
      '--atk-peak-x': '5%', '--atk-peak-y': '3.6%',
      '--atk-hold-x': '2.5%', '--atk-hold-y': '2.2%'
    }
  },
  // 토끼무희: 우→좌 우아한 부채 스윙
  dancer: {
    durScale: 0.88,
    vars: {
      '--atk-pre-x': '4%', '--atk-pre-y': '-1.2%', '--atk-pre-tilt-z': '3.2deg',
      '--atk-peak-x': '-4%', '--atk-peak-y': '2.6%', '--atk-peak-scale': '1.15', '--atk-tilt-z': '-3.6deg',
      '--atk-hold-x': '-2%', '--atk-hold-y': '1.6%', '--atk-hold-scale': '1.10'
    }
  },
  // 탈영병 산토 / 눈토끼 우메: 근접 펀치이되 보스·체급에 맞춰 피격 넉백만 묵직하게 축소
  santo: {
    durScale: 1.04,
    vars: { '--hit-x': '10px', '--hit-x-peak': '8px', '--hit-scale': '0.91', '--hit-tilt-x': '10deg', '--hit-tilt-z': '5.2deg' }
  },
  ume: {
    vars: { '--hit-x': '10px', '--hit-x-peak': '8px', '--hit-scale': '0.91', '--hit-tilt-x': '10.5deg', '--hit-tilt-z': '5.5deg' }
  },
  // 독니토끼: 살짝 빠른 근접 연타 템포
  porabbit: {
    durScale: 0.90
  }
};

/**
 * 카드 일러스트 매니페스트 (cardId -> 경로 문자열 또는 { src, focalX, focalY, zoom })
 * ──────────────────────────────────────────────────────────────────────────────
 * [에셋 추가 / 교체 방법]
 * 1) 이미지 파일을 ./assets/cards/{카드ID3자리}.png (또는 .webp) 로 저장
 *    (카드 ID는 도감/카드 좌하단 #001, #002, #008 ... 번호와 동일)
 * 2) 아래 CARD_ART_ASSETS 객체에 1줄 등록하면 즉시 카드 일러스트로 자동 표시됩니다.
 *    · 기본 등록:   '005': './assets/cards/005.png',
 *    · 크롭 조정:   '001': { src: './assets/cards/001.png', focalX: 58, focalY: 82, zoom: 1.35 },
 * 3) 이미 등록된 카드의 그림만 바꾸려면 assets/cards/{id}.png 파일을 덮어쓰기만 하면 됩니다.
 * 4) 미등록 또는 파일 로드 실패 시 기존 iconLibrary.js SVG 문장 프레임으로 자동 폴백됩니다.
 * ──────────────────────────────────────────────────────────────────────────────
 */
export const CARD_ART_ASSETS = {
  '001': { src: './assets/cards/001.webp', focalX: 60, focalY: 86, zoom: 1.55 }, // 연속 때리기 (하단 검격 액션 중심 크롭)
  '002': { src: './assets/cards/002.webp', focalX: 44, focalY: 28, zoom: 1.04 }, // 토끼의 투지 (귀·눈·발도 자세)
  '003': { src: './assets/cards/003.webp', focalX: 50, focalY: 34, zoom: 1.15 }, // 저주 (의자에 앉은 마녀)
  '004': { src: './assets/cards/004.webp', focalX: 48, focalY: 36, zoom: 1.12 }, // 강제정산 (하찮다는 듯한 클로징)
  '005': { src: './assets/cards/005.webp', focalX: 54, focalY: 38, zoom: 1.12 }, // 출혈 (단검 든 마피아 주리)
  '006': { src: './assets/cards/006.webp', focalX: 50, focalY: 36, zoom: 1.08 }, // 보존계약 (계약서와 만년필 주리)
  '007': { src: './assets/cards/007.webp', focalX: 52, focalY: 42, zoom: 1.06 }, // 반격 (웃으면서 때리는 우메)
  '008': { src: './assets/cards/008.webp', focalX: 52, focalY: 34, zoom: 1.04 }, // 토끼기사의 지혜 (반짝임 손짓)
  '009': { src: './assets/cards/009.webp', focalX: 44, focalY: 32, zoom: 1.04 }, // 숭고 (눈 감고 기도)
  '010': { src: './assets/cards/010.webp', focalX: 50, focalY: 46, zoom: 1.12 }, // 얼음방패 (허공의 마법 얼음 방패)
  '011': { src: './assets/cards/011.webp', focalX: 46, focalY: 44, zoom: 1.04 }, // 용자의 행운 (주사위·부적 흩뿌리는 쟌느)
  '012': { src: './assets/cards/012.webp', focalX: 50, focalY: 36, zoom: 1.08 }, // 착란 (음험한 미소와 악령)
  '013': { src: './assets/cards/013.webp', focalX: 34, focalY: 48, zoom: 1.48 }, // 복수 (돌진 공격 산토)
  '014': { src: './assets/cards/014.webp', focalX: 46, focalY: 56, zoom: 1.38 }, // 독사검 (칼날 인챈트 닌자 엘)
  '015': { src: './assets/cards/015.webp', focalX: 50, focalY: 38, zoom: 1.06 }, // 공평한 카라보스 (빵 나눠주는 우메)
  '016': { src: './assets/cards/016.webp', focalX: 50, focalY: 42, zoom: 1.06 }, // 토끼굴의 기억 (불안한 굴토끼 클로징)
  '017': { src: './assets/cards/017.webp', focalX: 48, focalY: 36, zoom: 1.08 }, // 설산의 독배 (잔 높이 든 설산의 기사)
  '018': { src: './assets/cards/018.webp', focalX: 54, focalY: 52, zoom: 1.28 }, // 나팔소리 (뒤돌아보는 설산의 기사)
  '019': { src: './assets/cards/019.webp', focalX: 50, focalY: 66, zoom: 1.22 }, // 얼어붙은 바다여 (금 간 얼음바다 와이드)
  '020': { src: './assets/cards/020.webp', focalX: 56, focalY: 46, zoom: 1.04 }, // 무지몽매 (플랫 매트 클로징)
  '021': { src: './assets/cards/021.webp', focalX: 52, focalY: 40, zoom: 1.04 }, // 감각 개화 (밤하늘 뒤돌아봄)
  '022': { src: './assets/cards/022.webp', focalX: 56, focalY: 52, zoom: 1.18 }, // 토끼풀 (들풀과 꽃 길가 샤미)
  '023': { src: './assets/cards/023.webp', focalX: 50, focalY: 48, zoom: 1.38 }, // 스텝 밟기 (역동적 회전 바람 스텝)
  '024': { src: './assets/cards/024.webp', focalX: 50, focalY: 38, zoom: 1.12 }, // 끼토산 (꼭두각시 태엽토끼)
  '025': { src: './assets/cards/025.webp', focalX: 50, focalY: 46, zoom: 1.06 }, // 토끼남작의 이빨 (깨무는 좀비토끼 클로징)
  '026': { src: './assets/cards/026.webp', focalX: 48, focalY: 42, zoom: 1.06 }, // 실명 (연막탄 던지는 독니토끼)
  '027': { src: './assets/cards/027.webp', focalX: 70, focalY: 46, zoom: 1.50 }, // 전화위복 (풀숲 정비 산토)
  '028': { src: './assets/cards/028.webp', focalX: 30, focalY: 56, zoom: 1.15 }, // 토끼시종의 부름 (빈 들판 뒷모습)
  '029': { src: './assets/cards/029.webp', focalX: 54, focalY: 58, zoom: 1.08 }, // 눈사태 (쏟아지는 눈더미와 설산의 기사)
  '030': { src: './assets/cards/030.webp', focalX: 50, focalY: 60, zoom: 1.12 }, // 안개얼음성채 (얼음궁전 와이드)
  '031': { src: './assets/cards/031.webp', focalX: 52, focalY: 42, zoom: 1.06 }, // 굴절 (마도서와 기하학 마법)
  '032': { src: './assets/cards/032.webp', focalX: 50, focalY: 52, zoom: 1.15 }, // 참을성 없는 설리반 (질린 겨울기사와 그림자들)
  '033': { src: './assets/cards/033.webp', focalX: 48, focalY: 42, zoom: 1.32 }, // 산토끼습격 (풀숲 돌진 산토)
  '034': { src: './assets/cards/034.webp', focalX: 52, focalY: 44, zoom: 1.14 }, // 체온교환 (입김 부는 우메)
  '035': { src: './assets/cards/035.webp', focalX: 38, focalY: 40, zoom: 1.08 }, // 토끼제독의 모자 (해상 갑판 바바)
  '036': { src: './assets/cards/036.webp', focalX: 50, focalY: 44, zoom: 1.04 }, // 환영모자 (마녀모자 클로징)
  '037': { src: './assets/cards/037.webp', focalX: 50, focalY: 32, zoom: 1.18 }, // 살랑거리는 토끼귀 (귀 강조 클로징)
  '038': { src: './assets/cards/038.webp', focalX: 50, focalY: 50, zoom: 1.12 }, // 버니합 (공중제비 독니토끼)
  '039': { src: './assets/cards/039.webp', focalX: 50, focalY: 32, zoom: 1.38 }, // 토끼마녀의 금고 (보물함 여는 시향)
  '040': { src: './assets/cards/040.webp', focalX: 48, focalY: 78, zoom: 1.75 }, // 희망의 기사 (여명 구름과 검 짚은 기사)
  '041': { src: './assets/cards/041.webp', focalX: 38, focalY: 45, zoom: 1.65 }, // 토끼기사의 고집불통 (측면 행진)
  '042': { src: './assets/cards/042.webp', focalX: 50, focalY: 46, zoom: 1.38 }, // 생명보험 (안경 치켜올리는 주리 클로징)
  '043': { src: './assets/cards/043.webp', focalX: 50, focalY: 22, zoom: 1.04 }, // Z O M (폐허의 좀비 나나 — 얼굴 중심 크롭)
  '044': { src: './assets/cards/044.webp', focalX: 50, focalY: 50, zoom: 1.08 }, // 신성의식 (플랫 매트 성당 기도 나엘)
  '045': { src: './assets/cards/045.webp', focalX: 68, focalY: 58, zoom: 1.52 }, // 피해망상 (구석에서 떠는 굴토끼)
  '046': { src: './assets/cards/046.webp', focalX: 48, focalY: 44, zoom: 1.08 }, // 토끼시종의 만능 꾸러미 (꾸러미 뒤적임)
  '047': { src: './assets/cards/047.webp', focalX: 48, focalY: 46, zoom: 1.25 }, // 폭풍검 (어두운 빗속의 토끼기사)
  '048': { src: './assets/cards/048.webp', focalX: 50, focalY: 46, zoom: 1.12 }, // 튜닝치아 (입 벌린 나나+파티클 클로징)
  '901': { src: './assets/cards/901.webp', focalX: 50, focalY: 40, zoom: 1.08 }  // 오류코드 (디지털 경고창과 태엽토끼)
};

/**
 * 카드 프레임 이미지 오버레이 매니페스트 (3단계 슬롯 추상화)
 * - 추후 assets/frames/{type}.webp|png 등록 시 CSS 모따기 테두리 대신 이미지 프레임 레이어로 자동 전환됩니다.
 * - 권장 제작 해상도: 208×324 (540×960 기준 표준 카드 104×162 @2x, 중앙 아트워크 영역 투명)
 * - 지원 타입 키: 'attack' | 'magic' | 'skill' | 'token'
 * 예시:
 *   attack: './assets/frames/attack.webp',
 *   magic: './assets/frames/magic.webp',
 *   token: './assets/frames/token.webp'
 */
export const CARD_FRAME_ASSETS = {};

/**
 * 캐릭터별 표시 영역 및 1인칭 POV 토끼귀 프레이밍 커스텀 오버라이드
 * - povFrame.offsetY가 클수록 일러스트가 아래로 내려가 상단 적 HP바/인텐트와 토끼귀 겹침을 방지
 */
export const CharacterVisualOverrides = {
  '토끼기사': { stageScale: [2.95, 2.95], stageOffset: [0, 0.04], povFrame: { scale: 1.21, offsetY: 20.5, anchorY: 0 } },
  '토끼기사 스탠딩': { domPosition: 'center bottom', domSize: 'contain', povFrame: { scale: 1.21, offsetY: 20.5, anchorY: 0 } },
  '석궁병 제나': { povFrame: { scale: 1.21, offsetY: 21, anchorY: 0 } },
  '비시즌 석궁병 제나': { povFrame: { scale: 1.21, offsetY: 21, anchorY: 0 } },
  '시즌 제나': { povFrame: { scale: 1.21, offsetY: 21, anchorY: 0 } },
  '굴토끼': { povFrame: { scale: 1.20, offsetY: 20.5, anchorY: 0 } },
  '태엽토끼': { povFrame: { scale: 1.21, offsetY: 21.5, anchorY: 0 } },
  '독니토끼': { povFrame: { scale: 1.21, offsetY: 20.5, anchorY: 0 } },
  '물토끼 바바': { povFrame: { scale: 1.21, offsetY: 21.5, anchorY: 0 } },
  '어뢰 바바': { povFrame: { scale: 1.22, offsetY: 21.5, anchorY: 0 } },
  '눈토끼 우메': { povFrame: { scale: 1.21, offsetY: 20.5, anchorY: 0 } },
  '토끼수녀 나엘': { povFrame: { scale: 1.22, offsetY: 21.5, anchorY: 0 } },
  '좀비토끼 나나': { povFrame: { scale: 1.21, offsetY: 20.5, anchorY: 0 } },
  '두더지파 보스 주리': { povFrame: { scale: 1.22, offsetY: 20.5, anchorY: 0 } },
  '탈영병 산토': { povFrame: { scale: 1.22, offsetY: 21.5, anchorY: 0 } },
  '토끼닌자 엘': { povFrame: { scale: 1.21, offsetY: 20.5, anchorY: 0 } },
  '토끼거북 샤미': { povFrame: { scale: 1.20, offsetY: 19.5, anchorY: 0 } },
  '토끼무희': { povFrame: { scale: 1.22, offsetY: 20.5, anchorY: 0 } },
  '설산의 기사': { stageScale: [3.1, 3.1], stageOffset: [0, 0.06], povFrame: { scale: 1.23, offsetY: 21.5, anchorY: 0 } },
  '토끼마녀 시향': { stageScale: [3.05, 3.05], stageOffset: [0, 0.06], povFrame: { scale: 1.22, offsetY: 21.5, anchorY: 0 } },
  '무당왕 쟌느': { stageScale: [3.1, 3.1], stageOffset: [0, 0.06], povFrame: { scale: 1.22, offsetY: 21.5, anchorY: 0 } },
  '대천사토끼 나엘': { stageScale: [3.15, 3.15], stageOffset: [0, 0.08], povFrame: { scale: 1.24, offsetY: 22, anchorY: 0 } },
  '토끼굴의 마피아': { stageScale: [3.15, 3.15], stageOffset: [0, 0.08], povFrame: { scale: 1.23, offsetY: 21.5, anchorY: 0 } },
  '부귀영화': { stageScale: [3.15, 3.15], stageOffset: [0, 0.08], povFrame: { scale: 1.23, offsetY: 21.5, anchorY: 0 } },
  '데우스 엑스 마키나': { stageScale: [3.2, 3.2], stageOffset: [0, 0.1], povFrame: { scale: 1.24, offsetY: 22, anchorY: 0 } }
};

export function getAssetUrl(key) {
  return SpriteMap[key] || null;
}

export function getEnemyBaseSlug(enemyId, enemyName) {
  if (enemyId && ENEMY_BASE_SLUGS[enemyId]) return ENEMY_BASE_SLUGS[enemyId];
  if (enemyName && ENEMY_BASE_SLUGS[enemyName]) return ENEMY_BASE_SLUGS[enemyName];
  return null;
}

export function getEnemyMotionProfile(enemyId = null, enemyName = '') {
  const slug = getEnemyBaseSlug(enemyId, enemyName);
  const profileName = (slug && ENEMY_MOTION_PROFILES[slug]) || 'brawler';
  const base = MOTION_PROFILES[profileName] || MOTION_PROFILES.brawler;
  const ov = (enemyId && ENEMY_MOTION_OVERRIDES[enemyId]) || (slug && ENEMY_MOTION_OVERRIDES[slug]) || null;
  return {
    slug: slug || '',
    profileName,
    durScale: ov?.durScale ?? base.durScale ?? 1.0,
    vars: {
      ...base.vars,
      ...(ov?.vars || {})
    }
  };
}

export function getPovFrame(name, enemyId = null, state = 'standing') {
  const byNameOv = name ? CharacterVisualOverrides[name] : null;
  const byIdOv = enemyId ? CharacterVisualOverrides[enemyId] : null;
  const st = String(state || 'standing');
  return {
    ...DEFAULT_POV_FRAME,
    ...(byNameOv?.povFrame || {}),
    ...(byIdOv?.povFrame || {}),
    ...(byNameOv?.statePovFrames?.[st] || {}),
    ...(byIdOv?.statePovFrames?.[st] || {})
  };
}

export function getCharacterVisual(name, side = 'player') {
  const override = CharacterVisualOverrides[name] || {};
  return {
    ...DEFAULT_VISUAL_PRESET,
    ...override,
    povFrame: {
      ...DEFAULT_POV_FRAME,
      ...(override.povFrame || {})
    },
    name,
    side,
    src: getAssetUrl(name)
  };
}

export function getAllAssetUrls() {
  return [...new Set(Object.values(SpriteMap).filter(Boolean))];
}

// 부팅 시 최소한의 코어 UI 에셋만 선로딩(90MB 일괄 선로딩 방지)
export function getCoreAssetUrls() {
  return [...new Set([SpriteMap['메인 로고'], SpriteMap['토끼기사 스탠딩']].filter(Boolean))];
}
