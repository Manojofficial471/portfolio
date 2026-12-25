import type { PointerEvent, ReactNode } from 'react';
import { jobs, me, more, own, school } from '@/lib/content';

export type Way = 'email' | 'call' | 'linkedin' | 'github' | 'resume';

const tail = (url: string) => url.replace(/\/$/, '').split('/').pop()!;

const WAYS: { id: Way; name: string; value: string; href: string; icon: ReactNode }[] = [
  { id: 'email', name: 'Email', value: me.email, href: `mailto:${me.email}`, icon: <path d="M3 6.5h18v11.5H3zM3.5 7l8.5 6.5L20.5 7" /> },
  { id: 'call', name: 'Call', value: me.phone, href: `tel:${me.phone.replace(/ /g, '')}`, icon: <path d="M5 4h4l1.6 4.6-2.2 1.6a12 12 0 0 0 5.4 5.4l1.6-2.2L20 15v4c0 .8-.6 1.4-1.4 1.4C10.6 20 4 13.4 3.6 5.4 3.6 4.6 4.2 4 5 4z" /> },
  { id: 'linkedin', name: 'LinkedIn', value: me.name, href: me.linkedin, icon: <path d="M4 4h16v16H4zM8 11v5.5M8 7.8v.1M12 16.5V11M12 13.5c0-3.3 4.5-3.3 4.5 0v3" /> },
  { id: 'github', name: 'GitHub', value: `@${tail(me.github)}`, href: me.github, icon: <path d="M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5M13.3 5.5l-2.6 13" /> },
  { id: 'resume', name: 'Résumé', value: 'Open the PDF', href: me.resume, icon: <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" /> },
];

/** The ways to reach Manoj. Whichever is pointed at also opens on the phone above. */
export default function Ways({ at, show }: { at: Way | null; show: (way: Way | null) => void }) {
  const light = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <ul className="ways" onPointerLeave={() => show(null)}>
      {WAYS.map((w) => (
        <li key={w.id} className={at === w.id ? 'on' : undefined}>
          <a href={w.href} onPointerEnter={() => show(w.id)} onPointerMove={light} onFocus={() => show(w.id)} onBlur={() => show(null)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {w.icon}
            </svg>
            <span>
              <b>{w.name}</b>
              <small>{w.value}</small>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const projects = [
  ...own.filter((a) => a.links.some((l) => l.href.startsWith(me.github))).map((a) => ({ name: a.name, text: a.line })),
  ...more.filter((m) => m.href).map((m) => ({ name: m.name, text: m.text })),
];

/** What the phone shows for each of them. */
export function Screen({ way, message }: { way: Way; message: string }) {
  const face = <i className="face">{me.name[0]}</i>;
  return (
    <div key={way} className={`screen ${way}`}>
      {way === 'email' && (
        <>
          <h4>New message</h4>
          <p className="field">To: {me.email}</p>
          <p className="field">{message}</p>
        </>
      )}
      {way === 'call' && (
        <>
          {face}
          <h4>Manoj</h4>
          <p>{me.phone}</p>
          <p className="ringing">Calling</p>
        </>
      )}
      {way === 'linkedin' && (
        <>
          {face}
          <h4>{me.name}</h4>
          <p>Flutter developer, {me.city}</p>
          {jobs.map((j) => (
            <p key={j.company} className="item">
              <b>{j.company}</b>
              {j.when}
            </p>
          ))}
        </>
      )}
      {way === 'github' && (
        <>
          <h4>{tail(me.github)}</h4>
          {projects.map((p) => (
            <p key={p.name} className="item">
              <b>{p.name}</b>
              {p.text}
            </p>
          ))}
        </>
      )}
      {way === 'resume' && (
        <div className="paper">
          <h4>{me.name}</h4>
          <p>Flutter developer</p>
          {jobs.map((j) => (
            <p key={j.company}>
              <b>{j.company}</b>
              <br />
              {j.when}
            </p>
          ))}
          {school.map(([what, where]) => (
            <p key={what}>
              <b>{what}</b>
              <br />
              {where}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
