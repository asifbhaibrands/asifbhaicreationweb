import type { Metadata, Viewport } from 'next';
import { Inter, Bodoni_Moda } from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import { ToastProvider } from '@/components/ui/toast';
import { siteUrl } from '@/lib/env';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const display = Bodoni_Moda({ subsets: ['latin'], variable: '--font-display', display: 'swap', weight: ['400', '500'], style: ['normal', 'italic'] });

/** Accepts the bare token, or recovers it if the whole <meta> tag was pasted into the variable. */
function verificationToken(value = process.env.GOOGLE_SITE_VERIFICATION) {
  const raw = value?.trim() ?? '';
  const token = raw.match(/content\s*=\s*["']([^"']+)["']/i)?.[1]?.trim() ?? raw;
  return /^[A-Za-z0-9_-]+$/.test(token) ? token : undefined;
}
const googleToken = verificationToken();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: 'Asif Bhai Creation', template: '%s | Asif Bhai Creation' },
  description: 'Considered clothing for women, from everyday pieces to bridal commissions.',
  verification: googleToken ? { google: googleToken } : undefined,
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const ga = process.env.NEXT_PUBLIC_GA_ID;
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body>
        <ToastProvider>{children}</ToastProvider>
        {ga && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga.replace(/[^A-Za-z0-9-]/g, '')}',{anonymize_ip:true});`}</Script>
          </>
        )}
      </body>
    </html>
  );
}
