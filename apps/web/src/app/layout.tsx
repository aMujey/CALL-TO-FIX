import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({ variable: '--font-jakarta', subsets: ['latin'], display: 'swap' });

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'CALL TO FIX – Repair & Maintenance in the Maldives', template: '%s | CALL TO FIX' },
  description:
    'From motorbikes to home appliances and air conditioning systems, CALL TO FIX makes maintenance simple, convenient and reliable. Book online and track your repair.',
  keywords: ['AC servicing Malé', 'motorbike repair Maldives', 'washing machine repair', 'appliance repair Hulhumalé', 'generator service'],
  openGraph: { type: 'website', siteName: 'CALL TO FIX', locale: 'en_MV' },
};

export const viewport: Viewport = { themeColor: '#1641d6', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full`}>
      <body className="flex min-h-full flex-col font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
