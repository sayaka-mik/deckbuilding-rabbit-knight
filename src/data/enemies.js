import { RNG } from '../core/rng.js';
import { DamagePacket } from '../core/damagePacket.js';
import { DAMAGE_TYPE, STATUS_CATEGORY } from './constants.js';
import { StatusDB, RANDOM_BUFF_DEBUFF_POOL } from './statuses.js';
import { RogueManager } from '../game/rogueManager.js';

// 도감 개체 설명: 일반 10종, 엘리트 4종, 보스 5종
export const EnemyMeta = {
  COAL_MOLE: { type: '일반 적', desc: '[흙먼지 돌진(물리 14)], [굴 파기(방어 14 + 물리 8)]를 번갈아 사용하는 가난한 굴토끼입니다.' },
  RUSTY_SOLDIER: { type: '일반 적', desc: '[태엽 감기(방어 16 + 도깨비바늘 1)]. [빨리감기(물리 32)]. [과부하 정지(휴식)]를 반복하는 태엽토끼입니다.' },
  WASP_SWARM: { type: '일반 적', desc: '[연속 찌르기(물리 5×3)], [독액 살포(물리 10 + 출혈 2)]로 출혈을 일으키는 독니토끼입니다.' },
  OFFSEASON_ZENA: { type: '일반 적', desc: '[약초 다지기(재생 3 + 방어 9)], [비시즌 사격(물리 7×3)], [토끼풀 찜질(재생 2 + 물리 13)]을 반복하는 비시즌 석궁병 제나입니다.' },
  NUN_NAEL: { type: '일반 적', desc: '[두려워 마세요(방어막 초기화 + 착란 2 + 방어 10], [싸우지 마세요(착란 1 + 인내 2)]를 강조하는 토끼수녀 나엘입니다. 나엘의 말을 듣는다면 좋은 일이 일어날 수도?' },
  WATER_BABA: { type: '일반 적', desc: '[퀸즈겜빗(50% 확률로 모두가 랜덤 버프/디버프 2종 2스택 획득)], [허풍쟁이(물리 5 + 모든 디버프 제거, 3종류 이상 제거 시 물리 30)], [무아지경(모두 설리반 1~2 랜덤 부여)]을 반복하는 망나니 물토끼 바바입니다.' },
  SNOW_UME: { type: '일반 적', desc: '[방한대책(도깨비바늘 1 + 재생 2)], [장작패기(물리 24 + 재생 1)], [고집쟁이(물리 13 + 난투 2 + 적 재생 1)]를 반복하는 눈토끼 우메입니다.' },
  NINJA_L: { type: '일반 적', desc: '[수리검 던지기(물리 4x2)], [연막탄(방어 8 +실명)], [급소 찌르기(물리 12 + 출혈 1)], [숨 고르기(방어 5 + 재생 1)]를 연마한 토끼닌자 엘입니다.' },
  TURTLE_SHAMI: { type: '일반 적', desc: '[단단한 등껍질(방어 20)], [웅크리기(방어 15 + 인내)], [짓누르기(물리 24)], [느릿한 반격(물리 8 + 도깨비바늘 1)]을 구사하는 토끼거북 샤미입니다.' },
  RABBIT_DANCER: { type: '일반 적', desc: '[우아한 스텝(방어 10 + 재생 2)], [부채춤(물리 7x2)], [칼춤(물리 16 + 출혈 1)], [매혹의 춤(저주 2 + 착란 1)]을 추는 토끼무희입니다.' },
  ELITE_SEASON_ZENA: { type: '🔥 엘리트', desc: '[디버프를 부여 받으면 다음 턴 즉시 정화(유비무환, 전투 당 최대 4회)]하고 [단궁난무(물리 6x6)]를 쉬지 않고 사용하는 시즌 제나입니다.' },
  ELITE_MIRROR_KNIGHT: { type: '🔥 엘리트', desc: '[겨울의 장막(바바야가 2 + 방어 10)], [서리 창 찌르기(물리 14)], [겨울 호흡(재생 3)]을 반복하는로 옛 설산의 기사입니다.' },
  ELITE_ZOMBIE_NANA: { type: '🔥 엘리트', desc: '[망자의 서약(언데드 2 + 저주 2)], [부패한 이빨(물리 15 + 출혈 1)], [시체 껍질(방어 22 + 재생 2)], [원혼의 비명(물리 9x2 + 착란 1)], [불사의 집념(언데드 1 + 물리 14)], [묘지기의 난도질(물리 7x3)], [사후경직(방어 16)]을 지르는 좀비토끼 나나입니다.' },
  ELITE_TORPEDO_BABA: { type: '🔥 엘리트', desc: '[심해의 룰렛(모두에게 랜덤 버프/디버프 2종 부여)], [어뢰 돌진(물리 24 + 방어 14)], [해적식 약탈(플레이어 버프 2종 강탈 or 방어 24)], [어뢰 연사(물리 6x3)], [어뢰 장갑 전개(도깨비바늘 2 + 방어 18)], [오물 투척(물리 12 + 디버프 전가)], [잠수 재장전(방어 26 + 재생 2)]에 미친 어뢰 바바입니다.' },
  BOSS_JEANNE: { type: '👑 보스', desc: '[접신(방어 20 + 재생 2)], [원혼 부르기(저주 3 + 착란 2)], [혼령 타격(물리 15 + 출혈 1)], [살풀이(정화 + 방어 30)], [작두 타기(물리 5x4)], [신내림(방어 40 + 설리반 2)], [억압하는 방울(물리 12 + 난투 2)], [대굿 준비(방어 50)], [강림:천벌(물리 66)], [탈진(휴식)]을 수행하는 무당왕 쟌느입니다.' },
  BOSS_JURI: { type: '👑 보스', desc: '[부하 소집(방어 25 + 출혈 4)], [지하 참호 파기(방어 35 + 재생 3)], [무자비한 난도질(물리 19 + 출혈 2)], [두더지식 강제정산(강제정산 + 부당거래)]을 사용하는 두더지파 보스 주리입니다.' },
  BOSS_SANTO: { type: '👑 보스', desc: '[배반자의 산개(방어 28 + 도깨비바늘 2)], [산구르기(물리 14 + 방어 44)], [분쇄 낙하(물리 8 or 물리 16 +방어막 절반수치)], [토끼굴 매도(출혈 2 + 저주 3 + 방어 20)]를 사용하는 증오에 찬 탈영병 산토입니다.' },
  BOSS_SIHYANG: { type: '👑 보스', desc: '[환영모자 트릭(방어 22 + 착란 1 + 저주 2)], [살랑거리는 귓속말(물리 16 + 상태이상 n)], [마녀의 티타임(방어 33 + 재생 2)], [광란의 버니합(물리 22 + 착란수치x4)]을 선보이는 토끼마녀 시향입니다.' },
  BOSS_ARCHANGEL_NAEL: { type: '👑 보스', desc: '[의념:승천자]를 두른 채 [검정 빗물 비옥 대지(재생 10 + 물리 9×10)], [순례 혈해 순교 시산(플레이어 방어 100 + 출혈 6)], [부정한 사육제(플레이어 40% 회복 + 불완전 시 자신 80 회복)], [시험(재생 5 + 저주 3 + 계약 5 부여 및 4턴 뒤 심판)]을 내리는 대천사토끼 나엘입니다.' },
  DREAM_BOSS_MAFIA_MOLE: { type: '⭐ 흩어진 별빛', desc: '어느 세계에서는 굴토끼가 토끼굴의 정점에 올랐을지도 모릅니다. <1막> [의념:식구]와 막대한 [언데드(110~130)]를 거느린 채 [암흑 시술(언데드 수급)], [철문 개방(언데드 소모·출혈 부여)], [수혈과 탐식(출혈 비례 물리 피해 및 흡혈)]을 반복합니다. 쓰러뜨리면 <2막>이 열리며 양측 HP를 모두 회복하고 [의념:송곳니 5]를 각성해, [회광반조(현재 턴 수만큼 연타·출혈)], [회유술(버프·디버프 반감·양측 회복)], [흉계(3회 누적 시 전원 초기화 후 1막 회귀)]를 구사합니다.' },
  DREAM_BOSS_WEALTH_GLORY: { type: '⭐ 흩어진 별빛', desc: '어쩌면 토끼마녀 시향은 위정자의 자리에 어울리는 묘재일지도 모릅니다. [천하인]은 양측에 [의념:승천자]와 [의념:책임자]를 부여하고 [인내]를 두르며(봉인 시 [강경책]으로 응징), [멸문지화(마지막 사용 카드 제외·독사검 5장·재생 1)], [만찬초대(독사검 5장·출혈 2·송곳니 10)], [희노애락(독사검 2배·저주 3·계약 1)], [의심병(독사검×2 연타·잔여 방어 파쇄 및 물리 20·독사검 절반 제거)], [세레나데(인내 미누적 시 최대 HP -300)]는 그녀의 일과입니다.' },
  DREAM_BOSS_DEUS_EX_MACHINA: { type: '⭐ 흩어진 별빛', desc: '다른 가능성 속 모든 인과를 계산하는 기계신으로 각성한 태엽토끼입니다. [계약 50]을 품고 시작하며, [최종증명]으로 [의념:결정론(계약 소모 저항·뇌진탕 면역·상대 제거 면역)]과 토끼기사에게 [의념:재해석] 및 [오류코드]를 부여합니다. [슈뢰딩거의 커튼], [라그랑주의 도르래], [대통합(GUT)], [플랑크 사계], [뉴턴의 돌팔매]를 순환하며, 쓰러뜨리면 <2막: 멋진 신세계>가 열려 계약·결정론·재해석을 제외한 모든 상태·의념과 덱을 초기화하고 [오류코드 4장]과 함께 강화된 패턴으로 결전을 치릅니다.' }
};

// 적 16종 DB (일반 10, 엘리트 2, 보스 4)
export const EnemyDB = {
  COAL_MOLE: {
    id: 'COAL_MOLE', name: '굴토끼', maxHp: 85, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 2;
      if (cycle === 0) {
        return { name: '흙먼지 돌진', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 14 피해', execute: () => engine.executeAttack(self, player, 14) };
      }
      return {
        name: '굴 파기', type: 'MAGIC', intent: '[MAGIC] 🛡️ 굴토끼가 방어 14 획득 + ⚔️ 토끼기사에게 물리 8 피해',
        execute: () => { engine.gainArmor(self, 14, '굴 파기'); engine.executeAttack(self, player, 8); }
      };
    }
  },
  RUSTY_SOLDIER: {
    id: 'RUSTY_SOLDIER', name: '태엽토끼', maxHp: 95, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 3;
      switch (cycle) {
        case 0:
          return {
            name: '태엽 감기', type: 'MAGIC', intent: '[MAGIC] 🛡️ 태엽토끼가 방어 16 획득 + 🌵 도깨비바늘 1 획득',
            execute: () => { engine.gainArmor(self, 16, '태엽 감기'); engine.statuses.apply(self, self, 'GOBLIN_NEEDLE', 1); }
          };
        case 1:
          return { name: '빨리감기', intent: '[ATTACK] 💥 토끼기사에게 물리 32 피해', execute: () => engine.executeAttack(self, player, 32) };
        case 2:
          return { name: '일시정지', intent: '[NONE] 💤 일시정지', execute: () => engine.log('⚙️ 태엽토끼의 태엽이 풀려 움직이지 못합니다.', 'log-sys') };
      }
    }
  },
  WASP_SWARM: {
    id: 'WASP_SWARM', name: '독니토끼', maxHp: 75, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 2;
      if (cycle === 0) {
        return {
          name: '연속 찌르기', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 5x3 피해',
	  execute: () => engine.executeAttack(self, player, 5, null, 3) // 👈 3타 전달
        };
      }
      return {
        name: '독액 살포', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 10 피해 + 🩸 출혈 2 부여',
        execute: () => { engine.executeAttack(self, player, 10); engine.statuses.apply(self, player, 'BLEED', 2); }
      };
    }
  },
  OFFSEASON_ZENA: {
    id: 'OFFSEASON_ZENA',
    name: '비시즌 석궁병 제나',
    maxHp: 70,
    isBoss: false,
    isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 3;
      switch (cycle) {
        case 0: // 1턴, 4턴, 7턴
          return {
            name: '약초 다지기',
            type: 'MAGIC',
            intent: '[MAGIC] 💚 비시즌 석궁병 제나가 재생 3 + 🛡️ 방어 9 획득',
            execute: () => {
              engine.statuses.apply(self, self, 'REGEN', 3);
              engine.gainArmor(self, 9, '약초 다지기');
            }
          };
        case 1: // 2턴, 5턴
          return {
            name: '비시즌 사격',
            intent: '[ATTACK] ⚔️ 토끼기사에게 물리 7×3 피해',
            execute: () => engine.executeAttack(self, player, 7, null, 3) // 👈3타전달
          };
        case 2: // 3턴, 6턴
          return {
            name: '토끼풀 찜질',
            intent: '[ATTACK] 💚 비시즌 석궁병 제나가 재생 2 획득 + ⚔️ 토끼기사에게 물리 13 피해',
            execute: () => {
              engine.statuses.apply(self, self, 'REGEN', 2);
              engine.executeAttack(self, player, 13);
            }
          };
      }
    }
  },
  NUN_NAEL: {
    id: 'NUN_NAEL', name: '토끼수녀 나엘', maxHp: 119, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      // 6턴째 HP가 최대치(온전한 상태)라면 특수 승리 판정
      if (turn === 6 && self.hp === self.maxHp) {
        return {
          name: '슬퍼하지 마세요', type: 'SKILL', ignoreBlockers: true, intent: '[SKILL] ✨ 평화 (HP 20% 회복 및 특별 보상)',
          execute: () => {
            self.peaceAchieved = true;
            engine.heal(player, Math.floor(player.maxHp * 0.2), '슬퍼하지 마세요');
            engine.log(`🏆 나엘이 당신의 자비와 인내에 감사하며 귀한 보답을 건네고 길을 비켜줍니다!`, 'log-sys');
            engine.dealDamage(new DamagePacket({
              source: self, target: self, amount: self.maxHp, type: DAMAGE_TYPE.HP_LOSS, isStrike: false, reason: '평화로운 이별'
            }));
          }
        };
      }

      const cycle = (turn - 1) % 2;
      if (cycle === 0) {
        return {
          name: '두려워 마세요', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼기사의 방어막 초기화 + 🧪 토끼기사에게 착란 2 부여 + 🛡️ 토끼수녀 나엘이 방어 10 획득',
          execute: () => {
            if (player.armor > 0) {
              player.armor = 0;
              engine.emitFloatingText(player, '방어 0', 'fct-red');
              engine.log(`💥 [방어막 파괴] 나엘의 기도로 ${player.name}의 방어도가 0이 되었습니다!`, 'log-hit');
            }
            engine.statuses.apply(self, player, 'DELIRIUM', 2);
            engine.gainArmor(self, 10, '두려워 마세요');
          }
        };
      }
      return {
        name: '싸우지 마세요', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼기사의 방어막 초기화 + 🧪 토끼기사에게 착란 1 부여 + 🛡️ 토끼수녀 나엘이 인내 2 획득',
        execute: () => {
          if (player.armor > 0) {
            player.armor = 0;
            engine.emitFloatingText(player, '방어 0', 'fct-red');
            engine.log(`💥 [방어막 파괴] 나엘의 기도로 ${player.name}의 방어도가 0이 되었습니다!`, 'log-hit');
          }
          engine.statuses.apply(self, player, 'DELIRIUM', 1);
          engine.statuses.apply(self, self, 'PATIENCE', 2);
        }
      };
    }
  },
  WATER_BABA: {
    id: 'WATER_BABA', name: '물토끼 바바', maxHp: 99, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 3;
      switch (cycle) {
        case 0:
          return {
            name: '퀸즈겜빗',
            type: 'MAGIC',
            intent: '[MAGIC] 🎲 50% 확률로 모두에게 랜덤 버프/디버프 2종 2스택 부여 (총 4회)',
            execute: () => {
              let hitCount = 0;

              // 대상별로 독립적인 50% 확률 굴리기를 2회씩 수행 (총 4회)
              [self, player].forEach(target => {
                for (let i = 0; i < 2; i++) {
                  if (RNG.randInt(1, 2) === 1) {
                    const pick = RNG.pickRandom(RANDOM_BUFF_DEBUFF_POOL);
                    engine.statuses.apply(self, target, pick, 2);
                    hitCount++;
                  }
                }
              });

              if (hitCount === 0) {
                engine.log('🎲 [퀸즈겜빗] 4번의 판정이 모두 빗나가 아무 일도 일어나지 않았습니다.', 'log-sys');
              }
            }
          };
        case 1:
          return {
            name: '허풍쟁이',
            intent: '[ATTACK] ⚔️ 토끼기사에게 물리 5 피해 + ✨ 모두의 버프/디버프 제거 (3종류 이상 지웠다면 추가 물리 30 피해)',
            execute: () => {
              engine.executeAttack(self, player, 5);
              const r1 = engine.statuses.removeAll(self, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF]);
              const r2 = engine.statuses.removeAll(player, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF]);
              const totalRemovedCount = r1.removedCount + r2.removedCount; // 스택 합산이 아닌 '종류(Count)' 합산

              if (totalRemovedCount >= 3) {
                engine.log(`✨ [허풍쟁이] 총 ${totalRemovedCount}종류의 효과가 한 번에 제거되어 바바가 기고만장해집니다!`, 'log-status');
                engine.executeAttack(self, player, 30);
                engine.gainArmor(self, 10, '허풍쟁이 보너스');
              } else if (totalRemovedCount > 0) {
                engine.log(`✨ 총 ${totalRemovedCount}종류의 효과가 제거되었습니다. (보너스 발동 실패)`, 'log-sys');
              }
            }
          };
        case 2:
          return {
            name: '무아지경',
            type: 'MAGIC',
            intent: '[MAGIC] ⚡ 모두에게 설리반 1~2 랜덤 부여',
            execute: () => {
              engine.statuses.apply(self, player, 'SULLIVAN', RNG.randInt(1, 2));
              engine.statuses.apply(self, self, 'SULLIVAN', RNG.randInt(1, 2));
            }
          };
      }
    }
  },
  SNOW_UME: {
    id: 'SNOW_UME', name: '눈토끼 우메', maxHp: 77, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 3;
      switch (cycle) {
        case 0:
          return {
            name: '방한대책', type: 'MAGIC', intent: '[MAGIC] 🌵 눈토끼 우메가 도깨비바늘 1 + 💚 재생 2 획득',
            execute: () => {
              engine.statuses.apply(self, self, 'GOBLIN_NEEDLE', 1);
              engine.statuses.apply(self, self, 'REGEN', 2);
            }
          };
        case 1:
          return {
            name: '장작패기', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 24 피해 + 💚 눈토끼 우메가 재생 1 획득',
            execute: () => {
              engine.executeAttack(self, player, 24);
              engine.statuses.apply(self, self, 'REGEN', 1);
            }
          };
        case 2:
          return {
            name: '고집쟁이', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 13 피해 + 💢 난투 2 부여 + 💚 재생 1 부여',
            execute: () => {
              engine.executeAttack(self, player, 13);
              engine.statuses.apply(self, player, 'BRAWL', 2);
              engine.statuses.apply(self, player, 'REGEN', 1);
            }
          };
      }
    }
  },
  ELITE_SEASON_ZENA: {
    id: 'ELITE_SEASON_ZENA',
    name: '시즌 제나',
    maxHp: 222,
    isBoss: false,
    isElite: true,
    getAction(turn, engine, self, player) {
      const maxCleanse = 4;
      const used = self.cleanseUsed || 0;
      const left = Math.max(0, maxCleanse - used);

      const hasDebuff = self.statuses.some(
        s => StatusDB[s.id]?.category === STATUS_CATEGORY.DEBUFF && s.stacks > 0
      );
      const isMagicBlocked = self.getPassives().some(
        ({ def, inst }) => def.canPlayCard && !def.canPlayCard({ type: 'MAGIC' }, engine, self, inst)
      );

      if (left > 0 && hasDebuff && !isMagicBlocked) {
        return {
          name: `유비무환 (${left}/${maxCleanse})`,
          type: 'MAGIC',
          intent: `[MAGIC] ✨ 시즌 제나가 보유 디버프 전부 제거 (잔량 ${left}/${maxCleanse})`,
          execute: () => {
            self.cleanseUsed = (self.cleanseUsed || 0) + 1;
            const remain = Math.max(0, maxCleanse - self.cleanseUsed);
            const { removedCount } = engine.statuses.removeAll(self, [STATUS_CATEGORY.DEBUFF]);
            engine.emitLog(`✨ [유비무환] 시즌 제나가 디버프 ${removedCount}종을 즉시 정화했습니다! (잔량 ${remain}/${maxCleanse})`, 'log-sys');
            if (remain === 0) {
              engine.emitLog(`⚠️ [유비무환 소진] 시즌 제나의 정화 수단이 모두 바닥났습니다!`, 'log-hit');
            }
          }
        };
      }

      const stockNote = left > 0 ? `유비무환 잔량 ${left}/${maxCleanse}` : `유비무환 소진`;
      return {
        name: '단궁난무',
        intent: `[ATTACK] ⚔️ 토끼기사에게 물리 6×6 피해 (${stockNote})`,
        execute: () => engine.executeAttack(self, player, 6, null, 6)
      };
    }
  },
  ELITE_MIRROR_KNIGHT: {
    id: 'ELITE_MIRROR_KNIGHT', name: '설산의 기사', maxHp: 220, isBoss: false, isElite: true,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 3;
      const baba = engine.statuses.get(self, 'BABA_YAGA');
      const storedDmg = baba ? (baba.accumulated ?? 0) : 0;
      switch (cycle) {
        case 0:
          return {
            name: '겨울의 장막', type: 'MAGIC', intent: '[MAGIC] 🪞 설산의 기사가 바바야가 2 + 🛡️ 방어 10 획득',
            execute: () => { engine.statuses.apply(self, self, 'BABA_YAGA', 2); engine.gainArmor(self, 10, '거울 장막 전개'); }
          };
        case 1:
          return {
            name: '서리 창 찌르기', intent: `[ATTACK] ⚔️ 토끼기사에게 물리 14 피해`,
            execute: () => engine.executeAttack(self, player, 14)
          };
        case 2:
          return {
            name: '겨울 호흡', type: 'MAGIC', intent: '[MAGIC] 💚 설산의 기사가 재생 3 획득',
            execute: () => { engine.statuses.apply(self, self, 'REGEN', 3); engine.log('🪞 거울 호흡', 'log-sys'); }
          };
      }
    }
  },
  ELITE_ZOMBIE_NANA: {
    id: 'ELITE_ZOMBIE_NANA',
    name: '좀비토끼 나나',
    maxHp: 135,
    isBoss: false,
    isElite: true,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 7;
      switch (cycle) {
        case 0:
          return {
            name: '망자의 서약', type: 'MAGIC', intent: '[MAGIC] 🧟 좀비토끼 나나가 언데드 2 획득 + 💀 토끼기사에게 저주 2 부여',
            execute: () => {
              engine.statuses.apply(self, self, 'UNDEAD', 2);
              engine.statuses.apply(self, player, 'CURSE', 2);
            }
          };
        case 1:
          return {
            name: '부패한 이빨', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 15 피해 + 🩸 출혈 1 부여',
            execute: () => {
              engine.executeAttack(self, player, 15);
              engine.statuses.apply(self, player, 'BLEED', 1);
            }
          };
        case 2:
          return {
            name: '시체 껍질', type: 'MAGIC', intent: '[MAGIC] 🛡️ 좀비토끼 나나가 방어 22 + 💚 재생 2 획득',
            execute: () => {
              engine.gainArmor(self, 22, '시체 껍질');
              engine.statuses.apply(self, self, 'REGEN', 2);
            }
          };
        case 3:
          return {
            name: '원혼의 비명', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 9x2 피해 + 🧪 착란 1 부여',
            execute: () => {
              engine.executeAttack(self, player, 9, null, 2);
              engine.statuses.apply(self, player, 'DELIRIUM', 1);
            }
          };
        case 4:
          return {
            name: '불사의 집념', intent: '[ATTACK] 🧟 좀비토끼 나나가 언데드 1 획득 + ⚔️ 토끼기사에게 물리 14 피해',
            execute: () => {
              engine.statuses.apply(self, self, 'UNDEAD', 1);
              engine.executeAttack(self, player, 14);
            }
          };
        case 5:
          return {
            name: '묘지기의 난도질', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 7x3 피해',
            execute: () => engine.executeAttack(self, player, 7, null, 3)
          };
        case 6:
          return {
            name: '사후 경직', type: 'MAGIC', intent: '[MAGIC] 🛡️ 좀비토끼 나나가 방어 16 획득',
            execute: () => {
              engine.gainArmor(self, 16, '사후 경직');
              engine.log('🧟 좀비토끼 나나의 관절이 굳어 숨을 고릅니다.', 'log-sys');
            }
          };
      }
    }
  },
  ELITE_TORPEDO_BABA: {
    id: 'ELITE_TORPEDO_BABA',
    name: '어뢰 바바',
    maxHp: 210,
    isBoss: false,
    isElite: true,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 7;
      switch (cycle) {
        case 0:
          return {
            name: '심해의 룰렛', type: 'MAGIC', intent: '[MAGIC] 🎲 모두에게 랜덤 버프/디버프 2종 2스택 부여',
            execute: () => {
              [self, player].forEach(target => {
                const picks = RNG.sampleUnique(RANDOM_BUFF_DEBUFF_POOL, 2);
                picks.forEach(p => engine.statuses.apply(self, target, p, 2));
              });
            }
          };
        case 1:
          return {
            name: '어뢰 돌진', intent: '[ATTACK] 💥 토끼기사에게 물리 24 피해 + 🛡️ 어뢰 바바가 방어 14 획득',
            execute: () => {
              engine.executeAttack(self, player, 24);
              engine.gainArmor(self, 14, '어뢰 돌진');
            }
          };
        case 2:
          return {
            name: '해적식 약탈', type: 'MAGIC', intent: '[MAGIC] 🤏 토끼기사의 버프 2종 강탈 (뺏지 못하면 어뢰 바바가 방어 24 획득)',
            execute: () => {
              const pBuffs = player.statuses.filter(s => StatusDB[s.id]?.category === STATUS_CATEGORY.BUFF && s.stacks > 0);
              if (pBuffs.length > 0) {
                const stolen = RNG.sampleUnique(pBuffs, Math.min(2, pBuffs.length));
                stolen.forEach(s => {
                  const amt = s.stacks;
                  engine.statuses.changeStacks(player, s, -amt, 'REMOVE');
                  engine.statuses.apply(self, self, s.id, amt);
                });
                engine.emitLog(`🏴‍☠️ [해적식 약탈] 어뢰 바바가 토끼기사의 버프 ${stolen.length}종을 강탈했습니다!`, 'log-status');
              } else {
                engine.emitLog(`🏴‍☠️ [해적식 약탈] 훔칠 버프가 없어 대신 장갑을 두릅니다.`, 'log-sys');
                engine.gainArmor(self, 24, '약탈 불발');
              }
            }
          };
        case 3:
          return {
            name: '어뢰 연사', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 6x3 피해',
            execute: () => engine.executeAttack(self, player, 6, null, 3)
          };
        case 4:
          return {
            name: '어뢰 장갑 전개', type: 'MAGIC', intent: '[MAGIC] 🌵 어뢰 바바가 도깨비바늘 2 + 🛡️ 방어 18 획득',
            execute: () => {
              engine.statuses.apply(self, self, 'GOBLIN_NEEDLE', 2);
              engine.gainArmor(self, 18, '어뢰 장갑 전개');
            }
          };
        case 5:
          return {
            name: '오물 투척', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 12 피해 + 🤢 어뢰 바바의 디버프를 토끼기사에게 전이',
            execute: () => {
              engine.executeAttack(self, player, 12);
              const myDebuffs = self.statuses.filter(s => StatusDB[s.id]?.category === STATUS_CATEGORY.DEBUFF && s.stacks > 0);
              if (myDebuffs.length > 0) {
                myDebuffs.forEach(s => {
                  const amt = s.stacks;
                  engine.statuses.changeStacks(self, s, -amt, 'REMOVE');
                  engine.statuses.apply(self, player, s.id, amt);
                });
                engine.emitLog(`🤢 [오물 투척] 어뢰 바바가 자신의 디버프 ${myDebuffs.length}종을 전부 떠넘겼습니다!`, 'log-status');
              }
            }
          };
        case 6:
          return {
            name: '잠수 재장전', type: 'MAGIC', intent: '[MAGIC] 🛡️ 어뢰 바바가 방어 26 + 💚 재생 2 획득',
            execute: () => {
              engine.gainArmor(self, 26, '잠수 재장전');
              engine.statuses.apply(self, self, 'REGEN', 2);
            }
          };
      }
    }
  },
  BOSS_JURI: {
    id: 'BOSS_JURI',
    name: '두더지파 보스 주리',
    maxHp: 450,
    isBoss: true,
    isElite: false,

    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 4;

      switch (cycle) {
        case 0:
          return {
            name: '부하 소집',
            type: 'MAGIC',
            intent: '[MAGIC] 🛡️ 두더지파 보스 주리가 방어 25 획득 + 🩸 토끼기사에게 출혈 4 부여',
            execute: () => {
              engine.gainArmor(self, 25, '부하 소집');
              engine.statuses.apply(self, player, 'BLEED', 4);
            }
          };

        case 1:
          return {
            name: '지하 참호 파기',
            type: 'MAGIC',
            intent: '[MAGIC] 🛡️ 두더지파 보스 주리가 방어 35 + 💚 재생 3 획득',
            execute: () => {
              engine.gainArmor(self, 35, '지하 참호 파기');
              engine.statuses.apply(self, self, 'REGEN', 3);
            }
          };

        case 2:
          return {
            name: '무자비한 난도질',
            intent: '[ATTACK] ⚔️ 토끼기사에게 물리 19 피해 + 🩸 출혈 2 부여',
            execute: () => {
              engine.executeAttack(self, player, 19);
              engine.statuses.apply(self, player, 'BLEED', 2);
            }
          };

        case 3:
          return {
            name: '두더지식 강제정산',
            type: 'MAGIC',
            intent: '[MAGIC] 💥 토끼기사의 출혈/저주를 강제정산 + 🩸 부당거래(출혈/저주 50% 리필)',
            execute: () => {
              let totalDamage = 0;
              const refunds = [];

              ['BLEED', 'CURSE'].forEach(debuffId => {
                const inst = engine.statuses.get(player, debuffId);
                if (inst && inst.stacks > 0) {
                  const stacks = inst.stacks;
                  totalDamage += StatusDB[debuffId].calcNaturalTotalDamage(stacks);
                  engine.statuses.removeSpecific(player, debuffId);

                  const half = Math.floor(stacks * 0.5);
                  if (half > 0) {
                    refunds.push({ id: debuffId, stacks: half });
                  }
                }
              });

              if (totalDamage > 0) {
                engine.log(`💥 [강제정산] 주리가 상태이상을 정산하여 ${totalDamage}의 피해를 가합니다!`, 'log-hit');
                engine.dealDamage(new DamagePacket({
                  source: self,
                  target: player,
                  amount: totalDamage,
                  type: DAMAGE_TYPE.PHYSICAL,
                  isStrike: false,
                  reason: '두더지식 강제정산'
                }));
              } else {
                engine.log(`💤 [강제정산] 정산할 출혈/저주가 없어 주리가 태세를 정비합니다.`, 'log-sys');
                engine.gainArmor(self, 20, '강제정산 불발');
              }

              // 특성: 부당거래 (제거한 출혈/저주 스택의 50% 재부여)
              refunds.forEach(r => {
                const name = StatusDB[r.id].name;
                engine.log(`🩸 [부당거래] 두더지파식 정산에 의해 [${name} ${r.stacks}] 스택이 다시 부여됩니다!`, 'log-status');
                engine.statuses.apply(self, player, r.id, r.stacks);
              });
            }
          };
      }
    }
  },
  BOSS_SANTO: {
    id: 'BOSS_SANTO',
    name: '탈영병 산토',
    maxHp: 410,
    isBoss: true,
    isElite: false,

    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 4;

      switch (cycle) {
        case 0: // 1턴, 5턴, 9턴... (연타 견제용 가시 중장갑)
          return {
            name: '배반자의 산개',
            type: 'MAGIC',
            intent: '[MAGIC] 🛡️ 탈영병 산토가 방어 28 + 🌵 도깨비바늘 2 획득',
            execute: () => {
              engine.gainArmor(self, 28, '배반자의 산개');
              engine.statuses.apply(self, self, 'GOBLIN_NEEDLE', 2);
            }
          };

        case 1: // 2턴, 6턴, 10턴... (돌진 + 방어 중첩)
          return {
            name: '산구르기',
            intent: '[ATTACK] ⚔️ 토끼기사에게 물리 14 피해 + 🛡️ 탈영병 산토가 방어 44 획득',
            execute: () => {
              engine.executeAttack(self, player, 14);
              engine.gainArmor(self, 44, '산구르기');
            }
          };

        case 2: { // 3턴, 7턴... (방어막 잔존 여부에 따라 위력 급변)
          if (self.armor > 0) {
            const momentumBonus = Math.min(38, Math.floor(self.armor * 0.5));
            const totalDmg = 16 + momentumBonus;
            return {
              name: '분쇄 낙하 (완벽)',
              intent: `[ATTACK] 💥 탈영병 산토가 자신의 방어막을 절반 소모하여 토끼기사에게 물리 ${totalDmg} 피해`,
              execute: () => {
                engine.executeAttack(self, player, totalDmg);
                const spent = Math.ceil(self.armor * 0.5);
                self.armor = Math.max(0, self.armor - spent);
                engine.emitLog(`🛡️ [가속 소모] 산토가 구르기 반동으로 방어도 ${spent}을 소모했습니다. (남은 방어:${self.armor})`, 'log-sys');
                engine.notifyRender();
              }
            };
          }
          return {
            name: '분쇄 낙하 (균형 붕괴)',
            intent: '[ATTACK] 💫 [방어도 모두 파쇄됨!] 균형 붕괴: 토끼기사에게 기본 물리 8 피해',
            execute: () => {
              engine.emitLog(`💫 [균형 붕괴] 방어막이 깨진 산토가 중심을 잃고 나뒹굽니다!`, 'log-sys');
              engine.executeAttack(self, player, 8);
            }
          };
        }

        case 3: // 4턴, 8턴... (상태이상 압박 + 재정비)
          return {
            name: '토끼굴 매도',
            type: 'MAGIC',
            intent: '[MAGIC] 🩸 토끼기사에게 출혈 2 + 💀 저주 3 부여 + 🛡️ 탈영병 산토가 방어 20 획득',
            execute: () => {
              engine.statuses.apply(self, player, 'BLEED', 2);
              engine.statuses.apply(self, player, 'CURSE', 3);
              engine.gainArmor(self, 20, '토끼굴 매도');
            }
          };
      }
    }
  },
  NINJA_L: {
    id: 'NINJA_L', name: '토끼닌자 엘', maxHp: 60, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 4;
      switch (cycle) {
        case 0:
          return { name: '수리검 던지기', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 4x2 피해', execute: () => engine.executeAttack(self, player, 4, null, 2) };
        case 1:
          return {
            name: '연막탄', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼닌자 엘이 방어 8 획득 + 🌑 토끼기사에게 실명 1 부여',
            execute: () => { engine.gainArmor(self, 8, '연막탄'); engine.statuses.apply(self, player, 'BLIND', 1); }
          };
        case 2:
          return {
            name: '급소 찌르기', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 12 피해 + 🩸 출혈 1 부여',
            execute: () => { engine.executeAttack(self, player, 12); engine.statuses.apply(self, player, 'BLEED', 1); }
          };
        case 3:
          return {
            name: '숨 고르기', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼닌자 엘이 방어 5 + 💚 재생 1 획득',
            execute: () => { engine.gainArmor(self, 5, '숨 고르기'); engine.statuses.apply(self, self, 'REGEN', 1); }
          };
      }
    }
  },
  TURTLE_SHAMI: {
    id: 'TURTLE_SHAMI', name: '토끼거북 샤미', maxHp: 120, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 4;
      switch (cycle) {
        case 0:
          return { name: '단단한 등껍질', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼거북 샤미가 방어 20 획득', execute: () => engine.gainArmor(self, 20, '단단한 등껍질') };
        case 1:
          return {
            name: '웅크리기', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼거북 샤미가 방어 15 + 🛡️ 인내 1 획득',
            execute: () => { engine.gainArmor(self, 15, '웅크리기'); engine.statuses.apply(self, self, 'PATIENCE', 1); }
          };
        case 2:
          return { name: '짓누르기', intent: '[ATTACK] 💥 토끼기사에게 물리 24 피해', execute: () => engine.executeAttack(self, player, 24) };
        case 3:
          return {
            name: '느릿한 반격', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 8 피해 + 🌵 토끼거북 샤미가 도깨비바늘 1 획득',
            execute: () => { engine.executeAttack(self, player, 8); engine.statuses.apply(self, self, 'GOBLIN_NEEDLE', 1); }
          };
      }
    }
  },
  RABBIT_DANCER: {
    id: 'RABBIT_DANCER', name: '토끼무희', maxHp: 80, isBoss: false, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 4;
      switch (cycle) {
        case 0:
          return {
            name: '우아한 스텝', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼무희가 방어 10 + 💚 재생 2 획득',
            execute: () => { engine.gainArmor(self, 10, '우아한 스텝'); engine.statuses.apply(self, self, 'REGEN', 2); }
          };
        case 1:
          return { name: '부채춤', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 7x2 피해', execute: () => engine.executeAttack(self, player, 7, null, 2) };
        case 2:
          return {
            name: '칼춤', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 16 피해 + 🩸 출혈 1 부여',
            execute: () => { engine.executeAttack(self, player, 16); engine.statuses.apply(self, player, 'BLEED', 1); }
          };
        case 3:
          return {
            name: '매혹의 춤', type: 'MAGIC', intent: '[MAGIC] 💀 토끼기사에게 저주 2 + 🧪 착란 1 부여',
            execute: () => { engine.statuses.apply(self, player, 'CURSE', 2); engine.statuses.apply(self, player, 'DELIRIUM', 1); }
          };
      }
    }
  },

  BOSS_JEANNE: {
    id: 'BOSS_JEANNE', name: '무당왕 쟌느', maxHp: 350, isBoss: true, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 10;
      switch (cycle) {
        case 0:
          return {
            name: '접신', type: 'MAGIC', intent: '[MAGIC] 🛡️ 무당왕 쟌느가 방어 20 + 💚 재생 2 획득',
            execute: () => { engine.gainArmor(self, 20, '접신'); engine.statuses.apply(self, self, 'REGEN', 2); }
          };
        case 1:
          return {
            name: '원혼 부르기', type: 'MAGIC', intent: '[MAGIC] 💀 토끼기사에게 저주 3 + 🧪 착란 2 부여',
            execute: () => { engine.statuses.apply(self, player, 'CURSE', 3); engine.statuses.apply(self, player, 'DELIRIUM', 2); }
          };
        case 2:
          return {
            name: '혼령 타격', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 15 피해 + 🩸 출혈 1 부여',
            execute: () => { engine.executeAttack(self, player, 15); engine.statuses.apply(self, player, 'BLEED', 1); }
          };
        case 3:
          return {
            name: '살풀이', type: 'MAGIC', intent: '[MAGIC] ✨ 무당왕 쟌느가 자신의 디버프 전부 정화 + 🛡️ 방어 30 획득',
            execute: () => {
              const { removedCount } = engine.statuses.removeAll(self, [STATUS_CATEGORY.DEBUFF]);
              engine.emitLog(`✨ [살풀이] 쟌느가 춤을 추며 디버프 ${removedCount}종을 털어냅니다.`, 'log-sys');
              engine.gainArmor(self, 30, '살풀이');
            }
          };
        case 4:
          return { name: '작두 타기', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 5 × 4타', execute: () => engine.executeAttack(self, player, 5, null, 4) };
        case 5:
          return {
            name: '신내림', type: 'MAGIC', intent: '[MAGIC] 🛡️ 무당왕 쟌느가 방어 40 + ⚡ 설리반 2 획득',
            execute: () => { engine.gainArmor(self, 40, '신내림'); engine.statuses.apply(self, self, 'SULLIVAN', 2); }
          };
        case 6:
          return {
            name: '억압하는 방울', intent: '[ATTACK] ⚔️ 토끼기사에게 물리 12 피해 + 💢 난투 2 부여',
            execute: () => { engine.executeAttack(self, player, 12); engine.statuses.apply(self, player, 'BRAWL', 2); }
          };
        case 7:
          return { name: '대굿 준비', type: 'MAGIC', intent: '[MAGIC] 🛡️ 무당왕 쟌느가 방어 50을 획득하고 강력한 공격을 준비합니다', execute: () => engine.gainArmor(self, 50, '대굿 준비') };
        case 8:
          return { name: '강림: 천벌', intent: '[ATTACK] 💥 토끼기사에게 물리 66 피해', execute: () => engine.executeAttack(self, player, 66) };
        case 9:
          return {
            name: '탈진', type: 'MAGIC', intent: '[MAGIC] 💤 탈진',
            execute: () => { engine.log('쟌느가 거친 숨을 몰아쉬며 아무런 행동도 하지 못합니다.', 'log-sys'); }
          };
      }
    }
  },
  BOSS_SIHYANG: {
    id: 'BOSS_SIHYANG', name: '토끼마녀 시향', maxHp: 380, isBoss: true, isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 4;
      const delirium = engine.statuses.get(player, 'DELIRIUM');
      const dStacks = delirium ? delirium.stacks : 0;
      switch (cycle) {
        case 0:
          return {
            name: '환영모자 트릭', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼마녀 시향이 방어 22 획득 + 🧪 토끼기사에게 착란 1, 저주 2 부여',
            execute: () => {
              engine.gainArmor(self, 22, '환영모자 트릭');
              engine.statuses.apply(self, player, 'DELIRIUM', 1);
              engine.statuses.apply(self, player, 'CURSE', 2);
            }
          };
        case 1: {
          const bonusStatus = dStacks > 0 ? 10 : 0;
          return {
            name: '살랑거리는 귓속말',
            intent: bonusStatus > 0
              ? `[ATTACK] ⚔️ 토끼기사에게 물리 16 피해 + 🔮 상태이상 ${bonusStatus} 피해`
              : `[ATTACK] ⚔️ 토끼기사에게 물리 16 피해`,
            execute: () => {
              engine.executeAttack(self, player, 16);
              if (bonusStatus > 0) {
                engine.dealDamage(new DamagePacket({
                  source: self, target: player, amount: bonusStatus,
                  type: DAMAGE_TYPE.STATUS, isStrike: false, reason: '살랑거리는 귀속말(착란 공명)'
                }));
              }
            }
          };
        }
        case 2:
          return {
            name: '마녀의 티타임', type: 'MAGIC', intent: '[MAGIC] 🛡️ 토끼마녀 시향이 방어 33 + 💚 재생 2 획득',
            execute: () => { engine.gainArmor(self, 33, '마녀의 티타임'); engine.statuses.apply(self, self, 'REGEN', 2); }
          };
        case 3: {
          const totalDmg = 22 + (dStacks * 4);
          return {
            name: '광란의 버니합', intent: `[ATTACK] 💥 토끼기사에게 물리 ${totalDmg} 피해 (기본 22 + 착란 보너스 ${dStacks * 4})`,
            execute: () => engine.executeAttack(self, player, totalDmg)
          };
        }
      }
    }
  },
  BOSS_ARCHANGEL_NAEL: {
    id: 'BOSS_ARCHANGEL_NAEL',
    name: '대천사토끼 나엘',
    maxHp: 400,
    isBoss: true,
    isElite: false,
    getAction(turn, engine, self, player) {
      const cycle = (turn - 1) % 4;
      switch (cycle) {
        case 0:
          return {
            name: '검정 빗물 비옥 대지',
            intent: '[ATTACK] 💚 토끼기사에게 재생 10 부여 + ⚔️ 토끼기사에게 물리 9x10 피해',
            execute: () => {
              engine.statuses.apply(self, player, 'REGEN', 10);
              engine.executeAttack(self, player, 9, null, 10);
            }
          };
        case 1:
          return {
            name: '순례 혈해 순교 시산',
            type: 'MAGIC',
            intent: '[MAGIC] 🛡️ 토끼기사에게 방어도 100 + 🩸 출혈 6 부여',
            execute: () => {
              engine.gainArmor(player, 100, '순례 혈해 순교 시산');
              engine.statuses.apply(self, player, 'BLEED', 6);
            }
          };
        case 2: {
          const healPlayerAmt = Math.floor(player.maxHp * 0.4);
          return {
            name: '부정한 사육제',
            type: 'MAGIC',
            intent: `[MAGIC] 💚 토끼기사의 HP ${healPlayerAmt} 회복, 회복 후 토끼기사가 최대 HP가 아니라면 대천사토끼 나엘이 HP +80 회복`,
            execute: () => {
              engine.heal(player, healPlayerAmt, '부정한 사육제');
              if (player.hp < player.maxHp) {
                engine.emitLog(`👁️ [불완전한 그릇] ${player.name}의 상처가 아물지 않아 대천사토끼 나엘이 기력을 흡수합니다!`, 'log-status');
                engine.heal(self, 80, '부정한 사육제');
              } else {
                engine.emitLog(`✨ [완전한 그릇] ${player.name}의 육신이 온전하여 나엘이 침묵합니다.`, 'log-sys');
              }
            }
          };
        }
        case 3: {
          const hasTrial = !!self.trialActive;
          const curCurse = engine.statuses.get(player, 'CURSE')?.stacks || 0;
          const actionType = (hasTrial && curCurse >= 1) ? 'ATTACK' : 'MAGIC'; // 👈 이 1줄 추가
          const judgePreview = hasTrial
            ? (curCurse >= 1 ? `⚖️ [실망] 토끼기사에게 물리 66 피해 (현재 저주 ${curCurse}) + ` : `⚖️ [환희] 대천사토끼 나엘이 저주 15 획득 + `)
            : '';

          return {
            name: hasTrial ? '시험의 심판과 갱신' : '시험',
            type: actionType,
            intent: `[${actionType}] ${judgePreview}📜 토끼기사에게 재생 5 · 저주 3 · 계약 5 부여, 시험을 시작합니다`,
            execute: () => {
              if (self.trialActive) {
                const nowCurse = engine.statuses.get(player, 'CURSE')?.stacks || 0;
                if (nowCurse >= 1) {
                  engine.emitLog(`💔 [실망] 저주(${nowCurse}스택)를 씻어내지 못한 기사에게 대천사가 실망합니다!`, 'log-hit');
                  engine.executeAttack(self, player, 66);
                } else {
                  engine.emitLog(`🌟 [환희] 기사의 고결한 모습에 대천사가 저주를 짊어집니다!`, 'log-sys');
                  engine.statuses.apply(self, self, 'CURSE', 15);
                }
              }

              if (!engine.combatEnded) {
                self.trialActive = true;
                engine.emitLog(`📜 [시험] 대천사토끼 나엘이 4턴 뒤의 심판을 선고합니다!`, 'log-story');
                engine.statuses.apply(self, player, 'REGEN', 5);
                engine.statuses.apply(self, player, 'CURSE', 3);
                engine.statuses.apply(self, player, 'CONTRACT', 5);
              }
            }
          };
        }
      }
    }
  },
  DREAM_BOSS_MAFIA_MOLE: {
    id: 'DREAM_BOSS_MAFIA_MOLE',
    name: '토끼굴의 마피아',
    maxHp: 200,
    isBoss: false,
    isElite: false,
    isDreamBoss: true,

    onBattleStart(engine, self) {
      self.phase = 1;
      self.phaseStartTurn = 1;
      self.p1Skill1Count = 0;
      self.p1Skill2Count = 0;
      self.schemeCount = 0;

      const initUndead = RNG.randInt(110, 130);
      engine.statuses.setOrMaxContext(self, 'CTX_FAMILY', 1);
      self.statuses.push({ id: 'UNDEAD', stacks: initUndead, caster: self, accumulated: 0 });
    },

    onBeforeDeath(engine, self, player) {
      if ((self.phase || 1) !== 1) return false;

      self.phase = 2;
      self.phaseStartTurn = engine.isEnemyTurn ? engine.turn + 1 : engine.turn;
      self.schemeCount = 0;

      self.maxHp = 150;
      self.hp = 0;
      engine.statuses.removeSpecific(self, 'CTX_FAMILY');

      engine.emitFx(self, 'fx-yellow');
      engine.emitFloatingText(self, '🎬 2막 개시!', 'fct-white');
      engine.emitLog(`🎬 [2막 개시] 식구들의 그림자가 걷히고 토끼굴의 마피아가 직접 이빨을 드러냅니다! (토끼굴의 마피아 최대 HP 150으로 감소, 양측 HP 완전 회복)`, 'log-story');

      engine.heal(self, self.maxHp, '2막 개시');
      engine.heal(player, player.maxHp, '2막 개시');
      engine.statuses.apply(self, self, 'CTX_FANG', 5);
      engine.notifyRender();
      return true;
    },

    getAction(turn, engine, self, player) {
      const phase = self.phase || 1;
      const startTurn = self.phaseStartTurn || 1;
      const cycle = ((turn - startTurn) % 3 + 3) % 3;

      // ==================== [1막: 조직을 앞세운 소모전] ====================
      if (phase === 1) {
        switch (cycle) {
          case 0: {
            const gainAmt = 7 + (self.p1Skill1Count || 0);
            return {
              name: '암흑 시술',
              type: 'MAGIC',
              intent: `[MAGIC] 🧟 토끼굴의 마피아가 언데드 ${gainAmt} 획득 (반복할수록 획득량 +1)`,
              execute: () => {
                self.p1Skill1Count = (self.p1Skill1Count || 0) + 1;
                engine.statuses.apply(self, self, 'UNDEAD', gainAmt);
              }
            };
          }
          case 1: {
            const reqSpend = 3 + (self.p1Skill2Count || 0);
            const curUndead = engine.statuses.get(self, 'UNDEAD')?.stacks || 0;
            const actualPreview = Math.min(curUndead, reqSpend);
            return {
              name: '철문 개방',
              type: 'MAGIC',
              intent: `[MAGIC] 🚪 토끼굴의 마피아가 언데드를 ${actualPreview} 소모(최대 ${reqSpend})하고 🩸 토끼기사에게 출혈 ${actualPreview} 부여`,
              execute: () => {
                self.p1Skill2Count = (self.p1Skill2Count || 0) + 1;
                const inst = engine.statuses.get(self, 'UNDEAD');
                const spent = inst ? Math.min(inst.stacks, reqSpend) : 0;
                if (spent > 0) {
                  engine.emitLog(`🚪 [철문 개방] 마피아가 식구(언데드) ${spent}명을 내몰아 피바다를 만듭니다!`, 'log-status');
                  engine.statuses.changeStacks(self, inst, -spent, 'CONSUME');
                  engine.statuses.apply(self, player, 'BLEED', spent);
                } else {
                  engine.emitLog(`🚪 [철문 개방] 내보낼 언데드가 남아있지 않습니다!`, 'log-sys');
                }
              }
            };
          }
          case 2: {
            const pBleed = engine.statuses.get(player, 'BLEED')?.stacks || 0;
            const totalDmg = 20 + (pBleed * 3);
            return {
              name: '수혈과 탐식',
              intent: `[ATTACK] 🩸 토끼기사에게 물리 ${totalDmg} 피해 (기본 20 + 출혈 ${pBleed}×3) + 토끼굴의 마피아가 피해량 절반 HP 회복`,
              execute: () => {
                const nowBleed = engine.statuses.get(player, 'BLEED')?.stacks || 0;
                const dmg = 20 + (nowBleed * 3);
                const pkt = new DamagePacket({
                  source: self, target: player, amount: dmg,
                  type: DAMAGE_TYPE.PHYSICAL, isStrike: true,
                  reason: '수혈과 탐식'
                });
                engine.phaseJustChanged = false;
                engine.dealDamage(pkt);
                // 실명·인내·성채·제복 적용 후 유효 피해량(pkt.amount)의 절반 회복 (방어도로 흡혈을 막고 싶다면 pkt.actualLost 사용)
                if (!engine.combatEnded && !engine.phaseJustChanged && self.hp > 0 && !pkt.missed && pkt.amount > 0) {
                  const healAmt = Math.floor(pkt.amount * 0.5);
                  if (healAmt > 0) engine.heal(self, healAmt, '수혈과 탐식');
                }
              }
            };
          }
        }
      }

      // ==================== [2막: 직접 이빨을 드러낸 결전] ====================
      switch (cycle) {
        case 0:
          return {
            name: '회광반조',
            intent: `[ATTACK] ⚔️ 토끼기사에게 물리 4x${turn} 피해 (현재 턴 수 비례 · 타격마다 토끼기사에게 🩸 출혈 1 부여)`,
            execute: () => {
              engine.executeAttack(self, player, 4, null, turn, () => {
                if (player.hp > 0) engine.statuses.apply(self, player, 'BLEED', 1);
              });
            }
          };
        case 1:
          return {
            name: '회유술',
            type: 'MAGIC',
            intent: '[MAGIC] ⚖️ 양측의 모든 버프·디버프 스택 절반 감소 + 양측 HP 40 회복',
            execute: () => {
              [self, player].forEach(ent => {
                const targets = ent.statuses.filter(s => {
                  const cat = StatusDB[s.id]?.category;
                  return (cat === STATUS_CATEGORY.BUFF || cat === STATUS_CATEGORY.DEBUFF) && s.stacks > 0;
                });
                targets.forEach(s => {
                  const drop = Math.ceil(s.stacks / 2);
                  if (drop > 0) engine.statuses.changeStacks(ent, s, -drop, 'REMOVE');
                });
              });
              if (!engine.combatEnded) {
                engine.heal(self, 40, '회유술');
                engine.heal(player, 40, '회유술');
              }
            }
          };
        case 2: {
          const nextStep = (self.schemeCount || 0) + 1;
          if (nextStep < 3) {
            return {
              name: `흉계 [${nextStep}/3]`,
              type: 'MAGIC',
              intent: `[MAGIC] 🕯️ 흉계 카운트다운 [${nextStep}/3] (3회 누적 시 전원 초기화 및 1막 회귀)`,
              execute: () => {
                self.schemeCount = nextStep;
                engine.emitFx(self, 'fx-purple');
                engine.emitFloatingText(self, `흉계 ${nextStep}/3`, 'fct-purple');
                engine.emitLog(`🕯️ [흉계 ${nextStep}/3] 토끼굴의 마피아가 어둠 속에서 조직을 다시 규합하고 있습니다...`, 'log-status');
              }
            };
          }
          return {
            name: '흉계 완성 [3/3]',
            type: 'MAGIC',
            intent: '[MAGIC] 🕯️ [3/3] 전원 버프·디버프 초기화 & HP 완전 회복 + 토끼굴의 마피아 1막 회귀 (최대 HP 200 · 언데드 70)',
            execute: () => {
              engine.emitLog(`🕯️ [흉계 완성] "거래는 원점으로 돌아간다." 모든 상태가 지워지고 1막이 다시 열립니다!`, 'log-hit');
              engine.statuses.removeAll(self, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF]);
              engine.statuses.removeAll(player, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF]);
              engine.statuses.removeSpecific(self, 'CTX_FANG');

              self.phase = 1;
              self.schemeCount = 0;
              self.p1Skill1Count = 0;
              self.p1Skill2Count = 0;
              self.phaseStartTurn = engine.turn + 1;
              self.maxHp = 200;

              engine.emitFx(self, 'fx-yellow');
              engine.emitFloatingText(self, '1막 회귀!', 'fct-white');
              engine.heal(self, self.maxHp, '흉계 완성');
              engine.heal(player, player.maxHp, '흉계 완성');

              engine.statuses.setOrMaxContext(self, 'CTX_FAMILY', 1);
              engine.statuses.apply(self, self, 'UNDEAD', 70);
              engine.notifyRender();
            }
          };
        }
      }
    }
  },
  DREAM_BOSS_WEALTH_GLORY: {
    id: 'DREAM_BOSS_WEALTH_GLORY',
    name: '부귀영화',
    maxHp: 2000,
    isBoss: false,
    isElite: false,
    isDreamBoss: true,

    countViperBlades(player) {
      return ['deck', 'hand', 'graveyard'].reduce(
        (sum, zone) => sum + player[zone].filter(c => c.id === '014').length,
        0
      );
    },

    addViperBladesToDeck(engine, player, count) {
      for (let i = 0; i < count; i++) {
        const card = engine.createCardInstance('014');
        const insertIdx = RNG.randInt(0, player.deck.length);
        player.deck.splice(insertIdx, 0, card);
      }
      engine.notifyRender();
    },

    removeHalfViperBlades(engine, player) {
      const total = this.countViperBlades(player);
      const targetRemove = Math.floor(total / 2);
      let removed = 0;

      ['deck', 'graveyard', 'hand'].forEach(zone => {
        for (let i = player[zone].length - 1; i >= 0 && removed < targetRemove; i--) {
          if (player[zone][i].id === '014') {
            const [gone] = player[zone].splice(i, 1);
            if (player.combatTrackers.lastGraveyardCard?.uid === gone.uid) {
              player.combatTrackers.lastGraveyardCard = null;
            }
            if (player.combatTrackers.lastPlayedCard?.uid === gone.uid) {
              player.combatTrackers.lastPlayedCard = null;
            }
            removed++;
          }
        }
      });
      engine.notifyRender();
      return removed;
    },

    onBattleStart(engine, self, player) {
      self.openedWithChunhain = false;
      self.cycleStep = 0;
      self.patienceGainedSinceSerenade = false;
      if (player && player.combatTrackers) {
        player.combatTrackers.lastPlayedCard = null;
      }
    },

    getAction(turn, engine, self, player) {
      // ==================== [오프닝: 천하인 / 봉인 시 강경책] ====================
      if (!self.openedWithChunhain) {
        return {
          name: '천하인',
          type: 'MAGIC',
          intent: '[MAGIC] 👑 모두에게 [의념:승천자]·[의념:책임자] 부여 + 🛡️ 부귀영화가 인내 1 획득',
          execute: () => {
            self.openedWithChunhain = true;
            self.cycleStep = 0;
            self.patienceGainedSinceSerenade = false;
            engine.emitLog(`👑 [천하인] "이 천하의 모든 책임과 업보는 영원히 지워지지 않는다."`, 'log-story');
            [self, player].forEach(ent => {
              engine.statuses.apply(self, ent, 'CTX_ASCENDANT', 1);
              engine.statuses.apply(self, ent, 'CTX_RESPONSIBLE', 1);
            });
            engine.statuses.apply(self, self, 'PATIENCE', 1);
          },
          fallbackAction: {
            name: '강경책',
            type: 'ATTACK',
            ignoreBlockers: true,
            intent: '[ATTACK] 🦷 부귀영화가 의념:송곳니 15 획득 + 💥 토끼기사에게 물리 44 피해',
            execute: () => {
              engine.emitLog(`🔥 [강경책] 천하인의 선포를 방해한 대가로 서슬 퍼런 보복이 내려집니다!`, 'log-hit');
              engine.statuses.apply(self, self, 'CTX_FANG', 15);
              engine.executeAttack(self, player, 44);
            }
          }
        };
      }

      // ==================== [본 사이클 5단계 순환] ====================
      const step = (((self.cycleStep || 0) + Math.max(0, turn - engine.turn)) % 5 + 5) % 5;

      switch (step) {
        case 0: {
          const lastCard = player.combatTrackers?.lastPlayedCard;
          const targetDesc = lastCard ? `[${lastCard.name}]를 전투에서 제외` : '마지막 사용 카드 제외(대상 없음)';
          return {
            name: '멸문지화',
            type: 'MAGIC',
            intent: `[MAGIC] 🔥 토끼기사가 마지막으로 사용한 카드 ${targetDesc} + 🐍 토끼기사의 덱에 독사검 5장 강제 추가 + 💚 부귀영화가 재생 1 획득`,
            execute: () => {
              self.cycleStep = 1;
              const targetCard = player.combatTrackers?.lastPlayedCard;
              if (targetCard) {
                let banished = false;
                ['hand', 'deck', 'graveyard'].forEach(zone => {
                  const idx = player[zone].findIndex(c => c.uid === targetCard.uid);
                  if (idx !== -1) {
                    player[zone].splice(idx, 1);
                    banished = true;
                  }
                });
                if (player.combatTrackers.lastGraveyardCard?.uid === targetCard.uid) {
                  player.combatTrackers.lastGraveyardCard = null;
                }
                player.combatTrackers.lastPlayedCard = null;
                if (banished) {
                  engine.emitFloatingText(player, `${targetCard.name} 제외!`, 'fct-purple');
                  engine.emitLog(`🔥 [멸문지화] 마지막으로 사용한 [${targetCard.name}] 카드가 이번 전투에서 제외되었습니다!`, 'log-hit');
                } else {
                  engine.emitLog(`🔥 [멸문지화] 대상 카드 [${targetCard.name}]은(는) 이미 전투에서 제외된 상태입니다.`, 'log-sys');
                }
              } else {
                engine.emitLog(`🔥 [멸문지화] 제외할 마지막 사용 카드가 없습니다.`, 'log-sys');
              }

              this.addViperBladesToDeck(engine, player, 5);
              engine.emitLog(`🐍 [멸문지화] 토끼기사의 덱에 [독사검] 5장이 섞여 들었습니다!`, 'log-status');
              engine.statuses.apply(self, self, 'REGEN', 1);
            }
          };
        }

        case 1:
          return {
            name: '만찬초대',
            type: 'MAGIC',
            intent: '[MAGIC] 🍷 토끼기사의 덱에 독사검 5장 강제 추가 + 🩸 출혈 2 부여 + 🦷 부귀영화가 의념:송곳니 10 획득',
            execute: () => {
              self.cycleStep = 2;
              this.addViperBladesToDeck(engine, player, 5);
              engine.emitLog(`🍷 [만찬초대] 토끼기사의 덱에 [독사검] 5장이 섞여 들었습니다!`, 'log-status');
              engine.statuses.apply(self, player, 'BLEED', 2);
              engine.statuses.apply(self, self, 'CTX_FANG', 10);
            }
          };

        case 2: {
          const curViper = this.countViperBlades(player);
          return {
            name: '희노애락',
            type: 'MAGIC',
            intent: `[MAGIC] 🎭 토끼기사가 보유한 독사검을 2배(+${curViper}장 추가)로 만듦 + 💀 부귀영화가 스스로 저주 3 · 📜 계약 1 획득`,
            execute: () => {
              self.cycleStep = 3;
              const addCount = this.countViperBlades(player);
              if (addCount > 0) {
                this.addViperBladesToDeck(engine, player, addCount);
                engine.emitLog(`🎭 [희노애락] 토끼기사의 [독사검]이 2배(+${addCount}장)로 불어났습니다!`, 'log-status');
              } else {
                engine.emitLog(`🎭 [희노애락] 불어날 [독사검]이 없습니다.`, 'log-sys');
              }
              engine.statuses.apply(self, self, 'CURSE', 3);
              engine.statuses.apply(self, self, 'CONTRACT', 1);
            }
          };
        }

        case 3: {
          const curViper = this.countViperBlades(player);
          const hits = curViper * 2;
          return {
            name: '의심병',
            type: 'ATTACK',
            intent: `[ATTACK] ⚔️ 토끼기사에게 물리 2×${hits} 피해 (독사검 ${curViper}장×2 타수 증가) + 토끼기사의 잔여 방어 파쇄 및 물리 20 피해 + 토끼기사가 보유한 독사검 절반 제거`,
            execute: () => {
              self.cycleStep = 4;
              const nowViper = this.countViperBlades(player);
              const totalHits = nowViper * 2;
              if (totalHits > 0) {
                engine.executeAttack(self, player, 2, null, totalHits);
              } else {
                engine.emitLog(`👁️ [의심병] 덱에 독사검이 없어 타격이 발생하지 않았습니다.`, 'log-sys');
              }

              if (!engine.combatEnded && player.armor > 0) {
                const broken = player.armor;
                player.armor = 0;
                engine.emitFloatingText(player, '방어 파쇄!', 'fct-red');
                engine.emitLog(`💥 [의심병] 잔여 방어도(${broken})를 전부 무너뜨리고 추가 일격을 가합니다!`, 'log-hit');
                engine.executeAttack(self, player, 20, null, 1);
              }

              if (!engine.combatEnded) {
                const removed = this.removeHalfViperBlades(engine, player);
                if (removed > 0) {
                  engine.emitLog(`🗑️ [의심병] 히스테리가 가라앉으며 [독사검] ${removed}장이 제거되었습니다.`, 'log-sys');
                }
              }
            }
          };
        }

        case 4: {
          const willLoseHp = !self.patienceGainedSinceSerenade;
          return {
            name: '세레나데',
            type: 'MAGIC',
            intent: willLoseHp
              ? '[MAGIC] 🎵 인내 추가 누적 없음 -> 💔 부귀영화 최대 HP 300 상실 예정!'
              : '[MAGIC] 🎵 인내 추가 누적 감지됨 -> 최대 HP 상실 없음 (카운터 초기화)',
            execute: () => {
              self.cycleStep = 0;
              if (!self.patienceGainedSinceSerenade) {
                const prevMax = self.maxHp;
                if (prevMax <= 300) {
                  self.maxHp = 1;
                  self.hp = 0;
                  engine.emitFloatingText(self, '최대 HP 붕괴!', 'fct-red');
                  engine.emitLog(`🎵 [세레나데] 아무도 건드리지 않은 권좌가 스스로 무너져 내렸습니다!`, 'log-story');
                  engine.notifyRender();
                  engine.checkCombatEnd();
                } else {
                  self.maxHp = prevMax - 300;
                  self.hp = Math.min(self.hp, self.maxHp);
                  engine.emitFx(self, 'fx-red');
                  engine.emitFloatingText(self, '최대 HP -300', 'fct-red');
                  engine.emitLog(`🎵 [세레나데] 지난 세레나데 이후 인내가 쌓이지 않아 부귀영화의 최대 HP가 300 감소합니다! (${prevMax} -> ${self.maxHp})`, 'log-hit');
                  engine.notifyRender();
                }
              } else {
                engine.emitLog(`🎵 [세레나데] 인내에 누적된 적의가 권좌를 지탱합니다. (최대 HP 유지)`, 'log-sys');
              }
              self.patienceGainedSinceSerenade = false;
            }
          };
        }
      }
    }
  },
  DREAM_BOSS_DEUS_EX_MACHINA: {
    id: 'DREAM_BOSS_DEUS_EX_MACHINA',
    name: '데우스 엑스 마키나',
    maxHp: 2400,
    isBoss: false,
    isElite: false,
    isDreamBoss: true,

    injectErrorCodes(engine, player, count) {
      for (let i = 0; i < count; i++) {
        const card = engine.createCardInstance('901');
        const idx = RNG.randInt(0, player.deck.length);
        player.deck.splice(idx, 0, card);
      }
      engine.notifyRender();
    },

    onBattleStart(engine, self, player) {
      self.phase = 1;
      self.openedProof = false;
      self.cycleStep = 0;
      // 2막 멋진 신세계 덱 복원용 초기 덱 ID 스냅샷
      self.initialPlayerDeckIds = player.deck.map(c => c.id);
      self.statuses.push({ id: 'CONTRACT', stacks: 50, caster: self, accumulated: 0 });
    },

    onBeforeDeath(engine, self, player) {
      if ((self.phase || 1) !== 1) return false;

      self.phase = 2;
      self.cycleStep = 0;
      self.maxHp = 1600;
      self.hp = 0;

      // 1. 계약·결정론·재해석을 제외한 모든 버프/디버프/의념 초기화
      const keepIds = ['CONTRACT', 'CTX_DETERMINISM', 'CTX_REINTERPRET'];
      [self, player].forEach(ent => {
        ent.statuses = ent.statuses.filter(s => keepIds.includes(s.id));
      });

      // 2. 플레이어 덱 초기화(제외됐던 폭풍검·신성의식 포함 복구) + 오류코드 4장 투입
      engine.skipGraveyardAfterReset = true;
      player.hand = [];
      player.graveyard = [];
      player.combatTrackers.lastGraveyardCard = null;
      player.combatTrackers.lastPlayedCard = null;
      const baseIds = (self.initialPlayerDeckIds && self.initialPlayerDeckIds.length > 0)
        ? self.initialPlayerDeckIds
        : RogueManager.state.deck;
      const freshIds = RNG.sampleUnique(baseIds, baseIds.length);
      player.deck = freshIds.map(cid => engine.createCardInstance(cid));
      this.injectErrorCodes(engine, player, 4);

      engine.emitFx(self, 'fx-yellow');
      engine.emitFloatingText(self, '🌐 멋진 신세계!', 'fct-white fct-sm');
      engine.emitLog(`🌐 [2막: 멋진 신세계] 인과율이 재구축됩니다! 계약·결정론·재해석을 제외한 모든 상태와 의념이 소멸하고, 토끼기사의 덱이 초기화된 뒤 [오류코드] 4장이 삽입되었습니다!`, 'log-story');

      // 3. 보스 HP 1600 완전 회복 + 계약 최소 30 보충 / 플레이어 HP 30% 회복
      engine.heal(self, self.maxHp, '멋진 신세계');
      const playerHeal = Math.floor(player.maxHp * 0.3);
      if (playerHeal > 0) engine.heal(player, playerHeal, '멋진 신세계');

      const curContract = engine.statuses.get(self, 'CONTRACT')?.stacks || 0;
      if (curContract < 30) {
        engine.statuses.apply(self, self, 'CONTRACT', 30 - curContract);
      }

      // 플레이어 턴 도중 2막에 돌입했다면 손패가 비지 않도록 즉시 3장 드로우
      if (!engine.isEnemyTurn) {
        engine.drawCards(player, 3);
      }
      engine.notifyRender();
      return true;
    },

    getAction(turn, engine, self, player) {
      const isP2 = (self.phase || 1) >= 2;

      // ==================== [1막 오프닝: 최종증명] ====================
      if (!isP2 && !self.openedProof) {
        return {
          name: '최종증명',
          type: 'SKILL',
          ignoreBlockers: true,
          intent: '[SKILL] ⚙️ 모두의 버프/디버프 정화(계약 유지) + 데우스 엑스 마키나 [의념:결정론] 획득 + 토끼기사 [의념:재해석] 부여 및 덱에 [오류코드] 2장 추가',
          execute: () => {
            self.openedProof = true;
            self.cycleStep = 0;
            engine.emitLog(`⚙️ [최종증명] "모든 변수는 계산 아래 귀속된다."`, 'log-story');
            engine.statuses.removeAll(self, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], self, ['CONTRACT']);
            engine.statuses.removeAll(player, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], self);

            engine.statuses.setOrMaxContext(self, 'CTX_DETERMINISM', 1);
            if (!engine.statuses.get(player, 'CTX_REINTERPRET')) {
              player.statuses.push({ id: 'CTX_REINTERPRET', stacks: 0, caster: self, accumulated: 0 });
              engine.emitFloatingText(player, '🔍의념:재해석!!', 'fct-white fct-sm');
              engine.emitLog(`📌 [상태 부여] ${player.name} <- [의념:재해석 0/3]`, 'log-status');
            }
            this.injectErrorCodes(engine, player, 2);
            engine.emitLog(`👾 [최종증명] 토끼기사의 덱에 [오류코드] 2장이 삽입되었습니다!`, 'log-status');
            engine.notifyRender();
          }
        };
      }

      // ==================== [5단계 메인 사이클 (1막 / 2막 강화)] ====================
      const step = (((self.cycleStep || 0) + Math.max(0, turn - engine.turn)) % 5 + 5) % 5;

      switch (step) {
        case 0: {
          const cMin = isP2 ? 16 : 12;
          const cMax = isP2 ? 22 : 18;
          const dDesc = isP2 ? '저주 2 · 출혈 2' : '저주 1~2 · 출혈 1~2';
          return {
            name: isP2 ? '슈뢰딩거의 커튼 [II]' : '슈뢰딩거의 커튼',
            type: 'MAGIC',
            intent: `[MAGIC] 📜 데우스 엑스 마키나가 계약 ${cMin}~${cMax} 획득 + 💀 ${dDesc} 획득`,
            execute: () => {
              self.cycleStep = 1;
              engine.statuses.apply(self, self, 'CONTRACT', RNG.randInt(cMin, cMax));
              engine.statuses.apply(self, self, 'CURSE', isP2 ? 2 : RNG.randInt(1, 2));
              engine.statuses.apply(self, self, 'BLEED', isP2 ? 2 : RNG.randInt(1, 2));
            }
          };
        }

        case 1: {
          const cMin = isP2 ? 4 : 3;
          const cMax = isP2 ? 6 : 5;
          const needle = isP2 ? 5 : 4;
          const patience = isP2 ? 6 : 5;
          const regen = isP2 ? 10 : 8;
          return {
            name: isP2 ? '라그랑주의 도르래 [II]' : '라그랑주의 도르래',
            type: 'MAGIC',
            intent: `[MAGIC] 📜 데우스 엑스 마키나가 계약 ${cMin}~${cMax} + 🌵 도깨비바늘 ${needle} + 🛡️ 인내 ${patience} + 💚 재생 ${regen} 획득`,
            execute: () => {
              self.cycleStep = 2;
              engine.statuses.apply(self, self, 'CONTRACT', RNG.randInt(cMin, cMax));
              engine.statuses.apply(self, self, 'GOBLIN_NEEDLE', needle);
              engine.statuses.apply(self, self, 'PATIENCE', patience);
              engine.statuses.apply(self, self, 'REGEN', regen);
            }
          };
        }

        case 2: {
          const contractSpend = isP2 ? 10 : 7;
          const mult = isP2 ? 9 : 8;
          const nonContractStacks = self.statuses
            .filter(s => {
              const cat = StatusDB[s.id]?.category;
              return (cat === STATUS_CATEGORY.BUFF || cat === STATUS_CATEGORY.DEBUFF) && s.id !== 'CONTRACT' && s.stacks > 0;
            })
            .reduce((sum, s) => sum + s.stacks, 0);
          const curContract = engine.statuses.get(self, 'CONTRACT')?.stacks || 0;
          const estSpend = Math.min(curContract, contractSpend);
          const estArmor = (nonContractStacks + estSpend) * mult;
          return {
            name: isP2 ? '대통합 (GUT) [II]' : '대통합 (GUT)',
            type: 'MAGIC',
            intent: `[MAGIC] 🛡️ 계약 외 자신 버프/디버프 전부 해제(${nonContractStacks}) + 계약 ${estSpend} 소모 -> 총 소모×${mult} 방어도 획득 (예상 +${estArmor})`,
            execute: () => {
              self.cycleStep = 3;
              const res = engine.statuses.removeAll(self, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], self, ['CONTRACT']);
              const cInst = engine.statuses.get(self, 'CONTRACT');
              let spentContract = 0;
              if (cInst && cInst.stacks > 0) {
                spentContract = Math.min(cInst.stacks, contractSpend);
                engine.statuses.changeStacks(self, cInst, -spentContract, 'CONSUME', self);
              }
              const totalConsumed = res.removedStacks + spentContract;
              if (totalConsumed > 0) {
                engine.gainArmor(self, totalConsumed * mult, '대통합(GUT)');
              } else {
                engine.emitLog(`⚙️ [대통합] 통합할 상태이상이 없어 방어도를 얻지 못했습니다.`, 'log-sys');
              }
            }
          };
        }

        case 3: {
          const hitDmg = isP2 ? 9 : 7;
          return {
            name: isP2 ? '플랑크 사계 [II]' : '플랑크 사계',
            type: 'ATTACK',
            intent: `[ATTACK] ⚔️ 토끼기사에게 물리 ${hitDmg}×4 피해 + 🎲 계약 외 모두의 버프/디버프 제거 후, 제거한 총 스택만큼 모두에게 랜덤 버프/디버프 재분배`,
            execute: () => {
              self.cycleStep = 4;
              engine.executeAttack(self, player, hitDmg, null, 4);
              if (engine.combatEnded) return;

              const r1 = engine.statuses.removeAll(self, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], self, ['CONTRACT']);
              const r2 = engine.statuses.removeAll(player, [STATUS_CATEGORY.BUFF, STATUS_CATEGORY.DEBUFF], self, ['CONTRACT']);
              const totalRemoved = r1.removedStacks + r2.removedStacks;

              if (totalRemoved > 0) {
                const selfGains = {};
                const playerGains = {};
                for (let i = 0; i < totalRemoved; i++) {
                  const targetMap = RNG.randInt(0, 1) === 0 ? selfGains : playerGains;
                  const pick = RNG.pickRandom(RANDOM_BUFF_DEBUFF_POOL);
                  if (pick) targetMap[pick] = (targetMap[pick] || 0) + 1;
                }
                engine.emitLog(`🎲 [플랑크 사계] 총 ${totalRemoved}스택의 상태이상이 사계의 난수로 재분배됩니다!`, 'log-status');
                Object.entries(selfGains).forEach(([id, cnt]) => {
                  if (!engine.combatEnded) engine.statuses.apply(self, self, id, cnt);
                });
                Object.entries(playerGains).forEach(([id, cnt]) => {
                  if (!engine.combatEnded) engine.statuses.apply(self, player, id, cnt);
                });
              } else {
                engine.emitLog(`🎲 [플랑크 사계] 재분배할 버프/디버프가 없습니다.`, 'log-sys');
              }
            }
          };
        }

        case 4: {
          const ratio = isP2 ? 0.15 : 0.10;
          const pctLabel = isP2 ? '15%' : '10%';
          const curContract = engine.statuses.get(self, 'CONTRACT')?.stacks || 0;
          const spendPreview = curContract > 0 ? Math.max(1, Math.ceil(curContract * ratio)) : 0;
          const dmgPreview = spendPreview * 10;
          return {
            name: isP2 ? '뉴턴의 돌팔매 [II]' : '뉴턴의 돌팔매',
            type: 'ATTACK',
            intent: spendPreview > 0
              ? `[ATTACK] 💥 보유 계약 ${pctLabel}(${spendPreview}) 소모 -> 토끼기사에게 물리 ${dmgPreview} 피해`
              : `[ATTACK] 💤 보유 계약 고갈(0) -> 발사 실패 (물리 0 피해)`,
            execute: () => {
              self.cycleStep = 0;
              const cInst = engine.statuses.get(self, 'CONTRACT');
              const nowContract = cInst ? cInst.stacks : 0;
              const spend = nowContract > 0 ? Math.max(1, Math.ceil(nowContract * ratio)) : 0;
              if (spend > 0) {
                engine.statuses.changeStacks(self, cInst, -spend, 'CONSUME', self);
                engine.emitLog(`💥 [뉴턴의 돌팔매] 계약 ${spend}스택을 질량으로 치환해 투척합니다!`, 'log-hit');
                engine.executeAttack(self, player, spend * 10, null, 1);
              } else {
                engine.emitLog(`⚙️ [뉴턴의 돌팔매] 소모할 계약이 고갈되어 투척이 불발되었습니다!`, 'log-sys');
              }
            }
          };
        }
      }
    }
  }
};

// 몽중몽 고정 보스 등장 순서 (별빛 0 -> 1번 보스, 별빛 1 -> 2번 보스...)
export const DREAM_BOSS_ORDER = [
  'DREAM_BOSS_MAFIA_MOLE',
  'DREAM_BOSS_WEALTH_GLORY',
  'DREAM_BOSS_DEUS_EX_MACHINA'
];
