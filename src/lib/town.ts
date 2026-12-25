import { PLAIN, type Building, type Plan } from './city';

/** What the page and the 3D city tell each other. */
export type Town = {
  city: Building[];
  /** loading, open for names, closed (no database yet), or not answering. */
  state: 'loading' | 'open' | 'closed' | 'broken';
  /** The building being planned in the form. */
  plan: Plan;
  /** This visitor's own building. */
  mine: Building | null;
  /** The building being looked at: a visitor's id, or a landmark's number below zero. 0 is the whole city, DRAFT the one being planned. */
  look: number;
  /** Down in the streets, full screen. */
  walking: boolean;
  /** The form for a new building is open. */
  designing: boolean;
};

/** The thumb stick, from -1 to 1 each way. Read every frame. */
export const pad = { x: 0, y: 0 };

export const DRAFT = -1000;

const START: Town = { city: [], state: 'loading', plan: PLAIN, mine: null, look: 0, walking: false, designing: false };
let now = START;
const hearing = new Set<() => void>();
const set = (change: Partial<Town>) => {
  now = { ...now, ...change };
  hearing.forEach((f) => f());
};

const KEY = 'my-building';
/** The shared list can be this far behind, so a new building may be missing from it at first. */
const SETTLE = 90_000;
type Kept = Building & { at: number };
const kept = (): Kept | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};
const keep = (b: Kept | null) => {
  try {
    if (b) localStorage.setItem(KEY, JSON.stringify(b));
    else localStorage.removeItem(KEY);
  } catch {
    // Private windows may refuse. The building still stands.
  }
};

export const town = {
  get: () => now,
  first: () => START,
  listen: (f: () => void) => {
    hearing.add(f);
    return () => void hearing.delete(f);
  },
  /** Changes the plan, and goes up close to see it. */
  plan: (change: Partial<Plan>) => set({ plan: { ...now.plan, ...change }, look: DRAFT }),
  look: (look: number) => look !== now.look && set({ look }),
  walk: (walking: boolean) => walking !== now.walking && set({ walking, look: 0 }),
  design: (designing: boolean) => set({ designing, look: designing ? DRAFT : 0 }),
  async load() {
    try {
      const res = await fetch('/api/city');
      if (!res.ok) throw new Error();
      const { open, city: rows } = (await res.json()) as { open: boolean; city: Building[] };
      const city = rows.map((b) => ({ ...PLAIN, ...b }));
      let mine = kept();
      if (open && mine && !city.some((b) => b.id === mine!.id)) {
        if (Date.now() - mine.at < SETTLE) city.push(mine);
        else keep((mine = null));
      }
      const same = city.length === now.city.length && city.every((b, i) => b.id === now.city[i].id);
      set({ state: open ? 'open' : 'closed', mine, city: same ? now.city : city });
    } catch {
      if (now.state === 'loading') set({ state: 'broken' });
    }
  },
  /** Returns what went wrong, if anything did. */
  async build(website: string): Promise<string | null> {
    try {
      const res = await fetch('/api/city', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...now.plan, website }) });
      const answer = await res.json();
      if (!res.ok) return answer.problem ?? 'That did not work. Please try again.';
      const made = answer as Building;
      keep({ ...made, at: Date.now() });
      set({ mine: made, designing: false, city: [...now.city.filter((b) => b.id !== made.id), made], look: made.id });
      return null;
    } catch {
      return 'No connection. Check your internet and try again.';
    }
  },
};
