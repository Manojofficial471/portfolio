'use client';

import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';

const SCENES = {
  world: lazy(() => import('@/three/World')),
  phones: lazy(() => import('@/three/Phones')),
  tiles: lazy(() => import('@/three/Tiles')),
  city: lazy(() => import('@/three/City')),
};

/** If a scene cannot run, the page carries on without it. */
class Quiet extends Component<{ children: ReactNode; instead: ReactNode; onBroken?: () => void }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch() {
    this.props.onBroken?.();
  }
  render() {
    return this.state.broken ? this.props.instead : this.props.children;
  }
}

/** A 3D scene that loads when it is nearly on screen and rests when it is not. */
export default function Scene({ name, app = '', label, className = '', onBroken }: { name: keyof typeof SCENES; app?: string; label: string; className?: string; onBroken?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const load = new IntersectionObserver(([e]) => e.isIntersecting && setWanted(true), { rootMargin: '700px' });
    const run = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: '60px' });
    load.observe(box.current!);
    run.observe(box.current!);
    return () => {
      load.disconnect();
      run.disconnect();
    };
  }, []);

  const It = SCENES[name];
  return (
    <div ref={box} className={`scene ${className}`} role="img" aria-label={label}>
      {wanted && (
        <Quiet onBroken={onBroken} instead={name === 'phones' && <div className="flat">{[1, 2, 3].map((n) => <img key={n} src={`/shots/${app}-${n}.webp`} alt="" />)}</div>}>
          <Suspense fallback={null}>
            <It active={active} app={app} />
          </Suspense>
        </Quiet>
      )}
    </div>
  );
}
