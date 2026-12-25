import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Environment, Lightformer } from '@react-three/drei';

export interface SceneProps { active: boolean; app: string }

/** A soft studio made of light panels, so nothing has to be downloaded. */
export function Studio({ strength = 1 }: { strength?: number }) {
  return (
    <Environment resolution={128} frames={1}>
      <color attach="background" args={['#9c9c9c']} />
      <Lightformer intensity={3 * strength} position={[0, 5, 3]} rotation={[Math.PI / 2, 0, 0]} scale={[9, 5, 1]} />
      <Lightformer intensity={2 * strength} position={[-5, 1, 4]} rotation={[0, -0.9, 0]} scale={[2, 7, 1]} />
      <Lightformer intensity={1.2 * strength} position={[5, 0, 4]} rotation={[0, 0.9, 0]} scale={[2, 6, 1]} />
    </Environment>
  );
}

/** A flat rectangle with round corners, its picture fitted edge to edge. */
export function sheet(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ShapeGeometry(s, 12);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}

/** The page's typeface, once it is ready to draw with. */
export function useFont() {
  const [font, setFont] = useState('');
  useEffect(() => {
    const name = getComputedStyle(document.documentElement).getPropertyValue('--font-anek').trim() || 'system-ui';
    let here = true;
    const done = () => here && setFont(name);
    document.fonts.load(`700 40px ${name}`).then(done, done);
    return () => {
      here = false;
    };
  }, []);
  return font;
}

/** A see-through picture, drawn with [paint] on a canvas of [w] × [h] units at [scale] pixels each. */
export function usePicture(w: number, h: number, scale: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void, key: string) {
  const map = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * scale);
    cv.height = Math.round(h * scale);
    paint(cv.getContext('2d')!, cv.width, cv.height);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, scale, key]);
  useEffect(() => () => map.dispose(), [map]);
  return map;
}

export const PHONE = { w: 1.99, h: 4.15, d: 0.2, r: 0.31 };

/** A phone with [map] on its screen. */
export function Phone({ map }: { map?: THREE.Texture }) {
  const frame = useMemo(() => {
    const b = 0.045;
    const edge = sheet(PHONE.w - b * 2, PHONE.h - b * 2, PHONE.r - b).parameters.shapes as THREE.Shape;
    return new THREE.ExtrudeGeometry(edge, { depth: PHONE.d - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 6, curveSegments: 18 }).translate(0, 0, b);
  }, []);
  const bezel = useMemo(() => sheet(PHONE.w - 0.045, PHONE.h - 0.045, PHONE.r - 0.02), []);
  const glass = useMemo(() => sheet(PHONE.w - 0.13, PHONE.h - 0.13, PHONE.r - 0.06), []);
  return (
    <>
      <mesh geometry={frame} position-z={-PHONE.d / 2}>
        <meshStandardMaterial color="#c3ccd6" metalness={0.95} roughness={0.28} />
      </mesh>
      <mesh geometry={bezel} position-z={PHONE.d / 2 + 0.002}>
        <meshBasicMaterial color="#050608" />
      </mesh>
      <mesh geometry={glass} position-z={PHONE.d / 2 + 0.008}>
        {map ? <meshBasicMaterial map={map} toneMapped={false} /> : <meshStandardMaterial color="#050505" roughness={0.2} />}
      </mesh>
      {[0.75, 0.3].map((y) => (
        <mesh key={y} position={[-PHONE.w / 2 - 0.008, y, 0]}>
          <boxGeometry args={[0.025, 0.32, 0.07]} />
          <meshStandardMaterial color="#aab4bf" metalness={0.8} roughness={0.35} />
        </mesh>
      ))}
    </>
  );
}
