'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Sight } from './crowd';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PBR } from './night';

/** Streets run between the blocks, this far apart, starting [FIRST] from the middle. */
export const APART = 5, FIRST = 2.5;
/** The middle line of every street within [reach]. */
export function streets(reach: number) {
  const all: number[] = [];
  for (let c = FIRST; c <= reach; c += APART) all.push(c, -c);
  return all;
}

/** How each part of a vehicle takes the light: rough, metal, and how much clear lacquer lies on top. Anything else is paint. */
const FINISH: Record<string, [number, number, number]> = {
  '#1a2430': [0.05, 0, 1], // glass
  '#0c0c0d': [0.88, 0, 0], // tyres
  '#c9ced4': [0.18, 1, 0], // chrome
  '#17191c': [0.8, 0, 0], // an auto's canvas roof
  '#5b2a1a': [0.5, 0, 0.15], // its seat
  '#8b7a4e': [0.85, 0, 0], // the driver's shirt
  '#744a30': [0.48, 0, 0], // skin
  '#15110f': [0.6, 0, 0], // hair
  '#e6dfb8': [0.5, 0, 0.3], // number plates
};
const PAINTWORK: [number, number, number] = [0.42, 0.35, 1];

const painted = (g: THREE.BufferGeometry, color: string) => {
  const out = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = out.attributes.position.count;
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  const finish = FINISH[color] ?? PAINTWORK;
  out.setAttribute('finish', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => finish[i % 3]), 3));
  return out;
};
const box = (color: string, w: number, h: number, d: number, x: number, y: number, z = 0) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color);
/** Joins parts into one, and lets neighbouring triangles share their corners, so the graphics chip has far fewer to work out. */
function joined(parts: THREE.BufferGeometry[]) {
  const all = mergeGeometries(parts);
  all.deleteAttribute('uv');
  return mergeVertices(all, 1e-5);
}
type Dot = [number, number];
/** A shape drawn from the side and given a width, its edges rounded and its corners smoothed. [lean] narrows it with height, from [foot] up. */
function solid(color: string, outline: THREE.Shape, wide: number, soft = 0.008, lean = 0, foot = 0, z = 0) {
  const raw = new THREE.ExtrudeGeometry(outline, { depth: wide - soft * 2, bevelEnabled: soft > 0, bevelSize: soft, bevelThickness: soft, bevelOffset: -soft, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, soft - wide / 2 + z);
  const p = raw.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - Math.max(0, p.getY(i) - foot) * lean));
  return painted(toCreasedNormals(raw, 0.7), color);
}
const drawn = (dots: Dot[]) => new THREE.Shape(dots.map(([x, y]) => new THREE.Vector2(x, y)));
const ball = (color: string, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => painted(new THREE.SphereGeometry(r, 10, 7).scale(sx, sy, sz).translate(x, y, z), color);
const rod = (color: string, r: number, from: [number, number, number], to: [number, number, number]) => {
  const a = new THREE.Vector3(...from), way = new THREE.Vector3(...to).sub(a), long = way.length();
  return painted(new THREE.CylinderGeometry(r, r, long, 6).translate(0, long / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate(...from), color);
};
/** A round tyre with a chrome hub showing on both sides. */
const wheel = (x: number, z: number, r: number, wide = 0.03) => [
  painted(new THREE.TorusGeometry(r * 0.74, r * 0.26, 6, 18).scale(1, 1, wide / (r * 0.52)).translate(x, r, z), '#0c0c0d'),
  painted(new THREE.CylinderGeometry(r * 0.6, r * 0.6, wide * 0.7, 14).rotateX(Math.PI / 2).translate(x, r, z), '#c9ced4'),
  painted(new THREE.CylinderGeometry(r * 0.2, r * 0.2, wide * 0.86, 8).rotateX(Math.PI / 2).translate(x, r, z), '#0c0c0d'),
];
const wheels = (xs: number[], z: number, r: number) => xs.flatMap((x) => [z, -z].flatMap((zz) => wheel(x, zz, r)));

/** One material for a whole vehicle; each part brings its own finish. */
function bodywork() {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.06 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 finish; varying vec3 vFinish;')
      // Only white parts take the car's own colour.
      .replace('#include <color_vertex>', '#include <color_vertex>\nvFinish = finish; if (color.g < 0.9) vColor.rgb = color.rgb;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFinish;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vFinish.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vFinish.y;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vFinish.z;');
  };
  return m;
}

/** The side of a car, with round openings for its wheels. */
function flank() {
  const o = new THREE.Shape(), r = 0.045;
  o.moveTo(-0.24, 0.034);
  for (const x of [-0.15, 0.15]) o.lineTo(x - r, 0.034).absarc(x, 0.037, r, Math.PI + 0.067, -0.067, true);
  o.lineTo(0.242, 0.034).quadraticCurveTo(0.253, 0.062, 0.242, 0.088).quadraticCurveTo(0.19, 0.11, 0.105, 0.114);
  o.lineTo(-0.175, 0.118).lineTo(-0.232, 0.112).quadraticCurveTo(-0.254, 0.08, -0.24, 0.034);
  return o;
}
/** The painted frame round a car's side windows. */
function frame() {
  const o = drawn([[-0.176, 0.112], [0.112, 0.11], [0.04, 0.176], [-0.115, 0.179]]);
  o.holes.push(drawn([[-0.142, 0.122], [-0.105, 0.169], [-0.038, 0.168], [-0.038, 0.12]]) as THREE.Path, drawn([[-0.026, 0.12], [-0.026, 0.168], [0.034, 0.167], [0.084, 0.119]]) as THREE.Path);
  return o;
}

/** All face along x. White parts take each car's own colour. */
const MODELS = {
  car: {
    body: () =>
      joined([
        solid('#ffffff', flank(), 0.2, 0.012),
        // Dark inside the wheel arches and under the floor.
        box('#0c0c0d', 0.42, 0.05, 0.15, 0, 0.03),
        solid('#1a2430', drawn([[-0.17, 0.108], [0.108, 0.106], [0.038, 0.173], [-0.112, 0.176]]), 0.172, 0.006, 3, 0.11),
        ...[1, -1].map((side) => solid('#ffffff', frame(), 0.006, 0, 3, 0.11, side * 0.0845)),
        solid('#ffffff', drawn([[-0.12, 0.172], [0.046, 0.169], [0.03, 0.182], [-0.045, 0.186], [-0.105, 0.183]]), 0.174, 0.004, 3, 0.11),
        // Bumpers, grille, number plates.
        ...[1, -1].map((end) => solid('#c9ced4', drawn([[end * 0.236, 0.038], [end * 0.254, 0.041], [end * 0.254, 0.052], [end * 0.236, 0.054]].slice(0).sort((a, b) => Math.atan2(a[1] - 0.046, a[0] - end * 0.245) - Math.atan2(b[1] - 0.046, b[0] - end * 0.245)) as Dot[]), 0.186, 0.003)),
        box('#0c0c0d', 0.006, 0.014, 0.075, 0.2455, 0.064),
        ...[1, -1].map((end) => box('#e6dfb8', 0.004, 0.012, 0.042, end * 0.2555, 0.04)),
        ...[1, -1].flatMap((side) => [
          // A mirror, a door line and two handles on each side.
          ball('#ffffff', 0.011, 0.078, 0.122, side * 0.106, 0.7, 0.75, 1),
          box('#0c0c0d', 0.0015, 0.066, 0.001, -0.032, 0.045, side * 0.1002),
          box('#c9ced4', 0.022, 0.004, 0.004, -0.056, 0.1, side * 0.1),
          box('#c9ced4', 0.022, 0.004, 0.004, 0.028, 0.1, side * 0.1),
        ]),
        ...wheels([0.15, -0.15], 0.088, 0.037),
      ]),
    lamps: () => joined([1, -1].flatMap((s) => [ball('#fff6da', 0.015, 0.238, 0.077, s * 0.072, 0.75, 0.75, 1.25), ball('#ff2a1c', 0.013, -0.238, 0.088, s * 0.078, 0.7, 0.85, 1.2)])),
  },
  auto: {
    body: () =>
      joined([
        // The tub: low doorway in the middle, a rounded nose in front.
        solid('#f7b512', new THREE.Shape().moveTo(-0.158, 0.04).lineTo(0.06, 0.034).lineTo(0.15, 0.052).quadraticCurveTo(0.176, 0.085, 0.142, 0.132).lineTo(0.112, 0.138).quadraticCurveTo(0.1, 0.07, 0.06, 0.056).lineTo(-0.02, 0.056).quadraticCurveTo(-0.045, 0.06, -0.05, 0.104).lineTo(-0.156, 0.108).closePath(), 0.158, 0.012),
        // A canvas hood over a thin frame, open at the sides.
        solid('#17191c', new THREE.Shape().moveTo(-0.158, 0.1).lineTo(-0.146, 0.1).quadraticCurveTo(-0.142, 0.19, -0.115, 0.203).lineTo(0.092, 0.207).lineTo(0.104, 0.214).quadraticCurveTo(-0.02, 0.236, -0.13, 0.217).quadraticCurveTo(-0.16, 0.2, -0.158, 0.1), 0.166, 0.005),
        solid('#1a2430', drawn([[0.119, 0.136], [0.124, 0.136], [0.1, 0.207], [0.095, 0.207]]), 0.12, 0.001),
        ...[1, -1].flatMap((s) => [
          rod('#c9ced4', 0.003, [0.124, 0.132, s * 0.066], [0.098, 0.208, s * 0.072]),
          rod('#17191c', 0.0035, [-0.045, 0.1, s * 0.074], [-0.04, 0.208, s * 0.074]),
          rod('#c9ced4', 0.0025, [0.092, 0.142, 0], [0.086, 0.144, s * 0.036]),
        ]),
        solid('#5b2a1a', new THREE.Shape().moveTo(-0.142, 0.1).lineTo(-0.07, 0.1).lineTo(-0.07, 0.116).lineTo(-0.12, 0.12).lineTo(-0.128, 0.168).lineTo(-0.142, 0.168).closePath(), 0.136, 0.004),
        box('#5b2a1a', 0.036, 0.034, 0.07, 0.012, 0.056),
        // The driver, in khaki.
        ball('#8b7a4e', 0.021, 0.014, 0.122, 0, 0.85, 1.7, 1.15),
        ball('#744a30', 0.0165, 0.018, 0.176, 0, 0.95, 1.12, 0.9),
        ball('#15110f', 0.0172, 0.0145, 0.181, 0, 1, 1, 0.95),
        ...[1, -1].map((s) => rod('#8b7a4e', 0.0062, [0.016, 0.14, s * 0.022], [0.084, 0.142, s * 0.028])),
        ...wheels([-0.1], 0.07, 0.034),
        ...wheel(0.13, 0, 0.034, 0.025),
      ]),
    lamps: () => joined([ball('#fff6da', 0.0155, 0.158, 0.098, 0, 0.7), ball('#ff2a1c', 0.0095, -0.157, 0.078, 0.06, 0.6), ball('#ff2a1c', 0.0095, -0.157, 0.078, -0.06, 0.6)]),
  },
};
/** The dark patch under something standing on the street: deepest in the middle, soft at its edge. */
const SHADE = { car: new THREE.PlaneGeometry(0.66, 0.36).rotateX(-Math.PI / 2).translate(0, 0.005, 0), auto: new THREE.PlaneGeometry(0.46, 0.3).rotateX(-Math.PI / 2).translate(0, 0.005, 0) };
const SHADE_LOOK = 'vec2 q = abs(vQ * 2.0 - 1.0); float d = 1.0 - smoothstep(0.25, 1.0, length(max(q - vec2(0.45, 0.3), 0.0)) * 1.5); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.78 * d * d);';
let patch: THREE.ShaderMaterial | undefined;
const shade = () =>
  (patch ??= new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vQ; void main() { ${SHADE_LOOK} }`,
  }));
const PAINT = ['#d8dde3', '#b3202c', '#1f5fae', '#30363d', '#e9e4d6', '#2e7d5b', '#7c8894'];

type Car = { along: 0 | 1; line: number; way: 1 | -1; at: number; top: number; speed: number; wait: number; x: number; z: number };
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/** Where the person walking is, so that drivers can stop for them. */
export type Person = { x: number; z: number; on: boolean };

function Fleet({ kind, count, reach, person, others }: { kind: keyof typeof MODELS; count: number; reach: number; person: Person; others: Car[] }) {
  const parts = useMemo(() => ({ body: MODELS[kind].body(), lamps: MODELS[kind].lamps() }), [kind]);
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts]);
  const look = useMemo(bodywork, []);
  useEffect(() => () => look.dispose(), [look]);
  const body = useRef<THREE.InstancedMesh>(null!), lamps = useRef<THREE.InstancedMesh>(null!), under = useRef<THREE.InstancedMesh>(null!), wet = useRef<THREE.InstancedMesh>(null!);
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
    // The four meshes move as one.
    lamps.current.instanceMatrix = under.current.instanceMatrix = wet.current.instanceMatrix = body.current.instanceMatrix;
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
      <instancedMesh key={`b${count}`} ref={body} args={[parts.body, look, count]} frustumCulled={false} />
      <instancedMesh key={`l${count}`} ref={lamps} args={[parts.lamps, undefined, count]} frustumCulled={false}>
        <meshBasicMaterial vertexColors color={[2.6, 2.6, 2.6]} toneMapped={false} />
      </instancedMesh>
      <instancedMesh key={`u${count}`} ref={under} args={[SHADE[kind], shade(), count]} frustumCulled={false} renderOrder={1} />
      <group scale={[1, -1.6, 1]}>
        <instancedMesh key={`w${count}`} ref={wet} args={[parts.lamps, undefined, count]} frustumCulled={false}>
          <meshBasicMaterial vertexColors transparent opacity={0.45} depthWrite={false} side={THREE.DoubleSide} />
        </instancedMesh>
      </group>
    </>
  );
}

// ── People ─────────────────────────────────────────────────────────────────

/** One person. From high above they are a few pixels tall, so [plain] ones will do there. */
function body(plain: boolean) {
  const part = (g: THREE.BufferGeometry, kind: number, swing = 0, joint = 0) => {
    const out = g.index ? g.toNonIndexed() : g;
    out.setAttribute('part', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 3).map((_, i) => [kind, swing, joint][i % 3]), 3));
    return out;
  };
  /** Turned on a lathe from [radius, height] pairs, bottom to top, then flattened. */
  const turned = (dots: Dot[], sides: number, sx = 1, sz = 1) => new THREE.LatheGeometry(dots.map(([r, y]) => new THREE.Vector2(r, y)), sides).scale(sx, 1, sz);
  const round = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, a = 8, b = 6) => new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z);
  if (plain)
    return joined([
      ...[1, -1].map((s) => part(new THREE.CylinderGeometry(0.013, 0.009, 0.1, 4, 1, true).translate(0, 0.05, s * 0.013), 0, s, 0.1)),
      part(new THREE.CylinderGeometry(0.026, 0.021, 0.085, 6).scale(0.75, 1, 1.3).translate(0, 0.137, 0), 1),
      part(new THREE.SphereGeometry(0.021, 6, 4).translate(0, 0.207, 0), 2),
      part(new THREE.SphereGeometry(0.0225, 6, 2, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(-0.002, 0.211, 0), 3),
    ]);
  return joined([
    ...[1, -1].flatMap((s) => [
      // A leg and its shoe, then a sleeve, a bare forearm and a hand.
      part(turned([[0.0082, 0.008], [0.0088, 0.03], [0.0102, 0.055], [0.0135, 0.09], [0.0125, 0.106]], 8).translate(0, 0, s * 0.0128), 0, s, 0.1),
      part(round(0.0105, 0.006, 0.0062, s * 0.0128, 1.75, 0.62, 0.85), 0, s, 0.1),
      part(turned([[0.0092, 0.134], [0.0095, 0.15], [0.0098, 0.163], [0.0065, 0.1735], [0, 0.176]], 8).translate(0, 0, s * 0.0315), 1, -s, 0.17),
      part(turned([[0.0045, 0.098], [0.0058, 0.115], [0.0068, 0.137]], 7).translate(0, 0, s * 0.0315), 2, -s, 0.17),
      part(round(0.0068, 0.001, 0.093, s * 0.0315, 0.85, 1.35, 0.6, 7, 5), 2, -s, 0.17),
      // An ear and an eye.
      part(round(0.0048, 0, 0.208, s * 0.0182, 0.7, 1.1, 0.5, 6, 4), 2),
      part(round(0.0024, 0.0178, 0.2125, s * 0.0068, 0.6, 1, 1, 6, 4), 3),
    ]),
    part(turned([[0.019, 0.092], [0.0215, 0.1], [0.0198, 0.122], [0.0232, 0.15], [0.0236, 0.163], [0.0175, 0.1745], [0.0085, 0.1795], [0, 0.18]], 14, 0.74, 1.22), 1),
    part(new THREE.CylinderGeometry(0.0072, 0.0082, 0.022, 8).translate(0, 0.184, 0), 2),
    part(round(0.0196, 0.001, 0.2095, 0, 0.95, 1.16, 0.9, 14, 10), 2),
    part(round(0.0036, 0.0198, 0.2065, 0, 0.9, 1.3, 0.8, 6, 4), 2),
    // Hair sits back from the forehead.
    part(new THREE.SphereGeometry(0.0208, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.54).rotateZ(0.42).scale(0.98, 1.14, 0.95).translate(-0.0012, 0.2115, 0), 3),
    // Only some people have these: long hair, and a long kurta.
    part(round(0.0165, -0.0115, 0.192, 0, 0.55, 1.75, 0.95, 10, 7), 4),
    part(turned([[0.0275, 0.066], [0.0245, 0.085], [0.0212, 0.108], [0.0205, 0.124]], 14, 0.78, 1.2), 5),
  ]);
}

const SHIRTS = ['#e2574c', '#3f8fd2', '#f0c04a', '#49a078', '#c86fb0', '#e8e4da', '#7a6fd0', '#e58a3c'];
const SKINS = ['#8d5a3b', '#6f4329', '#b07a55', '#c99572', '#583420'];

function People({ count, reach, time, plain }: { count: number; reach: number; time: { value: number }; plain: boolean }) {
  const bases = useMemo(() => ({ plain: body(true), full: body(false) }), []);
  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    const lines = streets(reach + 2), c = new THREE.Color();
    const give = (name: string, n: number, f: (i: number) => number[]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => f(i)).flat()), n));
    give('aRoad', 4, () => [Math.random() < 0.5 ? 0 : 1, lines[Math.floor(Math.random() * lines.length)] + (Math.random() < 0.5 ? 1 : -1) * (0.38 + Math.random() * 0.08), (Math.random() < 0.5 ? 1 : -1) * (0.1 + Math.random() * 0.08), Math.random()]);
    give('aShirt', 3, (i) => c.set(SHIRTS[i % SHIRTS.length]).toArray());
    give('aSkin', 4, (i) => [...c.set(SKINS[(i * 3) % SKINS.length]).toArray(), 0.88 + Math.random() * 0.2]);
    g.instanceCount = count;
    return g;
  }, [count, reach]);
  // Two groups share everyone: full figures for those close by, plain ones for the rest.
  const groups = useMemo(
    () =>
      [bases.full, bases.plain].map((base, i) => {
        const g = new THREE.InstancedBufferGeometry();
        g.setIndex(base.index);
        for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
        for (const k of ['aRoad', 'aShirt', 'aSkin']) g.setAttribute(k, (geometry.attributes[k] as THREE.InstancedBufferAttribute).clone().setUsage(THREE.DynamicDrawUsage));
        g.instanceCount = i ? count : 0;
        return g;
      }),
    [bases, geometry, count],
  );
  useEffect(() => () => [geometry, ...groups].forEach((g) => g.dispose()), [geometry, groups]);
  const sight = useMemo(() => new Sight(), []), next = useRef({ at: 0, groups: null as unknown, plain });
  useFrame(({ camera }) => {
    const n = next.current, fresh = n.groups !== groups || n.plain !== plain;
    // From above everyone is in view, and drawn plainly.
    if (plain && !fresh) return;
    if (!sight.moved(camera as THREE.PerspectiveCamera) && !fresh && time.value < n.at) return;
    next.current = { at: time.value + 0.5, groups, plain };
    const road = geometry.attributes.aRoad.array, edge = reach + 2.6, filled = [0, 0];
    for (let i = 0; i < count; i++) {
      // The same walk as in the shader below.
      const long = road[i * 4 + 3] * edge * 2 + time.value * road[i * 4 + 2], walked = long - Math.floor(long / (edge * 2)) * edge * 2 - edge;
      const [x, z] = road[i * 4] > 0.5 ? [road[i * 4 + 1], walked] : [walked, road[i * 4 + 1]];
      if (!plain && !sight.sees(x, z, 0.4)) continue;
      const to = plain || Math.hypot(x - sight.eye.x, z - sight.eye.z) > 8 ? 1 : 0;
      for (const k of ['aRoad', 'aShirt', 'aSkin']) (groups[to].attributes[k] as THREE.InstancedBufferAttribute).copyAt(filled[to], geometry.attributes[k] as THREE.InstancedBufferAttribute, i);
      filled[to]++;
    }
    groups.forEach((g, i) => {
      g.instanceCount = filled[i];
      for (const k of ['aRoad', 'aShirt', 'aSkin']) g.attributes[k].needsUpdate = true;
    });
  }, 0.5);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { time, edge: { value: 10 } },
        vertexShader: `
          uniform float time, edge; attribute vec3 part, aShirt; attribute vec4 aRoad, aSkin; varying vec3 vC, vN, vW, vP; varying float vPart;
          void main() {
            float walked = mod(aRoad.w * edge * 2.0 + time * aRoad.z, edge * 2.0) - edge;
            float beat = (time * abs(aRoad.z)) * 62.0 + aRoad.w * 40.0;
            vec3 p = position, n = normal;
            // Everyone is a little different: some have long hair, some wear a kurta.
            float who = fract(aRoad.w * 57.3), kind = part.x;
            if (kind > 4.5) { kind = 1.0; if (who < 0.35 || who > 0.75) p = vec3(0.0, 0.13, 0.0); }
            else if (kind > 3.5) { kind = 3.0; if (who < 0.55) p = vec3(0.0, 0.21, 0.0); }
            float a = part.y * sin(beat) * 0.55, drop = part.z - p.y;
            if (abs(part.y) > 0.5) {
              p.x += sin(a) * drop; p.y = part.z - cos(a) * drop;
              // Knees bend as the leg comes forward, elbows always a little.
              if (part.z < 0.15) { float low = max(drop - 0.045, 0.0), bend = max(0.0, cos(beat) * part.y); p.x -= low * bend * 0.75; p.y += low * bend * 0.3; }
              else p.x += max(drop - 0.035, 0.0) * 0.45;
            }
            p.y += abs(cos(beat)) * 0.004;
            p *= aSkin.w * clamp((edge - abs(walked)) * 2.0, 0.0, 1.0);
            float way = sign(aRoad.z);
            p.xz *= way; n.xz *= way;
            if (aRoad.x > 0.5) { p.xz = vec2(-p.z, p.x); n.xz = vec2(-n.z, n.x); p += vec3(aRoad.y, 0.0, walked); }
            else p += vec3(walked, 0.0, aRoad.y);
            vC = kind < 0.5 ? mix(vec3(0.03, 0.04, 0.07), vec3(0.13, 0.1, 0.07), step(0.6, fract(aRoad.w * 91.7))) : kind < 1.5 ? aShirt : kind < 2.5 ? aSkin.rgb : vec3(0.012, 0.009, 0.008);
            vN = n; vW = p; vP = position; vPart = kind;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `
          varying vec3 vC, vN, vW, vP; varying float vPart;
          ${PBR}
          void main() {
            vec3 n = normalize(vN), eye = normalize(cameraPosition - vW);
            float rim = pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 3.0);
            // Trousers, shirt, skin, hair.
            vec2 feel = vPart < 0.5 ? vec2(0.85, 0.04) : vPart < 1.5 ? vec2(0.78, 0.04) : vPart < 2.5 ? vec2(0.46, 0.028) : vec2(0.62, 0.04);
            Surface s = Surface(vC, 0.0, feel.x, feel.y);
            // Shoes are polished leather.
            if (vPart < 0.5 && vP.y < 0.0135) s = Surface(vec3(0.025, 0.014, 0.009), 0.0, 0.25, 0.05);
            else if (vPart < 1.5) {
              // Woven cloth, seen only from close by.
              float close = 1.0 - smoothstep(0.0004, 0.0014, fwidth(vP.y));
              s.base *= 1.0 + 0.05 * sin(vP.y * 2600.0) * sin((vP.x + vP.z) * 2600.0) * close;
            }
            else if (vPart > 2.5) {
              // Strands run down from the crown, so hair shines in broken streaks.
              float round = atan(vP.z, vP.x + 0.002), strand = sin(round * 47.0) * 0.5 + sin(round * 83.0 + 1.7) * 0.3 + sin(round * 131.0) * 0.2;
              s.base *= 1.0 + 0.5 * strand;
              s.rough += 0.14 * strand;
            }
            vec3 c = lightOn(s, n, eye, vW, 0.0);
            // Cloth has a soft bright edge; skin lets a little red through.
            if (vPart < 1.5) c += s.base * rim * 0.35;
            else if (vPart < 2.5) c += s.base * vec3(0.16, 0.05, 0.03) * (0.5 + rim);
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [time],
  );
  useEffect(() => {
    material.uniforms.edge.value = reach + 2.6;
  }, [material, reach]);
  // A soft dark patch under each person, walking along with them.
  const under = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry(), flat = new THREE.PlaneGeometry(0.13, 0.11).rotateX(-Math.PI / 2);
    g.index = flat.index;
    g.setAttribute('position', flat.attributes.position);
    g.setAttribute('uv', flat.attributes.uv);
    g.setAttribute('aRoad', geometry.attributes.aRoad);
    g.instanceCount = count;
    const look = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: material.uniforms,
      vertexShader: `
        uniform float time, edge; attribute vec4 aRoad; varying vec2 vQ;
        void main() {
          float walked = mod(aRoad.w * edge * 2.0 + time * aRoad.z, edge * 2.0) - edge;
          vec3 p = position * clamp((edge - abs(walked)) * 2.0, 0.0, 1.0); p.y = 0.007;
          p += aRoad.x > 0.5 ? vec3(aRoad.y, 0.0, walked) : vec3(walked, 0.0, aRoad.y);
          vQ = uv; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 vQ; void main() { ${SHADE_LOOK} }`,
    });
    return { g, look };
  }, [geometry, material, count]);
  useEffect(
    () => () => {
      under.g.dispose();
      under.look.dispose();
    },
    [under],
  );
  return (
    <>
      <mesh geometry={under.g} material={under.look} frustumCulled={false} renderOrder={1} />
      {groups.map((g, i) => (
        <mesh key={i} geometry={g} material={material} frustumCulled={false} />
      ))}
    </>
  );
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
export default function Traffic({ reach, person, time, calm, close }: { reach: number; person: Person; time: { value: number }; calm: boolean; close: boolean }) {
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
          <People count={Math.min(260, Math.round(long * 1.1))} reach={reach} time={time} plain={!close} />
        </>
      )}
    </>
  );
}
