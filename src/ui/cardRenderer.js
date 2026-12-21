/**
 * ============================================================================
 * Card & Intent Visual Renderer (src/ui/cardRenderer.js)
 * - 원본 CardDB 데이터를 절대 수정하지 않고, 카드 속성과 키워드를 읽어
 *   Slay the Spire 스타일 실물 트레이딩 카드 UI 및 적 머리 위 인텐트 배지로 렌더링
 * ============================================================================
 */

// 카드 ID/이름/설명 키워드 기반 상징 엠블럼 매핑 (DB 데이터 무수정)
export function getCardEmblem(card) {
  if (!card) return '🃏';
  if (card.isToken || card.id === '901') return '⚠️';
  const text = `${card.name || ''} ${card.desc || ''}`;

  if (text.includes('폭풍') || text.includes('번개')) return '🌪️';
  if (text.includes('얼음') || text.includes('눈사태') || text.includes('빙하') || text.includes('설산')) return '❄️';
  if (text.includes('출혈') || text.includes('피해망상') || text.includes('독사')) return '🩸';
  if (text.includes('저주') || text.includes('착란') || text.includes('마녀') || text.includes('계약')) return '🕯️';
  if (text.includes('반격') || text.includes('방어') || text.includes('방패') || text.includes('성채')) return '🛡️';
  if (text.includes('회복') || text.includes('토끼풀') || text.includes('보험') || text.includes('신성')) return '✨';
  if (text.includes('희망') || text.includes('숭고') || text.includes('기사도')) return '👑';
  if (text.includes('묘지') || text.includes('끼토산') || text.includes('시종') || text.includes('Z O M')) return '🪦';
  if (text.includes('행운') || text.includes('환영') || text.includes('모자')) return '🎩';
  if (text.includes('복수') || text.includes('분노') || text.includes('투지')) return '🔥';
  if (text.includes('실명') || text.includes('난투') || text.includes('무지몽매')) return '💢';
  if (card.type === 'ATTACK') return (card.hits || 1) >= 2 ? '⚔️' : '🗡️';
  return '🔮';
}

// 카드 설명 내 [키워드] 강조 포맷팅 (읽기 전용 표시 변환)
export function formatCardDescHtml(rawDesc) {
  return String(rawDesc || '').replace(/\[([^\]]+)\]/g, (_, kw) => {
    let color = 'var(--fx-yellow)';
    if (/저주|출혈|착란|뇌진탕|실명|난투|계약/.test(kw)) color = 'var(--fx-purple)';
    else if (/방어|재생|독검|인내|도깨비|바바야가|보험|언데드/.test(kw)) color = 'var(--fx-blue)';
    return `<strong style="color:${color};">[${kw}]</strong>`;
  });
}

/**
 * 실물 카드 HTML 생성기 (전투 손패 & 카드 보상/출발 보급 공용)
 */
export function renderGameCardHtml(card, options = {}) {
  const {
    effCost = card.cost,
    effHits = card.hits || 0,
    descHtml = null,
    isPlayable = true,
    isSelected = false,
    isLocked = false,
    isUnaffordable = false,
    handIndex = null,
    fanStyle = '',
    footerLeft = '',
    footerRight = ''
  } = options;

  const visualType = card.isToken ? 'TOKEN' : (card.type === 'ATTACK' ? 'ATTACK' : 'MAGIC');
  const emblem = getCardEmblem(card);
  const typeLabel = card.isToken
    ? 'SPECIAL'
    : `${card.type}${effHits > 0 ? ` · ${effHits}타` : ''}`;

  const costReduced = effCost < card.cost;
  const costGemCls = isUnaffordable
    ? 'cost-unaffordable'
    : (costReduced ? 'cost-reduced' : '');

  const stateClasses = [
    'game-card',
    `type-${visualType}`,
    isPlayable ? 'is-playable' : 'is-unplayable',
    isSelected ? 'selected' : ''
  ].filter(Boolean).join(' ');

  const dataAttrs = handIndex !== null
    ? `data-hand-idx="${handIndex}" data-playable="${isPlayable ? '1' : '0'}" data-card-type="${card.type}"`
    : '';

  const opacityStyle = isLocked ? 'opacity:0.55;' : '';
  const bodyHtml = descHtml !== null ? descHtml : formatCardDescHtml(card.desc);

  const footerHtml = (footerLeft || footerRight)
    ? `<div class="card-footer-meta"><span>${footerLeft}</span><span>${footerRight}</span></div>`
    : '';

  return `
    <div class="${stateClasses}" ${dataAttrs} style="${fanStyle}${opacityStyle}">
      <div class="card-cost-gem ${costGemCls}">${effCost}</div>
      <div class="card-header-ribbon">
        <span class="card-title-text" title="${card.name}">${card.name}</span>
      </div>
      <div class="card-art-window">
        <span class="card-art-emblem">${emblem}</span>
        <span class="card-type-pill">${typeLabel}</span>
      </div>
      <div class="card-desc-box">${bodyHtml}</div>
      ${footerHtml}
    </div>
  `;
}

/**
 * 적의 다음 행동 텍스트를 Slay the Spire 스타일 머리 위 아이콘 + 핵심 수치로 파싱
 */
export function summarizeEnemyIntent(resolved, tierDamageBonus = 0) {
  if (!resolved || !resolved.action) {
    return {
      icon: '💤',
      value: '대기',
      name: '',
      tone: 'intent-blocked',
      fullTitle: '적 행동 없음',
      fullDesc: '예정된 행동이 없습니다.'
    };
  }

  const act = resolved.action;
  let intentText = String(act.intent || '');
  if (tierDamageBonus > 0 && intentText.includes('물리')) {
    intentText = intentText.replace(/물리\s*(\d+)/g, (_, num) => `물리 ${Number(num) + tierDamageBonus}`);
  }

  if (resolved.blocker && !resolved.isFallback) {
    return {
      icon: '🚫',
      value: '봉인됨',
      name: act.name,
      tone: 'intent-blocked',
      fullTitle: `🚫 적 행동 봉인 [${resolved.blocker.def.name}]`,
      fullDesc: `원래 행동 <b>${act.name}</b> (${intentText})이(가) [${resolved.blocker.def.name}] 효과로 취소됩니다.`
    };
  }

  // 물리 피해 수치 및 타수 추출 (예: "물리 15", "물리 8 × 3타", "3타 물리 6" 등)
  const dmgMatch = intentText.match(/물리\s*(\d+)/);
  const hitMatch = intentText.match(/(\d+)\s*타|×\s*(\d+)|x\s*(\d+)/i);
  const armorMatch = intentText.match(/방어[도]?\s*\+?\s*(\d+)/);

  let icon = '🔮';
  let value = '특수';
  let tone = 'intent-magic';

  if (dmgMatch) {
    const dmg = Number(dmgMatch[1]);
    const hits = hitMatch ? Number(hitMatch[1] || hitMatch[2] || hitMatch[3]) : 1;
    icon = '⚔️';
    value = hits > 1 ? `${dmg}×${hits}` : `${dmg}`;
    tone = 'intent-attack';
  } else if (armorMatch) {
    icon = '🛡️';
    value = `+${armorMatch[1]}`;
    tone = 'intent-defend';
  } else if (/저주|출혈|착란|실명|난투|뇌진탕|디버프|오류/.test(intentText)) {
    icon = '☠️';
    value = '방해';
    tone = 'intent-magic';
  } else if (/회복|재생|버프|인내|도깨비|바바야가|강화/.test(intentText)) {
    icon = '✨';
    value = '강화';
    tone = 'intent-defend';
  }

  const prefix = (resolved.isFallback && resolved.blocker)
    ? `💢 [${resolved.blocker.def.name}] 대체 행동: `
    : `👾 다음 행동 예고: `;

  return {
    icon,
    value,
    name: act.name,
    tone,
    fullTitle: `${prefix}${act.name}`,
    fullDesc: intentText
  };
}
