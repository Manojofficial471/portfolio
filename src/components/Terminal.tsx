'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { jobs, me, more, own, tools, work, type Link } from '@/lib/content';

type Entry = { id: number; command: string; lines: string[]; link?: Link };

const SAY: Record<string, () => { lines: string[]; link?: Link }> = {
  help: () => ({ lines: ['about, apps, skills, experience, contact, resume, clear'] }),
  about: () => ({ lines: [`${me.name}, Flutter developer in ${me.city}.`, 'Building Android and iOS apps since February 2024.'] }),
  apps: () => ({ lines: [own.map((a) => a.name).join(', '), work.map((a) => a.name).join(', '), more.map((a) => a.name).join(', ')] }),
  skills: () => ({ lines: tools.map(([area, list]) => `${area}: ${list}`) }),
  experience: () => ({ lines: jobs.map((j) => `${j.company}, ${j.when}`) }),
  contact: () => ({ lines: [me.email, me.phone], link: { label: 'Write an email', href: `mailto:${me.email}` } }),
  resume: () => ({ lines: ['Opens as a PDF.'], link: { label: 'Open the résumé', href: me.resume } }),
};
const ALIAS: Record<string, string> = { whoami: 'about', projects: 'apps', cv: 'resume', 'flutter doctor': 'skills', ls: 'apps' };
const BUTTONS = ['about', 'apps', 'skills', 'contact'];

export default function Terminal() {
  const [entries, setEntries] = useState<Entry[]>([{ id: 0, command: 'about', ...SAY.about() }]);
  const [value, setValue] = useState('');
  const next = useRef(1);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    log.current!.scrollTop = log.current!.scrollHeight;
  }, [entries]);

  const run = (raw: string) => {
    const typed = raw.trim().toLowerCase();
    setValue('');
    if (!typed) return;
    if (typed === 'clear') return setEntries([]);
    const command = ALIAS[typed] ?? typed;
    const said = Object.hasOwn(SAY, command) ? SAY[command]() : { lines: [`There is no “${typed}” here. Try help.`] };
    setEntries((all) => [...all, { id: next.current++, command: typed, ...said }].slice(-12));
  };

  return (
    <div className="terminal">
      <div className="log" ref={log} role="log" aria-label="Terminal output" tabIndex={0}>
        {entries.map((e) => (
          <div key={e.id}>
            <p className="typed">{e.command}</p>
            {e.lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
            {e.link && <a href={e.link.href}>{e.link.label}</a>}
          </div>
        ))}
      </div>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          run(value);
        }}
      >
        <input id="command" aria-label="Type a command" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Type help" autoComplete="off" autoCapitalize="none" spellCheck={false} />
        <button type="submit">Run</button>
      </form>
      <div className="quick">
        {BUTTONS.map((b) => (
          <button key={b} type="button" onClick={() => run(b)}>
            {b}
          </button>
        ))}
      </div>
    </div>
  );
}
