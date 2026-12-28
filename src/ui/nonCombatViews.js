import { getCategorySvgIcon, getUiSvgIcon } from './iconLibrary.js';
import { SFX } from '../audio/sfx.js';

/**
 * ============================================================================
 * NonCombatViews (8단계 — 비전투 화면 전용 UI 렌더링 독립 모듈)
 * - appUI.js 비대화를 방지하기 위해 아래 비전투 UI 구성 요소를 전담:
 *   1) 화면 테마 추론 (reward / nodes / dream / camp / lake / defeat / dream-retry / victory)
 *   2) 3A: 등반 실패 · 몽중몽 회귀 · 최고층 돌파 전용 결과 화면 (주인공 실루엣 + 여정 스탯 + 타임라인)
 *   3) 2A: 유물/특성 보상 · 초기 특성용 풀폭 가로형 성물 배너 카드 (1·2·3·4개 완벽 대칭)
 *   4) 갈림길 노드 포털 카드 (1개 보스 히어로 / 2~3개 가로 배너 / 4~6개 2열 그리드)
 *   5) 스토리 에피소드 목록 다크 판타지 모따기 배너 + 진척도 바
 * ============================================================================
 */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripLeadingEmoji(str) {
  return String(str || '')
    .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\u2600-\u27BF\s]+/u, '')
    .trim();
}

export const NonCombatViews = {
  /**
   * #screen-choice의 테마(data-choice-theme) 자동 판별
   */
  resolveChoiceTheme(headerTitle = '', options = {}) {
    if (options.theme) return options.theme;
    const layout = options.layout || '';
    const title = String(headerTitle || '');

    if (layout === 'run-result') {
      const v = options.resultMeta?.variant;
      if (v === 'victory') return 'victory';
      if (v === 'dream-retry') return 'dream-retry';
      return 'defeat';
    }
    if (layout === 'sanctuary') {
      return title.includes('호수') ? 'lake' : 'camp';
    }
    if (layout === 'nodes') {
      return title.includes('몽중몽') ? 'dream' : 'nodes';
    }
    if (layout === 'cards-showcase' || layout === 'cards-grid' || layout === 'showcase') {
      return 'reward';
    }
    if (title.includes('실패')) return 'defeat';
    if (title.includes('돌파') || title.includes('승리')) return 'victory';
    return 'reward';
  },

  /**
   * 갈림길 노드 포털 DOM 생성 (1개 보스 / 2~3개 가로 배너 / 4~6개 2열 그리드 모두 지원)
   */
  createNodePortalEl(item, nodeGlowMap = {}) {
    const el = document.createElement('div');
    el.className = `node-portal-card ${item.disabled ? 'is-disabled' : ''}`;
    el.dataset.nodeType = item.nodeType || 'NORMAL';
    el.style.borderColor = item.borderColor || 'var(--border-gold)';
    el.style.setProperty('--node-glow', nodeGlowMap[item.nodeType] || 'rgba(122,162,247,0.3)');

    const chevron = getUiSvgIcon('chevronRight', 16);
    el.innerHTML = `
      <div class="node-portal-icon">${getCategorySvgIcon(item.nodeType || 'NORMAL', '', 34)}</div>
      <div class="node-portal-copy">
        <div class="node-portal-head">
          <div class="node-portal-title" style="color:${item.borderColor || '#fff'};">${escapeHtml(item.title)}</div>
          <div class="node-portal-badge" style="color:${item.borderColor || '#fff'};">${escapeHtml(item.badge || '')}</div>
        </div>
        <div class="node-portal-desc">${escapeHtml(item.desc)}</div>
      </div>
      <span class="node-portal-arrow" aria-hidden="true">${chevron}</span>
    `;
    return el;
  },

  /**
   * 2A: 유물·특성 보상 & 초기 특성용 풀폭 가로형 다크 판타지 성물 배너
   * - 1·2·3·4개 어떤 개수에서도 스크롤·역삼각 공백 없이 100% 대칭 및 전문 가독성 확보
   */
  createRelicTraitBannerEl(item) {
    const isRelic = item.kind === 'RELIC';
    const el = document.createElement('div');
    el.className = `relic-trait-banner ${isRelic ? 'is-relic' : 'is-trait'} ${item.disabled ? 'is-disabled' : 'clickable'}`;

    const svgIcon = getCategorySvgIcon(item.kind, `${item.kind}_${item.id || item.title}`, 34);
    const chevron = getUiSvgIcon('chevronRight', 16);
    const codeLabel = escapeHtml(item.badge || (isRelic ? '유물' : '특성'));
    const kindLabel = isRelic ? '유물' : '특성';

    el.innerHTML = `
      <div class="rt-emblem-box">
        ${svgIcon}
      </div>
      <div class="rt-copy">
        <div class="rt-meta-row">
          <span class="rt-code">${codeLabel}</span>
          <span class="rt-kind-pill">${kindLabel}</span>
        </div>
        <div class="rt-title">${escapeHtml(item.title)}</div>
        <div class="rt-desc">${escapeHtml(item.desc)}</div>
      </div>
      <span class="rt-arrow" aria-hidden="true">${chevron}</span>
    `;
    return el;
  },

  /**
   * 일반 폴백 선택 카드도 다크 판타지 모따기 스타일로 렌더링 (레거시 둥근 박스 차단)
   */
  createChoiceActionCardEl(item, isPrimary = false) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `choice-action-banner ${isPrimary ? 'is-primary' : ''} ${item.disabled ? 'is-disabled' : ''}`;
    if (item.borderColor) {
      el.style.setProperty('--cta-accent', item.borderColor);
    }
    const cleanTitle = stripLeadingEmoji(item.title);
    const iconName = item.iconName || (cleanTitle.includes('타이틀') || cleanTitle.includes('로비') ? 'home' : 'sword');
    el.innerHTML = `
      <span class="choice-action-ico">${getUiSvgIcon(iconName, 18)}</span>
      <span class="choice-action-copy">
        <strong class="choice-action-title">${escapeHtml(cleanTitle || item.title)}</strong>
        ${item.desc ? `<span class="choice-action-desc">${escapeHtml(item.desc)}</span>` : ''}
      </span>
      <span class="choice-action-arrow" aria-hidden="true">${getUiSvgIcon('chevronRight', 16)}</span>
    `;
    return el;
  },

  /**
   * 3A: 등반 실패 / 몽중몽 체크포인트 회귀 / 50층 돌파 전용 결과 화면 렌더링
   * - 주인공 4상태 실루엣(knight/hit.webp · standing.webp) + 여정 스탯 4칸 + 여정 타임라인 + 모따기 CTA
   */
  renderRunResultView(containerEl, { headerTitle = '', subtitle = '', items = [], resultMeta = {} } = {}) {
    const variant = resultMeta.variant || 'defeat';
    const isVictory = variant === 'victory';
    const isDreamRetry = variant === 'dream-retry';

    const portraitSrc = isVictory
      ? './assets/player/knight/standing.webp'
      : './assets/player/knight/hit.webp';

    const eyebrow = isVictory
      ? 'CHIVALRY COMPLETE'
      : (isDreamRetry ? 'DREAM CHECKPOINT RESTORED' : 'CHIVALRY FALLEN');
    const displayTitle = stripLeadingEmoji(headerTitle) || (isVictory ? '최고층 돌파 완료' : '기사도 등반 실패');
    const causeText = resultMeta.deathCause || subtitle || '';

    const floorLabel = resultMeta.isDream
      ? `${resultMeta.floor || 51}F (★${resultMeta.dreamStars || 0})`
      : `${resultMeta.floor || 1}F / ${resultMeta.maxFloor || 50}F`;
    const deckLabel = `${resultMeta.deckCount ?? 12}장`;
    const passiveLabel = `유물 ${resultMeta.relicCount ?? 0} · 특성 ${resultMeta.traitCount ?? 0}`;
    const runLog = Array.isArray(resultMeta.runLog) ? resultMeta.runLog : [];
    const winCount = runLog.filter((entry) => entry.includes('(승') || entry.includes('(평화')).length;
    const battleStatLabel = `${winCount}승 · 피격 ${resultMeta.hitTakenCount ?? 0}회`;

    const logItemsHtml = runLog.length > 0
      ? [...runLog].reverse().map((entry, idx) => {
          const isDefeatEntry = entry.includes('(패');
          const isPeaceEntry = entry.includes('(평화');
          const tagCls = isDefeatEntry ? 'is-defeat' : (isPeaceEntry ? 'is-peace' : 'is-win');
          const tagText = isDefeatEntry ? '패배' : (isPeaceEntry ? '평화' : '승리');
          return `
            <div class="run-log-row ${tagCls}">
              <span class="run-log-idx">#${runLog.length - idx}</span>
              <span class="run-log-text">${escapeHtml(entry)}</span>
              <span class="run-log-badge">${tagText}</span>
            </div>
          `;
        }).join('')
      : '<div class="run-log-empty">기록된 전투 여정이 없습니다.</div>';

    const root = document.createElement('div');
    root.className = `run-result-shell is-${variant}`;
    root.innerHTML = `
      <div class="run-result-hero">
        <div class="run-result-silhouette" aria-hidden="true">
          <img class="run-result-portrait" src="${portraitSrc}" alt="" loading="eager" decoding="sync">
          <div class="run-result-portrait-fade"></div>
        </div>
        <div class="run-result-hero-content">
          <div class="run-result-eyebrow">${eyebrow}</div>
          <div class="choice-ornament is-compact" aria-hidden="true"><span></span><i></i><span></span></div>
          <h2 class="run-result-title">${escapeHtml(displayTitle)}</h2>
          <div class="run-result-cause-box">
            <span class="run-result-cause-label">${isVictory ? '돌파 요약' : (isDreamRetry ? '회귀 사유' : '사망 원인')}</span>
            <p class="run-result-cause-text">${escapeHtml(causeText)}</p>
          </div>
        </div>
      </div>

      <div class="run-result-stats-grid">
        <div class="run-stat-tile">
          <span class="run-stat-label">도달 층수</span>
          <strong class="run-stat-val">${escapeHtml(floorLabel)}</strong>
        </div>
        <div class="run-stat-tile">
          <span class="run-stat-label">최종 덱</span>
          <strong class="run-stat-val">${escapeHtml(deckLabel)}</strong>
        </div>
        <div class="run-stat-tile">
          <span class="run-stat-label">보유 축복</span>
          <strong class="run-stat-val">${escapeHtml(passiveLabel)}</strong>
        </div>
        <div class="run-stat-tile">
          <span class="run-stat-label">전투 기록</span>
          <strong class="run-stat-val">${escapeHtml(battleStatLabel)}</strong>
        </div>
      </div>

      <div class="run-result-timeline-box">
        <div class="run-timeline-header">
          <span>${getUiSvgIcon('log', 12)} 여정 타임라인</span>
          <span class="run-timeline-count">${runLog.length}건 기록</span>
        </div>
        <div class="run-timeline-scroll">${logItemsHtml}</div>
      </div>

      <div class="run-result-actions"></div>
    `;

    const actionsHost = root.querySelector('.run-result-actions');
    items.forEach((item, idx) => {
      const btn = this.createChoiceActionCardEl(item, idx === 0);
      if (!item.disabled && item.onClick) {
        btn.onclick = (e) => {
          SFX.click();
          item.onClick(e, btn);
        };
      }
      actionsHost.appendChild(btn);
    });

    containerEl.appendChild(root);
  },

  /**
   * 스토리 에피소드 목록 다크 판타지 모따기 배너 + 진척도 바 렌더링
   */
  renderStoryChapterList(listEl, summaryEl, chapters = [], isChapterClearedFn = () => false) {
    let clearCount = 0;
    const chevron = getUiSvgIcon('chevronRight', 16);

    const cardsHtml = chapters.map((ch, idx) => {
      const isCleared = Boolean(isChapterClearedFn(ch));
      if (isCleared) clearCount += 1;

      const numTag = `CH. ${String(idx + 1).padStart(2, '0')}`;
      const synergyMatch = String(ch.title || '').match(/\[([^\]]+)\]/);
      const cleanTitle = String(ch.title || '').replace(/\s*\[[^\]]+\]\s*/g, '').trim();
      const subText = synergyMatch
        ? `${synergyMatch[1]} · 스토리 전투 시너지 에피소드`
        : '토끼기사의 이야기 & 카드 시너지 체험 에피소드';

      return `
        <button type="button" class="story-chapter-banner ${isCleared ? 'is-cleared' : ''}" onclick="StorySequencer.startChapter('${ch.id}')">
          <span class="story-ch-index">${numTag}</span>
          <span class="story-ch-copy">
            <strong class="story-ch-title">${escapeHtml(cleanTitle)}</strong>
            <span class="story-ch-sub">${escapeHtml(subText)}</span>
          </span>
          <span class="story-ch-status">${isCleared ? 'CLEAR' : 'PLAY'}</span>
          <span class="story-ch-arrow" aria-hidden="true">${chevron}</span>
        </button>
      `;
    }).join('');

    if (listEl) {
      listEl.innerHTML = cardsHtml;
    }

    if (summaryEl) {
      const pct = chapters.length ? Math.round((clearCount / chapters.length) * 100) : 0;
      summaryEl.innerHTML = `
        <div class="story-progress-head">
          <span>스토리 진척도</span>
          <strong>${clearCount} / ${chapters.length} 완료 (${pct}%)</strong>
        </div>
        <div class="story-progress-track">
          <div class="story-progress-fill" style="width:${pct}%"></div>
        </div>
      `;
    }

    return clearCount;
  }
};
