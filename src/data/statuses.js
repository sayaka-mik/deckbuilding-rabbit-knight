import { RNG } from '../core/rng.js';
import { DamagePacket } from '../core/damagePacket.js';
import { DAMAGE_TYPE, STATUS_CATEGORY, DECAY_TIMING } from './constants.js';

// 버프, 디버프, 의념(턴 맥락)
export const StatusDB = {
  CURSE: {
    id: 'CURSE', code: '001', name: '저주', category: STATUS_CATEGORY.DEBUFF, priority: 50,
    decayTiming: DECAY_TIMING.OWNER_TURN_END,
    calcNaturalTotalDamage: (stacks) => 2 * (stacks * (stacks + 1)) / 2,
    onOwnerTurnEnd: (engine, owner, instance) => {
      engine.dealDamage(new DamagePacket({ source: null, target: owner, amount: instance.stacks * 2, type: DAMAGE_TYPE.STATUS, isStrike: false, reason: '저주' }));
      engine.statuses.tryDecayDebuff(owner, instance, 1);
    }
  },
  BLEED: {
    id: 'BLEED', code: '002', name: '출혈', category: STATUS_CATEGORY.DEBUFF, priority: 50,
    decayTiming: DECAY_TIMING.OWNER_TURN_END,
    calcNaturalTotalDamage: (stacks) => 8 * (stacks * (stacks + 1)) / 2,
    onOwnerTurnEnd: (engine, owner, instance) => {
      const dmg = instance.stacks * 8;
      engine.dealDamage(new DamagePacket({ source: null, target: owner, amount: dmg, type: DAMAGE_TYPE.STATUS, isStrike: false, reason: '출혈' }));
      const opp = engine.getOpponent(owner);
      if (opp && opp.hp > 0) {
        opp.getPassives().forEach(({ def, inst }) => {
          if (def.onOpponentBleedDamage) def.onOpponentBleedDamage(engine, opp, owner, dmg, inst);
        });
      }
      engine.statuses.tryDecayDebuff(owner, instance, 1);
    }
  },
  CONTRACT: {
    id: 'CONTRACT', code: '003', name: '계약', category: STATUS_CATEGORY.DEBUFF, priority: 90,
    decayTiming: DECAY_TIMING.OWNER_TURN_END,
    preventsOtherDebuffDecay: true,
    onOwnerTurnEnd: (engine, owner, instance) => engine.statuses.changeStacks(owner, instance, -1, 'DISPEL')
  },
  DELIRIUM: {
    id: 'DELIRIUM', code: '004', name: '착란', category: STATUS_CATEGORY.DEBUFF, priority: 50,
    decayTiming: DECAY_TIMING.OWNER_TURN_END,
    onOwnerTurnEnd: (engine, owner, instance) => {
      engine.dealDamage(new DamagePacket({ source: null, target: owner, amount: instance.stacks * 5, type: DAMAGE_TYPE.STATUS, isStrike: false, reason: '착란' }));
      engine.statuses.changeStacks(owner, instance, +1, 'DISPEL');
    }
  },
  BRAWL: {
    id: 'BRAWL', code: '005', name: '난투', category: STATUS_CATEGORY.DEBUFF, priority: 50,
    decayTiming: DECAY_TIMING.CASTER_TURN_START,
    canPlayCard: (card) => card.type !== 'MAGIC'
  },
  BLIND: {
    id: 'BLIND', code: '006', name: '실명', category: STATUS_CATEGORY.DEBUFF, priority: 100,
    decayTiming: DECAY_TIMING.CASTER_TURN_START,
    modifyOutgoingDamage: (packet, engine) => {
      if (packet.type === DAMAGE_TYPE.PHYSICAL && packet.amount > 0) {
        packet.amount = 0;
        packet.missed = true;
        packet.logs.push('실명(타격 피해 0)');
        engine.emitFloatingText(packet.target, '🌑실명(0)', 'fct-white fct-sm');
      }
    }
  },
  CONCUSSION: {
    id: 'CONCUSSION', code: '007', name: '뇌진탕', category: STATUS_CATEGORY.DEBUFF, priority: 50,
    decayTiming: DECAY_TIMING.OWNER_TURN_END,
    canPlayCard: () => false, // 모든 카드 및 행동 사용 불가 (기절)
    onOwnerTurnEnd: (engine, owner, instance) => engine.statuses.tryDecayDebuff(owner, instance, 1)
  },
  GOBLIN_NEEDLE: {
    id: 'GOBLIN_NEEDLE', code: '001', name: '도깨비바늘', category: STATUS_CATEGORY.BUFF, priority: 50,
    decayTiming: DECAY_TIMING.NONE,
    onAfterBeStruck: (engine, owner, attacker, packet, instance) => {
      if (!attacker) return;
      if (attacker === owner && (!packet || !packet.paranoiaRedirect)) return;
      const strikeTarget = (attacker === owner) ? engine.getOpponent(owner) : attacker;
      if (!strikeTarget || strikeTarget.hp <= 0) return;
      const perStack = (owner.relics && owner.relics.some(r => r.id === '029')) ? 7 : 5;
      engine.dealDamage(new DamagePacket({
        source: owner, target: strikeTarget,
        amount: instance.stacks * perStack,
        type: DAMAGE_TYPE.PHYSICAL, isStrike: false, reason: '도깨비바늘'
      }));
    }
  },
  VIPER_BLADE: {
    id: 'VIPER_BLADE', code: '002', name: '독검',
    category: STATUS_CATEGORY.BUFF, priority: 50,
    decayTiming: DECAY_TIMING.OWNER_TURN_END,
    onBeforeStrike: (engine, owner, target, packet, instance) => {
      engine.dealDamage(new DamagePacket({
        source: owner, target, amount: instance.stacks * 2,
        type: DAMAGE_TYPE.PHYSICAL, isStrike: false, isBonus: true, reason: '독검(추가 피해)'
      }));
    },
    onOwnerTurnEnd: (engine, owner, instance) => {
      engine.statuses.changeStacks(owner, instance, -1, 'DISPEL');
    }
  },
  PATIENCE: {
    id: 'PATIENCE', code: '003', name: '인내', category: STATUS_CATEGORY.BUFF, priority: 90,
    decayTiming: DECAY_TIMING.OWNER_TURN_END,
    onInit: (instance) => { instance.accumulated = 0; },
    modifyIncomingDamage: (packet, engine, owner, instance) => {
      if (packet.type === DAMAGE_TYPE.PHYSICAL && packet.amount > 0) {
        const absorbed = packet.amount;
        const hasStackLock = owner.getPassives().some(({ def }) => def.preventStackDecrease);
        if (hasStackLock) {
          instance.accumulated += absorbed;
          packet.patienceOverflowInst = instance;
        } else {
          instance.accumulated = Math.min(400, instance.accumulated + absorbed);
        }
        owner.patienceGainedSinceSerenade = true;
        packet.logs.push(`인내 흡수(누적:${instance.accumulated})`);
        packet.amount = 0;
        engine.emitFx(owner, 'fx-blue');
        engine.emitFloatingText(owner, `🛡️피해유예 +${absorbed}`, 'fct-blue fct-sm');
      }
    },
    onOwnerTurnEnd: (engine, owner, instance) => engine.statuses.changeStacks(owner, instance, -1, 'DISPEL'),
    onDispel: (engine, owner, instance) => {
      if (instance.accumulated > 0) {
        engine.dealDamage(new DamagePacket({ source: null, target: owner, amount: instance.accumulated, type: DAMAGE_TYPE.STATUS, isStrike: false, reason: '인내 해제 피해' }));
      }
    }
  },
  REGEN: {
    id: 'REGEN', code: '004', name: '재생', category: STATUS_CATEGORY.BUFF, priority: 50,
    decayTiming: DECAY_TIMING.NONE,
    onHpDecreased: (engine, owner, actualHpLost, instance) => {
      if (owner.hp <= 0) return; // 이미 치명타를 입어 HP가 0 이하면 재생 발동 안 함
      engine.heal(owner, 7, '재생');
      engine.statuses.changeStacks(owner, instance, -1, 'DISPEL');
    }
  },
  BABA_YAGA: {
    id: 'BABA_YAGA', code: '005', name: '바바야가', category: STATUS_CATEGORY.BUFF, priority: 50,
    decayTiming: DECAY_TIMING.OWNER_TURN_START,
    onInit: (instance) => { instance.accumulated = 0; },
    onDamageTaken: (engine, owner, packet, instance) => { instance.accumulated += packet.amount; },
    onOwnerTurnStart: (engine, owner, instance) => engine.statuses.changeStacks(owner, instance, -1, 'DISPEL'),
    onDispel: (engine, owner, instance) => {
      const target = engine.getOpponent(owner);
      if (instance.accumulated > 0 && target) {
        engine.dealDamage(new DamagePacket({ source: owner, target, amount: instance.accumulated, type: DAMAGE_TYPE.PHYSICAL, isStrike: false, reason: '바바야가 해제 피해' }));
      }
    }
  },
  SULLIVAN: {
    id: 'SULLIVAN', code: '006', name: '설리반', category: STATUS_CATEGORY.BUFF, priority: 50,
    decayTiming: DECAY_TIMING.NONE,
    onHpDecreased: (engine, owner, actualHpLost, instance) => engine.statuses.changeStacks(owner, instance, -1, 'DISPEL'),
    onDispel: (engine, owner) => {
      const target = engine.getOpponent(owner);
      if (target) engine.statuses.apply(owner, target, 'CONCUSSION', 3);
    }
  },
  CTX_FIGHTING_SPIRIT: {
    id: 'CTX_FIGHTING_SPIRIT', code: '001', name: '의념:토끼의 투지', category: STATUS_CATEGORY.CONTEXT, priority: 40,
    decayTiming: DECAY_TIMING.PLAYER_TURN_END_CONTEXT,
    // 스택 수만큼 타수 추가 (+1, +2...)
    modifyHitCount: (hits, card, effectiveCost, engine, user, inst) => (card.type === 'ATTACK' && effectiveCost === 1 && hits > 0) ? hits + inst.stacks : hits
  },
  CTX_BLESSING_IN_DISGUISE: {
    id: 'CTX_BLESSING_IN_DISGUISE', code: '002', name: '의념:전화위복', category: STATUS_CATEGORY.CONTEXT, priority: 40,
    decayTiming: DECAY_TIMING.PLAYER_TURN_END_CONTEXT,
    onDamageTaken: (engine, owner, packet) => {
      if (packet.amount > 0) {
        engine.emitLog(`🃏 [전화위복] 피격 반응 -> 카드 1장 드로우!`, 'log-sys');
        engine.drawCards(owner, 1);
      }
    }
  },
  CTX_MIST_FORTRESS: {
    id: 'CTX_MIST_FORTRESS', code: '003', name: '의념:안개얼음성채', category: STATUS_CATEGORY.CONTEXT, priority: 50,
    decayTiming: DECAY_TIMING.PLAYER_TURN_END_CONTEXT,
    modifyIncomingDamage: (packet, engine, owner) => {
      if (packet.amount > 0) {
        const reduced = Math.min(packet.amount, 25);
        packet.amount = Math.max(0, packet.amount - 25);
        packet.logs.push('안개얼음성채(-25)');
        engine.emitFx(owner, 'fx-blue');
        engine.emitFloatingText(owner, `❄️피해감면 -${reduced}`, 'fct-cyan fct-sm');
      }
    }
  },
  INSURANCE: {
    id: 'INSURANCE', code: '007', name: '보험', category: STATUS_CATEGORY.BUFF, priority: 95,
    decayTiming: DECAY_TIMING.NONE,
    onHpDecreased: (engine, owner, actualHpLost, instance) => {
      if (owner.hp <= 0) {
        const reviveHp = Math.max(10, Math.floor(owner.maxHp * 0.35));
        owner.hp = reviveHp;
        engine.emitFx(owner, 'fx-green');
        engine.emitFloatingText(owner, `💫보험 발동! (${reviveHp})`, 'fct-green');
        engine.emitLog(`📜 [보험 발동] 치명적인 피해를 견디고 HP ${reviveHp}(으)로 기사회생했습니다!`, 'log-sys');
        engine.statuses.changeStacks(owner, instance, -1, 'DISPEL');
      }
    }
  },
  UNDEAD: {
    id: 'UNDEAD', code: '008', name: '언데드', category: STATUS_CATEGORY.BUFF, priority: 94,
    decayTiming: DECAY_TIMING.NONE,
    onHpDecreased: (engine, owner, actualHpLost, instance) => {
      if (owner.hp <= 0) {
        owner.hp = 10;
        engine.emitFx(owner, 'fx-purple');
        engine.emitFloatingText(owner, '🧟언데드! (10)', 'fct-purple');
        engine.emitLog(`🧟 [언데드] ${owner.name}이(가) 죽음을 거부하고 HP 10으로 버텼습니다!`, 'log-status');
        engine.statuses.changeStacks(owner, instance, -1, 'CONSUME'); // 자체 소모는 onRemoved 미발동
      }
    },
    onRemoved: (engine, owner) => {
      engine.emitLog(`✨ [언데드 강제 해제] 성불의 여파로 ${owner.name}의 HP가 40 회복됩니다!`, 'log-sys');
      engine.heal(owner, 40, '언데드 해제');
    }
  },
  CTX_SEEKER: {
    id: 'CTX_SEEKER', code: '004', name: '의념:구도자', category: STATUS_CATEGORY.CONTEXT, priority: 10,
    decayTiming: DECAY_TIMING.PLAYER_TURN_END_CONTEXT,
    preventDebuff: true
  },
  CTX_ASCENDANT: {
    id: 'CTX_ASCENDANT', code: '005', name: '의념:승천자', category: STATUS_CATEGORY.CONTEXT, priority: 10,
    decayTiming: DECAY_TIMING.NONE,
    preventDebuffIds: ['BRAWL', 'BLIND', 'CONCUSSION']
  },
  CTX_CHIVALRY: {
    id: 'CTX_CHIVALRY', code: '006', name: '의념:기사도',
    category: STATUS_CATEGORY.CONTEXT, priority: 40,
    decayTiming: DECAY_TIMING.NONE // 턴 종료 시 사라지지 않고 해당 전투 내내 영구 중첩
  },
  CTX_TEMPEST: {
    id: 'CTX_TEMPEST', code: '007', name: '의념:폭풍우',
    category: STATUS_CATEGORY.CONTEXT, priority: 40,
    decayTiming: DECAY_TIMING.NONE,
    // 기본 타수(card.hits)가 2 이상인 공격 카드만 스택당 +1타 추가
    modifyHitCount: (hits, card, effectiveCost, engine, user, inst) => {
      return (card.type === 'ATTACK' && (card.hits || 0) >= 2) ? hits + inst.stacks : hits;
    },
    onOwnerTurnStart: (engine, owner, inst) => {
      inst.stacks += 1;
      engine.emitLog(`🌪️ [의념:폭풍우] 기세가 거세집니다! (현재 +${inst.stacks}타)`, 'log-status');
    }
  },
  CTX_FANG: {
    id: 'CTX_FANG', code: '008', name: '의념:송곳니',
    category: STATUS_CATEGORY.CONTEXT, priority: 40,
    decayTiming: DECAY_TIMING.NONE,
    onOwnerTurnEnd: (engine, owner, instance) => {
      const opp = engine.getOpponent(owner);
      const bleed = opp ? engine.statuses.get(opp, 'BLEED') : null;
      if (bleed && bleed.stacks > 0 && owner.hp > 0) {
        const healAmt = bleed.stacks * instance.stacks;
        engine.emitLog(`🦷 [의념:송곳니] ${opp.name}의 출혈(${bleed.stacks}) 흡혈 -> HP +${healAmt}`, 'log-status');
        engine.heal(owner, healAmt, '의념:송곳니');
      }
    }
  },
  CTX_FAMILY: {
    id: 'CTX_FAMILY', code: '009', name: '의념:식구',
    category: STATUS_CATEGORY.CONTEXT, priority: 10,
    decayTiming: DECAY_TIMING.NONE,
    // 강제 제거(정화·약탈 등) 시 언데드는 2~4스택만 상실하며, 해제 회복(+40)을 막음
    modifyRemoveDelta: (delta, instance) => {
      if (instance.id !== 'UNDEAD') return null;
      return { delta: -RNG.randInt(2, 4), skipOnRemoved: true };
    },
    // 단일 타격으로 50 이상의 유효 피해를 입으면 언데드 2스택 추가 상실
    onDamageTaken: (engine, owner, packet) => {
      if (packet.amount >= 50) {
        const undead = engine.statuses.get(owner, 'UNDEAD');
        if (undead && undead.stacks > 0) {
          const lose = Math.min(undead.stacks, 2);
          engine.emitLog(`💢 [의념:식구] 막대한 피해(${packet.amount})로 [언데드] ${lose}스택 추가 상실!`, 'log-status');
          engine.statuses.changeStacks(owner, undead, -lose, 'CONSUME');
        }
      }
    }
  },
  CTX_RESPONSIBLE: {
    id: 'CTX_RESPONSIBLE', code: '010', name: '의념:책임자',
    category: STATUS_CATEGORY.CONTEXT, priority: 10,
    decayTiming: DECAY_TIMING.NONE,
    preventStackDecrease: true,
    preventStatusIds: ['INSURANCE', 'UNDEAD'],
    onApply: (engine, target) => {
      ['INSURANCE', 'UNDEAD'].forEach(banId => {
        const inst = engine.statuses.get(target, banId);
        if (inst && inst.stacks > 0) {
          engine.emitLog(`🚫 [의념:책임자] 금지된 [${StatusDB[banId].name}] 상태가 즉시 소멸합니다.`, 'log-status');
          engine.statuses.changeStacks(target, inst, -inst.stacks, 'CONSUME');
        }
      });
    }
  },
  CTX_DETERMINISM: {
    id: 'CTX_DETERMINISM', code: '011', name: '의념:결정론',
    category: STATUS_CATEGORY.CONTEXT, priority: 10,
    decayTiming: DECAY_TIMING.NONE,
    preventDebuffIds: ['CONCUSSION'], // 뇌진탕 상시 면역 (계약 미소모)
    resistByContract: true,           // 상대의 버프/디버프 부여 시 부여 수치만큼 계약 소모 후 저항
    preventOpponentRemove: true       // 상대에 의한 버프/디버프 정화·제거·해제 차단
  },
  CTX_REINTERPRET: {
    id: 'CTX_REINTERPRET', code: '012', name: '의념:재해석',
    category: STATUS_CATEGORY.CONTEXT, priority: 40,
    decayTiming: DECAY_TIMING.NONE,
    onStatusApplyFailed: (engine, owner, inst) => {
      inst.stacks += 1;
      engine.emitLog(`🔍 [의념:재해석] 부여 실패 누적 (${inst.stacks}/3)`, 'log-status');
      if (inst.stacks >= 3) {
        inst.stacks = 0;
        const { removedStacks } = engine.statuses.removeAll(owner, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], owner);
        const opp = engine.getOpponent(owner);
        if (removedStacks > 0 && opp && opp.hp > 0 && !engine.combatEnded) {
          const dmg = removedStacks * 4;
          engine.emitFx(owner, 'fx-yellow');
          engine.emitFloatingText(owner, `🔍재해석! (${dmg})`, 'fct-white fct-sm');
          engine.emitLog(`🔍 [의념:재해석 발동] 자신의 버프/디버프 ${removedStacks}스택을 모두 제거하고 ${opp.name}에게 상태이상 ${dmg} 피해!`, 'log-hit');
          engine.dealDamage(new DamagePacket({
            source: owner, target: opp, amount: dmg,
            type: DAMAGE_TYPE.STATUS, isStrike: false, reason: '의념:재해석'
          }));
        } else {
          engine.emitLog(`🔍 [의념:재해석 발동] 제거할 버프/디버프가 없어 피해가 발생하지 않았습니다.`, 'log-sys');
        }
      }
      engine.notifyRender();
    }
  }
};

// 도감 설명: 버프 8종, 디버프 7종, 의념 7종
export const StatusMeta = {
  CURSE: { icon: '💀', desc: '보유자의 턴이 끝날 때 스택×2 상태이상 피해를 입고 스택이 1 감소합니다.' },
  BLEED: { icon: '🩸', desc: '보유자의 턴이 끝날 때 스택×8 상태이상 피해를 입고 스택이 1 감소합니다.' },
  CONTRACT: { icon: '📜', desc: '보유자의 턴 종료 시 스택 1 감소. 유지되는 동안 다른 디버프 스택이 감소하지 않습니다.' },
  DELIRIUM: { icon: '🧪', desc: '보유자의 턴이 끝날 때 스택×5 상태이상 피해를 입고 스택이 1 증가합니다.' },
  BRAWL: { icon: '💢', desc: '시전자의 턴 시작 시 스택 1 감소. 보유 중에는 마법 카드를 사용할 수 없습니다.' },
  BLIND: { icon: '🌑', desc: '시전자의 턴 시작 시 스택 1 감소. 자신이 입히는 모든 물리 피해가 0이 됩니다.' },
  CONCUSSION: { icon: '💫', desc: '보유자의 턴 종료 시 스택 1 감소. 모든 카드와 행동을 사용할 수 없습니다.' },
  GOBLIN_NEEDLE: { icon: '🌵', desc: '피격될 때마다 공격자에게 스택×5 물리 피해를 입힙니다.' },
  VIPER_BLADE: { icon: '🗡️', desc: '보유자의 턴 종료 시 스택이 1 감소합니다. 유지되는 동안 모든 직접 타격마다 스택×2의 추가 물리 피해를 입힙니다.' },
  PATIENCE: { icon: '🛡️', desc: '턴 종료 시 스택 1 감소. 입는 물리 피해를 0으로 만들고 누적(최대 400)하며, 해제될 때 누적 수치만큼 상태이상 피해를 입습니다.' },
  REGEN: { icon: '💚', desc: '보유자의 체력이 하락할 때 HP를 7 회복하고 스택이 1 감소합니다.' },
  BABA_YAGA: { icon: '🪞', desc: '턴 시작마다 스택 1 감소. 입는 모든 피해를 누적하며, 해제될 때 누적 수치만큼 적에게 물리 피해를 입힙니다.' },
  SULLIVAN: { icon: '⚡', desc: '체력이 하락할 때 스택 1 감소. 해제될 때 적에게 뇌진탕 3을 부여합니다.' },
  CTX_FIGHTING_SPIRIT: { icon: '🔥', desc: '이번 턴 동안 자신이 사용하는 현재 1코스트인 공격 카드의 타수가 +1 증가합니다. (중첩 가능)' },
  CTX_BLESSING_IN_DISGUISE: { icon: '🃏', desc: '자신의 다음 턴이 끝날 때까지 피해를 입을 때마다 카드를 1장 뽑습니다.' },
  CTX_MIST_FORTRESS: { icon: '❄️', desc: '자신의 다음 턴이 끝날 때까지 입는 모든 피해가 25 감소합니다.' },
  INSURANCE: { icon: '🏷️', desc: '체력이 0 이하가 될 때 스택을 1 소모하여 패배하지 않고 최대 HP의 35%(최소 10)를 회복합니다.' },
  UNDEAD: { icon: '🧟', desc: 'HP가 0 이하가 될 때 스택을 1 소모하여 패배하지 않고 HP를 10까지 회복합니다. 자연 감소 외의 방식으로 해제/제거되면 HP를 40 회복합니다.' },
  CTX_SEEKER: { icon: '✨', desc: '유지되는 동안 모든 디버프를 부여받지 않습니다.' },
  CTX_ASCENDANT: { icon: '🪽', desc: '전투 내내 유지되며 난투, 실명, 뇌진탕 디버프를 부여받지 않습니다.' },
  CTX_CHIVALRY: { icon: '⚔️', desc: '스택당 [토끼기사의 지혜]의 피해량이 +8 증가합니다. (전투 종료 시까지 유지)' },
  CTX_TEMPEST: { icon: '🌪️', desc: '기본 타수가 2회 이상인 공격 카드의 타격 횟수를 스택당 1회 추가합니다. 자신의 턴이 시작될 때마다 스택이 1회 상승합니다.' },
  CTX_FANG: { icon: '🦷', desc: '전투 종료 시까지 자신의 턴 종료 시 적에게 [출혈]이 걸려 있다면, (출혈 스택 × 송곳니 스택)만큼 자신의 HP를 회복합니다.' },
  CTX_FAMILY: { icon: '🎩', desc: '전투 내내 유지됩니다. 보유한 [언데드]는 강제 제거 시 전부 사라지지 않고 2~4스택만 감소하며, 제거 시 HP 40 회복 효과가 발동하지 않습니다. 또한 한 번에 50 이상의 피해를 입을 때마다 [언데드]를 추가로 2스택 상실합니다.' },
  CTX_RESPONSIBLE: { icon: '⚖️', desc: '전투 내내 유지됩니다. 보유한 버프와 디버프의 스택이 감소하거나 제거되지 않습니다. [보험]과 [언데드]를 획득할 수 없으며 이미 보유 중이라면 즉시 제거됩니다. [인내] 누적치가 400에 도달하면 즉시 400의 상태이상 피해를 입고 초과분은 다음 누적으로 이월됩니다.' },
  CTX_DETERMINISM: {
    icon: '⚙️',
    desc: '전투 내내 유지됩니다. [뇌진탕]에 면역되며, 상대에 의해 버프/디버프가 정화·제거·해제되지 않습니다. 상대가 자신에게 버프/디버프를 부여할 때, 보유한 [계약]을 부여 수치만큼 소모하고 저항합니다.'
  },
  CTX_REINTERPRET: {
    icon: '🔍',
    desc: '전투 내내 유지됩니다. 자신이 버프/디버프 부여에 실패할 때마다 스택이 1 상승합니다. 스택이 3에 도달할 때마다 초기화되며, 자신의 모든 버프/디버프를 제거하고 제거한 스택×4만큼 적에게 상태이상 피해를 입힙니다.'
  }
};

// 랜덤 버프/디버프 추첨 풀:
// StatusDB 전체에서 '의념(CONTEXT)'을 제외하고 순수 BUFF와 DEBUFF의 ID만 모아둔 배열
// ([035 토끼제독의 모자], [물토끼 바바 - 퀸즈겜빗], [어뢰 바바 - 심해의 룰렛]에서 무작위 상태이상을 뽑을 때 사용)
export const RANDOM_BUFF_DEBUFF_POOL = Object.keys(StatusDB).filter(
  k => StatusDB[k].category === STATUS_CATEGORY.BUFF || StatusDB[k].category === STATUS_CATEGORY.DEBUFF
);
