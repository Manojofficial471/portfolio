import type { Metadata, Viewport } from 'next';
import { Google_Sans_Code, Google_Sans_Flex } from 'next/font/google';
import { me } from '@/lib/content';
import './globals.css';

// The open version of the typeface Flutter itself uses.
const sans = Google_Sans_Flex({ subsets: ['latin'], axes: ['ROND', 'wdth'], variable: '--font-flex', display: 'swap', adjustFontFallback: false, fallback: ['system-ui', 'sans-serif'] });
const code = Google_Sans_Code({ subsets: ['latin'], variable: '--font-code', display: 'swap', adjustFontFallback: false, fallback: ['ui-monospace', 'monospace'] });

const title = `${me.name}, Flutter developer`;
const description = 'Flutter developer in Chennai. Android and iOS apps: KaasuWise, Paadal, Grivalam, Kerala Cabs and more.';

export const metadata: Metadata = { title, description, openGraph: { title, description, type: 'profile' } };
export const viewport: Viewport = { themeColor: '#0b0b0c', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${code.variable}`}>
      <body>{children}</body>
    </html>
  );
}
