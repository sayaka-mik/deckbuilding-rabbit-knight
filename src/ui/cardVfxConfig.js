/**
 * ============================================================================
 * CardVfxConfig (4단계 — 3계층 카드 컷인 & 환경 연출 뷰 전용 선언 테이블)
 * - src/core/* 및 src/data/*를 전혀 수정하지 않고(Logic Freeze),
 *   기존 연출 큐 스냅샷·로그·FX 메타만으로 모든 조건부 트리거를 100% 판별
 * - Tier 0 (기본값): 컷인 없음, 좌상단 썸네일 + 즉발 FX (009 숭고는 정화 파동 전용)
 * - Tier 1 (선언형): 가로 띠지 배너 + 지속 환경 필터 (008은 0.35초 슬림 단축)
 * - Tier 2 (필살/대마법): 중하단 사선 일러스트 박스 슬라이드인 + 강타/특수 화면 FX
 * - 조건부 Tier 2: 조건 미충족 시 Tier 0으로 자연 강등 (013은 예외 없이 >= 140 통일)
 * ============================================================================
 */

export const CARD_VFX_CONFIG = {
  // ── Tier 0 전용 특화 즉발 FX ──
  '009': {
    tier: 0,
    instantFx: 'holy_purge'
  },
  '024': {
    // 끼토산 재사용 시 하위 카드 컷인 생략(Tier 0 유지)
    tier: 0,
    instantFx: 'arcane_pulse'
  },

  // ── Tier 1: 선언형 (상단/중앙 가로 띠지 배너 + 지속 환경 필터, 0.6~0.8초) ──
  '047': {
    tier: 1,
    durationMs: 740,
    tone: 'storm',
    eyebrow: 'TEMPEST BLADE // STORM CALL',
    accent: '#7dcfff',
    bg: 'rgba(12, 28, 48, 0.94)',
    glow: 'rgba(125, 207, 255, 0.62)',
    instantFx: 'lightning_burst'
  },
  '044': {
    tier: 1,
    durationMs: 760,
    tone: 'gold',
    eyebrow: 'SACRED RITE // SEEKER',
    accent: '#ffe599',
    bg: 'rgba(38, 30, 14, 0.94)',
    glow: 'rgba(255, 229, 153, 0.64)',
    instantFx: 'holy_purge'
  },
  '030': {
    tier: 1,
    durationMs: 700,
    tone: 'frost',
    eyebrow: 'FROST CITADEL // AEGIS',
    accent: '#8be8ff',
    bg: 'rgba(12, 32, 46, 0.94)',
    glow: 'rgba(139, 232, 255, 0.62)',
    instantFx: 'frost_ring'
  },
  '048': {
    tier: 1,
    durationMs: 660,
    tone: 'crimson',
    eyebrow: 'TUNED FANG // AWAKEN',
    accent: '#ff6b78',
    bg: 'rgba(46, 14, 24, 0.94)',
    glow: 'rgba(255, 107, 120, 0.6)',
    condition: 'FIRST_CTX_FANG'
  },
  '020': {
    tier: 1,
    durationMs: 660,
    tone: 'crimson',
    eyebrow: 'WARNING // BRAWL',
    accent: '#ff707c',
    bg: 'rgba(48, 14, 20, 0.94)',
    glow: 'rgba(255, 112, 124, 0.62)',
    instantFx: 'brawl_warn'
  },
  '042': {
    tier: 1,
    durationMs: 680,
    tone: 'teal',
    eyebrow: 'LIFE INSURANCE // CONTRACT',
    accent: '#66ded4',
    bg: 'rgba(14, 38, 42, 0.94)',
    glow: 'rgba(102, 222, 212, 0.6)',
    condition: 'FIRST_INSURANCE',
    fallbackFx: 'shield_pulse'
  },
  '008': {
    tier: 1,
    slim: true,
    durationMs: 350,
    tone: 'gold',
    eyebrow: 'CHIVALRY // WISDOM',
    accent: '#f2c16b',
    bg: 'rgba(42, 28, 12, 0.92)',
    glow: 'rgba(242, 193, 107, 0.56)',
    instantFx: 'gold_spark'
  },

  // ── Tier 2: 필살 / 대마법 (중하단 좌/우 사선 일러스트 슬라이드인, 0.5~0.7초) ──
  '004': {
    tier: 2,
    durationMs: 640,
    slideSide: 'left',
    tone: 'witch',
    eyebrow: 'FORCED SETTLEMENT',
    accent: '#c59bff',
    glow: 'rgba(197, 155, 255, 0.7)',
    screenFx: 'heavy_impact',
    condition: 'SETTLEMENT_HIT'
  },
  '019': {
    tier: 2,
    durationMs: 680,
    slideSide: 'right',
    tone: 'frost',
    eyebrow: 'FROZEN SEA // ABSOLUTE ZERO',
    accent: '#8be8ff',
    glow: 'rgba(139, 232, 255, 0.72)',
    screenFx: 'frost_shock'
  },
  '031': {
    tier: 2,
    durationMs: 620,
    slideSide: 'left',
    tone: 'witch',
    eyebrow: 'REFRACTION // DISTORT',
    accent: '#d08cff',
    glow: 'rgba(208, 140, 255, 0.76)',
    screenFx: 'refraction_invert'
  },
  '039': {
    tier: 2,
    durationMs: 680,
    slideSide: 'right',
    tone: 'witch',
    eyebrow: 'WITCH VAULT // ARCANE RELEASE',
    accent: '#c59bff',
    glow: 'rgba(197, 155, 255, 0.72)',
    screenFx: 'arcane_surge'
  },
  '045': {
    tier: 2,
    durationMs: 560,
    slideSide: 'left',
    tone: 'crimson',
    eyebrow: 'PARANOIA // 5-STRIKE',
    accent: '#ff6b78',
    glow: 'rgba(255, 107, 120, 0.68)',
    screenFx: 'glitch_noise'
  },
  '901': {
    tier: 2,
    durationMs: 620,
    slideSide: 'right',
    tone: 'witch',
    eyebrow: 'SYSTEM ANOMALY // ERROR 901',
    accent: '#d08cff',
    glow: 'rgba(208, 140, 255, 0.78)',
    screenFx: 'glitch_noise'
  },

  // ── 조건부 Tier 2 (조건 충족 시에만 사선 일러스트 슬라이드인, 미충족 시 Tier 0) ──
  '040': {
    tier: 2,
    durationMs: 660,
    slideSide: 'left',
    tone: 'gold',
    eyebrow: 'KNIGHT OF HOPE // +77',
    accent: '#ffe599',
    glow: 'rgba(255, 229, 153, 0.78)',
    screenFx: 'holy_impact',
    condition: 'HOPE_BONUS_77',
    fallbackFx: 'holy_purge'
  },
  '038': {
    tier: 2,
    durationMs: 580,
    slideSide: 'right',
    tone: 'crimson',
    eyebrow: 'BUNNY HOP // OVERKILL',
    accent: '#ff707c',
    glow: 'rgba(255, 112, 124, 0.72)',
    screenFx: 'heavy_impact',
    condition: 'BUNNYHOP_24'
  },
  '013': {
    tier: 2,
    durationMs: 660,
    slideSide: 'left',
    tone: 'crimson',
    eyebrow: 'VENGEANCE // RETRIBUTION',
    accent: '#ff5268',
    glow: 'rgba(255, 82, 104, 0.76)',
    screenFx: 'heavy_impact',
    condition: 'REVENGE_140'
  },
  '011': {
    tier: 2,
    durationMs: 540,
    slideSide: 'right',
    tone: 'gold',
    eyebrow: 'JACKPOT // LUCKY 30+',
    accent: '#f7d179',
    glow: 'rgba(247, 209, 121, 0.76)',
    screenFx: 'gold_spark',
    condition: 'LUCK_JACKPOT_30'
  },
  '032': {
    tier: 2,
    durationMs: 600,
    slideSide: 'left',
    tone: 'storm',
    eyebrow: 'SULLIVAN // DISCHARGE',
    accent: '#8be8ff',
    glow: 'rgba(139, 232, 255, 0.76)',
    screenFx: 'lightning_burst',
    condition: 'SULLIVAN_EXPLODE'
  }
};

function hasStatus(statusList, statusId) {
  return Array.isArray(statusList) && statusList.some((s) => s.id === statusId && (s.stacks || 0) > 0);
}

/**
 * 조건부 트리거 판별기 (기존 큐 스냅샷·로그·FX 메타 기반, DB 무수정)
 */
export function evaluateCardVfxCondition(conditionKey, ctx = {}) {
  if (!conditionKey) return true;
  const steps = Array.isArray(ctx.queuedSteps) ? ctx.queuedSteps : [];
  const prevPlayerStatuses = ctx.prevPlayerStatuses || [];
  const postPlayerStatuses = ctx.postPlayerStatuses || [];

  const allMsgs = steps.map((s) => String(s?.msg || ''));
  const allFx = steps.flatMap((s) => (Array.isArray(s?.fxList) ? s.fxList : []));

  switch (conditionKey) {
    case 'SETTLEMENT_HIT':
      // 004 강제정산: 제거 대상이 있어 실제 정산 피해 패킷이 발생한 경우만
      return allFx.some((fx) => fx?.meta?.reason === '강제정산')
        || allMsgs.some((m) => m.includes('💥 [강제정산]'));

    case 'HOPE_BONUS_77':
      // 040 희망의 기사: 7스택 이상 제거로 추가 77 물리피해가 발동한 경우만 (스토리 1-2 자동 차단)
      return allFx.some((fx) => fx?.meta?.reason === '희망의 기사(추가 피해)')
        || allMsgs.some((m) => m.includes('[희망의 기사(추가 피해)]'));

    case 'BUNNYHOP_24': {
      // 038 버니합: 디버프 추가 피해가 24 이상(8스택 이상)인 경우만
      for (const m of allMsgs) {
        const match = m.match(/\[버니합\(추가 피해\)\].*?에게\s*(\d+)/);
        if (match && Number(match[1]) >= 24) return true;
      }
      return false;
    }

    case 'REVENGE_140': {
      // 013 복수: 스토리 예외 없이 예상/실제 피해 140 이상일 때만
      for (const m of allMsgs) {
        const match = m.match(/\[복수\s*\([^\]]*\)\].*?에게\s*(\d+)/);
        if (match && Number(match[1]) >= 140) return true;
      }
      return Number(ctx.revengeExpectedDmg || 0) >= 140;
    }

    case 'LUCK_JACKPOT_30':
      // 011 용자의 행운: 30 이상 대박(활력+1, 1드로우) 발동 시만
      return allMsgs.some((m) => m.includes('[용자의 행운] 대박!'));

    case 'SULLIVAN_EXPLODE':
      // 032 설리반: 기존 설리반 즉시 폭발(뇌진탕 3) 시만
      return allMsgs.some((m) => m.includes('[참을성 없는 설리반] 인내심이 바닥나'));

    case 'FIRST_CTX_FANG':
      // 048 튜닝치아: [의념:송곳니] 최초 획득 시만 (중복 보유로 출혈/계약 시 Tier 0)
      return !hasStatus(prevPlayerStatuses, 'CTX_FANG') && hasStatus(postPlayerStatuses, 'CTX_FANG');

    case 'FIRST_INSURANCE':
      // 042 생명보험: 최초 보험 부여 시만 (중복 방어도 35 및 보스 획득 불가 시 Tier 0)
      return !hasStatus(prevPlayerStatuses, 'INSURANCE') && hasStatus(postPlayerStatuses, 'INSURANCE');

    default:
      return true;
  }
}

/**
 * 최종 카드 연출 계획 산출 (조건 미충족 시 Tier 0으로 안전 강등)
 */
export function resolveCardVfxPlan(cardId, ctx = {}) {
  const id = String(cardId || '');
  const entry = CARD_VFX_CONFIG[id];
  if (!entry) {
    return { cardId: id, tier: 0, matched: false, instantFx: null };
  }

  if (entry.condition && !evaluateCardVfxCondition(entry.condition, ctx)) {
    return {
      cardId: id,
      tier: 0,
      matched: false,
      conditionSkipped: entry.condition,
      instantFx: entry.fallbackFx || null
    };
  }

  return {
    cardId: id,
    ...entry,
    matched: true
  };
}
