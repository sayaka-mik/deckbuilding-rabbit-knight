import { RelicDB } from '../data/relics.js';
import { TraitDB } from '../data/traits.js';
import { StatusDB } from '../data/statuses.js';

/**
 * [Entity] 전투에 참여하는 개체(플레이어 또는 적) 1명의 실시간 전투 상태
 */
export class Entity {
  constructor(name, maxHp, isPlayer = false) {
    this.name = name;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.armor = 0;               // 현재 방어도 (턴이 넘어가도 자동 초기화되지 않음)
    this.energy = 0;              // 현재 활력(AP)
    this.maxEnergy = 4;           // 최대 활력 상한 (기본 4)
    this.maxCarryOver = 1;        // 턴 종료 시 다음 턴으로 이월되는 최대 활력 (기본 1)
    this.isPlayer = isPlayer;     // 플레이어 여부
    this.enemyId = null;          // 적일 경우 EnemyDB의 ID
    this.traits = [];             // 보유 특성 인스턴스 배열
    this.relics = [];             // 보유 유물 인스턴스 배열
    this.statuses = [];           // 현재 걸린 버프/디버프/의념 인스턴스 배열
    this.deck = [];               // 전투 중 뽑을 카드 더미
    this.hand = [];               // 현재 손패
    this.graveyard = [];          // 버려진 카드 더미 (묘지)
    this.runTrackers = { hitTakenCount: 0 };          // 런 전체 누적 기록 ([013 복수]용 피격 횟수)
    this.combatTrackers = { lastGraveyardCard: null, lastPlayedCard: null }; // 단일 전투 내 기록 ([024 끼토산]용 직전 묘지 카드)
  }

  /**
   * 개체가 보유한 모든 패시브(특성 + 유물 + 상태이상)를 하나로 합쳐 우선순위(priority) 오름차순으로 반환
   * - 숫자가 낮을수록 먼저 실행됨 (예: 특성 10 -> 유물 20 -> 일반 상태이상 50 -> 인내/계약 90 -> 보험 95)
   */
  getPassives() {
    const list = [
      ...this.traits.map(t => ({ def: TraitDB[t.id], inst: t })),
      ...this.relics.map(r => ({ def: RelicDB[r.id], inst: r })),
      ...this.statuses.map(s => ({ def: StatusDB[s.id], inst: s }))
    ].filter(x => x.def);
    return list.sort((a, b) => (a.def.priority || 50) - (b.def.priority || 50));
  }
}
