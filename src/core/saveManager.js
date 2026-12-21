import { SaveLedger } from './saveLedger.js';

/**
 * ============================================================================
 * SaveManager (localStorage 자동 저장 + 3슬롯 세이브 카드 관리자)
 * - Slay the Spire식 자동 저장(새로고침해도 즉시 이어하기) +
 *   Pokémon 리포트 스타일 3슬롯 저장/불러오기/삭제 제공
 * - 기존 SaveLedger 텍스트 내보내기/가져오기와 100% 호환
 * ============================================================================
 */
const STORAGE_KEYS = {
  AUTO: 'smb_rabbit_knight_autosave_v1',
  SLOTS: 'smb_rabbit_knight_slots_v1',
  PREFS: 'smb_rabbit_knight_prefs_v1'
};

export const SLOT_COUNT = 3;

function safeStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function buildSummaryFromData(data) {
  const deckList = String(data['roguelike.deck'] || '').split(',').map(s => s.trim()).filter(Boolean);
  const relicList = String(data['roguelike.relics'] || '').split(',').map(s => s.trim()).filter(Boolean);
  const traitList = String(data['roguelike.traits'] || '').split(',').map(s => s.trim()).filter(Boolean);
  const storyClears = Object.entries(data)
    .filter(([k, v]) => k.startsWith('stage_') && k.endsWith('.clear') && v === true)
    .length;

  return {
    active: Boolean(data['roguelike.active']),
    floor: Number(data['roguelike.floor']) || 1,
    hp: Number(data['roguelike.hp']) || 150,
    maxHp: Number(data['roguelike.maxHp']) || 150,
    deckCount: deckList.length,
    relicCount: relicList.length,
    traitCount: traitList.length,
    dreamUnlocked: Boolean(data['dream.unlocked']),
    dreamStars: Number(data['dream.stars']) || 0,
    storyClears,
    savedAt: Date.now()
  };
}

export const SaveManager = {
  // 현재 SaveLedger 상태를 자동 저장 영역에 기록
  autoSave() {
    const store = safeStorage();
    if (!store) return false;
    try {
      const payload = {
        version: 'v1.17',
        savedAt: Date.now(),
        text: SaveLedger.exportText(),
        summary: buildSummaryFromData(SaveLedger.data)
      };
      store.setItem(STORAGE_KEYS.AUTO, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  },

  // 앱 시작 시 자동 저장 데이터가 있으면 SaveLedger로 복원
  loadAutoSave() {
    const store = safeStorage();
    if (!store) return false;
    try {
      const raw = store.getItem(STORAGE_KEYS.AUTO);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.text === 'string') {
        SaveLedger.importText(parsed.text);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  },

  getAutoSaveMeta() {
    const store = safeStorage();
    if (!store) return null;
    try {
      const raw = store.getItem(STORAGE_KEYS.AUTO);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  // 3개 슬롯 목록 조회
  getSlots() {
    const store = safeStorage();
    const empty = Array.from({ length: SLOT_COUNT }, () => null);
    if (!store) return empty;
    try {
      const raw = store.getItem(STORAGE_KEYS.SLOTS);
      if (!raw) return empty;
      const arr = JSON.parse(raw);
      return Array.from({ length: SLOT_COUNT }, (_, i) => arr?.[i] || null);
    } catch {
      return empty;
    }
  },

  _writeSlots(slots) {
    const store = safeStorage();
    if (!store) return false;
    try {
      store.setItem(STORAGE_KEYS.SLOTS, JSON.stringify(slots));
      return true;
    } catch {
      return false;
    }
  },

  saveToSlot(slotIdx, label = '') {
    if (slotIdx < 0 || slotIdx >= SLOT_COUNT) return false;
    const slots = this.getSlots();
    slots[slotIdx] = {
      slotIdx,
      label: label || `모험 기록 ${slotIdx + 1}`,
      savedAt: Date.now(),
      text: SaveLedger.exportText(),
      summary: buildSummaryFromData(SaveLedger.data)
    };
    const ok = this._writeSlots(slots);
    if (ok) this.autoSave();
    return ok;
  },

  loadFromSlot(slotIdx) {
    const slots = this.getSlots();
    const slot = slots[slotIdx];
    if (!slot || typeof slot.text !== 'string') return false;
    SaveLedger.importText(slot.text);
    this.autoSave();
    return true;
  },

  deleteSlot(slotIdx) {
    if (slotIdx < 0 || slotIdx >= SLOT_COUNT) return false;
    const slots = this.getSlots();
    slots[slotIdx] = null;
    return this._writeSlots(slots);
  },

  // 사용자 UI 환경설정 저장 (전투 속도, SFX/BGM 음량, 화면 비율 모드 등)
  loadPrefs() {
    const defaults = {
      sfxEnabled: true,
      sfxVolume: 85,
      bgmVolume: 35,
      battleSpeed: 1,
      aspectMode: 'AUTO'
    };
    const store = safeStorage();
    if (!store) return defaults;
    try {
      const raw = store.getItem(STORAGE_KEYS.PREFS);
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
    } catch {
      return defaults;
    }
  },

  savePrefs(partial) {
    const store = safeStorage();
    if (!store) return;
    try {
      const merged = { ...this.loadPrefs(), ...partial };
      store.setItem(STORAGE_KEYS.PREFS, JSON.stringify(merged));
    } catch {
      // ignore quota errors
    }
  }
};
