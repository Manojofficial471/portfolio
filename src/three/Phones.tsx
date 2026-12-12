'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { damp, still } from '@/lib/stage';
import { Phone, Studio, type SceneProps } from './kit';

/** Which screens, middle one first. */
const ORDER: Record<string, number[]> = { kaasuwise: [1, 3, 4], paadal: [2, 1, 3] };

function Trio({ app }: { app: string }) {
  const maps = useTexture(ORDER[app].map((n) => `/shots/${app}-${n}.webp`));
  useMemo(() => {
    for (const m of maps) {
      m.colorSpace = THREE.SRGBColorSpace;
      m.anisotropy = 12;
    }
  }, [maps]);
  const all = useRef<THREE.Group>(null!);
  const each = useRef<(THREE.Group | null)[]>([]);
  const front = useRef(0);
  const { viewport, gl } = useThree();
  const calm = useMemo(still, []);

  useFrame((s, dt) => {
    const r = gl.domElement.getBoundingClientRect();
    // 0 as the band comes in from below, 1 once it is in the middle of the window.
    const seen = calm ? 1 : Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * 0.5 + r.height * 0.5)));
    const open = seen * seen * (3 - 2 * seen);
    const px = calm ? 0 : s.pointer.x, py = calm ? 0 : s.pointer.y;
    const g = all.current;
    g.rotation.y = damp(g.rotation.y, px * 0.22 + (1 - open) * 0.9, 5, dt);
    g.rotation.x = damp(g.rotation.x, -py * 0.1 + 0.03, 5, dt);
    g.scale.setScalar(Math.min(viewport.height / 5.35, viewport.width / 5.1));
    each.current.forEach((p, i) => {
      if (!p) return;
      // Whoever was tapped stands in the middle, the other two flank it.
      const place = (i - front.current + 3) % 3;
      const side = place === 0 ? 0 : place === 1 ? -1 : 1;
      const bob = calm ? 0 : Math.sin(s.clock.elapsedTime * 0.9 + i * 1.9) * 0.05;
      p.position.x = damp(p.position.x, side * 1.52 * open, 6, dt);
      p.position.y = damp(p.position.y, side === 0 ? bob : -0.22 + bob, 6, dt);
      p.position.z = damp(p.position.z, side === 0 ? 0.55 : -0.65, 6, dt);
      p.rotation.y = damp(p.rotation.y, side * -0.42 * open, 6, dt);
      p.rotation.z = damp(p.rotation.z, side * -0.07 * open, 6, dt);
    });
  });

  return (
    <group ref={all}>
      {maps.map((m, i) => (
        <group
          key={i}
          ref={(el) => {
            each.current[i] = el;
          }}
          onClick={(e) => {
            e.stopPropagation();
            front.current = i;
          }}
          onPointerOver={() => (gl.domElement.style.cursor = 'pointer')}
          onPointerOut={() => (gl.domElement.style.cursor = '')}
        >
          <Phone map={m} />
        </group>
      ))}
    </group>
  );
}

export default function Phones({ active, app }: SceneProps) {
  return (
    <Canvas flat dpr={[1, 2]} frameloop={active ? 'always' : 'never'} camera={{ position: [0, 0, 13], fov: 26 }} gl={{ alpha: true, antialias: true }} style={{ touchAction: 'pan-y' }}>
      <Studio />
      <Trio app={app} />
    </Canvas>
  );
}
