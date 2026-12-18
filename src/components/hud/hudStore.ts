import { useSyncExternalStore } from 'react';
import type { HudSnapshot } from '../../types/game';

/** Max React HUD refresh rate (spec §7: ≤ 10 Hz). */
const HUD_MIN_INTERVAL_MS = 100;

type Listener = () => void;

/**
 * Bridges the canvas game loop and React without re-rendering the whole
 * GameScreen: the engine pushes snapshots at its own cadence, and subscribed
 * HUD components are notified at most every 100 ms (leading + trailing edge).
 */
export class HudStore {
  private snapshot: HudSnapshot;
  private readonly listeners = new Set<Listener>();
  private lastNotify = 0;
  private timer: number | null = null;

  constructor(initial: HudSnapshot) {
    this.snapshot = initial;
  }

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getSnapshot = (): HudSnapshot => this.snapshot;

  /** Called by the engine (any rate). */
  push(next: HudSnapshot): void {
    this.snapshot = next;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const wait = HUD_MIN_INTERVAL_MS - (now - this.lastNotify);
    if (wait <= 0) {
      this.flush(now);
    } else if (this.timer === null) {
      this.timer = window.setTimeout(() => {
        this.timer = null;
        this.flush(typeof performance !== 'undefined' ? performance.now() : Date.now());
      }, wait);
    }
  }

  /** Immediately publish (e.g. on run end / pause so overlays read fresh data). */
  flushNow(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.flush(typeof performance !== 'undefined' ? performance.now() : Date.now());
  }

  dispose(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.listeners.clear();
  }

  private flush(now: number): void {
    this.lastNotify = now;
    for (const l of this.listeners) l();
  }
}

export function useHud(store: HudStore): HudSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** Subscribe to a derived primitive so a component only re-renders when it changes. */
export function useHudSelector<T>(store: HudStore, select: (s: HudSnapshot) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.getSnapshot()),
    () => select(store.getSnapshot()),
  );
}
