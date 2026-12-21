/**
 * ============================================================================
 * 1. RNG (난수 생성 및 배열 추첨 모듈)
 * - 일반 전투에서는 무작위 난수를 생성하고,
 * - 스토리 모드(예: 1-1장에서 용자의 행운이 무조건 30 데미지를 띄워야 할 때)에서는
 *   riggedQueue에 미리 넣어둔 조작값(rigNext)을 우선 꺼내 쓰는 구조입니다.
 * ============================================================================
 */
export const RNG = {
  // 스토리 연출용 난수 조작 대기열 (비어있으면 순수 랜덤, 값이 있으면 그 값을 먼저 꺼내 씀)
  riggedQueue: [],

  // 다음번 randInt 호출 시 나올 숫자를 미리 예약 (스토리 스크립트의 RIG_NEXT_RANDOM에서 사용)
  rigNext(val) { this.riggedQueue.push(val); },

  // min 이상 max 이하의 정수 난수 1개를 반환 (예: randInt(10, 30) -> 10~30 중 하나)
  randInt(min, max) {
    if (this.riggedQueue.length > 0) {
      const rigged = this.riggedQueue.shift();
      return Math.max(min, Math.min(max, rigged));
    }
    return Math.floor(Math.random() * (max - min + 1)) + min;
  },

  // 배열(arr)에서 무작위로 원소 1개를 골라 반환 (예: 적 패턴 랜덤 선택, 랜덤 버프 1개 선택)
  pickRandom(arr) {
    if (!arr || !arr.length) return null;
    return arr[this.randInt(0, arr.length - 1)];
  },

  // 배열(arr)에서 중복 없이 count개만큼 무작위로 뽑아 새 배열로 반환
  // (보상 카드 3장 추첨, 유물 2개 추첨, 덱 셔플 시 전체 카드를 무작위 순서로 섞을 때 사용)
  sampleUnique(arr, count) {
    const copy = [...arr];
    const out = [];
    while (copy.length > 0 && out.length < count) {
      const idx = this.randInt(0, copy.length - 1);
      out.push(copy.splice(idx, 1)[0]);
    }
    return out;
  },

  // 조작 대기열 초기화 (스토리 챕터 새로 시작할 때 호출)
  reset() { this.riggedQueue = []; }
};
