import { SaveLedger } from '../core/saveLedger.js';
import { SaveManager } from '../core/saveManager.js';
import { ViewportManager } from '../core/viewportManager.js';
import { CombatEngine } from '../core/combatEngine.js';
import { CombatEvents } from '../core/combatEvents.js';
import { SFX } from '../audio/sfx.js';
import { getAssetUrl, getCharacterVisual } from '../config/assets.js';
import { STATUS_CATEGORY } from '../data/constants.js';
import { PatchNotesDB } from '../data/patchNotes.js';
import { RelicDB } from '../data/relics.js';
import { TraitDB } from '../data/traits.js';
import { StatusDB, StatusMeta } from '../data/statuses.js';
import { CardDB } from '../data/cards.js';
import { EnemyDB, EnemyMeta, DREAM_BOSS_ORDER } from '../data/enemies.js';
import { StoryDB } from '../data/story.js';
import { RogueManager } from '../game/rogueManager.js';
import { StorySequencer } from '../game/storySequencer.js';
import { renderGameCardHtml, summarizeEnemyIntent } from './cardRenderer.js';
import { LobbyBackdrop } from './lobbyBackdrop.js';

/**
 * ============================================================================
 * AppUI (StS + HSR + Pokémon 스타일 가로 UI/UX 컨트롤러)
 * - 자동 저장 + 포켓몬식 3슬롯 세이브
 * - 상단 거대 로그 박스 폐기 -> 자동 템포 재생(1x/2x/스킵) + 시네마틱 스킬 토스트 + 기록 모달
 * - 부채꼴 실물 카드 손패 + 드래그 앤 드롭 타겟팅 화살표 + 더블탭 + 키보드 단축키
 * - Slay the Spire식 적 머리 위 인텐트 배지 + 원형 활력 오브 + 덱/묘지 파일 위젯 + 상단 패시브 바
 * ============================================================================
 */
export const AppUI = {
  engine: null,
  lobbyBackdrop: null,
  mode: 'LOBBY',          // 'LOBBY' | 'STORY' | 'ROGUE_HUB' | 'ROGUE_COMBAT'
  selectedCardIdx: null,  // 선택 중인 손패 인덱스
  lastIntentInfo: null,   // 적 머리 위 인텐트 클릭 시 팝업용 상세 정보

  // --- [자동 템포 연출 큐 상태] ---
  logViewMode: 'STEP',
  presentationQueue: [],
  pendingFxList: [],
  pendingFloatingTexts: [],
  postQueueActions: [],
  battleSpeed: 1,         // 1 (보통 340ms) | 2 (빠름 150ms) — 클릭 노가다 없이 자동 진행!
  autoLogTimer: null,
  bannerHideTimer: null,
  toastTimer: null,

  // --- [카드 드래그 앤 드롭 상태] ---
  dragState: null,

  // ==========================================================================
  // [A] 초기화 · 자동 저장 복원 · 오디오 · 키보드 단축키
  // ==========================================================================
  init() {
    // 1) 사용자 환경설정 및 자동 저장 복원
    const prefs = SaveManager.loadPrefs();
    this.battleSpeed = prefs.battleSpeed === 2 ? 2 : 1;
    SFX.setEnabled(prefs.sfxEnabled !== false);
    SaveManager.loadAutoSave();

    // 2) 전투 엔진 초기화 및 콜백 연결
    this.engine = new CombatEngine();
    this.engine.onFxCallback = (boxId, fxClass) => {
      this.pendingFxList.push({ boxId, fxClass });
    };
    this.engine.onFloatingTextCallback = (boxId, text, colorClass) => {
      this.pendingFloatingTexts.push({ boxId, text, colorClass });
    };
    this.engine.onLogCallback = (msg, cls) => {
      this.enqueueLogStep(msg, cls);
    };
    this.engine.onRenderCallback = () => {
      if (this.presentationQueue.length === 0) {
        this.renderStageActors();
      }
    };

    StorySequencer.init(this.engine);

    // 3) 로비 메인 로고 & 라이브 별빛 배경 시작
    const logoUrl = getAssetUrl('메인 로고');
    const logoSlot = document.getElementById('main-logo-slot');
    if (logoSlot && logoUrl) {
      logoSlot.style.backgroundImage = `url('${logoUrl}')`;
      logoSlot.innerHTML = '';
    }

    this.lobbyBackdrop = new LobbyBackdrop(
      document.getElementById('lobby-bg-canvas'),
      document.getElementById('screen-start')
    );
    this.lobbyBackdrop.start();

    this.syncAudioAndSpeedButtons();
    ViewportManager.init({
      appEl: document.getElementById('app'),
      onToast: (msg) => this.showToast(msg),
      onStateChange: (vpState) => this.syncViewportButtons(vpState)
    });
    this.refreshSaveTextarea();
    this._bindGlobalControls();
  },

  syncViewportButtons(vpState) {
    const isFs = Boolean(vpState?.isFullscreen);
    const fsLabel = isFs ? '🗗 창모드' : '⛶ 전체화면';
    const fsShort = isFs ? '🗗' : '⛶';

    ['btn-fullscreen-lobby', 'btn-menu-fullscreen'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = fsLabel;
        el.classList.toggle('active', isFs);
      }
    });
    const combatFs = document.getElementById('btn-fullscreen-combat');
    if (combatFs) {
      combatFs.textContent = fsShort;
      combatFs.title = fsLabel;
      combatFs.classList.toggle('active', isFs);
    }

    const aspectLabel = vpState?.aspectLabel || ViewportManager.getAspectLabel();
    ['btn-aspect-lobby', 'btn-menu-aspect'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = aspectLabel;
        el.classList.toggle('active', ViewportManager.aspectMode === 'FIT');
      }
    });
  },

  toggleFullscreen() {
    SFX.click();
    ViewportManager.toggleFullscreen();
  },

  cycleAspectMode() {
    SFX.click();
    ViewportManager.cycleAspectMode();
  },

  dismissPortraitHint() {
    SFX.click();
    document.body.classList.add('portrait-hint-dismissed');
  },

  _bindGlobalControls() {
    // 손패 포인터 드래그 / 클릭 통합 리스너 (이벤트 위임)
    const handGrid = document.getElementById('hand-grid');
    if (handGrid) {
      handGrid.addEventListener('pointerdown', (e) => this._onHandPointerDown(e));
    }
    window.addEventListener('pointermove', (e) => this._onHandPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onHandPointerUp(e));
    window.addEventListener('pointercancel', () => this._cancelCardDrag());

    // PC 키보드 단축키 (1~9 카드 선택/실행, E/Space 턴 종료, Esc 취소)
    window.addEventListener('keydown', (e) => {
      if (e.target && ['TEXTAREA', 'INPUT'].includes(e.target.tagName)) return;
      if (document.querySelector('.modal-overlay.open')) {
        if (e.key === 'Escape') {
          this.toggleModal('modal-menu', false);
          this.toggleModal('modal-info', false);
        }
        return;
      }

      const combatActive = document.getElementById('screen-combat')?.classList.contains('active');
      if (!combatActive) return;

      if (e.key === 'Escape') {
        this.selectedCardIdx = null;
        this.renderStageActors();
        return;
      }
      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (this.engine.player.hand[idx]) {
          this.selectCard(idx, true);
        }
        return;
      }
      if (e.key === 'e' || e.key === 'E' || e.key === ' ') {
        const vnVisible = !document.getElementById('combat-vn-overlay')?.classList.contains('hidden');
        if (vnVisible) {
          e.preventDefault();
          StorySequencer.onUserClickDialogue();
        } else if (this.presentationQueue.length > 0) {
          e.preventDefault();
          this.advanceLogStep();
        } else if (this.mode === 'ROGUE_COMBAT' && !this.engine.combatEnded) {
          e.preventDefault();
          this.onClickEndTurn();
        }
      }
    });
  },

  showToast(message) {
    const el = document.getElementById('ui-toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
  },

  syncAudioAndSpeedButtons() {
    const speedLabel = `⏩ ${this.battleSpeed}x`;
    const speedBtn = document.getElementById('btn-speed-toggle');
    if (speedBtn) {
      speedBtn.textContent = speedLabel;
      speedBtn.classList.toggle('active', this.battleSpeed === 2);
    }
    const menuSpeedBtn = document.getElementById('btn-menu-speed');
    if (menuSpeedBtn) {
      menuSpeedBtn.textContent = `⏩ 전투 속도: ${this.battleSpeed}x`;
      menuSpeedBtn.classList.toggle('active', this.battleSpeed === 2);
    }

    const sfxText = SFX.enabled ? '🔊 효과음: ON' : '🔇 효과음: OFF';
    ['btn-sfx-toggle', 'btn-menu-sfx'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.textContent = sfxText;
        btn.classList.toggle('active', SFX.enabled);
      }
    });
  },

  toggleSfx() {
    SFX.setEnabled(!SFX.enabled);
    SaveManager.savePrefs({ sfxEnabled: SFX.enabled });
    this.syncAudioAndSpeedButtons();
    if (SFX.enabled) SFX.click();
  },

  toggleBattleSpeed() {
    this.battleSpeed = this.battleSpeed === 1 ? 2 : 1;
    SaveManager.savePrefs({ battleSpeed: this.battleSpeed });
    this.syncAudioAndSpeedButtons();
    SFX.click();
    this.showToast(`전투 연출 속도: ${this.battleSpeed}x`);
  },

  // 기존 호환용 별칭
  toggleAutoLogPlay() {
    this.toggleBattleSpeed();
  },

  toggleBgm() {
    const audio = document.getElementById('bgm-audio');
    const btn = document.getElementById('btn-bgm-toggle');
    if (!audio || !btn) return;

    if (audio.paused) {
      audio.play().then(() => {
        btn.textContent = '🎵 BGM: ON';
        btn.classList.add('active');
      }).catch(() => {
        this.openInfo('🔇 재생 실패', '<code>rabbitknight.mp3</code> 파일을 찾을 수 없거나 브라우저에서 차단되었습니다.');
      });
    } else {
      audio.pause();
      btn.textContent = '🔇 BGM: OFF';
      btn.classList.remove('active');
    }
  },

  // 전투 화면 빈 곳 클릭 처리
  handleCombatScreenClick(event) {
    if (event.target.closest('button, .s-tag, .passive-icon-chip, .game-card, .enemy-intent-pill')) return;

    const vnOverlay = document.getElementById('combat-vn-overlay');
    if (vnOverlay && !vnOverlay.classList.contains('hidden')) {
      SFX.click();
      StorySequencer.onUserClickDialogue();
      return;
    }

    // 재생 중인 연출이 있으면 클릭 한 번으로 즉시 다음 프레임 가속
    if (this.presentationQueue.length > 0) {
      this.advanceLogStep();
      return;
    }

    // 카드가 선택된 상태에서 적/전투 무대를 클릭하면 즉시 발동! (Slay the Spire 편의성)
    if (this.selectedCardIdx !== null && event.target.closest('.combat-arena')) {
      this.executeSelectedCard();
      return;
    }

    if (this.selectedCardIdx !== null) {
      this.selectedCardIdx = null;
      this.renderStageActors();
    }
  },

  go(screenId) {
    const prevCombat = document.getElementById('screen-combat')?.classList.contains('active');
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    const target = document.getElementById(screenId);
    if (target) target.classList.add('active');

    if (prevCombat && screenId !== 'screen-combat') {
      this._cancelCardDrag();
      CombatEvents.emit('stage:exit', {});
    }
    if (this.lobbyBackdrop) {
      this.lobbyBackdrop.setActive(screenId === 'screen-start');
    }
    if (screenId === 'screen-start' || screenId === 'screen-save' || screenId === 'screen-story-list') {
      this.refreshSaveTextarea();
    }
    if (screenId === 'screen-save') {
      this.renderSaveSlots();
    }
    if (screenId === 'screen-choice') {
      this.renderChoiceTopBar();
    }
  },

  returnToLobby() {
    SFX.click();
    StorySequencer.clearTimers();
    this.clearAutoLogTimer();
    if (this.mode === 'ROGUE_COMBAT' || this.mode === 'ROGUE_HUB') {
      RogueManager.syncToSaveLedger();
    } else {
      SaveManager.autoSave();
    }
    this.mode = 'LOBBY';
    this.selectedCardIdx = null;
    this.go('screen-start');
  },

  // ==========================================================================
  // [B] 세이브 슬롯(포켓몬 스타일 3슬롯 + 자동저장) · 모달 · 도감 · 패치노트
  // ==========================================================================
  renderSaveSlots() {
    const autoEl = document.getElementById('autosave-card');
    const gridEl = document.getElementById('save-slots-grid');
    if (!autoEl || !gridEl) return;

    const fmtTime = (ts) => {
      if (!ts) return '-';
      const d = new Date(ts);
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const autoMeta = SaveManager.getAutoSaveMeta();
    if (autoMeta?.summary) {
      const s = autoMeta.summary;
      const runInfo = s.active
        ? `${s.floor}층 · HP ${s.hp}/${s.maxHp} · 덱 ${s.deckCount}장 · 유물 ${s.relicCount} · 특성 ${s.traitCount}${s.dreamUnlocked ? ` · ⭐${s.dreamStars}` : ''}`
        : `진행 중인 기사도 없음 · 스토리 클리어 ${s.storyClears}/${StoryDB.length}`;
      autoEl.innerHTML = `
        <div>
          <div style="font-weight:900; color:var(--fx-green); font-size:13.5px;">✨ 자동 저장 활성화됨</div>
          <div style="font-size:12px; color:var(--text-main); margin-top:3px;">${runInfo}</div>
          <div style="font-size:11px; color:var(--text-sub); margin-top:2px;">최근 자동 저장: ${fmtTime(autoMeta.savedAt)}</div>
        </div>
        <button class="pill-btn active" onclick="AppUI.quickAutoSaveNow()">💾 지금 즉시 저장</button>
      `;
    } else {
      autoEl.innerHTML = `
        <div>
          <div style="font-weight:900; color:var(--fx-green); font-size:13.5px;">✨ 자동 저장 대기 중</div>
          <div style="font-size:12px; color:var(--text-sub); margin-top:3px;">모험을 시작하면 모든 층 이동과 보상 선택이 브라우저에 자동 저장됩니다.</div>
        </div>
        <button class="pill-btn" onclick="AppUI.quickAutoSaveNow()">💾 현재 상태 기록</button>
      `;
    }

    const slots = SaveManager.getSlots();
    gridEl.innerHTML = slots.map((slot, idx) => {
      if (!slot) {
        return `
          <div class="save-slot-card">
            <div class="save-slot-header">
              <strong style="color:var(--text-sub); font-size:14px;">슬롯 ${idx + 1} · 비어 있음</strong>
              <span style="font-size:11px; color:var(--text-dim);">EMPTY</span>
            </div>
            <div style="font-size:12px; color:var(--text-sub); line-height:1.5;">
              현재 진행 중인 기사도·스토리 상태를 이 슬롯에 스냅샷으로 보관할 수 있습니다.
            </div>
            <div class="save-slot-actions">
              <button class="primary" onclick="AppUI.saveToSlot(${idx})">💾 현재 상태 저장</button>
            </div>
          </div>
        `;
      }

      const s = slot.summary || {};
      const titleText = s.active
        ? (s.dreamUnlocked ? `🌙 몽중몽 ${s.floor}층 (⭐${s.dreamStars})` : `⚔️ 기사도 ${s.floor}층`)
        : `📖 스토리 기록 (${s.storyClears || 0}/${StoryDB.length})`;

      return `
        <div class="save-slot-card occupied">
          <div class="save-slot-header">
            <strong style="color:var(--fx-yellow); font-size:14px;">슬롯 ${idx + 1} · ${titleText}</strong>
            <span style="font-size:10.5px; color:var(--text-sub);">${fmtTime(slot.savedAt)}</span>
          </div>
          <div class="save-slot-stats">
            <span class="save-stat-chip">❤️ HP ${s.hp}/${s.maxHp}</span>
            <span class="save-stat-chip">🃏 덱 ${s.deckCount}장</span>
            <span class="save-stat-chip">🏺 유물 ${s.relicCount}</span>
            <span class="save-stat-chip">🧬 특성 ${s.traitCount}</span>
          </div>
          <div class="save-slot-actions">
            <button class="primary" onclick="AppUI.loadFromSlot(${idx})">📂 불러오기</button>
            <button onclick="AppUI.saveToSlot(${idx})">💾 덮어쓰기</button>
            <button onclick="AppUI.deleteSlot(${idx})" style="flex:0.55; color:var(--fx-red);">🗑️</button>
          </div>
        </div>
      `;
    }).join('');
  },

  quickAutoSaveNow() {
    if (this.mode === 'ROGUE_COMBAT' || this.mode === 'ROGUE_HUB') {
      RogueManager.syncToSaveLedger();
    } else {
      SaveManager.autoSave();
    }
    SFX.click();
    this.renderSaveSlots();
    this.showToast('💾 현재 상태가 자동 저장되었습니다.');
  },

  saveToSlot(slotIdx) {
    if (this.mode === 'ROGUE_COMBAT' || this.mode === 'ROGUE_HUB') {
      RogueManager.syncToSaveLedger();
    }
    SaveManager.saveToSlot(slotIdx);
    SFX.click();
    this.renderSaveSlots();
    this.refreshSaveTextarea();
    this.showToast(`💾 슬롯 ${slotIdx + 1}에 모험 기록을 저장했습니다.`);
  },

  loadFromSlot(slotIdx) {
    if (!SaveManager.loadFromSlot(slotIdx)) return;
    RogueManager.loadFromSaveLedger();
    SFX.heal();
    this.refreshSaveTextarea();
    this.renderSaveSlots();
    this.showToast(`📂 슬롯 ${slotIdx + 1} 기록을 불러왔습니다.`);
  },

  deleteSlot(slotIdx) {
    SaveManager.deleteSlot(slotIdx);
    SFX.click();
    this.renderSaveSlots();
    this.showToast(`🗑️ 슬롯 ${slotIdx + 1} 기록을 비웠습니다.`);
  },

  toggleModal(id, show) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('open', show);
  },

  openInfo(title, descHtml) {
    document.getElementById('info-title').textContent = title;
    document.getElementById('info-desc').innerHTML = descHtml;
    this.toggleModal('modal-info', true);
  },

  openStatusInfo(statusId, stacks, accumulated) {
    const def = StatusDB[statusId];
    const meta = StatusMeta[statusId] || { icon: '📌', desc: '상태 효과' };
    const accText = accumulated > 0 ? `<br><br><span style="color:var(--fx-yellow);">현재 누적 수치: ${accumulated}</span>` : '';
    this.openInfo(`${meta.icon} ${def.name} (스택: ${stacks})`, `${meta.desc}${accText}`);
  },

  openEnemyIntentDetail(event) {
    if (event) event.stopPropagation();
    if (!this.lastIntentInfo) return;
    SFX.click();
    this.openInfo(this.lastIntentInfo.fullTitle, this.lastIntentInfo.fullDesc);
  },

  openFullLogModal() {
    SFX.click();
    const logHtml = document.getElementById('log-box').innerHTML;
    this.openInfo('📜 전투 로그 기록', logHtml || '<div style="color:var(--text-sub);">기록된 전투 로그가 없습니다.</div>');
  },

  openTacticalMenu() {
    SFX.click();
    const isRogue = (this.mode === 'ROGUE_COMBAT' || this.mode === 'ROGUE_HUB');
    const floorText = isRogue
      ? (RogueManager.isDreamMode()
          ? `${RogueManager.state.floor}층 (별빛회수 · ⭐${RogueManager.state.dreamStars})`
          : `${RogueManager.state.floor}층 (상한 ${RogueManager.getMaxFloor()}층)`)
      : '스토리 스테이지';
    const hitCount = this.mode === 'ROGUE_HUB' ? RogueManager.state.hitTakenCount : this.engine.player.runTrackers.hitTakenCount;

    const traitIds = isRogue ? RogueManager.state.traits : this.engine.player.traits.map(t => t.id);
    const relicIds = isRogue ? RogueManager.state.relics : this.engine.player.relics.map(r => r.id);

    const traitTags = traitIds.map(tid => {
      const t = TraitDB[tid];
      return `<span class="s-tag buff" onclick="AppUI.openInfo('🧬 특성: ${t.name}', '${t.desc}')">🧬 ${t.name}</span>`;
    }).join(' ') || '<span style="color:var(--text-sub);">없음</span>';

    const relicTags = relicIds.map(rid => {
      const r = RelicDB[rid];
      return `<span class="s-tag context" onclick="AppUI.openInfo('🏺 유물: ${r.name}', '${r.desc}')">🏺 ${r.name}</span>`;
    }).join(' ') || '<span style="color:var(--text-sub);">없음</span>';

    document.getElementById('menu-status-summary').innerHTML = `
      <div>🏰 진행 위치: <b>${floorText}</b> | 💥 누적 피격: <b>${hitCount}회</b></div>
      <div style="font-size:11px; color:var(--text-sub);">※ 특성·유물 배지를 누르면 상세 효과가 표시됩니다. (단축키: 숫자 1~9 카드 / E 턴 종료)</div>
      <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center;"><b>보유 특성:</b> ${traitTags}</div>
      <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center;"><b>보유 유물:</b> ${relicTags}</div>
    `;

    const pileBtns = document.getElementById('menu-pile-buttons');
    if (this.mode === 'ROGUE_HUB') {
      pileBtns.innerHTML = `
        <button style="flex:1;" onclick="AppUI.openPileViewer('MASTER')">🃏 현재 마스터 덱 (${RogueManager.state.deck.length}장)</button>
      `;
    } else {
      const p = this.engine.player;
      pileBtns.innerHTML = `
        <button style="flex:1;" onclick="AppUI.openPileViewer('DECK')">🃏 남은 덱 (${p.deck.length}장)</button>
        <button style="flex:1;" onclick="AppUI.openPileViewer('GRAVE')">🪦 묘지 (${p.graveyard.length}장)</button>
      `;
    }

    this.syncAudioAndSpeedButtons();
    this.toggleModal('modal-menu', true);
  },

  onActorBoxClick(event, side) {
    if (event.target.closest('.s-tag')) return;

    const vnOverlay = document.getElementById('combat-vn-overlay');
    if (vnOverlay && !vnOverlay.classList.contains('hidden')) return;
    if (this.presentationQueue.length > 0) return;

    // 카드가 선택된 상태에서 적을 클릭하면 즉시 그 카드를 발동!
    if (side === 'enemy' && this.selectedCardIdx !== null) {
      event.stopPropagation();
      this.executeSelectedCard();
      return;
    }

    event.stopPropagation();
    SFX.click();
    this.openActorDetailModal(side);
  },

  openActorDetailModal(side) {
    const ent = side === 'player' ? this.engine.player : this.engine.enemy;
    if (!ent) return;

    const renderGroup = (title, category, colorVar) => {
      const list = ent.statuses.filter(s =>
        StatusDB[s.id]?.category === category && (s.stacks > 0 || s.id === 'CTX_REINTERPRET')
      );
      if (list.length === 0) {
        return `
          <div style="margin-top:8px;">
            <div style="font-size:11.5px; font-weight:bold; color:${colorVar}; margin-bottom:4px;">${title} (0)</div>
            <div style="font-size:11px; color:var(--text-sub); padding-left:4px;">없음</div>
          </div>
        `;
      }
      const itemsHtml = list.map(s => {
        const def = StatusDB[s.id];
        const meta = StatusMeta[s.id] || { icon: '📌', desc: '설명 없음' };
        const accBadge = s.accumulated > 0
          ? ` <span style="color:var(--fx-yellow);">[누적: ${s.accumulated}]</span>`
          : '';
        return `
          <div style="background:var(--bg-card); border-left:3px solid ${colorVar}; border-radius:6px; padding:7px 10px; margin-bottom:5px;">
            <div style="font-weight:bold; color:${colorVar}; font-size:12px;">
              ${meta.icon} ${def.name} ×${s.stacks}${accBadge}
            </div>
            <div style="font-size:11px; color:#b8c2e6; line-height:1.4; margin-top:2px;">${meta.desc}</div>
          </div>
        `;
      }).join('');
      return `
        <div style="margin-top:8px;">
          <div style="font-size:11.5px; font-weight:bold; color:${colorVar}; margin-bottom:4px;">${title} (${list.length})</div>
          ${itemsHtml}
        </div>
      `;
    };

    const extraStat = side === 'player'
      ? `<span>⚡ 활력: <b>${ent.energy} / ${ent.maxEnergy}</b></span>`
      : (ent.tierDamageBonus > 0 ? `<span>⚔️ 티어 보너스: <b>+${ent.tierDamageBonus}</b></span>` : '');

    const html = `
      <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:8px; padding:10px 12px; display:flex; flex-wrap:wrap; gap:12px; font-size:12.5px;">
        <span>❤️ HP: <b style="color:var(--fx-red);">${ent.hp} / ${ent.maxHp}</b></span>
        <span>🛡️ 방어막: <b style="color:var(--fx-blue);">${ent.armor}</b></span>
        ${extraStat}
      </div>
      ${renderGroup('✨ 의념', STATUS_CATEGORY.CONTEXT, 'var(--fx-yellow)')}
      ${renderGroup('💠 버프', STATUS_CATEGORY.BUFF, 'var(--fx-blue)')}
      ${renderGroup('☠️ 디버프', STATUS_CATEGORY.DEBUFF, 'var(--fx-purple)')}
    `;

    const label = side === 'player' ? `🛡️ ${ent.name} 상세 상태` : `👾 ${ent.name} 상세 상태`;
    this.openInfo(label, html);
  },

  openPileViewer(pileType) {
    SFX.click();
    let cards = [];
    let title = '';
    if (pileType === 'MASTER') {
      title = `🃏 마스터 덱 (${RogueManager.state.deck.length}장)`;
      cards = RogueManager.state.deck.map(cid => CardDB[cid]);
    } else if (pileType === 'DECK') {
      title = `🃏 뽑을 카드 더미 (${this.engine.player.deck.length}장 · 순서 무작위)`;
      cards = [...this.engine.player.deck].sort((a, b) => a.id.localeCompare(b.id));
    } else if (pileType === 'GRAVE') {
      title = `🪦 묘지 카드 목록 (${this.engine.player.graveyard.length}장)`;
      cards = [...this.engine.player.graveyard];
    }

    if (cards.length === 0) {
      this.openInfo(title, '<div style="color:var(--text-sub);">카드가 없습니다.</div>');
      return;
    }

    const lastGraveUid = this.engine.player.combatTrackers?.lastGraveyardCard?.uid;
    const html = cards.map(c => {
      const isLast = (pileType === 'GRAVE' && c.uid && c.uid === lastGraveUid);
      return `
        <div style="background:var(--bg-card); border:1px solid ${isLast ? 'var(--fx-yellow)' : 'var(--border)'}; border-radius:6px; padding:8px 10px; margin-bottom:6px;">
          <div style="font-weight:bold; color:var(--fx-yellow); font-size:12px;">
            [${c.id}] ${c.name} (코스트 ${c.cost}) ${isLast ? '<span style="color:var(--fx-green);">[최근 묘지행 - 끼토산 대상]</span>' : ''}
          </div>
          <div style="font-size:11px; color:#b4bce0; margin-top:2px;">${c.desc}</div>
        </div>
      `;
    }).join('');

    this.openInfo(title, html);
  },

  openCodex(defaultTab = 'CARD') {
    SFX.click();
    this.go('screen-codex');
    this.renderCodex(defaultTab);
  },

  renderCodex(tab) {
    ['CARD', 'BUFF', 'DEBUFF', 'SEEKER', 'TRAIT', 'RELIC', 'ENEMY', 'RULE'].forEach(t => {
      const btn = document.getElementById(`tab-codex-${t}`);
      if (btn) btn.classList.toggle('active', t === tab);
    });

    const listEl = document.getElementById('codex-list');
    const countEl = document.getElementById('codex-count-info');
    listEl.dataset.layout = tab === 'CARD' ? 'cards-grid' : '';
    let html = '';

    if (tab === 'CARD') {
      const cards = Object.values(CardDB).sort((a, b) => a.id.localeCompare(b.id));
      countEl.textContent = `전체 카드 도감 (${cards.length}종)`;
      html = cards.map(c => `
        <div class="reward-card-wrap">
          ${renderGameCardHtml(c, {
            effCost: c.cost,
            effHits: c.hits || 0,
            isPlayable: true,
            footerLeft: `#${c.id}`,
            footerRight: c.type
          })}
        </div>
      `).join('');

    } else if (tab === 'BUFF' || tab === 'DEBUFF') {
      const isBuff = tab === 'BUFF';
      const statuses = Object.values(StatusDB)
        .filter(s => s.category === tab && !s.id.startsWith('CTX_'))
        .sort((a, b) => (a.code || '').localeCompare(b.code || ''));
      countEl.textContent = `${isBuff ? '버프' : '디버프'} 목록 (${statuses.length}종)`;
      html = statuses.map(s => {
        const meta = StatusMeta[s.id] || { icon: '📌', desc: '설명 없음' };
        const color = isBuff ? 'var(--fx-blue)' : 'var(--fx-purple)';
        return `
          <div class="codex-item" style="border-left: 3px solid ${color};">
            <strong style="color:${color}; font-size:13px;">${meta.icon} [${s.code}] ${s.name}</strong>
            <div style="font-size:11.5px; color:#b4bce0; line-height:1.4;">${meta.desc}</div>
          </div>
        `;
      }).join('');

    } else if (tab === 'SEEKER') {
      const seekers = Object.values(StatusDB).filter(s => s.id.startsWith('CTX_'));
      countEl.textContent = `의념 목록 (${seekers.length}종)`;
      html = seekers.map(s => {
        const meta = StatusMeta[s.id] || { icon: '✨', desc: '설명 없음' };
        return `
          <div class="codex-item" style="border-left: 3px solid var(--fx-yellow);">
            <strong style="color:var(--fx-yellow); font-size:13px;">${meta.icon} ${s.name}</strong>
            <div style="font-size:11.5px; color:#b4bce0; line-height:1.4;">${meta.desc}</div>
          </div>
        `;
      }).join('');

    } else if (tab === 'TRAIT') {
      const traits = Object.values(TraitDB).sort((a, b) => a.id.localeCompare(b.id));
      countEl.textContent = `특성 목록 (${traits.length}종)`;
      html = traits.map(t => `
        <div class="codex-item" style="border-left: 3px solid var(--fx-blue);">
          <strong style="color:var(--fx-blue); font-size:13px;">🧬 [${t.id}] ${t.name}</strong>
          <div style="font-size:11.5px; color:#b4bce0; line-height:1.4;">${t.desc}</div>
        </div>
      `).join('');

    } else if (tab === 'RELIC') {
      const relics = Object.values(RelicDB).sort((a, b) => a.id.localeCompare(b.id));
      countEl.textContent = `유물 목록 (${relics.length}종)`;
      html = relics.map(r => `
        <div class="codex-item" style="border-left: 3px solid var(--fx-yellow);">
          <strong style="color:var(--fx-yellow); font-size:13px;">🏺 [${r.id}] ${r.name}</strong>
          <div style="font-size:11.5px; color:#b4bce0; line-height:1.4;">${r.desc}</div>
        </div>
      `).join('');

    } else if (tab === 'ENEMY') {
      const enemies = Object.values(EnemyDB);
      countEl.textContent = `개체 도감 (${enemies.length}종)`;
      html = enemies.map(e => {
        const meta = EnemyMeta[e.id] || { type: '개체', desc: '정보 없음' };
        const borderCol = e.isDreamBoss
          ? 'var(--fx-yellow)'
          : (e.isBoss ? 'var(--fx-red)' : (e.isElite ? 'var(--fx-purple)' : 'var(--border)'));
        const hpLabel = e.isDreamBoss ? `고정 HP ${e.maxHp}` : `기본 HP ${e.maxHp}`;
        return `
          <div class="codex-item" style="border-left: 3px solid ${borderCol};">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="color:var(--text-main); font-size:13px;">👾 ${e.name}</strong>
              <span style="font-size:10.5px; color:var(--fx-yellow); font-weight:bold;">${meta.type} · ${hpLabel}</span>
            </div>
            <div style="font-size:11.5px; color:#b4bce0; line-height:1.4; margin-top:2px;">${meta.desc}</div>
          </div>
        `;
      }).join('');

    } else if (tab === 'RULE') {
      countEl.textContent = '기본 진행 & 조작 가이드';
      const rules = [
        { title: '🌙 기사도 (모험의 목표)', desc: '토끼기사의 끝없는 꿈속 여정을 한 층씩 오르며 앞을 막는 적들을 쓰러뜨립니다.' },
        { title: '🃏 카드 조작 (드래그 / 더블탭 / 단축키)', desc: '손패 카드를 위쪽 전투 무대로 드래그하거나, 2번 탭(또는 선택 후 적 클릭)하면 즉시 발동합니다. 키보드 숫자키 1~9로 카드 선택/실행, E 또는 Space로 턴을 종료할 수 있습니다.' },
        { title: '🃏 시작 덱 구성 (총 12장)', desc: '기본 9장(연속 때리기 3, 얼음방패 3, 출혈 1, 토끼의 투지 1, 용자의 행운 1)에 출발 전 직접 고른 카드 3장을 더해 여정을 시작합니다. 카드는 최소 9장~최대 21장까지 보유할 수 있습니다.' },
        { title: '🔄 매 턴 카드 뽑기와 버리기', desc: '내 턴이 시작될 때마다 카드를 3장 뽑습니다. 턴을 마칠 때 쓰지 않고 손에 남긴 카드는 모두 묘지로 버려집니다.' },
        { title: '💚 활력 오브 (에너지)', desc: '좌측 하단 초록빛 활력 오브는 카드를 쓰는 힘입니다. 매 턴 3 회복되며 쓰지 않은 활력은 최대 1까지 다음 턴으로 이월됩니다.' },
        { title: '🎁 전투 승리 보상 & ⭐ 몽중몽', desc: '일반 전투는 카드 1장, 엘리트는 유물 추가, 10층 보스는 유물+특성+HP 50% 회복! 51층 이후 몽중몽에서는 모든 노드가 상시 개방되며 별빛 보스에 도전할 수 있습니다.' }
      ];

      html = rules.map(r => `
        <div class="codex-item" style="border-left: 3px solid var(--accent);">
          <strong style="color:var(--fx-yellow); font-size:13px;">${r.title}</strong>
          <div style="font-size:12px; color:var(--text-main); line-height:1.5; margin-top:2px;">${r.desc}</div>
        </div>
      `).join('');
    }

    listEl.innerHTML = html;
    listEl.scrollTop = 0;
  },

  openPatchNotes() {
    SFX.click();
    this.go('screen-patch');
    this.renderPatchNotes();
  },

  renderPatchNotes() {
    const parseVersion = (v) => {
      const raw = String(v || '').trim();
      const isAlpha = raw.startsWith('알파');
      const s = raw.replace(/^알파\s*/i, '').replace(/^v/i, '');
      const num = (!s.includes('.') && s.startsWith('0') && s.length > 1)
        ? (parseFloat('0.' + s.slice(1)) || 0)
        : (parseFloat(s) || 0);
      return isAlpha ? -100 + num : num;
    };

    const sorted = [...PatchNotesDB].sort((a, b) => parseVersion(b.version) - parseVersion(a.version));
    document.getElementById('patch-count-info').textContent = `업데이트 기록 (${sorted.length}건 · 최신순)`;

    const listEl = document.getElementById('patch-list');
    listEl.innerHTML = sorted.map((p, idx) => {
      const isLatest = idx === 0;
      const descHtml = p.desc
        ? `<div style="font-size:11.5px; color:#b4bce0; line-height:1.45; margin-top:4px;">${p.desc}</div>`
        : '';
      return `
        <div class="codex-item" style="border-left: 3px solid ${isLatest ? 'var(--fx-green)' : 'var(--accent)'};">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong style="color:${isLatest ? 'var(--fx-green)' : 'var(--fx-yellow)'}; font-size:13px;">${p.version}</strong>
            ${isLatest ? '<span style="font-size:10px; color:var(--fx-green); border:1px solid var(--fx-green); border-radius:999px; padding:1px 7px;">LATEST</span>' : ''}
          </div>
          <div style="font-size:12.5px; font-weight:bold; color:var(--text-main); margin-top:2px;">${p.title}</div>
          ${descHtml}
        </div>
      `;
    }).join('');
    listEl.scrollTop = 0;
  },

  refreshSaveTextarea() {
    const ta = document.getElementById('save-textarea');
    if (ta) ta.value = SaveLedger.exportText();
    this.renderLobbyLists();
  },

  handleSaveImport() {
    SaveLedger.importText(document.getElementById('save-textarea').value);
    SaveManager.autoSave();
    RogueManager.loadFromSaveLedger();
    this.refreshSaveTextarea();
    this.renderSaveSlots();
    SFX.heal();
    this.showToast('💾 텍스트 기록이 적용 및 자동 저장되었습니다.');
  },

  copySaveText() {
    const val = document.getElementById('save-textarea').value;
    navigator.clipboard?.writeText(val);
    SFX.click();
    this.showToast('📋 세이브 코드가 클립보드에 복사되었습니다.');
  },

  renderLobbyLists() {
    const listEl = document.getElementById('story-chapter-list');
    let clearCount = 0;
    listEl.innerHTML = StoryDB.map(ch => {
      const isCleared = SaveLedger.get(ch.saveClearKey) === true;
      if (isCleared) clearCount += 1;
      return `
        <button class="list-btn" onclick="StorySequencer.startChapter('${ch.id}')">
          <div>
            <strong style="font-size:14.5px; color:#fff;">${ch.title}</strong>
            <div style="font-size:11.5px; color:var(--text-sub); margin-top:3px;">스토리 튜토리얼 &amp; 전투 연출 에피소드</div>
          </div>
          <span style="color:${isCleared ? 'var(--fx-green)' : 'var(--accent)'}; font-size:11.5px; font-weight:800;">${isCleared ? '✓ CLEAR' : '▶ 진입'}</span>
        </button>
      `;
    }).join('');

    const storyDesc = document.getElementById('story-cta-desc');
    if (storyDesc) {
      storyDesc.textContent = `클리어 진척도 ${clearCount} / ${StoryDB.length} · 토끼기사의 이야기 & 튜토리얼`;
    }

    RogueManager.loadFromSaveLedger();
    const continueBtn = document.getElementById('btn-rogue-continue');
    const continueTitle = document.getElementById('continue-cta-title');
    const continueDesc = document.getElementById('continue-cta-desc');
    const subEl = document.getElementById('start-subtitle');
    const maxFloor = RogueManager.getMaxFloor();

    if (RogueManager.state.active) {
      continueBtn.classList.remove('hidden');
      if (RogueManager.isDreamMode()) {
        if (continueTitle) continueTitle.textContent = `몽중몽 이어하기 (${RogueManager.state.floor}층 · ⭐${RogueManager.state.dreamStars})`;
        if (continueDesc) continueDesc.textContent = `HP ${RogueManager.state.hp}/${RogueManager.state.maxHp} · 덱 ${RogueManager.state.deck.length}장 · 유물 ${RogueManager.state.relics.length} · 특성 ${RogueManager.state.traits.length}`;
        subEl.innerHTML = `🌙 <b>몽중몽 원정 진행 중</b> · ${RogueManager.state.floor}층 (⭐${RogueManager.state.dreamStars}) · HP ${RogueManager.state.hp}/${RogueManager.state.maxHp}`;
      } else {
        if (continueTitle) continueTitle.textContent = `기사도 이어하기 (${RogueManager.state.floor}층)`;
        if (continueDesc) continueDesc.textContent = `HP ${RogueManager.state.hp}/${RogueManager.state.maxHp} · 덱 ${RogueManager.state.deck.length}장 · 유물 ${RogueManager.state.relics.length} · 특성 ${RogueManager.state.traits.length}`;
        subEl.innerHTML = `⚔️ <b>자동 저장된 기사도 원정</b> · ${RogueManager.state.floor}층 · HP ${RogueManager.state.hp}/${RogueManager.state.maxHp} · 덱 ${RogueManager.state.deck.length}장`;
      }
    } else {
      continueBtn.classList.add('hidden');
      subEl.innerHTML = `✨ 자동 저장 준비 완료 · 기사도 ${maxFloor}층 + 몽중몽 별빛 ${DREAM_BOSS_ORDER.length}종 · 카드 ${Object.keys(CardDB).length}종`;
    }
  },

  // ==========================================================================
  // [C] Slay the Spire 스타일 상단 바 & 포털/카드 선택 화면
  // ==========================================================================
  renderPassivesBarHtml(traitIds, relicIds) {
    const tHtml = (traitIds || []).map(tid => {
      const t = TraitDB[tid];
      if (!t) return '';
      return `<span class="passive-icon-chip trait" onclick="AppUI.openInfo('🧬 특성: ${t.name}', '${t.desc}')" title="${t.name}">🧬 ${t.name}</span>`;
    }).join('');
    const rHtml = (relicIds || []).map(rid => {
      const r = RelicDB[rid];
      if (!r) return '';
      return `<span class="passive-icon-chip relic" onclick="AppUI.openInfo('🏺 유물: ${r.name}', '${r.desc}')" title="${r.name}">🏺 ${r.name}</span>`;
    }).join('');
    return tHtml + rHtml;
  },

  renderChoiceTopBar() {
    const statsEl = document.getElementById('choice-run-stats');
    const passivesEl = document.getElementById('choice-passives-bar');
    if (!statsEl || !passivesEl) return;

    const s = RogueManager.state;
    const floorStr = RogueManager.isDreamMode() ? `🌙 ${s.floor}F (⭐${s.dreamStars})` : `🏰 ${s.floor}F / ${RogueManager.getMaxFloor()}F`;
    statsEl.innerHTML = `
      <span style="color:var(--fx-yellow);">${floorStr}</span>
      <span style="color:var(--fx-red);">❤️ ${s.hp}/${s.maxHp}</span>
      <span style="color:var(--accent);">🃏 ${s.deck.length}/${RogueManager.getMaxDeckSize()}</span>
    `;
    passivesEl.innerHTML = this.renderPassivesBarHtml(s.traits, s.relics);
  },

  enterRogueCombatView(stageContext = {}) {
    this.mode = 'ROGUE_COMBAT';
    this.selectedCardIdx = null;
    this.hideCombatVnOverlay();
    this.clearLogs();
    this.go('screen-combat');
    CombatEvents.emit('stage:enter', {
      mode: 'ROGUE_COMBAT',
      floor: stageContext.floor || RogueManager.state.floor,
      isDream: Boolean(stageContext.isDream),
      nodeType: stageContext.nodeType || 'NORMAL',
      playerName: this.engine.player.name,
      enemyName: this.engine.enemy.name,
      enemyId: stageContext.enemyId || this.engine.enemy.enemyId,
      isBoss: Boolean(stageContext.isBoss),
      isElite: Boolean(stageContext.isElite),
      isDreamBoss: Boolean(stageContext.isDreamBoss)
    });
    this.renderStageActors();
  },

  setChoiceScreen(headerTitle, subtitle, items, options = {}) {
    document.getElementById('choice-header-title').textContent = headerTitle;
    document.getElementById('choice-subtitle').textContent = subtitle;
    this.renderChoiceTopBar();

    const listEl = document.getElementById('choice-list');
    listEl.innerHTML = '';
    listEl.dataset.layout = options.layout || '';

    const nodeGlowMap = {
      NORMAL: 'rgba(122, 162, 247, 0.28)',
      ELITE: 'rgba(197, 155, 255, 0.34)',
      CAMP: 'rgba(126, 231, 135, 0.3)',
      LAKE: 'rgba(111, 212, 255, 0.32)',
      BOSS: 'rgba(255, 107, 134, 0.38)',
      DREAM_BOSS: 'rgba(242, 193, 107, 0.42)'
    };

    items.forEach(item => {
      let el;

      if (item.kind === 'PATH') {
        el = document.createElement('div');
        el.className = `node-portal-card ${item.disabled ? 'is-disabled' : ''}`;
        el.style.borderColor = item.borderColor || 'var(--border)';
        el.style.setProperty('--node-glow', nodeGlowMap[item.nodeType] || 'rgba(122,162,247,0.25)');
        el.innerHTML = `
          <div class="node-portal-badge" style="color:${item.borderColor || '#fff'};">${item.badge || ''}</div>
          <div class="node-portal-icon">${item.icon || '⚔️'}</div>
          <div class="node-portal-title" style="color:${item.borderColor || '#fff'};">${item.title}</div>
          <div class="node-portal-desc">${item.desc}</div>
        `;
      } else if (item.kind === 'CARD' && item.cardData) {
        el = document.createElement('div');
        el.className = `reward-card-wrap ${item.disabled ? 'is-disabled' : ''}`;
        el.innerHTML = renderGameCardHtml(item.cardData, {
          effCost: item.cardData.cost,
          effHits: item.cardData.hits || 0,
          isPlayable: !item.disabled,
          footerLeft: `#${item.cardData.id}`,
          footerRight: `보유 ${item.copies ?? 0}/3`
        });
      } else if (item.kind === 'RELIC' || item.kind === 'TRAIT') {
        el = document.createElement('div');
        el.className = `showcase-item-card ${item.disabled ? 'is-disabled' : ''}`;
        el.style.borderColor = item.borderColor || 'var(--border)';
        el.innerHTML = `
          <div class="node-portal-badge" style="color:${item.borderColor || '#fff'};">${item.badge || ''}</div>
          <div class="node-portal-icon">${item.icon || '✨'}</div>
          <div class="node-portal-title" style="color:${item.borderColor || '#fff'};">${item.title}</div>
          <div class="node-portal-desc">${item.desc}</div>
        `;
      } else {
        el = document.createElement('div');
        const isSkip = options.layout === 'cards-showcase' || options.layout === 'showcase';
        el.className = `list-btn choice-card ${item.disabled ? 'is-disabled' : ''} ${isSkip ? 'skip-choice-btn' : ''}`;
        el.style.borderColor = item.borderColor || 'var(--border)';
        el.innerHTML = `
          <strong style="color:${item.borderColor || 'var(--text-main)'}; font-size:13.5px;">${item.title}</strong>
          <span style="font-size:11.5px; color:var(--text-sub); line-height:1.35;">${item.desc}</span>
        `;
      }

      if (!item.disabled && item.onClick) {
        el.onclick = (e) => {
          SFX.click();
          item.onClick(e, el);
        };
      }
      listEl.appendChild(el);
    });
  },

  showStoryText(speaker, text, inCombat) {
    if (inCombat) {
      const ov = document.getElementById('combat-vn-overlay');
      ov.classList.remove('hidden');
      document.getElementById('combat-vn-speaker').textContent = speaker;
      document.getElementById('combat-vn-text').textContent = text;
    } else {
      document.getElementById('vn-speaker').textContent = speaker;
      document.getElementById('vn-text').textContent = text;
      document.getElementById('vn-choices').classList.add('hidden');
      document.getElementById('vn-next-hint').classList.remove('hidden');
    }
  },

  hideCombatVnOverlay() {
    document.getElementById('combat-vn-overlay')?.classList.add('hidden');
  },

  showStoryChoices(speaker, text, options, onSelect) {
    document.getElementById('vn-speaker').textContent = speaker;
    document.getElementById('vn-text').textContent = text;
    document.getElementById('vn-next-hint').classList.add('hidden');
    const choicesEl = document.getElementById('vn-choices');
    choicesEl.classList.remove('hidden');
    choicesEl.innerHTML = '';
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'vn-choice-btn';
      btn.textContent = opt.label;
      btn.onclick = () => {
        SFX.click();
        onSelect(opt);
      };
      choicesEl.appendChild(btn);
    });
  },

  // ==========================================================================
  // [D] 자동 템포 전투 연출 큐 (클릭 노가다 제거 + 시네마틱 스킬 토스트 + 1x/2x)
  // ==========================================================================
  captureStateSnapshot() {
    const cloneActor = (ent) => ({
      name: ent.name,
      hp: ent.hp,
      maxHp: ent.maxHp,
      armor: ent.armor,
      energy: ent.energy,
      maxEnergy: ent.maxEnergy,
      enemyId: ent.enemyId,
      tierDamageBonus: ent.tierDamageBonus || 0,
      deckCount: ent.deck.length,
      graveCount: ent.graveyard.length,
      hitTakenCount: ent.runTrackers.hitTakenCount,
      statuses: ent.statuses.map(s => ({ ...s })),
      hand: ent.hand.map(c => ({
        ...c,
        effCost: this.engine.getEffectiveCost(ent, c),
        effHits: this.engine.getEffectiveHits(ent, c)
      }))
    });
    return {
      turn: this.engine.turn,
      isEnemyTurn: Boolean(this.engine.isEnemyTurn),
      combatEnded: this.engine.combatEnded,
      player: cloneActor(this.engine.player),
      enemy: cloneActor(this.engine.enemy)
    };
  },

  _getStepDelayMs(step) {
    const base = this.battleSpeed === 2 ? 150 : 340;
    if (!step) return base;
    if (step.cls === 'log-story') return this.battleSpeed === 2 ? 320 : 680;
    if (step.fxList && step.fxList.length > 0) return this.battleSpeed === 2 ? 190 : 410;
    return base;
  },

  enqueueLogStep(msg, cls = '') {
    const step = {
      msg,
      cls,
      fxList: [...this.pendingFxList],
      floatingTextList: [...this.pendingFloatingTexts],
      snapshot: this.captureStateSnapshot()
    };
    this.pendingFxList = [];
    this.pendingFloatingTexts = [];

    const combatScreen = document.getElementById('screen-combat');
    const isCombatVisible = combatScreen && combatScreen.classList.contains('active');
    if (this.logViewMode === 'FULL' || !isCombatVisible) {
      this.applyPresentationStep(step);
      this.checkPostQueueActions();
      return;
    }

    this.presentationQueue.push(step);
    if (this.presentationQueue.length === 1) {
      this.applyPresentationStep(this.presentationQueue[0]);
      this.scheduleAutoLogStep(this.presentationQueue[0]);
    }
    this.updateLogStepUI();
  },

  scheduleAutoLogStep(step) {
    this.clearAutoLogTimer();
    if (this.presentationQueue.length === 0) return;
    const ms = this._getStepDelayMs(step || this.presentationQueue[0]);
    this.autoLogTimer = setTimeout(() => {
      this.autoLogTimer = null;
      this.advanceLogStep();
    }, ms);
  },

  clearAutoLogTimer() {
    if (this.autoLogTimer) {
      clearTimeout(this.autoLogTimer);
      this.autoLogTimer = null;
    }
  },

  advanceLogStep() {
    this.clearAutoLogTimer();
    if (this.presentationQueue.length === 0) return;

    this.presentationQueue.shift();

    if (this.presentationQueue.length > 0) {
      this.applyPresentationStep(this.presentationQueue[0]);
      this.updateLogStepUI();
      this.scheduleAutoLogStep(this.presentationQueue[0]);
    } else {
      this.updateLogStepUI();
      this.renderStageActors();
      this.checkPostQueueActions();
    }
  },

  flushAllLogs() {
    this.clearAutoLogTimer();
    while (this.presentationQueue.length > 0) {
      const step = this.presentationQueue.shift();
      this.appendDomLog(step.msg, step.cls);
    }
    this.hideActionBanner();
    this.updateLogStepUI();
    this.renderStageActors();
    this.checkPostQueueActions();
  },

  showActionBanner(msg, cls = '') {
    const el = document.getElementById('combat-action-banner');
    if (!el || !msg) return;
    el.textContent = msg;
    el.className = 'combat-action-banner visible';
    if (cls === 'log-hit') el.classList.add('tone-hit');
    else if (cls === 'log-status') el.classList.add('tone-status');
    else if (cls === 'log-story') el.classList.add('tone-story');

    if (this.bannerHideTimer) clearTimeout(this.bannerHideTimer);
    this.bannerHideTimer = setTimeout(() => {
      if (this.presentationQueue.length === 0) {
        el.classList.remove('visible');
      }
    }, this.battleSpeed === 2 ? 700 : 1200);
  },

  hideActionBanner() {
    const el = document.getElementById('combat-action-banner');
    if (el) el.classList.remove('visible');
  },

  applyPresentationStep(step) {
    this.appendDomLog(step.msg, step.cls);
    this.showActionBanner(step.msg, step.cls);

    // 턴 조명 동기화
    if (step.snapshot) {
      CombatEvents.emit('stage:turnChange', {
        side: step.snapshot.isEnemyTurn ? 'enemy' : 'player',
        turn: step.snapshot.turn
      });
    }

    // 5색 시각 연출 + Three.js FX + SFX
    step.fxList.forEach(fx => this.triggerFX(fx.boxId, fx.fxClass));
    if (step.floatingTextList) {
      step.floatingTextList.forEach(ft => this.createFloatingText(ft.boxId, ft.text, ft.colorClass));
    }
    if (step.msg.includes('전투 승리')) {
      SFX.victory();
    }

    this.renderStageActors(step.snapshot, step);
  },

  updateLogStepUI() {
    this.renderStageActors(this.presentationQueue[0]?.snapshot || null, this.presentationQueue[0] || null);
  },

  runAfterLogs(callback) {
    if (this.presentationQueue.length === 0) {
      callback();
    } else {
      this.postQueueActions.push(callback);
      this.updateLogStepUI();
    }
  },

  checkPostQueueActions() {
    while (this.presentationQueue.length === 0 && this.postQueueActions.length > 0) {
      const fn = this.postQueueActions.shift();
      fn();
    }
  },

  clearLogs() {
    this.clearAutoLogTimer();
    this.presentationQueue = [];
    this.pendingFxList = [];
    this.pendingFloatingTexts = [];
    this.postQueueActions = [];
    this.hideActionBanner();
    const lb = document.getElementById('log-box');
    if (lb) lb.innerHTML = '';
    this.updateLogStepUI();
  },

  // ==========================================================================
  // [E] Slay the Spire 카드 드래그 앤 드롭 & 타겟팅 화살표
  // ==========================================================================
  _canInteractWithHand() {
    if (this.presentationQueue.length > 0) return false;
    return (this.mode === 'ROGUE_COMBAT' && !this.engine.combatEnded) ||
           (this.mode === 'STORY' && StorySequencer.state === 'WAIT_CARD');
  },

  _onHandPointerDown(e) {
    const cardEl = e.target.closest('.game-card[data-hand-idx]');
    if (!cardEl) return;

    if (this.presentationQueue.length > 0) {
      this.advanceLogStep();
      return;
    }

    const idx = Number(cardEl.dataset.handIdx);
    const playable = cardEl.dataset.playable === '1';
    const cardType = cardEl.dataset.cardType || 'ATTACK';
    const rect = cardEl.getBoundingClientRect();

    this.dragState = {
      pointerId: e.pointerId,
      idx,
      playable,
      cardType,
      cardEl,
      startX: e.clientX,
      startY: e.clientY,
      originCenterX: rect.left + rect.width / 2,
      originCenterY: rect.top + rect.height / 2,
      isDragging: false
    };
  },

  _onHandPointerMove(e) {
    const ds = this.dragState;
    if (!ds || e.pointerId !== ds.pointerId) return;

    const scale = ViewportManager.getScale();
    const dx = (e.clientX - ds.startX) / scale;
    const dy = (e.clientY - ds.startY) / scale;
    const dist = Math.hypot(dx, dy);

    if (!ds.isDragging && dist > 12) {
      if (!ds.playable || !this._canInteractWithHand()) {
        SFX.error();
        this._cancelCardDrag();
        return;
      }
      ds.isDragging = true;
      ds.cardEl.classList.add('is-dragging');
      SFX.cardHover();
    }

    if (!ds.isDragging) return;

    // 카드를 포인터 방향으로 자연스럽게 끌고 올라오며 타겟팅 베지어 화살표 표시 (가상 비율 스케일 보정)
    ds.cardEl.style.transform = `translate(${dx * 0.45}px, ${Math.min(-24, dy * 0.65)}px) rotate(${Math.max(-14, Math.min(14, dx * 0.04))}deg) scale(1.12)`;

    const appRect = document.getElementById('screen-combat').getBoundingClientRect();
    const x1 = (ds.originCenterX - appRect.left) / scale;
    const y1 = (ds.originCenterY - appRect.top) / scale - 30;
    const x2 = (e.clientX - appRect.left) / scale;
    const y2 = (e.clientY - appRect.top) / scale;
    const ctrlX = (x1 + x2) * 0.5;
    const ctrlY = Math.min(y1, y2) - 90;

    const svg = document.getElementById('combat-target-svg');
    const path = document.getElementById('combat-target-path');
    if (svg && path) {
      const strokeCol = ds.cardType === 'ATTACK' ? '#ff6b86' : '#6fd4ff';
      path.setAttribute('stroke', strokeCol);
      const arrowPath = svg.querySelector('#target-arrowhead path');
      if (arrowPath) arrowPath.setAttribute('fill', strokeCol);
      path.setAttribute('d', `M ${x1} ${y1} Q ${ctrlX} ${ctrlY} ${x2} ${y2}`);
      svg.classList.remove('hidden');
    }

    const dockRect = document.querySelector('.combat-bottom-dock')?.getBoundingClientRect();
    const readyToCast = dockRect ? (e.clientY < dockRect.top - 10) : (dy < -75);
    const enemySlot = document.getElementById('arena-actor-enemy');
    if (enemySlot) {
      enemySlot.classList.toggle('drop-target-active', readyToCast && ds.cardType === 'ATTACK');
    }
  },

  _onHandPointerUp(e) {
    const ds = this.dragState;
    if (!ds || e.pointerId !== ds.pointerId) return;

    const wasDragging = ds.isDragging;
    const idx = ds.idx;
    const dy = e.clientY - ds.startY;
    const dockRect = document.querySelector('.combat-bottom-dock')?.getBoundingClientRect();
    const droppedInArena = dockRect ? (e.clientY < dockRect.top - 10) : (dy < -75);

    this._cancelCardDrag();

    if (wasDragging) {
      if (droppedInArena && this._canInteractWithHand()) {
        this.selectedCardIdx = idx;
        this.executeSelectedCard();
      } else {
        this.renderStageActors();
      }
    } else {
      // 짧은 클릭/탭: 첫 탭은 선택, 이미 선택된 카드 재탭 시 즉시 발동!
      this.selectCard(idx, true);
    }
  },

  _cancelCardDrag() {
    if (this.dragState?.cardEl) {
      this.dragState.cardEl.classList.remove('is-dragging');
    }
    this.dragState = null;
    document.getElementById('combat-target-svg')?.classList.add('hidden');
    document.getElementById('arena-actor-enemy')?.classList.remove('drop-target-active');
  },

  // ==========================================================================
  // [F] 시각 연출 · 카드 실행 · 전투 HUD 렌더링
  // ==========================================================================
  triggerFX(targetId, fxClass) {
    const side = targetId === 'box-player' ? 'player' : 'enemy';
    CombatEvents.emit('stage:fx', { side, fxClass });

    if (fxClass === 'fx-red') SFX.hit();
    else if (fxClass === 'fx-blue') SFX.shield();
    else if (fxClass === 'fx-green') SFX.heal();
    else if (fxClass === 'fx-purple') SFX.debuff();
    else if (fxClass === 'fx-yellow') SFX.energy();

    const targets = [
      document.getElementById(targetId),
      document.getElementById(side === 'player' ? 'arena-actor-player' : 'arena-actor-enemy')
    ].filter(Boolean);

    targets.forEach(el => {
      el.classList.remove('fx-red', 'fx-green', 'fx-purple', 'fx-blue', 'fx-yellow');
      void el.offsetWidth;
      el.classList.add(fxClass);
      setTimeout(() => el.classList.remove(fxClass), 380);
    });
  },

  createFloatingText(boxId, text, colorClass) {
    const side = boxId === 'box-player' ? 'player' : 'enemy';
    const arenaAnchor = document.getElementById(side === 'player' ? 'arena-actor-player' : 'arena-actor-enemy');
    const fctLayer = document.getElementById('combat-fct-layer');
    const host = fctLayer || document.getElementById(boxId)?.parentElement;
    if (!host) return;

    const ft = document.createElement('div');
    ft.className = `fct-text ${colorClass}`;
    ft.textContent = text;

    if (fctLayer && arenaAnchor) {
      const scale = ViewportManager.getScale();
      const layerRect = fctLayer.getBoundingClientRect();
      const actorRect = arenaAnchor.getBoundingClientRect();
      if (layerRect.width > 0 && actorRect.width > 0) {
        const rx = ((actorRect.left - layerRect.left) + actorRect.width * (Math.random() * 0.42 + 0.29)) / scale;
        const ry = ((actorRect.top - layerRect.top) + actorRect.height * (Math.random() * 0.28 + 0.16)) / scale;
        ft.style.left = `${rx}px`;
        ft.style.top = `${ry}px`;
      } else {
        ft.style.left = side === 'player' ? '26%' : '74%';
        ft.style.top = '36%';
      }
    }

    host.appendChild(ft);
    setTimeout(() => { if (ft.parentElement) ft.remove(); }, 860);
  },

  appendDomLog(msg, cls = '') {
    const box = document.getElementById('log-box');
    if (!box) return;
    const div = document.createElement('div');
    div.className = cls;
    div.style.marginBottom = '4px';
    div.textContent = `▶ ${msg}`;
    box.appendChild(div);
  },

  // 카드 선택 (이미 선택된 카드를 다시 누르면 즉시 발동!)
  selectCard(idx, allowQuickCast = false) {
    if (this.presentationQueue.length > 0) {
      this.advanceLogStep();
      return;
    }
    if (allowQuickCast && this.selectedCardIdx === idx) {
      this.executeSelectedCard();
      return;
    }
    SFX.cardSelect();
    this.selectedCardIdx = (this.selectedCardIdx === idx) ? null : idx;
    this.renderStageActors();
  },

  executeSelectedCard() {
    if (this.presentationQueue.length > 0) {
      this.advanceLogStep();
      return;
    }
    if (this.selectedCardIdx === null) return;
    const idx = this.selectedCardIdx;
    const card = this.engine.player.hand[idx];
    this.selectedCardIdx = null;
    const played = this.engine.playCardFromHand(idx);
    if (played && card) {
      SFX.cardPlay(card.type);
      CombatEvents.emit('stage:cardPlay', { cardId: card.id, cardType: card.type, cardName: card.name });
    } else {
      SFX.error();
      this.renderStageActors();
    }
  },

  onClickEndTurn() {
    if (this.presentationQueue.length > 0) {
      this.advanceLogStep();
      return;
    }
    if (this.mode !== 'ROGUE_COMBAT' || this.engine.combatEnded) return;
    SFX.turnEnd();
    this.selectedCardIdx = null;
    CombatEvents.emit('stage:turnChange', { side: 'enemy', turn: this.engine.turn });
    this.engine.endPlayerTurn();
  },

  applyCharacterVisualToEl(el, name, side, fallbackLabel) {
    if (!el) return;
    const vis = getCharacterVisual(name, side);
    if (vis.src) {
      el.style.backgroundImage = `url('${vis.src}')`;
      el.style.backgroundPosition = vis.domPosition;
      el.style.backgroundSize = el.dataset.fitMode || vis.domSize;
      el.style.imageRendering = vis.pixelated ? 'pixelated' : 'auto';
      el.style.transform = vis.flipX ? 'scaleX(-1)' : '';
      el.innerHTML = '';
    } else {
      el.style.backgroundImage = 'none';
      el.innerHTML = `${fallbackLabel}<br>${name}`;
    }
  },

  renderStageActors(snapshot = null) {
    const state = snapshot || this.captureStateSnapshot();
    const p = state.player;
    const e = state.enemy;
    const isQueueLocked = this.presentationQueue.length > 0;

    const renderStatusTags = (ent) => {
      if (!ent.statuses.length) return `<span style="font-size:10px; color:var(--text-dim);">상태 없음</span>`;
      return ent.statuses.map(s => {
        const def = StatusDB[s.id];
        const meta = StatusMeta[s.id] || { icon: '📌' };
        const cls = def.category === 'BUFF' ? 'buff' : (def.category === 'DEBUFF' ? 'debuff' : 'context');
        const acc = s.accumulated ? `(${s.accumulated})` : '';
        return `<span class="s-tag ${cls}" onclick="AppUI.openStatusInfo('${s.id}', ${s.stacks}, ${s.accumulated || 0})">${meta.icon} ${def.name} ${s.stacks}${acc}</span>`;
      }).join('');
    };

    // 1. 상단 탑바 (턴 페이즈 + 층수 + 인라인 유물/특성 + 스킵 버튼)
    const turnPill = document.getElementById('combat-turn-pill');
    if (turnPill) {
      const isEnemyPhase = Boolean(state.isEnemyTurn);
      turnPill.classList.toggle('enemy-turn', isEnemyPhase);
      turnPill.textContent = isEnemyPhase
        ? `TURN ${state.turn} · ${e.name} 행동 중`
        : `TURN ${state.turn} · 토끼기사 차례`;
    }
    const floorPill = document.getElementById('combat-floor-pill');
    if (floorPill) {
      floorPill.textContent = this.mode === 'ROGUE_COMBAT'
        ? (RogueManager.isDreamMode() ? `🌙 ${RogueManager.state.floor}F · ⭐${RogueManager.state.dreamStars}` : `🏰 ${RogueManager.state.floor}F`)
        : '📖 STORY';
    }
    const passivesBar = document.getElementById('combat-passives-bar');
    if (passivesBar) {
      const traitIds = this.mode === 'ROGUE_COMBAT' ? RogueManager.state.traits : this.engine.player.traits.map(t => t.id);
      const relicIds = this.mode === 'ROGUE_COMBAT' ? RogueManager.state.relics : this.engine.player.relics.map(r => r.id);
      passivesBar.innerHTML = this.renderPassivesBarHtml(traitIds, relicIds);
    }
    const skipBtn = document.getElementById('btn-skip-logs');
    if (skipBtn) {
      skipBtn.classList.toggle('hidden', this.presentationQueue.length <= 1);
    }

    // 2. 좌측 플레이어 2D 폴백 스프라이트 & 밀착형 전투 플레이트 (지연 잔상 HP바)
    this.applyCharacterVisualToEl(document.getElementById('sprite-player'), p.name, 'player', '[내 도트]');
    document.getElementById('player-name-label').textContent = p.name;
    const pPct = p.maxHp > 0 ? Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)) : 0;
    const pArmorPct = p.maxHp > 0 ? Math.max(0, Math.min(100, (p.armor / p.maxHp) * 100)) : 0;
    document.getElementById('player-hp-fill').style.width = `${pPct}%`;
    document.getElementById('player-hp-ghost').style.width = `${pPct}%`;
    document.getElementById('player-armor-fill').style.width = `${pArmorPct}%`;
    document.getElementById('player-hp-text').textContent = `${p.hp} / ${p.maxHp}`;
    document.getElementById('player-status-list').innerHTML = renderStatusTags(p);

    const pArmorBadge = document.getElementById('player-armor-badge');
    if (pArmorBadge) {
      pArmorBadge.classList.toggle('hidden', p.armor <= 0);
      pArmorBadge.textContent = `🛡️ ${p.armor}`;
    }

    // 3. 우측 적 2D 폴백 스프라이트 & 밀착형 전투 플레이트 + 머리 위 인텐트 배지
    this.applyCharacterVisualToEl(document.getElementById('sprite-enemy'), e.name, 'enemy', '[적 도트]');
    document.getElementById('enemy-name-label').textContent = e.name;
    const ePct = e.maxHp > 0 ? Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100)) : 0;
    const eArmorPct = e.maxHp > 0 ? Math.max(0, Math.min(100, (e.armor / e.maxHp) * 100)) : 0;
    document.getElementById('enemy-hp-fill').style.width = `${ePct}%`;
    document.getElementById('enemy-hp-ghost').style.width = `${ePct}%`;
    document.getElementById('enemy-armor-fill').style.width = `${eArmorPct}%`;
    document.getElementById('enemy-hp-text').textContent = `${e.hp} / ${e.maxHp}`;
    document.getElementById('enemy-status-list').innerHTML = renderStatusTags(e);

    const eArmorBadge = document.getElementById('enemy-armor-badge');
    if (eArmorBadge) {
      eArmorBadge.classList.toggle('hidden', e.armor <= 0);
      eArmorBadge.textContent = `🛡️ ${e.armor}`;
    }

    const intentPill = document.getElementById('enemy-intent-pill');
    if (intentPill) {
      if (this.mode === 'ROGUE_COMBAT' && e.enemyId && EnemyDB[e.enemyId] && e.hp > 0) {
        const resolved = this.engine.resolveEnemyAction(state.turn, this.engine.enemy, this.engine.player);
        const info = summarizeEnemyIntent(resolved, e.tierDamageBonus || 0);
        this.lastIntentInfo = info;
        intentPill.className = `enemy-intent-pill ${info.tone}`;
        document.getElementById('enemy-intent-icon').textContent = info.icon;
        document.getElementById('enemy-intent-value').textContent = info.value;
        document.getElementById('enemy-intent-name').textContent = info.name;
      } else if (this.mode === 'STORY' && e.hp > 0) {
        this.lastIntentInfo = {
          fullTitle: '📖 스토리 전투',
          fullDesc: p.hand.length > 0 ? `손패의 [${p.hand[0].name}] 카드를 드래그하거나 두 번 탭해 실행하세요.` : '스토리 연출이 진행 중입니다.'
        };
        intentPill.className = 'enemy-intent-pill intent-magic';
        document.getElementById('enemy-intent-icon').textContent = '📖';
        document.getElementById('enemy-intent-value').textContent = '스토리';
        document.getElementById('enemy-intent-name').textContent = p.hand.length > 0 ? '카드 실행 대기' : '대사 진행';
      } else {
        intentPill.classList.add('hidden');
      }
    }

    // 4. Three.js 무대 상태 동기화
    CombatEvents.emit('stage:sync', {
      turn: state.turn,
      combatEnded: state.combatEnded,
      player: p,
      enemy: e
    });

    // 5. 좌하단 활력 오브 & 덱/묘지 카운트 위젯
    const orbEl = document.getElementById('player-energy-orb');
    if (orbEl) orbEl.classList.toggle('empty', p.energy <= 0);
    const orbNum = document.getElementById('player-energy-num');
    if (orbNum) orbNum.textContent = `${p.energy}/${p.maxEnergy}`;

    const gemsEl = document.getElementById('player-ap-gems');
    if (gemsEl) {
      gemsEl.innerHTML = Array.from({ length: p.maxEnergy }, (_, i) =>
        `<div class="ap-gem ${i < p.energy ? 'on' : ''}"></div>`
      ).join('');
    }
    const deckBadge = document.getElementById('deck-count-badge');
    if (deckBadge) deckBadge.textContent = String(p.deckCount);
    const graveBadge = document.getElementById('grave-count-badge');
    if (graveBadge) graveBadge.textContent = String(p.graveCount);

    // 6. 손패 부채꼴(Fan-Arc) 실물 카드 렌더링 & 턴 종료 추천 펄스 계산
    const canInteract = this._canInteractWithHand();
    if (this.selectedCardIdx !== null && !p.hand[this.selectedCardIdx]) {
      this.selectedCardIdx = null;
    }

    let playableCount = 0;
    const total = p.hand.length;
    const isStory1_1 = (this.mode === 'STORY' && StorySequencer.activeChapter?.id === 'stage_1_1');
    const isStory1_2 = (this.mode === 'STORY' && StorySequencer.activeChapter?.id === 'stage_1_2');
    const passives = this.engine.player.getPassives();

    const gridEl = document.getElementById('hand-grid');
    gridEl.innerHTML = p.hand.map((card, idx) => {
      const liveCard = this.engine.player.hand[idx] || card;
      const blocked = passives.some(({ def, inst }) => def.canPlayCard && !def.canPlayCard(liveCard, this.engine, this.engine.player, inst));
      const unaffordable = p.energy < card.effCost;
      const isPlayable = canInteract && !blocked && !unaffordable;
      if (isPlayable) playableCount += 1;

      const isSelected = !isQueueLocked && this.selectedCardIdx === idx;
      const revMult = isStory1_1 ? 8 : 1;
      let baseDesc = (card.id === '013' && isStory1_1) ? card.desc.replace('1 x', '8 x') : card.desc;
      if (card.id === '040' && isStory1_2) baseDesc = '타수 1, 물리 0, 모두의 버프/디버프 제거. (스토리 전용: 겁먹은 아이를 해치지 않습니다)';
      const dynamicDesc = card.id === '013'
        ? `${baseDesc} <strong style="color:var(--fx-yellow);">[예상 ${p.hitTakenCount * revMult}딜]</strong>`
        : baseDesc;

      // 부채꼴 곡선 계산 (중앙은 높고 수평, 양 끝으로 갈수록 살짝 기울어짐 — 카드 수 증가 시 자동 겹침 압축)
      const mid = (total - 1) / 2;
      const offset = idx - mid;
      const angle = total <= 1 ? 0 : offset * Math.min(3.6, 16 / total);
      const yLift = total <= 1 ? 0 : Math.abs(offset) * Math.abs(offset) * 1.9;
      const overlap = total >= 8 ? -46 : (total >= 6 ? -32 : (total >= 4 ? -18 : -6));
      const fanStyle = `--fan-angle:${angle.toFixed(1)}deg; --fan-y:${yLift.toFixed(1)}px; --fan-overlap:${overlap}px; --fan-z:${idx + 1};`;

      return renderGameCardHtml(card, {
        effCost: card.effCost,
        effHits: card.effHits,
        descHtml: card.id === '013' ? dynamicDesc : null,
        isPlayable,
        isSelected,
        isLocked: isQueueLocked,
        isUnaffordable: unaffordable || blocked,
        handIndex: idx,
        fanStyle,
        footerLeft: idx < 9 ? `[${idx + 1}]` : '',
        footerRight: isSelected ? '다시 탭하여 발동' : ''
      });
    }).join('');

    // 7. 우하단 턴 종료 버튼 (쓸 수 있는 카드가 없으면 황금빛 추천 펄스!) & 선택 카드 보조 실행 버튼
    const endTurnBtn = document.getElementById('btn-end-turn');
    endTurnBtn.disabled = isQueueLocked || (this.mode !== 'ROGUE_COMBAT' || state.combatEnded);
    endTurnBtn.classList.toggle('recommend-end', !endTurnBtn.disabled && playableCount === 0);

    const execBtn = document.getElementById('btn-exec-card');
    if (canInteract && this.selectedCardIdx !== null && this.engine.player.hand[this.selectedCardIdx]) {
      const selCard = this.engine.player.hand[this.selectedCardIdx];
      const cost = this.engine.getEffectiveCost(this.engine.player, selCard);
      const blocked = passives.some(({ def, inst }) => def.canPlayCard && !def.canPlayCard(selCard, this.engine, this.engine.player, inst));

      execBtn.classList.remove('hidden');
      if (blocked) {
        execBtn.disabled = true;
        execBtn.textContent = `🚫 사용 불가 (난투 등)`;
      } else if (p.energy < cost) {
        execBtn.disabled = true;
        execBtn.textContent = `⚡ 활력 부족 (필요 ${cost})`;
      } else {
        execBtn.disabled = false;
        execBtn.textContent = `▶ [${selCard.name}] 즉시 발동`;
      }
    } else {
      execBtn.classList.add('hidden');
    }
  }
};
