'use client';

import { Suspense, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import { GOLD, damp, flow, stage, still } from '@/lib/stage';
import Layers from './Layers';
import Real, { Name, pair } from './Real';
import { Studio, useFont, usePicture, type SceneProps } from './kit';
import { END, FLOOR, MAST, SPOT, STOP, air, along, cableA, cableB } from './route';

type Stop = keyof typeof STOP;

/** What the parts of the world tell each other, every frame. */
const live = {
  /** How brightly each stop glows because a tap just reached it. */
  glow: { state: 0, mastA: 0, mastB: 0, server: 0, data: 0 } as Record<Stop, number>,
  /** 0 = the machine is under the floor · 1 = standing. */
  up: 0,
  ripple: (_x: number, _z: number, _size: number) => {},
};

// ── The floor: a field of dots that ripples like a tapped Flutter button ──────────

const RIPPLES = 8, COLS = 170, ROWS = 92, STEP = 0.32;

function Floor({ calm }: { calm: boolean }) {
  const geometry = useMemo(() => {
    const p = new Float32Array(COLS * ROWS * 3);
    for (let i = 0; i < COLS * ROWS; i++) p.set([(i % COLS) * STEP - 17, FLOOR, 8 - Math.floor(i / COLS) * STEP], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { time: { value: 0 }, scale: { value: 1 }, centre: { value: new THREE.Vector3() }, reach: { value: 12 }, waves: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) } },
        vertexShader: `
          uniform float time, scale, reach; uniform vec3 centre; uniform vec4 waves[${RIPPLES}];
          varying float glow, touch;
          void main() {
            vec3 p = position; float lift = 0.0;
            for (int i = 0; i < ${RIPPLES}; i++) {
              float age = time - waves[i].z;
              if (age < 0.0 || age > 2.6) continue;
              float off = distance(p.xz, waves[i].xy) - age * 4.2;
              lift += waves[i].w * exp(-off * off * 2.2) * (1.0 - age / 2.6);
            }
            p.y += lift * 0.34;
            float away = distance(p.xz, centre.xz) / reach;
            touch = clamp(lift * 1.6, 0.0, 1.0);
            glow = (0.34 + lift * 0.9) * smoothstep(1.0, 0.15, away);
            vec4 v = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = scale * (0.05 + lift * 0.05) / -v.z;
            gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: `
          varying float glow, touch;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(mix(vec3(0.27, 0.62, 0.58), vec3(1.0, 0.72, 0.12), touch), glow * smoothstep(0.5, 0.35, d));
          }`,
      }),
    [],
  );
  const clock = useRef(0);
  const next = useRef(0);

  useEffect(() => {
    live.ripple = (x, z, size) => {
      if (calm) return;
      (material.uniforms.waves.value as THREE.Vector4[])[next.current++ % RIPPLES].set(x, z, clock.current, size);
    };
  }, [material, calm]);

  useFrame((s, dt) => {
    clock.current += Math.min(dt, 0.05);
    const u = material.uniforms;
    u.time.value = clock.current;
    const cam = s.camera as THREE.PerspectiveCamera;
    u.scale.value = (s.size.height * s.gl.getPixelRatio()) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    u.centre.value.copy(view.look);
    u.reach.value = view.far * 1.05;
  });

  return (
    <>
      <points geometry={geometry} material={material} frustumCulled={false} />
      <mesh rotation-x={-Math.PI / 2} position={[10, FLOOR, -6]} onClick={(e) => e.delta < 8 && live.ripple(e.point.x, e.point.z, 1.2)}>
        <planeGeometry args={[90, 60]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  );
}

// ── The camera: one framing per chapter ──────────────────────────────────────────

type V3 = [number, number, number];
/** `tall` is the same moment framed for a phone held upright. */
type Shot = { look: V3; far: number; turn: number; rise: number; tall?: { look: V3; far: number } };
const SHOTS: Shot[] = [
  { look: [0.55, -0.1, 0], far: 11.6, turn: -0.1, rise: 0.1, tall: { look: [0.85, -0.1, 0], far: 18 } },
  // While both phones are built, the camera keeps the pair in view.
  { look: [1.22, 0, 0], far: 12.4, turn: -0.05, rise: 0.08, tall: { look: [1.22, 0, 0], far: 18.6 } },
  { look: [1.22, 0, 0], far: 11.9, turn: 0.08, rise: 0.12, tall: { look: [1.22, 0, 0], far: 18.6 } },
  { look: [1.22, 0, 0], far: 11.9, turn: -0.08, rise: 0.06, tall: { look: [1.22, 0, 0], far: 18.6 } },
  { look: [1.22, 0, 0], far: 11.9, turn: 0.06, rise: 0.1, tall: { look: [1.22, 0, 0], far: 18.6 } },
  { look: [1.22, 0, 0], far: 11.9, turn: -0.08, rise: 0.13, tall: { look: [1.22, 0, 0], far: 18.6 } },
  { look: [1.22, 0, 0], far: 11.9, turn: 0.06, rise: 0.1, tall: { look: [1.22, 0, 0], far: 18.6 } },
  { look: [5.9, -0.95, -3], far: 9, turn: 0.3, rise: 0.12, tall: { look: [6, -0.9, -3], far: 14 } },
  { look: [13.2, 0.1, -6], far: 14.5, turn: -0.28, rise: 0.1, tall: { look: [14, 0.4, -6], far: 28 } },
  { look: [21.5, -1.1, -8.6], far: 9, turn: 0.3, rise: 0.14, tall: { look: [21.5, -0.75, -8.6], far: 14.5 } },
  { look: [26, -1.5, -10], far: 8.2, turn: -0.2, rise: 0.22, tall: { look: [26, -1.2, -10], far: 14 } },
  { look: [8.5, -1.6, -3.2], far: 33, turn: -0.78, rise: 0.36, tall: { look: [10, -1.2, -3.8], far: 56 } },
];
/** Where the camera is looking right now, and from how far. */
const view = { look: new THREE.Vector3(), far: 12 };

function Eye({ calm }: { calm: boolean }) {
  const { camera, gl, size } = useThree();
  const hand = useRef({ x: 0, y: 0, down: false, turn: 0, rise: 0, fromX: 0, fromY: 0 });
  const pose = useRef({ at: stage.at, turn: 0, rise: 0 });
  const narrow = size.width <= 900;

  useEffect(() => {
    const h = hand.current, el = gl.domElement;
    const down = (e: PointerEvent) => Object.assign(h, { down: true, fromX: e.clientX, fromY: e.clientY });
    const move = (e: PointerEvent) => {
      if (h.down) {
        h.turn = THREE.MathUtils.clamp((h.fromX - e.clientX) * 0.005, -1.3, 1.3);
        h.rise = e.pointerType === 'mouse' ? THREE.MathUtils.clamp((e.clientY - h.fromY) * 0.003, -0.15, 0.8) : 0;
      } else if (e.pointerType === 'mouse' && !calm) {
        h.x = e.clientX / innerWidth - 0.5;
        h.y = e.clientY / innerHeight - 0.5;
      }
    };
    const up = () => Object.assign(h, { down: false, turn: 0, rise: 0 });
    el.addEventListener('pointerdown', down);
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, [gl, calm]);

  useFrame((s, dt) => {
    const p = pose.current, h = hand.current;
    p.at = calm ? Math.round(stage.at) : damp(p.at, stage.at, 5, dt);
    const i = Math.min(SHOTS.length - 2, Math.floor(p.at));
    // Rest on each chapter for a while, then travel.
    const k = THREE.MathUtils.smootherstep(p.at - i, 0.18, 0.82);
    const a = SHOTS[i], b = SHOTS[i + 1];
    const fa = (narrow && a.tall) || a, fb = (narrow && b.tall) || b;
    const mix = (x: number, y: number) => x + (y - x) * k;
    p.turn = damp(p.turn, h.turn, 6, dt);
    p.rise = damp(p.rise, h.rise, 6, dt);
    const t = calm ? 0 : s.clock.elapsedTime;
    const turn = mix(a.turn, b.turn) + p.turn + h.x * 0.22 + Math.sin(t * 0.35) * 0.025;
    const rise = Math.max(-0.12, mix(a.rise, b.rise) + p.rise + h.y * 0.12);
    // A tall screen shows less to each side, so it stands further back.
    const aspect = size.width / size.height;
    const back = narrow ? THREE.MathUtils.clamp(0.505 / aspect, 0.72, 1.2) : THREE.MathUtils.clamp(1.55 / aspect, 1, 1.35);
    // A short phone has less room under the words, so the pair stands further off.
    const short = narrow ? 1 + 0.4 * THREE.MathUtils.clamp((740 - size.height) / 170, 0, 1) : 1;
    view.far = mix(fa.far * (pair(i) ? short : 1), fb.far * (pair(i + 1) ? short : 1)) * back;
    view.look.set(mix(fa.look[0], fb.look[0]), mix(fa.look[1], fb.look[1]), mix(fa.look[2], fb.look[2]));
    camera.position.set(
      view.look.x + Math.sin(turn) * Math.cos(rise) * view.far,
      Math.max(FLOOR + 0.5, view.look.y + Math.sin(rise) * view.far),
      view.look.z + Math.cos(turn) * Math.cos(rise) * view.far,
    );
    camera.lookAt(view.look);
    // Leave room for the words: beside the subject on wide screens, under it on phones.
    const { width: w, height: hh } = size;
    (camera as THREE.PerspectiveCamera).setViewOffset(w, hh, narrow ? 0 : -w * 0.2, narrow ? -hh * (0.085 + 0.075 * Math.max(0, 1 - p.at * 1.5)) : 0, w, hh);

    live.up = calm ? +(p.at > 6.5) : damp(live.up, p.at > 6.3 ? 1 : 0, 3.2, dt);
  }, -1);
  return null;
}

// ── The taps, travelling ─────────────────────────────────────────────────────────

const POOL = 24, SPEED = 9;
/** `n` taps at `d` metres. `show` runs are there to illustrate a chapter and save nothing. */
type Run = { d: number; way: 1 | -1; n: number; until: number; show: boolean; wait: number };

function Taps({ calm }: { calm: boolean }) {
  const runs = useRef<Run[]>([]);
  const dots = useRef<(THREE.Group | null)[]>([]);
  const seen = useRef(flow.get());
  const last = useRef(0);

  useEffect(() => {
    stage.world = true;
    // Taps sent before this world was ready still have to be delivered.
    const { count, saved } = flow.get();
    if (count > saved) runs.current.push({ d: 0, way: 1, n: count - saved, until: END, show: false, wait: 0 });
    seen.current = flow.get();
    const stop = flow.listen(() => {
      const now = flow.get(), was = seen.current;
      seen.current = now;
      const all = runs.current;
      if (now.count > was.count) {
        const spare = all.length < POOL;
        const tail = all.find((r) => !r.show && r.way === 1);
        if (spare || !tail) all.push({ d: 0, way: 1, n: 1, until: END, show: false, wait: 0 });
        else tail.n++;
      }
      if (now.online && !was.online) all.filter((r) => r.way === 1 && !r.show && r.d === STOP.mastA).forEach((r, i) => (r.wait = i * 0.22));
      if (now.step !== was.step && !all.some((r) => !r.show)) {
        const from = ({ 7: [0, STOP.state], 8: [STOP.state, STOP.mastB], 9: [STOP.mastB, STOP.server], 10: [STOP.server, END] } as Record<number, [number, number]>)[now.step];
        runs.current = all.filter((r) => !r.show);
        if (from) runs.current.push({ d: from[0], way: 1, n: 0, until: from[1], show: true, wait: 0.5 });
        if (now.step === 11) runs.current.push({ d: END, way: -1, n: 0, until: 0, show: true, wait: 0.6 });
      }
    });
    return () => {
      stop();
      stage.world = false;
    };
  }, []);

  useFrame((s, dt) => {
    const step = Math.min(dt, 0.05);
    const online = flow.get().online;
    for (const k in live.glow) live.glow[k as Stop] = damp(live.glow[k as Stop], 0, 2.6, dt);
    let saved = 0;
    const keep: Run[] = [];
    for (const r of runs.current) {
      if ((r.wait -= step) > 0) {
        keep.push(r);
        continue;
      }
      const before = r.d;
      let d = before + r.way * (calm ? END : SPEED * (r.way < 0 ? 1.5 : 1) * step);
      // No internet: wait at the first mast.
      if (!online && before <= STOP.mastA && d >= STOP.mastA) d = STOP.mastA;
      for (const k in STOP) {
        const at = STOP[k as Stop];
        if (at !== before && (at - before) * (at - d) <= 0) {
          live.glow[k as Stop] = 1;
          const spot = SPOT[k as Stop];
          live.ripple(spot.x, spot.z, 0.8);
        }
      }
      r.d = d;
      const there = r.way > 0 ? d >= r.until : d <= r.until;
      if (!there) keep.push(r);
      else if (r.way > 0 && !r.show) {
        saved += r.n;
        keep.push({ d: END, way: -1, n: 0, until: 0, show: false, wait: 0.15 });
      } else if (r.way < 0) live.ripple(0, 0, 0.9);
    }
    runs.current = keep;
    if (saved) flow.save(saved);

    const t = s.clock.elapsedTime;
    let waiting = 0;
    dots.current.forEach((g, i) => {
      if (!g) return;
      const r = keep[i];
      g.visible = !!r && r.wait <= 0.3 && live.up > 0.5;
      if (!r) return;
      along(r.d, g.position);
      if (!online && r.d === STOP.mastA) {
        // The queue circles the mast while it waits.
        const a = t * 1.4 + waiting++ * 0.8;
        g.position.x += Math.cos(a) * 0.75;
        g.position.z += Math.sin(a) * 0.75;
      }
    });
    if (t - last.current > 2.6 && flow.get().step === 0 && !calm) {
      last.current = t;
      live.ripple(0, 0, 0.5);
    }
  });

  return (
    <>
      {Array.from({ length: POOL }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(el) => {
            dots.current[i] = el;
          }}
        >
          <mesh>
            <sphereGeometry args={[0.14, 16, 12]} />
            <meshBasicMaterial color={GOLD} toneMapped={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.27, 16, 12]} />
            <meshBasicMaterial color={GOLD} transparent opacity={0.22} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ── The machine behind the screen ────────────────────────────────────────────────

/** Something standing on the floor that rises when the story reaches it. */
function Standing({ at, name, term, top, children }: { at: Stop; name?: string; term?: string; top: number; children: ReactNode }) {
  const group = useRef<THREE.Group>(null!);
  const label = useRef<HTMLSpanElement>(null);
  const gl = useThree((s) => s.gl);
  const home = useMemo(() => ({ current: gl.domElement.parentElement! }), [gl]);
  useFrame(() => {
    group.current.position.y = FLOOR - (1 - live.up) * 5.5;
    group.current.visible = live.up > 0.02;
    if (label.current) label.current.style.opacity = flow.get().step >= 7 ? String(live.up) : '0';
  });
  return (
    <group ref={group} position={SPOT[at]} visible={false}>
      {children}
      {name && (
        <Html portal={home} position={[0, top, 0]} zIndexRange={[1, 0]}>
          <span ref={label} className={`tag up ${at}`} style={{ opacity: 0 }}>
            {name}
            {term && <small>{term}</small>}
          </span>
        </Html>
      )}
    </group>
  );
}

const Dark = ({ color = '#0a5a58' }: { color?: string }) => <meshStandardMaterial color={color} metalness={0.5} roughness={0.4} />;

/** A material that lights up when a tap reaches [at]. */
function Glow({ at, idle = 0.12, when = 0, per = 0 }: { at: Stop; idle?: number; when?: number; per?: number }) {
  const m = useRef<THREE.MeshBasicMaterial>(null!);
  useFrame(() => {
    const g = live.glow[at];
    const v = idle + (1 - idle) * Math.min(1, Math.max(0, g * (1 + per) - when * per));
    m.current.color.set(GOLD).multiplyScalar(v);
  });
  return <meshBasicMaterial ref={m} toneMapped={false} />;
}

function Board() {
  const font = useFont();
  const { count } = useSyncExternalStore(flow.listen, flow.get, flow.first);
  const digits = String(count).padStart(3, '0').slice(-3);
  return (
    <>
      <RoundedBox args={[3, 1.6, 0.34]} radius={0.14} position-y={1.75}>
        <Dark color="#0a5a58" />
      </RoundedBox>
      {[0, 1, 2].map((i) => (
        <Flap key={i} x={(i - 1) * 0.92} digit={digits[i]} font={font} />
      ))}
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} position={[x, 0.5, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 1, 12]} />
          <Dark />
        </mesh>
      ))}
      <RoundedBox args={[2.6, 0.16, 1]} radius={0.06} position-y={0.08}>
        <Dark />
      </RoundedBox>
      <mesh position={[0, 0.18, 0.4]}>
        <boxGeometry args={[2.2, 0.03, 0.05]} />
        <Glow at="state" />
      </mesh>
    </>
  );
}

/** One digit that flips over when it changes, like a station board. */
function Flap({ x, digit, font }: { x: number; digit: string; font: string }) {
  const g = useRef<THREE.Group>(null!);
  const turn = useRef(0);
  const map = usePicture(0.82, 1.2, 260, (c, w, h) => {
    c.fillStyle = '#f5f5f5';
    c.beginPath();
    c.roundRect(0, 0, w, h, w * 0.13);
    c.fill();
    if (font) {
      c.fillStyle = '#051a1c';
      c.font = `800 ${h * 0.8}px ${font}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(digit, w / 2, h * 0.54);
    }
    c.fillStyle = '#0a5a58';
    c.fillRect(0, h / 2 - 2, w, 4);
  }, `${digit}${font}`);
  useEffect(() => {
    turn.current = still() ? 0 : 1;
  }, [digit]);
  useFrame((_, dt) => {
    turn.current = damp(turn.current, 0, 9, dt);
    g.current.rotation.x = turn.current * -1.5;
  });
  return (
    <group ref={g} position={[x, 1.75, 0.19]}>
      <mesh>
        <planeGeometry args={[0.82, 1.2]} />
        <meshBasicMaterial map={map} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

function Mast({ at }: { at: 'mastA' | 'mastB' }) {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const lamp = useRef<THREE.MeshBasicMaterial>(null!);
  useFrame((s) => {
    const { online } = flow.get();
    const g = live.glow[at];
    lamp.current.color.set(GOLD).multiplyScalar(online ? 0.55 + g * 0.45 : Math.sin(s.clock.elapsedTime * 6) > 0 ? 0.5 : 0.08);
    rings.current.forEach((r, i) => {
      if (!r) return;
      const k = (1 - g + i * 0.16) % 1;
      r.scale.setScalar(0.3 + k * 2.4);
      (r.material as THREE.MeshBasicMaterial).opacity = online && g > 0.03 ? (1 - k) * Math.min(1, g * 2) * 0.8 : 0;
    });
  });
  return (
    <>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const foot = new THREE.Vector3(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62), head = new THREE.Vector3(Math.cos(a) * 0.07, MAST - 0.2, Math.sin(a) * 0.07);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), head.clone().sub(foot).normalize());
        return (
          <mesh key={i} position={foot.clone().add(head).multiplyScalar(0.5)} quaternion={q}>
            <cylinderGeometry args={[0.03, 0.045, foot.distanceTo(head), 8]} />
            <Dark color="#95d0cd" />
          </mesh>
        );
      })}
      {[0.75, 1.5, 2.2, 2.85].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.62 - (y / MAST) * 0.55, 0.022, 6, 30]} />
          <Dark color="#95d0cd" />
        </mesh>
      ))}
      <mesh position-y={MAST}>
        <sphereGeometry args={[0.14, 18, 14]} />
        <meshBasicMaterial ref={lamp} toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          position-y={MAST}
          rotation-y={Math.PI / 2 - 0.3}
          ref={(el) => {
            rings.current[i] = el;
          }}
        >
          <torusGeometry args={[0.5, 0.012, 6, 48]} />
          <meshBasicMaterial color={GOLD} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

function Server() {
  return (
    <>
      <RoundedBox args={[1.7, 3, 1.3]} radius={0.08} position-y={1.55}>
        <Dark color="#0d4643" />
      </RoundedBox>
      {Array.from({ length: 7 }, (_, i) => (
        <group key={i} position={[0, 0.42 + i * 0.38, 0.66]}>
          <RoundedBox args={[1.5, 0.29, 0.06]} radius={0.028}>
            <Dark color="#1d847f" />
          </RoundedBox>
          <mesh position={[-0.58, 0, 0.04]}>
            <circleGeometry args={[0.05, 16]} />
            <Glow at="server" idle={i % 3 ? 0.3 : 0.75} />
          </mesh>
          {/* Lit from the bottom up, as the check runs. */}
          <mesh position={[0.16, 0, 0.035]}>
            <planeGeometry args={[1, 0.07]} />
            <Glow at="server" when={i / 7} per={1.4} idle={0.1} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function Data() {
  const disks = useRef<(THREE.Group | null)[]>([]);
  useFrame(() =>
    disks.current.forEach((g, i) => {
      if (g) g.position.y = 0.34 + i * 0.56 + live.glow.data * i * 0.12;
    }),
  );
  return (
    <>
      {[0, 1, 2, 3].map((i) => (
        <group
          key={i}
          ref={(el) => {
            disks.current[i] = el;
          }}
        >
          <mesh>
            <cylinderGeometry args={[1.15, 1.15, 0.42, 64]} />
            <Dark color="#167671" />
          </mesh>
          <mesh position-y={0.215} rotation-x={Math.PI / 2}>
            <torusGeometry args={[1.13, 0.022, 8, 72]} />
            <Glow at="data" idle={0.55} />
          </mesh>
          <mesh position-y={-0.1}>
            <cylinderGeometry args={[1.158, 1.158, 0.05, 64, 1, true]} />
            <Glow at="data" when={1 - i / 4} per={1} idle={0.1} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function Cables() {
  const group = useRef<THREE.Group>(null!);
  const sky = useRef<THREE.Points>(null!);
  const tubes = useMemo(() => [cableA, cableB].map((c) => new THREE.TubeGeometry(c, 160, 0.04, 8)), []);
  const trail = useMemo(() => new THREE.BufferGeometry().setFromPoints(air.getSpacedPoints(34)), []);
  useFrame(() => {
    group.current.visible = live.up > 0.3;
    group.current.position.y = (live.up - 1) * 0.6;
    const m = sky.current.material as THREE.PointsMaterial;
    m.opacity = live.up * (flow.get().online ? 0.8 : 0.1);
  });
  return (
    <group ref={group} visible={false}>
      {tubes.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#68b9b5" metalness={0.3} roughness={0.5} />
        </mesh>
      ))}
      <points ref={sky} geometry={trail}>
        <pointsMaterial color="#ffffff" size={0.07} transparent toneMapped={false} />
      </points>
    </group>
  );
}

function All() {
  const calm = useMemo(still, []);
  const phone = useRef<THREE.Group>(null!);
  useFrame((s, dt) => {
    const g = phone.current;
    const { step } = flow.get();
    const open = step === 0 ? stage.apart : 0;
    // In the last, wide view it turns towards the camera.
    g.rotation.y = damp(g.rotation.y, step === 11 ? -0.5 : pair(step) ? 0.16 : 0.34 + open * 0.3, 4.5, dt);
    g.rotation.x = damp(g.rotation.x, 0.02 + open * 0.1, 4.5, dt);
    g.position.y = calm ? 0 : Math.sin(s.clock.elapsedTime * 0.8) * 0.04;
  });
  return (
    <>
      <Eye calm={calm} />
      <Floor calm={calm} />
      <group ref={phone} rotation={[0.1, 0.6, 0]}>
        <Layers calm={calm} />
        <Name>Toy app</Name>
      </group>
      <Suspense fallback={null}>
        <Real calm={calm} />
      </Suspense>
      <Cables />
      <Standing at="state" name="Memory" term="State" top={2.75}>
        <group rotation-y={0.15}>
          <Board />
        </group>
      </Standing>
      <Standing at="mastA" name="Internet" top={MAST + 0.4}>
        <Mast at="mastA" />
      </Standing>
      <Standing at="mastB" top={0}>
        <Mast at="mastB" />
      </Standing>
      <Standing at="server" name="Gatekeeper" term="Server" top={3.25}>
        <Server />
      </Standing>
      <Standing at="data" name="Record book" term="Database" top={2.6}>
        <Data />
      </Standing>
      <Taps calm={calm} />
    </>
  );
}

export default function World({ active }: SceneProps) {
  return (
    <Canvas flat dpr={[1, 1.75]} frameloop={active ? 'always' : 'never'} camera={{ position: [0, 0, 12], fov: 30, near: 0.5, far: 120 }} gl={{ alpha: true, antialias: true }} style={{ touchAction: 'pan-y', cursor: 'grab' }}>
      <Studio strength={0.8} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[-3, 5, 8]} intensity={1.7} />
      <All />
    </Canvas>
  );
}
