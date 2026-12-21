/**
 * ============================================================================
 * CombatEvents (게임 로직 <-> UI / Three.js 연출 분리용 경량 이벤트 버스)
 * - 전투 엔진과 UI는 Three.js를 직접 참조하지 않고 이 버스로 이벤트만 발행합니다.
 * - 추후 사운드 이펙트, 셰이더 연출, 리플레이 시스템 등도 구독만으로 확장 가능합니다.
 * ============================================================================
 */
class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  on(eventName, handler) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  off(eventName, handler) {
    const set = this.listeners.get(eventName);
    if (set) set.delete(handler);
  }

  emit(eventName, payload = {}) {
    const set = this.listeners.get(eventName);
    if (!set || set.size === 0) return;
    set.forEach((handler) => {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[CombatEvents:${eventName}]`, err);
      }
    });
  }
}

export const CombatEvents = new EventBus();
