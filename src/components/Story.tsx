'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import Apart from '@/components/Apart';
import Scene from '@/components/Scene';
import { chapters, type Chapter } from '@/lib/chapters';
import { me } from '@/lib/content';
import { flow, stage, still } from '@/lib/stage';

const LAST = chapters.length;

function Play({ kind }: { kind: NonNullable<Chapter['play']> }) {
  const { count, saved, online } = useSyncExternalStore(flow.listen, flow.get, flow.first);
  const waiting = count - saved;
  return (
    <div className="play">
      <button type="button" className="btn" onClick={flow.tap}>
        Press the button
      </button>
      {kind !== 'tap' && (
        <button type="button" className="btn line" role="switch" aria-checked={online} onClick={() => flow.online(!online)}>
          Internet: {online ? 'on' : 'off'}
        </button>
      )}
      <output aria-live="polite">
        {count === 0 ? 'No taps yet' : waiting === 0 ? `${count} saved` : online ? `${waiting} on the way` : `${waiting} waiting`}
      </output>
    </div>
  );
}

/** One 3D world that stays on screen while the page scrolls through its chapters. */
export default function Story() {
  const track = useRef<HTMLElement>(null);
  const { step } = useSyncExternalStore(flow.listen, flow.get, flow.first);

  const room = () => track.current!.offsetHeight - (track.current!.firstElementChild as HTMLElement).offsetHeight;
  const go = (i: number) => scrollTo({ top: track.current!.offsetTop - 72 + (room() * i) / LAST, behavior: still() ? 'instant' : 'smooth' });

  useEffect(() => {
    const look = () => {
      const gone = 72 - track.current!.getBoundingClientRect().top;
      stage.at = Math.min(LAST, Math.max(0, (gone / room()) * LAST));
      flow.step(Math.round(stage.at));
    };
    look();
    addEventListener('scroll', look, { passive: true });
    addEventListener('resize', look);
    return () => {
      removeEventListener('scroll', look);
      removeEventListener('resize', look);
    };
  }, []);

  return (
    <section className="story" ref={track} aria-label="How a Flutter app works, from one widget to one saved tap">
      <div className={`world ${step > 6 ? 'far' : ''} ${step === LAST ? 'last' : ''}`}>
        <Scene
          name="world"
          label="A 3D phone, first pulled apart into its Flutter widgets, then built again one widget at a time. A tap then travels from the phone through state, the internet, a server and a database, and back."
        />

        <div className={`words opening ${step === 0 ? 'now' : ''}`}>
          <h1>Manoj builds Flutter apps</h1>
          <p>I make apps for Android and iPhone, from {me.city}. Scroll to watch one being built, piece by piece, then see what happens behind the screen when you press a button.</p>
          <div className="row">
            <a className="btn" href="#apps">
              See my apps
            </a>
            <a className="btn line" href={me.resume}>
              Résumé
            </a>
          </div>
        </div>
        <div className={`extras ${step === 0 ? 'now' : ''}`}>
          <Apart />
        </div>

        {chapters.map((c, i) => (
          <div key={c.name} className={`words ${step === i + 1 ? 'now' : ''}`}>
            <h2>{c.title}</h2>
            <p>{c.text}</p>
            {c.term && <p className="term">Developers call this: {c.term}</p>}
            {c.play && <Play kind={c.play} />}
          </div>
        ))}

        <ol className="rail" aria-label="Chapters">
          {['Opening', ...chapters.map((c) => c.name)].map((name, i) => (
            <li key={name}>
              <button type="button" aria-current={step === i ? 'step' : undefined} onClick={() => go(i)}>
                <span>{name}</span>
              </button>
            </li>
          ))}
        </ol>
        <p className="hint">Drag to look around. Tap the floor.</p>
      </div>
      <span id="story" style={{ top: `calc((100% - 100svh + 4.5rem) / ${LAST})` }} />
    </section>
  );
}
