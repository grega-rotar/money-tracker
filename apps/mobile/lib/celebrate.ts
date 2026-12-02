import { useSyncExternalStore } from "react";

/** One celebration (PRD playful redesign FR-10): shown by `CelebrationHost` in the root layout. */
export type Celebration = {
  /** Identifies the milestone; each key celebrates at most once per app session. */
  key: string;
  title: string;
  body: string;
};

let current: Celebration | null = null;
const fired = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

/**
 * Opens the celebration sheet, unless this milestone already celebrated in this app
 * session (module memory, so a reload starts a new session). Returns whether it opened.
 */
export function celebrate(c: Celebration): boolean {
  if (fired.has(c.key)) return false;
  fired.add(c.key);
  current = c;
  emit();
  return true;
}

export function dismissCelebration() {
  if (!current) return;
  current = null;
  emit();
}

/** The open celebration, or null. */
export function useCelebration(): Celebration | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
}

/** The streak milestone copy (PRD UI-010). */
export function streakCelebration(days: number): Celebration {
  return { key: `streak:${days}`, title: `${days}-day streak!`, body: `You've logged something ${days} days in a row.` };
}

/** Tests only: forget the session's celebrations. */
export function resetCelebrations() {
  fired.clear();
  current = null;
  emit();
}
