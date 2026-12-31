import * as THREE from 'three';

/** Copies of one shape, all in a single drawing call. [all] keeps every copy; the buffer holds only those worth drawing now. */
type Crowd = { all: Float32Array; per: number; at: Float32Array; shown: number; sorted: number };

/** Gives [g] one row of numbers per copy. [parts] names them in order. [at] is x, z and how far each copy reaches. */
export function crowd(g: THREE.InstancedBufferGeometry, parts: [string, number][], rows: number[][], at: [number, number, number][]) {
  const per = parts.reduce((n, [, size]) => n + size, 0), all = new Float32Array(rows.flat());
  const buffer = new THREE.InstancedInterleavedBuffer(all.slice(), per).setUsage(THREE.DynamicDrawUsage);
  let from = 0;
  for (const [name, size] of parts) {
    g.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, from));
    from += size;
  }
  g.instanceCount = rows.length;
  g.userData.crowd = { all, per, at: new Float32Array(at.flat()), shown: -1, sorted: Infinity } satisfies Crowd;
  return g;
}

/** What the camera sees, with room to spare, so it only needs working out again after a real move. */
export class Sight {
  private loose = new THREE.PerspectiveCamera();
  private matrix = new THREE.Matrix4();
  private frustum = new THREE.Frustum();
  private ball = new THREE.Sphere();
  private facing = new THREE.Quaternion();
  readonly eye = new THREE.Vector3(1e9, 0, 0);

  /** True when the camera has moved or turned enough to look again. */
  moved(camera: THREE.PerspectiveCamera) {
    if (camera.position.distanceTo(this.eye) < Math.max(0.4, camera.position.y * 0.06) && camera.quaternion.angleTo(this.facing) < 0.06 && Math.abs(camera.fov + 14 - this.loose.fov) < 2) return false;
    this.loose.copy(camera, false);
    this.loose.fov = camera.fov + 14;
    this.loose.near = 0.01;
    this.loose.updateProjectionMatrix();
    this.loose.updateMatrixWorld(true);
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(this.loose.projectionMatrix, this.loose.matrixWorldInverse));
    this.eye.copy(camera.position);
    this.facing.copy(camera.quaternion);
    return true;
  }
  /** Reaches as far down as up, because the street mirrors what stands on it. */
  sees(x: number, z: number, r: number) {
    this.ball.center.set(x, 0, z);
    this.ball.radius = r + 0.5;
    return this.frustum.intersectsSphere(this.ball);
  }
}

const order: number[] = [];
let away = new Float32Array(256);

/** Keeps the copies in sight that are between [near] and [far] away, closest first so they hide what is behind them. */
export function arrange(g: THREE.InstancedBufferGeometry, sight: Sight, near = 0, far = Infinity) {
  const c = g.userData.crowd as Crowd, count = c.at.length / 3;
  if (away.length < count) away = new Float32Array(count * 2);
  order.length = 0;
  for (let i = 0; i < count; i++) {
    const x = c.at[i * 3], z = c.at[i * 3 + 1], d = Math.hypot(x - sight.eye.x, sight.eye.y, z - sight.eye.z);
    away[i] = d;
    if (d >= near && d < far && sight.sees(x, z, c.at[i * 3 + 2])) order.push(i);
  }
  // With everything in view, only the order can change, and that is worth new work only after a good part of a turn.
  const turn = Math.atan2(sight.eye.x, sight.eye.z), same = order.length === c.shown && (order.length === count || !order.length);
  if (same && Math.abs(Math.sin((turn - c.sorted) / 2)) < 0.2) return;
  c.shown = order.length;
  c.sorted = turn;
  g.instanceCount = order.length;
  if (!order.length) return;
  order.sort((a, b) => away[a] - away[b]);
  const buffer = (g.attributes[Object.keys(g.attributes).find((k) => (g.attributes[k] as THREE.InterleavedBufferAttribute).data instanceof THREE.InstancedInterleavedBuffer)!] as THREE.InterleavedBufferAttribute).data as THREE.InstancedInterleavedBuffer;
  order.forEach((from, to) => (buffer.array as Float32Array).set(c.all.subarray(from * c.per, (from + 1) * c.per), to * c.per));
  buffer.clearUpdateRanges();
  buffer.addUpdateRange(0, order.length * c.per);
  buffer.needsUpdate = true;
}
