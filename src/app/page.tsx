import City from '@/components/City';
import Contact from '@/components/Contact';
import More from '@/components/More';
import Scene from '@/components/Scene';
import Story from '@/components/Story';
import Swap from '@/components/Swap';
import { jobs, me, own, school, tools, work } from '@/lib/content';

/** What the buttons under my own apps say while the mouse is on them. */
const SAYS: Record<string, string> = { 'Visit the site': 'Take a look', 'Download for Android': 'Get the app', Code: 'Read it' };

export default function Page() {
  return (
    <>
      <header className="nav">
        <a className="brand" href="#top">
          Manoj
        </a>
        <nav aria-label="Main">
          <a href="#apps">My apps</a>
          <a href="#work">Work</a>
          <a href="#story">How apps work</a>
          <a href="#about">About</a>
        </nav>
        <a className="btn small" href={`mailto:${me.email}`}>
          <Swap then="Say hello">Email me</Swap>
        </a>
      </header>

      <main id="top">
        <City />

        <div id="apps">
          {own.map((a) => (
            <section key={a.id} className={`lit app ${a.id}`}>
              <div className="app-words">
                <h2>{a.name}</h2>
                <p className="tagline">{a.line}</p>
                <p>{a.text}</p>
                <p className="made">{a.made.join(', ')}</p>
                <div className="row">
                  {a.links.map((l, i) => (
                    <a key={l.href} className={i ? 'btn line' : 'btn'} href={l.href}>
                      <Swap then={SAYS[l.label] ?? l.label}>{l.label}</Swap>
                    </a>
                  ))}
                </div>
              </div>
              <Scene name="phones" app={a.id} label={`${a.name} on three phones: ${a.shots.slice(0, 3).join(', ')}.`} />
            </section>
          ))}
        </div>

        <section id="work" className="lit client">
          <div>
            <h2>Client work</h2>
            <p>Four apps I’ve worked on professionally.</p>
          </div>
          <ul>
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
                        <span className="unseen">, {w.name} on Google Play</span>
                      </a>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>

        <Story />

        <section className="lit shelf">
          <h2>More from my shelf</h2>
          <div className="shelf-grid">
            <Scene name="tiles" label="Four 3D app icons, one for each app in the list." />
            <More />
          </div>
        </section>

        <section id="about" className="lit about">
          <div>
            <h2>Where I’ve worked</h2>
            {jobs.map((j) => (
              <article key={j.company}>
                <h3>{j.company}</h3>
                <p className="when">Flutter developer, {j.when}</p>
                <p>{j.text}</p>
              </article>
            ))}
            <dl className="school">
              {school.map(([what, where]) => (
                <div key={what}>
                  <dt>{what}</dt>
                  <dd>{where}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h2>What I build with</h2>
            <dl className="tools">
              {tools.map(([area, list]) => (
                <div key={area}>
                  <dt>{area}</dt>
                  <dd>{list}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="lit foot">
        <Contact />
      </footer>
    </>
  );
}
