import type { Metadata, Viewport } from 'next';
import { Anek_Tamil } from 'next/font/google';
import { me } from '@/lib/content';
import './globals.css';

// Drawn in India for Tamil and Latin together, so a visitor's name looks at home on a sign in either.
// Headings use it at its widest, like lettering on a building.
const sans = Anek_Tamil({ subsets: ['latin', 'tamil'], axes: ['wdth'], variable: '--font-anek', display: 'swap', fallback: ['system-ui', 'sans-serif'] });

const title = `${me.name}, Flutter developer`;
const description = 'Flutter developer in Chennai. Android and iOS apps: KaasuWise, Paadal, Grivalam, Kerala Cabs and more.';

export const metadata: Metadata = { title, description, openGraph: { title, description, type: 'profile' } };
export const viewport: Viewport = { themeColor: '#051a1c', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
      <body>{children}</body>
    </html>
  );
}
