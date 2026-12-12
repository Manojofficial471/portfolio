import More from '@/components/More';
import Scene from '@/components/Scene';
import Story from '@/components/Story';
import Street from '@/components/Street';
import Terminal from '@/components/Terminal';
import { jobs, me, own, school, tools } from '@/lib/content';

export default function Page() {
  return (
    <>
      <header className="nav">
        <a className="brand" href="#top">
          Manoj
        </a>
        <nav aria-label="Main">
          <a href="#story">How apps work</a>
          <a href="#apps">My apps</a>
          <a href="#work">Work</a>
          <a href="#about">About</a>
        </nav>
        <a className="btn small" href={`mailto:${me.email}`}>
          Email me
        </a>
      </header>

      <main id="top">
        <Story />

        <div id="apps">
          {own.map((a) => (
            <section key={a.id} className={`app ${a.id}`}>
              <div className="app-words">
                <h2>{a.name}</h2>
                <p className="tagline">{a.line}</p>
                <p>{a.text}</p>
                <p className="made">{a.made.join(', ')}</p>
                <div className="row">
                  {a.links.map((l, i) => (
                    <a key={l.href} className={i ? 'btn line' : 'btn'} href={l.href}>
                      {l.label}
                    </a>
                  ))}
                </div>
              </div>
              <Scene name="phones" app={a.id} label={`${a.name} on three phones: ${a.shots.slice(0, 3).join(', ')}.`} />
            </section>
          ))}
        </div>

        <section id="work" className="street">
          <div className="street-head">
            <h2>Apps that get people moving</h2>
            <p>Four I’ve worked on professionally. Three of the four help someone catch a ride.</p>
          </div>
          <Scene name="street" label="A toy street in 3D with a taxi, a bus, a cab and a site pickup truck driving along it." />
          <Street />
        </section>

        <section className="shelf">
          <h2>More from my shelf</h2>
          <div className="shelf-grid">
            <Scene name="tiles" label="Four 3D app icons, one for each app in the list." />
            <More />
          </div>
        </section>

        <section id="about" className="about">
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
            <Terminal />
          </div>
        </section>
      </main>

      <footer className="foot">
        <h2>Have an app in mind?</h2>
        <a className="mail" href={`mailto:${me.email}`}>
          {me.email}
        </a>
        <p>
          <a href={`tel:${me.phone.replace(/ /g, '')}`}>{me.phone}</a>
          <a href={me.linkedin}>LinkedIn</a>
          <a href={me.github}>GitHub</a>
          <a href={me.resume}>Résumé</a>
        </p>
      </footer>
    </>
  );
}
