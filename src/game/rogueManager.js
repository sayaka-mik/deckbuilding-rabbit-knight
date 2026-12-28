import { RNG } from '../core/rng.js';
import { SaveLedger } from '../core/saveLedger.js';
import { SaveManager } from '../core/saveManager.js';
import { Entity } from '../core/entity.js';
import { CombatEvents } from '../core/combatEvents.js';
import { RelicDB } from '../data/relics.js';
import { TraitDB } from '../data/traits.js';
import { CardDB } from '../data/cards.js';
import { EnemyDB, DREAM_BOSS_ORDER } from '../data/enemies.js';
import { AppUI } from '../ui/appUI.js';

/**
 * ============================================================================
 * 6. RogueManager (기사도 로그라이크 모드 진행 · 층 이동 · 보상 관리자)
 * - 흐름: 새 런 시작 -> 0층 초기 특성 3택 1 -> 출발 보급 카드 3장 선택
 *         -> 갈림길 선택(일반/엘리트/캠프/보스) -> 전투 또는 캠프 -> 보상 정산 -> 다음 층(advanceFloor) 반복
 * ============================================================================
 */
export const RogueManager = {
  STARTER_DECK: ['001', '001', '001', '010', '010', '010', '005', '002', '011'], // 고정 기본 덱 9장
  MIN_DECK_SIZE: 9,        // 캠프 카드 제거 시 유지해야 하는 최소 덱 매수
  BASE_MAX_DECK_SIZE: 21,  // 기본 최대 덱 상한 ([003 학자안경] 보유 시 24장으로 확장)
  NORMAL_MAX_FLOOR: 50, // 1~50층 일반 구간 상한 고정 (51층부터 몽중몽)

  // 현재 진행 중인 로그라이크 런의 런타임 상태
  state: {
    active: false, floor: 1, hp: 150, maxHp: 150, hitTakenCount: 0,
    deck: [], relics: [], traits: [], clearedBosses: [],
    relic015Wins: 0,
    runLog: [],
    deathCause: '',
    dreamUnlocked: false,
    dreamStars: 0
  },
  currentPaths: [], // 현재 층 갈림길에 제시된 방 유형 목록 (예: ['NORMAL', 'ELITE', 'CAMP'])
  rewardQueue: [],  // 전투 승리 후 순차적으로 처리할 보상 대기열 (카드 -> 유물 -> 특성 순)
  pendingDreamAnchorUpdate: false, // 몽중몽 보스 격파 후 보상 정산이 끝나면 체크포인트 갱신

  // 노말모드 기사도 최대 층
  getMaxFloor() {
    return this.NORMAL_MAX_FLOOR;
  },

  // 몽중몽 최대 층
  isDreamMode() {
    return this.state.floor > this.NORMAL_MAX_FLOOR;
  },

  // 현재 스펙을 콜드슬립 체크포인트에 저장 (51층 최초 진입 및 몽중몽 보스 격파 직후 호출)
  saveDreamAnchor() {
    this.state.dreamUnlocked = true;
    SaveLedger.set('dream.unlocked', true);
    SaveLedger.set('dream.anchor.floor', this.state.floor);
    SaveLedger.set('dream.anchor.hp', this.state.hp);
    SaveLedger.set('dream.anchor.maxHp', this.state.maxHp);
    SaveLedger.set('dream.anchor.hitTakenCount', this.state.hitTakenCount);
    SaveLedger.set('dream.anchor.deck', this.state.deck.join(','));
    SaveLedger.set('dream.anchor.relics', this.state.relics.join(','));
    SaveLedger.set('dream.anchor.traits', this.state.traits.join(','));
  },

  // 몽중몽 패배 시 콜드슬립 스냅샷으로 상태 복원 (runLog와 deathCause는 유지)
  restoreFromDreamAnchor() {
    const parseList = (str) => String(str || '').split(',').map(s => s.trim()).filter(Boolean);
    const anchorFloor = Number(SaveLedger.get('dream.anchor.floor')) || (this.NORMAL_MAX_FLOOR + 1);
    const savedDeck = parseList(SaveLedger.get('dream.anchor.deck'));

    this.state.active = true;
    this.state.floor = anchorFloor;
    this.state.hp = Number(SaveLedger.get('dream.anchor.hp')) || 150;
    this.state.maxHp = Number(SaveLedger.get('dream.anchor.maxHp')) || 150;
    this.state.hitTakenCount = Number(SaveLedger.get('dream.anchor.hitTakenCount')) || 0;
    this.state.deck = savedDeck.length >= this.MIN_DECK_SIZE ? savedDeck : [...this.STARTER_DECK];
    this.state.relics = parseList(SaveLedger.get('dream.anchor.relics'));
    this.state.traits = parseList(SaveLedger.get('dream.anchor.traits'));
    this.state.runLog.push(`💫몽중몽 회귀(${anchorFloor}F)`);
    this.syncToSaveLedger();
    return anchorFloor;
  },

  // 특성을 반영한 현재 최대 덱 상한 계산
  getMaxDeckSize() {
    let max = this.BASE_MAX_DECK_SIZE;
    this.state.traits.forEach(tid => {
      if (TraitDB[tid]?.modifyMaxDeckSize) max = TraitDB[tid].modifyMaxDeckSize(max);
    });
    return max;
  },

  // 특성을 반영한 전투 승리 카드 보상 선택지 개수 계산 (기본 3택 1, 학자안경 시 4택 1)
  getRewardCardChoiceCount() {
    let cnt = 3;
    this.state.traits.forEach(tid => {
      if (TraitDB[tid]?.modifyRewardCardChoices) cnt = TraitDB[tid].modifyRewardCardChoices(cnt);
    });
    return cnt;
  },

  hasRelic(id) { return this.state.relics.includes(id); },
  hasTrait(id) { return this.state.traits.includes(id); },

  // 현재 런 상태를 SaveLedger(텍스트 세이브)에 동기화 저장
  syncToSaveLedger() {
    SaveLedger.set('roguelike.active', this.state.active);
    SaveLedger.set('roguelike.floor', this.state.floor);
    SaveLedger.set('roguelike.hp', this.state.hp);
    SaveLedger.set('roguelike.maxHp', this.state.maxHp);
    SaveLedger.set('roguelike.hitTakenCount', this.state.hitTakenCount);
    SaveLedger.set('roguelike.deck', this.state.deck.join(','));
    SaveLedger.set('roguelike.relics', this.state.relics.join(','));
    SaveLedger.set('roguelike.traits', this.state.traits.join(','));
    SaveLedger.set('roguelike.clearedBosses', this.state.clearedBosses.join(','));
    SaveLedger.set('roguelike.relic015Wins', this.state.relic015Wins);
    SaveLedger.set('roguelike.runLog', this.state.runLog.join(' > '));
    SaveLedger.set('roguelike.deathCause', this.state.deathCause);
    SaveLedger.set('dream.unlocked', this.state.dreamUnlocked);
    SaveLedger.set('dream.stars', this.state.dreamStars);
    SaveManager.autoSave();
  },

  // SaveLedger에 기록된 텍스트 데이터를 불러와 RogueManager.state에 복원
  loadFromSaveLedger() {
    const parseList = (str) => String(str || '').split(',').map(s => s.trim()).filter(Boolean);
    this.state.active = Boolean(SaveLedger.get('roguelike.active'));
    this.state.floor = Number(SaveLedger.get('roguelike.floor')) || 1;
    this.state.hp = Number(SaveLedger.get('roguelike.hp')) || 150;
    this.state.maxHp = Number(SaveLedger.get('roguelike.maxHp')) || 150;
    this.state.hitTakenCount = Number(SaveLedger.get('roguelike.hitTakenCount')) || 0;
    const savedDeck = parseList(SaveLedger.get('roguelike.deck'));
    this.state.deck = savedDeck.length >= this.MIN_DECK_SIZE ? savedDeck : [...this.STARTER_DECK];
    this.state.relics = parseList(SaveLedger.get('roguelike.relics'));
    this.state.traits = parseList(SaveLedger.get('roguelike.traits'));
    this.state.clearedBosses = parseList(SaveLedger.get('roguelike.clearedBosses'));
    this.state.relic015Wins = Number(SaveLedger.get('roguelike.relic015Wins')) || 0;
    const rawLog = String(SaveLedger.get('roguelike.runLog') || '').trim();
    this.state.runLog = rawLog ? rawLog.split(' > ').map(s => s.trim()).filter(Boolean) : [];
    this.state.deathCause = String(SaveLedger.get('roguelike.deathCause') || '');
    this.state.dreamUnlocked = Boolean(SaveLedger.get('dream.unlocked'));
    this.state.dreamStars = Number(SaveLedger.get('dream.stars')) || 0;
  },

  // [새 기사도 시작] 상태 초기화 후 0층 초기 특성 선택 화면으로 진입
  startNewRun() {
    this.pendingDreamAnchorUpdate = false;
    this.state = {
      active: true, floor: 1, hp: 150, maxHp: 150, hitTakenCount: 0,
      deck: [...this.STARTER_DECK], relics: [], traits: [], clearedBosses: [],
      relic015Wins: 0,
      runLog: [],
      deathCause: '',
      dreamUnlocked: false,
      dreamStars: 0
    };
    SaveLedger.set('dream.anchor.floor', this.NORMAL_MAX_FLOOR + 1);
    SaveLedger.set('dream.anchor.hp', 150);
    SaveLedger.set('dream.anchor.maxHp', 150);
    SaveLedger.set('dream.anchor.hitTakenCount', 0);
    SaveLedger.set('dream.anchor.deck', '');
    SaveLedger.set('dream.anchor.relics', '');
    SaveLedger.set('dream.anchor.traits', '');
    this.syncToSaveLedger();
    AppUI.mode = 'ROGUE_HUB';
    AppUI.go('screen-choice');
    this.renderStartingTraitSelection();
  },

  // [기사도 이어하기] 세이브 데이터 로드 후 미완료된 초기 세팅 단계 또는 현재 층 갈림길로 복귀
  continueFromSave() {
    this.loadFromSaveLedger();
    this.state.active = true;
    AppUI.mode = 'ROGUE_HUB';
    AppUI.go('screen-choice');
    if (this.state.traits.length === 0 && this.state.floor === 1) {
      this.renderStartingTraitSelection();
    } else if (this.state.deck.length < 12 && this.state.floor === 1) {
      const currentStep = (this.state.deck.length - this.STARTER_DECK.length) + 1;
      this.renderStartingCardDraft(Math.max(1, currentStep), 3);
    } else {
      this.enterHubForCurrentFloor();
    }
  },

  // 무작위 특성 3종을 제시해 1개를 고르는 초기 특성 화면 렌더링
  renderStartingTraitSelection() {
    const offeredIds = RNG.sampleUnique(Object.keys(TraitDB), 3);
    AppUI.setChoiceScreen(
      '🌟 초기 특성 선택 (3택 1)',
      '이번 기사도 여정을 함께할 고유 특성을 1개 선택하십시오.',
      offeredIds.map(tid => {
        const t = TraitDB[tid];
        return {
          kind: 'TRAIT',
          id: t.id,
          badge: `특성 ${t.id}`,
          title: t.name,
          desc: t.desc,
          borderColor: 'var(--fx-blue)',
          onClick: () => this.pickStartingTrait(tid)
        };
      }),
      { layout: 'showcase' }
    );
  },

  // 선택한 초기 특성을 적용(최대 HP 증감 등 즉시 효과 포함)하고 출발 보급 3장 선택으로 전환
  pickStartingTrait(traitId) {
    if (!this.hasTrait(traitId)) {
      this.state.traits.push(traitId);
      if (TraitDB[traitId]?.onAcquire) TraitDB[traitId].onAcquire(this.state);
    }
    this.syncToSaveLedger();
    this.renderStartingCardDraft(1, 3);
  },

  // 전체 카드 도감에서 기본 9장에 추가할 자유 카드 3장을 1장씩 순차 선택하는 화면 렌더링
  renderStartingCardDraft(step, total) {
    this.isDraftPicking = false;
    const offeredIds = Object.keys(CardDB).filter(id => !CardDB[id].isToken).sort((a, b) => a.localeCompare(b));

    const items = offeredIds.map(cid => {
      const c = CardDB[cid];
      const copies = this.state.deck.filter(x => x === cid).length;
      const canAdd = copies < 3; // 동명 카드 최대 3장 제한
      return {
        kind: 'CARD',
        cardData: c,
        copies,
        title: `🃏 [${c.id}] ${c.name} (코스트 ${c.cost} | 보유 ${copies}/3)`,
        desc: `${c.desc}${!canAdd ? ' [동명 3장 제한]' : ''}`,
        borderColor: 'var(--fx-yellow)',
        disabled: !canAdd,
        onClick: (e, el) => {
          if (!canAdd || this.isDraftPicking) return;
          this.isDraftPicking = true;

          // 카드 선택 시 0.3초 동안 초록색 테두리 및 '추가!' 팝업 피드백 표시
          if (el) {
            el.style.position = 'relative';
            el.classList.add('draft-picked');
            const badge = document.createElement('div');
            badge.className = 'draft-pop-text';
            badge.textContent = '추가!';
            el.appendChild(badge);
          }

          setTimeout(() => {
            this.state.deck.push(cid);
            this.syncToSaveLedger();
            this.isDraftPicking = false;
            if (step < total) this.renderStartingCardDraft(step + 1, total);
            else this.enterHubForCurrentFloor();
          }, 300);
        }
      };
    });

    const pickedNames = this.state.deck.slice(this.STARTER_DECK.length).map(id => CardDB[id]?.name || id);
    AppUI.setChoiceScreen(
      `🎒 출발 보급 — 자유 카드 선택 (${step}/${total})`,
      `기본 9장에 합류시킬 카드를 조합별로 필터링해 선택하십시오. (현재 덱 ${this.state.deck.length}/12장)`,
      items,
      {
        layout: 'cards-grid',
        enableCardFilters: true,
        draftProgress: { step, total, pickedNames }
      }
    );
  },

  // 현재 층의 갈림길 허브로 진입
  enterHubForCurrentFloor() {
    AppUI.mode = 'ROGUE_HUB';
    AppUI.go('screen-choice');

    // 51층 이상 최초 진입(기존 v1.09 51층 주차 세이브 이어하기 포함) 시 콜드슬립 체크포인트 자동 생성
    if (this.isDreamMode() && !this.state.dreamUnlocked) {
      this.saveDreamAnchor();
      this.syncToSaveLedger();
    }

    this.generatePathsForCurrentFloor();
    this.renderPathSelection();
  },

  /**
   * 현재 층의 선택지(갈림길) 생성 규칙:
   * - 10층 단위: 보스 단독 등장
   * - 각 구간 첫 층(1, 11, 21층...): 엘리트 제외 (일반/캠프 중 등장)
   * - 보스 직전 층(9, 19, 29층...) 또는 [006 요람사진] 보유 시: 캠프 1개 확정 포함
   */
  generatePathsForCurrentFloor() {
    if (this.isDreamMode()) {
      this.currentPaths = ['NORMAL', 'ELITE', 'CAMP', 'LAKE', 'BOSS', 'DREAM_BOSS'];
      return;
    }

    const floor = this.state.floor;
    if (floor % 10 === 0) {
      this.currentPaths = ['BOSS'];
      return;
    }

    const optionCount = RNG.randInt(2, 3);
    const pool = (floor % 10 === 1) ? ['NORMAL', 'CAMP'] : ['NORMAL', 'ELITE', 'CAMP'];
    let options = RNG.sampleUnique(pool, Math.min(optionCount, pool.length));

    const isCampMilestone = (floor % 10 === 9);
    const forceCamp = isCampMilestone || this.hasRelic('006');

    if (forceCamp && !options.includes('CAMP')) {
      options[RNG.randInt(0, options.length - 1)] = 'CAMP';
    }

    this.currentPaths = RNG.sampleUnique(options, options.length);
  },

  // 생성된 갈림길(일반 / 엘리트 / 캠프 / 호수 / 보스 / 흩어진 별빛) 선택지 UI 렌더링
  renderPathSelection() {
    const meta = {
      NORMAL: { title: '일반 조우', icon: '⚔️', badge: '카드 보상', desc: '일반 적과 교전합니다.', color: 'var(--accent)' },
      ELITE: { title: '엘리트 강적', icon: '🔥', badge: '카드 + 유물', desc: '강력한 적과 교전합니다.', color: 'var(--fx-purple)' },
      CAMP: { title: '야영지 캠프', icon: '⛺', badge: '회복 / 제거', desc: '체력 35% 회복 또는 덱에서 카드 1장을 제거합니다.', color: 'var(--fx-green)' },
      LAKE: { title: '고요한 호수', icon: '🌊', badge: '완전회복 / 정제', desc: '체력을 100% 회복하거나 보유한 특성·유물 중 1개를 제거합니다.', color: 'var(--fx-blue)' },
      BOSS: { title: '층의 지배자', icon: '👑', badge: 'HP 50% + 풀보상', desc: '보스와 결전을 치릅니다. (카드 + 유물 + 특성)', color: 'var(--fx-red)' }
    };

    const items = this.currentPaths.map(type => {
      if (type === 'DREAM_BOSS') {
        const nextBossId = DREAM_BOSS_ORDER[this.state.dreamStars];
        const bossDef = nextBossId ? EnemyDB[nextBossId] : null;
        if (bossDef) {
          return {
            kind: 'PATH',
            nodeType: 'DREAM_BOSS',
            icon: '⭐',
            badge: `HP ${bossDef.maxHp} · 별빛 보스`,
            title: `흩어진 별빛: ${bossDef.name}`,
            desc: `다른 가능성의 강적 [${bossDef.name}]와(과) 결전! (격파 시 ⭐+1 · 체크포인트 갱신 · 풀보상)`,
            borderColor: 'var(--fx-yellow)',
            disabled: false,
            onClick: () => this.startCombatNode('DREAM_BOSS')
          };
        }
        return {
          kind: 'PATH',
          nodeType: 'DREAM_BOSS',
          icon: '✨',
          badge: '모두 격파 완료',
          title: `흩어진 별빛`,
          desc: `흩어진 별빛을 모두 쓰러뜨렸습니다. 일반·엘리트·캠프·호수로 자유롭게 등반을 이어갈 수 있습니다.`,
          borderColor: 'var(--border)',
          disabled: true
        };
      }

      return {
        kind: 'PATH',
        nodeType: type,
        icon: meta[type].icon,
        badge: meta[type].badge,
        title: meta[type].title,
        desc: meta[type].desc,
        borderColor: meta[type].color,
        onClick: () => {
          if (type === 'CAMP') this.renderCampView();
          else if (type === 'LAKE') this.renderLakeView();
          else this.startCombatNode(type);
        }
      };
    });

    if (this.isDreamMode()) {
      const anchorFloor = Number(SaveLedger.get('dream.anchor.floor')) || (this.NORMAL_MAX_FLOOR + 1);
      AppUI.setChoiceScreen(
        `🌙 ${this.state.floor}층 — 기사도: 몽중몽 (⭐${this.state.dreamStars})`,
        `체크포인트: ${anchorFloor}층 · 원하는 구역으로 출정하십시오.`,
        items,
        { layout: 'nodes' }
      );
    } else {
      const bossIn = 10 - (this.state.floor % 10 || 10);
      const bossHint = bossIn === 0 ? '보스 결전 층!' : `보스까지 ${bossIn}층`;
      AppUI.setChoiceScreen(
        `🧭 ${this.state.floor}층 갈림길`,
        `${bossHint} · 다음 여정을 선택하십시오.`,
        items,
        { layout: 'nodes' }
      );
    }
  },

  // 캠프 화면 렌더링: 최대 HP의 35% 휴식 회복 또는 마스터 덱에서 카드 1장 영구 제거
  renderCampView() {
    const healAmt = Math.floor(this.state.maxHp * 0.35);
    const canRemove = this.state.deck.length > this.MIN_DECK_SIZE;
    const items = [
      {
        kind: 'SANCTUARY_HERO',
        icon: 'CAMP',
        title: `휴식: 체력 35% 회복 (+${healAmt} HP)`,
        desc: `체력을 ${Math.min(this.state.maxHp, this.state.hp + healAmt)} / ${this.state.maxHp}(으)로 회복하고 다음 층으로 이동합니다.`,
        borderColor: 'var(--fx-green)',
        onClick: () => {
          this.state.hp = Math.min(this.state.maxHp, this.state.hp + healAmt);
          this.state.runLog.push(`${this.state.floor}F:캠프(휴식/HP:${this.state.hp})`);
          this.advanceFloor();
        }
      }
    ];

    if (canRemove) {
      this.state.deck.forEach((cid, idx) => {
        const c = CardDB[cid];
        items.push({
          kind: 'CARD',
          cardData: c,
          removeMode: true,
          title: `🗑️ 카드 제거: [${c.id}] ${c.name}`,
          desc: c.desc,
          borderColor: 'var(--fx-red)',
          onClick: () => {
            this.state.deck.splice(idx, 1);
            this.state.runLog.push(`${this.state.floor}F:캠프(제거:${c.name})`);
            this.advanceFloor();
          }
        });
      });
    } else {
      items.push({
        title: `🚫 카드 제거 불가 (최소 덱 ${this.MIN_DECK_SIZE}장 제한)`,
        desc: '현재 덱이 최소 매수이므로 카드를 더 제거할 수 없습니다.',
        disabled: true
      });
    }

    AppUI.setChoiceScreen(
      `⛺ ${this.state.floor}층 야영지 캠프`,
      '체력을 회복하거나 덱에서 제거할 카드 1장을 선택하십시오.',
      items,
      { layout: 'sanctuary', sectionLabel: `🗑️ 덱에서 영구 제거할 카드 선택 (현재 ${this.state.deck.length}장 · 최소 ${this.MIN_DECK_SIZE}장)` }
    );
  },

  // 호수 렌더링
  renderLakeView() {
    const items = [
      {
        kind: 'SANCTUARY_HERO',
        icon: 'LAKE',
        title: `호수 휴식: 체력 100% 완전 회복 (HP ${this.state.hp} → ${this.state.maxHp})`,
        desc: `호수에 몸을 담가 체력을 최대치(${this.state.maxHp})까지 완전히 회복하고 다음 층으로 이동합니다.`,
        borderColor: 'var(--fx-blue)',
        onClick: () => {
          this.state.hp = this.state.maxHp;
          this.state.runLog.push(`${this.state.floor}F:호수(완전회복/HP:${this.state.hp})`);
          this.advanceFloor();
        }
      }
    ];

    // 보유 특성 제거 목록
    this.state.traits.forEach((tid, idx) => {
      const t = TraitDB[tid];
      if (!t) return;
      items.push({
        kind: 'TRAIT',
        id: t.id,
        badge: '클릭 시 제거',
        title: t.name,
        desc: `${t.desc} (제거 시 최대 HP 변동 효과도 원복됩니다.)`,
        borderColor: 'var(--fx-blue)',
        onClick: () => {
          this.state.traits.splice(idx, 1);
          if (t.onRemove) t.onRemove(this.state);
          this.state.runLog.push(`${this.state.floor}F:호수(특성제거:${t.name})`);
          this.advanceFloor();
        }
      });
    });

    // 보유 유물 제거 목록
    this.state.relics.forEach((rid, idx) => {
      const r = RelicDB[rid];
      if (!r) return;
      items.push({
        kind: 'RELIC',
        id: r.id,
        badge: '클릭 시 제거',
        title: r.name,
        desc: r.desc,
        borderColor: 'var(--fx-yellow)',
        onClick: () => {
          this.state.relics.splice(idx, 1);
          if (rid === '015') this.state.relic015Wins = 0;
          this.state.runLog.push(`${this.state.floor}F:호수(유물제거:${r.name})`);
          this.advanceFloor();
        }
      });
    });

    const footerActions = [
      {
        title: '↩️ 갈림길로 돌아가기',
        onClick: () => this.renderPathSelection()
      }
    ];

    AppUI.setChoiceScreen(
      `🌊 ${this.state.floor}층 고요한 호수`,
      `체력을 100% 회복하거나, 빌드에 방해되는 특성(${this.state.traits.length}) · 유물(${this.state.relics.length})을 1개 버릴 수 있습니다.`,
      items,
      { layout: 'sanctuary', sectionLabel: '🗑️ 제거할 특성 또는 유물 선택', footerActions }
    );
  },

  /**
   * 전투 노드(NORMAL / ELITE / BOSS) 진입 및 CombatEngine 세팅
   * - 층수에 따라 10층 단위 티어 스케일링 적용: 적 최대 HP × 1.45^tier, 물리 공격력 +3×tier
   */
  startCombatNode(type) {
    let enemyId = 'COAL_MOLE';
    if (type === 'NORMAL') {
      enemyId = RNG.pickRandom(Object.values(EnemyDB).filter(e => !e.isBoss && !e.isElite && !e.isDreamBoss)).id;
    } else if (type === 'ELITE') {
      enemyId = RNG.pickRandom(Object.values(EnemyDB).filter(e => e.isElite && !e.isDreamBoss)).id;
    } else if (type === 'BOSS') {
      const allBosses = Object.values(EnemyDB).filter(e => e.isBoss && !e.isDreamBoss);
      if (this.isDreamMode()) {
        enemyId = RNG.pickRandom(allBosses).id;
      } else {
        const uncleared = allBosses.filter(b => !this.state.clearedBosses.includes(b.id));
        enemyId = RNG.pickRandom(uncleared.length > 0 ? uncleared : allBosses).id;
      }
    } else if (type === 'DREAM_BOSS') {
      enemyId = DREAM_BOSS_ORDER[this.state.dreamStars];
      if (!enemyId || !EnemyDB[enemyId]) return;
    }

    const eng = AppUI.engine;
    eng.combatEnded = false;
    eng.turn = 1;
    eng.replayDepth = 0;
    eng.isEnemyTurn = false;
    eng.phaseJustChanged = false;

    eng.player = new Entity('토끼기사', this.state.maxHp, true);
    eng.player.hp = this.state.hp;
    eng.player.energy = 0;
    eng.player.runTrackers.hitTakenCount = this.state.hitTakenCount;

    this.state.traits.forEach(tid => {
      const def = TraitDB[tid];
      if (!def) return;
      eng.player.traits.push({ id: tid, state: {} });
      if (def.modifyMaxEnergy) eng.player.maxEnergy = def.modifyMaxEnergy(eng.player.maxEnergy);
      if (def.modifyMaxCarryOver) eng.player.maxCarryOver = def.modifyMaxCarryOver(eng.player.maxCarryOver);
    });
    this.state.relics.forEach(rid => {
      const def = RelicDB[rid];
      if (!def) return;
      const inst = { id: rid, state: {} };
      if (def.onInit) def.onInit(inst);
      eng.player.relics.push(inst);
    });

    const shuffledIds = RNG.sampleUnique(this.state.deck, this.state.deck.length);
    eng.player.deck = shuffledIds.map(cid => eng.createCardInstance(cid));

    // 적 엔티티 초기화: 몽중몽 보스는 고정 스펙, 일반·엘리트는 4티어(50층) 상한 고정
    const eDef = EnemyDB[enemyId];
    let scaledHp = eDef.maxHp;
    let tierDamageBonus = 0;
    if (!eDef.isDreamBoss) {
      const tier = Math.min(4, Math.floor((this.state.floor - 1) / 10));
      scaledHp = Math.floor(eDef.maxHp * Math.pow(1.45, tier));
      tierDamageBonus = tier * 3;
    }

    eng.enemy = new Entity(eDef.name, scaledHp, false);
    eng.enemy.enemyId = enemyId;
    eng.enemy.tierDamageBonus = tierDamageBonus;
    if (enemyId === 'BOSS_ARCHANGEL_NAEL') {
      eng.statuses.setOrMaxContext(eng.enemy, 'CTX_ASCENDANT', 1);
    }
    if (eDef.onBattleStart) {
      eDef.onBattleStart(eng, eng.enemy, eng.player);
    }

    eng.onCardPlayedCallback = null;
    eng.onCombatEndCallback = (victory) => {
      CombatEvents.emit('stage:combatEnd', { victory });
      AppUI.runAfterLogs(() => this.onCombatFinished(victory, type, enemyId));
    };

    AppUI.enterRogueCombatView({
      floor: this.state.floor,
      isDream: this.isDreamMode(),
      nodeType: type,
      enemyId,
      isBoss: Boolean(eDef.isBoss),
      isElite: Boolean(eDef.isElite),
      isDreamBoss: Boolean(eDef.isDreamBoss)
    });
    eng.emitLog(`⚔️ [${this.state.floor}층] ${eDef.name} (HP ${scaledHp}) 전투 개시!`, 'log-sys');
    eng.startPlayerTurn();
  },

  /**
   * 전투 종료 후 승패 정산 및 보상 대기열(rewardQueue) 구성
   * - 패배 시: 사망 원인 및 여정 로그 기록 후 런 종료(active = false)
   * - 승리 시: 노드 유형(일반/엘리트/보스) 및 유물(마도서, 별빛 망토)에 따라 보상 큐 적재
   * - 몽중몽 추가
   */
  onCombatFinished(victory, nodeType, enemyId) {
    const eng = AppUI.engine;
    const eName = EnemyDB[enemyId]?.name || enemyId;
    this.state.hp = eng.player.hp;
    this.state.hitTakenCount = eng.player.runTrackers.hitTakenCount;

    if (!victory) {
      const cause = eng.player.lastHitReason || '알 수 없음';
      this.state.deathCause = `${this.state.floor}F ${eName} (${eng.turn}턴) - [${cause}]`;
      this.state.runLog.push(`${this.state.floor}F:${eName}(패/${eng.turn}T)`);

      // 몽중몽 구간 패배 시: 세이브 삭제 대신 콜드슬립 체크포인트로 즉시 복구
      if (this.isDreamMode() && this.state.dreamUnlocked) {
        const anchorFloor = this.restoreFromDreamAnchor();
        AppUI.mode = 'ROGUE_HUB';
        AppUI.go('screen-choice');
        AppUI.setChoiceScreen(
          '💫 몽중몽 도전 실패 — 체크포인트 회귀',
          `${this.state.deathCause}에 의해 쓰러졌습니다. 마지막 체크포인트(${anchorFloor}층) 스펙으로 복구되었습니다.`,
          [
            {
              title: `🔄 ${anchorFloor}층 체크포인트에서 다시 도전`,
              desc: `HP ${this.state.hp}/${this.state.maxHp} · 덱 ${this.state.deck.length}장 상태로 몽중몽 허브로 복귀합니다.`,
              borderColor: 'var(--fx-yellow)',
              iconName: 'sword',
              onClick: () => this.enterHubForCurrentFloor()
            },
            {
              title: '🏠 타이틀로 돌아가기',
              desc: '복구된 체크포인트 세이브를 유지한 채 로비로 이동합니다.',
              borderColor: 'var(--border)',
              iconName: 'home',
              onClick: () => AppUI.returnToLobby()
            }
          ],
          {
            layout: 'run-result',
            resultMeta: {
              variant: 'dream-retry',
              isDream: true,
              floor: anchorFloor,
              dreamStars: this.state.dreamStars,
              deckCount: this.state.deck.length,
              relicCount: this.state.relics.length,
              traitCount: this.state.traits.length,
              hitTakenCount: this.state.hitTakenCount,
              deathCause: `${this.state.deathCause} · 체크포인트(${anchorFloor}층) 복구 완료`,
              runLog: [...this.state.runLog]
            }
          }
        );
        return;
      }

      // 1~50층 일반 구간 패배 시: 기존과 동일하게 런 종료
      this.state.active = false;
      this.syncToSaveLedger();
      AppUI.mode = 'ROGUE_HUB';
      AppUI.go('screen-choice');
      AppUI.setChoiceScreen('💀 기사도 등반 실패', `${this.state.deathCause}에 의해 쓰러졌습니다.`, [
        { title: '🏠 타이틀로 돌아가기', desc: '세이브를 정리하고 메인 화면으로 이동합니다.', borderColor: 'var(--fx-red)', iconName: 'home', onClick: () => AppUI.returnToLobby() }
      ], {
        layout: 'run-result',
        resultMeta: {
          variant: 'defeat',
          isDream: false,
          floor: this.state.floor,
          maxFloor: this.NORMAL_MAX_FLOOR,
          deckCount: this.state.deck.length,
          relicCount: this.state.relics.length,
          traitCount: this.state.traits.length,
          hitTakenCount: this.state.hitTakenCount,
          deathCause: this.state.deathCause,
          runLog: [...this.state.runLog]
        }
      });
      return;
    }

    const resultTag = eng.enemy.peaceAchieved ? '평화' : '승';
    this.state.runLog.push(`${this.state.floor}F:${eName}(${resultTag}/${eng.turn}T/HP:${eng.player.hp})`);
    this.rewardQueue = [];

    if (nodeType === 'NORMAL') {
      if (enemyId === 'NUN_NAEL' && eng.enemy.peaceAchieved) {
        this.rewardQueue.push({
          type: 'CARD',
          allCards: true,
          note: '✨ [나엘의 축복] 평화를 지킨 보답으로 전체 카드 중 1장을 선택하십시오!'
        });
      } else {
        this.rewardQueue.push({ type: 'CARD' });
      }
      if (this.hasRelic('005') && RNG.randInt(1, 100) <= 20) {
        this.rewardQueue.push({ type: 'RELIC', note: '🏺 유물 [마도서] 20% 확률 발동!' });
      }
    } else if (nodeType === 'ELITE') {
      this.rewardQueue.push({ type: 'CARD' });
      this.rewardQueue.push({ type: 'RELIC' });
    } else if (nodeType === 'BOSS') {
      if (!this.state.clearedBosses.includes(enemyId)) this.state.clearedBosses.push(enemyId);
      const healAmt = Math.floor(this.state.maxHp * 0.5);
      this.state.hp = Math.min(this.state.maxHp, this.state.hp + healAmt);
      this.rewardQueue.push({ type: 'CARD', note: `👑 보스 격파! 체력 50%(+${healAmt}) 회복 완료` });
      this.rewardQueue.push({ type: 'RELIC' });
      this.rewardQueue.push({ type: 'TRAIT' });
    } else if (nodeType === 'DREAM_BOSS') {
      this.state.dreamStars += 1;
      this.pendingDreamAnchorUpdate = true;
      const healAmt = Math.floor(this.state.maxHp * 0.5);
      this.state.hp = Math.min(this.state.maxHp, this.state.hp + healAmt);
      this.rewardQueue.push({ type: 'CARD', note: `⭐ 흩어진 별빛 [${eName}] 격파! (⭐${this.state.dreamStars}) 체력 50%(+${healAmt}) 회복` });
      this.rewardQueue.push({ type: 'RELIC' });
      this.rewardQueue.push({ type: 'TRAIT' });
    }

    this.state.relics.forEach(rid => {
      if (RelicDB[rid]?.onCombatVictory) {
        RelicDB[rid].onCombatVictory(this, this.rewardQueue);
      }
    });

    this.syncToSaveLedger();
    AppUI.mode = 'ROGUE_HUB';
    AppUI.go('screen-choice');
    this.processNextReward();
  },

  // 보상 대기열에서 다음 보상을 하나씩 꺼내 화면에 표시 (모두 처리했으면 다음 층으로 이동)
  processNextReward() {
    if (this.rewardQueue.length === 0) {
      this.advanceFloor();
      return;
    }
    const next = this.rewardQueue.shift();
    if (next.type === 'CARD') this.renderCardReward(next.note, !!next.allCards);
    else if (next.type === 'RELIC') this.renderRelicReward(next.note, !!next.isBonus);
    else if (next.type === 'TRAIT') this.renderTraitReward();
  },

  // 카드 보상 선택 화면 렌더링 (일반 3~4택 1 또는 별빛 망토/나엘 축복 전체 카드 선택)
  renderCardReward(note = '', allCards = false) {
    const choiceCount = this.getRewardCardChoiceCount();
    const selectableCardIds = Object.keys(CardDB).filter(id => !CardDB[id].isToken);
    const offeredIds = allCards
      ? selectableCardIds.sort((a, b) => a.localeCompare(b))
      : RNG.sampleUnique(selectableCardIds, choiceCount);

    const maxDeck = this.getMaxDeckSize();
    const isFull = this.state.deck.length >= maxDeck;

    const footerActions = [
      {
        title: '⏭️ 카드 보상 건너뛰기',
        onClick: () => this.processNextReward()
      }
    ];

    const items = offeredIds.map(cid => {
      const c = CardDB[cid];
      const copies = this.state.deck.filter(x => x === cid).length;
      const canAdd = !isFull && copies < 3;
      return {
        kind: 'CARD',
        cardData: c,
        copies,
        title: `🃏 [${c.id}] ${c.name} (코스트 ${c.cost} | 보유 ${copies}/3)`,
        desc: `${c.desc}${!canAdd ? (isFull ? ' [덱 상한 도달]' : ' [동명 3장 제한]') : ''}`,
        borderColor: 'var(--fx-yellow)',
        disabled: !canAdd,
        onClick: () => {
          if (!canAdd) return;
          this.state.deck.push(cid);
          this.syncToSaveLedger();
          this.processNextReward();
        }
      };
    });

    const titleText = allCards ? '✨ 별빛 망토 — 전체 카드 선택' : '🎁 전투 승리 — 카드 보상';
    AppUI.setChoiceScreen(
      titleText,
      note || `원하는 카드를 1장 선택하십시오. (현재 덱 ${this.state.deck.length}/${maxDeck}장)`,
      items,
      {
        layout: allCards ? 'cards-grid' : 'cards-showcase',
        enableCardFilters: allCards,
        footerActions
      }
    );
  },

  // 미보유 유물 중 무작위 2종을 제시해 1개를 고르는 유물 보상 화면 렌더링
  renderRelicReward(note = '', isBonus = false) {
    const unowned = Object.keys(RelicDB).filter(id => !this.hasRelic(id));
    if (unowned.length === 0) { this.processNextReward(); return; }
    const offered = RNG.sampleUnique(unowned, 2);

    const items = offered.map(rid => {
      const r = RelicDB[rid];
      return {
        kind: 'RELIC',
        id: r.id,
        badge: `유물 ${r.id}`,
        title: r.name,
        desc: r.desc,
        borderColor: 'var(--fx-yellow)',
        onClick: () => {
          if (!this.hasRelic(rid)) {
            this.state.relics.push(rid);
            this.state.traits.forEach(tid => {
              if (TraitDB[tid]?.onRelicAcquired) {
                TraitDB[tid].onRelicAcquired(this, this.rewardQueue, isBonus);
              }
            });
          }
          this.syncToSaveLedger();
          this.processNextReward();
        }
      };
    });

    AppUI.setChoiceScreen(
      '🏺 유물 보상 (2택 1)',
      note || '보유하지 않은 유물 중 1개를 선택하십시오.',
      items,
      {
        layout: 'showcase',
        footerActions: [{ title: '⏭️ 유물 건너뛰기', onClick: () => this.processNextReward() }]
      }
    );
  },

  // 보스 격파 후 미보유 특성 중 무작위 2종을 제시해 1개를 고르는 특성 보상 화면 렌더링
  renderTraitReward() {
    const unowned = Object.keys(TraitDB).filter(id => !this.hasTrait(id));
    if (unowned.length === 0) { this.processNextReward(); return; }
    const offered = RNG.sampleUnique(unowned, 2);

    const items = offered.map(tid => {
      const t = TraitDB[tid];
      return {
        kind: 'TRAIT',
        id: t.id,
        badge: `특성 ${t.id}`,
        title: t.name,
        desc: t.desc,
        borderColor: 'var(--fx-blue)',
        onClick: () => {
          if (!this.hasTrait(tid)) {
            this.state.traits.push(tid);
            if (t.onAcquire) t.onAcquire(this.state);
          }
          this.syncToSaveLedger();
          this.processNextReward();
        }
      };
    });

    AppUI.setChoiceScreen(
      '🧬 보스 격파 — 특성 보상 (2택 1)',
      '보유하지 않은 특성 중 1개를 선택하십시오.',
      items,
      {
        layout: 'showcase',
        footerActions: [{ title: '⏭️ 특성 건너뛰기', onClick: () => this.processNextReward() }]
      }
    );
  },

  // 다음 층으로 전진하며 층 이동 시 발동하는 특성 효과(빳빳한 털, 약초 채집가) 적용
  advanceFloor() {
    this.state.floor += 1;
    this.state.traits.forEach(tid => {
      if (TraitDB[tid]?.onAdvanceFloor) TraitDB[tid].onAdvanceFloor(this.state);
    });

    // 50층 돌파 직후(51층 도달) 또는 몽중몽 보스 격파 후 보상 수령 완료 시 체크포인트 갱신
    if ((this.state.floor === this.NORMAL_MAX_FLOOR + 1 && !this.state.dreamUnlocked) || this.pendingDreamAnchorUpdate) {
      this.pendingDreamAnchorUpdate = false;
      this.saveDreamAnchor();
    }

    this.syncToSaveLedger();
    this.enterHubForCurrentFloor();
  },

  // 구현된 최고층(현재 50층) 돌파 시 세이브를 보존한 채 대기 상태로 전환하는 완료 화면
  renderMaxFloorReached(maxFloor) {
    AppUI.setChoiceScreen(
      `🚩 구현 최고층(${maxFloor}층) 돌파 완료!`,
      `현재 ${this.state.floor}층 대기 중 | 카드(${this.state.deck.length}장), HP(${this.state.hp}/${this.state.maxHp}), 유물(${this.state.relics.length}), 특성(${this.state.traits.length})이 모두 세이브에 보존되었습니다.`,
      [
        {
          title: '💾 세이브 보존 후 로비로 이동',
          desc: '추후 보스가 추가되면 현재 스펙 그대로 다음 층부터 이어서 등반할 수 있습니다.',
          borderColor: 'var(--df-gold-bright)',
          iconName: 'home',
          onClick: () => AppUI.returnToLobby()
        }
      ],
      {
        layout: 'run-result',
        resultMeta: {
          variant: 'victory',
          isDream: this.isDreamMode(),
          floor: this.state.floor,
          maxFloor,
          dreamStars: this.state.dreamStars,
          deckCount: this.state.deck.length,
          relicCount: this.state.relics.length,
          traitCount: this.state.traits.length,
          hitTakenCount: this.state.hitTakenCount,
          deathCause: `${maxFloor}층 돌파 완료 · HP ${this.state.hp}/${this.state.maxHp} 상태로 세이브 보존`,
          runLog: [...this.state.runLog]
        }
      }
    );
  }
};
