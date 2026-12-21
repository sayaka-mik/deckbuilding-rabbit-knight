import { RNG } from '../core/rng.js';
import { STATUS_CATEGORY } from './constants.js';
import { StatusDB } from './statuses.js';

// 특성
export const TraitDB = {
  '001': {
    id: '001', name: '빳빳한 털', priority: 10,
    desc: '최대 HP +50, 층을 오를 때마다 HP 5 회복',
    onAcquire: (runState) => {
      runState.maxHp += 50;
      runState.hp += 50;
    },
    onRemove: (runState) => {
      runState.maxHp = Math.max(1, runState.maxHp - 50);
      runState.hp = Math.min(runState.hp, runState.maxHp);
    },
    onAdvanceFloor: (runState) => {
      runState.hp = Math.min(runState.maxHp, runState.hp + 5);
    }
  },
  '002': {
    id: '002', name: '전술 도약', priority: 10,
    desc: '매 전투 첫 턴 손패에 스텝 밟기 1장 생성',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1) {
        const stepCard = engine.createCardInstance('023');
        stepCard.isTemporary = true;
        owner.hand.push(stepCard);
        engine.emitLog(`🧬 [특성: 전술 도약] 첫 턴 손패에 [스텝 밟기] 1장 생성!`, 'log-passive');
      }
    }
  },
  '003': {
    id: '003', name: '학자안경', priority: 10,
    desc: '전투 보상 카드 선택지 +1개(4택 1) 및 최대 덱 상한 24장으로 증가',
    modifyRewardCardChoices: (count) => count + 1,
    modifyMaxDeckSize: (max) => Math.max(max, 24)
  },
  '004': {
    id: '004', name: '빠른 발굽', priority: 10,
    desc: '최대 활력 5, 이월 상한 2로 증가, 최대 HP -50',
    onAcquire: (runState) => {
      runState.maxHp = Math.max(1, runState.maxHp - 50);
      runState.hp = Math.min(runState.hp, runState.maxHp);
    },
    onRemove: (runState) => {
      runState.maxHp += 50;
    },
    modifyMaxEnergy: (maxE) => Math.max(maxE, 5),
    modifyMaxCarryOver: (carry) => Math.max(carry, 2)
  },
  '005': {
    id: '005', name: '천무지체', priority: 10,
    desc: '2턴마다 손패 1장 코스트 0 취급',
    onPlayerTurnPostDraw: (engine, owner, turn) => {
      if (turn % 2 === 0 && owner.hand.length > 0) {
        const candidates = owner.hand.filter(c => engine.getEffectiveCost(owner, c) > 0);
        const targetCard = RNG.pickRandom(candidates.length > 0 ? candidates : owner.hand);
        if (targetCard) {
          targetCard.turnCostOverride = 0;
          engine.emitLog(`🧬 [특성: 천무지체] ${turn}턴 발동 -> 손패의 [${targetCard.name}] 이번 턴 코스트 0!`, 'log-passive');
        }
      }
    }
  },
  '006': {
    id: '006', name: '초반 스퍼트', priority: 10,
    desc: '매 전투 첫 턴 카드를 1장 추가로 뽑음',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1) {
        engine.emitLog(`🧬 [특성: 초반 스퍼트] 첫 턴 추가 1드로우!`, 'log-passive');
        engine.drawCards(owner, 1);
      }
    }
  },
  '007': {
    id: '007', name: '두꺼운 가죽', priority: 10,
    desc: '최대 HP +30',
    onAcquire: (runState) => {
      runState.maxHp += 30;
      runState.hp += 30;
    },
    onRemove: (runState) => {
      runState.maxHp = Math.max(1, runState.maxHp - 30);
      runState.hp = Math.min(runState.hp, runState.maxHp);
    }
  },
  '008': {
    id: '008', name: '잔머리', priority: 10,
    desc: '매 전투 첫 턴 기습 꼼수 발동 (자신: 방어 6, 독검 1, 재생 1 / 적: 출혈 1, 저주 1, 뇌진탕 1)',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1) {
        engine.emitLog(`🧬 [특성: 잔머리] 기습 꼼수 발동!`, 'log-passive');
        engine.gainArmor(owner, 6, '잔머리');
        engine.statuses.apply(owner, owner, 'VIPER_BLADE', 1);
        engine.statuses.apply(owner, owner, 'REGEN', 1);
        if (engine.enemy && engine.enemy.hp > 0) {
          engine.statuses.apply(owner, engine.enemy, 'BLEED', 1);
          engine.statuses.apply(owner, engine.enemy, 'CURSE', 1);
          engine.statuses.apply(owner, engine.enemy, 'CONCUSSION', 1);
        }
      }
    }
  },
  '009': {
    id: '009', name: '건강 호흡법', priority: 10,
    desc: '매 2턴 시작 시 방어도 +18 획득',
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn % 2 === 0) {
        engine.emitLog(`🧬 [특성: 건강 호흡법] ${turn}턴 방어도 +18`, 'log-passive');
        engine.gainArmor(owner, 18, '건강 호흡법');
      }
    }
  },
  '010': {
    id: '010', name: '약초 채집가', priority: 10,
    desc: '층을 오를 때마다 HP 10 회복, 최대 HP -40',
    onAcquire: (runState) => {
      runState.maxHp = Math.max(1, runState.maxHp - 40);
      runState.hp = Math.min(runState.hp, runState.maxHp);
    },
    onRemove: (runState) => {
      runState.maxHp += 40;
    },
    onAdvanceFloor: (runState) => {
      runState.hp = Math.min(runState.maxHp, runState.hp + 10);
    }
  },
  '011': {
    id: '011', name: '탐욕스런 앞니', priority: 10,
    desc: '매 턴 덱의 모든 카드를 뽑습니다. 최대 활력 -1, 매 턴 활력 회복 -1',
    modifyMaxEnergy: (maxE) => Math.max(1, maxE - 1),
    modifyEnergyRecovery: (rec) => Math.max(0, rec - 1),
    onPlayerTurnPostDraw: (engine, owner, turn) => {
      if (owner.deck.length > 0) {
        engine.emitLog(`🧬 [특성: 탐욕스런 앞니] 덱의 남은 카드를 모두 뽑습니다!`, 'log-passive');
        engine.drawCards(owner, owner.deck.length);
      }
    }
  },
  '012': {
    id: '012', name: '적응형 두뇌', priority: 11, // 천무지체(10)보다 뒤에 발동하도록 우선순위(11) 부여
    desc: '매 턴 시작 시 코스트가 1 이상인 카드 1장의 코스트를 이번 턴 동안 1 감소시킵니다.',
    onPlayerTurnPostDraw: (engine, owner, turn) => {
      if (owner.hand.length > 0) {
        // 이미 0코스트인 카드(천무지체 적용분 포함)는 후보에서 제외
        const candidates = owner.hand.filter(c => engine.getEffectiveCost(owner, c) >= 1);
        if (candidates.length > 0) {
          const targetCard = RNG.pickRandom(candidates);
          targetCard.turnCostMod = (targetCard.turnCostMod || 0) - 1;
          engine.emitLog(`🧬 [특성: 적응형 두뇌] 이번 턴 [${targetCard.name}] 코스트 -1!`, 'log-passive');
        }
      }
    }
  },
  '013': {
    id: '013', name: '검은 체질', priority: 10,
    desc: '자신이 버프 또는 디버프를 얻을 때마다 부여 스택이 +1 증가합니다.',
    modifyStatusReceivedStacks: (stacks, caster, target, statusId) => {
      const cat = StatusDB[statusId]?.category;
      if (cat === STATUS_CATEGORY.BUFF || cat === STATUS_CATEGORY.DEBUFF) {
        return stacks + 1;
      }
      return stacks;
    }
  },
  '014': {
    id: '014', name: '사도묘', priority: 10,
    desc: '전투 입장 시 [의념:승천자](난투, 실명, 뇌진탕 면역)를 얻습니다. 최대 HP -30',
    onAcquire: (runState) => {
      runState.maxHp = Math.max(1, runState.maxHp - 30);
      runState.hp = Math.min(runState.hp, runState.maxHp);
    },
    onRemove: (runState) => {
      runState.maxHp += 30;
    },
    onPlayerTurnStart: (engine, owner, turn) => {
      if (turn === 1) {
        engine.emitLog(`🧬 [특성: 사도묘] [의념:승천자] 발현!`, 'log-passive');
        engine.statuses.setOrMaxContext(owner, 'CTX_ASCENDANT', 1);
      }
    }
  },
  '015': {
    id: '015', name: '채권자', priority: 10,
    desc: '자신의 턴 시작 시 적이 보유한 디버프 종류당 방어도 +6을 얻습니다.',
    onPlayerTurnStart: (engine, owner) => {
      if (!engine.enemy || engine.enemy.hp <= 0) return;
      const debuffTypes = engine.enemy.statuses.filter(
        s => StatusDB[s.id]?.category === STATUS_CATEGORY.DEBUFF && s.stacks > 0
      ).length;
      if (debuffTypes > 0) {
        const armorAmt = debuffTypes * 6;
        engine.emitLog(`🧬 [특성: 채권자] 적 디버프 ${debuffTypes}종 공명 -> 방어도 +${armorAmt}`, 'log-passive');
        engine.gainArmor(owner, armorAmt, '채권자');
      }
    }
  },
  '016': {
    id: '016', name: '도굴꾼', priority: 10,
    desc: '유물을 획득할 때마다 무작위 유물 선택 기회를 1회 추가로 얻습니다.',
    onRelicAcquired: (rogueManager, rewardQueue, isBonus) => {
      if (!isBonus) {
        rewardQueue.unshift({
          type: 'RELIC',
          isBonus: true,
          note: '⛏️ [특성: 도굴꾼] 추가 유물 보상 (2택 1)'
        });
      }
    }
  }
};
