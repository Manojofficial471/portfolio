'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent, type PointerEvent, type ReactNode } from 'react';
import Scene from '@/components/Scene';
import Swap from '@/components/Swap';
import { EXTRAS, LIGHTS, SHAPES, TALLEST, WALLS, readName, type Extra, type Light, type Shape, type Wall } from '@/lib/city';
import { me, towers } from '@/lib/content';
import { DRAFT, pad, town } from '@/lib/town';

const NEW = 5;

const SHAPE_ICONS: Record<Shape, ReactNode> = {
  tower: <path d="M7 21V4h10v17M10 8h1m2 0h1m-4 4h1m2 0h1m-4 4h1m2 0h1" />,
  round: <path d="M7 21V8a5 4 0 0 1 10 0v13M7 9h10M10 13v4m4-4v4" />,
  steps: <path d="M4 21v-8h16v8M7 13V8h10v5M10 8V3h4v5" />,
  house: <path d="M3 12l9-8 9 8M6 10v11h12V10M10.5 21v-5h3v5" />,
  shop: <path d="M5 11v10h14V11M3 11l2-6h14l2 6zM9 5l-1 6m7-6l1 6M10 21v-6h4v6" />,
};
const EXTRA_ICONS: Record<Extra, ReactNode> = {
  none: <path d="M5 12h14" />,
  flag: <path d="M7 21V4h11l-3 4 3 4H7" />,
  tank: <path d="M6 7a6 2.5 0 0 1 12 0v7H6zM8 14v7m8-7v7" />,
  trees: <path d="M12 21v-9m0 5l-3-3m3 1l3-3M12 15a6 6 0 1 1 0-12 6 6 0 0 1 0 12z" />,
  star: <path d="M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200L12 16.900 6.400 20l1.300-6.200L3 9.500l6.300-.7z" />,
};
const EXTRA_NAMES: Record<Extra, string> = { none: 'Nothing', flag: 'Flag', tank: 'Tank', trees: 'Trees', star: 'Star' };
const title = (s: string) => s[0].toUpperCase() + s.slice(1);

function Tiles<T extends string>({ legend, name, all, now, icons, label, pick }: { legend: string; name: string; all: readonly T[]; now: T; icons: Record<T, ReactNode>; label: (t: T) => string; pick: (t: T) => void }) {
  return (
    <fieldset className="tiles">
      <legend>{legend}</legend>
      {all.map((t) => (
        <label key={t} className="pick">
          <input type="radio" name={name} value={t} checked={now === t} onChange={() => pick(t)} />
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {icons[t]}
            </svg>
            {label(t)}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Colours<T extends string>({ legend, name, all, now, pick }: { legend: string; name: string; all: Record<T, string>; now: T; pick: (t: T) => void }) {
  return (
    <fieldset className="setting">
      <legend>{legend}</legend>
      {(Object.keys(all) as T[]).map((t) => (
        <label key={t} className="pick lamp" style={{ '--lamp': all[t] } as CSSProperties}>
          <input type="radio" name={name} value={t} aria-label={title(t)} checked={now === t} onChange={() => pick(t)} />
          <span />
        </label>
      ))}
    </fieldset>
  );
}

const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const surprise = () =>
  town.plan({ shape: any(SHAPES), tall: 1 + Math.floor(Math.random() * TALLEST), wall: any(Object.keys(WALLS) as Wall[]), light: any(Object.keys(LIGHTS) as Light[]), extra: any(EXTRAS) });

/** Where the thumb goes to walk, on a touch screen. */
function Stick() {
  const knob = useRef<HTMLSpanElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), r = b.width / 2;
    let x = (e.clientX - b.left - r) / (r * 0.7), y = (e.clientY - b.top - r) / (r * 0.7);
    const long = Math.hypot(x, y);
    if (long > 1) [x, y] = [x / long, y / long];
    [pad.x, pad.y] = [x, y];
    knob.current!.style.transform = `translate(${x * r * 0.6}px, ${y * r * 0.6}px)`;
  };
  const stop = () => {
    pad.x = pad.y = 0;
    knob.current!.style.transform = '';
  };
  return (
    <div
      className="stick"
      aria-hidden="true"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      <span ref={knob} />
    </div>
  );
}

/** The opening screen: a small city at night around my palace. Every visitor can design one building, and it stays. */
export default function City() {
  const box = useRef<HTMLElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const { city, state, plan, mine, look, walking, designing } = useSyncExternalStore(town.listen, town.get, town.first);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [flat, setFlat] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const add = useRef<HTMLButtonElement>(null);

  // Fetched when nearly on screen, then again now and then, so other visitors' lights come on too.
  useEffect(() => {
    let timer = 0;
    const watch = new IntersectionObserver(
      ([e]) => {
        clearInterval(timer);
        if (!e.isIntersecting) {
          // Left behind, a tower's details would sit on top of the next section.
          if (town.get().look < 0 && !town.get().designing) town.look(0);
          return;
        }
        void town.load();
        timer = window.setInterval(() => document.hidden || void town.load(), 30_000);
      },
      { rootMargin: '0px' },
    );
    watch.observe(box.current!);
    return () => {
      watch.disconnect();
      clearInterval(timer);
    };
  }, []);

  // Walking fills the screen. Where a browser has no full screen, as on iPhones, it fills the page.
  useEffect(() => {
    if (!walking) return;
    const el = view.current!, page = document.documentElement, from = scrollY;
    const opener = document.activeElement as HTMLElement | null;
    page.classList.add('walking');
    el.focus({ preventScroll: true });
    let full = false;
    el.requestFullscreen?.().then(() => (full = true), () => {});
    const left = () => full && !document.fullscreenElement && town.walk(false);
    document.addEventListener('fullscreenchange', left);
    return () => {
      document.removeEventListener('fullscreenchange', left);
      page.classList.remove('walking');
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      scrollTo({ top: from, behavior: 'instant' });
      opener?.focus({ preventScroll: true });
    };
  }, [walking]);

  const open = () => {
    town.design(true);
    scrollTo({ top: 0, behavior: 'instant' });
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };
  const close = () => {
    town.design(false);
    setProblem('');
    requestAnimationFrame(() => add.current?.focus({ preventScroll: true }));
  };

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const named = readName(plan.name);
    if ('problem' in named) {
      setProblem(named.problem);
      (form.elements.namedItem('name') as HTMLInputElement).focus();
      return;
    }
    setBusy(true);
    const wrong = await town.build(String(new FormData(form).get('website') ?? ''));
    setProblem(wrong ?? '');
    setBusy(false);
    // The form is gone, so carry on from the button that finds the new building.
    if (!wrong) requestAnimationFrame(() => {
      scrollTo({ top: 0, behavior: 'instant' });
      add.current?.focus({ preventScroll: true });
    });
  };

  // Towers count down from -1.
  const tower = walking || designing ? undefined : towers[-look - 1];
  const newest = city.slice(-NEW).reverse();
  return (
    <section id="city" className={`city ${designing ? 'designing' : ''}`} ref={box}>
      <div ref={view} className={`city-view ${walking ? 'on-foot' : ''}`} tabIndex={-1}>
        <Scene name="city" label={`A small city at night in 3D. My gold and ivory palace stands in the middle with my apps around it, and ${city.length} buildings added by visitors.`} onBroken={() => setFlat(true)} />
        {walking ? (
          <>
            <button type="button" className="btn small whole" onClick={() => town.walk(false)}>
              <Swap then="Fly back up">Leave the street</Swap>
            </button>
            <p className="how mouse">Walk with W A S D or the arrow keys. Hold Shift to run. Drag to look around.</p>
            <p className="how touch">Left thumb walks. Drag anywhere else to look around.</p>
            <Stick />
          </>
        ) : (
          look !== 0 && !tower && (
            <button type="button" className="btn small dim whole" onClick={() => town.look(0)}>
              <Swap then="Zoom out">See the whole city</Swap>
            </button>
          )
        )}
        <div aria-live="polite">
          {tower && (
            <div key={tower.name} className="about-tower">
              <h3>{tower.name}</h3>
              <button type="button" className="close" onClick={() => town.look(0)}>
                Close
              </button>
              <p className="kind">{tower.kind}</p>
              <p>{tower.text}</p>
              {tower.links.length > 0 && (
                <p className="links">
                  {tower.links.map((l) => (
                    <a key={l.href} href={l.href}>
                      {l.label}
                    </a>
                  ))}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="city-words" inert={walking}>
        {designing && !mine ? (
          <>
            <h2 ref={heading} tabIndex={-1}>
              Leave a light on
            </h2>
            <form onSubmit={send} noValidate>
              <label htmlFor="city-name">Your name</label>
              <input
                id="city-name"
                name="name"
                autoComplete="given-name"
                value={plan.name}
                aria-invalid={!!problem}
                aria-describedby="city-note"
                onFocus={() => town.look(DRAFT)}
                onChange={(e) => {
                  town.plan({ name: e.target.value });
                  setProblem('');
                }}
              />
              <p id="city-note" className={problem ? 'problem' : 'note'} role={problem ? 'alert' : undefined}>
                {problem || 'Everyone who visits can see it.'}
              </p>
              <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <Tiles legend="Building" name="shape" all={SHAPES} now={plan.shape} icons={SHAPE_ICONS} label={title} pick={(shape) => town.plan({ shape })} />
              <div className="setting">
                <label htmlFor="city-tall">Height</label>
                <input id="city-tall" type="range" min={1} max={TALLEST} step={1} value={plan.tall} onChange={(e) => town.plan({ tall: Number(e.target.value) })} />
              </div>
              <Colours legend="Walls" name="wall" all={WALLS} now={plan.wall} pick={(wall) => town.plan({ wall })} />
              <Colours legend="Light" name="light" all={LIGHTS} now={plan.light} pick={(light) => town.plan({ light })} />
              <Tiles legend="Something extra" name="extra" all={EXTRAS} now={plan.extra} icons={EXTRA_ICONS} label={(e) => EXTRA_NAMES[e]} pick={(extra) => town.plan({ extra })} />
              <div className="row">
                <button className="btn" aria-disabled={busy}>
                  <Swap then={busy ? 'One moment' : 'Light it up'}>{busy ? 'Switching on' : 'Switch on my light'}</Swap>
                </button>
                <button type="button" className="btn line" onClick={surprise}>
                  <Swap then="Roll the dice">Surprise me</Swap>
                </button>
                <button type="button" className="cancel" onClick={close}>
                  Cancel
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h1>Manoj builds Flutter apps</h1>
            <p className="intro">I make apps for Android and iPhone, from {me.city}. This is my city: the palace is mine, the blue towers are my apps (tap one), and visitors built the rest.</p>
            <div className="row start">
              {!flat && (
                <button type="button" className="btn" onClick={() => town.walk(true)}>
                  <Swap then="Let’s go">Walk the streets</Swap>
                </button>
              )}
              {!flat && mine && (
                <button ref={add} type="button" className="btn line" onClick={() => town.look(mine.id)}>
                  <Swap then="Take me home">Find my building</Swap>
                </button>
              )}
              {!flat && !mine && state === 'open' && (
                <button ref={add} type="button" className="btn line" onClick={open}>
                  <Swap then="Leave a light on">Add your building</Swap>
                </button>
              )}
            </div>
            <p className="quick-links">
              <a href="#apps">See my apps</a>
              <a href={me.resume}>Résumé</a>
            </p>
            <p className="said" role="status">
              {mine && look === mine.id && `${mine.name}, your light is on.`}
            </p>
          </>
        )}

        {!designing && !flat && newest.length > 0 && (
          <div className="newest">
            <h3>Just moved in</h3>
            <ul>
              {newest.map((b) => (
                <li key={b.id}>
                  <button type="button" aria-pressed={look === b.id} onClick={() => town.look(look === b.id ? 0 : b.id)}>
                    {b.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
