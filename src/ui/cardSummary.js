/**
 * ============================================================================
 * CardSummary (카드 49종 뷰 전용 핵심 수치·요약 매핑 모듈)
 * - CardDB 원본 수치·효과·ID를 절대 수정하지 않고(Logic Freeze),
 *   일러스트 중심 2단 하이브리드 카드 UI(3A)의 하단 요약 영역에 표시할
 *   구조화된 아이콘 키(badgeIcon) + 수치 텍스트(statText) + 1~2줄 압축 요약(shortDesc) 제공
 * - 시스템 이모지(☒ 깨짐 유발)를 완전 제거하고 iconLibrary.js 인라인 SVG와 결합
 * - 카드 포커스/호버/상세 프리뷰에서는 항상 CardDB 원본 설명(desc) 전체를 표시합니다.
 * ============================================================================
 */

export const CARD_DISPLAY_SUMMARIES = {
  '001': { badgeIcon: 'sword', statText: '10×2', shortDesc: '물리 10 × 2타' },
  '002': { badgeIcon: 'bolt', statText: '타수+1', shortDesc: '1코 공격 타수+1 (폭풍우+1)' },
  '003': { badgeIcon: 'skull', statText: '저주 5', shortDesc: '적에게 [저주] 5 부여' },
  '004': { badgeIcon: 'flame', statText: '일괄정산', shortDesc: '출혈·저주·버프·방어 일괄 폭딜' },
  '005': { badgeIcon: 'drop', statText: '출혈 2', shortDesc: '적에게 [출혈] 2 부여' },
  '006': { badgeIcon: 'scroll', statText: '계약 2', shortDesc: '적에게 [계약] 2 부여' },
  '007': { badgeIcon: 'thorn', statText: '반격 1', shortDesc: '자신에게 [도깨비바늘] 1 부여' },
  '008': { badgeIcon: 'sword', statText: '묘지 40', shortDesc: '묘지행 시 물리 40 + [기사도] 1' },
  '009': { badgeIcon: 'sparkle', statText: '정화 1', shortDesc: '자신 랜덤 디버프 1개 제거' },
  '010': { badgeIcon: 'shield', statText: '18', shortDesc: '방어도 +18' },
  '011': { badgeIcon: 'sword', statText: '10~30', shortDesc: '물리 10~30 (30 시 활력+1·드로우)' },
  '012': { badgeIcon: 'shield', statText: '착란·9', shortDesc: '적 [착란] 1 + 방어도 9' },
  '013': { badgeIcon: 'sword', statText: '피격×1', shortDesc: '누적 피격 수 비례 물리 피해' },
  '014': { badgeIcon: 'drop', statText: '독검 3', shortDesc: '자신에게 [독검] 3 부여' },
  '015': { badgeIcon: 'sparkle', statText: '버프강탈', shortDesc: '적 버프 1개 제거·1스택 획득' },
  '016': { badgeIcon: 'shield', statText: '인내 4', shortDesc: '자신에게 [인내] 4 부여' },
  '017': { badgeIcon: 'heart', statText: '자해·+12', shortDesc: '자신 물리 25, HP +12 회복' },
  '018': { badgeIcon: 'bolt', statText: '방패+⚡1', shortDesc: '얼음방패 1장 서치 + 활력 1' },
  '019': { badgeIcon: 'shield', statText: '40·방30', shortDesc: '자해20·적40·상실20%·방어30' },
  '020': { badgeIcon: 'ban', statText: '난투 3', shortDesc: '모두 [난투] 3 (버프 시 -1코)' },
  '021': { badgeIcon: 'deck', statText: '드로우 2', shortDesc: '카드 2장 드로우' },
  '022': { badgeIcon: 'heart', statText: '재생 3', shortDesc: '[재생] 3 + 카드 1장 드로우' },
  '023': { badgeIcon: 'bolt', statText: '활력 +1', shortDesc: '활력 +1 회복' },
  '024': { badgeIcon: 'grave', statText: '재사용', shortDesc: '직전 묘지행 카드 재사용' },
  '025': { badgeIcon: 'sword', statText: '6×2', shortDesc: '물리 6×2타, 적중마다 HP +3' },
  '026': { badgeIcon: 'skull', statText: '실명 2', shortDesc: '모두 [실명] 2 + [재생] 2 + 드로우' },
  '027': { badgeIcon: 'shield', statText: '8·드로우', shortDesc: '방어 8 + 피격 시 카드 드로우' },
  '028': { badgeIcon: 'sword', statText: '7·회수', shortDesc: '물리 7 + 묘지 [지혜] 전부 회수' },
  '029': { badgeIcon: 'shield', statText: '방15·야가', shortDesc: '[바바야가] 2 + 방어도 15' },
  '030': { badgeIcon: 'shield', statText: '방15·-25', shortDesc: '방어 15 + 받는 피해 -25' },
  '031': { badgeIcon: 'sparkle', statText: '스택변환', shortDesc: '적 상태 제거→저주·착란 변환' },
  '032': { badgeIcon: 'bolt', statText: '설리반', shortDesc: '[설리반] 2 (중복 시 뇌진탕 3)' },
  '033': { badgeIcon: 'sword', statText: '5×2', shortDesc: '물리 5×2타 (출혈 / 방어+4)' },
  '034': { badgeIcon: 'flame', statText: '방어강탈', shortDesc: '적 방어 0 + 방어 획득·피해' },
  '035': { badgeIcon: 'sword', statText: '3×3', shortDesc: '물리 3×3타 + 매 타격 랜덤 상태' },
  '036': { badgeIcon: 'deck', statText: '착란서치', shortDesc: '덱에서 착란 1장 + [재생] 1' },
  '037': { badgeIcon: 'sword', statText: '10·방어', shortDesc: '물리 10 + 적 디버프당 방어+8' },
  '038': { badgeIcon: 'sword', statText: '8+스택×3', shortDesc: '물리 8 + 적 디버프 스택×3' },
  '039': { badgeIcon: 'grave', statText: '일괄시전', shortDesc: '묘지 마법 전부 재사용 + 뇌진탕2' },
  '040': { badgeIcon: 'sword', statText: '6·정화', shortDesc: '모두 상태 제거 (7+스택 +77딜)' },
  '041': { badgeIcon: 'grave', statText: '2코덤핑', shortDesc: '덱 2코 전부 묘지행 (2+장 드로우)' },
  '042': { badgeIcon: 'shield', statText: '보험/35', shortDesc: '[보험] 1 (보유 시 방어도 +35)' },
  '043': { badgeIcon: 'skull', statText: '언데드 2', shortDesc: '자신에게 [언데드] 2 부여' },
  '044': { badgeIcon: 'sparkle', statText: '면역 4턴', shortDesc: '4턴 디버프 면역 (전투 중 제외)' },
  '045': { badgeIcon: 'drop', statText: '자해 8×5', shortDesc: '자신 물리 8×5타 (바늘 연동)' },
  '046': { badgeIcon: 'shield', statText: '드로우·방', shortDesc: '드로우 1 + 방어 10~24 + 랜덤' },
  '047': { badgeIcon: 'bolt', statText: '폭풍우+1', shortDesc: '영구 [의념:폭풍우] 1 획득' },
  '048': { badgeIcon: 'drop', statText: '송곳니+1', shortDesc: '영구 [의념:송곳니] 1 획득' },
  '901': { badgeIcon: 'skull', statText: '2×10', shortDesc: '물리 2×10타 + 매 타격 랜덤 상태' }
};

// 텍스트 내 잔여 이모지 제거용 보정 (018 등)
CARD_DISPLAY_SUMMARIES['018'].statText = '방패+활력';

/**
 * 카드 요약 정보 반환 (런타임 타수·복수 누적 피해·스토리 1-2 전용 표기 반영)
 */
export function getCardDisplaySummary(card, runtime = {}) {
  const id = String(card?.id || '');
  const base = CARD_DISPLAY_SUMMARIES[id] || {
    badgeIcon: card?.type === 'ATTACK' ? 'sword' : 'sparkle',
    statText: card?.type === 'ATTACK' ? `${card?.hits || 1}타` : 'SKILL',
    shortDesc: String(card?.desc || '')
  };

  let badgeIcon = base.badgeIcon;
  let statText = base.statText;
  let shortDesc = base.shortDesc;

  const effHits = Number(runtime.effHits ?? card?.hits ?? 0);
  const baseHits = Number(card?.hits ?? 0);

  // [의념:폭풍우]·[토끼의 투지] 등으로 실전 타수가 변했을 때 배지 수치 동적 갱신
  if (card?.type === 'ATTACK' && effHits > 0 && baseHits > 0 && effHits !== baseHits) {
    statText = statText.replace(`×${baseHits}`, `×${effHits}`);
    shortDesc = shortDesc.replace(`× ${baseHits}타`, `× ${effHits}타`).replace(`×${baseHits}타`, `×${effHits}타`);
  }

  // [013 복수] 누적 피격 횟수 기반 예상 피해 표시
  if (id === '013' && Number.isFinite(runtime.revengePreviewDmg)) {
    badgeIcon = 'sword';
    statText = `${runtime.revengePreviewDmg}`;
    shortDesc = `예상 물리 ${runtime.revengePreviewDmg} 피해`;
  }

  // [040 희망의 기사] 스토리 1-2 전용 평화 정화 요약
  if (id === '040' && runtime.isStory1_2) {
    badgeIcon = 'sparkle';
    statText = '일괄정화';
    shortDesc = '상처 없이 모두의 상태 제거';
  }

  return {
    badgeIcon,
    statText,
    statBadge: statText,
    shortDesc,
    fullDesc: String(card?.desc || '')
  };
}
