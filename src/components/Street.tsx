'use client';

import { work } from '@/lib/content';
import { stage } from '@/lib/stage';

/** The work apps, each standing under its own vehicle. On a phone they swipe, and the camera follows. */
export default function Street() {
  return (
    <ul
      className="cards"
      tabIndex={0}
      aria-label="Work apps"
      onScroll={(e) => {
        const t = e.currentTarget;
        const room = t.scrollWidth - t.clientWidth;
        stage.card = room > 4 ? (t.scrollLeft / room) * (work.length - 1) : 0;
      }}
    >
      {work.map((w) => (
        <li key={w.name}>
          <h3>{w.name}</h3>
          <p className="kind">{w.kind}</p>
          <p>{w.text}</p>
          {w.links.length > 0 && (
            <p className="links">
              {w.links.map((l) => (
                <a key={l.href} href={l.href}>
                  {l.label}
                </a>
              ))}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
