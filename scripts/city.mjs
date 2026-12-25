// Look after the visitor city.
//   npm run city                 lists every building
//   npm run city -- remove 12    takes building 12 down (needs CITY_KEY in .env.local)
// Set CITY_SITE to use another address, such as http://localhost:3000.
const site = process.env.CITY_SITE ?? 'https://manoj-portfolio-kohl.vercel.app';
const [what, id] = process.argv.slice(2);

const res = what === 'remove'
  ? await fetch(`${site}/api/city?id=${encodeURIComponent(id ?? '')}`, { method: 'DELETE', headers: { Authorization: `Bearer ${process.env.CITY_KEY ?? ''}` } })
  : await fetch(`${site}/api/city`);
const answer = await res.json().catch(() => ({ problem: `The site answered ${res.status}` }));

if (!res.ok) {
  console.error(answer.problem);
  process.exitCode = 1;
} else if (what === 'remove') console.log(`Building ${answer.removed} is gone. The page catches up within a minute.`);
else if (!answer.open) console.log('The city has no database yet.');
else for (const b of answer.city) console.log(String(b.id).padStart(5), b.name);
