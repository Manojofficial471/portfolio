/** What the page tells the 3D scenes. Read every frame, so moving a slider never re-renders React. */
export const stage = {
  /** 0 = a finished app · 1 = pulled apart into its widgets. */
  apart: 1,
  /** Which street card is in the middle, on screens that show one at a time. */
  card: 0,
  /** The tile whose row is being pointed at, or -1. */
  tile: -1,
  /** How far along the story the page is: 0 = opening, 1 = first chapter, and in between. */
  at: 0,
  /** True once the 3D world runs, so taps have something to travel through. */
  world: false,
};

/**
 * The small app inside the story. A tap counts at once, then travels to the database and back.
 * The 3D world moves the taps and reports here when one has been saved.
 */
export type Flow = { step: number; count: number; saved: number; online: boolean };
let now: Flow = { step: 0, count: 0, saved: 0, online: true };
const START = now;
const hearing = new Set<() => void>();
const set = (change: Partial<Flow>) => {
  now = { ...now, ...change };
  hearing.forEach((f) => f());
};
export const flow = {
  get: () => now,
  first: () => START,
  listen: (f: () => void) => {
    hearing.add(f);
    return () => void hearing.delete(f);
  },
  step: (step: number) => step !== now.step && set({ step }),
  tap: () => {
    set({ count: now.count + 1 });
    if (!stage.world && now.online) set({ saved: now.count });
  },
  save: (n: number) => set({ saved: Math.min(now.count, now.saved + n) }),
  online: (online: boolean) => {
    set({ online });
    if (!stage.world && online) set({ saved: now.count });
  },
};

/** The colour of touch. */
export const LIME = '#32cd32';

export const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * Math.min(dt, 0.05)));
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
