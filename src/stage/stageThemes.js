/**
 * ============================================================================
 * Three.js 적별 자연 필드 & 테마 설정 (src/stage/stageThemes.js)
 *
 * [적별 자연 필드 매핑 설계표]
 * - MEADOW (들판/초원)     : 석궁병 제나, 비시즌/시즌 제나, 독니토끼, 토끼무희, 토끼닌자 엘
 * - WASTELAND (황야/탄광)  : 굴토끼, 태엽토끼, 두더지파 보스 주리, 탈영병 산토, 좀비토끼 나나
 * - LAKESIDE (호수가/물가) : 물토끼 바바, 어뢰 바바, 토끼거북 샤미
 * - SNOWFIELD (설산/빙원)  : 눈토끼 우메, 설산의 기사
 * - MAGE_TOWER (마탑/제단) : 토끼마녀 시향, 무당왕 쟌느
 * - SANCTUARY (성소/회랑)  : 토끼수녀 나엘, 대천사토끼 나엘
 * - STARLIGHT (몽중몽 성좌): 토끼굴의 마피아, 부귀영화, 데우스 엑스 마키나
 * ============================================================================
 */

export const STAGE_THEMES = {
  MEADOW: {
    id: 'MEADOW',
    fieldType: 'MEADOW',
    label: '황혼의 초원 들판',
    skyTop: '#243c63',
    skyMid: '#4f6d8a',
    skyBot: '#c7956d',
    bgHex: 0x263952,
    fogHex: 0x3a4d63,
    fogDensity: 0.026,
    ambientHex: 0xaec6df,
    ambientIntensity: 1.25,
    keyHex: 0xffe0b2,
    keyIntensity: 1.9,
    rimHex: 0x8be29a,
    rimIntensity: 0.9,
    groundHex: 0x2e4d34,
    groundAccentHex: 0x4e4234,
    propHex: 0x3b693c,
    propAccentHex: 0xf4d38c,
    particleHex: 0xfff0b8,
    particleDriftY: 0.22
  },

  WASTELAND: {
    id: 'WASTELAND',
    fieldType: 'WASTELAND',
    label: '노을빛 황야와 갱도 외곽',
    skyTop: '#1d141d',
    skyMid: '#4d2b2b',
    skyBot: '#9e593d',
    bgHex: 0x26181c,
    fogHex: 0x3b2423,
    fogDensity: 0.032,
    ambientHex: 0xb08b7d,
    ambientIntensity: 1.1,
    keyHex: 0xffb782,
    keyIntensity: 1.85,
    rimHex: 0xf7768e,
    rimIntensity: 1.0,
    groundHex: 0x45352c,
    groundAccentHex: 0x332824,
    propHex: 0x57443a,
    propAccentHex: 0xd98a54,
    particleHex: 0xffb37a,
    particleDriftY: 0.16
  },

  LAKESIDE: {
    id: 'LAKESIDE',
    fieldType: 'LAKESIDE',
    label: '달빛 비치는 호수가',
    skyTop: '#0d1d33',
    skyMid: '#1c3e5e',
    skyBot: '#46748f',
    bgHex: 0x102338,
    fogHex: 0x18344f,
    fogDensity: 0.025,
    ambientHex: 0x8dbad9,
    ambientIntensity: 1.2,
    keyHex: 0xd6f0ff,
    keyIntensity: 1.75,
    rimHex: 0x6fd4ff,
    rimIntensity: 1.2,
    groundHex: 0x2a454d,
    groundAccentHex: 0x1c4a6b,
    propHex: 0x3c6958,
    propAccentHex: 0x7be0ff,
    particleHex: 0x9ef4ff,
    particleDriftY: 0.18
  },

  SNOWFIELD: {
    id: 'SNOWFIELD',
    fieldType: 'SNOWFIELD',
    label: '만년설의 설산',
    skyTop: '#102036',
    skyMid: '#27496b',
    skyBot: '#8ab4cf',
    bgHex: 0x152940,
    fogHex: 0x25425e,
    fogDensity: 0.028,
    ambientHex: 0xb9daf2,
    ambientIntensity: 1.35,
    keyHex: 0xebf8ff,
    keyIntensity: 1.9,
    rimHex: 0x7dcfff,
    rimIntensity: 1.3,
    groundHex: 0xb6cde0,
    groundAccentHex: 0x7ba1bf,
    propHex: 0x72b6de,
    propAccentHex: 0xdff6ff,
    particleHex: 0xffffff,
    particleDriftY: -0.45
  },

  MAGE_TOWER: {
    id: 'MAGE_TOWER',
    fieldType: 'MAGE_TOWER',
    label: '고대 마탑의 테라스',
    skyTop: '#0e091f',
    skyMid: '#241845',
    skyBot: '#4c2c69',
    bgHex: 0x140e28,
    fogHex: 0x1e1438,
    fogDensity: 0.03,
    ambientHex: 0x9180bf,
    ambientIntensity: 1.15,
    keyHex: 0xe6ccff,
    keyIntensity: 1.7,
    rimHex: 0xc59bff,
    rimIntensity: 1.4,
    groundHex: 0x241d38,
    groundAccentHex: 0x352954,
    propHex: 0x2e2547,
    propAccentHex: 0xc59bff,
    particleHex: 0xd9b3ff,
    particleDriftY: 0.28
  },

  SANCTUARY: {
    id: 'SANCTUARY',
    fieldType: 'SANCTUARY',
    label: '빛이 스미는 성소 회랑',
    skyTop: '#191f36',
    skyMid: '#3a466b',
    skyBot: '#8f8470',
    bgHex: 0x1d2338,
    fogHex: 0x2c344f,
    fogDensity: 0.025,
    ambientHex: 0xd4d0c7,
    ambientIntensity: 1.3,
    keyHex: 0xfff1cc,
    keyIntensity: 2.0,
    rimHex: 0xf2c16b,
    rimIntensity: 1.25,
    groundHex: 0x4d4c59,
    groundAccentHex: 0x7a7682,
    propHex: 0x8c8a96,
    propAccentHex: 0xffe49e,
    particleHex: 0xfff0ba,
    particleDriftY: 0.25
  },

  STARLIGHT: {
    id: 'STARLIGHT',
    fieldType: 'STARLIGHT',
    label: '몽중몽 별빛 성좌',
    skyTop: '#060614',
    skyMid: '#121033',
    skyBot: '#291c4a',
    bgHex: 0x09081a,
    fogHex: 0x100e29,
    fogDensity: 0.024,
    ambientHex: 0x8e86c7,
    ambientIntensity: 1.15,
    keyHex: 0xffe6ab,
    keyIntensity: 1.85,
    rimHex: 0xf2c16b,
    rimIntensity: 1.5,
    groundHex: 0x151330,
    groundAccentHex: 0x242052,
    propHex: 0x2a2459,
    propAccentHex: 0xf2c16b,
    particleHex: 0xffe8a3,
    particleDriftY: 0.24
  }
};

// 특정 적 ID / 이름 -> 자연 필드 매핑 사전
export const ENEMY_FIELD_MAP = {
  // 들판 / 초원
  OFFSEASON_ZENA: 'MEADOW',
  ELITE_SEASON_ZENA: 'MEADOW',
  WASP_SWARM: 'MEADOW',
  NINJA_L: 'MEADOW',
  RABBIT_DANCER: 'MEADOW',
  // 황야 / 갱도 외곽
  COAL_MOLE: 'WASTELAND',
  RUSTY_SOLDIER: 'WASTELAND',
  BOSS_JURI: 'WASTELAND',
  BOSS_SANTO: 'WASTELAND',
  ELITE_ZOMBIE_NANA: 'WASTELAND',
  // 호수가
  WATER_BABA: 'LAKESIDE',
  ELITE_TORPEDO_BABA: 'LAKESIDE',
  TURTLE_SHAMI: 'LAKESIDE',
  // 설산
  SNOW_UME: 'SNOWFIELD',
  ELITE_MIRROR_KNIGHT: 'SNOWFIELD',
  // 마탑 / 주술 제단
  BOSS_SIHYANG: 'MAGE_TOWER',
  BOSS_JEANNE: 'MAGE_TOWER',
  // 성소
  NUN_NAEL: 'SANCTUARY',
  BOSS_ARCHANGEL_NAEL: 'SANCTUARY',
  // 몽중몽 성좌
  DREAM_BOSS_MAFIA_MOLE: 'STARLIGHT',
  DREAM_BOSS_WEALTH_GLORY: 'STARLIGHT',
  DREAM_BOSS_DEUS_EX_MACHINA: 'STARLIGHT'
};

// 스토리 모드 등 enemyId가 없을 때 캐릭터명으로 필드 결정
const ENEMY_NAME_FIELD_MAP = {
  '석궁병 제나': 'MEADOW',
  '굴토끼': 'WASTELAND',
  '토끼마녀 시향': 'MAGE_TOWER',
  '설산의 기사': 'SNOWFIELD',
  '눈토끼 우메': 'SNOWFIELD',
  '물토끼 바바': 'LAKESIDE',
  '토끼수녀 나엘': 'SANCTUARY',
  '대천사토끼 나엘': 'SANCTUARY',
  '두더지파 보스 주리': 'WASTELAND',
  '탈영병 산토': 'WASTELAND',
  '무당왕 쟌느': 'MAGE_TOWER'
};

/**
 * 전투 진입 컨텍스트(적 ID/이름/층수/보스 여부)에 따라 자연 필드 테마 반환
 */
export function resolveStageTheme(ctx = {}) {
  let fieldKey = null;

  if (ctx.enemyId && ENEMY_FIELD_MAP[ctx.enemyId]) {
    fieldKey = ENEMY_FIELD_MAP[ctx.enemyId];
  } else if (ctx.enemyName && ENEMY_NAME_FIELD_MAP[ctx.enemyName]) {
    fieldKey = ENEMY_NAME_FIELD_MAP[ctx.enemyName];
  } else if (ctx.isDream || ctx.isDreamBoss || (ctx.floor && ctx.floor > 50)) {
    fieldKey = 'STARLIGHT';
  } else {
    const floor = Number(ctx.floor) || 1;
    if (floor <= 10) fieldKey = 'WASTELAND';
    else if (floor <= 20) fieldKey = 'SNOWFIELD';
    else if (floor <= 30) fieldKey = 'MAGE_TOWER';
    else if (floor <= 40) fieldKey = 'MEADOW';
    else fieldKey = 'SANCTUARY';
  }

  const base = STAGE_THEMES[fieldKey] || STAGE_THEMES.MEADOW;

  if (ctx.isDreamBoss) {
    return { ...base, rimIntensity: base.rimIntensity + 0.35 };
  }
  if (ctx.isBoss) {
    return { ...base, rimIntensity: base.rimIntensity + 0.25 };
  }
  return { ...base };
}
