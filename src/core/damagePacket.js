import { DAMAGE_TYPE } from '../data/constants.js';

/**
 * [DamagePacket] 단일 타격 또는 피해 이벤트 1건의 데이터를 담는 객체
 * - 데미지가 여러 패시브(실명, 인내, 성채, 방어도 등)를 통과하면서 수치가 깎이거나
 *   로그 꼬리표(logs)가 누적되는 과정을 하나의 패킷으로 추적하기 위해 사용
 */
export class DamagePacket {
  constructor({ source, target, amount, type = DAMAGE_TYPE.PHYSICAL, isStrike = false, isBonus = false, reason = '' }) {
    this.source = source;         // 피해를 가한 주체 (도트/환경 피해면 null)
    this.target = target;         // 피해를 입는 대상
    this.baseAmount = amount;     // 패시브 감쇠 전 원래 기본 피해량
    this.amount = amount;         // 각종 감쇠/증폭 연산을 거치며 실시간으로 변하는 현재 피해량
    this.type = type;             // 피해 유형 (PHYSICAL / STATUS / HP_LOSS)
    this.isStrike = isStrike;     // 직접 타격 여부 (true일 때만 도깨비바늘·불굴의 털 반격 발동)
    this.isBonus = isBonus;       // 추가타 여부
    this.reason = reason;         // 로그 및 사망 원인 추적용 발동 출처 이름
    this.logs = [];               // 피격 중 적용된 효과 메모 (예: ['인내 흡수', '방어도(-10)'])
  }
}
