import * as THREE from 'three';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const FLOOR = -2.7;
const G = FLOOR + 0.07;
/** Where everything stands. The phone is at the origin. */
export const SPOT = { state: V(6, FLOOR, -3), mastA: V(11, FLOOR, -5), mastB: V(17, FLOOR, -7), server: V(21.5, FLOOR, -8.6), data: V(26, FLOOR, -10) };
export const MAST = 3.9;

const on = (v: THREE.Vector3, y = G) => V(v.x, y, v.z);
const topA = on(SPOT.mastA, FLOOR + MAST), topB = on(SPOT.mastB, FLOOR + MAST);

/** The two cables on the floor. Between them, a tap crosses the air. */
export const cableA = new THREE.CatmullRomCurve3([V(0, -2.1, 0), V(0.1, G + 0.1, 0), V(1.2, G, -0.2), V(3.4, G, -2.2), on(SPOT.state), V(8.4, G, -3.5), on(SPOT.mastA)], false, 'centripetal');
export const cableB = new THREE.CatmullRomCurve3([on(SPOT.mastB), V(19.2, G, -7.2), on(SPOT.server), V(23.8, G, -9.9), on(SPOT.data)], false, 'centripetal');
export const air = new THREE.QuadraticBezierCurve3(topA, V(14, FLOOR + MAST + 2.6, -6), topB);

const points = [
  ...cableA.getSpacedPoints(120),
  topA,
  ...air.getSpacedPoints(50),
  on(SPOT.mastB),
  ...cableB.getSpacedPoints(80),
];
const far: number[] = [0];
for (let i = 1; i < points.length; i++) far.push(far[i - 1] + points[i].distanceTo(points[i - 1]));

/** The whole way from the screen to the database, in metres of cable. */
export const END = far[far.length - 1];
export function along(d: number, out: THREE.Vector3) {
  const t = Math.min(END, Math.max(0, d));
  let lo = 0, hi = far.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (far[mid] <= t) lo = mid;
    else hi = mid;
  }
  return out.lerpVectors(points[lo], points[hi], (t - far[lo]) / (far[hi] - far[lo] || 1));
}
const nearest = (v: THREE.Vector3) => far[points.reduce((best, p, i) => (p.distanceToSquared(v) < points[best].distanceToSquared(v) ? i : best), 0)];

/** How far along the way each stop is. */
export const STOP = { state: nearest(on(SPOT.state)), mastA: nearest(topA), mastB: nearest(topB), server: nearest(on(SPOT.server)), data: END };
