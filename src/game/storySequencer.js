import { RNG } from '../core/rng.js';
import { SaveLedger } from '../core/saveLedger.js';
import { SaveManager } from '../core/saveManager.js';
import { Entity } from '../core/entity.js';
import { CombatEvents } from '../core/combatEvents.js';
import { STAGE_THEMES } from '../stage/stageThemes.js';
import { StoryDB } from '../data/story.js';
import { AppUI } from '../ui/appUI.js';

// 스토리 챕터별 비주얼 노벨 3D 자연 필드 & 기본 등장 상대 프리셋
const CHAPTER_VN_SCENES = {
  stage_1_1: {
    fieldType: 'WASTELAND',
    defaultCounterpart: '석궁병 제나',
    revealPattern: /제나|석궁병/
  },
  stage_1_2: {
    fieldType: 'WASTELAND',
    defaultCounterpart: '굴토끼',
    revealPattern: /굴토끼/
  },
  stage_1_3: {
    fieldType: 'WASTELAND',
    defaultCounterpart: '탈영병 산토',
    revealPattern: /은발의 토끼|산토/
  },
  stage_1_4: {
    fieldType: 'MAGE_TOWER',
    defaultCounterpart: '토끼마녀 시향',
    revealPattern: /안경 너머|시향|마녀/
  },
  stage_1_5: {
    fieldType: 'SNOWFIELD',
    defaultCounterpart: '설산의 기사',
    revealPattern: /털외투|서리 창|설산의 기사/
  },
  stage_1_6: {
    fieldType: 'LAKESIDE',
    defaultCounterpart: '시즌 제나',
    revealPattern: /제나|갈대우산/
  }
};

/**
 * [StorySequencer] 스토리 대본을 순차 실행하고 유저 입력 대기를 관리하는 상태 머신
 */
export const StorySequencer = {
  engine: null,
  activeChapter: null,   // 현재 플레이 중인 StoryDB 챕터 객체
  queue: [],             // 앞으로 실행할 남은 명령어 큐
  stageVars: {},         // 현재 챕터 내 임시 변수 저장소 (예: { route: 1 })
  state: 'IDLE',         // 현재 대기 상태 ('IDLE' | 'WAIT_TEXT' | 'WAIT_CHOICE' | 'WAIT_CARD' | 'WAIT_LOGS' | 'WAIT_FINISH')
  inCombatStage: false,  // SETUP_STAGE를 지나 전투 화면(#screen-combat)에 진입했는지 여부
  logTimer: null,        // (구버전 타이머 호환용)

  init(combatEngine) { this.engine = combatEngine; },

  // 선택한 챕터 초기화 및 실행 시작
  startChapter(chapterId) {
    const chapter = StoryDB.find(c => c.id === chapterId);
    if (!chapter) return;
    this.clearTimers();
    RNG.reset();
    this.activeChapter = chapter;
    this.queue = [...chapter.script]; // 원본 script 훼손 방지를 위해 얕은 복사
    this.stageVars = {};
    this.state = 'IDLE';
    this.inCombatStage = false;

    this.engine.combatEnded = false;
    this.engine.onCombatEndCallback = null;

    // 유저가 GIVE_CARD로 받은 카드를 실행했을 때, 로그 출력이 끝난 뒤 다음 스크립트로 자동 진행
    this.engine.onCardPlayedCallback = () => {
      if (this.state === 'WAIT_CARD') {
        this.state = 'IDLE';
        AppUI.runAfterLogs(() => {
          this.next();
        });
      }
    };

    document.getElementById('vn-chapter-title').textContent = chapter.title;
    AppUI.mode = 'STORY';
    AppUI.go('screen-vn');

    // 챕터별 Three.js 자연 필드 배경 및 비주얼 노벨 2인 상반신 스탠딩 초기화
    const scenePreset = CHAPTER_VN_SCENES[chapter.id] || {
      fieldType: 'WASTELAND',
      defaultCounterpart: null,
      revealPattern: null
    };
    const theme = STAGE_THEMES[scenePreset.fieldType] || STAGE_THEMES.WASTELAND;
    AppUI.resetVnCast({
      ...scenePreset,
      locationLabel: theme.label
    });
    CombatEvents.emit('vn:enter', {
      chapterId: chapter.id,
      fieldType: scenePreset.fieldType
    });

    AppUI.clearLogs();
    this.next();
  },

  clearTimers() { if (this.logTimer) { clearInterval(this.logTimer); this.logTimer = null; } },

  // 큐에서 다음 명령어 1개를 꺼내 실행 (큐가 비었으면 챕터 클리어 안내 출력)
  next() {
    if (this.queue.length === 0) {
      this.state = 'WAIT_FINISH';
      AppUI.showStoryText('시스템', `[${this.activeChapter.title}] 클리어! (터치 시 로비로 돌아갑니다)`, this.inCombatStage);
      return;
    }
    this.executeCommand(this.queue.shift());
  },

  // 명령어 type별 실제 동작 처리기
  executeCommand(cmd) {
    switch (cmd.type) {
      case 'TEXT':
        // 대사 출력 후 유저 화면 터치 대기 (inCombatStage에 따라 출력 위치 자동 분기)
        this.state = 'WAIT_TEXT';
        AppUI.showStoryText(cmd.speaker || '나레이션', cmd.text, this.inCombatStage);
        break;

      case 'CHOICE':
        // 선택지 버튼 생성 후 유저 클릭 대기 -> 선택 결과를 stageVars 및 SaveLedger에 저장
        this.state = 'WAIT_CHOICE';
        AppUI.showStoryChoices(cmd.speaker || '선택', cmd.text, cmd.options, (opt) => {
          this.stageVars[cmd.varKey] = opt.value;
          if (opt.saveFlag) SaveLedger.set(opt.saveFlag.key, opt.saveFlag.val);
          this.state = 'IDLE';
          this.next();
        });
        break;

      case 'SETUP_STAGE':
        // 비주얼 노벨 화면에서 전투 화면(#screen-combat)으로 전환하고 양측 캐릭터 초기화
        this.inCombatStage = true;
        this.engine.player = new Entity(cmd.player.name, cmd.player.maxHp || cmd.player.hp, true);
        this.engine.player.hp = cmd.player.hp;
        this.engine.player.energy = cmd.player.energy ?? 4;
        if (cmd.player.armor) this.engine.player.armor = cmd.player.armor;
        this.engine.enemy = new Entity(cmd.enemy.name, cmd.enemy.maxHp || cmd.enemy.hp, false);
        this.engine.enemy.hp = cmd.enemy.hp;
        this.engine.enemy.enemyId = cmd.enemy.enemyId || null;
        if (cmd.enemy.armor) this.engine.enemy.armor = cmd.enemy.armor;
        AppUI.go('screen-combat');
        CombatEvents.emit('stage:enter', {
          mode: 'STORY',
          floor: cmd.floor || 1,
          isDream: false,
          playerName: this.engine.player.name,
          enemyName: this.engine.enemy.name,
          enemyId: this.engine.enemy.enemyId,
          isBoss: Boolean(cmd.enemy.isBoss),
          isElite: Boolean(cmd.enemy.isElite),
          isDreamBoss: false
        });
        AppUI.renderStageActors();
        this.next();
        break;

      case 'SCRIPTED_ACTION':
        // 스크립트 전투 함수(executeZenaCombo 등) 실행 -> 쌓인 전투 로그를 유저가 모두 클릭할 때까지 대기
        this.state = 'WAIT_LOGS';
        AppUI.hideCombatVnOverlay();
        if (cmd.execute) cmd.execute(this.engine);
        AppUI.runAfterLogs(() => {
          this.state = 'IDLE';
          this.next();
        });
        break;

      case 'SCRIPTED_LOGS':
        // 지정된 로그 줄들을 전투 로그 큐에 넣고 유저가 모두 읽을 때까지 대기
        this.state = 'WAIT_LOGS';
        AppUI.hideCombatVnOverlay();
        (cmd.logs || []).forEach(line => this.engine.emitLog(line, 'log-story'));
        AppUI.runAfterLogs(() => {
          this.state = 'IDLE';
          this.next();
        });
        break;

      case 'BRANCH':
        // 분기 조건 충족 시 해당 steps를 남은 대본(queue)의 맨 앞(unshift)에 끼워 넣어 즉시 실행
        if (typeof cmd.condition === 'function' && cmd.condition(this.stageVars, SaveLedger) && Array.isArray(cmd.steps)) {
          this.queue.unshift(...cmd.steps);
        }
        this.next();
        break;

      case 'RIG_NEXT_RANDOM':
        // 다음 난수 추첨 결과를 지정값으로 고정
        RNG.rigNext(cmd.value);
        this.next();
        break;

      case 'GIVE_CARD': {
        // 손패를 비우고 지정 카드를 1장 지급·자동 선택 상태로 둔 뒤 유저가 실행할 때까지 대기
        this.state = 'WAIT_CARD';
        AppUI.hideCombatVnOverlay();
        if (!cmd.keepHand) this.engine.player.hand = [];
        const cardInst = this.engine.createCardInstance(cmd.cardId, !!cmd.freeCost);
        this.engine.player.hand.push(cardInst);
        AppUI.selectedCardIdx = this.engine.player.hand.length - 1;
        if (cmd.prompt) AppUI.showActionBanner(`💡 ${cmd.prompt}`, 'tone-story');
        AppUI.renderStageActors();
        break;
      }

      case 'WAIT_PLAY_HAND': {
        // [토끼시종의 부름] 등으로 이미 손패에 들어온 카드를 유저가 실행할 때까지 대기
        this.state = 'WAIT_CARD';
        AppUI.hideCombatVnOverlay();
        if (cmd.freeCost) {
          this.engine.player.hand.forEach(c => { c.turnCostOverride = 0; });
        }
        AppUI.selectedCardIdx = this.engine.player.hand.length > 0 ? 0 : null;
        if (cmd.prompt) AppUI.showActionBanner(`💡 ${cmd.prompt}`, 'tone-story');
        AppUI.renderStageActors();
        break;
      }

      case 'SET_SAVE':
        // 클리어 플래그 등 영구 데이터 저장 후 자동 저장 및 다음 명령어로 진행
        SaveLedger.set(cmd.key, cmd.value);
        SaveManager.autoSave();
        this.next();
        break;

      default:
        this.next();
        break;
    }
  },

  // 유저가 대사창(#screen-vn 또는 #combat-vn-overlay)을 터치했을 때 현재 상태에 맞춰 다음 단계로 진행
  onUserClickDialogue() {
    if (this.state === 'WAIT_TEXT') {
      this.state = 'IDLE';
      AppUI.hideCombatVnOverlay();
      this.next();
    } else if (this.state === 'WAIT_FINISH') {
      this.state = 'IDLE';
      AppUI.hideCombatVnOverlay();
      AppUI.returnToLobby();
    }
  }
};
