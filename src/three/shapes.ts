import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Extra, Shape } from '@/lib/city';

/** What a surface is made of. The shader in City.tsx colours each one. */
export const KIND = { wall: 0, windows: 1, trim: 2, roof: 3, door: 4, leaf: 5, glow: 6, metal: 7, awning: 8, shopfront: 9, slab: 10, trunk: 11, crown: 12 } as const;
type Kind = keyof typeof KIND;

/** A height: a share of the building's own height, plus a fixed amount. So a door stays door-sized on any building. */
type Y = [share: number, plus: number];

/** Marks [g], whose y runs 0 to 1, to stretch between two heights. */
function part(g: THREE.BufferGeometry, kind: Kind, from: Y, to: Y, wide = 1) {
  const out = g.index ? g.toNonIndexed() : g;
  const p = out.attributes.position, n = p.count;
  const lift = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = p.getY(i);
    lift[i] = from[1] + (to[1] - from[1]) * t;
    p.setY(i, from[0] + (to[0] - from[0]) * t);
  }
  const all = (name: string, v: number[]) => out.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * v.length).map((_, i) => v[i % v.length]), v.length));
  out.setAttribute('lift', new THREE.BufferAttribute(lift, 1));
  all('kind', [KIND[kind]]);
  all('wide', [wide]);
  all('band', [...from, ...to]);
  return out;
}

const box = (w: number, d: number, kind: Kind, from: Y, to: Y, x = 0, z = 0) => part(new THREE.BoxGeometry(w, 1, d).translate(x, 0.5, z), kind, from, to, w);
const tube = (r: number, kind: Kind, from: Y, to: Y, x = 0, z = 0, r2 = r, sides = 28) => part(new THREE.CylinderGeometry(r2, r, 1, sides).translate(x, 0.5, z), kind, from, to, r * Math.PI * 2);
const dome = (r: number, kind: Kind, at: Y, high: number) => part(new THREE.SphereGeometry(r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1 / r, 1), kind, at, [at[0], at[1] + high]);
const door = (z = 0.5) => [box(0.3, 0.04, 'trim', [0, 0], [0, 0.31], 0, z + 0.01), box(0.22, 0.05, 'door', [0, 0.02], [0, 0.27], 0, z + 0.015)];

/** A roof with two slopes. */
function gable(w: number, d: number, from: Y, to: Y) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
  // Lit as if it had its real, lower height.
  const n = g.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i);
    v.set(v.x, v.y / 0.42, v.z).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return part(g, 'roof', from, to);
}

export const SHAPE: Record<Shape, () => THREE.BufferGeometry> = {
  tower: () =>
    mergeGeometries([
      box(1.06, 1.06, 'trim', [0, 0], [0, 0.05]),
      box(1, 1, 'windows', [0, 0.34], [1, 0]),
      box(1, 1, 'shopfront', [0, 0.05], [0, 0.34]),
      box(1.05, 1.05, 'trim', [0, 0.34], [0, 0.38]),
      ...door(),
      box(1.08, 1.08, 'trim', [1, -0.01], [1, 0.06]),
      box(0.94, 0.94, 'roof', [1, 0.06], [1, 0.065]),
      box(0.5, 0.5, 'wall', [1, 0.06], [1, 0.2]),
      box(0.56, 0.56, 'trim', [1, 0.2], [1, 0.23]),
    ]),
  round: () =>
    mergeGeometries([
      tube(0.54, 'trim', [0, 0], [0, 0.05]),
      tube(0.5, 'shopfront', [0, 0.05], [0, 0.34]),
      tube(0.53, 'trim', [0, 0.34], [0, 0.38]),
      tube(0.5, 'windows', [0, 0.34], [1, 0]),
      ...door(0.47),
      tube(0.54, 'trim', [1, -0.01], [1, 0.06]),
      dome(0.47, 'roof', [1, 0.05], 0.3),
    ]),
  steps: () =>
    mergeGeometries([
      box(1.06, 1.06, 'trim', [0, 0], [0, 0.05]),
      box(1, 1, 'shopfront', [0, 0.05], [0, 0.34]),
      box(1, 1, 'windows', [0, 0.34], [0.5, 0]),
      box(1.05, 1.05, 'trim', [0.5, -0.01], [0.5, 0.04]),
      box(0.76, 0.76, 'windows', [0.5, 0.04], [0.8, 0]),
      box(0.81, 0.81, 'trim', [0.8, -0.01], [0.8, 0.04]),
      box(0.5, 0.5, 'windows', [0.8, 0.04], [1, 0.12]),
      box(0.56, 0.56, 'trim', [1, 0.12], [1, 0.17]),
      ...door(),
    ]),
  house: () =>
    mergeGeometries([
      box(1.05, 1.05, 'trim', [0, 0], [0, 0.04]),
      box(1, 1, 'windows', [0, 0.02], [1, 0]),
      gable(1.22, 1.16, [1, -0.02], [1, 0.42]),
      box(0.13, 0.13, 'wall', [1, 0.05], [1, 0.47], 0.3, -0.25),
      box(0.17, 0.17, 'trim', [1, 0.47], [1, 0.5], 0.3, -0.25),
      ...door(),
    ]),
  shop: () => {
    const awning = new THREE.BoxGeometry(1.04, 1, 0.24).translate(0, 0.5, 0.6);
    // Slopes down towards the street.
    const p = awning.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.3 + (p.getZ(i) > 0.6 ? 0 : 0.7));
    return mergeGeometries([
      box(1.05, 1.05, 'trim', [0, 0], [0, 0.04]),
      box(1, 1, 'shopfront', [0, 0.04], [0, 0.44]),
      part(awning, 'awning', [0, 0.36], [0, 0.5]),
      box(1, 1, 'windows', [0, 0.44], [1, 0]),
      box(1.06, 1.06, 'trim', [1, -0.01], [1, 0.05]),
      box(0.7, 0.05, 'glow', [1, 0.08], [1, 0.22], 0, 0.45),
      box(0.76, 0.03, 'trim', [1, 0.05], [1, 0.25], 0, 0.42),
    ]);
  },
};

/** How far each roof rises above the walls, so extras stand on top of it. */
export const ROOF: Record<Shape, number> = { tower: 0.23, round: 0.34, steps: 0.17, house: 0.38, shop: 0.05 };

/** A branch from one point to another, thinner at its end. */
function limb(from: THREE.Vector3, to: THREE.Vector3, r: number, r2: number) {
  const way = to.clone().sub(from), long = way.length();
  const g = new THREE.CylinderGeometry(r2, r, long, 5, 1, true).translate(0, long / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate(from.x, from.y, from.z);
  return part(g, 'trunk', [0, 0], [0, 1]);
}

/**
 * Grows a tree [high] units tall: a trunk, branches reaching out by the golden angle, and a clump of leaves at the end of each.
 * The uv of a leaf is its own luck, for colour and flutter. A [far] tree has the same outline from far fewer pieces.
 */
function tree(x: number, z: number, high: number, leaves: number, branches = 6, far = false) {
  if (far) leaves = Math.round(leaves / 5);
  let seed = 7 + x * 31 + z * 17;
  const luck = () => ((seed = (Math.abs(Math.sin(seed * 12.9898 + 4.1)) * 43758.5453) % 1), seed);
  const p: number[] = [], n: number[] = [], uv: number[] = [];
  const size = (high * 1.5) / Math.sqrt(leaves), middle = new THREE.Vector3(x, high * 0.62, z);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const clumps = Array.from({ length: branches + 1 }, (_, i) => {
    // The last one is the top of the tree.
    if (i === branches) return { at: new THREE.Vector3(x, high * 0.8, z), r: high * 0.19, from: high * 0.55 };
    const turn = i * 2.39996 + luck() * 0.5, out = high * (0.15 + luck() * 0.06);
    return { at: new THREE.Vector3(x + Math.cos(turn) * out, high * (0.52 + (i / branches) * 0.2 + luck() * 0.04), z + Math.sin(turn) * out), r: high * (0.15 + luck() * 0.045), from: high * (0.32 + (i / branches) * 0.2) };
  });
  for (let i = 0; i < leaves; i++) {
    const { at, r } = clumps[i % clumps.length];
    const turn = luck() * Math.PI * 2, y = luck() * 1.75 - 0.75, flat = Math.sqrt(Math.max(0, 1 - y * y)), far = 0.7 + luck() * 0.42;
    out.set(Math.cos(turn) * flat, y, Math.sin(turn) * flat);
    const c = out.clone().multiplyScalar(r * far).add(at);
    // Two directions along the leaf, turned a random way.
    a.crossVectors(out, up).normalize().applyAxisAngle(out, luck() * Math.PI * 2);
    b.crossVectors(out, a).normalize().addScaledVector(out, luck() * 0.8 - 0.4);
    // Lit partly as one round crown, partly as its own clump.
    out.multiplyScalar(0.6).add(c.clone().sub(middle).normalize().multiplyScalar(0.4)).normalize();
    const tone = [luck(), luck()];
    const tip = (s: number, t: number) => p.push(c.x + (a.x * s + b.x * t) * size, c.y + (a.y * s + b.y * t) * size, c.z + (a.z * s + b.z * t) * size);
    for (const [s, t] of [[-1, 0], [0, -0.55], [1, 0], [-1, 0], [1, 0], [0, 0.55]]) {
      tip(s, t);
      n.push(out.x, out.y, out.z);
      uv.push(...tone);
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  crown.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  crown.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return [
    tube(high * 0.05, 'trunk', [0, 0], [0, high * 0.6], x, z, high * 0.022, far ? 4 : 8),
    ...(far ? [] : clumps).map(({ at, from }) => limb(new THREE.Vector3(x, from, z), at, high * 0.018, high * 0.007)),
    ...clumps.map(({ at, r }) => part(new THREE.SphereGeometry(r * 0.72, far ? 5 : 7, far ? 3 : 5).translate(at.x, at.y, at.z), 'crown', [0, 0], [0, 1])),
    part(crown, 'leaf', [0, 0], [0, 1]),
  ];
}
/** A big tree for the avenue around the palace. */
export const AVENUE = 1.25;
export const avenueTree = () => mergeGeometries(tree(0, 0, AVENUE, 720, 8));

/** The three small trees round a building. */
export const garden = (far: boolean) => mergeGeometries([...tree(-0.54, 0.54, 0.5, 200, 5, far), ...tree(0.54, 0.54, 0.58, 220, 5, far), ...tree(0.55, -0.5, 0.44, 180, 5, far)]);

export const EXTRA: Record<Exclude<Extra, 'none'>, () => THREE.BufferGeometry> = {
  flag: () => mergeGeometries([tube(0.013, 'metal', [1, 0], [1, 0.55], 0, 0, 0.013, 6), box(0.3, 0.015, 'glow', [1, 0.35], [1, 0.53], 0.16, 0)]),
  tank: () =>
    mergeGeometries([
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => box(0.025, 0.025, 'metal', [1, -0.05], [1, 0.12], x * 0.09, z * 0.09)),
      tube(0.15, 'metal', [1, 0.12], [1, 0.32], 0, 0, 0.15, 18),
      tube(0.16, 'trim', [1, 0.32], [1, 0.38], 0, 0, 0.03, 18),
    ]),
  trees: () => garden(false),
  star: () => {
    const r = 0.15, points = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2, d = i % 2 ? r * 0.45 : r;
      return new THREE.Vector2(Math.sin(a) * d, Math.cos(a) * d);
    });
    const star = new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 0.05, bevelEnabled: false }).translate(0, r, -0.025).scale(1, 1 / (2 * r), 1);
    return mergeGeometries([tube(0.013, 'metal', [1, 0], [1, 0.16], 0, 0, 0.013, 6), part(star, 'glow', [1, 0.14], [1, 0.14 + r * 2])]);
  },
};

/** The paving under a building. */
export const slab = () => box(1.24, 1.24, 'slab', [0, 0], [0, 0.02]);

/** A street lamp. Its light hangs over the road. */
export const LAMP = 0.62;
export const lamp = () =>
  mergeGeometries([
    tube(0.018, 'metal', [0, 0], [0, 0.05], 0, 0, 0.014, 8),
    tube(0.009, 'metal', [0, 0.05], [0, LAMP], 0, 0, 0.007, 8),
    box(0.16, 0.012, 'metal', [0, LAMP - 0.012], [0, LAMP], 0, 0),
    ...[-0.07, 0.07].map((x) => box(0.05, 0.03, 'glow', [0, LAMP - 0.032], [0, LAMP - 0.012], x, 0)),
  ]);
