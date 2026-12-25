'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { more, type Glyph } from '@/lib/content';
import { GOLD, damp, stage, still } from '@/lib/stage';
import { Studio, usePicture, type SceneProps } from './kit';

/** Each drawn in a 100 × 100 box. */
const DRAW: Record<Glyph, (c: CanvasRenderingContext2D) => void> = {
  bill: (c) => {
    c.beginPath();
    c.moveTo(28, 20);
    c.lineTo(72, 20);
    c.lineTo(72, 80);
    for (let i = 1; i <= 4; i++) c.lineTo(72 - i * 11, i % 2 ? 73 : 80);
    c.closePath();
    for (const [y, w] of [[33, 28], [45, 28], [57, 16]]) c.rect(36, y, w, 5);
    c.fill('evenodd');
  },
  drop: (c) => {
    c.beginPath();
    c.moveTo(50, 18);
    c.bezierCurveTo(62, 38, 73, 48, 73, 60);
    c.arc(50, 60, 23, 0, Math.PI);
    c.bezierCurveTo(27, 48, 38, 38, 50, 18);
    c.fill();
  },
  note: (c) => {
    c.beginPath();
    c.ellipse(36, 70, 12, 9, -0.3, 0, 7);
    c.ellipse(68, 63, 12, 9, -0.3, 0, 7);
    c.fill();
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(45, 68);
    c.lineTo(45, 30);
    c.lineTo(77, 23);
    c.lineTo(77, 61);
    c.stroke();
  },
  spark: (c) => {
    for (const [x, y, r] of [[44, 54, 32], [74, 27, 14]]) {
      c.beginPath();
      c.moveTo(x, y - r);
      c.quadraticCurveTo(x, y, x + r, y);
      c.quadraticCurveTo(x, y, x, y + r);
      c.quadraticCurveTo(x, y, x - r, y);
      c.quadraticCurveTo(x, y, x, y - r);
      c.fill();
    }
  },
};

const shade = new THREE.Color();
const SIZE = 1.2, STEP = 1.45, COLS = 2;

function Tile({ i, calm }: { i: number; calm: boolean }) {
  const { glyph } = more[i];
  const white = (i + Math.floor(i / COLS)) % 2 === 0;
  const group = useRef<THREE.Group>(null!);
  const body = useRef<THREE.MeshPhysicalMaterial>(null!);
  const map = usePicture(1, 1, 320, (c, w) => {
    c.scale(w / 100, w / 100);
    c.fillStyle = c.strokeStyle = white ? '#051a1c' : '#ffffff';
    c.lineCap = c.lineJoin = 'round';
    DRAW[glyph](c);
  }, glyph);

  useFrame((s, dt) => {
    const g = group.current;
    const me = stage.tile === i;
    const t = calm ? 0 : s.clock.elapsedTime;
    g.position.z = damp(g.position.z, (me ? 1.15 : 0) + Math.sin(t * 0.9 + i * 1.3) * 0.07, 9, dt);
    body.current.color.lerp(shade.set(me ? GOLD : white ? '#ffffff' : '#177975'), 1 - Math.exp(-10 * Math.min(dt, 0.05)));
    g.rotation.y = damp(g.rotation.y, me ? 0.42 : 0, 8, dt);
    g.rotation.x = damp(g.rotation.x, me ? -0.3 : 0, 8, dt);
  });

  return (
    <group ref={group} position={[((i % COLS) - (COLS - 1) / 2) * STEP, ((Math.ceil(more.length / COLS) - 1) / 2 - Math.floor(i / COLS)) * STEP, 0]} onPointerOver={() => (stage.tile = i)} onPointerOut={() => (stage.tile = -1)}>
      <RoundedBox args={[SIZE, SIZE, 0.42]} radius={0.17} smoothness={5}>
        <meshPhysicalMaterial ref={body} roughness={0.32} clearcoat={0.6} clearcoatRoughness={0.25} />
      </RoundedBox>
      <mesh position-z={0.214}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshBasicMaterial map={map} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

function Wall() {
  const all = useRef<THREE.Group>(null!);
  const calm = useMemo(still, []);
  const { viewport } = useThree();
  useFrame((s, dt) => {
    const px = calm ? 0 : s.pointer.x, py = calm ? 0 : s.pointer.y;
    all.current.rotation.y = damp(all.current.rotation.y, 0.5 + px * 0.2, 5, dt);
    all.current.rotation.x = damp(all.current.rotation.x, 0.26 - py * 0.14, 5, dt);
    all.current.scale.setScalar(Math.min(viewport.height, viewport.width) / 4.3);
  });
  return (
    <group ref={all} rotation={[0.26, 0.5, 0]}>
      {more.map((m, i) => (
        <Tile key={m.name} i={i} calm={calm} />
      ))}
    </group>
  );
}

export default function Tiles({ active }: SceneProps) {
  return (
    <Canvas flat dpr={[1, 2]} frameloop={active ? 'always' : 'never'} camera={{ position: [0, 0, 13], fov: 26 }} gl={{ alpha: true, antialias: true }} style={{ touchAction: 'pan-y' }}>
      <Studio strength={0.9} />
      <directionalLight position={[-4, 5, 6]} intensity={0.9} />
      <Wall />
    </Canvas>
  );
}
