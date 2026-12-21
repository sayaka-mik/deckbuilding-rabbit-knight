import { RNG } from './rng.js';
import { STATUS_CATEGORY } from '../data/constants.js';
import { StatusDB } from '../data/statuses.js';

/**
 * [StatusManager] 버프·디버프·의념의 부여, 면역 판정, 스택 증감, 해제/제거를 전담하는 관리자
 */
export class StatusManager {
  constructor(engine) { this.engine = engine; }

  // 표기 오타 보정용 별칭 정규화
  normalizeId(statusId) { return statusId === 'BABAYAGA' ? 'BABA_YAGA' : statusId; }

  // 대상에게 특정 상태이상이 걸려있는지 조회 (없으면 undefined)
  get(target, statusId) { return target.statuses.find(s => s.id === this.normalizeId(statusId)); }

  // [의념(CONTEXT)] 전용: 기존 지속 턴과 새 지속 턴 중 더 긴 값으로 설정
  setOrMaxContext(target, statusId, durationTurns) {
    let inst = this.get(target, statusId);
    if (inst) inst.stacks = Math.max(inst.stacks, durationTurns);
    else target.statuses.push({ id: statusId, stacks: durationTurns, caster: target });
    this.engine.notifyRender();
  }

  // 디버프 자연 감소 시도: 대상에게 [계약]이 걸려 있으면 다른 디버프의 자연 감소를 차단
  tryDecayDebuff(owner, instance, amount) {
    const hasContract = owner.statuses.some(s => StatusDB[s.id].preventsOtherDebuffDecay && s.id !== instance.id && s.stacks > 0);
    if (hasContract) return;
    this.changeStacks(owner, instance, -amount, 'DISPEL');
  }

  // v1.15 추가: 버프/디버프 부여 실패
  notifyApplyFailed(caster, target, statusId) {
    if (!caster) return;
    const cat = StatusDB[statusId]?.category;
    if (cat !== STATUS_CATEGORY.BUFF && cat !== STATUS_CATEGORY.DEBUFF) return;
    caster.getPassives().forEach(({ def, inst }) => {
      if (!this.engine.combatEnded && def.onStatusApplyFailed) {
        def.onStatusApplyFailed(this.engine, caster, inst, target, statusId);
      }
    });
  }

  apply(caster, target, rawStatusId, stacks) {
    const statusId = this.normalizeId(rawStatusId);
    const def = StatusDB[statusId];
    if (!def || stacks <= 0) return;

    // 1-A) 특정 상태 획득 금지([의념:책임자]의 보험·언데드 금지 등)
    const bannedBy = target.getPassives().find(({ def: pDef }) =>
      Array.isArray(pDef.preventStatusIds) && pDef.preventStatusIds.includes(statusId)
    );
    if (bannedBy) {
      this.engine.emitFloatingText(target, '획득 불가!', 'fct-white');
      this.engine.emitLog(`🚫 [${bannedBy.def.name}] 효과로 ${target.name}은(는) [${def.name}] 상태를 획득할 수 없습니다!`, 'log-sys');
      this.notifyApplyFailed(caster, target, statusId);
      return;
    }

    // 1-B) 디버프 면역([의념:구도자], [의념:승천자], [의념:결정론]의 뇌진탕 면역)
    if (def.category === STATUS_CATEGORY.DEBUFF) {
      const blocker = target.getPassives().find(({ def: pDef }) =>
        pDef.preventDebuff || (Array.isArray(pDef.preventDebuffIds) && pDef.preventDebuffIds.includes(statusId))
      );
      if (blocker) {
        this.engine.emitFloatingText(target, '면역!', 'fct-white');
        this.engine.emitLog(`✨ [${blocker.def.name}] 효과로 ${target.name}이(가) [${def.name}] 디버프를 면역했습니다!`, 'log-sys');
        this.notifyApplyFailed(caster, target, statusId);
        return;
      }
    }

    let finalStacks = stacks;

    // 2) 시전자(caster)의 부여량 증가 패시브 적용
    if (caster) {
      caster.getPassives().forEach(({ def: pDef, inst }) => {
        if (pDef.modifyStatusAppliedStacks) {
          finalStacks = pDef.modifyStatusAppliedStacks(finalStacks, caster, target, statusId, inst);
        }
      });
    }

    // 2-B) [의념:결정론] 상대에 의한 버프/디버프 부여 시 계약 소모 저항
    if ((def.category === STATUS_CATEGORY.BUFF || def.category === STATUS_CATEGORY.DEBUFF) && caster && caster !== target) {
      const determinism = target.getPassives().find(({ def: pDef }) => pDef.resistByContract);
      const contractInst = determinism ? this.get(target, 'CONTRACT') : null;
      if (determinism && contractInst && contractInst.stacks > 0) {
        const spend = Math.min(contractInst.stacks, finalStacks);
        this.engine.emitFx(target, 'fx-yellow');
        this.engine.emitFloatingText(target, `⚙️계약 -${spend}`, 'fct-white fct-sm');
        this.engine.emitLog(`⚙️ [${determinism.def.name}] ${target.name}이(가) 계약 ${spend}을 소모하여 [${def.name} ${finalStacks}] 부여에 저항했습니다! (남은 계약:${contractInst.stacks - spend})`, 'log-sys');
        this.changeStacks(target, contractInst, -spend, 'CONSUME', target);
        this.notifyApplyFailed(caster, target, statusId);
        return;
      }
    }

    // 3) 피시전자(target)의 획득량 증가 패시브 적용
    if (target) {
      target.getPassives().forEach(({ def: pDef, inst }) => {
        if (pDef.modifyStatusReceivedStacks) {
          finalStacks = pDef.modifyStatusReceivedStacks(finalStacks, caster, target, statusId, inst);
        }
      });
    }

    // 4) 기존 상태 합산 또는 신규 생성
    let inst = this.get(target, statusId);
    if (inst) inst.stacks += finalStacks;
    else {
      inst = { id: statusId, stacks: finalStacks, caster, accumulated: 0 };
      if (def.onInit) def.onInit(inst);
      target.statuses.push(inst);
    }

    // 5) 적용 직후 즉시 실행 훅
    if (def.onApply) def.onApply(this.engine, target, inst);

    const fx = def.category === STATUS_CATEGORY.DEBUFF ? 'fx-purple' : (def.category === STATUS_CATEGORY.BUFF ? 'fx-blue' : 'fx-yellow');
    const fct = def.category === STATUS_CATEGORY.DEBUFF ? 'fct-purple' : (def.category === STATUS_CATEGORY.BUFF ? 'fct-cyan' : 'fct-white');

    this.engine.emitFx(target, fx);
    this.engine.emitFloatingText(target, `${def.name}!!`, fct);
    this.engine.emitLog(`📌 [상태 부여] ${target.name} <- [${def.name} ${finalStacks}] (현재:${inst.stacks})`, 'log-status');
    this.engine.notifyRender();
  }

  /**
   * 스택 증감 및 0 이하 소멸 처리
   * @param {'DISPEL'|'REMOVE'|'CONSUME'} mode
   * - 'DISPEL': 자연 만료/조건 소모로 인한 해제 -> onDispel(인내 자폭, 바바야가 반격, 설리반 기절) 발동
   * - 'REMOVE': 카드/스킬에 의한 외부 강제 제거 -> onDispel 미발동, onRemoved(언데드 성불 회복)만 발동
   * - 'CONSUME': 언데드 부활 등 자체 소모 -> onDispel, onRemoved 모두 미발동
   */
  changeStacks(owner, instance, delta, mode = 'DISPEL', actor = null) {
    let actualDelta = delta;
    let skipOnRemoved = false;
    const def = StatusDB[instance.id];

    // 0) [의념:결정론] 상대에 의한 버프/디버프 정화·제거·해제 차단
    if (actualDelta < 0 && actor && actor !== owner && def && (def.category === STATUS_CATEGORY.BUFF || def.category === STATUS_CATEGORY.DEBUFF)) {
      const antiRemove = owner.getPassives().find(({ def: pDef }) => pDef.preventOpponentRemove);
      if (antiRemove) {
        this.engine.emitFloatingText(owner, '간섭 불가!', 'fct-white fct-sm');
        this.engine.emitLog(`⚙️ [${antiRemove.def.name}] ${owner.name}의 [${def.name}] 상태는 상대에 의해 제거되지 않습니다!`, 'log-sys');
        return 0;
      }
    }

    // 1) [의념:책임자] 버프/디버프 스택 감소 및 제거 차단
    if (actualDelta < 0 && def && (def.category === STATUS_CATEGORY.BUFF || def.category === STATUS_CATEGORY.DEBUFF)) {
      const isBannedExempt = (instance.id === 'INSURANCE' || instance.id === 'UNDEAD');
      const lockPassive = !isBannedExempt && owner.getPassives().find(({ def: pDef }) => pDef.preventStackDecrease);
      if (lockPassive) {
        if (mode === 'REMOVE') {
          this.engine.emitFloatingText(owner, '고정됨!', 'fct-white');
          this.engine.emitLog(`🔒 [${lockPassive.def.name}] 효과로 ${owner.name}의 [${def.name}] 상태가 감소/제거되지 않습니다!`, 'log-sys');
        }
        return 0;
      }
    }

    // 2) [의념:식구] 등 강제 제거량 변조 훅
    if (actualDelta < 0 && mode === 'REMOVE') {
      const guard = owner.getPassives().find(({ def: pDef }) => pDef.modifyRemoveDelta);
      if (guard) {
        const res = guard.def.modifyRemoveDelta(actualDelta, instance, this.engine, owner, guard.inst);
        if (res && typeof res === 'object') {
          actualDelta = res.delta;
          if (res.skipOnRemoved) skipOnRemoved = true;
        }
      }
    }

    const before = instance.stacks;
    instance.stacks += actualDelta;
    const actualLost = Math.max(0, before - Math.max(0, instance.stacks));

    if (instance.stacks <= 0) {
      const idx = owner.statuses.indexOf(instance);
      if (idx !== -1) owner.statuses.splice(idx, 1);
      this.engine.emitLog(`💨 [${mode === 'DISPEL' ? '해제' : '제거'}] ${owner.name}의 [${def.name}] 소멸`, 'log-status');
      if (mode === 'DISPEL' && def.onDispel) def.onDispel(this.engine, owner, instance);
      if (mode !== 'CONSUME' && !skipOnRemoved && def.onRemoved) def.onRemoved(this.engine, owner, instance);
    } else if (actualLost > 0 && mode === 'REMOVE') {
      this.engine.emitLog(`🎩 [제거 저항] ${owner.name}의 [${def.name}] ${actualLost}스택만 감소 (남은 스택:${instance.stacks})`, 'log-status');
    }
    this.engine.notifyRender();
    return actualLost;
  }

  // 특정 카테고리 중 무작위 1종을 '해제(DISPEL)'
  dispelRandom(target, category) {
    const cands = target.statuses.filter(s => StatusDB[s.id].category === category);
    if (!cands.length) return;
    const pick = cands[RNG.randInt(0, cands.length - 1)];
    this.changeStacks(target, pick, -pick.stacks, 'DISPEL');
  }

  // 특정 카테고리 중 무작위 1종을 '강제 제거(REMOVE)' ([009 숭고] 등)
  removeRandom(target, category) {
    const cands = target.statuses.filter(s => StatusDB[s.id].category === category);
    if (!cands.length) return;
    const pick = cands[RNG.randInt(0, cands.length - 1)];
    this.changeStacks(target, pick, -pick.stacks, 'REMOVE');
  }

  // 지정한 ID의 상태이상을 '강제 제거(REMOVE)'하고 제거된 스택 수 반환 ([004 강제정산] 등)
  removeSpecific(target, statusId, actor = null) {
    const inst = this.get(target, statusId);
    if (!inst) return 0;
    return this.changeStacks(target, inst, -inst.stacks, 'REMOVE', actor);
  }

  // 지정한 카테고리(예: [BUFF, DEBUFF])의 모든 상태를 '강제 제거(REMOVE)'하고 종류 수·총 스택 수 반환 ([040 희망의 기사] 등)
  removeAll(target, categories, actor = null, excludeIds = []) {
    const list = target.statuses.filter(s =>
      categories.includes(StatusDB[s.id].category) && !excludeIds.includes(s.id)
    );
    let removedCount = 0, removedStacks = 0;
    list.forEach(inst => {
      const lost = this.changeStacks(target, inst, -inst.stacks, 'REMOVE', actor);
      if (lost > 0) {
        removedCount += 1;
        removedStacks += lost;
      }
    });
    return { removedCount, removedStacks };
  }
}
