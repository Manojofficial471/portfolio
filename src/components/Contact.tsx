'use client';

import { useEffect, useRef, useState } from 'react';
import Swap from '@/components/Swap';
import Ways, { Screen, type Way } from '@/components/Ways';
import { me } from '@/lib/content';

const ASK = {
  need: { ask: 'What do you need?', picks: { 'A new app': 'I need a new app built', 'Help with my app': 'I need help with an app I already have', 'A Flutter developer': 'I’m hiring a Flutter developer' } },
  when: { ask: 'When?', picks: { 'Right away': 'I’d like to start right away.', 'Next month': 'I’d like to start next month.', 'Just exploring': 'I’m only exploring for now.' } },
} as const;
type Asked = keyof typeof ASK;

const inChennai = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...options }).format(new Date());

/** The time and day where Manoj is. Empty on the server, which cannot know when the page will be read. */
function useChennai() {
  const [now, setNow] = useState({ time: '', day: '' });
  useEffect(() => {
    const look = () => setNow({ time: inChennai({ hour: '2-digit', minute: '2-digit' }), day: inChennai({ weekday: 'long', day: 'numeric', month: 'long' }) });
    look();
    const t = setInterval(look, 5000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** A message put together by tapping, shown arriving on Manoj's phone, then opened as an email. */
export default function Contact() {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Record<Asked, string>>({ need: 'A new app', when: 'Right away' });
  const [said, setSaid] = useState('');
  const [sent, setSent] = useState(0);
  const [way, setWay] = useState<Way | null>(null);
  const phone = useRef<HTMLDivElement>(null);
  const { time, day } = useChennai();

  const who = name.trim();
  const need = (ASK.need.picks as Record<string, string>)[picked.need], when = (ASK.when.picks as Record<string, string>)[picked.when];
  const text = `Hi Manoj, ${who ? `I’m ${who}. ` : ''}${need}. ${when}`;
  const mail = `mailto:${me.email}?subject=${encodeURIComponent(`${picked.need}${who ? `, from ${who}` : ''}`)}&body=${encodeURIComponent(`${text}\n\n`)}`;

  // The phone leans towards the mouse.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lean = (e: PointerEvent) => {
      const el = phone.current;
      if (e.pointerType !== 'mouse' || !el) return;
      const r = el.getBoundingClientRect();
      if (r.top > innerHeight) return;
      el.style.setProperty('--x', String(Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 600))));
      el.style.setProperty('--y', String(Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / 400))));
    };
    addEventListener('pointermove', lean, { passive: true });
    return () => removeEventListener('pointermove', lean);
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(me.email);
      setSaid('Email address copied.');
    } catch {
      setSaid(`Couldn’t copy it. The address is ${me.email}`);
    }
  };

  return (
    <div className="contact">
      <div className="ask">
        <h2>Have an app in mind?</h2>
        <p className="lead">Tap a few answers and your message writes itself on my phone.</p>

        {(Object.keys(ASK) as Asked[]).map((k) => (
          <fieldset key={k}>
            <legend>{ASK[k].ask}</legend>
            {Object.keys(ASK[k].picks).map((p) => (
              <label key={p} className="chip">
                <input type="radio" name={k} checked={picked[k] === p} onChange={() => setPicked({ ...picked, [k]: p })} />
                <span>{p}</span>
              </label>
            ))}
          </fieldset>
        ))}
        <label className="your-name">
          <span>Your name</span>
          <input type="text" value={name} maxLength={30} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="row">
          <a
            className="btn"
            href={mail}
            onClick={() => {
              setSent(sent + 1);
              setSaid('Your email app should open with this message. If it doesn’t, copy my address.');
            }}
          >
            <Swap then="Ready to send">Open as an email</Swap>
          </a>
          <button type="button" className="btn line" onClick={copy}>
            <Swap then="Keep it handy">Copy my address</Swap>
          </button>
        </div>
        <p className="said" aria-live="polite">
          {said}
        </p>
      </div>

      <div className="handset" ref={phone} aria-hidden="true">
        <div key={`buzz${sent}`} className={sent ? 'shell buzz' : 'shell'}>
          <div className="lock">
            <i className="island" />
            <p className="day">{day || '\u00a0'}</p>
            <p className="clock">{time || '\u00a0'}</p>
            <p className="where">Chennai</p>
            <div key={`${picked.need}${picked.when}`} className="notice">
              <p>
                <b>{who || 'You'}</b>
                <small>now</small>
              </p>
              <p>{text}</p>
            </div>
            {way && <Screen way={way} message={text} />}
          </div>
        </div>
      </div>
      <Ways at={way} show={setWay} />
    </div>
  );
}
