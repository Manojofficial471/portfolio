import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, useTexture } from '@react-three/drei';
import { damp, flow } from '@/lib/stage';
import { PHONE, Phone, sheet, usePicture } from './kit';

/** Where it stands, to the right of the toy phone. */
export const BESIDE = 2.45;
/** The chapters in which both phones are built. */
export const pair = (step: number) => step >= 1 && step <= 6;

/** The picture of KaasuWise's Savings jars screen, in its own pixels. */
const PIC = { w: 780, h: 1688 };
const W = PHONE.w - 0.13, H = PHONE.h - 0.13, FACE = PHONE.d / 2 + 0.012;

/** A piece of that picture: left, top, right, bottom and corner, and the chapter it arrives in. */
type Cut = { box: [number, number, number, number]; r: number; step: number; button?: boolean; wait?: number; over?: number };
const CUTS: Cut[] = [
  { box: [24, 124, 632, 236], r: 28, step: 2 },
  { box: [32, 258, 376, 764], r: 48, step: 3 },
  { box: [404, 258, 748, 764], r: 48, step: 4 },
  { box: [32, 792, 376, 1298], r: 48, step: 4, wait: 0.16 },
  { box: [404, 792, 748, 1298], r: 48, step: 4, wait: 0.32 },
  { box: [0, 1515, 780, 1688], r: 96, step: 5 },
  // The open tab's circle stands proud of the menu.
  { box: [435, 1468, 539, 1572], r: 51, step: 5, over: 0.02 },
  { box: [648, 130, 740, 222], r: 28, step: 6, button: true },
];

const DIM = new THREE.Color('#9a9a9a'), FULL = new THREE.Color('#ffffff');
const place = ([l, t, r, b]: Cut['box']) => ({ x: ((l + r) / 2 / PIC.w - 0.5) * W, y: (0.5 - (t + b) / 2 / PIC.h) * H, w: ((r - l) / PIC.w) * W, h: ((b - t) / PIC.h) * H });

function Piece({ cut, map, calm }: { cut: Cut; map: THREE.Texture; calm: boolean }) {
  const gl = useThree((s) => s.gl);
  const { x, y, w, h } = place(cut.box);
  const r = (cut.r / PIC.w) * W;
  const face = useMemo(() => {
    const g = sheet(w, h, r);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (x + p.getX(i)) / W + 0.5, (y + p.getY(i)) / H + 0.5);
    return g;
  }, [x, y, w, h, r]);
  const rim = useMemo(() => sheet(w + 0.035, h + 0.035, r + 0.0175), [w, h, r]);
  const group = useRef<THREE.Group>(null!);
  const paint = useRef<THREE.MeshBasicMaterial>(null!);
  const edge = useRef<THREE.MeshBasicMaterial>(null);
  const now = useRef({ here: 0, lit: 0, bright: 0, kick: 0, wait: 0 });

  useEffect(() => {
    if (!cut.button) return;
    let last = flow.get().count;
    return flow.listen(() => {
      const { count } = flow.get();
      if (count > last) now.current.kick = 1;
      last = count;
    });
  }, [cut.button]);

  useFrame((_, dt) => {
    const n = now.current, { step } = flow.get();
    const go = (from: number, to: number, rate: number) => (calm ? to : damp(from, to, rate, dt));
    const due = step >= cut.step;
    n.wait = due ? n.wait + dt : 0;
    n.here = go(n.here, due && (calm || n.wait > (cut.wait ?? 0)) ? 1 : 0, 7);
    // Every jar is the same card, so the first one lights up with the rest.
    n.lit = go(n.lit, step === cut.step || (step === 4 && cut.step === 3) ? 1 : 0, 7);
    // With the button in place the app is finished, and all of it lights up.
    n.bright = go(n.bright, step >= 6 ? 1 : 0, 4);
    n.kick = go(n.kick, 0, 5);
    const g = group.current;
    g.visible = n.here > 0.02;
    g.position.z = FACE + (cut.over ?? 0) + n.lit * 0.22 + (1 - n.here) * 2 + n.kick * 0.2;
    g.scale.setScalar(0.8 + n.here * 0.2 + n.kick * 0.08);
    paint.current.color.lerpColors(DIM, FULL, Math.max(n.lit, n.bright));
    paint.current.opacity = n.here;
    if (edge.current) edge.current.opacity = n.lit * n.here * 0.9;
  });

  return (
    <group
      ref={group}
      position={[x, y, FACE]}
      visible={false}
      onClick={cut.button ? (e) => { if (flow.get().step === 6) { e.stopPropagation(); flow.tap(); } } : undefined}
      onPointerOver={cut.button ? () => (gl.domElement.style.cursor = 'pointer') : undefined}
      onPointerOut={cut.button ? () => (gl.domElement.style.cursor = '') : undefined}
    >
      {!cut.over && (
        <mesh geometry={rim} position-z={-0.004}>
          <meshBasicMaterial ref={edge} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      <mesh geometry={face}>
        <meshBasicMaterial ref={paint} map={map} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The bare screen, with the places of the parts marked out in the first chapter. */
function Plan({ calm }: { calm: boolean }) {
  const ink = useRef<THREE.MeshBasicMaterial>(null!);
  const map = usePicture(W, H, 420, (c, w) => {
    const k = w / PIC.w;
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    c.lineWidth = 6 * k;
    c.setLineDash([24 * k, 20 * k]);
    for (const { box: [l, t, r, b], r: corner, over } of CUTS) {
      if (over) continue;
      const pad = l === 0 ? 24 : 0;
      c.beginPath();
      c.roundRect((l + pad) * k, t * k, (r - l - pad * 2) * k, (b - t - pad) * k, Math.min(corner, 60) * k);
      c.stroke();
    }
  }, 'plan');
  const face = useMemo(() => sheet(W, H, PHONE.r - 0.06), []);
  const island = useMemo(() => sheet((210 / PIC.w) * W, (58 / PIC.h) * H, 0.066), []);
  useFrame((_, dt) => {
    const to = flow.get().step === 1 ? 1 : 0;
    ink.current.opacity = calm ? to : damp(ink.current.opacity, to, 6, dt);
  });
  return (
    <>
      <mesh geometry={face} position-z={FACE - 0.003}>
        <meshBasicMaterial color="#000000" />
      </mesh>
      <mesh geometry={face} position-z={FACE - 0.001}>
        <meshBasicMaterial ref={ink} map={map} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={island} position={[0, (0.5 - 53 / PIC.h) * H, FACE]}>
        <meshBasicMaterial color="#1c1c1e" />
      </mesh>
    </>
  );
}

/** A name above a phone, while the two stand side by side. */
export function Name({ children }: { children: string }) {
  const gl = useThree((s) => s.gl);
  const home = useMemo(() => ({ current: gl.domElement.parentElement! }), [gl]);
  const label = useRef<HTMLSpanElement>(null);
  const seen = useRef(0);
  useFrame((_, dt) => {
    seen.current = damp(seen.current, pair(flow.get().step) ? 1 : 0, 7, dt);
    if (label.current) label.current.style.opacity = String(seen.current);
  });
  return (
    <Html portal={home} position={[0, 2.25, 0]} zIndexRange={[1, 0]}>
      <span ref={label} className="tag up name" style={{ opacity: 0 }}>
        {children}
      </span>
    </Html>
  );
}

/** A real app, built from its own screen at the same pace as the toy one. */
export default function Real({ calm }: { calm: boolean }) {
  const map = useTexture('/shots/kaasuwise-3.webp');
  useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 12;
  }, [map]);
  const all = useRef<THREE.Group>(null!);
  const seen = useRef(0);
  useFrame((s, dt) => {
    const to = pair(flow.get().step) ? 1 : 0;
    const v = (seen.current = calm ? to : damp(seen.current, to, to ? 5 : 9, dt));
    const g = all.current;
    g.visible = v > 0.02;
    g.scale.setScalar(Math.max(0.001, v));
    g.position.set(BESIDE + (1 - v) * 1.2, calm ? 0 : Math.sin(s.clock.elapsedTime * 0.8 + 1.4) * 0.04, 0);
    g.rotation.y = -0.16 - (1 - v) * 0.9;
  });
  return (
    <group ref={all} visible={false}>
      <Phone />
      <Plan calm={calm} />
      {CUTS.map((cut, i) => (
        <Piece key={i} cut={cut} map={map} calm={calm} />
      ))}
      <Name>KaasuWise, a real app</Name>
    </group>
  );
}
