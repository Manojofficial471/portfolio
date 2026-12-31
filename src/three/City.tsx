'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { APP_SQUARES, EXTRAS, LIGHTS, SHAPES, WALLS, plot, spot, square, type Extra, type Plan, type Shape } from '@/lib/city';
import { me, towers } from '@/lib/content';
import { GOLD, damp, still } from '@/lib/stage';
import { DRAFT, town } from '@/lib/town';
import Foliage, { type Bed } from './Foliage';
import Leaves, { type Tree } from './Leaves';
import Palace, { PALACE } from './Palace';
import Traffic, { APART } from './Traffic';
import Walk, { type Solid } from './Walk';
import type { SceneProps } from './kit';
import { Sight, arrange, crowd } from './crowd';
import { MOON } from './lens';
import { Beams, Glow, LEAN, NightLight, PBR, Road } from './night';
import { AVENUE, EXTRA, KIND, ROOF, SHAPE, avenueTree, garden, lamp, slab } from './shapes';
import { WET } from './wet';

/** A building as it is drawn. [size] is the walls only; roofs and extras go on top. */
type Lot = { id: number; name: string; note?: string; shape?: Shape; extra: Extra; light: string; body: string; at: [number, number]; size: [number, number, number]; top: number; dark?: boolean };

/** Steady "random" numbers, so a building looks the same to everyone. */
const luck = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const WIDE: Record<Shape, number> = { tower: 0.84, round: 0.94, steps: 0.96, house: 0.84, shop: 0.9 };
/** The lowest building of each shape, and what each extra step of height adds. */
const TALL: Record<Shape, [number, number]> = { tower: [0.92, 0.5], round: [0.92, 0.5], steps: [1.3, 0.5], house: [0.4, 0.25], shop: [0.5, 0.25] };
const EXTRA_TOP: Record<Extra, number> = { none: 0, flag: 0.55, tank: 0.38, trees: 0, star: 0.45 };

function lot(id: number, p: Plan, at: [number, number], dark = false): Lot {
  // A touch of difference, so a row of equal towers still has a skyline.
  const high = TALL[p.shape][0] + TALL[p.shape][1] * (p.tall - 1) + (luck(id) - 0.5) * 0.08;
  const wide = WIDE[p.shape];
  return { id, name: p.name, shape: p.shape, extra: p.extra, light: LIGHTS[p.light], body: WALLS[p.wall], at, size: [wide, high, wide], top: high + ROOF[p.shape] + EXTRA_TOP[p.extra], dark };
}

// The palace and my own apps are always there, whether or not anyone has visited yet.
const palace: Lot = { id: -100, name: me.name, note: 'This one is mine', extra: 'none', light: '', body: '', at: [0, 0], size: PALACE, top: PALACE[1] + 0.1 };
const LOOKS: [Shape, number][] = [['tower', 4], ['round', 5], ['steps', 4], ['steps', 5], ['tower', 5], ['round', 4]];
const landmarks: Lot[] = towers.slice(0, APP_SQUARES.length).map(({ name, kind }, i) => ({
  ...lot(-1 - i, { name, shape: LOOKS[i][0], tall: LOOKS[i][1], wall: 'night', light: 'white', extra: 'none' }, spot(...APP_SQUARES[i])),
  note: kind,
  body: '#1561b0',
}));

const uniforms = { time: { value: 0 }, hot: { value: 0 }, glint: { value: new THREE.Color(GOLD) }, far: { value: 60 }, wind: { value: 1 } };
const k = (name: keyof typeof KIND) => `is(${KIND[name]}.0)`;
/** The same shader draws the buildings, and draws them again upside down as their reflection in the street. */
const wallShader = {
  uniforms,
  side: THREE.DoubleSide,
  vertexShader: `
    uniform float time, wind;
    attribute float lift, kind, wide; attribute vec4 band;
    attribute vec2 aAt; attribute vec3 aSize, aLight, aBody; attribute vec4 aMisc; // born, id, quarter turns, dark
    varying vec3 vN, vLight, vBody; varying vec2 vUv, vGrid, vCells; varying vec4 vMisc; varying float vKind, vY, vFar; varying vec3 vW; varying vec2 vGround;
    void main() {
      vec3 p = vec3(position.x * aSize.x, position.y * aSize.y + lift, position.z * aSize.z);
      float a = aMisc.z * 1.5707963, c = cos(a), s = sin(a);
      mat2 turn = mat2(c, -s, s, c);
      vN = normal; vN.xz = turn * vN.xz; vGround = p.xz;
      vY = p.y; vKind = kind; vMisc = aMisc; vLight = aLight; vBody = aBody; vUv = uv;
      float low = band.x * aSize.y + band.y, high = band.z * aSize.y + band.w;
      vCells = vec2(max(2.0, floor(wide * aSize.x / 0.2 + 0.01)), max(0.0, floor((high - low) / 0.235 + 0.01)));
      vGrid = vec2(uv.x * vCells.x, (p.y - low) / max(high - low, 0.001) * vCells.y);
      p.xz = turn * p.xz;
      if (abs(kind - 5.0) < 0.5 || abs(kind - 12.0) < 0.5) {
        // The crown leans with the wind, and every leaf trembles on its own.
        float gust = sin(time * 1.1 + aAt.x * 0.7 + aAt.y * 0.4) * 0.6 + sin(time * 2.3 + aAt.y) * 0.25;
        p.xz += vec2(1.0, 0.5) * gust * 0.05 * p.y * wind;
        if (kind < 6.0) p += vec3(sin(time * 5.0 + uv.x * 40.0), cos(time * 6.1 + uv.y * 40.0), sin(time * 4.3 + uv.y * 30.0)) * 0.008 * wind;
      }
      vW = p + vec3(aAt.x, 0.0, aAt.y);
      #ifdef MIRROR
        vW.y = -vW.y;
      #endif
      vec4 seen = viewMatrix * vec4(vW, 1.0);
      vFar = -seen.z;
      gl_Position = projectionMatrix * seen;
    }`,
  fragmentShader: `
    uniform float time, hot, far; uniform vec3 glint;
    varying vec3 vN, vLight, vBody; varying vec2 vUv, vGrid, vCells; varying vec4 vMisc; varying float vKind, vY, vFar; varying vec3 vW; varying vec2 vGround;
    ${WET} ${PBR}
    // How far above white a lit window is. Pale lights need less than deep ones to look as bright.
    float lamp(vec3 light) { return 1.7 / (0.75 + dot(light, vec3(0.2126, 0.7152, 0.0722))); }
    float luck(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float inside(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
    /** Tilts [n] by a surface [h] high, so its bumps catch the light. */
    vec3 bumped(vec3 n, float h) {
      vec3 x = dFdx(vW), y = dFdy(vW), a = cross(y, n), b = cross(n, x);
      float d = dot(x, a);
      vec3 to = abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b);
      float size = length(to);
      return size > 1e-12 ? to / size : n;
    }
    /** Turns the part of a wall under [pane] into dark, smooth glass. */
    void glaze(inout Surface s, float pane, vec3 night) { s.base = mix(s.base, night, pane); s.rough = mix(s.rough, 0.07, pane); s.gloss = mix(s.gloss, 0.1, pane); }
    bool is(float k) { return abs(vKind - k) < 0.5; }
    void main() {
      vec3 n = normalize(vN);
      vec3 light = abs(hot - vMisc.y) < 0.5 ? glint : vLight;
      bool dark = vMisc.w > 0.5;
      float born = vMisc.x, lit = dark ? 0.0 : smoothstep(born, born + 0.6, time);
      vec3 night = vec3(0.008, 0.016, 0.03);
      // What this surface is made of, and the light it gives off itself.
      Surface s = Surface(vBody, 0.0, 0.82, 0.04);
      vec3 shine = vec3(0.0);
      // The building being pointed at turns gold all over.
      if (abs(hot - vMisc.y) < 0.5) s.base = mix(s.base, glint, 0.45);
      vec2 tile = vGrid;
      vec3 eye = normalize(cameraPosition - vW);
      #ifdef MIRROR
        vec2 ground = street(cameraPosition, vW);
        tile += vec2(0.07, 0.04) * ripple(ground, time);
        eye.y = -eye.y;
      #endif
      vec2 soft = fwidth(vGrid) * 0.75, softUv = fwidth(vUv) * 0.75;
      #ifdef MIRROR
        // Water blurs what it mirrors, more so further down.
        float blur = min(0.1 + vY * 0.12, 0.3);
        soft += blur; softUv += blur * 0.2;
      #endif
      if (${k('trim')}) { s.base = mix(vBody, vec3(0.75, 0.8, 0.88), 0.3); s.rough = 0.5; }
      else if (${k('roof')}) { s.base = vBody * 0.42; s.rough = 0.38; }
      else if (${k('leaf')}) { s.base = vUv.x < 0.86 ? mix(vec3(0.03, 0.2, 0.05), vec3(0.13, 0.4, 0.07), vUv.y) : mix(vec3(0.6, 0.3, 0.03), vec3(0.75, 0.16, 0.03), vUv.y); s.rough = 0.55; }
      else if (${k('crown')}) { s.base = vec3(0.012, 0.07, 0.025); s.rough = 0.95; }
      else if (${k('trunk')}) { s.base = vec3(0.13, 0.07, 0.035); s.rough = 0.95; }
      else if (${k('metal')}) { s.base = vec3(0.56, 0.6, 0.66); s.metal = 1.0; s.rough = 0.32; }
      else if (${k('slab')}) { s.base = vec3(0.018, 0.045, 0.047); s.rough = 0.45; }
      else if (${k('awning')}) { s.base = mix(light * 0.8, vec3(0.8), step(0.5, fract(vUv.x * 4.0))); s.rough = 0.9; }
      bool upright = abs(n.y) < 0.3;
      bool leaf = ${k('leaf')}, trunk = ${k('trunk')};
      #ifndef MIRROR
        if (leaf) {
          // Each leaf lies its own way within the round crown. Waxy on top, some more than others.
          // From far away the leaves blend together; one by one they would only sparkle.
          float away = smoothstep(7.0, 16.0, vFar);
          n = mix(n, facingOf(vW, eye), 0.45 * (1.0 - away));
          n /= max(length(n), 1e-3);
          s.rough = mix(0.34 + 0.3 * vUv.y, 1.0, away);
          s.base = mix(s.base, vec3(0.1, 0.27, 0.06), 0.6 * away);
          // Low in the crown, less sky gets through.
          s.base *= 0.72 + 0.28 * smoothstep(-0.7, 0.6, vN.y);
        }
        if (trunk) {
          // Bark: long ridges that run up the tree.
          float bark = wetNoise(vec2(vUv.x * 26.0, vY * 16.0)) * 0.7 + wetNoise(vec2(vUv.x * 60.0, vY * 50.0)) * 0.3;
          float close = 1.0 - smoothstep(0.004, 0.02, max(fwidth(vW.y), fwidth(vW.x) + fwidth(vW.z)));
          s.base *= mix(1.0, 0.45 + 1.1 * bark, close);
          n = bumped(n, bark * 0.012 * close);
        }
        // Plaster and stone are never quite even. Far away the grain would flicker, so it fades.
        if (vKind < 3.5 || ${k('slab')} || ${k('shopfront')}) {
          vec2 face = upright ? vec2(vW.x * n.z - vW.z * n.x, vW.y) : vW.xz;
          float step1 = max(fwidth(vW.x) + fwidth(vW.z), fwidth(vW.y));
          float grain = 0.0;
          if (step1 < 0.012) grain += (wetNoise(face * 90.0) - 0.5) * (1.0 - smoothstep(0.004, 0.012, step1));
          if (step1 < 0.1) grain += (wetNoise(face * vec2(14.0, 3.0)) - 0.5) * (1.0 - smoothstep(0.03, 0.1, step1));
          s.base *= 1.0 + 0.13 * grain;
          s.rough = clamp(s.rough + 0.22 * grain, 0.2, 1.0);
        }
      #endif
      if (${k('windows')} && upright && vCells.y > 0.5) {
        vec2 cell = floor(tile), at = fract(tile);
        float frame = inside(at.x, 0.14, 0.86, soft.x) * inside(at.y, 0.16, 0.88, soft.y);
        float pane = inside(at.x, 0.21, 0.79, soft.x) * inside(at.y, 0.23, 0.82, soft.y);
        // The bar down the middle only shows up close.
        pane *= 1.0 - (1.0 - smoothstep(0.02, 0.1, soft.x)) * inside(at.x, 0.47, 0.53, soft.x);
        float pick = luck(vec3(cell, vMisc.y * 0.37 + floor(n.x * 3.0 + n.z * 7.0 + 0.5) * step(vCells.x, 9.5)));
        float on = step(0.3, pick) * smoothstep(0.0, 0.25, time - born - pick * 1.8);
        // A planned building shows its colour in the bottom row; the rest waits for the switch.
        if (dark) on = cell.y < 0.5 ? 0.9 : 0.0;
        // Brighter towards the lamp, with a drawn curtain here and there. Some rooms are much brighter than others.
        float room = (0.62 + 0.55 * at.y * at.y - 0.35 * step(0.75, pick) * step(at.x, 0.45)) * (0.85 + 0.75 * fract(pick * 17.0));
        s.base = mix(s.base, mix(vBody, vec3(0.75, 0.8, 0.88), 0.22), frame);
        s.rough = mix(s.rough, 0.42, frame);
        glaze(s, pane, night);
        shine += light * room * on * pane * lamp(light);
      }
      if (${k('shopfront')} && upright) {
        float panes = max(3.0, floor(vCells.x * 0.75));
        float glass = inside(fract(vUv.x * panes), 0.06, 0.94, softUv.x * panes) * inside(vUv.y, 0.12, 0.92, softUv.y);
        float shelf = 1.0 - 0.45 * inside(vUv.y, 0.36, 0.42, softUv.y) - 0.35 * step(vUv.y, 0.36) * step(0.5, luck(vec3(floor(vUv.x * panes * 7.0), 1.0, vMisc.y)));
        // Lamps hang from the shop's ceiling.
        shelf *= 0.6 + 0.6 * vUv.y * vUv.y;
        glaze(s, glass, night);
        shine += light * shelf * (dark ? 0.35 : lit) * glass * lamp(light);
      }
      if (${k('door')} && upright) { s.base = vBody * 0.3; s.rough = 0.35; float open = dark ? 0.35 : lit; s.base *= 1.0 - open; shine += light * (0.55 + 0.4 * vUv.y) * open; }
      if (${k('glow')}) { s.base = vec3(0.0); shine += light * (dark ? 0.45 : 0.45 + 1.1 * lit * lamp(light)); }

      #ifdef MIRROR
        // Seen through ripples, the soft light is enough.
        vec3 c = s.base * (1.0 - 0.6 * s.metal) * (0.4 + 0.6 * max(dot(n, MOONWARD), 0.0) + palaceLight(vW) * step(vY, 6.0) * max(dot(n, palaceWay(vW)), 0.0));
      #else
        vec3 c = leaf || trunk ? lightOn(s, n, eye, vW, leaf ? 0.55 : 0.0) : skyOn(s, n, eye) + lampOn(s, n, eye, MOONWARD, MOONLIGHT) + (${k('slab')} ? vec3(0.0) : lampOn(wideOf(s), n, eye, palaceWay(vW), palaceLight(vW) * step(vY, 6.0)));
      #endif
      // Where a building meets the ground, each hides the sky from the other.
      #ifndef MIRROR
        if (${k('slab')}) c *= 1.0 - 0.8 * exp(-max(max(abs(vGround.x), abs(vGround.y)) - 0.5, 0.0) * 22.0);
        else if (vKind < 4.5 || ${k('shopfront')}) c *= 1.0 - 0.6 * exp(-vY * 15.0);
      #endif
      // Light from the windows spills over the foot of the building.
      if (!${k('slab')}) c += (s.base * 0.35 + 0.08) * light * lit * exp(-vY * 3.5) * (1.0 - 0.7 * exp(-vY * 18.0));
      c += shine;
      c = mix(c, vec3(0.0015, 0.0103, 0.0116), 0.7 * smoothstep(far * 0.9, far * 1.8, vFar));
      #ifdef MIRROR
        c = wet(c, ground, -vW.y, time);
      #endif
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
};
const glowShader = {
  uniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    attribute vec2 aAt; attribute vec3 aLight; attribute vec4 aMisc; varying vec2 vQ; varying vec3 vLight; varying vec4 vMisc;
    void main() {
      vQ = position.xz * 2.0; vLight = aLight; vMisc = aMisc;
      gl_Position = projectionMatrix * viewMatrix * vec4(position.x * 3.0 + aAt.x, 0.024, position.z * 3.0 + aAt.y, 1.0);
    }`,
  fragmentShader: `
    uniform float time, hot; uniform vec3 glint; varying vec2 vQ; varying vec3 vLight; varying vec4 vMisc;
    void main() {
      float d = max(0.0, 1.0 - length(vQ));
      float lit = vMisc.w > 0.5 ? 0.25 : smoothstep(vMisc.x, vMisc.x + 1.2, time);
      // The pool of light starts just past the shadow at the foot of the walls. Lamps have no walls.
      float foot = vMisc.y < -299.5 && vMisc.y > -300.5 ? 1.0 : 1.0 - 0.75 * exp(-max(max(abs(vQ.x), abs(vQ.y)) * 1.5 - 0.5, 0.0) * 16.0);
      gl_FragColor = vec4(abs(hot - vMisc.y) < 0.5 ? glint : vLight, d * d * 0.42 * lit * foot);
      #include <colorspace_fragment>
    }`,
};

const facing = ({ at: [x, z] }: Lot): [number, number] => (Math.abs(x) > Math.abs(z) ? [x, 0] : [0, z]);
const quarter = (l: Lot) => Math.round(Math.atan2(...facing(l)) / (Math.PI / 2));
const tint = new THREE.Color();
/** One drawing call for every building that shares a part. */
function instanced(base: THREE.BufferGeometry, lots: Lot[], born: Map<number, number>) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const [name, a] of Object.entries(base.attributes)) g.setAttribute(name, a);
  return crowd(
    g,
    [['aAt', 2], ['aSize', 3], ['aLight', 3], ['aBody', 3], ['aMisc', 4]],
    // Doors face away from the middle, so people looking in from outside see the front.
    lots.map((l) => [...l.at, ...l.size, ...tint.set(l.light).toArray(), ...tint.set(l.body).toArray(), born.get(l.id) ?? 0, l.id, quarter(l), l.dark ? 1 : 0]),
    // The pool of light round a building is wider than its walls.
    lots.map((l) => [...l.at, Math.max(l.top, 1.6) + 0.8]),
  );
}

// Trees line the street around the palace, leaving its gate open.
const S = 2.12;
const avenue: Lot[] = [[-S, -S], [S, -S], [S, S], [-S, S], [-S, -0.85], [-S, 0.85], [S, -0.85], [S, 0.85], [-0.95, -S], [0.95, -S], [-0.95, S], [0.95, S]].map(([x, z], i) => ({
  id: -200 - i, name: '', extra: 'none', light: LIGHTS.amber, body: '#000000', at: [x, z], size: [1, 1, 1], top: AVENUE,
}));
/** Past this, small trees are drawn from fewer pieces. */
const FAR_TREES = 11;
const avenueLeaves: Tree[] = avenue.map(({ at: [x, z] }) => [x, AVENUE, z, 0.38]);

/** Two lamps to a block, on opposite corners. The palace has trees there instead. */
function lamps(reach: number): Lot[] {
  const n = Math.ceil(reach / APART), all: Lot[] = [];
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      if ((!i && !j) || Math.abs(i * APART) > reach || Math.abs(j * APART) > reach) continue;
      for (const s of [1, -1]) all.push({ id: -300, name: '', extra: 'none', light: '#ffcf87', body: '#000000', at: [i * APART + s * 2.02, j * APART - s * 2.02], size: [1, 1, 1], top: 0 });
    }
  return all;
}

function Buildings({ lots, calm, mirror, reach }: { lots: Lot[]; calm: boolean; mirror: boolean; reach: number }) {
  const parts = useMemo<{ base: THREE.BufferGeometry; has: (l: Lot) => boolean; near?: number; far?: number }[]>(
    () => [
      { base: slab(), has: () => true },
      ...SHAPES.map((s) => ({ base: SHAPE[s](), has: (l: Lot) => l.shape === s })),
      ...EXTRAS.filter((e) => e !== 'none').map((e) => ({ base: EXTRA[e](), has: (l: Lot) => l.extra === e, far: e === 'trees' ? FAR_TREES : undefined })),
      { base: garden(true), has: (l) => l.extra === 'trees', near: FAR_TREES },
    ],
    [],
  );
  const wall = useMemo(() => new THREE.ShaderMaterial(wallShader), []);
  const mirrored = useMemo(() => new THREE.ShaderMaterial({ ...wallShader, defines: { MIRROR: 1 } }), []);
  const trees = useMemo(() => instanced(avenueTree(), avenue, new Map()), []);
  const glow = useMemo(() => ({ base: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), look: new THREE.ShaderMaterial(glowShader) }), []);
  const lit = useMemo(() => {
    const all = lamps(reach);
    return { at: all.map((l) => l.at), posts: instanced(lamp(), all, new Map()), pools: instanced(glow.base, all.map((l) => ({ ...l, dark: true })), new Map()) };
  }, [reach, glow]);
  useEffect(() => () => [lit.posts, lit.pools].forEach((g) => g.dispose()), [lit]);
  const falling = useMemo<Tree[]>(
    () => [
      ...avenueLeaves,
      ...lots.filter((l) => l.extra === 'trees').slice(-30).map(({ at }): Tree => [at[0], 0.5, at[1], 0.65]),
    ],
    [lots],
  );
  const born = useRef(new Map<number, number>()).current;
  const { drawn, halo } = useMemo(() => {
    // Lights come on one after another, but the last never waits long.
    const fresh = lots.filter((l) => !l.dark && !born.has(l.id));
    fresh.forEach((l, i) => born.set(l.id, calm ? -9 : uniforms.time.value + 0.2 + (i / fresh.length) * Math.min(2.5, fresh.length * 0.12)));
    const drawn = parts.map(({ base, has }, i) => {
      const mine = lots.filter(has);
      // An extra stands on top of the roof, and is the same size on every building.
      return instanced(base, i > SHAPES.length ? mine.map((l) => ({ ...l, size: [1, l.size[1] + ROOF[l.shape!], 1] as Lot['size'] })) : i ? mine : mine.map((l) => ({ ...l, size: [1, 1, 1] as Lot['size'] })), born);
    });
    return { drawn, halo: instanced(glow.base, lots, born) };
  }, [lots, calm, parts, glow, born]);
  useEffect(() => () => [...drawn, halo].forEach((g) => g.dispose()), [drawn, halo]);
  // Draw only what the camera can see. After the camera has moved (0), before the picture is made (1).
  const sight = useMemo(() => new Sight(), []), last = useRef<unknown[]>([]);
  useFrame(({ camera }) => {
    const fresh = last.current[0] !== drawn || last.current[1] !== lit;
    if (!sight.moved(camera as THREE.PerspectiveCamera) && !fresh) return;
    last.current = [drawn, lit];
    drawn.forEach((g, i) => arrange(g, sight, parts[i].near, parts[i].far));
    [halo, trees, lit.pools, lit.posts].forEach((g) => arrange(g, sight));
  }, 0.5);
  return (
    <>
      <mesh geometry={halo} material={glow.look} frustumCulled={false} />
      {drawn.map((g, i) => (
        <mesh key={i} geometry={g} material={wall} frustumCulled={false} />
      ))}
      <mesh geometry={trees} material={wall} frustumCulled={false} />
      <mesh geometry={lit.pools} material={glow.look} frustumCulled={false} />
      <mesh geometry={lit.posts} material={wall} frustumCulled={false} />
      <Beams at={lit.at} time={uniforms.time} far={uniforms.far} />
      {/* Everything but the paving, which lies flat. */}
      {mirror && [...drawn.slice(1), trees, lit.posts].map((g, i) => <mesh key={i} geometry={g} material={mirrored} frustumCulled={false} />)}
      {!calm && <Leaves trees={falling} time={uniforms.time} />}
    </>
  );
}

/** Marked plots still waiting for someone. */
function Plots({ from, to }: { from: number; to: number }) {
  const geometry = useMemo(() => {
    const p: number[] = [];
    for (let id = from; id <= to; id++) {
      const [x, z] = plot(id), r = 0.52;
      const c = [[-r, -r], [r, -r], [r, r], [-r, r]];
      c.forEach(([a, b], i) => p.push(x + a, 0.01, z + b, x + c[(i + 1) % 4][0], 0.01, z + c[(i + 1) % 4][1]));
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }, [from, to]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <lineBasicMaterial color="#2f6b68" />
    </lineSegments>
  );
}

function Sign({ lot: l, quiet, low }: { lot: Lot; quiet?: boolean; low?: boolean }) {
  const gl = useThree((s) => s.gl);
  // A home that never changes. Without it, a sign can be looked for in the wrong place when it is taken down.
  const home = useMemo(() => ({ current: gl.domElement.parentElement! }), [gl]);
  return (
    <Html portal={home} position={[l.at[0], low ? Math.min(0.42, l.top) : l.top + 0.12, l.at[1]]} zIndexRange={quiet ? [1, 0] : [3, 2]} style={{ pointerEvents: 'none' }}>
      <span className={`tag up ${quiet ? 'quiet' : ''}`}>
        {l.name}
        {l.note && !quiet && <small>{l.note}</small>}
      </span>
    </Html>
  );
}

const FOV = 28;

/** A moon and stars, for when you look up from the street. */
function Sky() {
  const stars = useMemo(() => {
    const p: number[] = [];
    for (let i = 0; i < 700; i++) {
      const a = luck(i) * Math.PI * 2, y = 0.04 + luck(i + 0.3) * 0.96, flat = Math.sqrt(1 - y * y);
      p.push(Math.cos(a) * flat * 180, y * 180, Math.sin(a) * flat * 180);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }, []);
  return (
    <>
      <points geometry={stars} frustumCulled={false}>
        <pointsMaterial color="#c9d8f0" size={1.7} sizeAttenuation={false} transparent opacity={0.75} depthWrite={false} />
      </points>
      <mesh position={MOON}>
        <sphereGeometry args={[7, 32, 24]} />
        {/* Brighter than white, so it glows. */}
        <meshBasicMaterial color={[2.1, 2, 1.75]} />
      </mesh>
    </>
  );
}

/** Where the camera stands on foot. City moves the real one there. */
const onFoot = new THREE.PerspectiveCamera();
const person = { x: 0, z: 0, on: false };

function Town({ lean, onSlow }: { lean: number; onSlow: () => void }) {
  const { city, plan, mine, look, state, walking, designing } = useSyncExternalStore(town.listen, town.get, town.first);
  const { camera, gl, size } = useThree();
  const calm = useMemo(still, []);
  const [hover, setHover] = useState(0);
  const [near, setNear] = useState<number[]>([]);
  // Plants come a moment later, so the page is ready to use sooner.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGrown(true), 900);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    uniforms.wind.value = calm ? 0 : 1;
  }, [calm]);
  const last = city.length ? city[city.length - 1].id : 0;
  const planning = designing && state === 'open' && !mine;

  const standing = useMemo(() => [...landmarks, ...city.map((b) => lot(b.id, b, plot(b.id)))], [city]);
  const beds = useMemo<Bed[]>(
    () => standing.map((l) => ({ id: l.id, at: l.at, wide: l.size[0], high: l.shape === 'steps' ? l.size[1] / 2 : l.size[1], turn: quarter(l), flat: l.shape !== 'round' })),
    [standing],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- typing a name should not rebuild the city
  const draft = useMemo(() => (planning ? lot(last + 1, { ...plan, name: '' }, plot(last + 1), true) : null), [planning, last, plan.shape, plan.tall, plan.wall, plan.light, plan.extra]);
  const lots = useMemo(() => (draft ? [...standing, draft] : standing), [standing, draft]);

  // Always show the ring being filled, and at least two rings around the middle.
  const ring = Math.max(3, Math.ceil((Math.sqrt(square(last + 1) + 1) - 1) / 2));
  const plots = (ring * 2 + 1) ** 2 - square(1);
  const reach = spot(ring, 0)[0] + 0.7;

  const view = useRef({ turn: 0.6, wish: 0.6, x: 0, z: 0, y: 1, away: 0, tilt: 0.5, held: false }).current;
  const wide = size.width > 900;
  const find = (id: number) => (id === DRAFT ? draft : id === palace.id ? palace : lots.find((l) => l.id === id)) ?? undefined;
  const chosen = find(hover || look);
  const seen = find(look);

  // Go round to the side that faces out, where nothing stands in the way.
  const from = seen && seen !== palace ? Math.atan2(...facing(seen)) + 0.5 : null;
  useEffect(() => {
    if (from === null) return;
    const lap = Math.PI * 2, gap = (((from - view.wish) % lap) + lap * 1.5) % lap;
    view.wish += gap - Math.PI;
  }, [from, view]);

  useEffect(() => {
    // The words sit on the left of a wide screen, so the city moves right.
    const cam = camera as THREE.PerspectiveCamera;
    if (wide && !walking) cam.setViewOffset(size.width, size.height, -size.width * 0.2, 0, size.width, size.height);
    else cam.clearViewOffset();
  }, [camera, size, wide, walking]);

  const solids = useMemo<Solid[]>(
    () => [
      ...[palace, ...lots].map((l) => ({ id: l.dark ? DRAFT : l.id, x: l.at[0], z: l.at[1], w: l.size[0] / 2, d: l.size[2] / 2 })),
      ...avenue.map((l) => ({ id: 0, x: l.at[0], z: l.at[1], w: 0.02, d: 0.02 })),
    ],
    [lots],
  );
  const passing = useCallback((ids: number[]) => setNear(ids.filter(Boolean)), []);

  // Going down to the street and coming back up are one smooth flight.
  const flight = useRef({ t: 1, at: new THREE.Vector3(), facing: new THREE.Quaternion(), fov: FOV, was: false }).current;

  useEffect(() => {
    if (walking) {
      setHover(0);
      return;
    }
    const el = gl.domElement;
    el.style.cursor = 'grab';
    const ray = new THREE.Raycaster(), at = new THREE.Vector2(), space = new THREE.Box3(), low = new THREE.Vector3(), top = new THREE.Vector3(), hit = new THREE.Vector3();
    const under = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(at.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      let best = Infinity, id = 0;
      for (const l of [palace, ...standing]) {
        space.set(low.set(l.at[0] - l.size[0] / 2, 0, l.at[1] - l.size[2] / 2), top.set(l.at[0] + l.size[0] / 2, l.top, l.at[1] + l.size[2] / 2));
        if (!ray.ray.intersectBox(space, hit)) continue;
        const d = hit.distanceTo(ray.ray.origin);
        if (d < best) [best, id] = [d, l.id];
      }
      return id;
    };
    let start = 0, before = 0, moved = false;
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button) return;
      view.held = true;
      moved = false;
      start = before = e.clientX;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (view.held) {
        if (Math.abs(e.clientX - start) > 6) moved = true;
        if (moved) view.wish -= (e.clientX - before) * 0.006;
        before = e.clientX;
      } else if (e.pointerType === 'mouse') {
        const id = under(e);
        el.style.cursor = id ? 'pointer' : 'grab';
        setHover(id);
      }
    };
    const up = (e: PointerEvent) => {
      if (view.held && !moved) town.look(under(e));
      view.held = false;
    };
    const stop = () => {
      view.held = false;
    };
    const leave = () => setHover(0);
    const all = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: stop, pointerleave: leave } as const;
    for (const [k, f] of Object.entries(all)) el.addEventListener(k, f as EventListener);
    return () => {
      for (const [k, f] of Object.entries(all)) el.removeEventListener(k, f as EventListener);
    };
  }, [camera, gl, standing, view, walking]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    uniforms.time.value += dt;
    const cam = camera as THREE.PerspectiveCamera;
    if (walking !== flight.was) {
      flight.was = walking;
      flight.t = calm ? 1 : 0;
      flight.at.copy(cam.position);
      flight.facing.copy(cam.quaternion);
      flight.fov = cam.fov;
    }
    uniforms.hot.value = hover;
    if (!calm && !view.held && !hover) view.wish += dt * (look === DRAFT ? 0 : 0.04);

    const room = Math.min(1, (size.width / size.height) * (wide ? 0.62 : 1));
    const away = seen ? (seen.top * 1.9 + 3.6) / Math.max(room, 0.7) : (reach * 1.12) / Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / room;
    const ease = calm ? 99 : 2.6;
    if (!view.away) view.away = away * (calm ? 1 : 1.25);
    view.away = damp(view.away, away, ease, dt);
    view.x = damp(view.x, seen ? seen.at[0] : 0, ease, dt);
    view.z = damp(view.z, seen ? seen.at[1] : 0, ease, dt);
    view.y = damp(view.y, seen ? seen.top * 0.55 : 1, ease, dt);
    view.tilt = damp(view.tilt, seen ? 0.36 : 0.5, ease, dt);
    view.turn = damp(view.turn, view.wish, calm ? 99 : 8, dt);
    uniforms.far.value = view.away + (seen ? 5 : 0);
    const flat = Math.cos(view.tilt) * view.away;
    camera.position.set(view.x + Math.sin(view.turn) * flat, view.y + Math.sin(view.tilt) * view.away, view.z + Math.cos(view.turn) * flat);
    camera.lookAt(view.x, view.y, view.z);
    if (walking) {
      cam.position.copy(onFoot.position);
      cam.quaternion.copy(onFoot.quaternion);
      uniforms.far.value = 13;
    }
    // A narrow phone needs a wider eye to feel the street on both sides.
    let fov = walking ? (size.width < size.height ? 78 : 62) : FOV;
    if (flight.t < 1) {
      flight.t = Math.min(1, flight.t + dt / 1.8);
      const e = THREE.MathUtils.smootherstep(flight.t, 0, 1);
      cam.position.lerpVectors(flight.at, cam.position, e);
      cam.quaternion.slerpQuaternions(flight.facing, cam.quaternion, e);
      fov = flight.fov + (fov - flight.fov) * e;
      uniforms.far.value = Math.max(uniforms.far.value, cam.position.y * 2);
    }
    const close = walking || flight.t < 1 ? 0.02 : 1;
    if (cam.fov !== fov || cam.near !== close) {
      cam.fov = fov;
      cam.near = close;
      cam.updateProjectionMatrix();
    }
  });

  return (
    <>
      <Plots from={1} to={plots} />
      <NightLight />
      <Road reach={reach} time={uniforms.time} far={uniforms.far} />
      <Glow light={!wide} street={walking} lean={lean} onSlow={onSlow} />
      {grown && lean < LEAN.plants && <Foliage beds={beds} from={last + (planning ? 2 : 1)} to={plots} most={wide ? 60000 : 22000} time={uniforms.time} wind={uniforms.wind} far={uniforms.far} />}
      <Palace calm={calm} time={uniforms.time} />
      {/* A very big city skips the reflections on a phone, to stay smooth. */}
      <Buildings lots={lots} calm={calm} mirror={lean < LEAN.plants && (wide || lots.length < 500)} reach={reach} />
      <Traffic reach={reach} person={person} time={uniforms.time} calm={calm} close={walking} />
      <Sky />
      {walking && <Walk solids={solids} reach={reach} person={person} calm={calm} pose={onFoot} onNear={passing} />}
      {walking && near.map((id) => find(id)).map((l) => l && l !== draft && <Sign key={`near${l.id}`} lot={l} low />)}
      {!walking && !seen && chosen !== palace && <Sign lot={palace} quiet />}
      {/* In a big city the names would pile up. Pointing at a building still shows its name. */}
      {wide && !walking && !seen && ring < 5 && landmarks.map((l) => l.id !== chosen?.id && <Sign key={l.id} lot={l} quiet />)}
      {draft && !walking && <Sign key="draft" lot={{ ...draft, name: plan.name.trim() || 'Your plot' }} />}
      {chosen && !walking && chosen !== draft && <Sign key="chosen" lot={chosen} />}
    </>
  );
}

export default function City({ active }: SceneProps) {
  const [lean, setLean] = useState(0);
  const slower = useCallback(() => setLean((n) => n + 1), []);
  // Small screens are dense: past this, more pixels cost a lot and show little.
  const sharp = useMemo(() => (matchMedia('(max-width: 900px)').matches ? 1.5 : 1.75), []);
  return (
    <Canvas flat dpr={[1, lean >= LEAN.sharp ? 1 : sharp]} frameloop={active ? 'always' : 'never'} camera={{ position: [0, 14, 30], fov: FOV, near: 1, far: 400 }} gl={{ alpha: true, antialias: false }} style={{ touchAction: 'pan-y', cursor: 'grab' }}>
      <Town lean={lean} onSlow={slower} />
    </Canvas>
  );
}
