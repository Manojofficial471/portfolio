'use client';

import { more } from '@/lib/content';
import { stage } from '@/lib/stage';

export default function More() {
  return (
    <ul className="more" onPointerLeave={() => (stage.tile = -1)}>
      {more.map((m, i) => {
        const inside = (
          <>
            <b>{m.name}</b>
            <span>{m.text}</span>
            {m.href && <em>Code</em>}
          </>
        );
        return (
          <li key={m.name} onPointerEnter={() => (stage.tile = i)}>
            {m.href ? (
              <a href={m.href} onFocus={() => (stage.tile = i)} onBlur={() => (stage.tile = -1)}>
                {inside}
              </a>
            ) : (
              <div>{inside}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
