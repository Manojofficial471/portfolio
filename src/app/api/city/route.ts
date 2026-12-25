import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { CITY_MAX, readLooks, readName } from '@/lib/city';
import { salt, store } from '@/lib/city-store';

const DAY = 86_400;
/** People share addresses at home and at work, so a few each. */
const PER_VISITOR = 3;
/** However many addresses a spammer has, the city grows no faster than this. */
const PER_DAY = 300;

const no = (status: number, problem: string) => Response.json({ problem }, { status });
const broken = (e: unknown) => {
  console.error('City:', e);
  return no(503, 'The city is not answering. Please try again in a minute.');
};

export async function GET() {
  if (!store) return Response.json({ open: false, city: [] });
  try {
    const city = await store.all();
    // Shared by every visitor for a few seconds, so a busy day does not mean a busy database.
    return Response.json({ open: true, city }, {
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Vercel-CDN-Cache-Control': 'max-age=10, stale-while-revalidate=30' },
    });
  } catch (e) {
    return broken(e);
  }
}

export async function POST(request: Request) {
  if (!store) return no(503, 'The city is not open yet.');
  const from = request.headers.get('origin');
  if (!from || !URL.canParse(from) || new URL(from).host !== request.headers.get('host')) return no(403, 'Please add your building from the site itself.');

  const text = await request.text();
  if (text.length > 1000) return no(413, 'That is too long.');
  let body: Record<string, unknown>;
  try {
    body = Object(JSON.parse(text));
  } catch {
    return no(400, 'That did not arrive properly. Please try again.');
  }
  // A field people never see. Only a bot fills it in.
  if (body.website) return no(400, 'That did not arrive properly. Please try again.');
  const named = readName(body.name);
  if ('problem' in named) return no(400, named.problem);
  const looks = readLooks(body);
  if (!looks) return no(400, 'Something about that building is not right. Please try again.');

  try {
    const address = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
    const visitor = createHmac('sha256', salt).update(address).digest('hex').slice(0, 24);
    if (!(await store.allow(`by:${visitor}`, PER_VISITOR, DAY))) return no(429, 'You have added enough for today. Come back tomorrow.');
    if (!(await store.allow(`day:${new Date().toISOString().slice(0, 10)}`, PER_DAY, DAY * 2))) return no(429, 'The builders are done for today. Come back tomorrow.');
    if ((await store.all()).length >= CITY_MAX) return no(409, 'Every plot is taken. Thank you for looking.');
    return Response.json(await store.add({ name: named.name, ...looks }), { status: 201 });
  } catch (e) {
    return broken(e);
  }
}

/** For me only: takes a building down. See scripts/city.mjs. */
export async function DELETE(request: Request) {
  const key = process.env.CITY_KEY;
  const hash = (s: string) => createHash('sha256').update(s).digest();
  if (!key || !timingSafeEqual(hash(request.headers.get('authorization') ?? ''), hash(`Bearer ${key}`))) return no(401, 'Wrong key.');
  if (!store) return no(503, 'The city is not open yet.');
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!Number.isInteger(id) || id < 1) return no(400, 'Which building?');
  try {
    return (await store.remove(id)) ? Response.json({ removed: id }) : no(404, 'No such building.');
  } catch (e) {
    return broken(e);
  }
}
