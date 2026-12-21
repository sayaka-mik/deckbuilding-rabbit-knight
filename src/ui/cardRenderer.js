import { getCardSvgIcon, getCategorySvgIcon } from './iconLibrary.js';

/**
 * ============================================================================
 * Card & Collectible Visual Renderer (src/ui/cardRenderer.js)
 * - 원본 DB 데이터를 절대 수정하지 않고 카드 49종에 겹치지 않는 고유 SVG 기하학 아이콘 적용
 * - 도감(버프/디버프/의념/특성/유물/개체) 및 보상(유물/특성)도 카드형 프레임으로 통일
 * ============================================================================
 */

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
 * 실물 플레이 카드 HTML 생성기 (전투 손패 · 카드 보상 · 출발 보급 · 덱/묘지 모달 · 도감 공용)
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
    footerRight = '',
    extraClass = ''
  } = options;

  const visualType = card.isToken ? 'TOKEN' : (card.type === 'ATTACK' ? 'ATTACK' : 'MAGIC');
  const svgEmblem = getCardSvgIcon(card, 30);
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
    isSelected ? 'selected' : '',
    extraClass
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
        <span class="card-art-emblem">${svgEmblem}</span>
        <span class="card-type-pill">${typeLabel}</span>
      </div>
      <div class="card-desc-box">${bodyHtml}</div>
      ${footerHtml}
    </div>
  `;
}

/**
 * 도감(버프/디버프/의념/특성/유물/개체) 및 유물·특성 선택 화면용 컬렉터블 카드 프레임
 */
export function renderCollectibleCardHtml({
  category = 'RELIC', // 'BUFF' | 'DEBUFF' | 'CONTEXT' | 'TRAIT' | 'RELIC' | 'ENEMY'
  seedKey = '',
  code = '',
  badge = '',
  title = '',
  desc = '',
  footerLeft = '',
  footerRight = '',
  extraClass = ''
}) {
  const iconSvg = getCategorySvgIcon(category, seedKey || title, 34);
  const bodyHtml = formatCardDescHtml(desc);

  return `
    <div class="collectible-card cat-${category} ${extraClass}">
      <div class="collectible-top-bar">
        <span class="collectible-code">${code || category}</span>
        ${badge ? `<span class="collectible-badge">${badge}</span>` : ''}
      </div>
      <div class="collectible-crest-window">
        <div class="collectible-crest-ring">${iconSvg}</div>
      </div>
      <div class="collectible-title" title="${title}">${title}</div>
      <div class="collectible-desc">${bodyHtml}</div>
      ${(footerLeft || footerRight) ? `<div class="collectible-footer"><span>${footerLeft}</span><span>${footerRight}</span></div>` : ''}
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
