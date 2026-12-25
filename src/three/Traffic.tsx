'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Streets run between the blocks, this far apart, starting [FIRST] from the middle. */
export const APART = 5, FIRST = 2.5;
/** The middle line of every street within [reach]. */
export function streets(reach: number) {
  const all: number[] = [];
  for (let c = FIRST; c <= reach; c += APART) all.push(c, -c);
  return all;
}

const painted = (g: THREE.BufferGeometry, color: string) => {
  const out = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = out.attributes.position.count;
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return out;
};
const box = (color: string, w: number, h: number, d: number, x: number, y: number, z = 0) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color);
/** A cabin, narrower at the top. */
function cabin(color: string, w: number, h: number, d: number, x: number, y: number, lean: number) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * lean, p.getY(i), p.getZ(i) * 0.88);
  g.computeVertexNormals();
  return painted(g.translate(x, y + h / 2, 0), color);
}
const wheels = (xs: number[], z: number, r: number) => xs.flatMap((x) => [z, -z].map((zz) => painted(new THREE.CylinderGeometry(r, r, 0.03, 14).rotateX(Math.PI / 2).translate(x, r, zz), '#0c0c0d')));

/** All face along x. White parts take each car's own colour. */
const MODELS = {
  car: {
    body: () => mergeGeometries([box('#ffffff', 0.5, 0.075, 0.2, 0, 0.035), cabin('#1a2430', 0.28, 0.065, 0.185, -0.02, 0.11, 0.74), box('#ffffff', 0.19, 0.008, 0.15, -0.02, 0.173), ...wheels([0.15, -0.15], 0.095, 0.037)]),
    lamps: () => mergeGeometries([0.07, -0.07].flatMap((z) => [box('#fff6da', 0.012, 0.024, 0.04, 0.25, 0.07, z), box('#ff2a1c', 0.012, 0.024, 0.04, -0.25, 0.07, z)])),
  },
  auto: {
    body: () => mergeGeometries([box('#f7b512', 0.3, 0.075, 0.16, -0.01, 0.035), cabin('#f7b512', 0.08, 0.09, 0.13, 0.13, 0.05, 0.6), box('#17191c', 0.24, 0.03, 0.165, -0.03, 0.2), box('#17191c', 0.02, 0.1, 0.16, -0.14, 0.11), box('#17191c', 0.012, 0.1, 0.012, 0.085, 0.11, 0.07), box('#17191c', 0.012, 0.1, 0.012, 0.085, 0.11, -0.07), box('#5b2a1a', 0.05, 0.07, 0.13, -0.1, 0.11), ...wheels([-0.1], 0.075, 0.034), painted(new THREE.CylinderGeometry(0.034, 0.034, 0.025, 14).rotateX(Math.PI / 2).translate(0.13, 0.034, 0), '#0c0c0d')]),
    lamps: () => mergeGeometries([box('#fff6da', 0.012, 0.028, 0.034, 0.172, 0.085), box('#ff2a1c', 0.012, 0.02, 0.025, -0.162, 0.07, 0.06), box('#ff2a1c', 0.012, 0.02, 0.025, -0.162, 0.07, -0.06)]),
  },
};
const PAINT = ['#d8dde3', '#b3202c', '#1f5fae', '#30363d', '#e9e4d6', '#2e7d5b', '#7c8894'];

type Car = { along: 0 | 1; line: number; way: 1 | -1; at: number; top: number; speed: number; wait: number; x: number; z: number };
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/** Where the person walking is, so that drivers can stop for them. */
export type Person = { x: number; z: number; on: boolean };

function Fleet({ kind, count, reach, person, others }: { kind: keyof typeof MODELS; count: number; reach: number; person: Person; others: Car[] }) {
  const parts = useMemo(() => ({ body: MODELS[kind].body(), lamps: MODELS[kind].lamps() }), [kind]);
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts]);
  const body = useRef<THREE.InstancedMesh>(null!), lamps = useRef<THREE.InstancedMesh>(null!), wet = useRef<THREE.InstancedMesh>(null!);
  const half = reach + 3;

  const cars = useMemo(() => {
    const lines = streets(reach + 2);
    return Array.from({ length: count }, (): Car => {
      const top = kind === 'car' ? 0.75 + Math.random() * 0.35 : 0.6 + Math.random() * 0.2;
      return { along: Math.random() < 0.5 ? 0 : 1, line: lines[Math.floor(Math.random() * lines.length)], way: Math.random() < 0.5 ? 1 : -1, at: (Math.random() * 2 - 1) * half, top, speed: top, wait: 0, x: 0, z: 0 };
    });
  }, [count, reach, half, kind]);

  // Both fleets share the road, so each needs to know about the other.
  useEffect(() => {
    others.push(...cars);
    return () => {
      for (const c of cars) others.splice(others.indexOf(c), 1);
    };
  }, [cars, others]);

  useLayoutEffect(() => {
    const c = new THREE.Color();
    cars.forEach((_, i) => body.current.setColorAt(i, c.set(kind === 'car' ? PAINT[i % PAINT.length] : '#ffffff')));
    if (body.current.instanceColor) body.current.instanceColor.needsUpdate = true;
    // The three meshes move as one.
    lamps.current.instanceMatrix = wet.current.instanceMatrix = body.current.instanceMatrix;
  }, [cars, kind]);

  const tools = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05), { m, p, q, s, up } = tools;
    cars.forEach((c, i) => {
      const fx = c.along ? 0 : c.way, fz = c.along ? c.way : 0;
      let clear = true;
      const near = (x: number, z: number, far: number, side: number) => {
        const dx = x - c.x, dz = z - c.z, ahead = dx * fx + dz * fz;
        return ahead > 0.02 && ahead < far && Math.abs(dx * fz - dz * fx) < side;
      };
      if (person.on && near(person.x, person.z, 0.85, 0.2)) clear = false;
      else {
        const mine = others.indexOf(c);
        for (let j = 0; j < others.length && clear; j++) {
          const o = others[j];
          if (o === c || (o.along === c.along && o.way !== c.way)) continue;
          // Behind someone: keep back. At a crossing: one of the two gives way, but not for ever.
          if (o.along === c.along ? near(o.x, o.z, 0.8, 0.1) : j < mine && c.wait < 2.5 && near(o.x, o.z, 0.75, 0.45)) clear = false;
        }
      }
      c.wait = clear ? Math.max(0, c.wait - dt * 1.5) : c.wait + dt;
      c.speed = THREE.MathUtils.damp(c.speed, clear ? c.top : 0, clear ? 2.2 : 9, dt);
      c.at += c.way * c.speed * dt;
      if (Math.abs(c.at) > half) c.at = -c.way * half;
      // Traffic keeps left, as it does in Chennai.
      if (c.along) [c.x, c.z] = [c.line + c.way * 0.2, c.at];
      else [c.x, c.z] = [c.at, c.line - c.way * 0.2];
      const size = Math.min(1, (half - Math.abs(c.at)) * 1.2);
      q.setFromAxisAngle(up, c.along ? (-c.way * Math.PI) / 2 : c.way > 0 ? 0 : Math.PI);
      body.current.setMatrixAt(i, size > 0.02 ? m.compose(p.set(c.x, 0, c.z), q, s.setScalar(size)) : hidden);
    });
    body.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh key={`b${count}`} ref={body} args={[parts.body, undefined, count]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.35} metalness={0.25} />
      </instancedMesh>
      <instancedMesh key={`l${count}`} ref={lamps} args={[parts.lamps, undefined, count]} frustumCulled={false}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </instancedMesh>
      <group scale={[1, -1.6, 1]}>
        <instancedMesh key={`w${count}`} ref={wet} args={[parts.lamps, undefined, count]} frustumCulled={false}>
          <meshBasicMaterial vertexColors transparent opacity={0.45} depthWrite={false} side={THREE.DoubleSide} />
        </instancedMesh>
      </group>
    </>
  );
}

// ── People ─────────────────────────────────────────────────────────────────

function body() {
  const part = (g: THREE.BufferGeometry, kind: number, swing = 0, joint = 0) => {
    const out = g.index ? g.toNonIndexed() : g;
    out.setAttribute('part', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 3).map((_, i) => [kind, swing, joint][i % 3]), 3));
    return out;
  };
  return mergeGeometries([
    ...[1, -1].map((s) => part(new THREE.CylinderGeometry(0.013, 0.01, 0.1, 6).translate(0, 0.05, s * 0.014), 0, s, 0.1)),
    ...[1, -1].map((s) => part(new THREE.CylinderGeometry(0.008, 0.007, 0.075, 6).translate(0, 0.137, s * 0.036), 1, -s, 0.17)),
    part(new THREE.CylinderGeometry(0.025, 0.021, 0.085, 10).scale(0.75, 1, 1.15).translate(0, 0.137, 0), 1),
    part(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 6).translate(0, 0.186, 0), 2),
    part(new THREE.SphereGeometry(0.02, 12, 10).scale(0.95, 1.12, 0.9).translate(0.002, 0.209, 0), 2),
    part(new THREE.SphereGeometry(0.0212, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1, 1.1, 0.95).translate(-0.002, 0.213, 0), 3),
  ]);
}

const SHIRTS = ['#e2574c', '#3f8fd2', '#f0c04a', '#49a078', '#c86fb0', '#e8e4da', '#7a6fd0', '#e58a3c'];
const SKINS = ['#8d5a3b', '#6f4329', '#b07a55', '#c99572', '#583420'];

function People({ count, reach, time }: { count: number; reach: number; time: { value: number } }) {
  const base = useMemo(body, []);
  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
    const lines = streets(reach + 2), c = new THREE.Color();
    const give = (name: string, n: number, f: (i: number) => number[]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => f(i)).flat()), n));
    give('aRoad', 4, () => [Math.random() < 0.5 ? 0 : 1, lines[Math.floor(Math.random() * lines.length)] + (Math.random() < 0.5 ? 1 : -1) * (0.38 + Math.random() * 0.08), (Math.random() < 0.5 ? 1 : -1) * (0.1 + Math.random() * 0.08), Math.random()]);
    give('aShirt', 3, (i) => c.set(SHIRTS[i % SHIRTS.length]).toArray());
    give('aSkin', 4, (i) => [...c.set(SKINS[(i * 3) % SKINS.length]).toArray(), 0.88 + Math.random() * 0.2]);
    g.instanceCount = count;
    return g;
  }, [base, count, reach]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { time, edge: { value: 10 } },
        vertexShader: `
          uniform float time, edge; attribute vec3 part, aShirt; attribute vec4 aRoad, aSkin; varying vec3 vC, vN;
          void main() {
            float walked = mod(aRoad.w * edge * 2.0 + time * aRoad.z, edge * 2.0) - edge;
            float beat = (time * abs(aRoad.z)) * 62.0 + aRoad.w * 40.0;
            vec3 p = position, n = normal;
            float a = part.y * sin(beat) * 0.55, drop = part.z - p.y;
            if (abs(part.y) > 0.5) { p.x += sin(a) * drop; p.y = part.z - cos(a) * drop; }
            p.y += abs(cos(beat)) * 0.004;
            p *= aSkin.w * clamp((edge - abs(walked)) * 2.0, 0.0, 1.0);
            float way = sign(aRoad.z);
            p.xz *= way; n.xz *= way;
            if (aRoad.x > 0.5) { p.xz = vec2(-p.z, p.x); n.xz = vec2(-n.z, n.x); p += vec3(aRoad.y, 0.0, walked); }
            else p += vec3(walked, 0.0, aRoad.y);
            vC = part.x < 0.5 ? vec3(0.03, 0.04, 0.07) : part.x < 1.5 ? aShirt : part.x < 2.5 ? aSkin.rgb : vec3(0.012, 0.009, 0.008);
            vN = n;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `
          varying vec3 vC, vN;
          void main() {
            float sun = 0.4 + 0.5 * max(dot(normalize(vN), normalize(vec3(-0.5, 0.75, 0.6))), 0.0);
            gl_FragColor = vec4(vC * sun, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [time],
  );
  useEffect(() => {
    material.uniforms.edge.value = reach + 2.6;
  }, [material, reach]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

/** Dashes down the middle of each street, kerbs along the blocks, and crossings by the palace. */
function Markings({ reach }: { reach: number }) {
  const geometry = useMemo(() => {
    const p: number[] = [], half = reach + 2;
    const flat = (x: number, z: number, w: number, d: number, y = 0.004) => p.push(x - w, y, z - d, x - w, y, z + d, x + w, y, z + d, x - w, y, z - d, x + w, y, z + d, x + w, y, z - d);
    const lines = streets(half);
    for (const line of lines)
      for (let a = -half; a < half; a += 0.5) {
        // None where two streets meet.
        if (lines.some((l) => Math.abs(l - a) < 0.62)) continue;
        flat(line, a, 0.009, 0.1);
        flat(a, line, 0.1, 0.009);
      }
    for (const [x, z] of [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]) for (let i = -3; i <= 3; i++) x ? flat(x + i * 0.13, z, 0.038, 0.16) : flat(x, z + i * 0.13, 0.16, 0.038);
    const n = Math.ceil(reach / APART);
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        const x = i * APART, z = j * APART, r = 1.99;
        if (Math.abs(x) > reach || Math.abs(z) > reach) continue;
        for (const s of [1, -1]) {
          flat(x, z + s * r, r, 0.012, 0.006);
          flat(x + s * r, z, 0.012, r, 0.006);
        }
      }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }, [reach]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <meshBasicMaterial color="#7fa39d" transparent opacity={0.6} depthWrite={false} />
    </mesh>
  );
}

/** Everything that moves along the streets. */
export default function Traffic({ reach, person, time, calm }: { reach: number; person: Person; time: { value: number }; calm: boolean }) {
  const road = useRef<Car[]>([]).current;
  const long = streets(reach + 2).length * (reach + 3);
  const cars = Math.min(34, Math.round(long / 6)), autos = Math.min(20, Math.round(long / 9));
  return (
    <>
      <Markings reach={reach} />
      {!calm && (
        <>
          <Fleet kind="car" count={cars} reach={reach} person={person} others={road} />
          <Fleet kind="auto" count={autos} reach={reach} person={person} others={road} />
          <People count={Math.min(260, Math.round(long * 1.1))} reach={reach} time={time} />
        </>
      )}
    </>
  );
}
