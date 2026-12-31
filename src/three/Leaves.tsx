'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { PBR } from './night';

/** Where leaves can fall from: x, height, z, and how wide the tree is. */
export type Tree = [number, number, number, number];

const EACH = 9, MOST = 420;

/** Leaves let go of the trees, drift down on the wind and rest a moment on the street. */
export default function Leaves({ trees, time }: { trees: Tree[]; time: { value: number } }) {
  const geometry = useMemo(() => {
    const count = Math.min(MOST, trees.length * EACH);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0.5, 0, 0.12, 0, 1, 0, 0, -1, 0, 0, 1, 0, -0.5, 0, 0.12], 3));
    const from = new Float32Array(count * 4), dice = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const [x, y, z, r] = trees[i % trees.length];
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
      from.set([x + Math.cos(a) * d, y * (0.65 + Math.random() * 0.3), z + Math.sin(a) * d, Math.random()], i * 4);
      dice.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    }
    g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 4));
    g.setAttribute('aDice', new THREE.InstancedBufferAttribute(dice, 4));
    g.instanceCount = count;
    return g;
  }, [trees]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { time },
        vertexShader: `
          uniform float time; attribute vec4 aFrom, aDice; varying float vTone; varying vec2 vLeaf; varying vec3 vW;
          void main() {
            float t = fract(time * mix(0.07, 0.13, aDice.x) + aFrom.w);
            float fall = min(t / 0.8, 1.0), air = 1.0 - smoothstep(0.94, 1.0, fall);
            float size = 0.042 * mix(0.75, 1.3, aDice.y) * smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.94, 1.0, t));
            float spin = fall * mix(8.0, 18.0, aDice.z) + aDice.w * 6.28, tip = sin(fall * 21.0 + aDice.x * 6.28) * air;
            vec3 p = position * size;
            p = vec3(p.x, p.y * tip - p.z, p.y * sqrt(1.0 - tip * tip * 0.9) + p.z * tip);
            p.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * p.xz;
            vec3 at = vec3(aFrom.x, mix(aFrom.y, 0.03, fall), aFrom.z);
            at.x += fall * 0.55 + sin(fall * 13.0 + aDice.w * 6.28) * 0.13;
            at.z += fall * 0.25 + cos(fall * 11.0 + aDice.y * 6.28) * 0.13;
            vTone = aDice.z; vLeaf = position.xy; vW = at + p;
            gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.0);
          }`,
        fragmentShader: `
          varying float vTone; varying vec2 vLeaf; varying vec3 vW;
          ${PBR}
          void main() {
            vec3 c = vTone < 0.4 ? vec3(0.9, 0.36, 0.04) : vTone < 0.7 ? vec3(0.95, 0.6, 0.1) : vTone < 0.85 ? vec3(0.62, 0.1, 0.04) : vec3(0.2, 0.42, 0.1);
            // A leaf is flat, so its own slope is all the shape it needs. Both sides count.
            vec3 eye = normalize(cameraPosition - vW), n = facingOf(vW, eye);
            // A pale rib down the middle, with veins running off it. Only close enough to see.
            float close = 1.0 - smoothstep(0.05, 0.25, fwidth(vLeaf.y)), side = abs(vLeaf.x);
            float vein = max(1.0 - smoothstep(0.02, 0.05, side), 0.6 * smoothstep(0.75, 0.95, cos((vLeaf.y - side * 0.8) * 24.0)));
            c *= 0.72 * (1.0 + 0.4 * (vein - 0.3) * close);
            gl_FragColor = vec4(lightOn(Surface(c, 0.0, 0.42 + 0.15 * vein * close, 0.045), n, eye, vW, 0.7), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [time],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
