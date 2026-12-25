/** The city visitors build together: what a building is, where it stands, and which names may go on one. */
export const SHAPES = ['tower', 'round', 'steps', 'house', 'shop'] as const;
export type Shape = (typeof SHAPES)[number];

/** The colour of a building's windows. */
export const LIGHTS = { amber: '#ffb545', white: '#f2f6ff', blue: '#5cb3ff', pink: '#ff7eb0', violet: '#b592ff', red: '#ff6a55' } as const;
export type Light = keyof typeof LIGHTS;

/** Gold is missing on purpose: only the palace has it. */
export const WALLS = { night: '#2b4d76', brick: '#94492f', sand: '#a3875c', plum: '#623e7d', teal: '#1d6b6d', stone: '#74818f' } as const;
export type Wall = keyof typeof WALLS;

export const EXTRAS = ['none', 'flag', 'tank', 'trees', 'star'] as const;
export type Extra = (typeof EXTRAS)[number];

/** 1 is the lowest a building can be. */
export const TALLEST = 5;

export type Plan = { name: string; shape: Shape; tall: number; wall: Wall; light: Light; extra: Extra };
export type Building = Plan & { id: number };
export const PLAIN: Plan = { name: '', shape: 'tower', tall: 3, wall: 'night', light: 'amber', extra: 'none' };

/** Checks everything about a building except its name. */
export function readLooks(p: Record<string, unknown>): Omit<Plan, 'name'> | null {
  const { shape, tall, wall, light, extra } = p;
  const good =
    SHAPES.includes(shape as Shape) && EXTRAS.includes(extra as Extra) &&
    typeof wall === 'string' && Object.hasOwn(WALLS, wall) && typeof light === 'string' && Object.hasOwn(LIGHTS, light) &&
    Number.isInteger(tall) && (tall as number) >= 1 && (tall as number) <= TALLEST;
  return good ? { shape: shape as Shape, tall: tall as number, wall: wall as Wall, light: light as Light, extra: extra as Extra } : null;
}

export const NAME_MAX = 20;
/** Plots for visitors. More than this and older phones would struggle to draw it. */
export const CITY_MAX = 1500;

// Matched anywhere in the name, after undoing tricks like "sh1t" and "f.u.c.k".
const NEVER = ['fuck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'pussy', 'asshole', 'bastard', 'porn', 'hitler', 'rapist', 'motherf', 'chutiya', 'madarchod', 'bhenchod', 'behenchod', 'thevdiya', 'thevidiya', 'pundai', 'koothi'];
// These sit inside ordinary names, so only a whole word counts.
const NOT_ALONE = ['ass', 'cock', 'dick', 'sex', 'nazi', 'rape', 'slut', 'cum', 'fag', 'tits', 'punda', 'otha', 'kill', 'www', 'http', 'https', 'com'];
const SWAPS: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't' };

/** Tidies a name, or says why it cannot be used. */
export function readName(raw: unknown): { name: string } | { problem: string } {
  if (typeof raw !== 'string' || raw.length > 200) return { problem: 'Type your name first.' };
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!name) return { problem: 'Type your name first.' };
  if ([...name].length > NAME_MAX) return { problem: `Keep it to ${NAME_MAX} characters.` };
  if (!/^[\p{L}\p{M}\p{N} .'’-]+$/u.test(name) || !/\p{L}/u.test(name)) return { problem: 'Use letters, numbers and spaces only.' };
  if (/\p{M}{5,}/u.test(name)) return { problem: 'Use letters, numbers and spaces only.' };
  if (/\.\p{L}{2,}/u.test(name) || /\d{6,}/.test(name)) return { problem: 'Names only, please: no links or phone numbers.' };
  const plain = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[013457]/g, (d) => SWAPS[d]);
  const joined = plain.replace(/[^\p{L}]/gu, '');
  if (NEVER.some((w) => joined.includes(w)) || plain.split(/[^\p{L}]+/u).some((w) => NOT_ALONE.includes(w))) return { problem: 'Please pick a different name.' };
  return { name };
}

/** The [n]th square, counting outwards from the middle in rings. */
function spiral(n: number): [number, number] {
  if (n === 0) return [0, 0];
  const ring = Math.ceil((Math.sqrt(n + 1) - 1) / 2);
  const side = ring * 2;
  const k = n - (side - 1) ** 2;
  const along = k % side;
  return ([[ring, along + 1 - ring], [ring - 1 - along, ring], [-ring, ring - 1 - along], [along + 1 - ring, -ring]] as [number, number][])[Math.floor(k / side)];
}

/** Squares stand in blocks of three by three, with a street between blocks. */
const PLOT = 1.35, STREET = 0.95;
const onMap = (c: number) => c * PLOT + Math.floor((c + 1) / 3) * STREET;
export const spot = (x: number, z: number): [number, number] => [onMap(x), onMap(z)];

/** The palace fills the middle block. My apps stand around it, on these squares of the next ring. */
export const APP_SQUARES: [number, number][] = [[-2, 2], [0, 2], [2, 2], [-2, -2], [0, -2], [2, -2]];
const RING = Array.from({ length: 16 }, (_, i) => spiral(i + 9)).filter(([x, z]) => !APP_SQUARES.some((a) => a[0] === x && a[1] === z));
/** Counts the squares used before building [id], so the map knows how many rings are needed. */
export const square = (id: number) => id + 8 + APP_SQUARES.length;

/** Where building [id] stands. Ids start at 1 and fill the city from the inside out. */
export const plot = (id: number): [number, number] => spot(...(id <= RING.length ? RING[id - 1] : spiral(square(id))));
