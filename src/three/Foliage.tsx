'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { plot } from '@/lib/city';
import { PBR } from './night';

/** A building with ground around it for things to grow. [turn] counts quarter turns; [flat] walls can carry ivy up to [high]. */
export type Bed = { id: number; at: [number, number]; wide: number; high: number; turn: number; flat: boolean };

const GREENS = ['#2f6b23', '#3f7d2a', '#56913a', '#27591f', '#6d9a3c'], GRASS = ['#3d7a2c', '#5b9438', '#7aa548', '#2f6426'], IVY = ['#2f6b2c', '#3f7f33', '#558f3c', '#8f4a2a'];
const PETALS = ['#ff6f9f', '#ffd24a', '#fff3e2', '#c58bff', '#ff6a3d'];
/** Floats kept for each leaf, blade or petal. */
const PER = 16;

/** Grows everything from each plot's own number, so the city looks the same to everyone and on every visit. */
function grow(beds: Bed[], from: number, to: number, most: number) {
  const out: number[] = [], c = new THREE.Color(), d = new THREE.Vector3(), f = new THREE.Vector3();
  let seed = 1;
  const luck = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  const pick = (list: string[]) => c.set(list[Math.floor(luck() * list.length)]);
  // The plot being planted: everything below is measured from its middle and turns with it.
  let ox = 0, oz = 0, cos = 1, sin = 0;
  const leaf = (x: number, y: number, z: number, dir: THREE.Vector3, face: THREE.Vector3, long: number, broad: number, sway: number) => {
    const spin = (vx: number, vz: number) => [cos * vx + sin * vz, cos * vz - sin * vx];
    const [px, pz] = spin(x, z), [dx, dz] = spin(dir.x, dir.z), [fx, fz] = spin(face.x, face.z);
    out.push(ox + px, y, oz + pz, luck(), dx, dir.y, dz, long, fx, face.y, fz, broad, c.r, c.g, c.b, sway);
  };
  const grass = (x: number, y: number, z: number, blades: number, high: number) => {
    for (let i = 0; i < blades; i++) {
      const a = luck() * Math.PI * 2, lean = 0.15 + luck() * 0.5;
      pick(GRASS);
      leaf(x + (luck() - 0.5) * 0.09, y, z + (luck() - 0.5) * 0.05, d.set(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize(), f.set(-Math.cos(a), lean, -Math.sin(a)).normalize(), high * (0.6 + luck() * 0.7), 0.0055 + luck() * 0.004, 1);
    }
  };
  const shrub = (x: number, y: number, z: number, r: number, leaves: number, flowers: boolean) => {
    const petal = PETALS[Math.floor(luck() * PETALS.length)];
    for (let i = 0; i < leaves; i++) {
      // Spread evenly over a dome by the golden angle, then shaken a little.
      const up = (i + 0.5) / leaves, a = i * 2.39996 + luck() * 0.7, round = Math.sqrt(1 - up * up), far = r * (0.65 + luck() * 0.4);
      d.set(Math.cos(a) * round, up * 1.15 + 0.1, Math.sin(a) * round).normalize();
      const bloom = flowers && luck() < 0.22;
      if (bloom) c.set(petal);
      else pick(GREENS);
      f.set(d.x * 0.5 + (luck() - 0.5), 1, d.z * 0.5 + (luck() - 0.5)).normalize();
      leaf(x + d.x * far * 0.7, y + d.y * far * (bloom ? 1 : 0.8), z + d.z * far * 0.5, d, f, r * (bloom ? 0.3 : 0.46), r * (bloom ? 0.3 : 0.27), 0.35);
    }
  };
  /** Climbs one wall from a corner, thinning out as it goes. */
  const ivy = (wide: number, high: number) => {
    const side = luck() < 0.5 ? 1 : -1, wall = Math.floor(luck() * 2) ? 1 : -1, tall = Math.min(1.5, high) * (0.55 + luck() * 0.4), n = Math.round(190 * Math.min(1.4, tall + 0.3));
    for (let i = 0; i < n; i++) {
      const up = luck() ** 1.4, along = luck() ** 1.7 * (1 - up * 0.75) * wide * 0.85, wave = Math.sin(up * 9 + side) * 0.03;
      pick(IVY);
      const a = (luck() - 0.5) * 2.2;
      leaf(wall * (wide / 2 + 0.006), 0.03 + up * tall, side * (wide / 2 - along - 0.02) + wave, d.set(wall * 0.35, -Math.cos(a), Math.sin(a)).normalize(), f.set(wall, 0.35, 0).normalize(), 0.042 + luck() * 0.028, 0.034 + luck() * 0.016, 0.12);
    }
  };

  // In a very big city each plot grows a little less, so the total stays the same.
  const thin = Math.min(1, most / Math.max(1, beds.length * 265 + (to - from + 1) * 90 + 3500));
  const some = (n: number) => Math.max(3, Math.round(n * thin));

  for (const b of beds) {
    seed = (Math.abs(b.id) * 7919 + 101) % 2147483647;
    for (let i = 0; i < 4; i++) luck();
    [ox, oz] = b.at;
    cos = Math.cos((b.turn * Math.PI) / 2);
    sin = Math.sin((b.turn * Math.PI) / 2);
    for (let side = 0; side < 4; side++)
      for (const s of [-1, 1]) {
        const what = luck(), along = s * (0.3 + luck() * 0.24), out = 0.572;
        const [x, z] = [[along, out], [out, along], [along, -out], [-out, along]][side];
        if (what < 0.34) shrub(x, 0.02, z, 0.07 + luck() * 0.03, some(48), luck() < 0.55);
        else if (what < 0.85) grass(x, 0.02, z, some(18), 0.085);
      }
    if (b.flat && thin > 0.4 && luck() < 0.34) ivy(b.wide, b.high);
  }
  cos = 1;
  sin = 0;
  // Wild grass and a few flowers on plots still waiting for someone.
  for (let id = from; id <= to; id++) {
    seed = (id * 104729 + 7) % 2147483647;
    for (let i = 0; i < 4; i++) luck();
    [ox, oz] = plot(id);
    for (let i = 0; i < 4; i++) grass((luck() - 0.5) * 0.9, 0, (luck() - 0.5) * 0.9, some(16), 0.1);
    if (luck() < 0.5) shrub((luck() - 0.5) * 0.8, 0, (luck() - 0.5) * 0.8, 0.07, some(36), true);
  }
  // A trimmed border round the palace, open at the gate.
  ox = oz = 0;
  seed = 4242;
  for (let a = -1.8; a <= 1.8; a += 0.15) {
    for (const s of [-1, 1]) {
      if (s < 0 || Math.abs(a) > 0.45) shrub(a, 0, s * 1.84, 0.1, some(50), Math.round(a / 0.15) % 3 === 0);
      if (Math.abs(a) < 1.7) grass(s * 1.92, 0, a, some(18), 0.09);
    }
  }
  return new Float32Array(out);
}

/** One leaf, folded along its rib: [x across, y along, z fold]. */
const LEAF = [0, 0, 0, 0.5, 0.42, 0.12, 0, 0.45, 0, -0.5, 0.42, 0.12, 0, 1, 0], SIDES = [0, 1, 2, 0, 2, 3, 1, 4, 2, 3, 2, 4];

/** Grass, shrubs, flowers and ivy, all in a single drawing call. */
export default function Foliage({ beds, from, to, most, time, wind, far }: { beds: Bed[]; from: number; to: number; most: number; time: { value: number }; wind: { value: number }; far: { value: number } }) {
  const geometry = useMemo(() => {
    const all = new THREE.InstancedInterleavedBuffer(grow(beds, from, to, most), PER);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(LEAF, 3));
    g.setIndex(SIDES);
    ['aAt', 'aDir', 'aFace', 'aTone'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(all, 4, i * 4)));
    g.instanceCount = all.count;
    return g;
  }, [beds, from, to, most]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const look = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { time, wind, far },
        vertexShader: `
          uniform float time, wind; attribute vec4 aAt, aDir, aFace, aTone; varying vec3 vW, vTone; varying vec2 vLeaf; varying float vFar;
          void main() {
            vec3 side = normalize(cross(aDir.xyz, aFace.xyz));
            float y = position.y;
            // From high above a blade is thinner than a pixel and would only sparkle, so grass sinks away with distance.
            float seenFrom = distance(cameraPosition, aAt.xyz), stands = aTone.w > 0.9 ? 1.0 - smoothstep(10.0, 16.0, seenFrom) : 1.0;
            vec3 p = aAt.xyz + stands * (side * position.x * aFace.w + aDir.xyz * y * aDir.w + aFace.xyz * position.z * aFace.w);
            // Long leaves bow under their own weight.
            p.y -= y * y * aDir.w * 0.28 * stands * step(0.0, aDir.y);
            float gust = sin(time * 1.1 + aAt.x * 0.7 + aAt.z * 0.4) * 0.6 + sin(time * 3.1 + aAt.w * 6.28 + aAt.x * 4.0) * 0.4;
            p.xz += vec2(1.0, 0.5) * gust * wind * aTone.w * y * aDir.w * 0.3;
            vW = p; vTone = aTone.rgb * (0.8 + 0.4 * aAt.w); vLeaf = position.xy;
            vec4 seen = viewMatrix * vec4(p, 1.0); vFar = -seen.z;
            gl_Position = projectionMatrix * seen;
          }`,
        fragmentShader: `
          uniform float far; varying vec3 vW, vTone; varying vec2 vLeaf; varying float vFar;
          ${PBR}
          void main() {
            vec3 eye = normalize(cameraPosition - vW), n = facingOf(vW, eye);
            // Far off, leaves blend into one soft green instead of each catching the light.
            float away = smoothstep(7.0, 16.0, vFar);
            n = normalize(mix(n, vec3(0.0, 1.0, 0.0) + eye * 0.4, away));
            // Leaves shade the ones below, so light gathers at the tips. The rib is paler.
            vec3 c = mix(vTone, vec3(0.06, 0.16, 0.04), 0.55 * away) * mix(0.62 + 0.6 * vLeaf.y, 0.9, away) * (1.0 + 0.35 * (1.0 - smoothstep(0.03, 0.09, abs(vLeaf.x))));
            c = lightOn(Surface(c, 0.0, mix(0.48, 1.0, away), 0.04), n, eye, vW, 0.6);
            gl_FragColor = vec4(mix(c, vec3(0.0015, 0.0103, 0.0116), 0.7 * smoothstep(far * 0.9, far * 1.8, vFar)), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [time, wind, far],
  );
  useEffect(() => () => look.dispose(), [look]);
  return <mesh geometry={geometry} material={look} frustumCulled={false} />;
}
