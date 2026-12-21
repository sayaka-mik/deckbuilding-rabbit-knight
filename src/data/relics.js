import { RNG } from '../core/rng.js';

// 유물 
export const RelicDB = {
  '001': {
    id: '001', name: '불굴의 털', priority: 20,
    desc: '적에게 피격될 때 방어도 +4 획득',
    onAfterBeStruck: (engine, owner, attacker) => {
      if (attacker && attacker !== owner) {
        engine.emitLog(`🏺 [유물: 불굴의 털] 피격 반응 -> 방어도 +4`, 'log-passive');
        engine.gainArmor(owner, 4, '불굴의 털');
      }
    }
  },
  '002': {
    id: '002', name: '도금당근', priority: 20,
    desc: '마법 카드를 3회 사용할 때마다 활력 +1 회복',
    onInit: (inst) => { inst.state = { count: 0 }; },
    onCardPlayed: (engine, owner, card, target, isReplay, inst) => {
      if (card.type === 'MAGIC') {
        inst.state.count = (inst.state.count || 0) + 1;
        if (inst.state.count >= 3) {
          inst.state.count = 0;
          engine.emitLog(`🏺 [유물: 도금당근] 마법 3회 사용 -> 활력 +1`, 'log-passive');
          engine.recoverEnergy(owner, 1);
        }
      }
    }
  },
  '003': {
    id: '003', name: '회중시계', priority: 20,
    desc: '적에게 착란을 부여할 때 부여 스택 +1 추가',
    modifyStatusAppliedStacks: (stacks, caster, target, statusId) => {
      if (caster !== target && statusId === 'DELIRIUM') return stacks + 1;
      return stacks;
    }
  },
  '004': {
    id: '004', name: '도금이빨', priority: 20,
    desc: '타수 2 이상 공격 카드의 첫 타격 피해 +4',
    modifyAttackHitDamage: (dmg, hitIndex, totalHits, card) => {
      if (card && card.type === 'ATTACK' && totalHits >= 2 && hitIndex === 0) {
        return dmg + 4;
      }
      return dmg;
    }
  },
  '005': {
    id: '005', name: '마도서', priority: 20,
    desc: '일반 전투 승리 시 20% 확률로 유물 보상 추가',
    bonusNormalRelicChance: 20
  },
  '006': {
    id: '006', name: '요람사진', priority: 20,
    desc: '길 선택 시 캠프 확정 등장 (매 10층 보스층 제외)',
    forceCampOnPath: true
  },
  '007': {
    id: '007', name: '닳은 숫돌', priority: 20,
    desc: '타수 1 공격 카드의 피해 +3',
    modifyAttackHitDamage: (dmg, hitIndex, totalHits, card) => {
      if (card && card.type === 'ATTACK' && totalHits === 1) return dmg + 3;
      return dmg;
    }
  },
  '008': {
    id: '008', name: '망토', priority: 20,
    desc: '매 전투 첫 턴 시작 시 방어도 +8 획득',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1) {
        engine.emitLog(`🏺 [유물: 망토] 첫 턴 방어도 +8`, 'log-passive');
        engine.gainArmor(owner, 8, '망토');
      }
    }
  },
  '009': {
    id: '009', name: '깨진 모래시계', priority: 20,
    desc: '매 3턴 시작 시 적에게 저주 3 부여',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn % 3 === 0 && engine.enemy && engine.enemy.hp > 0) {
        engine.emitLog(`🏺 [유물: 깨진 모래시계] ${turn}턴 발동 -> 적에게 저주 3`, 'log-passive');
        engine.statuses.apply(owner, engine.enemy, 'CURSE', 3);
      }
    }
  },
  '010': {
    id: '010', name: '토끼발 부적', priority: 20,
    desc: 'HP가 50% 이하인 상태로 전투 시작 시 첫 턴 활력 +1',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1 && owner.hp <= owner.maxHp * 0.5) {
        engine.emitLog(`🏺 [유물: 토끼발 부적] 활력 +1`, 'log-passive');
        engine.recoverEnergy(owner, 1);
      }
    }
  },
  '011': {
    id: '011', name: '녹슨 징', priority: 20,
    desc: '공격 카드를 4회 사용할 때마다 방어도 +5 획득',
    onInit: (inst) => { inst.state = { count: 0 }; },
    onCardPlayed: (engine, owner, card, target, isReplay, inst) => {
      if (card.type === 'ATTACK') {
        inst.state.count = (inst.state.count || 0) + 1;
        if (inst.state.count >= 4) {
          inst.state.count = 0;
          engine.emitLog(`🏺 [유물: 녹슨 징] 공격 4회 사용 -> 방어도 +5`, 'log-passive');
          engine.gainArmor(owner, 5, '녹슨 징');
        }
      }
    }
  },
  '012': {
    id: '012', name: '검은 양초', priority: 20,
    desc: '적에게 저주를 부여할 때 부여 스택 +1 추가',
    modifyStatusAppliedStacks: (stacks, caster, target, statusId) => {
      if (caster !== target && statusId === 'CURSE') return stacks + 1;
      return stacks;
    }
  },
  '013': {
    id: '013', name: '말린 당근 조각', priority: 20,
    desc: '코스트 3 이상 카드를 사용할 때마다 HP 4 회복',
    onCardPlayed: (engine, owner, card) => {
      if (engine.getEffectiveCost(owner, card) >= 3) {
        engine.emitLog(`🏺 [유물: 말린 당근 조각] 3코스트+ 카드 사용 -> HP +4`, 'log-passive');
        engine.heal(owner, 4, '말린 당근 조각');
      }
    }
  },
  '014': {
    id: '014', name: '피 묻은 붕대', priority: 20,
    desc: '전투당 1회, 적에게 피격될 때 HP 6 회복',
    onInit: (inst) => { inst.state = { used: false }; },
    onAfterBeStruck: (engine, owner, attacker, packet, inst) => {
      if (attacker && attacker !== owner && !inst.state.used) {
        inst.state.used = true;
        engine.emitLog(`🏺 [유물: 피 묻은 붕대] 첫 피격 응급처치 -> HP +6`, 'log-passive');
        engine.heal(owner, 6, '피 묻은 붕대');
      }
    }
  },
  '015': {
    id: '015', name: '별빛 망토', priority: 20,
    desc: '2번의 전투 승리 시마다 40% 확률로 전체 카드 목록 중 택 1 보상',
    onCombatVictory: (rogueManager, rewardQueue) => {
      rogueManager.state.relic015Wins = (rogueManager.state.relic015Wins || 0) + 1;
      if (rogueManager.state.relic015Wins >= 2) {
        rogueManager.state.relic015Wins = 0;
        if (RNG.randInt(1, 100) <= 40) {
          rewardQueue.push({
            type: 'CARD',
            allCards: true,
            note: '✨ 유물 [별빛 망토] 발동! 전체 카드 중 1장을 선택하십시오.'
          });
        }
      }
    }
  },
  '016': {
    id: '016', name: '로시난테', priority: 20,
    desc: '매 전투 첫 턴 시작 시 덱에 남은 토끼기사의 지혜를 전부 추가로 뽑음',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1) {
        const wisdoms = owner.deck.filter(c => c.id === '008');
        if (wisdoms.length > 0) {
          wisdoms.forEach(c => {
            owner.deck.splice(owner.deck.indexOf(c), 1);
            owner.hand.push(c);
          });
          engine.emitLog(`🐎 [유물: 로시난테] 첫 턴 돌격! 덱에서 [토끼기사의 지혜] ${wisdoms.length}장을 추가로 뽑았습니다!`, 'log-passive');
        }
      }
    }
  },
  '017': {
    id: '017', name: '시계탑', priority: 20,
    desc: '[토끼시종의 부름]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '028' ? 0 : cost
  },
  '018': {
    id: '018', name: '산굴나무', priority: 20,
    desc: '[끼토산]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '024' ? 0 : cost
  },
  '019': {
    id: '019', name: '간호키트', priority: 20,
    desc: '자신이 인내를 얻을 때마다 1스택을 추가로 얻습니다.',
    modifyStatusReceivedStacks: (stacks, caster, target, statusId) => statusId === 'PATIENCE' ? stacks + 1 : stacks
  },
  '020': {
    id: '020', name: '부당계약서', priority: 20,
    desc: '[강제정산]으로 제거한 출혈과 저주 스택의 50%를 적에게 다시 부여합니다.'
  },
  '021': {
    id: '021', name: '얼음컵', priority: 20,
    desc: '[감각 개화]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '021' ? 0 : cost
  },
  '022': {
    id: '022', name: '검은 명찰', priority: 20,
    desc: '[용자의 행운]의 기본 피해량이 35로 고정됩니다.'
  },
  '023': {
    id: '023', name: '늑대 마스크', priority: 20,
    desc: '적의 HP가 감소할 때마다 감소량의 10%만큼 자신의 HP를 회복합니다.',
    onOpponentHpDecreased: (engine, owner, enemy, actualLost) => {
      const healAmt = Math.floor(actualLost * 0.1);
      if (healAmt >= 1 && owner.hp > 0) {
        engine.emitLog(`🐺 [유물: 늑대 마스크] 적 체력 감소(${actualLost}) -> HP +${healAmt}`, 'log-passive');
        engine.heal(owner, healAmt, '늑대 마스크');
      }
    }
  },
  '024': {
    id: '024', name: '호박가면', priority: 20,
    desc: '공격 카드를 3회 사용할 때마다 독검 1을 얻습니다.',
    onInit: (inst) => { inst.state = { count: 0 }; },
    onCardPlayed: (engine, owner, card, target, isReplay, inst) => {
      if (card.type === 'ATTACK') {
        inst.state.count = (inst.state.count || 0) + 1;
        if (inst.state.count >= 3) {
          inst.state.count = 0;
          engine.emitLog(`🎃 [유물: 호박가면] 공격 3회 사용 -> 독검 1 획득`, 'log-passive');
          engine.statuses.apply(owner, owner, 'VIPER_BLADE', 1);
        }
      }
    }
  },
  '025': {
    id: '025', name: '앙상한 눈사람 과자', priority: 20,
    desc: '자신이 바바야가를 얻을 때마다 1스택을 추가로 얻습니다.',
    modifyStatusReceivedStacks: (stacks, caster, target, statusId) => statusId === 'BABA_YAGA' ? stacks + 1 : stacks
  },
  '026': {
    id: '026', name: '영양제', priority: 20,
    desc: '[토끼의 투지]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '002' ? 0 : cost
  },
    '027': {
    id: '027', name: '뱀술', priority: 20,
    desc: '[독사검]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '014' ? 0 : cost
  },
  '028': {
    id: '028', name: '빙하코트', priority: 20,
    desc: '자신이 방어도를 얻을 때마다 +5 추가로 얻습니다.',
    modifyArmorGained: (amount) => amount + 5
  },
  '029': {
    id: '029', name: '고독', priority: 20,
    desc: '매 전투 첫 턴 시작 시 도깨비바늘 1을 얻고, 도깨비바늘의 스택당 피해량이 5에서 7로 증가합니다.',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1) {
        engine.emitLog(`🏺 [유물: 고독] 첫 턴 도깨비바늘 1 획득!`, 'log-passive');
        engine.statuses.apply(owner, owner, 'GOBLIN_NEEDLE', 1);
      }
    }
  },
  '030': {
    id: '030', name: '센마의 털옷', priority: 20,
    desc: '자신의 턴 종료 시 방어도가 40 이상이면 도깨비바늘 1을 얻습니다.',
    onPlayerTurnEnd: (engine, owner) => {
      if (owner.armor >= 40) {
        engine.emitLog(`🏺 [유물: 센마의 털옷] 방어도 40+ 유지 -> 도깨비바늘 1 획득!`, 'log-passive');
        engine.statuses.apply(owner, owner, 'GOBLIN_NEEDLE', 1);
      }
    }
  },
  '031': {
    id: '031', name: '빵가루', priority: 20,
    desc: '[토끼굴의 기억]의 코스트가 1 감소합니다.',
    modifyCardCost: (cost, card) => card.id === '016' ? cost - 1 : cost
  },
  '032': {
    id: '032', name: '털모자', priority: 20,
    desc: '[나팔소리]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '018' ? 0 : cost
  },
  '033': {
    id: '033', name: '가죽장갑', priority: 20,
    desc: '[토끼풀]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '022' ? 0 : cost
  },
  '034': {
    id: '034', name: '요술망치', priority: 20,
    desc: '[반격]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '007' ? 0 : cost
  },
  '035': {
    id: '035', name: '사과사탕', priority: 20,
    desc: '[공평한 카라보스]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '015' ? 0 : cost
  },
  '036': {
    id: '036', name: '육포', priority: 20,
    desc: '[저주]의 코스트가 0이 됩니다.',
    modifyCardCost: (cost, card) => card.id === '003' ? 0 : cost
  },
  '037': {
    id: '037', name: '온기가 남은 검집', priority: 20,
    desc: '묘지에 있는 카드를 가져오거나 재사용할 때, 해당 카드 1장당 방어도 +5 획득',
    onGraveyardCardAccess: (engine, owner, count) => {
      if (count > 0) {
        const total = count * 5;
        engine.emitLog(`🏺 [유물: 온기가 남은 검집] 묘지 연계(${count}장) -> 방어도 +${total}`, 'log-passive');
        engine.gainArmor(owner, total, '온기가 남은 검집');
      }
    }
  },
  '038': {
    id: '038', name: '갈대우산', priority: 20,
    desc: '매 전투 첫 턴 시작 시 폭풍검 1장을 뽑고 코스트 -1',
    modifyCardCost: (cost, card) => card.id === '047' ? cost - 1 : cost,
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1) {
        const idx = owner.deck.findIndex(c => c.id === '047');
        if (idx !== -1) {
          const [card] = owner.deck.splice(idx, 1);
          owner.hand.push(card);
          engine.emitLog(`🏺 [유물: 갈대우산] 덱에서 [폭풍검] 1장을 추가로 뽑았습니다!`, 'log-passive');
        }
      }
    }
  },
  '039': {
    id: '039', name: '제복', priority: 20,
    desc: '적에게 [계약]이 걸려 있는 동안 자신이 받는 피해(체력 상실 제외)가 20% 감소합니다.',
    modifyIncomingDamage: (packet, engine, owner) => {
      const opp = engine.getOpponent(owner);
      const hasContract = opp && (engine.statuses.get(opp, 'CONTRACT')?.stacks || 0) > 0;
      if (hasContract && packet.amount > 0) {
        packet.amount = Math.floor(packet.amount * 0.8);
        packet.logs.push('제복(-20%)');
      }
    }
  },
  '040': {
    id: '040', name: '육식가이드북', priority: 20,
    desc: '적이 [출혈]로 피해를 입을 때마다 자신의 HP를 4 회복합니다.',
    onOpponentBleedDamage: (engine, owner) => {
      if (owner.hp > 0) {
        engine.emitLog(`📖 [유물: 육식가이드북] 적 출혈 피해 반응 -> HP +4`, 'log-passive');
        engine.heal(owner, 4, '육식가이드북');
      }
    }
  }
};
