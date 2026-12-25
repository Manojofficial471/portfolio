import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { Building, Plan } from './city';

/** Where the city is kept. */
export interface Store {
  all(): Promise<Building[]>;
  /** Gives the building the next free plot. */
  add(plan: Plan): Promise<Building>;
  remove(id: number): Promise<boolean>;
  /** Counts one use of [key], and says whether it is still within [max] for these [seconds]. */
  allow(key: string, max: number, seconds: number): Promise<boolean>;
}

// Vercel's Redis integration (Upstash) sets one of these pairs by itself.
const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(...commands: (string | number)[][]): Promise<unknown[]> {
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Redis answered ${res.status}`);
  const answers = (await res.json()) as { result?: unknown; error?: string }[];
  return answers.map((a) => {
    if (a.error) throw new Error(a.error);
    return a.result;
  });
}

const online: Store = {
  async all() {
    const [rows] = await redis(['HVALS', 'city']);
    return (rows as string[]).map((r) => JSON.parse(r) as Building).sort((a, b) => a.id - b.id);
  },
  async add(plan) {
    const [id] = await redis(['INCR', 'city:last']);
    const made = { id: id as number, ...plan };
    await redis(['HSET', 'city', made.id, JSON.stringify(made)]);
    return made;
  },
  async remove(id) {
    const [gone] = await redis(['HDEL', 'city', id]);
    return gone === 1;
  },
  async allow(key, max, seconds) {
    const [used] = await redis(['INCR', `city:${key}`], ['EXPIRE', `city:${key}`, seconds, 'NX']);
    return (used as number) <= max;
  },
};

// On your own computer, with no database set up, the city is a file.
const FILE = '.data/city.json';
type Saved = { last: number; city: Building[] };
const read = async (): Promise<Saved> => {
  try {
    return JSON.parse(await readFile(FILE, 'utf8'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { last: 0, city: [] };
    throw e;
  }
};
let turn: Promise<unknown> = Promise.resolve();
/** One change at a time, so two visitors never get the same plot. */
const change = <T>(f: (s: Saved) => T): Promise<T> => {
  const mine = turn.then(async () => {
    const s = await read();
    const out = f(s);
    await mkdir('.data', { recursive: true });
    await writeFile(FILE, JSON.stringify(s, null, 1));
    return out;
  });
  turn = mine.catch(() => {});
  return mine;
};
const local: Store = {
  all: async () => (await read()).city,
  add: (plan) =>
    change((s) => {
      const made = { id: ++s.last, ...plan };
      s.city.push(made);
      return made;
    }),
  remove: (id) =>
    change((s) => {
      const before = s.city.length;
      s.city = s.city.filter((b) => b.id !== id);
      return s.city.length < before;
    }),
  allow: async () => true,
};

/** Null on a live site whose database is not connected yet: the city then shows, but takes no new names. */
export const store: Store | null = url && token ? online : process.env.NODE_ENV === 'production' ? null : local;
/** Mixed into visitor fingerprints, so a stored one cannot be traced back to an address. */
export const salt = token ?? 'local';
