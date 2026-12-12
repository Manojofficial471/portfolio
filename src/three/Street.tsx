'use client';

import { useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { damp, stage, still } from '@/lib/stage';
import { Studio, type SceneProps } from './kit';

type V3 = [number, number, number];

const Block = ({ at, size, color, r = 0.06, rough = 0.5, metal = 0 }: { at: V3; size: V3; color: string; r?: number; rough?: number; metal?: number }) => (
  <RoundedBox args={size} radius={Math.min(r, ...size.map((n) => n / 2.01))} smoothness={3} position={at} castShadow receiveShadow>
    <meshStandardMaterial color={color} roughness={rough} metalness={metal} />
  </RoundedBox>
);

const GLASS = '#1c1c1c';
const calmly = { on: false };

function Wheel({ at, size = 0.24 }: { at: V3; size?: number }) {
  const spin = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    if (!calmly.on) spin.current.rotation.z -= Math.min(dt, 0.05) * (SPEED / size);
  });
  return (
    <group position={at} ref={spin}>
      <mesh rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[size, size, 0.17, 24]} />
        <meshStandardMaterial color="#111111" roughness={0.9} />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[size * 0.55, size * 0.55, 0.185, 5]} />
        <meshStandardMaterial color="#e4e4e4" roughness={0.4} metalness={0.4} />
      </mesh>
    </group>
  );
}
const Wheels = ({ front, back, z = 0.5, size }: { front: number; back: number; z?: number; size?: number }) => (
  <>
    {[front, back].flatMap((x) => [z, -z].map((zz) => <Wheel key={`${x}${zz}`} at={[x, size ?? 0.24, zz]} size={size} />))}
  </>
);
const Lamps = ({ x, back, y, z = 0.36 }: { x: number; back: number; y: number; z?: number }) => (
  <>
    {[z, -z].map((zz) => (
      <group key={zz}>
        <Block at={[x, y, zz]} size={[0.06, 0.13, 0.2]} color="#ffffff" />
        <Block at={[back, y, zz]} size={[0.06, 0.13, 0.18]} color="#707070" />
      </group>
    ))}
  </>
);

function Car({ body, roof, children }: { body: string; roof: string; children?: ReactNode }) {
  return (
    <>
      <Block at={[0, 0.48, 0]} size={[2.35, 0.48, 1.08]} color={body} r={0.16} />
      <Block at={[-0.12, 0.88, 0]} size={[1.3, 0.5, 0.94]} color={GLASS} r={0.14} rough={0.15} />
      <Block at={[-0.12, 1.12, 0]} size={[1.12, 0.1, 0.9]} color={roof} r={0.05} />
      <Block at={[-0.12, 0.88, 0]} size={[0.09, 0.5, 0.97]} color={roof} r={0.03} />
      <Block at={[0, 0.31, 0]} size={[2.42, 0.1, 1.02]} color="#1a1a1a" r={0.04} />
      <Lamps x={1.16} back={-1.16} y={0.54} />
      <Wheels front={0.74} back={-0.74} />
      {children}
    </>
  );
}

const Taxi = () => (
  <Car body="#ffffff" roof="#ffffff">
    {Array.from({ length: 12 }, (_, i) => (
      <Block key={i} at={[-0.94 + i * 0.17, 0.5 + (i % 2) * 0.085, 0.545]} size={[0.085, 0.085, 0.012]} color="#0f0f0f" r={0.002} />
    ))}
    <Block at={[-0.12, 1.25, 0]} size={[0.36, 0.17, 0.5]} color="#0f0f0f" r={0.05} />
    <Block at={[-0.12, 1.25, 0.251]} size={[0.27, 0.09, 0.01]} color="#32cd32" r={0.003} />
  </Car>
);

const Cab = () => (
  <Car body="#bac9d9" roof="#bac9d9">
    <Block at={[0, 0.5, 0.542]} size={[2.1, 0.12, 0.012]} color="#0f0f0f" r={0.003} />
    {/* Bags on the roof rack. */}
    <Block at={[-0.12, 1.2, 0]} size={[1.0, 0.05, 0.8]} color="#1a1a1a" r={0.02} />
    <Block at={[-0.32, 1.36, 0.05]} size={[0.5, 0.26, 0.5]} color="#1a1a1a" r={0.06} />
    <Block at={[0.18, 1.32, -0.05]} size={[0.36, 0.19, 0.6]} color="#ffffff" r={0.06} />
  </Car>
);

const Bus = () => (
  <>
    <Block at={[0, 1.0, 0]} size={[3.1, 1.45, 1.12]} color="#2f7cc9" r={0.2} />
    <Block at={[0, 0.62, 0]} size={[3.13, 0.24, 1.14]} color="#ffffff" r={0.05} />
    <Block at={[0, 1.75, 0]} size={[2.6, 0.1, 0.9]} color="#ffffff" r={0.05} />
    {[-1.16, -0.62, -0.08, 0.46].map((x) => (
      <Block key={x} at={[x, 1.26, 0.02]} size={[0.44, 0.5, 1.12]} color="#0b1a2b" r={0.07} rough={0.15} />
    ))}
    <Block at={[1.06, 1.02, 0.03]} size={[0.5, 1.0, 1.12]} color="#0b1a2b" r={0.07} rough={0.15} />
    <Block at={[1.36, 1.22, 0]} size={[0.4, 0.66, 0.96]} color="#0b1a2b" r={0.1} rough={0.15} />
    <Lamps x={1.53} back={-1.53} y={0.52} z={0.38} />
    <Wheels front={1.0} back={-0.95} z={0.52} size={0.28} />
  </>
);

const Pickup = () => (
  <>
    <Block at={[0, 0.5, 0]} size={[2.5, 0.42, 1.08]} color="#15181d" r={0.13} />
    <Block at={[0.32, 0.92, 0]} size={[0.92, 0.62, 0.98]} color="#15181d" r={0.14} />
    <Block at={[0.36, 0.96, 0]} size={[0.96, 0.36, 0.9]} color="#a9c4e0" r={0.08} rough={0.15} />
    <Block at={[0.28, 0.96, 0]} size={[0.62, 0.34, 1.0]} color="#a9c4e0" r={0.06} rough={0.15} />
    <Block at={[-0.69, 0.78, 0.48]} size={[1.04, 0.22, 0.08]} color="#15181d" r={0.03} />
    <Block at={[-0.69, 0.78, -0.48]} size={[1.04, 0.22, 0.08]} color="#15181d" r={0.03} />
    <Block at={[0, 0.31, 0]} size={[2.56, 0.1, 1.02]} color="#141414" r={0.04} />
    {/* Tools for the site. */}
    <Block at={[-0.9, 0.92, 0.12]} size={[0.44, 0.36, 0.5]} color="#ffffff" r={0.05} />
    <group position={[-0.4, 0.84, -0.06]}>
      <mesh castShadow>
        <sphereGeometry args={[0.23, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.31, 0.31, 0.03, 24]} />
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </mesh>
    </group>
    <group position={[-0.15, 1.31, 0.2]} rotation-z={0.03}>
      {[0, 0.26].map((z) => (
        <Block key={z} at={[0, 0, z - 0.3]} size={[2.1, 0.05, 0.05]} color="#cfe0f2" r={0.02} />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <Block key={i} at={[-0.9 + i * 0.26, 0, -0.17]} size={[0.045, 0.04, 0.26]} color="#cfe0f2" r={0.015} />
      ))}
    </group>
    <Lamps x={1.24} back={-1.24} y={0.54} />
    <Wheels front={0.8} back={-0.78} size={0.27} />
  </>
);

const FLEET = [
  { It: Taxi, long: 2.45 },
  { It: Bus, long: 3.2 },
  { It: Cab, long: 2.45 },
  { It: Pickup, long: 2.6 },
];

const SPEED = 2.3;

function Palm({ tall = 2 }: { tall?: number }) {
  return (
    <>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[Math.sin(i * 0.4) * 0.16, (i + 0.5) * (tall / 4), 0]} rotation-z={-0.1 * i * 0.5} castShadow>
          <cylinderGeometry args={[0.075, 0.1, tall / 4 + 0.03, 10]} />
          <meshStandardMaterial color="#6e8daf" roughness={0.9} />
        </mesh>
      ))}
      <group position={[0.17, tall, 0]}>
        {Array.from({ length: 7 }, (_, i) => (
          <group key={i} rotation-y={(i / 7) * Math.PI * 2}>
            <mesh position={[0.42, -0.06, 0]} rotation-z={-0.42} scale={[1, 0.13, 0.36]} castShadow>
              <sphereGeometry args={[0.5, 14, 8]} />
              <meshStandardMaterial color={i % 2 ? '#4d739d' : '#2e5b8c'} roughness={0.8} />
            </mesh>
          </group>
        ))}
      </group>
    </>
  );
}

function House({ wall, roof, w = 1.6, h = 1.2, shop = false }: { wall: string; roof: string; w?: number; h?: number; shop?: boolean }) {
  return (
    <>
      <Block at={[0, h / 2, 0]} size={[w, h, 1.1]} color={wall} r={0.04} rough={0.8} />
      <Block at={[0, h + 0.06, 0]} size={[w + 0.16, 0.14, 1.26]} color={roof} r={0.05} rough={0.8} />
      {Array.from({ length: Math.max(1, Math.floor(h / 0.8)) }, (_, f) =>
        [-1, 1].map((s) => <Block key={`${f}${s}`} at={[(s * w) / 4, 0.82 + f * 0.75, 0.552]} size={[0.32, 0.34, 0.02]} color="#48709b" r={0.008} rough={0.3} />),
      )}
      <Block at={[0, 0.27, 0.552]} size={[0.32, 0.54, 0.02]} color={roof} r={0.008} />
      {shop && <Block at={[0, 0.66, 0.78]} size={[w * 0.96, 0.06, 0.5]} color="#f7f9fa" r={0.02} />}
    </>
  );
}

const SPAN = 30;
/** What goes by behind the road: where along it, how far back, and what. */
const SCENERY: [number, number, ReactNode][] = [
  [0, -2.3, <House key="a" wall="#e6ecf2" roof="#94abc4" h={1.5} />],
  [2.1, -1.95, <Palm key="b" tall={2} />],
  [4.2, -2.5, <House key="c" wall="#ccd7e3" roof="#7593b3" w={1.9} h={2.2} />],
  [6.4, -2.2, <House key="d" wall="#bac9d9" roof="#6284a9" w={1.4} h={1.1} shop />],
  [8.2, -1.9, <Palm key="e" tall={1.6} />],
  [9.2, -2.5, <Palm key="f" tall={2.3} />],
  [11.6, -2.4, <House key="g" wall="#acbed2" roof="#e6ecf2" w={2} h={1.7} shop />],
  [14, -2, <Palm key="h" tall={1.9} />],
  [16.2, -2.4, <House key="i" wall="#e6ecf2" roof="#85a0bc" w={1.5} h={2.3} />],
  [18.3, -2.2, <House key="j" wall="#dce4ec" roof="#94abc4" w={1.8} h={1.2} shop />],
  [20.6, -1.9, <Palm key="k" tall={2.2} />],
  [22.9, -2.5, <House key="l" wall="#94abc4" roof="#e6ecf2" w={1.7} h={1.9} />],
  [25.2, -2.1, <Palm key="m" tall={1.7} />],
  [27.4, -2.4, <House key="n" wall="#c6d2e0" roof="#7593b3" w={1.9} h={1.3} />],
];

function World() {
  const { viewport, size, camera } = useThree();
  const calm = useMemo(still, []);
  calmly.on = calm;
  const cars = useRef<(THREE.Group | null)[]>([]);
  const things = useRef<(THREE.Group | null)[]>([]);
  const dashes = useRef<THREE.Group>(null!);
  const gone = useRef(0);
  const shown = useRef(0);
  const narrow = size.width <= 900;
  const unit = viewport.width / size.width;
  // The cards under the street have the same margins and columns, so each vehicle stands over its own.
  const pad = Math.max(Math.min(80, Math.max(18, size.width * 0.05)), (size.width - 1248) / 2);
  const col = (size.width - pad * 2) / 4;
  const scale = narrow ? Math.min(1, (viewport.width * 0.66) / 3.2) : Math.min(1.12, (col * unit * 0.8) / 3.1);

  useFrame((s, dt) => {
    const d = Math.min(dt, 0.05);
    if (!calm) gone.current += d * SPEED;
    shown.current = damp(shown.current, narrow ? stage.card : 0, 9, dt);
    camera.position.x = narrow ? shown.current * 4.6 : 0;
    const t = s.clock.elapsedTime;
    cars.current.forEach((g, i) => {
      if (!g) return;
      const long = FLEET[i].long * scale;
      const edge = narrow ? i * 4.6 : (pad + col * i - size.width / 2) * unit + long / 2 - 0.02;
      const drift = calm || narrow ? 0 : Math.sin(t * 0.5 + i * 2) * 0.07;
      g.position.set(edge + drift, calm ? 0 : Math.abs(Math.sin(t * 9 + i * 1.7)) * 0.012, 0.15);
      g.scale.setScalar(scale);
    });
    const left = camera.position.x - SPAN / 2;
    things.current.forEach((g, i) => {
      if (!g) return;
      const raw = SCENERY[i][0] - gone.current - left;
      g.position.x = left + (((raw % SPAN) + SPAN) % SPAN);
    });
    dashes.current.position.x = camera.position.x - ((gone.current + camera.position.x) % 1.5);
  });

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[7, -0.02, -14]} receiveShadow>
        <planeGeometry args={[90, 26]} />
        <meshStandardMaterial color="#c3d0de" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[7, 0, 0.45]} receiveShadow>
        <planeGeometry args={[90, 3.5]} />
        <meshStandardMaterial color="#1b1e23" roughness={1} />
      </mesh>
      <Block at={[7, 0.02, -1.42]} size={[90, 0.12, 0.26]} color="#e3e9f0" r={0.03} rough={0.9} />
      <group ref={dashes}>
        {Array.from({ length: 24 }, (_, i) => (
          <mesh key={i} rotation-x={-Math.PI / 2} position={[(i - 12) * 1.5, 0.006, 1.2]}>
            <planeGeometry args={[0.75, 0.09]} />
            <meshBasicMaterial color="#f7f9fa" />
          </mesh>
        ))}
      </group>
      {SCENERY.map(([, z, what], i) => (
        <group
          key={i}
          position-z={z}
          ref={(el) => {
            things.current[i] = el;
          }}
        >
          {what}
        </group>
      ))}
      {FLEET.map(({ It }, i) => (
        <group
          key={i}
          ref={(el) => {
            cars.current[i] = el;
          }}
        >
          <It />
        </group>
      ))}
    </>
  );
}

export default function Street({ active }: SceneProps) {
  return (
    <Canvas flat shadows dpr={[1, 2]} frameloop={active ? 'always' : 'never'} camera={{ position: [0, 3.4, 15], fov: 19 }} onCreated={({ camera }) => camera.rotation.set(-0.11, 0, 0)} gl={{ alpha: true, antialias: true }} style={{ touchAction: 'pan-y', pointerEvents: 'none' }}>
      <Studio strength={0.55} />
      <directionalLight position={[-6, 9, 7]} intensity={1.7} castShadow shadow-mapSize={[2048, 1024]} shadow-camera-left={-12} shadow-camera-right={20} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-normalBias={0.03} />
      <World />
    </Canvas>
  );
}
