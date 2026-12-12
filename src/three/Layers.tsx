import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import { LIME, damp, flow, stage } from '@/lib/stage';
import { sheet, useFont, usePicture } from './kit';

type Paint = (c: CanvasRenderingContext2D, w: number, h: number, font: string, step: number, count: number) => void;
interface Widget {
  x?: number; y: number; w: number; h: number; r: number;
  /** How far it sits from the back of the phone. */
  level: number;
  /** Its colour in the opening, and while another piece is being explained. */
  open: string; idle: string;
  /** The chapters that are about it. It joins the phone at the first. */
  steps: number[];
  /** Everyday name, and what a developer calls it. */
  tag?: string; term?: string; tagY?: number; button?: boolean;
  paint?: Paint;
  /** What it says once the story starts. */
  lesson?: Paint;
}

// Everything is painted white, then tinted to suit the widget under it.
const write = (c: CanvasRenderingContext2D, font: string, s: string, x: number, y: number, size: number, weight: number, alpha = 1, align: CanvasTextAlign = 'left') => {
  c.font = `${weight} ${size}px ${font}`;
  c.fillStyle = `rgba(255,255,255,${alpha})`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(s, x, y);
};
const bar = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = h / 2) => {
  c.fillStyle = '#fff';
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};

const round = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
};

type Icon = (c: CanvasRenderingContext2D, x: number, y: number, s: number) => void;
/** Line icons, [s] tall, centred on x and y. */
const ICON: Record<'purse' | 'note' | 'bus' | 'home' | 'find' | 'me', Icon> = {
  purse: (c, x, y, s) => {
    c.beginPath();
    c.roundRect(x - s * 0.5, y - s * 0.34, s, s * 0.72, s * 0.14);
    c.moveTo(x + s * 0.5, y - s * 0.06);
    c.lineTo(x + s * 0.16, y - s * 0.06);
    c.arc(x + s * 0.16, y + s * 0.05, s * 0.11, -Math.PI / 2, Math.PI / 2, true);
    c.lineTo(x + s * 0.5, y + s * 0.16);
    c.stroke();
  },
  note: (c, x, y, s) => {
    c.beginPath();
    c.ellipse(x - s * 0.22, y + s * 0.32, s * 0.17, s * 0.13, -0.3, 0, 7);
    c.fill();
    c.beginPath();
    c.ellipse(x + s * 0.28, y + s * 0.22, s * 0.17, s * 0.13, -0.3, 0, 7);
    c.fill();
    c.beginPath();
    c.moveTo(x - s * 0.08, y + s * 0.3);
    c.lineTo(x - s * 0.08, y - s * 0.32);
    c.lineTo(x + s * 0.42, y - s * 0.44);
    c.lineTo(x + s * 0.42, y + s * 0.2);
    c.stroke();
  },
  bus: (c, x, y, s) => {
    c.beginPath();
    c.roundRect(x - s * 0.4, y - s * 0.46, s * 0.8, s * 0.78, s * 0.14);
    c.moveTo(x - s * 0.4, y - s * 0.02);
    c.lineTo(x + s * 0.4, y - s * 0.02);
    c.moveTo(x - s * 0.24, y + s * 0.34);
    c.lineTo(x - s * 0.24, y + s * 0.48);
    c.moveTo(x + s * 0.24, y + s * 0.34);
    c.lineTo(x + s * 0.24, y + s * 0.48);
    c.stroke();
  },
  home: (c, x, y, s) => {
    c.beginPath();
    c.moveTo(x - s * 0.46, y - s * 0.02);
    c.lineTo(x, y - s * 0.44);
    c.lineTo(x + s * 0.46, y - s * 0.02);
    c.moveTo(x - s * 0.32, y - s * 0.12);
    c.lineTo(x - s * 0.32, y + s * 0.42);
    c.lineTo(x + s * 0.32, y + s * 0.42);
    c.lineTo(x + s * 0.32, y - s * 0.12);
    c.stroke();
  },
  find: (c, x, y, s) => {
    round(c, x - s * 0.08, y - s * 0.08, s * 0.32);
    c.moveTo(x + s * 0.17, y + s * 0.17);
    c.lineTo(x + s * 0.42, y + s * 0.42);
    c.stroke();
  },
  me: (c, x, y, s) => {
    round(c, x, y - s * 0.2, s * 0.21);
    c.stroke();
    c.beginPath();
    c.arc(x, y + s * 0.5, s * 0.38, Math.PI * 1.08, Math.PI * 1.92);
    c.stroke();
  },
};
const icon = (c: CanvasRenderingContext2D, name: keyof typeof ICON, x: number, y: number, s: number) => {
  c.strokeStyle = c.fillStyle = '#fff';
  c.lineWidth = s * 0.1;
  c.lineCap = c.lineJoin = 'round';
  ICON[name](c, x, y, s);
};

const row = (name: keyof typeof ICON, title: string, sub: string): Paint => (c, w, h, f) => {
  c.globalAlpha = 0.16;
  bar(c, h * 0.17, h * 0.17, h * 0.66, h * 0.66, h * 0.2);
  c.globalAlpha = 1;
  icon(c, name, h * 0.5, h * 0.5, h * 0.34);
  write(c, f, title, h * 1.02, h * 0.36, h * 0.28, 700);
  write(c, f, sub, h * 1.02, h * 0.68, h * 0.21, 500, 0.78);
  c.lineWidth = h * 0.045;
  c.beginPath();
  c.moveTo(w - h * 0.36, h * 0.38);
  c.lineTo(w - h * 0.25, h * 0.5);
  c.lineTo(w - h * 0.36, h * 0.62);
  c.stroke();
};

/** The clock, the signal and the line along the bottom that every phone has. */
const system = (c: CanvasRenderingContext2D, w: number, h: number, f: string) => {
  const y = h * 0.033, s = w * 0.058;
  write(c, f, '9:41', w * 0.11, y, s, 700);
  for (const i of [0, 1, 2, 3]) bar(c, w * (0.735 + i * 0.019), y + s * (0.22 - i * 0.16), w * 0.012, s * (0.16 + i * 0.16), 2);
  c.strokeStyle = '#fff';
  c.lineWidth = w * 0.006;
  c.beginPath();
  c.roundRect(w * 0.825, y - s * 0.34, w * 0.07, s * 0.68, s * 0.2);
  c.stroke();
  bar(c, w * 0.832, y - s * 0.22, w * 0.045, s * 0.44, s * 0.1);
  bar(c, w * 0.34, h * 0.984, w * 0.32, h * 0.0055);
};

const WIDGETS: Widget[] = [
  {
    y: 0, w: 1.92, h: 4.0, r: 0.28, level: 1, open: '#093e78', idle: '#093e78', steps: [1], tag: 'Empty page', term: 'Scaffold', tagY: 1.86,
    paint: system,
    lesson: (c, w, h, f, step) => {
      system(c, w, h, f);
      if (step !== 1) return;
      // The rooms, marked out on the empty plot.
      const px = w / 1.92;
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      c.lineWidth = px * 0.014;
      c.setLineDash([px * 0.06, px * 0.05]);
      for (const [name, y, wh, hh] of [['Top bar', 1.44, 1.74, 0.46], ['Content', -0.1, 1.74, 2.4], ['Menu', -1.62, 1.74, 0.46]] as const) {
        c.beginPath();
        c.roundRect(w / 2 - (wh / 2) * px, h / 2 - (y + hh / 2) * px, wh * px, hh * px, px * 0.18);
        c.stroke();
        write(c, f, name, w / 2, h / 2 - y * px, px * 0.15, 600, 0.8, 'center');
      }
      c.setLineDash([]);
    },
  },
  {
    y: 1.44, w: 1.76, h: 0.48, r: 0.2, level: 2, open: '#1159a6', idle: '#0d4a8d', steps: [2], tag: 'Top bar', term: 'AppBar',
    paint: (c, w, h, f) => {
      for (const [y, l] of [[0.38, 0.36], [0.5, 0.36], [0.62, 0.22]]) bar(c, h * 0.34, h * y - h * 0.022, h * l, h * 0.045);
      write(c, f, 'Manoj', h * 0.95, h * 0.52, h * 0.4, 700);
      c.globalAlpha = 0.2;
      round(c, w - h * 0.52, h * 0.5, h * 0.29);
      c.fill();
      c.globalAlpha = 1;
      icon(c, 'me', w - h * 0.52, h * 0.5, h * 0.32);
    },
  },
  {
    y: 0.58, w: 1.76, h: 1.1, r: 0.22, level: 3, open: '#ffffff', idle: '#1762b4', steps: [3, 7, 11], tag: 'Card', tagY: 0.1,
    paint: (c, w, h, f) => {
      write(c, f, 'Flutter', w * 0.08, h * 0.25, h * 0.24, 800);
      write(c, f, 'developer', w * 0.08, h * 0.5, h * 0.24, 800);
      c.globalAlpha = 0.12;
      bar(c, w * 0.08, h * 0.71, w * 0.62, h * 0.18);
      c.globalAlpha = 1;
      write(c, f, 'Android and iPhone', w * 0.39, h * 0.805, h * 0.098, 650, 1, 'center');
    },
    lesson: (c, w, h, f, _step, n) => {
      write(c, f, String(n), w * 0.08, h * 0.42, h * 0.6, 800);
      write(c, f, n === 1 ? 'tap so far' : 'taps so far', w * 0.08, h * 0.83, h * 0.14, 600, 0.8);
      // A ring that fills up with every ten taps.
      const x = w * 0.82, y = h * 0.36, r = h * 0.2;
      c.strokeStyle = '#fff';
      c.lineWidth = h * 0.075;
      c.lineCap = 'round';
      c.globalAlpha = 0.18;
      round(c, x, y, r);
      c.stroke();
      c.globalAlpha = 1;
      if (n) {
        c.beginPath();
        c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (((n - 1) % 10) + 1)) / 10);
        c.stroke();
      }
    },
  },
  { y: -0.22, w: 1.76, h: 0.4, r: 0.14, level: 2.6, open: '#e8f0f9', idle: '#0f4f97', steps: [4], paint: row('purse', 'KaasuWise', 'Money tracker') },
  { y: -0.67, w: 1.76, h: 0.4, r: 0.14, level: 2.6, open: '#e8f0f9', idle: '#0f4f97', steps: [4], tag: 'List', term: 'ListTile', paint: row('note', 'Paadal', 'Music player') },
  { y: -1.12, w: 1.76, h: 0.4, r: 0.14, level: 2.6, open: '#e8f0f9', idle: '#0f4f97', steps: [4], paint: row('bus', 'Grivalam', 'Bus booking') },
  {
    y: -1.62, w: 1.76, h: 0.46, r: 0.22, level: 2, open: '#1159a6', idle: '#0d4a8d', steps: [5], tag: 'Menu', term: 'NavigationBar', tagY: -0.3,
    paint: (c, w, h) => {
      c.globalAlpha = 0.22;
      bar(c, w * 0.06, h * 0.2, h * 1.16, h * 0.6);
      c.globalAlpha = 1;
      icon(c, 'home', w * 0.06 + h * 0.58, h * 0.5, h * 0.34);
      icon(c, 'find', w * 0.5, h * 0.5, h * 0.34);
      icon(c, 'me', w * 0.82, h * 0.5, h * 0.34);
    },
  },
  {
    x: 0.6, y: -1.14, w: 0.48, h: 0.48, r: 0.17, level: 3.9, open: LIME, idle: LIME, button: true, steps: [6], tag: 'Button', term: 'FloatingActionButton',
    paint: (c, w, h) => {
      bar(c, w * 0.28, h * 0.465, w * 0.44, h * 0.07);
      bar(c, w * 0.465, h * 0.28, w * 0.07, h * 0.44);
    },
  },
];

const WHITE = new THREE.Color('#ffffff'), INK = new THREE.Color('#0b0b0c');
const shade = new THREE.Color();

function outline(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return new THREE.Shape(s.getPoints(10));
}

function Piece({ d, font, calm }: { d: Widget; font: string; calm: boolean }) {
  const { x = 0, y, w, h, r, level, tag, tagY = 0, term, button = false } = d;
  const gl = useThree((s) => s.gl);
  // One fixed home for the label: when it moves house while loading, drei can leave it empty.
  const home = useMemo(() => ({ current: gl.domElement.parentElement! }), [gl]);
  const { step, count: total } = useSyncExternalStore(flow.listen, flow.get, flow.first);
  const telling = step > 0 && !!d.lesson;
  const count = telling && d.steps.includes(7) ? total : 0;
  const plan = telling && step === 1 ? 1 : 0;
  const paint = telling ? d.lesson : d.paint;

  const slab = useMemo(() => new THREE.ExtrudeGeometry(outline(w, h, r), { depth: 0.035, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 }), [w, h, r]);
  const top = useMemo(() => sheet(w, h, r), [w, h, r]);
  const map = usePicture(w, h, 420, (c, pw, ph) => paint && font && paint(c, pw, ph, font, plan, count), `${font}${telling}${plan}${count}`);

  const group = useRef<THREE.Group>(null!);
  const body = useRef<THREE.MeshStandardMaterial>(null!);
  const ink = useRef<THREE.MeshBasicMaterial>(null);
  const label = useRef<HTMLSpanElement>(null);
  const now = useRef({ here: 1, lit: 0, kick: 0, open: 0 });

  useEffect(() => {
    if (count) now.current.kick = 1;
  }, [count]);

  useFrame((_, dt) => {
    const n = now.current;
    const go = (from: number, to: number, rate: number) => (calm ? to : damp(from, to, rate, dt));
    const at = flow.get().step;
    n.open = go(n.open, at === 0 ? stage.apart : 0, 4.5);
    n.here = go(n.here, at === 0 || at >= d.steps[0] ? 1 : 0, 7);
    n.lit = go(n.lit, d.steps.includes(at) ? 1 : 0, 7);
    n.kick = go(n.kick, 0, 5);
    const opening = at === 0;

    const g = group.current;
    g.visible = n.here > 0.02;
    g.position.z = 0.1 + level * (0.07 + n.open * 0.45) + n.lit * 0.5 + (1 - n.here) * 2.2 + n.kick * 0.3;
    g.scale.setScalar(0.8 + n.here * 0.2 + n.kick * 0.05);

    // The button keeps its colour: lime is for what can be touched.
    shade.set(opening ? d.open : d.idle);
    if (!opening && !button) shade.lerp(WHITE, n.lit);
    body.current.color.lerp(shade, calm ? 1 : 1 - Math.exp(-9 * Math.min(dt, 0.05)));
    body.current.opacity = n.here;
    if (ink.current) {
      const { r: red, g: green, b: blue } = body.current.color;
      ink.current.color.lerpColors(WHITE, INK, THREE.MathUtils.smoothstep(red * 0.21 + green * 0.72 + blue * 0.07, 0.25, 0.42));
      ink.current.opacity = n.here;
    }
    if (label.current) label.current.style.opacity = String(Math.max(0, Math.min(1, at === 0 ? (n.open - 0.45) * 3 : at < 7 ? n.lit * n.here : 0)));
  });

  return (
    <group
      ref={group}
      position={[x, y, 0]}
      onClick={button ? (e) => { if (flow.get().step >= 6) { e.stopPropagation(); flow.tap(); } } : undefined}
      onPointerOver={button ? () => (gl.domElement.style.cursor = 'pointer') : undefined}
      onPointerOut={button ? () => (gl.domElement.style.cursor = '') : undefined}
    >
      <mesh geometry={slab}>
        <meshStandardMaterial ref={body} transparent roughness={0.5} envMapIntensity={0.85} />
      </mesh>
      {paint && (
        <mesh geometry={top} position-z={0.055}>
          <meshBasicMaterial ref={ink} map={map} transparent toneMapped={false} depthWrite={false} />
        </mesh>
      )}
      {tag && (
        <Html portal={home} position={[w / 2 + 0.04, tagY, 0.02]} zIndexRange={[1, 0]}>
          <span ref={label} className="tag">
            {tag}
            {term && <small>{term}</small>}
          </span>
        </Html>
      )}
    </group>
  );
}

const slabOf = (w: number, h: number, r: number, depth: number, bevel: number) =>
  new THREE.ExtrudeGeometry(outline(w - bevel * 2, h - bevel * 2, r - bevel), { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 18 }).translate(0, 0, bevel);

/** The phone: a metal frame, black glass, and the widgets of the app on it. */
export default function Layers({ calm }: { calm: boolean }) {
  const font = useFont();
  const frame = useMemo(() => slabOf(2.16, 4.24, 0.4, 0.24, 0.055), []);
  const glass = useMemo(() => slabOf(2.06, 4.14, 0.35, 0.05, 0.012), []);
  return (
    <>
      <mesh geometry={frame} position-z={-0.18}>
        <meshStandardMaterial color="#c3ccd6" metalness={0.95} roughness={0.28} />
      </mesh>
      <mesh geometry={glass} position-z={0.035}>
        <meshStandardMaterial color="#050608" roughness={0.12} metalness={0.3} />
      </mesh>
      {/* Power on one side, volume on the other. */}
      {([[1.08, 0.75, 0.62], [-1.08, 1.0, 0.36], [-1.08, 0.5, 0.36]] as const).map(([x, y, h]) => (
        <RoundedBox key={`${x}${y}`} args={[0.05, h, 0.09]} radius={0.02} position={[x, y, -0.06]}>
          <meshStandardMaterial color="#aab4bf" metalness={0.95} roughness={0.3} />
        </RoundedBox>
      ))}
      {/* The cameras, for whoever drags the phone round. */}
      <RoundedBox args={[0.92, 0.92, 0.1]} radius={0.045} position={[0.46, 1.5, -0.21]}>
        <meshStandardMaterial color="#0d4a8d" metalness={0.5} roughness={0.35} />
      </RoundedBox>
      {([[0.67, 1.71], [0.67, 1.29], [0.25, 1.5]] as const).map(([x, y]) => (
        <mesh key={`${x}${y}`} position={[x, y, -0.27]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.16, 0.17, 0.08, 32]} />
          <meshStandardMaterial color="#07080a" metalness={0.6} roughness={0.15} />
        </mesh>
      ))}
      {WIDGETS.map((d, i) => (
        <Piece key={i} d={d} font={font} calm={calm} />
      ))}
    </>
  );
}
