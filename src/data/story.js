import { DamagePacket } from '../core/damagePacket.js';
import { DAMAGE_TYPE } from './constants.js';

// [스토리 1-1 전용] 석궁병 제나의 연출용 콤보 패턴
// - 스텝 밟기 4회, 토끼풀 4회, 화살(6딜) 4회를 무작위 순서로 섞은 뒤 실제 CombatEngine 메서드로 실행
// - 실제 엔진을 태우므로 붉은 피격 연출, HP 감소, 누적 피격 횟수(4회 -> 1-1 복수 32딜)가 자동 연동됨
export function executeZenaCombo(engine) {
  const actions = [
    ...Array(4).fill('STEP'),
    ...Array(4).fill('CLOVER'),
    ...Array(4).fill('ARROW')
  ].sort(() => Math.random() - 0.5);

  actions.forEach((act) => {
    if (act === 'STEP') {
      engine.recoverEnergy(engine.enemy, 1);
      engine.emitLog(`석궁병 제나의 [스텝 밟기]! 제나가 활력을 회복했습니다. 추가로 카드를 사용합니다.`, 'log-story');
    } else if (act === 'CLOVER') {
      engine.statuses.apply(engine.enemy, engine.enemy, 'REGEN', 3);
      engine.emitLog(`석궁병 제나의 [토끼풀]! 제나가 카드를 1장 뽑고 재생을 획득했습니다.`, 'log-story');
    } else if (act === 'ARROW') {
      engine.dealDamage(new DamagePacket({
        source: engine.enemy, target: engine.player, amount: 6,
        type: DAMAGE_TYPE.PHYSICAL, isStrike: true, reason: `화살 속사`
      }));
    }
  });
  engine.emitLog(`⚡ 석궁병 제나의 턴이 종료되었습니다.`, 'log-sys');
}

// [스토리 1-2 전용] 겁먹은 굴토끼의 연출용 패턴 (저주 3, 출혈 3, 착란 3 부여)
export function executeGrabbitCombo(engine) {
  engine.emitLog(`겁에 질린 굴토끼가 눈을 질끈 감고 무작정 흙먼지와 돌멩이를 집어던집니다!`, 'log-story');
  engine.statuses.apply(engine.enemy, engine.player, 'CURSE', 3);
  engine.statuses.apply(engine.enemy, engine.player, 'BLEED', 3);
  engine.statuses.apply(engine.enemy, engine.player, 'DELIRIUM', 3);
  engine.emitLog(`⚡ 굴토끼의 턴이 종료되었습니다.`, 'log-sys');
}

// [스토리 1-3 전용] 탈영병 산토의 연출용 패턴 (배반자의 산개: 두꺼운 방어도 + 1타 견제)
export function executeSantoGuard(engine) {
  engine.emitLog(`탈영병 산토가 낡은 왕정 방패를 굳게 세우며 조소합니다!`, 'log-story');
  engine.gainArmor(engine.enemy, 25, '배반자의 산개');
  engine.dealDamage(new DamagePacket({
    source: engine.enemy, target: engine.player, amount: 10,
    type: DAMAGE_TYPE.PHYSICAL, isStrike: true, reason: '산구르기 견제'
  }));
}

// [스토리 1-4 전용] 토끼마녀 시향의 연출용 패턴 (티타임 방어 + 버프)
export function executeSihyangTeatime(engine) {
  engine.emitLog(`토끼마녀 시향이 찻잔을 기울이며 [마녀의 티타임]으로 방어막과 재생을 두릅니다!`, 'log-story');
  engine.gainArmor(engine.enemy, 28, '마녀의 티타임');
  engine.statuses.apply(engine.enemy, engine.enemy, 'REGEN', 3);
}

// [스토리 1-5 전용] 설산의 기사의 시험 일격
export function executeWinterKnightStrike(engine) {
  engine.emitLog(`설산의 기사가 서리 창을 휘두르며 [서리 창 찌르기]로 시험의 일격을 날립니다!`, 'log-story');
  engine.dealDamage(new DamagePacket({
    source: engine.enemy, target: engine.player, amount: 14,
    type: DAMAGE_TYPE.PHYSICAL, isStrike: true, reason: '서리 창 찌르기'
  }));
  // 바바야가 반사 체험을 위해 플레이어 턴 시작 시퀀스처럼 바바야가 해제 시연
  const baba = engine.statuses.get(engine.player, 'BABA_YAGA');
  if (baba && baba.accumulated > 0) {
    engine.emitLog(`❄️ 누적된 [바바야가]의 한기가 폭발해 설산의 기사에게 고스란히 되돌아갑니다!`, 'log-story');
    engine.statuses.changeStacks(engine.player, baba, -baba.stacks, 'DISPEL');
  }
}

// [스토리 1-6 전용] 시즌 제나의 단궁난무 견제
export function executeSeasonZenaVolley(engine) {
  engine.emitLog(`시즌 제나가 눈을 가늘게 뜨고 [단궁난무]로 3발의 견제 사격을 퍼붓습니다!`, 'log-story');
  for (let i = 0; i < 3; i++) {
    engine.dealDamage(new DamagePacket({
      source: engine.enemy, target: engine.player, amount: 5,
      type: DAMAGE_TYPE.PHYSICAL, isStrike: true, reason: `단궁난무 (${i + 1}/3타)`
    }));
  }
}

/**
 * [StoryDB] 챕터별 대본 데이터 (로어 확장 + README 조합 가이드 4대 시너지 체험)
 * - 1-1: 토끼굴의 여명 (석궁병 제나 — 난투 / 복수 입문)
 * - 1-2: 겁 많은 아이 (굴토끼 — 희망의 기사 일괄 정화 입문)
 * - 1-3: 온기가 남은 검집 (탈영병 산토 — 토끼기사 [덤핑/기사도] 조합 안내)
 * - 1-4: 부당계약서와 검은 양초 (토끼마녀 시향 — 토끼마녀 [상태이상/강제정산] 조합 안내)
 * - 1-5: 앙상한 눈사람의 맹세 (설산의 기사 — 설산 [방어/반격/바바야가] 조합 안내)
 * - 1-6: 갈대우산 아래의 폭풍검 (시즌 제나 — 폭풍검 [의념:폭풍우 연타] 조합 안내)
 */
export const StoryDB = [
  // 1-1. 토끼굴의 여명 (분기 선택 및 복수/난투 튜토리얼)
  {
    id: 'stage_1_1',
    title: '1-1. 토끼굴의 여명',
    saveClearKey: 'stage_1_1.clear',
    script: [
      { type: 'TEXT', speaker: '나레이션', text: '오랜 세월 빛을 보지 못한 토끼굴 속 어느날, 그날도 언제나처럼 왕정의 폭압에 백성들이 울부짖고, 아이들은 노예처럼 부려지고 있었다.... 그 모습을 지켜봐온 당신은...' },
      {
        type: 'CHOICE', speaker: '내면의 결단', text: '어떠한 마음으로 자리를 박차고 일어설 것인가?', varKey: 'route',
        options: [
          { label: '(1) 탄식과 분노를 곱씹으며 일어선다', value: 1, saveFlag: { key: 'flag.chose_revenge', val: false } },
          { label: '(2) 정의를 바로잡기로 결심한다', value: 2, saveFlag: { key: 'flag.chose_revenge', val: true } }
        ]
      },
      { type: 'TEXT', speaker: '나레이션', text: '당신은 일어나 석탄광의 울타리를 걷어찼다. 아이들을 윽박지르던 날렵한 석궁병, 제나가 이쪽으로 다가온다. [전투 개시]' },
      { type: 'SETUP_STAGE', player: { name: '토끼기사', hp: 100, maxHp: 100 }, enemy: { name: '석궁병 제나', hp: 30, maxHp: 30 } },
      { type: 'SCRIPTED_ACTION', execute: executeZenaCombo },
      { type: 'TEXT', speaker: '토끼기사', text: '실로 사악하기 그지없는 발재간이로다! 하지만!' },
      {
        type: 'BRANCH', condition: (vars) => vars.route === 1,
        steps: [
          { type: 'GIVE_CARD', cardId: '020', freeCost: true, prompt: '손패의 [무지몽매]를 선택 후 실행해 [난투]를 부여하십시오.' },
          { type: 'SCRIPTED_LOGS', logs: ['당신의 턴이 종료되었습니다.'] },
          { type: 'SCRIPTED_LOGS', logs: ['🚫 제나가 다시 스텝을 밟으려 했으나 [난투] 효과로 막혔다!'] },
          { type: 'SCRIPTED_LOGS', logs: ['제나의 턴이 종료되었습니다.'] },
          { type: 'RIG_NEXT_RANDOM', value: 30 }, // 다음 용자의 행운(10~30)이 확정 30이 나오도록 조작
          { type: 'GIVE_CARD', cardId: '011', freeCost: true, prompt: '손패의 [용자의 행운]을 선택 후 실행해 일격을 날리십시오.' }
        ]
      },
      {
        type: 'BRANCH', condition: (vars) => vars.route === 2,
        steps: [
          { type: 'GIVE_CARD', cardId: '013', freeCost: true, prompt: '손패의 [복수]를 선택 후 실행해 4연타 피격의 분노(8×4=32)를 되갚으십시오.' }
        ]
      },
      { type: 'TEXT', speaker: '나레이션', text: '당신의 일격에 석궁병 제나가 쓰러졌다. 당신은 아이들에게 토끼풀을 나누어주며 울타리를 완전히 허문다.' },
      { type: 'SET_SAVE', key: 'stage_1_1.clear', value: true }
    ]
  },

  // 1-2. 겁 많은 아이 (희망의 기사 상태이상 일괄 정화 튜토리얼)
  {
    id: 'stage_1_2',
    title: '1-2. 겁 많은 아이',
    saveClearKey: 'stage_1_2.clear',
    script: [
      { type: 'TEXT', speaker: '나레이션', text: '울타리가 이미 무너져 내렸음에도 불구하고, 어두운 갱도 구석에서 덜덜 떨며 선뜻 밖으로 나오지 못하는 어린 굴토끼가 있었다.' },
      { type: 'TEXT', speaker: '석궁병 제나', text: '거기 멍하니 서 있는 녀석! 살고 싶으면 당장 저 노망난 년을 막아라! 나한텐 아직 화살 한 발이 남아있다고!' },
      { type: 'TEXT', speaker: '굴토끼', text: '히익...! 죄, 죄송해요 기사님... 시키는 대로 안 하면 저, 정말 죽을지도 몰라요...!' },
      { type: 'SETUP_STAGE', player: { name: '토끼기사', hp: 100, maxHp: 100 }, enemy: { name: '굴토끼', hp: 85, maxHp: 85 } },

      // --- 1차 공방 ---
      { type: 'SCRIPTED_ACTION', execute: executeGrabbitCombo },
      { type: 'TEXT', speaker: '토끼기사', text: '두려움에 눈이 멀어 스스로를 갉아먹고 있구나. 걱정 마라, 내 검날은 떨고 있는 아이를 향하지 않으니!' },
      { type: 'GIVE_CARD', cardId: '040', freeCost: true, prompt: '손패의 [희망의 기사]를 실행해 상처 없이 모든 디버프를 걷어내십시오. (1/3)' },

      // --- 2차 공방 ---
      { type: 'TEXT', speaker: '굴토끼', text: '어, 어라...? 왜 안 때리시는 거예요?! 오, 오지 마세요! 저 진짜로 나쁜 짓을 더 할 거란 말이에요!' },
      { type: 'SCRIPTED_ACTION', execute: executeGrabbitCombo },
      { type: 'TEXT', speaker: '토끼기사', text: '네가 던지는 진흙과 악담 따위에는 내 털끝조차 더럽혀지지 않는다!' },
      { type: 'GIVE_CARD', cardId: '040', freeCost: true, prompt: '손패의 [희망의 기사]를 실행해 다시 모든 디버프를 정화하십시오. (2/3)' },

      // --- 3차 공방 ---
      { type: 'TEXT', speaker: '굴토끼', text: '훌쩍... 제나 언니가 뒤에서 노려보고 있단 말이에요... 제발 그냥 쓰러져 주세요...!' },
      { type: 'SCRIPTED_ACTION', execute: executeGrabbitCombo },
      { type: 'TEXT', speaker: '토끼기사', text: '울지 마라! 그 어떤 족쇄도 내가 전부 끊어주마!' },
      { type: 'GIVE_CARD', cardId: '040', freeCost: true, prompt: '손패의 [희망의 기사]를 실행해 마지막으로 디버프를 털어내십시오. (3/3)' },

      // --- 전투 포기 및 개그 엔딩 ---
      { type: 'SCRIPTED_LOGS', logs: ['🏳️ 굴토끼가 지쳐 주저앉으며 전의를 완전히 상실했습니다!'] },
      { type: 'TEXT', speaker: '굴토끼', text: '하아... 하아... 도저히 안 통하네요. 저 포기할래요... 이제 어떡하실 건가요? 정말로 저를 안 해치실 건가요...? 앞으로 우린 어떻게 되는 거죠?' },
      { type: 'TEXT', speaker: '나레이션', text: '굴토끼가 기대 반, 의심 반의 눈초리로 조심스럽게 올려다보던 바로 그때였다. 갱도 저편에서 엄청난 굉음이 울려 퍼졌다!' },
      { type: 'TEXT', speaker: '토끼기사', text: '음?! 저쪽에서 악당들의 사악한 기척이 느껴지는군! 나는 결코 용서치 않는다!' },
      { type: 'TEXT', speaker: '나레이션', text: '토끼기사는 굴토끼의 질문은 듣지도 않은 채, 흙먼지를 일으키며 소리 나는 곳으로 쏜살같이 달려가 버렸다.' },
      { type: 'TEXT', speaker: '굴토끼', text: '...네? 아니, 저기요?! 사람 말을 끝까지 들어야죠! 방금까지 멋있는 척은 혼자 다 해놓고 그냥 가버리면 어떡해요?!' },
      { type: 'SET_SAVE', key: 'stage_1_2.clear', value: true }
    ]
  },

  // 1-3. 온기가 남은 검집 (토끼기사 [덤핑/기사도] 조합 시너지 안내)
  {
    id: 'stage_1_3',
    title: '1-3. 온기가 남은 검집 [조합: 덤핑]',
    saveClearKey: 'stage_1_3.clear',
    script: [
      { type: 'TEXT', speaker: '나레이션', text: '갱도 밖 노을빛 황야로 뛰쳐나온 토끼기사 앞에는, 부서진 왕정 표식을 발로 밟고 서 있는 은발의 토끼가 있었다.' },
      { type: 'TEXT', speaker: '탈영병 산토', text: '흥, 아직도 살아있었나 늙은 꼰대. 애마 로시난테도, 네 뒤를 따르던 토끼시종도 다 옛날 얘기지. 낡은 검집에 남은 건 헛된 고집뿐 아닌가?' },
      { type: 'TEXT', speaker: '토끼기사', text: '산토...! 왕정의 폭압에 등을 돌렸다더니, 도리어 토끼굴까지 매도하며 약한 자들을 짓밟는 게냐!' },
      { type: 'TEXT', speaker: '탈영병 산토', text: '지나간 건 전부 묘지에 묻히는 법이다! 버려진 기사도 따위로 내 방패를 뚫을 수 있을 것 같으냐!' },
      {
        type: 'SETUP_STAGE',
        player: { name: '토끼기사', hp: 120, maxHp: 120, energy: 4 },
        enemy: { name: '탈영병 산토', enemyId: 'BOSS_SANTO', hp: 115, maxHp: 115, isBoss: true }
      },
      { type: 'SCRIPTED_ACTION', execute: executeSantoGuard },
      { type: 'TEXT', speaker: '토끼기사', text: '묘지에 묻혔다고 끝이 아니다! [토끼기사의 지혜]는 묘지로 갈 때 비로소 40의 일격과 [의념:기사도]를 남기지!' },
      { type: 'GIVE_CARD', cardId: '008', freeCost: true, prompt: '[토끼기사의 지혜]를 실행해 묘지행 40 피해와 [의념:기사도]를 쌓으십시오. (1/4)' },
      { type: 'TEXT', speaker: '탈영병 산토', text: '크윽...! 방패 너머로 충격이...? 하지만 한 번 버린 카드를 어떻게 다시 쓰겠다는 거지?!' },
      { type: 'TEXT', speaker: '토끼기사', text: '보아라! [끼토산]은 방금 묘지로 간 카드를 그대로 재사용한다! [의념:기사도]가 쌓일수록 지혜의 위력은 +8씩 더욱 강해지지!' },
      { type: 'GIVE_CARD', cardId: '024', freeCost: true, prompt: '[끼토산]을 실행해 방금 묘지로 간 [토끼기사의 지혜]를 재사용하십시오! (2/4)' },
      { type: 'TEXT', speaker: '탈영병 산토', text: '뭐라고?! 방금 48 피해로 커졌잖아?! 대체 몇 번이나 되살아나는 거냐!' },
      { type: 'TEXT', speaker: '토끼기사', text: '그리고 마지막은 [토끼시종의 부름]! 묘지에 잠든 [토끼기사의 지혜]를 코스트 -1 상태로 다시 내 손으로 불러들인다!' },
      { type: 'GIVE_CARD', cardId: '028', freeCost: true, prompt: '[토끼시종의 부름]을 실행해 묘지의 [토끼기사의 지혜]를 손패로 회수하십시오! (3/4)' },
      { type: 'WAIT_PLAY_HAND', freeCost: true, prompt: '손패로 돌아온 [토끼기사의 지혜]를 실행해 산토를 마무리하십시오! (4/4)' },
      { type: 'TEXT', speaker: '탈영병 산토', text: '윽... 빌어먹을... 정말로 온기가 남아있었군... 네 낡은 검집엔...' },
      { type: 'TEXT', speaker: '나레이션', text: '산토가 무릎을 꿇으며 품에서 [부당계약서] 조각을 떨어뜨렸다. 계약서 끝에는 보랏빛 마탑의 인장이 찍혀 있었다.' },
      { type: 'TEXT', speaker: '토끼기사', text: '(실전 팁: 기사도 모드에서 유물 [로시난테·시계탑·산굴나무·온기가 남은 검집]을 모으면 덤핑 순환이 폭발적으로 강해진다!)' },
      { type: 'SET_SAVE', key: 'stage_1_3.clear', value: true }
    ]
  },

  // 1-4. 부당계약서와 검은 양초 (토끼마녀 [상태이상/보존계약/강제정산] 시너지 안내)
  {
    id: 'stage_1_4',
    title: '1-4. 부당계약서와 검은 양초 [조합: 상태이상]',
    saveClearKey: 'stage_1_4.clear',
    script: [
      { type: 'TEXT', speaker: '나레이션', text: '산토가 남긴 인장을 쫓아 도착한 고대 마탑 테라스. 안경 너머로 차가운 푸른 눈이 빛나고 있었다.' },
      { type: 'TEXT', speaker: '토끼마녀 시향', text: '어머, 두더지파 주리에게 팔아넘긴 [부당계약서]를 들고 여기까지 찾아오다니. 꼼꼼하신 기사님이시네요.' },
      { type: 'TEXT', speaker: '토끼기사', text: '네가 토끼마녀 시향이구나! 끝없이 불어나는 빚과 [저주]로 토끼굴을 옭아맨 흑막을 결코 용서할 수 없다!' },
      { type: 'TEXT', speaker: '토끼마녀 시향', text: '후후, 저는 그저 [보존계약]을 맺어드렸을 뿐인걸요? 원하신다면 지금 제 앞에서 직접 정산해보시겠어요?' },
      {
        type: 'SETUP_STAGE',
        player: { name: '토끼기사', hp: 120, maxHp: 120, energy: 4 },
        enemy: { name: '토끼마녀 시향', enemyId: 'BOSS_SIHYANG', hp: 70, maxHp: 70, isBoss: true }
      },
      { type: 'SCRIPTED_ACTION', execute: executeSihyangTeatime },
      { type: 'TEXT', speaker: '토끼기사', text: '방어막 28에 재생까지 둘렀군! 좋다, 마녀의 방식 그대로 [저주]와 [출혈]을 쌓고 [보존계약]으로 묶어주마!' },
      { type: 'GIVE_CARD', cardId: '003', freeCost: true, prompt: '먼저 [저주]를 실행해 적에게 저주 5를 부여하십시오. (1/5)' },
      { type: 'GIVE_CARD', cardId: '005', freeCost: true, prompt: '[출혈]을 실행해 출혈 2를 추가로 누적하십시오. (2/5)' },
      { type: 'TEXT', speaker: '토끼기사', text: '이제 [보존계약]을 걸면 상대의 다른 디버프가 턴이 지나도 자연 감소하지 않고 고스란히 유지된다!' },
      { type: 'GIVE_CARD', cardId: '006', freeCost: true, prompt: '[보존계약]을 실행해 디버프들을 고정하십시오. (3/5)' },
      { type: 'TEXT', speaker: '토끼마녀 시향', text: '어머나, 저주 5·출혈 2·계약 2... 벌써 디버프 총 스택이 9나 쌓였네요?' },
      { type: 'TEXT', speaker: '토끼기사', text: '지금이다! [버니합]은 적의 디버프 총 스택 × 3만큼 추가 피해를 입힌다!' },
      { type: 'GIVE_CARD', cardId: '038', freeCost: true, prompt: '[버니합]을 실행해 누적 디버프 비례 폭딜을 가하십시오! (4/5)' },
      { type: 'TEXT', speaker: '토끼기사', text: '마무리는 네가 애지중지하던 [강제정산]! 적의 출혈·저주·버프·방어도를 전부 청산해 한 번에 폭발시킨다!' },
      { type: 'GIVE_CARD', cardId: '004', freeCost: true, prompt: '[강제정산]을 실행해 시향의 모든 상태이상과 방어도를 한 번에 정산하십시오! (5/5)' },
      { type: 'TEXT', speaker: '토끼마녀 시향', text: '꺄앗...! 제 티타임 방어막이랑 재생까지 이자로 계산해버리다니... 꽤 재밌는 채권자시네요, 기사님.' },
      { type: 'TEXT', speaker: '나레이션', text: '시향은 모자를 눌러쓰며 "더 강한 자를 원한다면 만년설의 설산으로 가라"는 말과 함께 보랏빛 안개 속으로 사라졌다.' },
      { type: 'SET_SAVE', key: 'stage_1_4.clear', value: true }
    ]
  },

  // 1-5. 앙상한 눈사람의 맹세 (설산 [방어/반격/바바야가/피해망상] 시너지 안내)
  {
    id: 'stage_1_5',
    title: '1-5. 앙상한 눈사람의 맹세 [조합: 설산·반격]',
    saveClearKey: 'stage_1_5.clear',
    script: [
      { type: 'TEXT', speaker: '나레이션', text: '시향의 안내를 따라 오른 만년설의 설산. 눈보라 너머로 은백색 털외투를 걸친 기사가 서리 창을 땅에 꽂고 기다리고 있었다.' },
      { type: 'TEXT', speaker: '설산의 기사', text: '토끼굴에서 여기까지 올라온 꼰대 경이로군. 눈토끼 우메가 남긴 앙상한 눈사람 과자를 밟지 않고 왔다면, 설산의 전투법을 시험해보마.' },
      { type: 'TEXT', speaker: '토끼기사', text: '설산의 전투법이라니, 단단히 얼어붙어 버티기만 하는 수비전인가?' },
      { type: 'TEXT', speaker: '설산의 기사', text: '천만에! 높은 방어로 피해를 견디면서 [도깨비바늘]과 [바바야가]로 고통을 되돌려주는 것이 설산의 진수다. 스스로를 찔러서라도 반격해 보거라!' },
      {
        type: 'SETUP_STAGE',
        player: { name: '토끼기사', hp: 130, maxHp: 130, energy: 4 },
        enemy: { name: '설산의 기사', enemyId: 'ELITE_MIRROR_KNIGHT', hp: 80, maxHp: 80, isElite: true }
      },
      { type: 'TEXT', speaker: '토끼기사', text: '좋다! 우선 [얼음방패]와 [눈사태]로 두꺼운 방어도와 [바바야가]를 구축한다!' },
      { type: 'GIVE_CARD', cardId: '010', freeCost: true, prompt: '[얼음방패]를 실행해 방어도 18을 확보하십시오. (1/4)' },
      { type: 'GIVE_CARD', cardId: '029', freeCost: true, prompt: '[눈사태]를 실행해 [바바야가] 2와 추가 방어도 15를 얻으십시오. (2/4)' },
      { type: 'TEXT', speaker: '토끼기사', text: '여기에 [반격]으로 [도깨비바늘]을 두르면, 피격될 때마다 적에게 5씩 반사 피해가 꽂힌다!' },
      { type: 'GIVE_CARD', cardId: '007', freeCost: true, prompt: '[반격]을 실행해 [도깨비바늘]을 활성화하십시오. (3/4)' },
      { type: 'TEXT', speaker: '설산의 기사', text: '방어도가 33이나 쌓였군! 이제 설산의 금기 카드 [피해망상]을 써보아라! 자해 8×5타를 방어도로 버티며 [도깨비바늘]과 [바바야가]를 동시에 터뜨리는 거다!' },
      { type: 'GIVE_CARD', cardId: '045', freeCost: true, prompt: '[피해망상]을 실행해 자해 5연타를 방어하며 도깨비바늘 반격 + 바바야가 누적을 발동하십시오! (4/4)' },
      { type: 'SCRIPTED_ACTION', execute: executeWinterKnightStrike },
      { type: 'TEXT', speaker: '설산의 기사', text: '하하하! 훌륭하구나! 자해 피해 40과 내 서리 창까지 전부 [바바야가]로 되돌려주다니, 과연 토끼기사다!' },
      { type: 'TEXT', speaker: '나레이션', text: '설산의 기사는 경례를 남기며, 산 아래 달빛 호수가 쪽에서 폭풍우의 기운과 함께 낯익은 석궁병이 기다리고 있음을 알려주었다.' },
      { type: 'SET_SAVE', key: 'stage_1_5.clear', value: true }
    ]
  },

  // 1-6. 갈대우산 아래의 폭풍검 (폭풍검 [의념:폭풍우 연타] 시너지 + Three.js 폭우/번개 연출 안내)
  {
    id: 'stage_1_6',
    title: '1-6. 갈대우산 아래의 폭풍검 [조합: 폭풍검 연타]',
    saveClearKey: 'stage_1_6.clear',
    script: [
      { type: 'TEXT', speaker: '나레이션', text: '설산을 내려와 도착한 달빛 호수가. 먹구름이 몰려오는 물가에서, 비시즌의 나른함을 벗어던진 석궁병 제나가 갈대우산을 접으며 서 있었다.' },
      { type: 'TEXT', speaker: '시즌 제나', text: '오랜만이네, 토끼기사. 토끼굴에서 당한 굴욕은 잊지 않았어. 이번엔 나도 본 실력, [단궁난무]로 상대해줄게!' },
      { type: 'TEXT', speaker: '토끼기사', text: '제나...! 연타라면 나 역시 새로운 경지에 올랐다. 이 먹구름이 보이는가? [폭풍검]을 뽑는 순간 하늘에 비가 내리기 시작할 것이다!' },
      {
        type: 'SETUP_STAGE',
        player: { name: '토끼기사', hp: 130, maxHp: 130, energy: 4 },
        enemy: { name: '시즌 제나', enemyId: 'ELITE_SEASON_ZENA', hp: 64, maxHp: 64, isElite: true }
      },
      { type: 'SCRIPTED_ACTION', execute: executeSeasonZenaVolley },
      { type: 'TEXT', speaker: '토끼기사', text: '보아라, [폭풍검]! [의념:폭풍우]를 얻으면 기본 2타 이상인 모든 공격 카드의 타격 횟수가 폭풍우 스택만큼 증가한다!' },
      { type: 'GIVE_CARD', cardId: '047', freeCost: true, prompt: '[폭풍검]을 실행해 [의념:폭풍우]와 3D 폭우·번개를 소환하십시오! (1/4)' },
      { type: 'TEXT', speaker: '시즌 제나', text: '어, 갑자기 비가 쏟아지잖아?! 게다가 [토끼의 투지]를 지금 쓰면... 설마?!' },
      { type: 'TEXT', speaker: '토끼기사', text: '정답이다! [의념:폭풍우]를 가진 상태에서 [토끼의 투지]를 쓰면 폭풍우 스택이 즉시 +1 더 상승한다!' },
      { type: 'GIVE_CARD', cardId: '002', freeCost: true, prompt: '[토끼의 투지]를 실행해 [의념:폭풍우]를 2스택으로 증폭하십시오! (2/4)' },
      { type: 'TEXT', speaker: '토끼기사', text: '여기에 [독사검]을 얹어 매 타격마다 추가 피해를 더한 뒤, [연속 때리기]로 4연타 폭풍을 퍼붓겠다!' },
      { type: 'GIVE_CARD', cardId: '014', freeCost: true, prompt: '[독사검]을 실행해 타격마다 추가 피해를 입히는 [독검]을 두르십시오! (3/4)' },
      { type: 'GIVE_CARD', cardId: '001', freeCost: true, prompt: '폭풍우 2스택으로 4연타가 된 [연속 때리기]로 시즌 제나를 격파하십시오! (4/4)' },
      { type: 'TEXT', speaker: '시즌 제나', text: '으악...! 2타짜리 평타가 4연타에 독검까지 붙어서 날아오면 어떡해...! 이번에도 완패네.' },
      { type: 'TEXT', speaker: '나레이션', text: '빗줄기가 잦아들자 제나는 갈대우산을 토끼기사에게 건네며 웃었다. 이제 토끼기사는 모든 조합의 비기를 익히고, 끝없는 [기사도]와 [몽중몽]으로 향할 준비를 마쳤다.' },
      { type: 'SET_SAVE', key: 'stage_1_6.clear', value: true }
    ]
  }
];
