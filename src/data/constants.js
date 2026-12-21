/**
 * ============================================================================
 * 3. 상수, 유물 36종(RelicDB), 특성 15종(TraitDB), 상태이상(StatusDB)
 * ============================================================================
 */
// 전투 엔진 세부 판정 규칙 스위치
export const EngineConfig = {
  COUNT_REMOVED_BY_STACKS: true,            // [040 희망의 기사] 정화 판정 시 종류 수가 아닌 '제거한 스택 총합(7스택+)'으로 계산
  COUNT_BUFFS_BY_STACKS: false,             // (예비 옵션) 버프 개수 판정 시 종류 수 기준
  TRIGGER_GRAVEYARD_EFFECT_ON_REPLAY: true  // [024 끼토산] 등으로 [008 토끼기사의 지혜]를 재사용할 때도 묘지행 40딜 발동
};

// 피해 유형:
// - PHYSICAL (물리): 실명(빗나감), 인내(흡수), 안개얼음성채(-25), 바바야가(누적), 방어도 차감이 모두 적용되는 일반 타격
// - STATUS (상태이상): 실명과 인내는 무시하되, 안개얼음성채(-25), 바바야가(누적), 방어도 차감은 적용되는 도트/폭발 피해 (저주, 출혈, 착란, 인내 폭발)
// - HP_LOSS (체력 상실): 방어도, 인내, 성채, 바바야가를 전부 무시하고 생명력을 직접 깎는 고정 피해 (얼어붙은 바다여 20% 상실, 수녀 나엘 평화 퇴장)
export const DAMAGE_TYPE = { PHYSICAL: 'PHYSICAL', STATUS: 'STATUS', HP_LOSS: 'HP_LOSS' };

// 상태이상 분류: 버프(푸른색) / 디버프(보라색) / 의념(노란색, 정화나 약탈의 대상이 되지 않는 턴 맥락 효과)
export const STATUS_CATEGORY = { BUFF: 'BUFF', DEBUFF: 'DEBUFF', CONTEXT: 'CONTEXT' };

// 상태이상 자연 감소(소멸) 타이밍:
// - OWNER_TURN_START: 보유자의 턴 시작 시 감소 (바바야가)
// - OWNER_TURN_END: 보유자의 턴 종료 시 효과 발동 및 감소 (저주, 출혈, 계약, 착란, 뇌진탕, 인내)
// - CASTER_TURN_START: 이 효과를 건 시전자(Caster)의 다음 턴 시작 시 감소 (난투, 실명 — 건 사람의 턴이 돌아올 때까지 지속 보장)
// - PLAYER_TURN_END_CONTEXT: 플레이어 턴 종료 시 차감되는 의념 전용 타이밍 (투지, 전화위복, 안개얼음성채, 구도자)
// - NONE: 턴 경과로는 자연 감소하지 않음 (도깨비바늘처럼 영구 유지되거나, 독검·재생·설리반·보험·언데드처럼 특정 조건 발동 시에만 소모됨)
export const DECAY_TIMING = {
  OWNER_TURN_START: 'OWNER_TURN_START',
  OWNER_TURN_END: 'OWNER_TURN_END',
  CASTER_TURN_START: 'CASTER_TURN_START',
  PLAYER_TURN_END_CONTEXT: 'PLAYER_TURN_END_CONTEXT',
  NONE: 'NONE'
};
