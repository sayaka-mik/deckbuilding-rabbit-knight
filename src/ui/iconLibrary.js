/**
 * ============================================================================
 * 비겹침 SVG 기하학 · 픽셀 도트 아이콘 라이브러리 (src/ui/iconLibrary.js)
 * - 49종 카드 전부에 서로 겹치지 않는 고유 SVG 엠블럼(24×24 viewBox) 매핑
 * - 버프/디버프/의념/특성/유물/갈림길 노드용 기하학 SVG 아이콘 제공
 * - 원본 게임 DB는 일절 수정하지 않고 ID 기반 표시 전용으로만 참조
 * ============================================================================
 */

function svgWrap(inner, color = 'currentColor', size = 28) {
  return `<svg class="geo-icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

/**
 * 49종 카드별 100% 고유 비겹침 SVG 아이콘 정의 (001~048 + 901)
 */
const CARD_SVG_PATHS = {
  // 001 연속 때리기 — 교차 이중 참격선
  '001': '<path d="M4 19L19 4"/><path d="M9 20L20 9"/><path d="M5 12L8 15"/><path d="M12 5L15 8"/>',
  // 002 토끼의 투지 — 상승하는 3단 기세 쐐기
  '002': '<path d="M5 17l7-6 7 6"/><path d="M7 11l5-5 5 5"/><circle cx="12" cy="19" r="1.5" fill="currentColor"/>',
  // 003 저주 — 역삼각 주술 눈동자
  '003': '<polygon points="12,21 3,6 21,6"/><circle cx="12" cy="11" r="2.2"/><path d="M8 11h8"/>',
  // 004 강제정산 — 저울과 수직 단죄선
  '004': '<path d="M12 3v18"/><path d="M4 8h16"/><path d="M4 8l2 5h-4z" fill="currentColor" opacity="0.25"/><path d="M20 8l2 5h-4z" fill="currentColor" opacity="0.25"/><path d="M8 21h8"/>',
  // 005 출혈 — 날카로운 3연 핏방울 결정
  '005': '<path d="M12 3c3 5 5 8 5 11a5 5 0 0 1-10 0c0-3 2-6 5-11z" fill="currentColor" opacity="0.22"/><path d="M12 8v7"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/>',
  // 006 보존계약 — 봉인된 두루마리 링
  '006': '<rect x="5" y="4" width="14" height="16" rx="2"/><circle cx="12" cy="12" r="3.2"/><path d="M8 8h8M8 16h8"/>',
  // 007 반격 — 사방 가시 방어 결정
  '007': '<polygon points="12,2 15,9 22,12 15,15 12,22 9,15 2,12 9,9" fill="currentColor" opacity="0.18"/><circle cx="12" cy="12" r="2"/>',
  // 008 토끼기사의 지혜 — 왕관 + 수직 기사검
  '008': '<path d="M4 9l3 4 5-6 5 6 3-4v8H4z" fill="currentColor" opacity="0.2"/><path d="M12 2v19"/><path d="M9 19h6"/>',
  // 009 숭고 — 이중 팔각 성광
  '009': '<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  // 010 얼음방패 — 육각 결정 방패
  '010': '<polygon points="12,2 20,6.5 20,14.5 12,22 4,14.5 4,6.5" fill="currentColor" opacity="0.18"/><path d="M12 6v12M7 9l10 6M17 9L7 15"/>',
  // 011 용자의 행운 — 4면 주사위 별빛
  '011': '<rect x="4" y="4" width="16" height="16" rx="3" transform="rotate(45 12 12)"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/><circle cx="12" cy="16.5" r="1" fill="currentColor"/>',
  // 012 착란 — 어긋난 이중 나선
  '012': '<circle cx="10" cy="12" r="5"/><circle cx="14" cy="12" r="5" stroke-dasharray="2.5 2"/><path d="M12 4v16"/>',
  // 013 복수 — 갈라진 심장 마름모
  '013': '<polygon points="12,3 21,12 12,21 3,12" fill="currentColor" opacity="0.2"/><path d="M12 3l-2 6 4 3-3 9"/>',
  // 014 독사검 — 물결 칼날 + 맹독 방울
  '014': '<path d="M5 19l4-4c2-2 1-4 3-6l6-5"/><path d="M15 4h4v4"/><circle cx="17" cy="16" r="2.2" fill="currentColor" opacity="0.35"/>',
  // 015 공평한 카라보스 — 맞물린 교환 화살표 육각형
  '015': '<path d="M5 9h14l-3-3"/><path d="M19 15H5l3 3"/><circle cx="12" cy="12" r="2"/>',
  // 016 토끼굴의 기억 — 동심 아치 굴 입구
  '016': '<path d="M4 20V11a8 8 0 0 1 16 0v9"/><path d="M8 20v-7a4 4 0 0 1 8 0v7"/><path d="M3 20h18"/>',
  // 017 설산의 독배 — 서리 성배
  '017': '<path d="M6 4h12l-2 8a4 4 0 0 1-8 0L6 4z" fill="currentColor" opacity="0.22"/><path d="M12 15v5M8 20h8"/><path d="M9 8h6"/>',
  // 018 나팔소리 — 기하학 뿔나팔 + 음파 호
  '018': '<polygon points="4,13 15,7 15,17" fill="currentColor" opacity="0.2"/><path d="M18 9a4 4 0 0 1 0 6"/><path d="M20.5 7a7 7 0 0 1 0 10"/>',
  // 019 얼어붙은 바다여 — 파도 + 수평 빙하 절단선
  '019': '<path d="M2 15c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M2 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><polygon points="12,3 17,11 7,11" fill="currentColor" opacity="0.25"/>',
  // 020 무지몽매 — 사슬 봉인 X 프레임
  '020': '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 4l16 16M20 4L4 20"/>',
  // 021 감각 개화 — 6엽 기하학 꽃눈
  '021': '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><circle cx="12" cy="12" r="3.5" fill="currentColor" opacity="0.25"/>',
  // 022 토끼풀 — 3잎 클로버 기하학
  '022': '<circle cx="12" cy="7.5" r="3.2" fill="currentColor" opacity="0.22"/><circle cx="8" cy="13" r="3.2" fill="currentColor" opacity="0.22"/><circle cx="16" cy="13" r="3.2" fill="currentColor" opacity="0.22"/><path d="M12 14v7"/>',
  // 023 스텝 밟기 — 경쾌한 이중 도약 아크
  '023': '<path d="M4 17c3-7 6-7 9 0"/><path d="M11 17c3-9 6-9 9 0"/><path d="M17 13l3 4-4 1"/>',
  // 024 끼토산 — 회귀 순환 화살표 + 묘비 마름모
  '024': '<path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19 4v4h-4"/><polygon points="12,9 15,12 12,15 9,12" fill="currentColor" opacity="0.35"/>',
  // 025 토끼남작의 이빨 — 상하 송곳니 바이트
  '025': '<path d="M4 7l3 5 3-5 2 4 2-4 3 5 3-5"/><path d="M4 17l3-5 3 5 2-4 2 4 3-5 3 5"/>',
  // 026 실명 — 사선으로 가려진 눈
  '026': '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.2"/><path d="M4 20L20 4"/>',
  // 027 전화위복 — 태극형 반전 화살표 방패
  '027': '<path d="M12 3a9 9 0 0 1 9 9h-4"/><path d="M12 21a9 9 0 0 1-9-9h4"/><polygon points="12,8 16,12 12,16 8,12" fill="currentColor" opacity="0.25"/>',
  // 028 토끼시종의 부름 — 울리는 종과 소환 광선
  '028': '<path d="M7 16V10a5 5 0 0 1 10 0v6l2 2H5l2-2z" fill="currentColor" opacity="0.2"/><path d="M10 20a2 2 0 0 0 4 0"/><path d="M12 2v3"/>',
  // 029 눈사태 — 기울어진 설산 봉우리와 낙석 삼각형
  '029': '<polygon points="3,19 10,5 17,19" fill="currentColor" opacity="0.2"/><polygon points="12,19 17,9 22,19"/><circle cx="19" cy="6" r="1.6" fill="currentColor"/>',
  // 030 안개얼음성채 — 성벽 흉벽과 결계 돔
  '030': '<path d="M4 20V9h3v3h3V9h4v3h3V9h3v11z" fill="currentColor" opacity="0.22"/><path d="M3 8a10 10 0 0 1 18 0" stroke-dasharray="3 2"/>',
  // 031 굴절 — 프리즘 삼각형과 굴절 광선
  '031': '<polygon points="12,4 20,19 4,19" fill="currentColor" opacity="0.18"/><path d="M2 11l7 2M15 11l7-3M16 14l6 2"/>',
  // 032 참을성 없는 설리반 — 째깍 폭발 모래시계
  '032': '<path d="M6 3h12M6 21h12"/><path d="M7 3l5 9-5 9M17 3l-5 9 5 9"/><path d="M3 12h3M18 12h3"/>',
  // 033 산토끼습격 — 톱니 산등성이와 급강하 화살표
  '033': '<path d="M3 18l5-8 4 5 5-9 4 12"/><path d="M16 4l4 2-2 4"/>',
  // 034 체온교환 — 교차하는 이중 다이아몬드 파동
  '034': '<polygon points="8,5 13,12 8,19 3,12" fill="currentColor" opacity="0.2"/><polygon points="16,5 21,12 16,19 11,12"/>',
  // 035 토끼제독의 모자 — 제독 이각모 + 3성
  '035': '<path d="M3 15c3-6 15-6 18 0l-2 3H5l-2-3z" fill="currentColor" opacity="0.22"/><circle cx="12" cy="11" r="1.4" fill="currentColor"/><circle cx="8" cy="13" r="1" fill="currentColor"/><circle cx="16" cy="13" r="1" fill="currentColor"/>',
  // 036 환영모자 — 마술사 실크햇 + 토끼귀 실루엣
  '036': '<path d="M4 18h16"/><rect x="7" y="10" width="10" height="8" fill="currentColor" opacity="0.22"/><path d="M9 10L7 3l3 4M15 10l2-7-3 4"/>',
  // 037 살랑거리는 토끼귀 — 쌍 토끼귀 실루엣 + 방어 파장
  '037': '<path d="M9 18c-2-5-3-12-1-14s4 4 4 10"/><path d="M15 18c2-5 3-12 1-14s-4 4-4 10"/><path d="M6 20h12"/>',
  // 038 버니합 — 3단 탄성 바운스 궤적
  '038': '<path d="M3 18c2-8 5-8 6 0s4-11 6 0 4-13 6 0"/><circle cx="20" cy="6" r="2" fill="currentColor"/>',
  // 039 토끼마녀의 금고 — 원형 다이얼 금고 문
  '039': '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="4.5"/><path d="M12 7.5v9M7.5 12h9"/>',
  // 040 희망의 기사 — 빛나는 십자 성검과 날개 호
  '040': '<path d="M12 2v20M6 8h12"/><path d="M3 13c3-2 6-1 9 2 3-3 6-4 9-2"/><circle cx="12" cy="8" r="2" fill="currentColor"/>',
  // 041 토끼기사의 고집불통 — 망치와 굳건한 사각 석판
  '041': '<rect x="5" y="13" width="14" height="7" rx="1" fill="currentColor" opacity="0.22"/><path d="M8 5h8v4H8z"/><path d="M12 9v4"/>',
  // 042 생명보험 — 십자 하트 방패
  '042': '<path d="M12 21s-7-4.5-7-11V5l7-2 7 2v5c0 6.5-7 11-7 11z" fill="currentColor" opacity="0.18"/><path d="M12 8v6M9 11h6"/>',
  // 043 Z O M — 픽셀 도트 해골/묘비 룬
  '043': '<rect x="6" y="4" width="12" height="11" rx="4" fill="currentColor" opacity="0.2"/><rect x="8.5" y="8" width="2" height="2" fill="currentColor"/><rect x="13.5" y="8" width="2" height="2" fill="currentColor"/><path d="M9 15v5M12 15v5M15 15v5"/>',
  // 044 신성의식 — 성배 광륜 삼중 링
  '044': '<circle cx="12" cy="12" r="9"/><polygon points="12,4 19,16 5,16" fill="currentColor" opacity="0.18"/><polygon points="12,20 19,8 5,8"/>',
  // 045 피해망상 — 안쪽으로 향한 4방향 가시 화살표
  '045': '<path d="M3 3l6 6M21 3l-6 6M3 21l6-6M21 21l-6-6"/><circle cx="12" cy="12" r="3" fill="currentColor" opacity="0.3"/>',
  // 046 토끼시종의 만능 꾸러미 — 묶인 보따리 육각 팩
  '046': '<polygon points="12,6 19,10 17,20 7,20 5,10" fill="currentColor" opacity="0.2"/><path d="M9 3l3 3 3-3"/><path d="M8 13h8"/>',
  // 047 폭풍검 — 번개 검날 + 회오리 링
  '047': '<path d="M14 2L6 13h5l-2 9 9-12h-5l1-8z" fill="currentColor" opacity="0.28"/><path d="M3 18c4 2 14 2 18 0"/>',
  // 048 튜닝치아 — 톱니 기어 + 송곳니 결정
  '048': '<circle cx="12" cy="12" r="5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><polygon points="10,10 12,16 14,10" fill="currentColor"/>',
  // 901 오류코드 — 깨진 픽셀 글리치 매트릭스
  '901': '<rect x="3" y="4" width="6" height="6" fill="currentColor" opacity="0.35"/><rect x="14" y="3" width="7" height="5"/><rect x="5" y="14" width="7" height="6"/><rect x="15" y="13" width="6" height="7" fill="currentColor" opacity="0.35"/><path d="M9 12h6"/>'
};

/**
 * 카드 고유 SVG 아이콘 반환
 */
export function getCardSvgIcon(card, size = 28) {
  const id = String(card?.id || '');
  const path = CARD_SVG_PATHS[id] || '<polygon points="12,3 21,12 12,21 3,12"/>';
  const color = card?.isToken
    ? 'var(--fx-purple)'
    : (card?.type === 'ATTACK' ? 'var(--fx-red)' : 'var(--fx-blue)');
  return svgWrap(path, color, size);
}

/**
 * 노드 / 유물 / 특성 / 버프 / 디버프 / 의념 전용 기하학 SVG 아이콘
 */
const SYMBOL_SVG_PATHS = {
  // 갈림길 노드
  NORMAL: '<path d="M5 19L19 5"/><path d="M19 19L5 5"/><path d="M15 5h4v4M5 9V5h4"/>',
  ELITE: '<polygon points="12,2 15,8 22,9 17,14 18,21 12,17.5 6,21 7,14 2,9 9,8" fill="currentColor" opacity="0.24"/>',
  CAMP: '<polygon points="12,4 21,19 3,19" fill="currentColor" opacity="0.2"/><path d="M12 11v8M9 19l3-4 3 4"/>',
  LAKE: '<circle cx="12" cy="8" r="3" fill="currentColor" opacity="0.25"/><path d="M3 15c3-2 6-2 9 0s6 2 9 0"/><path d="M5 19c2.5-1.5 5-1.5 7 0s4.5 1.5 7 0"/>',
  BOSS: '<path d="M3 8l4 5 5-7 5 7 4-5v10H3z" fill="currentColor" opacity="0.28"/><circle cx="12" cy="14" r="2"/>',
  DREAM_BOSS: '<polygon points="12,2 14.5,9.5 22,12 14.5,14.5 12,22 9.5,14.5 2,12 9.5,9.5" fill="currentColor" opacity="0.3"/><circle cx="12" cy="12" r="4"/>',
  // 카테고리 기본 문양
  BUFF: '<polygon points="12,2 20,7 20,17 12,22 4,17 4,7" fill="currentColor" opacity="0.2"/><path d="M12 7v10M7 12h10"/>',
  DEBUFF: '<polygon points="12,22 3,6 21,6" fill="currentColor" opacity="0.2"/><path d="M12 10v5"/><circle cx="12" cy="17.5" r="1" fill="currentColor"/>',
  CONTEXT: '<circle cx="12" cy="12" r="8"/><polygon points="12,6 17,12 12,18 7,12" fill="currentColor" opacity="0.28"/>',
  TRAIT: '<path d="M7 3c0 5 10 5 10 10s-10 5-10 8"/><path d="M17 3c0 5-10 5-10 10s10 5 10 8"/><path d="M8 7h8M8 17h8"/>',
  RELIC: '<polygon points="12,3 19,9 16,20 8,20 5,9" fill="currentColor" opacity="0.24"/><circle cx="12" cy="12" r="2.5"/>',
  ENEMY: '<circle cx="12" cy="12" r="8" fill="currentColor" opacity="0.16"/><path d="M8 10l2 2-2 2M16 10l-2 2 2 2M9 17h6"/>',
  // 전투 도크 덱 / 묘지 전용 기하학 SVG 아이콘
  DECK: '<rect x="5" y="4" width="11" height="14" rx="2" fill="currentColor" opacity="0.2"/><path d="M9 20h9a2 2 0 0 0 2-2V8"/><polygon points="10.5,8.5 13,11 10.5,13.5 8,11" fill="currentColor"/>',
  GRAVE: '<path d="M6 20v-9a6 6 0 0 1 12 0v9" fill="currentColor" opacity="0.2"/><path d="M4 20h16"/><polygon points="12,8 14.5,11.5 12,15 9.5,11.5" fill="currentColor" opacity="0.55"/>'
};

/**
 * 결정론적 해시 기반 기하학 서브 패턴 (유물 40종·특성 16종·상태 27종이 도감에서 각기 다른 문양을 갖도록 생성)
 */
export function getCategorySvgIcon(category, seedKey = '', size = 28) {
  const colorMap = {
    NORMAL: 'var(--accent)',
    ELITE: 'var(--fx-purple)',
    CAMP: 'var(--fx-green)',
    LAKE: 'var(--fx-blue)',
    BOSS: 'var(--fx-red)',
    DREAM_BOSS: 'var(--fx-yellow)',
    BUFF: 'var(--fx-blue)',
    DEBUFF: 'var(--fx-purple)',
    CONTEXT: 'var(--fx-yellow)',
    TRAIT: 'var(--fx-blue)',
    RELIC: 'var(--fx-yellow)',
    ENEMY: 'var(--fx-red)',
    DECK: 'var(--accent)',
    GRAVE: 'var(--fx-purple)'
  };

  const color = colorMap[category] || 'var(--accent)';
  if (!seedKey) {
    return svgWrap(SYMBOL_SVG_PATHS[category] || SYMBOL_SVG_PATHS.RELIC, color, size);
  }

  // seedKey 문자열로 결정론적 고유 기하학 문양 생성 (각 항목마다 겹치지 않는 기하학 인장)
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h = Math.abs(hash);

  const outerShapes = [
    '<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.14"/>',
    '<polygon points="12,2 21,12 12,22 3,12" fill="currentColor" opacity="0.14"/>',
    '<polygon points="12,2 20,7 20,17 12,22 4,17 4,7" fill="currentColor" opacity="0.14"/>',
    '<rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor" opacity="0.14"/>',
    '<polygon points="12,2 21,19 3,19" fill="currentColor" opacity="0.14"/>',
    '<polygon points="12,22 21,5 3,5" fill="currentColor" opacity="0.14"/>'
  ];
  const innerCores = [
    '<circle cx="12" cy="12" r="3.5"/><path d="M12 4v4M12 16v4"/>',
    '<polygon points="12,7 17,12 12,17 7,12" fill="currentColor" opacity="0.35"/>',
    '<path d="M8 8l8 8M16 8l-8 8"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
    '<path d="M12 6v12M6 12h12"/><circle cx="12" cy="12" r="4" stroke-dasharray="2 2"/>',
    '<polygon points="12,6 16.5,15 7.5,15"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
    '<rect x="9" y="9" width="6" height="6" transform="rotate(45 12 12)"/><path d="M5 12h3M16 12h3"/>',
    '<path d="M8 14c1.5-4 6.5-4 8 0"/><circle cx="12" cy="9" r="2" fill="currentColor"/>',
    '<path d="M7 9l5 6 5-6"/><path d="M7 15h10"/>'
  ];
  const cornerMarks = [
    '',
    '<circle cx="12" cy="4" r="1.2" fill="currentColor"/>',
    '<circle cx="4" cy="12" r="1.1" fill="currentColor"/><circle cx="20" cy="12" r="1.1" fill="currentColor"/>',
    '<path d="M5 5l2 2M19 5l-2 2"/>',
    '<circle cx="12" cy="20" r="1.2" fill="currentColor"/>'
  ];

  const outer = outerShapes[h % outerShapes.length];
  const inner = innerCores[(h >> 4) % innerCores.length];
  const mark = cornerMarks[(h >> 9) % cornerMarks.length];
  return svgWrap(outer + inner + mark, color, size);
}

/**
 * 출발 보급 & 전체 카드 필터용 README 조합 카테고리 매핑 (표시/필터 전용, DB 무수정)
 */
export const CARD_ARCHETYPE_GROUPS = {
  DUMP: ['008', '024', '028', '041', '046'],
  WITCH: ['003', '004', '005', '006', '012', '031', '036', '037', '038', '039', '048'],
  SNOW: ['007', '010', '013', '015', '016', '017', '018', '019', '020', '027', '029', '030', '032', '034', '045'],
  STORM: ['001', '002', '014', '025', '033', '035', '047']
};

export function getCardArchetypeKey(cardId) {
  for (const [k, list] of Object.entries(CARD_ARCHETYPE_GROUPS)) {
    if (list.includes(cardId)) return k;
  }
  return 'GENERAL';
}

/**
 * 전역 UI 시스템 이모지 대체용 다크 판타지 인라인 SVG 아이콘 사전 (리눅스/헤드리스 ☒ 깨짐 완전 제거)
 */
const UI_SVG_PATHS = {
  sword: '<path d="M14.5 3.5L20.5 9.5L9.5 20.5H3.5V14.5L14.5 3.5Z" fill="currentColor" opacity="0.22"/><path d="M12.5 5.5L18.5 11.5"/><path d="M4 20L9 15"/>',
  shield: '<path d="M12 2.5L19.5 5.5V11.8C19.5 16.5 16.2 19.9 12 21.5C7.8 19.9 4.5 16.5 4.5 11.8V5.5L12 2.5Z" fill="currentColor" opacity="0.22"/><path d="M12 6.5V16.5"/>',
  bolt: '<path d="M13 2L5 13H11.5L10.5 22L19 10.5H12.8L13 2Z" fill="currentColor" opacity="0.32"/>',
  skull: '<path d="M6 10.5A6 6 0 1 1 18 10.5C18 13.1 16.6 15.1 15 16V19H9V16C7.4 15.1 6 13.1 6 10.5Z" fill="currentColor" opacity="0.22"/><circle cx="9.5" cy="11" r="1.3" fill="currentColor"/><circle cx="14.5" cy="11" r="1.3" fill="currentColor"/><path d="M10.5 19V16.5M13.5 19V16.5"/>',
  drop: '<path d="M12 3C15.5 8 18 11.2 18 14.5A6 6 0 0 1 6 14.5C6 11.2 8.5 8 12 3Z" fill="currentColor" opacity="0.28"/>',
  heart: '<path d="M12 20.5C12 20.5 4 15.3 4 9.2A4.4 4.4 0 0 1 12 6.6A4.4 4.4 0 0 1 20 9.2C20 15.3 12 20.5 12 20.5Z" fill="currentColor" opacity="0.3"/>',
  sparkle: '<path d="M12 2.5L14.3 9.2L21 11.5L14.3 13.8L12 20.5L9.7 13.8L3 11.5L9.7 9.2L12 2.5Z" fill="currentColor" opacity="0.28"/>',
  flame: '<path d="M12.5 2.5C15.8 6 18.5 9.2 18.5 13.5A6.5 6.5 0 0 1 5.5 13.5C5.5 10.2 7.4 7.7 9.5 6C9.4 8.2 10.5 9.3 11.8 9.8C11.5 7 11.8 4.8 12.5 2.5Z" fill="currentColor" opacity="0.28"/>',
  thorn: '<polygon points="12,2.5 14.8,9.2 21.5,12 14.8,14.8 12,21.5 9.2,14.8 2.5,12 9.2,9.2" fill="currentColor" opacity="0.24"/><circle cx="12" cy="12" r="2"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6L18 18"/>',
  scroll: '<path d="M6 4H17A2 2 0 0 1 19 6V17A3 3 0 0 1 16 20H7A2 2 0 0 1 5 18V5A1 1 0 0 1 6 4Z" fill="currentColor" opacity="0.18"/><path d="M9 8.5H15M9 12H15M9 15.5H13"/>',
  menu: '<path d="M4 6.5H20M4 12H20M4 17.5H20"/>',
  speed: '<polygon points="4,6 11,12 4,18" fill="currentColor" opacity="0.3"/><polygon points="12,6 19,12 12,18" fill="currentColor" opacity="0.3"/>',
  skip: '<polygon points="4,6 12,12 4,18" fill="currentColor" opacity="0.3"/><polygon points="12,6 19,12 12,18" fill="currentColor" opacity="0.3"/><path d="M20 6V18"/>',
  fullscreen: '<path d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12V20H6.5A2.5 2.5 0 0 0 4 21V5.5Z" fill="currentColor" opacity="0.18"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12V20H17.5A2.5 2.5 0 0 1 20 21V5.5Z" fill="currentColor" opacity="0.12"/>',
  save: '<path d="M5 3.5H16.5L20 7V19.5A1 1 0 0 1 19 20.5H5A1 1 0 0 1 4 19.5V4.5A1 1 0 0 1 5 3.5Z" fill="currentColor" opacity="0.18"/><rect x="8" y="3.5" width="7" height="5"/><rect x="7.5" y="13" width="9" height="7.5"/>',
  patch: '<rect x="5" y="3.5" width="14" height="17" rx="1.5" fill="currentColor" opacity="0.16"/><path d="M8.5 8H15.5M8.5 12H15.5M8.5 16H12.5"/>',
  audioOn: '<polygon points="4,9 8.5,9 13.5,5 13.5,19 8.5,15 4,15" fill="currentColor" opacity="0.28"/><path d="M16.5 8.5A5 5 0 0 1 16.5 15.5M19 6A8.5 8.5 0 0 1 19 18"/>',
  audioOff: '<polygon points="4,9 8.5,9 13.5,5 13.5,19 8.5,15 4,15" fill="currentColor" opacity="0.22"/><path d="M16 9L21 15M21 9L16 15"/>',
  mixer: '<path d="M4 7H20M4 12H20M4 17H20"/><circle cx="9" cy="7" r="2.2" fill="currentColor"/><circle cx="15" cy="12" r="2.2" fill="currentColor"/><circle cx="11" cy="17" r="2.2" fill="currentColor"/>',
  castle: '<path d="M4 20V8H7V11H10V8H14V11H17V8H20V20H4Z" fill="currentColor" opacity="0.22"/><path d="M10 20V15A2 2 0 0 1 14 15V20"/>',
  floor: '<path d="M5 20V9L12 4L19 9V20H5Z" fill="currentColor" opacity="0.2"/><path d="M9 20V13H15V20"/>',
  deck: '<rect x="4" y="4" width="11" height="14" rx="1.5" fill="currentColor" opacity="0.22"/><path d="M9 20H18A1.5 1.5 0 0 0 19.5 18.5V8"/><polygon points="9.5,8.5 12,11 9.5,13.5 7,11" fill="currentColor"/>',
  grave: '<path d="M6 20V11A6 6 0 0 1 18 11V20" fill="currentColor" opacity="0.22"/><path d="M4 20H20"/><polygon points="12,8 14.5,11.5 12,15 9.5,11.5" fill="currentColor" opacity="0.7"/>',
  relic: '<polygon points="12,3 19,9 16,20 8,20 5,9" fill="currentColor" opacity="0.26"/><circle cx="12" cy="12" r="2.2"/>',
  trait: '<polygon points="12,2.5 20,7.5 20,16.5 12,21.5 4,16.5 4,7.5" fill="currentColor" opacity="0.22"/><circle cx="12" cy="12" r="3"/>',
  hand: '<rect x="4" y="6" width="8" height="12" rx="1.2" transform="rotate(-10 8 12)" fill="currentColor" opacity="0.22"/><rect x="11" y="5" width="8" height="12" rx="1.2" transform="rotate(10 15 11)" fill="currentColor" opacity="0.3"/>',
  home: '<path d="M3.5 11L12 3.5L20.5 11V20H14.5V14.5H9.5V20H3.5V11Z" fill="currentColor" opacity="0.22"/>',
  compass: '<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.16"/><polygon points="15.5,8.5 13.2,13.2 8.5,15.5 10.8,10.8" fill="currentColor"/>',
  location: '<path d="M12 21C12 21 18 14.8 18 9.8A6 6 0 1 0 6 9.8C6 14.8 12 21 12 21Z" fill="currentColor" opacity="0.24"/><circle cx="12" cy="9.8" r="2.2" fill="currentColor"/>',
  trophy: '<path d="M7 4H17V9.5A5 5 0 0 1 7 9.5V4Z" fill="currentColor" opacity="0.26"/><path d="M7 6H4V8.5A3 3 0 0 0 7 11M17 6H20V8.5A3 3 0 0 1 17 11M12 14.5V19M8.5 19H15.5"/>',
  enemy: '<circle cx="12" cy="12" r="8.5" fill="currentColor" opacity="0.18"/><path d="M8 9.5L10.5 11.5L8 13.5M16 9.5L13.5 11.5L16 13.5M9 16.5H15"/>',
  star: '<polygon points="12,2.5 14.9,8.7 21.5,9.5 16.6,14 17.9,20.5 12,17.2 6.1,20.5 7.4,14 2.5,9.5 9.1,8.7" fill="currentColor" opacity="0.3"/>',
  gear: '<circle cx="12" cy="12" r="3.2" fill="currentColor" opacity="0.25"/><path d="M12 2.8V5.2M12 18.8V21.2M4.8 4.8L6.6 6.6M17.4 17.4L19.2 19.2M2.8 12H5.2M18.8 12H21.2M4.8 19.2L6.6 17.4M17.4 6.6L19.2 4.8"/><circle cx="12" cy="12" r="6.2"/>',
  chevronRight: '<path d="M9 5.5L15.5 12L9 18.5"/>'
};

export function getUiSvgIcon(name, size = 14, extraClass = '') {
  const path = UI_SVG_PATHS[name] || UI_SVG_PATHS.sparkle;
  const cls = ['ui-svg-ico', extraClass].filter(Boolean).join(' ');
  return `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

