'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { WET } from './wet';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** How much room the palace takes: wide, tall, deep. */
export const PALACE: [number, number, number] = [3.7, 6.1, 3.4];

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed();
const tube = (r: number, h: number, x: number, y: number, z: number, sides = 8, top = r) => new THREE.CylinderGeometry(top, r, h, sides).translate(x, y + h / 2, z).toNonIndexed();

/** An onion dome with its spire, as wide as [r] on each side of the middle. */
function onion(r: number, x: number, y: number, z: number) {
  const line = new THREE.SplineCurve([[0.8, 0], [1, 0.32], [0.93, 0.68], [0.6, 1.08], [0.2, 1.42], [0.05, 1.7]].map(([a, b]) => new THREE.Vector2(a * r, b * r)));
  return [
    new THREE.LatheGeometry(line.getPoints(26), 32).translate(x, y, z).toNonIndexed(),
    new THREE.SphereGeometry(r * 0.13, 12, 8).translate(x, y + r * 1.76, z).toNonIndexed(),
    new THREE.SphereGeometry(r * 0.08, 10, 8).translate(x, y + r * 1.97, z).toNonIndexed(),
    tube(r * 0.035, r * 0.45, x, y + r * 1.98, z, 6, 0.002),
  ];
}

/** A pointed arch standing on the ground line. */
function arch(w: number, h: number) {
  const s = new THREE.Shape(), r = w / 2, spring = h - w * 0.72;
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, spring);
  s.bezierCurveTo(r, spring + w * 0.42, r * 0.45, h - w * 0.12, 0, h);
  s.bezierCurveTo(-r * 0.45, h - w * 0.12, -r, spring + w * 0.42, -r, spring);
  return new THREE.ShapeGeometry(s, 8).toNonIndexed();
}

function build() {
  const stone: THREE.BufferGeometry[] = [], gold: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], cloth: THREE.BufferGeometry[] = [];

  /** A lit arch in a gold frame. [turn] counts quarter turns from the front, [out] is how far the wall is from the middle. */
  const window = (w: number, h: number, along: number, y: number, out: number, turn = 0) => {
    const place = (g: THREE.BufferGeometry, more: number, down: number) => g.translate(along, y - down, out + more).rotateY((turn * Math.PI) / 2);
    gold.push(place(arch(w * 1.32, h + w * 0.26), 0.012, 0.02));
    glow.push(place(arch(w, h), 0.024, 0));
  };
  const storey = (w: number, h: number, d: number, y: number, across: number, deep: number, tall: number) => {
    stone.push(box(w, h, d, 0, y, 0));
    gold.push(box(w + 0.1, 0.05, d + 0.1, 0, y + h - 0.02, 0));
    stone.push(box(w + 0.16, 0.06, d + 0.16, 0, y + h + 0.03, 0));
    for (const turn of [0, 1, 2, 3]) {
      const n = turn % 2 ? deep : across, side = turn % 2 ? d : w, out = (turn % 2 ? w : d) / 2;
      for (let i = 0; i < n; i++) window(0.19, tall, ((i + 0.5) / n - 0.5) * (side - 0.3), y + (h - tall) * 0.42, out, turn);
    }
  };

  // Broad steps, with a carpet running down them.
  stone.push(box(3.7, 0.12, 3.4, 0, 0, 0), box(3.4, 0.12, 3.1, 0, 0.12, 0), box(3.12, 0.1, 2.8, 0, 0.24, 0));
  cloth.push(box(0.5, 0.012, 0.16, 0, 0.12, 1.63), box(0.5, 0.012, 0.16, 0, 0.24, 1.48), box(0.5, 0.012, 0.3, 0, 0.34, 1.27), box(0.5, 0.12, 0.012, 0, 0, 1.706), box(0.5, 0.12, 0.012, 0, 0.12, 1.556), box(0.5, 0.1, 0.012, 0, 0.24, 1.406));

  // Three storeys, each smaller than the one below.
  storey(2.4, 1.35, 1.9, 0.34, 8, 6, 0.72);
  storey(1.62, 0.95, 1.3, 1.78, 6, 5, 0.54);
  stone.push(tube(0.62, 0.5, 0, 2.82, 0, 16));
  gold.push(tube(0.68, 0.06, 0, 3.3, 0, 16), tube(0.66, 0.05, 0, 2.84, 0, 16));
  for (let i = 0; i < 8; i++) {
    const g = arch(0.13, 0.3).translate(0, 2.94, 0.622).rotateY((i * Math.PI) / 4 + Math.PI / 16);
    glow.push(g);
  }
  gold.push(...onion(0.72, 0, 3.36, 0));

  // The gate, taller than the hall behind it.
  stone.push(box(1.02, 1.72, 0.34, 0, 0.34, 1.02));
  gold.push(box(1.1, 0.06, 0.42, 0, 2.04, 1.02));
  window(0.56, 1.22, 0, 0.34, 1.19);
  for (const x of [-0.42, 0.42]) gold.push(...onion(0.12, x, 2.1, 1.02));

  // Four towers with open lantern rooms.
  for (const x of [-1.36, 1.36])
    for (const z of [-1.12, 1.12]) {
      stone.push(tube(0.3, 0.2, x, 0.3, z), tube(0.24, 2.35, x, 0.4, z, 8, 0.2));
      for (const y of [1.2, 1.98]) gold.push(tube(0.255, 0.05, x, y, z));
      stone.push(tube(0.2, 0.1, x, 2.72, z, 8, 0.32));
      gold.push(tube(0.33, 0.04, x, 2.82, z));
      glow.push(tube(0.13, 0.34, x, 2.86, z));
      for (let i = 0; i < 8; i++) stone.push(tube(0.022, 0.36, x + Math.sin((i * Math.PI) / 4) * 0.24, 2.86, z + Math.cos((i * Math.PI) / 4) * 0.24, 5));
      stone.push(tube(0.34, 0.05, x, 3.2, z));
      gold.push(...onion(0.27, x, 3.25, z));
    }
  // Little domes on the corners of the second storey.
  for (const x of [-0.98, 0.98]) for (const z of [-0.74, 0.74]) gold.push(...onion(0.15, x, 1.76, z));

  const join = (list: THREE.BufferGeometry[]) => mergeGeometries(list);
  return { stone: join(stone), gold: join(gold), glow: join(glow), cloth: join(cloth) };
}

/** One part of the palace, upside down in the wet street. */
const mirrored = (color: string, glow: number, time: { value: number }) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { time, color: { value: new THREE.Color(color) }, glow: { value: glow } },
    vertexShader: `
      varying vec3 vW, vN;
      void main() {
        vW = vec3(position.x, -position.y, position.z); vN = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: `
      uniform float time, glow; uniform vec3 color; varying vec3 vW, vN; ${WET}
      void main() {
        float sun = mix(0.4 + 0.55 * max(dot(normalize(vN), normalize(vec3(-0.5, 0.75, 0.6))), 0.0), 1.0, glow);
        gl_FragColor = vec4(wet(color * sun, street(cameraPosition, vW), -vW.y, time), 1.0);
        #include <colorspace_fragment>
      }`,
  });

const FLAG = [0.62, 0.3] as const;

/** Mine: the one gold building in the city. */
export default function Palace({ calm, time: clock }: { calm: boolean; time: { value: number } }) {
  const g = useMemo(build, []);
  const below = useMemo(() => ({ stone: mirrored('#eadcc2', 0, clock), gold: mirrored('#f0b030', 0.25, clock), glow: mirrored('#ffd88a', 1, clock) }), [clock]);
  const spark = useRef<THREE.PointLight>(null!);
  const flag = useMemo(() => new THREE.PlaneGeometry(...FLAG, 14, 1).translate(FLAG[0] / 2, 0, 0), []);
  const halo = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d')!;
    const r = c.createRadialGradient(64, 64, 18, 64, 64, 64);
    r.addColorStop(0, '#ffc45ecc');
    r.addColorStop(0.45, '#ffb54540');
    r.addColorStop(1, '#ffb54500');
    c.fillStyle = r;
    c.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cv);
  }, []);
  const time = useRef(0);
  useFrame((_, dt) => {
    if (calm && time.current) return;
    time.current += Math.min(dt, 0.05);
    // A light circles the domes, so the gold keeps catching it.
    spark.current.position.set(Math.sin(time.current * 0.7) * 2.6, 5.2, Math.cos(time.current * 0.7) * 2.6);
    const p = flag.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 11 - time.current * 5) * 0.07 * (p.getX(i) / FLAG[0]));
    p.needsUpdate = true;
    flag.computeVertexNormals();
  });
  return (
    <>
      <directionalLight position={[-5, 9, 7]} intensity={1.15} color="#dfe8ff" />
      <pointLight ref={spark} position={[1.5, 5.2, 2.1]} intensity={16} distance={6} color="#fff0c8" />
      {(['stone', 'gold', 'glow'] as const).map((k) => (
        <mesh key={k} geometry={g[k]} material={below[k]} frustumCulled={false} />
      ))}
      <mesh rotation-x={-Math.PI / 2} position-y={0.008}>
        <planeGeometry args={[7.6, 7.6]} />
        <meshBasicMaterial map={halo} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh geometry={g.stone}>
        <meshStandardMaterial color="#eadcc2" roughness={0.75} emissive="#7a4a12" emissiveIntensity={0.22} />
      </mesh>
      <mesh geometry={g.gold}>
        <meshStandardMaterial color="#f0b030" metalness={1} roughness={0.24} emissive="#a35c00" emissiveIntensity={0.2} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={g.glow}>
        <meshBasicMaterial color={[1.9, 1.3, 0.5]} toneMapped={false} />
      </mesh>
      <mesh geometry={g.cloth}>
        <meshStandardMaterial color="#b0152f" roughness={0.9} emissive="#5a0010" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, 5.4, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 1.2, 8]} />
        <meshStandardMaterial color="#f0b030" metalness={0.8} roughness={0.3} emissive="#a35c00" emissiveIntensity={0.3} />
      </mesh>
      <mesh geometry={flag} position={[0.02, 5.82, 0]}>
        <meshStandardMaterial color="#d01c3c" roughness={0.8} emissive="#7a0018" emissiveIntensity={0.6} side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}
