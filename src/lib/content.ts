/** Every word and link on the page. Change things here, not in the components. */
export const me = {
  name: 'Manoj Janaki Raman',
  city: 'Chennai',
  email: 'manojofficial471@gmail.com',
  phone: '+91 99436 57195',
  github: 'https://github.com/Manojofficial471',
  linkedin: 'https://www.linkedin.com/in/manoj-j-6376b2207/',
  resume: '/Manoj-Resume.pdf',
};

const repo = (name: string) => `${me.github}/${name}`;
const play = (id: string) => `https://play.google.com/store/apps/details?id=${id}`;

export type Link = { label: string; href: string };

export const own = [
  {
    id: 'kaasuwise',
    name: 'KaasuWise',
    line: 'Know what is safe to spend today.',
    text: 'A private money tracker that turns a monthly budget into one number for the day. Scan a UPI code, pay, and it is logged. Nothing leaves the phone: the app never asks for internet permission.',
    made: ['GetX', 'SQLite', 'Custom painters', 'Kotlin and SwiftUI widgets'],
    links: [
      { label: 'Visit the site', href: 'https://kaasuwise.vercel.app' },
      { label: 'Download for Android', href: `${repo('safe_spend')}/releases/latest/download/KaasuWise.apk` },
      { label: 'Code', href: repo('safe_spend') },
    ],
    shots: ['Home screen with the day’s safe amount', 'Monthly stats', 'Savings jars', 'Credit cards'],
  },
  {
    id: 'paadal',
    name: 'Paadal',
    line: 'A player that glows with every song.',
    text: 'A Spotify companion whose colours change to match the album art. It has lyrics that scroll in time, a landscape song mode, and one springy button that fans out into every tab.',
    made: ['Riverpod', 'go_router', 'Spotify Web API', 'OAuth PKCE'],
    links: [{ label: 'Code', href: repo('paadal') }],
    shots: ['Home screen', 'Now playing', 'Liked songs', 'Profile'],
  },
] as const;

/** Apps built for clients. The ones people can install come first. */
export const work: { name: string; kind: string; text: string; links: Link[] }[] = [
  {
    name: 'Kerala Cabs',
    kind: 'Cab booking, two apps',
    text: 'One app to book and track a cab, one for the driver who takes the trip, sharing the same live data.',
    links: [
      { label: 'Rider app', href: play('com.keralacabs.user.flutter') },
      { label: 'Driver app', href: play('com.kerala_cabs_driverapp_flutter') },
    ],
  },
  {
    name: 'Grivalam',
    kind: 'Bus booking',
    text: 'Pick a travel date, see which seats are free, and get the ticket. Seats stay current through Firebase.',
    links: [{ label: 'Google Play', href: play('com.newpackage.t_v_m.flutter') }],
  },
  {
    name: 'Davos Taxi',
    kind: 'Taxi booking',
    text: 'For riders and drivers: sign in by OTP, request a ride, follow it live on the map and navigate to the drop.',
    links: [],
  },
  {
    name: 'Barrow',
    kind: 'CRM for site teams',
    text: 'Job diaries, timesheets, site audits, invoices and attendance, with live chat and a different view for each role.',
    links: [],
  },
];

/** Every app that has a tower in the city, in the order the towers stand. */
export const towers: { name: string; kind: string; text: string; links: readonly Link[] }[] = [...own.map(({ name, text, links }) => ({ name, kind: 'My own app', text, links })), ...work];

/** One per 3D tile, in reading order. */
export const more: { name: string; text: string; glyph: Glyph; href?: string }[] = [
  { name: 'GJ Bill', text: 'Invoices, clients and profit, with PDF bills', glyph: 'bill' },
  { name: 'Blood Donation', text: 'Donor lists by blood group, with a call button', glyph: 'drop', href: repo('Blood_donate') },
  { name: 'Spotify UI', text: 'The Spotify web player rebuilt in Flutter', glyph: 'note', href: repo('spotify-web') },
  { name: 'AI Chatbot', text: 'A chat app that answers with Google Gemini', glyph: 'spark', href: repo('Ai_chatbot') },
];
export type Glyph = 'bill' | 'drop' | 'note' | 'spark';

export const jobs = [
  {
    company: 'Instiqa',
    when: 'May 2025 to now',
    text: 'Building an employee management platform: responsive screens, REST and GraphQL data, WebSocket features, and Provider state that stays easy to follow.',
  },
  {
    company: 'Lumy Software Solution',
    when: 'February 2024 to May 2025',
    text: 'Shipped Flutter apps for several clients with GetX, Firebase sign-in, Firestore and Google Maps.',
  },
];

export const school = [
  ['Master of Computer Applications', 'Sri Venkateswara College of Engineering, 2023'],
  ['Bachelor of Computer Applications', 'D.R.B.C.C. Hindu College, 2021'],
] as const;

export const tools = [
  ['Interface', 'Flutter, Dart, custom painters, Rive, Lottie'],
  ['State', 'Riverpod, Provider, GetX, go_router'],
  ['Data', 'REST, GraphQL, Firebase, Supabase, SQLite'],
  ['Live', 'WebSockets, WebRTC, LiveKit, push notifications'],
  ['Native', 'Kotlin, Swift, home screen widgets, Google Maps'],
] as const;
