/**
 * ============================================================================
 * 2. SaveLedger (스토리 + 로그라이크 계승 평면 텍스트 세이브)
 * - 브라우저 LocalStorage 대신 유저가 직접 복사/수정할 수 있는 텍스트 장부 구조
 * ============================================================================
 */
export const SaveLedger = {
  data: {
    'stage_1_1.clear': false,     // 스토리 1-1 클리어 여부
    'stage_1_2.clear': false,     // 스토리 1-2 클리어 여부
    'stage_1_3.clear': false,     // 스토리 1-3 클리어 여부 (토끼기사 덤핑 조합)
    'stage_1_4.clear': false,     // 스토리 1-4 클리어 여부 (토끼마녀 상태이상 조합)
    'stage_1_5.clear': false,     // 스토리 1-5 클리어 여부 (설산 방어·반격 조합)
    'stage_1_6.clear': false,     // 스토리 1-6 클리어 여부 (폭풍검 연타 조합)
    'flag.chose_revenge': false,  // 스토리 1-1 선택지 분기 플래그
    'roguelike.active': false,    // 진행 중인 기사도(로그라이크) 세이브 존재 여부
    'roguelike.floor': 1,         // 현재 진행 층수
    'roguelike.hp': 150,          // 현재 체력
    'roguelike.maxHp': 150,       // 최대 체력
    'roguelike.hitTakenCount': 0, // 누적 피격 횟수 ([013 복수] 데미지 계산용)
    'roguelike.deck': '001,001,001,010,010,010,005,005,002,002,011,011', // 보유 카드 ID 목록
    'roguelike.relics': '',       // 보유 유물 ID 목록 (쉼표 구분)
    'roguelike.traits': '',       // 보유 특성 ID 목록 (쉼표 구분)
    'roguelike.clearedBosses': '',// 이번 도전에서 이미 격파한 보스 ID 목록 (중복 등장 방지용)
    'roguelike.relic015Wins': 0,  // 유물 [015 별빛 망토]의 2승 카운터 추적용
    'roguelike.runLog': '',       // 층별 행적 요약 기록 (예: 1F:굴토끼(승/4T/HP:142) > ...)
    'roguelike.deathCause': '',    // 패배 시 마지막으로 기록된 사망 원인
    'dream.unlocked': false,       // 50층 돌파(몽중몽 해금) 여부
    'dream.stars': 0,              // 격파한 몽중몽 보스 수 (별빛)
    'dream.anchor.floor': 51,      // 콜드슬립 체크포인트 층수
    'dream.anchor.hp': 150,        // 체크포인트 HP
    'dream.anchor.maxHp': 150,     // 체크포인트 최대 HP
    'dream.anchor.hitTakenCount': 0,
    'dream.anchor.deck': '',
    'dream.anchor.relics': '',
    'dream.anchor.traits': ''
  },

  // 특정 세이브 키 값 읽기
  get(key) { return this.data[key]; },

  // 특정 세이브 키 값 덮어쓰기
  set(key, value) { this.data[key] = value; },

  // 현재 data 객체를 "key = value" 형태의 여러 줄 텍스트로 변환 (세이브 기록장 출력용)
  exportText() {
    const lines = ['# Sir Mad Boomer Save Data (v1.15)'];
    for (const [k, v] of Object.entries(this.data)) {
      lines.push(`${k} = ${v}`);
    }
    return lines.join('\n');
  },

  // 유저가 텍스트창에 붙여넣은 문자열을 파싱하여 data 객체에 반영 ([기록 적용하기] 버튼용)
  importText(rawText) {
    const nextData = {};
    const lines = rawText.split(/\r?\n/);
    for (const rawLine of lines) {
      const cleanLine = rawLine.split('#')[0].trim(); // '#' 뒷부분 주석 제거
      if (!cleanLine) continue;
      const eqIdx = cleanLine.indexOf('=');
      if (eqIdx === -1) continue;
      const key = cleanLine.slice(0, eqIdx).trim();
      const valStr = cleanLine.slice(eqIdx + 1).trim();
      if (!key) continue;

      // 문자열을 원래 자료형(불리언, 숫자, 문자열 목록)으로 복원
      // ※ deck, relics, traits는 카드/유물이 1개만 남았을 때(예: '001') 숫자로 변환되면 앞의 0이 날아가므로 무조건 문자열로 유지
      if (valStr === 'true') nextData[key] = true;
      else if (valStr === 'false') nextData[key] = false;
      else if (!isNaN(valStr) && valStr !== '' && !valStr.includes(',') && !key.endsWith('deck') && !key.endsWith('relics') && !key.endsWith('traits')) {
        nextData[key] = Number(valStr);
      } else {
        nextData[key] = valStr;
      }
    }
    this.data = { ...this.data, ...nextData };
    return this.data;
  }
};
