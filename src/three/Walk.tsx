'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { pad, town } from '@/lib/town';
import type { Person } from './Traffic';

/** Something you cannot walk through: its middle, and half its width and depth. */
export type Solid = { id: number; x: number; z: number; w: number; d: number };

const EYES = 0.215, BODY = 0.07, STRIDE = 0.75, RUN = 1.7;
const KEYS: Record<string, string> = { KeyW: 'on', ArrowUp: 'on', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnL', ArrowRight: 'turnR', ShiftLeft: 'run', ShiftRight: 'run' };

/** Walking through the city, seen through your own eyes. [pose] is where the camera should be. */
export default function Walk({ solids, reach, person, calm, pose, onNear }: { solids: Solid[]; reach: number; person: Person; calm: boolean; pose: THREE.PerspectiveCamera; onNear: (ids: number[]) => void }) {
  const gl = useThree((s) => s.gl);
  // Starts on a corner, looking up the street towards the palace.
  const me = useRef({ x: 2.62, z: 6.6, turn: 0.07, tip: 0.17, vx: 0, vz: 0, beat: 0 }).current;
  const held = useMemo(() => new Set<string>(), []);
  const near = useRef('');

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape') return town.walk(false);
      const k = KEYS[e.code];
      if (!k || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      held.add(k);
    };
    const up = (e: KeyboardEvent) => void held.delete(KEYS[e.code]);
    const drop = () => held.clear();
    let finger = -1, x = 0, y = 0;
    const press = (e: PointerEvent) => {
      if (finger !== -1) return;
      [finger, x, y] = [e.pointerId, e.clientX, e.clientY];
      el.setPointerCapture(e.pointerId);
    };
    const drag = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      const pace = e.pointerType === 'mouse' ? 0.0035 : 0.006;
      me.turn += (e.clientX - x) * pace;
      me.tip = THREE.MathUtils.clamp(me.tip + (e.clientY - y) * pace, -0.7, 1.2);
      [x, y] = [e.clientX, e.clientY];
    };
    const lift = (e: PointerEvent) => {
      if (e.pointerId === finger) finger = -1;
    };
    const touch = el.style.touchAction;
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', drop);
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointermove', drag);
    el.addEventListener('pointerup', lift);
    el.addEventListener('pointercancel', lift);
    person.on = true;
    return () => {
      el.style.touchAction = touch;
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', drop);
      el.removeEventListener('pointerdown', press);
      el.removeEventListener('pointermove', drag);
      el.removeEventListener('pointerup', lift);
      el.removeEventListener('pointercancel', lift);
      person.on = false;
      pad.x = pad.y = 0;
      onNear([]);
    };
  }, [gl, held, me, person, onNear]);

  // Runs before the city moves its camera.
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05), is = (k: string) => (held.has(k) ? 1 : 0);
    me.turn += (is('turnL') - is('turnR')) * 1.9 * dt;
    let on = is('on') - is('back') - pad.y, side = is('right') - is('left') + pad.x;
    const long = Math.hypot(on, side);
    if (long > 1) [on, side] = [on / long, side / long];
    const pace = is('run') || long > 0.95 && pad.y < -0.9 ? RUN : STRIDE;
    const sin = Math.sin(me.turn), cos = Math.cos(me.turn);
    me.vx = THREE.MathUtils.damp(me.vx, (-sin * on + cos * side) * pace, 9, dt);
    me.vz = THREE.MathUtils.damp(me.vz, (-cos * on - sin * side) * pace, 9, dt);

    // One direction at a time, so you slide along a wall and never stick to it.
    const free = (x: number, z: number) => Math.abs(x) < reach + 2.4 && Math.abs(z) < reach + 2.4 && !solids.some((s) => Math.abs(x - s.x) < s.w + BODY && Math.abs(z - s.z) < s.d + BODY);
    const stuck = !free(me.x, me.z);
    if (stuck || free(me.x + me.vx * dt, me.z)) me.x += me.vx * dt;
    if (stuck || free(me.x, me.z + me.vz * dt)) me.z += me.vz * dt;
    [person.x, person.z] = [me.x, me.z];

    const speed = Math.hypot(me.vx, me.vz);
    me.beat += speed * dt * 21;
    pose.position.set(me.x, EYES + (calm ? 0 : Math.sin(me.beat) * 0.0035 * Math.min(1, speed / STRIDE)), me.z);
    pose.rotation.set(me.tip, me.turn, 0, 'YXZ');

    // The names of the nearest few buildings that are in front of you.
    const ids = solids
      .map((s) => ({ id: s.id, far: Math.hypot(s.x - me.x, s.z - me.z), ahead: (s.x - me.x) * -sin + (s.z - me.z) * -cos }))
      .filter((s) => s.far < 3.2 && s.ahead > 0.2)
      .sort((a, b) => a.far - b.far)
      .slice(0, 3)
      .map((s) => s.id)
      .sort((a, b) => a - b);
    if (ids.join() !== near.current) {
      near.current = ids.join();
      onNear(ids);
    }
  }, -1);

  return null;
}
