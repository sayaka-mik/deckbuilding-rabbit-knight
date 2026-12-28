import { getCategorySvgIcon, getUiSvgIcon } from './iconLibrary.js';
import { AssetResolver } from './assetResolver.js';
import { getCardDisplaySummary } from './cardSummary.js';

/**
 * ============================================================================
 * Card & Collectible Visual Renderer (src/ui/cardRenderer.js)
 * - 3단계: 다크 판타지 모따기 + 일러스트 중심 2단 하이브리드 카드 UI
 * - 전투 손패(handIndex !== null): 코스트 모따기 배지 + 카드명 + ~60% 대형 아트워크 슬롯
 *   (이미지 우선 → 58px 다크 판타지 SVG 문장 폴백) + 플로팅 수치 배지 + 하단 1~2줄 요약
 * - 포커스 프리뷰 / 보상 / 더미 모달 / 도감(handIndex === null 또는 forceFullDesc):
 *   CardDB 원문 설명 전체를 고대비로 표시 (CardDB 무수정)
 * - AssetResolver.resolveCardFrame(type) 연동: assets/frames/{type}.webp|png 등록 시
 *   CSS 테두리 대신 외부 프레임 이미지 레이어로 자동 전환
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
 * 실물 플레이 카드 HTML 생성기 (전투 손패 · 확대 프리뷰 · 사용 썸네일 · 카드 보상 · 더미 모달 · 도감 공용)
 */
export function renderGameCardHtml(card, options = {}) {
  const {
    effCost = card.cost,
    effHits = card.hits || 0,
    descHtml = null,
    compactSummary = null,
    forceFullDesc = false,
    revengePreviewDmg = null,
    isStory1_2 = false,
    svgSize = null,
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

  const isHandCard = handIndex !== null && !forceFullDesc;
  const useSummary = compactSummary !== null ? Boolean(compactSummary) : isHandCard;

  // [013 복수] appUI가 넘긴 dynamicDesc에서 런타임 예상 딜 수치를 안전하게 추출
  let resolvedRevengeDmg = revengePreviewDmg;
  if (resolvedRevengeDmg === null && card.id === '013' && typeof descHtml === 'string') {
    const m = descHtml.match(/예상\s*(\d+)딜/);
    if (m) resolvedRevengeDmg = Number(m[1]);
  }
  const detectedStory1_2 = isStory1_2 || (typeof descHtml === 'string' && descHtml.includes('겁먹은 아이'));

  const visualType = card.isToken ? 'TOKEN' : (card.type === 'ATTACK' ? 'ATTACK' : 'MAGIC');
  const frameKey = card.isToken ? 'token' : (card.type === 'ATTACK' ? 'attack' : 'magic');
  const frameMeta = AssetResolver.resolveCardFrame(frameKey);
  const frameOverlayHtml = frameMeta.hasFrameImage
    ? AssetResolver.renderCardFrameOverlayHtml(frameKey)
    : '';

  const resolvedSvgSize = svgSize || (useSummary ? 58 : 50);
  const artworkSlotHtml = AssetResolver.renderCardArtworkSlotHtml(card, { svgSize: resolvedSvgSize });
  const summary = getCardDisplaySummary(card, {
    effHits,
    revengePreviewDmg: resolvedRevengeDmg,
    isStory1_2: detectedStory1_2
  });

  const typeShortLabel = card.isToken
    ? '특수'
    : (card.type === 'ATTACK' ? (effHits > 1 ? `공격·${effHits}타` : '공격') : '마법');
  const typeFullLabel = card.isToken
    ? 'SPECIAL'
    : `${card.type === 'ATTACK' ? '공격' : '마법'}${effHits > 0 ? ` · ${effHits}타` : ''}`;

  const statBadgeIconSvg = getUiSvgIcon(summary.badgeIcon || (card.type === 'ATTACK' ? 'sword' : 'sparkle'), 12, 'card-stat-svg');

  const costReduced = effCost < card.cost;
  const costGemCls = isUnaffordable
    ? 'cost-unaffordable'
    : (costReduced ? 'cost-reduced' : '');

  const stateClasses = [
    'game-card',
    `type-${visualType}`,
    useSummary ? 'mode-summary' : 'mode-full',
    frameMeta.hasFrameImage ? 'has-image-frame' : '',
    isPlayable ? 'is-playable' : 'is-unplayable',
    isSelected ? 'selected' : '',
    extraClass
  ].filter(Boolean).join(' ');

  const dataAttrs = handIndex !== null
    ? `data-hand-idx="${handIndex}" data-playable="${isPlayable ? '1' : '0'}" data-card-type="${card.type}" data-card-id="${card.id}" data-eff-cost="${effCost}" data-eff-hits="${effHits}"`
    : `data-card-id="${card.id}" data-card-type="${card.type}" data-eff-cost="${effCost}" data-eff-hits="${effHits}"`;

  const opacityStyle = isLocked ? 'opacity:0.55;' : '';
  const bodyHtml = useSummary
    ? formatCardDescHtml(summary.shortDesc)
    : (descHtml !== null ? descHtml : formatCardDescHtml(card.desc));

  const footerHtml = (!useSummary && (footerLeft || footerRight))
    ? `<div class="card-footer-meta"><span>${footerLeft}</span><span>${footerRight}</span></div>`
    : (useSummary && footerLeft
      ? `<div class="card-footer-meta is-hand-footer"><span class="card-key-hint">${footerLeft}</span>${footerRight ? `<span class="card-cast-hint">${footerRight}</span>` : ''}</div>`
      : '');

  return `
    <div class="${stateClasses}" ${dataAttrs} style="${fanStyle}${opacityStyle}">
      ${frameOverlayHtml}
      <div class="card-cost-gem ${costGemCls}"><span>${effCost}</span></div>
      <div class="card-header-ribbon">
        <span class="card-title-text" title="${card.name}">${card.name}</span>
      </div>
      <div class="card-art-window">
        <div class="card-art-backdrop" aria-hidden="true"></div>
        ${artworkSlotHtml}
        <span class="card-type-pill">${useSummary ? typeShortLabel : typeFullLabel}</span>
        <span class="card-stat-float">${statBadgeIconSvg}<span class="card-stat-num">${summary.statText}</span></span>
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
  const iconSvg = getCategorySvgIcon(category, seedKey || title, 36);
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
 * 적의 다음 행동 텍스트를 다크 판타지 SVG 아이콘 + 핵심 수치로 파싱
 */
export function summarizeEnemyIntent(resolved, tierDamageBonus = 0) {
  if (!resolved || !resolved.action) {
    return {
      icon: '✨',
      iconKey: 'sparkle',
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
      iconKey: 'ban',
      value: '봉인됨',
      name: act.name,
      tone: 'intent-blocked',
      fullTitle: `적 행동 봉인 [${resolved.blocker.def.name}]`,
      fullDesc: `원래 행동 <b>${act.name}</b> (${intentText})이(가) [${resolved.blocker.def.name}] 효과로 취소됩니다.`
    };
  }

  const dmgMatch = intentText.match(/물리\s*(\d+)/);
  const hitMatch = intentText.match(/(\d+)\s*타|×\s*(\d+)|x\s*(\d+)/i);
  const armorMatch = intentText.match(/방어[도]?\s*\+?\s*(\d+)/);

  let icon = '✨';
  let iconKey = 'sparkle';
  let value = '특수';
  let tone = 'intent-magic';

  if (dmgMatch) {
    const dmg = Number(dmgMatch[1]);
    const hits = hitMatch ? Number(hitMatch[1] || hitMatch[2] || hitMatch[3]) : 1;
    icon = '⚔️';
    iconKey = 'sword';
    value = hits > 1 ? `${dmg}×${hits}` : `${dmg}`;
    tone = 'intent-attack';
  } else if (armorMatch) {
    icon = '🛡️';
    iconKey = 'shield';
    value = `+${armorMatch[1]}`;
    tone = 'intent-defend';
  } else if (/저주|출혈|착란|실명|난투|뇌진탕|디버프|오류/.test(intentText)) {
    icon = '☠️';
    iconKey = 'skull';
    value = '방해';
    tone = 'intent-magic';
  } else if (/회복|재생|버프|인내|도깨비|바바야가|강화/.test(intentText)) {
    icon = '✨';
    iconKey = 'sparkle';
    value = '강화';
    tone = 'intent-defend';
  }

  const prefix = (resolved.isFallback && resolved.blocker)
    ? `[${resolved.blocker.def.name}] 대체 행동: `
    : `다음 행동 예고: `;

  return {
    icon,
    iconKey,
    value,
    name: act.name,
    tone,
    fullTitle: `${prefix}${act.name}`,
    fullDesc: intentText
  };
}
