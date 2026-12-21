import { RNG } from '../core/rng.js';
import { DamagePacket } from '../core/damagePacket.js';
import { EngineConfig, DAMAGE_TYPE, STATUS_CATEGORY } from './constants.js';
import { StatusDB, RANDOM_BUFF_DEBUFF_POOL } from './statuses.js';
import { StorySequencer } from '../game/storySequencer.js';
import { AppUI } from '../ui/appUI.js';

/**
 * ============================================================================
 * 4. 카드 DB (CardDB) & 적 DB (EnemyDB)
 * ============================================================================
 */
// 카드 45종
export const CardDB = {
  '001': { id: '001', name: '연속 때리기', cost: 1, type: 'ATTACK', hits: 2, desc: '타수 2, 적에게 물리 데미지를 10 입힙니다', play: (engine, u, t) => engine.executeAttack(u, t, 10) },
  '002': {
    id: '002', name: '토끼의 투지', cost: 1, type: 'MAGIC', hits: 0,
    desc: '이번 턴 1코스트 공격 카드 타수 +1. [의념:폭풍우]를 보유하고 있다면 대신 폭풍우를 1 획득합니다.',
    play: (engine, u) => {
      if (engine.statuses.get(u, 'CTX_TEMPEST')) {
        engine.statuses.apply(u, u, 'CTX_TEMPEST', 1);
      } else {
        engine.statuses.apply(u, u, 'CTX_FIGHTING_SPIRIT', 1);
      }
    }
  },
  '003': { id: '003', name: '저주', cost: 1, type: 'MAGIC', hits: 0, desc: '적에게 저주 5 부여', play: (engine, u, t) => engine.statuses.apply(u, t, 'CURSE', 5) },
  '004': {
    id: '004', name: '강제정산', cost: 3, type: 'MAGIC', hits: 0,
    desc: '적의 출혈·저주·모든 버프·방어도를 제거하고, 합산 수치(출혈·저주 잔여 총피해 + 방어도 1당 1 + 버프 스택당 8)만큼 물리 데미지를 입힙니다. 제거할 대상이 없을 시 활력 +1, 1장 드로우',
    play: (engine, u, t) => {
      let dmg = 0;
      let removed = false;
      const refunds = [];
      const hasUnfairContract = u.relics.some(r => r.id === '020');

      // 1. 출혈·저주 정산 및 제거
      ['BLEED', 'CURSE'].forEach(id => {
        const inst = engine.statuses.get(t, id);
        if (inst && inst.stacks > 0) {
          const lost = engine.statuses.removeSpecific(t, id, u);
          if (lost > 0) {
            dmg += StatusDB[id].calcNaturalTotalDamage(lost);
            removed = true;
            if (hasUnfairContract) {
              const half = Math.floor(lost * 0.5);
              if (half > 0) refunds.push({ id, stacks: half });
            }
          }
        }
      });

      // 2. 적의 모든 버프 제거 (스택당 +8)
      const buffRes = engine.statuses.removeAll(t, [STATUS_CATEGORY.BUFF], u);
      if (buffRes.removedStacks > 0) {
        dmg += buffRes.removedStacks * 8;
        removed = true;
      }

      // 3. 적의 방어도 제거 (1당 +1)
      if (t.armor > 0) {
        const seizedArmor = t.armor;
        t.armor = 0;
        dmg += seizedArmor;
        removed = true;
        engine.emitFloatingText(t, '방어 압류', 'fct-red');
        engine.emitLog(`💥 [강제정산] ${t.name}의 방어도 ${seizedArmor} 압류!`, 'log-sys');
      }

      if (removed) {
        engine.dealDamage(new DamagePacket({
          source: u, target: t, amount: dmg,
          type: DAMAGE_TYPE.PHYSICAL, isStrike: false, reason: '강제정산'
        }));
        if (!engine.combatEnded && refunds.length > 0) {
          refunds.forEach(r => {
            engine.emitLog(`📑 [유물: 부당계약서] [${StatusDB[r.id].name} ${r.stacks}] 스택 재부여!`, 'log-passive');
            engine.statuses.apply(u, t, r.id, r.stacks);
          });
        }
      } else {
        engine.recoverEnergy(u, 1);
        engine.drawCards(u, 1);
      }
    }
  },
  '005': { id: '005', name: '출혈', cost: 1, type: 'MAGIC', hits: 0, desc: '적에게 출혈 2 부여', play: (engine, u, t) => engine.statuses.apply(u, t, 'BLEED', 2) },
  '006': { id: '006', name: '보존계약', cost: 2, type: 'MAGIC', hits: 0, desc: '적에게 계약 2 부여', play: (engine, u, t) => engine.statuses.apply(u, t, 'CONTRACT', 2) },
  '007': { id: '007', name: '반격', cost: 1, type: 'MAGIC', hits: 0, desc: '자신에게 도깨비바늘 1 부여', play: (engine, u) => engine.statuses.apply(u, u, 'GOBLIN_NEEDLE', 1) },
  '008': {
    id: '008', name: '토끼기사의 지혜', cost: 2, type: 'ATTACK', hits: 0,
    desc: '사용 후 묘지로 갈 때 적에게 물리 40 피해. [의념:기사도] 1을 획득합니다.',
    play: (engine, u, t, isReplay) => {
      // 끼토산/금고 재사용 시에도 설정이 켜져 있으면 동일하게 발동
      if (isReplay && EngineConfig.TRIGGER_GRAVEYARD_EFFECT_ON_REPLAY) {
        CardDB['008'].onEnterGraveyardFromPlay(engine, u, t);
      }
    },
    onEnterGraveyardFromPlay: (engine, u, t) => {
      const chivalry = engine.statuses.get(u, 'CTX_CHIVALRY')?.stacks || 0;
      const dmg = 40 + (chivalry * 8);
      engine.dealDamage(new DamagePacket({
        source: u, target: t, amount: dmg,
        type: DAMAGE_TYPE.PHYSICAL, isStrike: false,
        reason: chivalry > 0 ? `토끼기사의 지혜 (기사도+${chivalry * 8})` : '토끼기사의 지혜'
      }));
      if (!engine.combatEnded) {
        engine.statuses.apply(u, u, 'CTX_CHIVALRY', 1);
      }
    }
  },
  '009': { id: '009', name: '숭고', cost: 1, type: 'MAGIC', hits: 0, desc: '자신의 랜덤 디버프 1개 제거', play: (engine, u) => engine.statuses.removeRandom(u, STATUS_CATEGORY.DEBUFF) },
  '010': { id: '010', name: '얼음방패', cost: 1, type: 'MAGIC', hits: 0, desc: '자신에게 방어도 18 부여', play: (engine, u) => engine.gainArmor(u, 18, '얼음방패') },
  '011': {
    id: '011', name: '용자의 행운', cost: 1, type: 'ATTACK', hits: 1,
    desc: '타수 1, 물리 데미지 10~30. 수치가 30 이상이 나오면 활력 +1 회복 및 카드 1장 드로우',
    play: (engine, u, t) => {
      const hasBlackTag = u.relics.some(r => r.id === '022');
      engine.executeAttack(
        u, t,
        () => hasBlackTag ? 35 : RNG.randInt(10, 30),
        engine.activeCard,
        null,
        (hitIdx, totalHits, finalDmg) => {
          if (finalDmg >= 30) {
            engine.emitLog(`🍀 [용자의 행운] 대박! 활력 +1 회복 및 카드 1장 드로우!`, 'log-sys');
            engine.recoverEnergy(u, 1);
            engine.drawCards(u, 1);
          }
        }
      );
    }
  },
  '012': {
    id: '012', name: '착란', cost: 1, type: 'MAGIC', hits: 0,
    desc: '적에게 착란 1 부여, 자신이 방어도 9 획득',
    play: (engine, u, t) => {
      engine.statuses.apply(u, t, 'DELIRIUM', 1);
      engine.gainArmor(u, 9, '착란');
    }
  },
  '013': {
    id: '013', name: '복수', cost: 1, type: 'ATTACK', hits: 1,
    desc: '타수 1, 적에게 물리데미지 1 x (누적 피격 횟수)를 입힙니다. 예상 데미지 140 이상 시 비용 +1, 300 이상 시 +2',
    modifySelfCost: (baseCost, engine, u) => {
      const dmg = u.runTrackers.hitTakenCount;
      if (dmg >= 300) return baseCost + 2;
      if (dmg >= 140) return baseCost + 1;
      return baseCost;
    },
    play: (engine, u, t) => {
      const mult = (AppUI.mode === 'STORY' && StorySequencer.activeChapter?.id === 'stage_1_1') ? 8 : 1;
      engine.executeAttack(u, t, mult * u.runTrackers.hitTakenCount);
    }
  },
  '014': { id: '014', name: '독사검', cost: 1, type: 'MAGIC', hits: 0, desc: '자신에게 [독검] 3 부여', play: (engine, u) => engine.statuses.apply(u, u, 'VIPER_BLADE', 3) },
  '015': {
    id: '015', name: '공평한 카라보스', cost: 1, type: 'MAGIC', hits: 0,
    desc: '적의 랜덤 버프 1개를 제거하고, 자신이 그 버프를 1스택 얻습니다.',
    play: (engine, u, t) => {
      const buffs = t.statuses.filter(s => StatusDB[s.id]?.category === STATUS_CATEGORY.BUFF && s.stacks > 0);
      if (buffs.length === 0) {
        engine.emitLog(`⚖️ [공평한 카라보스] 대상에게 제거할 버프가 없습니다.`, 'log-sys');
        return;
      }
      const pick = RNG.pickRandom(buffs);
      const lost = engine.statuses.changeStacks(t, pick, -pick.stacks, 'REMOVE', u);
      if (lost > 0) engine.statuses.apply(u, u, pick.id, 1);
    }
  },
  '016': { id: '016', name: '토끼굴의 기억', cost: 2, type: 'MAGIC', hits: 0, desc: '자신에게 인내 4 부여', play: (engine, u) => engine.statuses.apply(u, u, 'PATIENCE', 4) },
  '017': {
    id: '017', name: '설산의 독배', cost: 1, type: 'MAGIC', hits: 0, desc: '자신에게 물리데미지 25, HP 회복 12',
    play: (engine, u) => { engine.dealDamage(new DamagePacket({ source: u, target: u, amount: 25, type: DAMAGE_TYPE.PHYSICAL, isStrike: false, reason: '설산의 독배(자해)' })); engine.heal(u, 12, '설산의 독배'); }
  },
  '018': { id: '018', name: '나팔소리', cost: 1, type: 'MAGIC', hits: 0, desc: '덱에서 얼음방패 1장을 뽑고 활력 1 회복', play: (engine, u) => { engine.drawSpecificFromDeck(u, c => c.id === '010', '얼음방패'); engine.recoverEnergy(u, 1); } },
  '019': {
    id: '019', name: '얼어붙은 바다여', cost: 3, type: 'MAGIC', hits: 0,
    desc: '자신에게 물리 20, 적에게 물리 40, 모두가 현재 체력의 20% 상실, 이후 자신이 방어도 30 획득',
    play: (engine, u, t) => {
      engine.dealDamage(new DamagePacket({ source: u, target: u, amount: 20, type: DAMAGE_TYPE.PHYSICAL, isStrike: false, reason: '얼어붙은 바다여(자해)' }));
      engine.dealDamage(new DamagePacket({ source: u, target: u, amount: Math.floor(u.hp * 0.2), type: DAMAGE_TYPE.HP_LOSS, isStrike: false, reason: '얼어붙은 바다여(자해 상실)' }));
      if (!engine.combatEnded) {
        engine.dealDamage(new DamagePacket({ source: u, target: t, amount: 40, type: DAMAGE_TYPE.PHYSICAL, isStrike: false, reason: '얼어붙은 바다여(물리)' }));
        engine.dealDamage(new DamagePacket({ source: u, target: t, amount: Math.floor(t.hp * 0.2), type: DAMAGE_TYPE.HP_LOSS, isStrike: false, reason: '얼어붙은 바다여(상실)' }));
      }
      if (!engine.combatEnded) {
        engine.gainArmor(u, 30, '얼어붙은 바다여');
      }
    }
  },
  '020': {
    id: '020', name: '무지몽매', cost: 2, type: 'MAGIC', hits: 0,
    desc: '모두에게 난투 3 부여. 자신의 버프가 1개 이상이면 코스트 1 감소',
    modifySelfCost: (baseCost, engine, u) => {
      const buffs = u.statuses.filter(s => StatusDB[s.id]?.category === STATUS_CATEGORY.BUFF && s.stacks > 0);
      return buffs.length >= 1 ? baseCost - 1 : baseCost;
    },
    play: (engine, u, t) => {
      engine.statuses.apply(u, u, 'BRAWL', 3);
      engine.statuses.apply(u, t, 'BRAWL', 3);
    }
  },
  '021': { id: '021', name: '감각 개화', cost: 1, type: 'MAGIC', hits: 0, desc: '덱에서 카드 2장 드로우', play: (engine, u) => engine.drawCards(u, 2) },
  '022': { id: '022', name: '토끼풀', cost: 1, type: 'MAGIC', hits: 0, desc: '자신에게 재생 3 부여, 덱에서 카드 1장 드로우', play: (engine, u) => { engine.statuses.apply(u, u, 'REGEN', 3); engine.drawCards(u, 1); } },
  '023': { id: '023', name: '스텝 밟기', cost: 0, type: 'MAGIC', hits: 0, desc: '자신의 활력 1 회복', play: (engine, u) => engine.recoverEnergy(u, 1) },
  '024': {
    id: '024', name: '끼토산', cost: 1, type: 'MAGIC', hits: 0, desc: '가장 최근에 묘지로 간 이 카드 이외의 카드를 재사용',
    play: (engine, u, t) => {
      const last = u.combatTrackers.lastGraveyardCard;
      if (last && last.id !== '024') {
        engine.resolveCardEffect(last, u, t, true);
        engine.notifyGraveyardCardAccess(u, 1);
      }
    }
  },
  '025': {
    id: '025', name: '토끼남작의 이빨', cost: 1, type: 'ATTACK', hits: 2,
    desc: '타수 2, 물리 6, 타격 적중 시마다 HP +3 회복',
    play: (engine, u, t) => {
      engine.executeAttack(u, t, 6, engine.activeCard, null, () => {
        if (u.hp > 0) engine.heal(u, 3, '토끼남작의 이빨');
      });
    }
  },
  '026': {
    id: '026', name: '실명', cost: 2, type: 'MAGIC', hits: 0,
    desc: '모두에게 실명 2 부여, 자신에게 재생 2 부여 및 카드 1장 드로우',
    play: (engine, u, t) => {
      engine.statuses.apply(u, u, 'BLIND', 2);
      engine.statuses.apply(u, t, 'BLIND', 2);
      engine.statuses.apply(u, u, 'REGEN', 2);
      engine.drawCards(u, 1);
    }
  },
  '027': {
    id: '027', name: '전화위복', cost: 1, type: 'MAGIC', hits: 0,
    desc: '자신에게 방어도 8 부여. 다음 내 턴 종료까지 피해를 입을 때마다 카드를 1장을 더 뽑습니다.',
    play: (engine, u) => {
      engine.gainArmor(u, 8, '전화위복');
      engine.statuses.setOrMaxContext(u, 'CTX_BLESSING_IN_DISGUISE', 2);
    }
  },
  '028': {
    id: '028', name: '토끼시종의 부름', cost: 1, type: 'ATTACK', hits: 1,
    desc: '물리 7, 묘지에 있는 토끼기사의 지혜를 모두 손으로 가져오고 이번 턴 코스트 -1 (없을 시 1장 드로우)',
    play: (engine, u, t) => {
      engine.executeAttack(u, t, 7);
      const wisdoms = u.graveyard.filter(c => c.id === '008');
      if (wisdoms.length > 0) {
        wisdoms.forEach(c => {
          u.graveyard.splice(u.graveyard.indexOf(c), 1);
          c.turnCostMod = (c.turnCostMod || 0) - 1;
          u.hand.push(c);
        });
        engine.emitLog(`📯 [토끼시종의 부름] 묘지에서 [토끼기사의 지혜] ${wisdoms.length}장을 회수했습니다! (이번 턴 코스트 -1)`, 'log-sys');
        engine.notifyGraveyardCardAccess(u, wisdoms.length);
      } else {
        engine.drawCards(u, 1);
      }
    }
  },
  '029': {
    id: '029', name: '눈사태', cost: 2, type: 'MAGIC', hits: 0,
    desc: '자신이 바바야가 2, 방어도 15 획득',
    play: (engine, u) => {
      engine.statuses.apply(u, u, 'BABA_YAGA', 2);
      engine.gainArmor(u, 15, '눈사태');
    }
  },
  '030': {
    id: '030', name: '안개얼음성채', cost: 3, type: 'MAGIC', hits: 0,
    desc: '방어도 15 획득, 다음 내 턴 종료까지 입는 모든 피해가 -25 감소',
    play: (engine, u) => {
      engine.gainArmor(u, 15, '안개얼음성채');
      engine.statuses.setOrMaxContext(u, 'CTX_MIST_FORTRESS', 2);
    }
  },
  '031': {
    id: '031', name: '굴절', cost: 3, type: 'MAGIC', hits: 0,
    desc: '적의 버프/디버프 스택을 모두 제거합니다. 제거 수치만큼 저주, 절반만큼 착란 부여',
    play: (engine, u, t) => {
      const { removedStacks } = engine.statuses.removeAll(t, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], u);
      if (removedStacks > 0) {
        engine.statuses.apply(u, t, 'CURSE', removedStacks);
        const delStacks = Math.floor(removedStacks * 0.5);
        if (delStacks > 0) engine.statuses.apply(u, t, 'DELIRIUM', delStacks);
      }
    }
  },
  '032': {
    id: '032', name: '참을성 없는 설리반', cost: 2, type: 'MAGIC', hits: 0,
    desc: '자신에게 설리반 2 부여. 자신이 이미 설리반 보유했다면 코스트 -1, 설리반을 즉시 해제(적에게 뇌진탕 3)',
    modifySelfCost: (baseCost, engine, u) => {
      const sul = engine.statuses.get(u, 'SULLIVAN');
      return (sul && sul.stacks > 0) ? baseCost - 1 : baseCost;
    },
    play: (engine, u) => {
      const existing = engine.statuses.get(u, 'SULLIVAN');
      if (existing && existing.stacks > 0) {
        engine.emitLog(`⚡ [참을성 없는 설리반] 인내심이 바닥나 설리반을 즉시 폭발시킵니다!`, 'log-sys');
        engine.statuses.changeStacks(u, existing, -existing.stacks, 'DISPEL');
      } else {
        engine.statuses.apply(u, u, 'SULLIVAN', 2);
      }
    }
  },
  '033': {
    id: '033', name: '산토끼습격', cost: 1, type: 'ATTACK', hits: 2,
    desc: '타수 2, 물리 5, 홀수 타격 시 출혈 1 부여, 짝수 타격 시 방어도 +4 획득',
    play: (engine, u, t) => {
      engine.executeAttack(u, t, 5, engine.activeCard, null, (hitIdx) => {
        if (hitIdx % 2 === 0) {
          if (t && t.hp > 0) engine.statuses.apply(u, t, 'BLEED', 1);
        } else {
          engine.gainArmor(u, 4, '산토끼습격');
        }
      });
    }
  },
  '034': {
    id: '034', name: '체온교환', cost: 2, type: 'MAGIC', hits: 0,
    desc: '적의 방어도를 0으로 만들고, (제거한 방어도의 절반+5)만큼 자신이 방어도 획득, 적에게 물리 데미지',
    play: (engine, u, t) => {
      const val = Math.floor(t.armor / 2) + 5;
      t.armor = 0;
      engine.gainArmor(u, val, '체온교환');
      engine.dealDamage(new DamagePacket({ source: u, target: t, amount: val, type: DAMAGE_TYPE.PHYSICAL, isStrike: false, reason: '체온교환' }));
    }
  },
  '035': {
    id: '035', name: '토끼제독의 모자', cost: 1, type: 'ATTACK', hits: 3,
    desc: '타수 3, 물리 3, 타격마다 자신에게 랜덤 버프/디버프 1 부여',
    play: (engine, u, t) => {
      engine.executeAttack(u, t, 3, engine.activeCard, null, () => {
        const pick = RANDOM_BUFF_DEBUFF_POOL[RNG.randInt(0, RANDOM_BUFF_DEBUFF_POOL.length - 1)];
        engine.statuses.apply(u, u, pick, 1);
      });
    }
  },
  '036': {
    id: '036', name: '환영모자', cost: 0, type: 'MAGIC', hits: 0,
    desc: '덱에서 착란 1장을 뽑는다, 자신에게 재생 1 부여',
    play: (engine, u) => {
      engine.drawSpecificFromDeck(u, c => c.id === '012', '착란');
      engine.statuses.apply(u, u, 'REGEN', 1);
    }
  },
  '037': {
    id: '037', name: '살랑거리는 토끼귀', cost: 1, type: 'ATTACK', hits: 1,
    desc: '타수 1, 물리 10, 적에게 걸린 디버프 종류당 방어도 +8 획득',
    play: (engine, u, t) => {
      engine.executeAttack(u, t, 10, engine.activeCard, null, () => {
        const debuffTypes = t.statuses.filter(
          s => StatusDB[s.id]?.category === STATUS_CATEGORY.DEBUFF && s.stacks > 0
        ).length;
        if (debuffTypes > 0) {
          engine.gainArmor(u, debuffTypes * 8, '살랑거리는 토끼귀');
        }
      });
    }
  },
  '038': {
    id: '038', name: '버니합', cost: 1, type: 'ATTACK', hits: 1,
    desc: '타수 1, 물리 8, 적에게 걸린 디버프 총 스택 × 3 추가 물리 피해',
    play: (engine, u, t) => {
      engine.executeAttack(u, t, 8, engine.activeCard, null, () => {
        const totalStacks = t.statuses
          .filter(s => StatusDB[s.id]?.category === STATUS_CATEGORY.DEBUFF && s.stacks > 0)
          .reduce((sum, s) => sum + s.stacks, 0);
        if (totalStacks > 0) {
          engine.dealDamage(new DamagePacket({
            source: u, target: t, amount: totalStacks * 3,
            type: DAMAGE_TYPE.PHYSICAL, isStrike: false, isBonus: true, reason: '버니합(추가 피해)'
          }));
        }
      });
    }
  },
  '039': {
    id: '039', name: '토끼마녀의 금고', cost: 3, type: 'MAGIC', hits: 0,
    desc: '묘지의 금고를 제외한 모든 마법 카드를 재사용합니다, 자신에게 뇌진탕 2 부여',
    play: (engine, u, t) => {
      const snap = u.graveyard.filter(c => c.type === 'MAGIC' && c.id !== '039');
      snap.forEach(c => engine.resolveCardEffect(c, u, t, true));
      if (!engine.combatEnded && snap.length > 0) {
        engine.notifyGraveyardCardAccess(u, snap.length);
      }
      engine.statuses.apply(u, u, 'CONCUSSION', 2);
    }
  },
  '040': {
    id: '040', name: '희망의 기사', cost: 1, type: 'ATTACK', hits: 1, desc: '타수 1, 물리 6, 모두의 버프/디버프 제거. 7스택 이상 제거 시 추가 77 물리피해',
    play: (engine, u, t) => {
      const isStory1_2 = (AppUI.mode === 'STORY' && StorySequencer.activeChapter?.id === 'stage_1_2');
      const r1 = engine.statuses.removeAll(u, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], u);
      const r2 = engine.statuses.removeAll(t, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], u);
      const cnt = EngineConfig.COUNT_REMOVED_BY_STACKS ? (r1.removedStacks + r2.removedStacks) : (r1.removedCount + r2.removedCount);
      engine.executeAttack(u, t, isStory1_2 ? 0 : 6);
      if (cnt >= 7 && !isStory1_2) {
        engine.dealDamage(new DamagePacket({ source: u, target: t, amount: 77, type: DAMAGE_TYPE.PHYSICAL, isStrike: false, isBonus: true, reason: '희망의 기사(추가 피해)' }));
      }
    }
  },
  '041': {
    id: '041', name: '토끼기사의 고집불통', cost: 0, type: 'MAGIC', hits: 0,
    desc: '덱에 있는 기본 코스트 2 카드를 모두 묘지로 보냅니다. 2장 이상 묘지로 보냈다면 원래 코스트가 1인 카드를 1장 뽑습니다.',
    play: (engine, u) => {
      const targets = u.deck.filter(c => c.cost === 2);
      if (targets.length > 0) {
        targets.forEach(c => {
          u.deck.splice(u.deck.indexOf(c), 1);
          engine.moveCardToGraveyard(u, c, false);
        });
        engine.emitLog(`😤 [토끼기사의 고집불통] 덱의 2코스트 카드 ${targets.length}장을 묘지로 보냈습니다.`, 'log-sys');
        if (targets.length >= 2) {
          engine.drawSpecificFromDeck(u, c => c.cost === 1, '기본 1코스트 카드');
        }
      } else {
        engine.emitLog(`😤 [토끼기사의 고집불통] 덱에 남은 2코스트 카드가 없습니다.`, 'log-sys');
      }
    }
  },
  '042': {
    id: '042', name: '생명보험', cost: 3, type: 'MAGIC', hits: 0,
    desc: '자신에게 보험 1 부여. 이미 보유 중이면 방어도 35 획득',
    play: (engine, u) => {
      const existing = engine.statuses.get(u, 'INSURANCE');
      if (!existing || existing.stacks <= 0) {
        engine.statuses.apply(u, u, 'INSURANCE', 1);
      } else {
        engine.gainArmor(u, 35, '생명보험(중복 보상)');
      }
    }
  },
  '043': {
    id: '043', name: 'Z O M', cost: 2, type: 'MAGIC', hits: 0,
    desc: '자신에게 언데드 2 부여',
    play: (engine, u) => engine.statuses.apply(u, u, 'UNDEAD', 2)
  },
  '044': {
    id: '044', name: '신성의식', cost: 3, type: 'MAGIC', hits: 0,
    excludeOnPlay: true,
    desc: '4턴 동안 디버프를 부여받지 않습니다. 사용 시 모든 [신성의식](덱, 묘지의 사본 포함)이 이번 전투에서 제외됩니다.',
    play: (engine, u) => {
      engine.statuses.setOrMaxContext(u, 'CTX_SEEKER', 4);
      engine.emitFx(u, 'fx-yellow');
      engine.emitFloatingText(u, '✨구도자!!', 'fct-white');

      let banished = 1; // 현재 사용한 카드 1장 포함
      ['hand', 'deck', 'graveyard'].forEach(zone => {
        for (let i = u[zone].length - 1; i >= 0; i--) {
          if (u[zone][i].id === '044') {
            u[zone].splice(i, 1);
            banished++;
          }
        }
      });
      if (u.combatTrackers.lastGraveyardCard?.id === '044') {
        u.combatTrackers.lastGraveyardCard = null;
      }
      engine.emitLog(`✨ [신성의식] 4턴간 디버프 면역! ([신성의식] 총 ${banished}장 전투 제외)`, 'log-sys');
    }
  },
  '045': {
    id: '045', name: '피해망상', cost: 0, type: 'MAGIC', hits: 0,
    desc: '자신에게 물리 8 피해를 5회 입힙니다. (피해망상의 타격에는 버프:도깨비바늘이 적용됩니다.) 자신의 방어도가 40 이상일 때 코스트 +2',
    modifySelfCost: (baseCost, engine, u) => u.armor >= 40 ? baseCost + 2 : baseCost,
    play: (engine, u) => {
      for (let i = 0; i < 5; i++) {
        if (engine.combatEnded) break;
        const pkt = new DamagePacket({
          source: u, target: u, amount: 8,
          type: DAMAGE_TYPE.PHYSICAL, isStrike: true,
          reason: `피해망상 (${i + 1}/5타)`
        });
        pkt.paranoiaRedirect = true;
        engine.dealDamage(pkt);
      }
    }
  },
  '046': {
    id: '046', name: '토끼시종의 만능 꾸러미', cost: 2, type: 'MAGIC', hits: 0,
    desc: '카드 1장을 뽑습니다. 방어도를 10~24 획득합니다. 자신이 랜덤 버프를 0~2개 획득하고, 적에게 랜덤 디버프를 0~1개 부여합니다.',
    play: (engine, u, t) => {
      // 1. 기본 순환 (1드로우)
      engine.drawCards(u, 1);

      // 2. 랜덤 방어도 (10 ~ 24)
      const armorAmt = RNG.randInt(10, 24);
      engine.gainArmor(u, armorAmt, '토끼시종의 만능 꾸러미');

      // 3. 자신에게 랜덤 버프 0~2개 (중복 허용)
      const buffPool = Object.keys(StatusDB).filter(k => StatusDB[k].category === STATUS_CATEGORY.BUFF);
      const buffCount = RNG.randInt(0, 2);
      for (let i = 0; i < buffCount; i++) {
        const bId = RNG.pickRandom(buffPool);
        if (bId) engine.statuses.apply(u, u, bId, 1);
      }

      // 4. 적에게 랜덤 디버프 0~1개
      if (t && t.hp > 0 && RNG.randInt(0, 1) === 1) {
        const debuffPool = Object.keys(StatusDB).filter(k => StatusDB[k].category === STATUS_CATEGORY.DEBUFF);
        const dId = RNG.pickRandom(debuffPool);
        if (dId) engine.statuses.apply(u, t, dId, 1);
      }
    }
  },
  '047': {
    id: '047', name: '폭풍검', cost: 3, type: 'MAGIC', hits: 0,
    excludeOnPlay: true,
    desc: '전투 종료 시까지 [의념:폭풍우] 1 획득. 사용 시 모든 [폭풍검](손패, 덱, 묘지의 사본 포함)이 이번 전투에서 제외됩니다.',
    play: (engine, u) => {
      engine.statuses.apply(u, u, 'CTX_TEMPEST', 1);

      let banished = 1; // 현재 사용한 카드 1장 포함
      ['hand', 'deck', 'graveyard'].forEach(zone => {
        for (let i = u[zone].length - 1; i >= 0; i--) {
          if (u[zone][i].id === '047') {
            u[zone].splice(i, 1);
            banished++;
          }
        }
      });
      if (u.combatTrackers.lastGraveyardCard?.id === '047') {
        u.combatTrackers.lastGraveyardCard = null;
      }
      engine.emitLog(`🌪️ [폭풍검] [의념:폭풍우] 각성! ([폭풍검] 총 ${banished}장 전투 제외)`, 'log-sys');
    }
  },
  '048': {
    id: '048', name: '튜닝치아', cost: 2, type: 'MAGIC', hits: 0,
    desc: '전투 종료 시까지 [의념:송곳니] 1 획득. 이미 [의념:송곳니]를 보유 중이라면 코스트 -1, 대신 적에게 출혈 3과 계약 1을 부여합니다.',
    modifySelfCost: (baseCost, engine, u) => {
      const fang = engine.statuses.get(u, 'CTX_FANG');
      return (fang && fang.stacks > 0) ? baseCost - 1 : baseCost;
    },
    play: (engine, u, t) => {
      const existing = engine.statuses.get(u, 'CTX_FANG');
      if (existing && existing.stacks > 0) {
        if (t && t.hp > 0) {
          engine.statuses.apply(u, t, 'BLEED', 3);
          engine.statuses.apply(u, t, 'CONTRACT', 1);
        }
      } else {
        engine.statuses.apply(u, u, 'CTX_FANG', 1);
      }
    }
  },
  '901': {
    id: '901', name: '오류코드', cost: 2, type: 'ATTACK', hits: 10, isToken: true,
    desc: '타수 10, 물리 2, 타격마다 무작위 대상에게 무작위 버프/디버프 1 부여 (특수 카드)',
    play: (engine, u, t) => {
      engine.executeAttack(u, t, 2, engine.activeCard, null, () => {
        if (engine.combatEnded) return;
        const randTarget = RNG.randInt(0, 1) === 0 ? u : t;
        const pick = RNG.pickRandom(RANDOM_BUFF_DEBUFF_POOL);
        if (randTarget && randTarget.hp > 0 && pick) {
          engine.statuses.apply(u, randTarget, pick, 1);
        }
      });
    }
  }
};
