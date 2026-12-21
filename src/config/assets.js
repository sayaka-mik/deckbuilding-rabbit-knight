/**
 * ============================================================================
 * 캐릭터 에셋 경로 및 표시 영역 통합 설정 (src/config/assets.js)
 * - 추후 ./assets/*.png 이미지를 교체하거나 누끼(char.png 스타일)를 적용할 때
 *   이 파일만 수정하면 DOM(로고/스탠딩/폴백)과 Three.js 전투 무대에 일괄 반영됩니다.
 * ============================================================================
 */

// 기본 캐릭터 표시 프리셋 (고해상도 전신 일러스트 기준)
export const DEFAULT_VISUAL_PRESET = {
  pixelated: false,          // 고해상도 일러스트 선명 보간 (도트 사용 시에만 true)
  domPosition: 'center 18%', // DOM 초상화 영역 배경 정렬 위치
  domSize: 'contain',        // DOM 표시 크기 ('cover' | 'contain')
  stageScale: [2.85, 2.85],  // Three.js 전투 무대 위 스프라이트 기준 높이/비율
  stageOffset: [0, 0.04],    // Three.js 무대 위 미세 좌표 보정 [x, y]
  flipX: false               // 좌우 반전 여부
};

// 캐릭터명 <-> 이미지 파일 경로 매핑 사전 (기존 키 유지)
export const SpriteMap = {
  '메인 로고': './assets/logo.png',
  '토끼기사 스탠딩': './assets/the_knight.png',
  '토끼기사': './assets/knight.png',
  '석궁병 제나': './assets/jena.png',
  '굴토끼': './assets/grabbit.png',
  '태엽토끼': './assets/taprabbit.png',
  '독니토끼': './assets/porabbit.png',
  '설산의 기사': './assets/winterknight.png',
  '토끼마녀 시향': './assets/witchrabbit.png',
  '비시즌 석궁병 제나': './assets/jena.png',
  '시즌 제나': './assets/jena.png',
  '두더지파 보스 주리': './assets/juri.png',
  '탈영병 산토': './assets/santo.png',
  '토끼수녀 나엘': './assets/nael.png',
  '물토끼 바바': './assets/baba.png',
  '눈토끼 우메': './assets/ume.png',
  '토끼닌자 엘': './assets/ninja_l.png',
  '토끼거북 샤미': './assets/shami.png',
  '토끼무희': './assets/dancer.png',
  '무당왕 쟌느': './assets/jeanne.png',
  '좀비토끼 나나': './assets/nana.png',
  '어뢰 바바': './assets/baba.png',
  '대천사토끼 나엘': './assets/nael.png',
  '토끼굴의 마피아': './assets/grabbit.png',
  '부귀영화': './assets/witchrabbit.png',
  '데우스 엑스 마키나': './assets/taprabbit.png'
};

/**
 * 캐릭터별 표시 영역 커스텀 오버라이드
 */
export const CharacterVisualOverrides = {
  '토끼기사': { stageScale: [2.95, 2.95], stageOffset: [0, 0.04] },
  '토끼기사 스탠딩': { domPosition: 'center bottom', domSize: 'contain' },
  '설산의 기사': { stageScale: [3.1, 3.1], stageOffset: [0, 0.06] },
  '토끼마녀 시향': { stageScale: [3.05, 3.05], stageOffset: [0, 0.06] },
  '무당왕 쟌느': { stageScale: [3.1, 3.1], stageOffset: [0, 0.06] },
  '대천사토끼 나엘': { stageScale: [3.15, 3.15], stageOffset: [0, 0.08] },
  '토끼굴의 마피아': { stageScale: [3.15, 3.15], stageOffset: [0, 0.08] },
  '부귀영화': { stageScale: [3.15, 3.15], stageOffset: [0, 0.08] },
  '데우스 엑스 마키나': { stageScale: [3.2, 3.2], stageOffset: [0, 0.1] }
};

export function getAssetUrl(key) {
  return SpriteMap[key] || null;
}

export function getCharacterVisual(name, side = 'player') {
  const override = CharacterVisualOverrides[name] || {};
  return {
    ...DEFAULT_VISUAL_PRESET,
    ...override,
    name,
    side,
    src: getAssetUrl(name)
  };
}

export function getAllAssetUrls() {
  return [...new Set(Object.values(SpriteMap).filter(Boolean))];
}
