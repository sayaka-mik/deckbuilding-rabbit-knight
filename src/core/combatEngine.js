import { RNG } from './rng.js';
import { DamagePacket } from './damagePacket.js';
import { Entity } from './entity.js';
import { StatusManager } from './statusManager.js';
import { DAMAGE_TYPE, STATUS_CATEGORY, DECAY_TIMING } from '../data/constants.js';
import { StatusDB } from '../data/statuses.js';
import { CardDB } from '../data/cards.js';
import { EnemyDB } from '../data/enemies.js';

/**
 * [CombatEngine] 턴 진행, 카드 사용, 피해 계산 파이프라인, 적 AI 패턴 결정 등 전투 규칙 총괄 엔진
 */
export class CombatEngine {
  constructor() {
    this.uidCounter = 1;       // 전투 중 생성되는 카드 인스턴스의 고유 번호 발급기
    this.replayDepth = 0;      // 재사용 카드([024 끼토산], [039 금고]) 무한 루프 방지용 재귀 깊이 카운터
    this.turn = 1;             // 현재 전투 경과 턴
    this.combatEnded = false;  // 전투 종료(승/패 확정) 플래그 — true가 되면 남은 연타나 후속 효과를 즉시 중단
    this.statuses = new StatusManager(this);
    this.player = new Entity('토끼기사', 150, true);
    this.enemy = new Entity('적', 100, false);

    // UI(AppUI) 및 스토리 진행기(StorySequencer)와 연결되는 이벤트 콜백 슬롯
    this.onLogCallback = null;
    this.onRenderCallback = null;
    this.onCardPlayedCallback = null;
    this.onCombatEndCallback = null;
    this.onFxCallback = null;
    this.onFloatingTextCallback = null;

    // 몽중몽 2막 보스용
    this.isEnemyTurn = false;      // 페이즈 전환 시 다음 패턴 턴 계산용
    this.phaseJustChanged = false; // 1막 종료 시 진행 중이던 다단히트 공격 중단용
  }

  log(msg, cls = '') { this.emitLog(msg, cls); }
  emitLog(msg, cls = '') { if (this.onLogCallback) this.onLogCallback(msg, cls); }
  notifyRender() { if (this.onRenderCallback) this.onRenderCallback(); }
  getOpponent(entity) { return entity === this.player ? this.enemy : this.player; }

  // CardDB 원본 정의를 바탕으로 전투용 카드 인스턴스 복제 생성
  createCardInstance(cardId, freeCost = false) {
    const def = CardDB[cardId];
    return {
      uid: `card_${this.uidCounter++}`,
      ...def,
      turnCostOverride: freeCost ? 0 : null, // 이번 턴 고정 코스트 덮어쓰기 (천무지체 등)
      turnCostMod: 0                         // 이번 턴 상대적 코스트 증감치 (적응형 두뇌, 토끼시종의 부름 등)
    };
  }

  // 카드의 현재 실전 코스트 계산: 기본값/덮어쓰기 -> 임시 증감 -> 카드 자체 조건 -> 패시브(유물/특성) 순
  getEffectiveCost(user, card) {
    let cost = card.turnCostOverride != null ? card.turnCostOverride : card.cost;
    cost += (card.turnCostMod || 0);
    if (card.modifySelfCost) cost = card.modifySelfCost(cost, this, user);
    user.getPassives().forEach(({ def, inst }) => {
      if (def.modifyCardCost) cost = def.modifyCardCost(cost, card, this, user, inst);
    });
    return Math.max(0, cost);
  }

  // 카드의 현재 실전 타수 계산 ([의념:토끼의 투지] 등 타수 증가 효과 반영)
  getEffectiveHits(user, card) {
    let hits = card.hits || 0;
    const cost = this.getEffectiveCost(user, card);
    user.getPassives().forEach(({ def, inst }) => {
      if (def.modifyHitCount) hits = def.modifyHitCount(hits, card, cost, this, user, inst);
    });
    return hits;
  }

  // 유물 037 온기가 남은 검집용
  notifyGraveyardCardAccess(user, count) {
    if (!user || count <= 0) return;
    user.getPassives().forEach(({ def, inst }) => {
      if (def.onGraveyardCardAccess) def.onGraveyardCardAccess(this, user, count, inst);
    });
  }

  /**
   * 적의 이번 턴 행동 결정 및 상태이상(난투, 뇌진탕) 봉인 판정
   * - 원래 예정된 행동이 '난투(마법 금지)'에 막히면, 패턴 주기 내에서 가장 가까운 비마법 행동으로 자동 대체
   * - '뇌진탕(모든 행동 금지)'이거나 대체할 비마법 행동이 없으면 행동 봉인 상태로 반환
   */
  resolveEnemyAction(turn, enemy, player) {
    const enemyDef = EnemyDB[enemy.enemyId];
    if (!enemyDef) return null;

    const passives = enemy.getPassives();
    const findBlocker = (act) => passives.find(
      ({ def, inst }) => def.canPlayCard && !def.canPlayCard(act, this, enemy, inst)
    );

    // 1. 이번 턴 원래 예정된 행동 확인
    const primaryAction = enemyDef.getAction(turn, this, enemy, player);
    if (primaryAction.ignoreBlockers) {
      return { action: primaryAction, blocker: null, isFallback: false };
    }

    const primaryBlocker = findBlocker(primaryAction);
    if (!primaryBlocker) {
      return { action: primaryAction, blocker: null, isFallback: false };
    }

    // 전용 대체 행동(예: 천하인 봉인 시 강경책)이 지정된 경우 최우선 적용
    if (primaryAction.fallbackAction) {
      const fb = primaryAction.fallbackAction;
      if (fb.ignoreBlockers || !findBlocker(fb)) {
        return {
          action: fb,
          blocker: primaryBlocker,
          isFallback: true,
          originalName: primaryAction.name
        };
      }
    }

    // 2. 예정 행동이 봉인되었다면(예: 난투로 MAGIC 차단), 이후 최대 12턴 패턴을 탐색해 실행 가능한 대체 행동 선택
    for (let offset = 1; offset <= 12; offset++) {
      const altAction = enemyDef.getAction(turn + offset, this, enemy, player);
      if (!findBlocker(altAction)) {
        return {
          action: altAction,
          blocker: primaryBlocker,
          isFallback: true,
          originalName: primaryAction.name
        };
      }
    }

    // 3. 뇌진탕이거나 모든 패턴이 봉인된 경우 행동 불가 반환
    return { action: primaryAction, blocker: primaryBlocker, isFallback: false };
  }

  // 대상 시각 연출 요청 (meta로 공격/반격/자해/상태도트/방어막/쌍방효과 등 규칙 문맥 전달)
  emitFx(targetEntity, fxClass, meta = {}) {
    if (this.onFxCallback && targetEntity) {
      this.onFxCallback(targetEntity === this.player ? 'box-player' : 'box-enemy', fxClass, meta);
    }
  }

  /**
   * 다단히트 물리 공격 실행기
   * - 타수(hits)만큼 반복하며 매 타격마다 개별 DamagePacket을 생성해 dealDamage로 전달
   * - 적 공격일 경우 10층 단위 티어 보너스(+3씩) 가산, 플레이어일 경우 도금이빨/숫돌 등 타격 보너스 적용
   * - 보스 2막 전환 시 오류 방지
   */
  executeAttack(user, target, damageOrFn, currentCard = this.activeCard, explicitHits = null, onEachHit = null) {
    const isCardAttack = user === this.player && currentCard;
    const hits = explicitHits !== null
      ? explicitHits
      : (isCardAttack ? this.getEffectiveHits(user, currentCard) : 1);

    this.phaseJustChanged = false;
    for (let i = 0; i < hits; i++) {
      if (this.combatEnded || this.phaseJustChanged) break;
      let dmg = typeof damageOrFn === 'function' ? damageOrFn() : damageOrFn;
      if (!user.isPlayer && user.tierDamageBonus) {
        dmg += user.tierDamageBonus;
      }
      user.getPassives().forEach(({ def, inst }) => {
        if (def.modifyAttackHitDamage) {
          dmg = def.modifyAttackHitDamage(dmg, i, hits, currentCard, this, user, inst);
        }
      });
      this.dealDamage(new DamagePacket({
        source: user, target, amount: dmg,
        type: DAMAGE_TYPE.PHYSICAL, isStrike: true,
        reason: `${isCardAttack ? currentCard.name : user.name} (${i + 1}/${hits}타)`
      }));
      if (onEachHit && !this.combatEnded && !this.phaseJustChanged) {
        onEachHit(i, hits, dmg);
      }
    }
  }

  // 대상 초상화 위에 떠오르는 데미지/회복/상태이상 플로팅 텍스트 요청
  emitFloatingText(targetEntity, text, colorClass) {
    if (this.onFloatingTextCallback && targetEntity) {
      this.onFloatingTextCallback(targetEntity === this.player ? 'box-player' : 'box-enemy', text, colorClass);
    }
  }

  /**
   * [핵심 데미지 처리 파이프라인]
   * 모든 물리 공격, 상태이상 도트, 체력 상실 피해가 반드시 통과하는 8단계 연산 순서
   */
  dealDamage(packet) {
    if (this.combatEnded) return;
    const { source, target } = packet;

    // 1단계: 직접 타격 직전 공격자 훅 (예: [독검] 추가 피해 발동)
    if (packet.isStrike && source) {
      source.getPassives().forEach(({ def, inst }) => {
        if (def.onBeforeStrike) def.onBeforeStrike(this, source, target, packet, inst);
      });
    }

    // 2단계: 공격자의 주는 피해 변조 (예: [실명] 시 물리 피해를 0으로 만들고 missed = true 처리)
    if (packet.type !== DAMAGE_TYPE.HP_LOSS && source) {
      source.getPassives().forEach(({ def, inst }) => {
        if (def.modifyOutgoingDamage) def.modifyOutgoingDamage(packet, this, source, inst);
      });
    }

    // 3단계: 피격자의 받는 피해 변조 (예: [인내]가 물리 피해 흡수, [안개얼음성채]가 피해 -25 차감)
    if (packet.type !== DAMAGE_TYPE.HP_LOSS) {
      target.getPassives().forEach(({ def, inst }) => {
        if (def.modifyIncomingDamage) def.modifyIncomingDamage(packet, this, target, inst);
      });
    }

    // 4단계: 방어도 차감 전 유효 피해량 확정 시 반응 (예: [바바야가] 피해 누적, [전화위복] 드로우)
    if (packet.type !== DAMAGE_TYPE.HP_LOSS && packet.amount > 0) {
      target.getPassives().forEach(({ def, inst }) => {
        if (def.onDamageTaken) def.onDamageTaken(this, target, packet, inst);
      });
    }

    // 5단계: 방어도(armor) 우선 차감 (HP_LOSS 유형은 방어도를 무시함)
    let unblocked = packet.amount;
    if (packet.type !== DAMAGE_TYPE.HP_LOSS && target.armor > 0 && unblocked > 0) {
      const absorbed = Math.min(target.armor, unblocked);
      target.armor -= absorbed;
      unblocked -= absorbed;
      packet.logs.push(`방어도(-${absorbed})`);
      this.emitFloatingText(target, `방어 ${absorbed}`, 'fct-white');
    }

    // 6단계: 잔여 피해만큼 실제 HP 차감 및 시각 이펙트·전투 로그 출력
    const prevHp = target.hp;
    target.hp = Math.max(0, target.hp - unblocked);
    const actualLost = prevHp - target.hp;

    if (actualLost > 0) {
      this.emitFloatingText(target, `-${actualLost}`, 'fct-red');
    }

    // 게임 규칙에 정확히 부합하는 연출 분류 (공격/반격/자해/상태이상 도트/체력상실/완전방어/빗나감 분리)
    const reasonStr = String(packet.reason || '');
    const isMissed = Boolean(packet.missed) || (packet.baseAmount > 0 && packet.amount === 0 && packet.logs.some(l => l.includes('실명')));
    const isSelfHarm = Boolean(source && source === target);
    const isCounter = /도깨비바늘|바바야가/.test(reasonStr);
    const isStatusDot = packet.type === DAMAGE_TYPE.STATUS || !source;
    const isHpLoss = packet.type === DAMAGE_TYPE.HP_LOSS;

    if (isMissed) {
      this.emitFx(target, 'fx-yellow', { kind: 'MISS', reason: reasonStr });
    } else if (actualLost === 0 && packet.amount > 0) {
      // 방어도가 피해를 100% 막아낸 경우: 피격 대신 금속성 방어 튕겨냄 연출
      this.emitFx(target, 'fx-blue', {
        kind: 'BLOCKED',
        isSelfHarm,
        attackerSide: (source && source !== target) ? (source === this.player ? 'player' : 'enemy') : null,
        isStrike: Boolean(packet.isStrike),
        reason: reasonStr
      });
    } else if (actualLost > 0 || packet.amount > 0) {
      let kind = 'SKILL_BURST';
      if (isSelfHarm) kind = 'SELF_HARM';
      else if (isCounter) kind = 'COUNTER';
      else if (isHpLoss) kind = 'HP_LOSS';
      else if (isStatusDot) kind = 'STATUS_DOT';
      else if (packet.isStrike && source && source !== target) kind = 'ATTACK_STRIKE';

      this.emitFx(target, 'fx-red', {
        kind,
        attackerSide: (source && source !== target) ? (source === this.player ? 'player' : 'enemy') : null,
        reason: reasonStr
      });
    }

    const note = packet.logs.length ? ` [${packet.logs.join(', ')}]` : '';
    this.emitLog(`💥 [${packet.reason}] ${target.name}에게 ${packet.baseAmount} -> 실제 HP -${actualLost} (남은 HP: ${target.hp})${note}`, 'log-hit');

    // 7단계: 실제 HP가 1 이상 감소했을 때의 반응 ([재생], [설리반], [보험], [언데드] 부활, [늑대 마스크] 흡혈)
    if (actualLost > 0) {
      if (target === this.player) {
        target.lastHitReason = packet.reason || '불명'; // 패배 시 사망 원인 기록용 갱신
      }
      target.getPassives().forEach(({ def, inst }) => {
        if (def.onHpDecreased) def.onHpDecreased(this, target, actualLost, inst);
      });
      const opp = this.getOpponent(target);
      if (opp && opp.hp > 0) {
        opp.getPassives().forEach(({ def, inst }) => {
          if (def.onOpponentHpDecreased) def.onOpponentHpDecreased(this, opp, target, actualLost, inst);
        });
      }
    }

    // 8단계: 빗나가지 않은 직접 타격 피격 후 반응 (피격 횟수 누적, [도깨비바늘] 반격, [불굴의 털], [피 묻은 붕대])
    // ※ [045 피해망상]은 자해 타격이지만 paranoiaRedirect 플래그를 통해 예외적으로 반격 트리거를 허용함
    if (packet.isStrike && (source !== target || packet.paranoiaRedirect)) {
      target.runTrackers.hitTakenCount += 1;
      target.getPassives().forEach(({ def, inst }) => {
        if (def.onAfterBeStruck) def.onAfterBeStruck(this, target, source, packet, inst);
      });
    }

    this.notifyRender();
    this.checkCombatEnd();

    // 영구 인내(책임자 등)가 400 이상 누적되면 즉시 400 상태이상 피해 폭발 후 초과분 이월
    if (packet.patienceOverflowInst && !this.combatEnded && target.hp > 0) {
      const pInst = packet.patienceOverflowInst;
      while (pInst.accumulated >= 400 && !this.combatEnded && target.hp > 0) {
        pInst.accumulated -= 400;
        this.emitLog(`💥 [인내 과부하] ${target.name}의 인내 누적치가 400에 도달해 폭발합니다! (이월 잔여: ${pInst.accumulated})`, 'log-hit');
        this.dealDamage(new DamagePacket({
          source: null, target, amount: 400,
          type: DAMAGE_TYPE.STATUS, isStrike: false,
          reason: '인내 과부하(400)'
        }));
      }
    }
  }

  // 방어도 획득 처리 (빙하코트 +5 등 획득량 변조 패시브 적용)
  gainArmor(target, amount, reason) {
    let finalAmount = amount;
    if (finalAmount > 0 && target) {
      target.getPassives().forEach(({ def, inst }) => {
        if (def.modifyArmorGained) finalAmount = def.modifyArmorGained(finalAmount, this, target, inst);
      });
    }
    target.armor += finalAmount;
    this.emitFx(target, 'fx-blue', { kind: 'ARMOR', reason });
    this.emitFloatingText(target, `🛡️+${finalAmount}`, 'fct-blue');
    this.emitLog(`🛡️ [${reason}] ${target.name} 방어도 +${finalAmount} (현재:${target.armor})`, 'log-sys');
    this.notifyRender();
  }

  // 양측의 HP를 확인하여 0 이하인 쪽이 있으면 승패 확정 콜백 호출
  checkCombatEnd() {
    if (this.combatEnded || !this.onCombatEndCallback) return;
    if (this.enemy.maxHp > 0 && this.enemy.hp <= 0) {
      const enemyDef = EnemyDB[this.enemy.enemyId];
      if (enemyDef && enemyDef.onBeforeDeath && enemyDef.onBeforeDeath(this, this.enemy, this.player)) {
        this.phaseJustChanged = true;
        return;
      }
      this.combatEnded = true;
      this.emitLog(`🏆 [전투 승리] ${this.enemy.name} 처치!`, 'log-sys');
      this.onCombatEndCallback(true);
    } else if (this.player.hp <= 0) {
      this.combatEnded = true;
      this.emitLog(`💀 [전투 패배] 토끼기사가 쓰러졌습니다...`, 'log-hit');
      this.onCombatEndCallback(false);
    }
  }

  // 체력 회복 처리 (최대 HP 초과 불가)
  heal(target, amount, reason) {
    const prev = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    const actualHealed = target.hp - prev;

    this.emitFx(target, 'fx-green', { kind: 'HEAL', reason });
    if (actualHealed > 0) {
      this.emitFloatingText(target, `💚+${actualHealed}`, 'fct-green');
    }
    this.emitLog(`💚 [${reason}] ${target.name} HP +${actualHealed} 회복`, 'log-sys');
    this.notifyRender();
  }

  // 활력(AP) 회복 처리 (최대 활력 상한 초과 불가)
  recoverEnergy(user, amount) {
    user.energy = Math.min(user.maxEnergy, user.energy + amount);
    this.emitFx(user, 'fx-yellow', { kind: 'ENERGY' });
    this.emitLog(`⚡ ${user.name} 활력 +${amount} (현재:${user.energy}/${user.maxEnergy})`, 'log-sys');
    this.notifyRender();
  }

  // 덱에서 count장만큼 손패로 드로우 (덱이 비면 묘지를 무작위로 섞어 덱으로 리필)
  drawCards(user, count) {
    for (let i = 0; i < count; i++) {
      if (!user.deck.length) {
        if (!user.graveyard.length) break;
        user.deck = RNG.sampleUnique(user.graveyard, user.graveyard.length);
        user.graveyard = [];
        this.emitLog(`🔄 [묘지 셔플] 묘지를 섞어 덱을 보충했습니다.`, 'log-sys');
      }
      user.hand.push(user.deck.pop());
    }
    this.notifyRender();
  }

  // 덱에서 특정 조건(predicate)에 맞는 카드 1장을 찾아 즉시 손패로 가져옴 ([나팔소리], [환영모자] 등)
  drawSpecificFromDeck(user, predicate, label) {
    const idx = user.deck.findIndex(predicate);
    if (idx !== -1) {
      const [c] = user.deck.splice(idx, 1);
      user.hand.push(c);
      this.emitLog(`🔍 덱에서 [${c.name}] 카드를 뽑았습니다.`, 'log-sys');
    } else {
      this.emitLog(`🔍 덱에 [${label}] 카드가 없습니다.`, 'log-sys');
    }
    this.notifyRender();
  }

  // 카드를 묘지로 이동시키며 임시 코스트 변동을 초기화하고 [008 토끼기사의 지혜] 등 묘지행 트리거 실행
  moveCardToGraveyard(user, card, fromPlay = false) {
    card.turnCostOverride = null;
    card.turnCostMod = 0;
    user.graveyard.push(card);
    if (card.id !== '024') user.combatTrackers.lastGraveyardCard = card;
    if (fromPlay && card.onEnterGraveyardFromPlay) {
      card.onEnterGraveyardFromPlay(this, user, this.getOpponent(user));
    }
  }

  // 플레이어가 손패의 카드를 선택해 실행할 때의 진입점 (사용 제한·활력 체크 -> 코스트 차감 -> 효과 발동 -> 묘지행)
  playCardFromHand(handIndex) {
    if (this.combatEnded) return false;
    const card = this.player.hand[handIndex];
    if (!card) return false;

    const blocked = this.player.getPassives().some(({ def, inst }) => def.canPlayCard && !def.canPlayCard(card, this, this.player, inst));
    if (blocked) {
      this.emitLog(`❌ 상태이상(난투 등)으로 인해 [${card.name}] 카드를 사용할 수 없습니다!`, 'log-hit');
      return false;
    }

    const cost = this.getEffectiveCost(this.player, card);
    if (this.player.energy < cost) {
      this.emitLog(`❌ 활력이 부족합니다. (필요: ${cost}, 현재: ${this.player.energy})`, 'log-hit');
      return false;
    }

    this.player.energy -= cost;
    this.player.hand.splice(handIndex, 1);
    this.player.combatTrackers.lastPlayedCard = card; // 👈 [멸문지화] 대상 추적
    this.emitLog(`🃏 [카드 발동] ${this.player.name} -> [${card.name}]`, 'log-sys');

    this.skipGraveyardAfterReset = false; // 👈 추가
    this.resolveCardEffect(card, this.player, this.enemy, false);
    if (!card.excludeOnPlay && !this.skipGraveyardAfterReset) { // 👈 조건 추가
      this.moveCardToGraveyard(this.player, card, true);
    }
    this.notifyRender();

    if (this.onCardPlayedCallback) this.onCardPlayedCallback(card);
    return true;
  }

  // 카드의 실제 효과를 실행하고, 카드 사용 완료 훅(도금당근, 녹슨 징, 호박가면, 말린 당근 조각)을 호출
  resolveCardEffect(card, user, target, isReplay = false) {
    if (this.replayDepth > 3) return; // 끼토산/금고 등 연속 재사용 무한 루프 방지
    if (isReplay) this.replayDepth++;
    const prev = this.activeCard;
    this.activeCard = card;
    card.play(this, user, target, isReplay);

    user.getPassives().forEach(({ def, inst }) => {
      if (def.onCardPlayed) def.onCardPlayed(this, user, card, target, isReplay, inst);
    });

    this.activeCard = prev;
    if (isReplay) this.replayDepth--;
  }

  /**
   * [플레이어 턴 시작 시퀀스]
   * 1) 잔여 활력 이월 + 기본 3 회복 -> 2) 시전자 턴 시작 기준 디버프(난투/실명) 및 바바야가 감소
   * -> 3) 턴 시작 패시브(망토, 전술 도약, 채권자 등) -> 4) 기본 3장 드로우 -> 5) 드로우 후 패시브(천무지체, 적응형 두뇌, 탐욕스런 앞니)
   */
  startPlayerTurn() {
    this.isEnemyTurn = false;
    this.phaseJustChanged = false;

    if (this.combatEnded) return;
    this.emitLog(` [${this.turn}턴: 토끼기사의 차례] `, 'log-sys');

    const carryOver = Math.min(this.player.maxCarryOver, this.player.energy);
    let recovery = 3;
    this.player.getPassives().forEach(({ def, inst }) => {
      if (def.modifyEnergyRecovery) recovery = def.modifyEnergyRecovery(recovery, this, this.player, inst);
    });
    this.player.energy = Math.min(this.player.maxEnergy, carryOver + recovery);

    [this.player, this.enemy].forEach(ent => {
      [...ent.statuses].forEach(s => {
        const def = StatusDB[s.id];
        if (def.decayTiming === DECAY_TIMING.CASTER_TURN_START && s.caster === this.player) {
          if (def.category === STATUS_CATEGORY.DEBUFF) this.statuses.tryDecayDebuff(ent, s, 1);
          else this.statuses.changeStacks(ent, s, -1, 'DISPEL');
        }
        if (ent === this.player && def.onOwnerTurnStart) {
          def.onOwnerTurnStart(this, ent, s);
        }
      });
    });

    this.player.getPassives().forEach(({ def, inst }) => {
      if (def.onPlayerTurnStart) def.onPlayerTurnStart(this, this.player, this.turn, inst);
    });

    this.drawCards(this.player, 3);

    this.player.getPassives().forEach(({ def, inst }) => {
      if (def.onPlayerTurnPostDraw) def.onPlayerTurnPostDraw(this, this.player, this.turn, inst);
    });

    this.notifyRender();
  }

  /**
   * [턴 종료 및 적 턴 일괄 진행 시퀀스]
   * 1) 남은 손패 전부 묘지로 버림 -> 2) 플레이어 턴 종료 유물 훅(센마의 털옷) -> 3) 플레이어 턴 종료 상태이상(저주/출혈/착란/인내)
   * -> 4) 플레이어 의념(투지/전화위복/성채/구도자) 차감 -> 5) 적 턴 시작 상태이상(적 바바야가 폭발, 적이 건 난투/실명 감소)
   * -> 6) 적 행동 실행 -> 7) 적 턴 종료 상태이상 처리 -> 8) 다음 턴(turn + 1) 플레이어 턴 시작
   */
  endPlayerTurn() {
    if (this.combatEnded) return;
    while (this.player.hand.length > 0) {
      const card = this.player.hand.pop();
      card.turnCostOverride = null;
      this.moveCardToGraveyard(this.player, card, false);
    }

    this.player.getPassives().forEach(({ def, inst }) => {
      if (!this.combatEnded && def.onPlayerTurnEnd) def.onPlayerTurnEnd(this, this.player, this.turn, inst);
    });

    this.processTurnEndStatuses(this.player);
    if (this.combatEnded) return;

    [...this.player.statuses].forEach(s => {
      if (StatusDB[s.id].decayTiming === DECAY_TIMING.PLAYER_TURN_END_CONTEXT) {
        const drop = (s.id === 'CTX_FIGHTING_SPIRIT') ? -s.stacks : -1;
        this.statuses.changeStacks(this.player, s, drop, 'REMOVE');
      }
    });

    this.isEnemyTurn = true;

    this.emitLog(` [${this.turn}턴: ${this.enemy.name} 차례] `, 'log-sys');
    [this.player, this.enemy].forEach(ent => {
      [...ent.statuses].forEach(s => {
        const def = StatusDB[s.id];
        if (def.decayTiming === DECAY_TIMING.CASTER_TURN_START && s.caster === this.enemy) {
          if (def.category === STATUS_CATEGORY.DEBUFF) this.statuses.tryDecayDebuff(ent, s, 1);
          else this.statuses.changeStacks(ent, s, -1, 'DISPEL');
        }
        if (ent === this.enemy && def.onOwnerTurnStart) {
          def.onOwnerTurnStart(this, ent, s);
        }
      });
    });
    if (this.combatEnded) return;

    const resolved = this.resolveEnemyAction(this.turn, this.enemy, this.player);
    if (resolved) {
      if (resolved.blocker && !resolved.isFallback) {
        this.emitLog(`🚫 [${resolved.blocker.def.name}] 효과로 인해 ${this.enemy.name}의 [${resolved.action.name}] 행동이 봉인되었습니다!`, 'log-hit');
      } else if (resolved.isFallback) {
        this.emitLog(`💢 [${resolved.blocker.def.name}] 마법 봉인! ${this.enemy.name}이(가) [${resolved.originalName}] 대신 '${resolved.action.name}' 발동!`, 'log-hit');
        resolved.action.execute();
      } else {
        this.emitLog(`👾 [${this.enemy.name}] '${resolved.action.name}' 발동!`, 'log-hit');
        resolved.action.execute();
      }
    }
    if (this.combatEnded) return;

    this.processTurnEndStatuses(this.enemy);
    if (this.combatEnded) return;

    this.turn += 1;
    this.startPlayerTurn();
  }

  // 턴 종료 시 발동하는 상태이상 처리 ([계약]이 항상 맨 마지막에 차감되도록 정렬하여 다른 디버프 감소 방어 보장)
  processTurnEndStatuses(entity) {
    const sorted = [...entity.statuses].sort((a, b) => (a.id === 'CONTRACT' ? 1 : b.id === 'CONTRACT' ? -1 : 0));
    sorted.forEach(s => {
      if (this.combatEnded) return;
      const def = StatusDB[s.id];
      if (def.onOwnerTurnEnd) def.onOwnerTurnEnd(this, entity, s);
    });
  }
}
