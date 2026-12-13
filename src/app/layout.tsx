import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-jakarta',
});

export const metadata: Metadata = {
  title: 'Ngocehin — Teman Ngoceh Bahasa Inggris',
  description: 'Latihan ngomong bahasa Inggris santai bareng AI, tanpa takut salah.',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#F8FAFC',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={jakarta.variable} suppressHydrationWarning>
      <body
        className="min-h-dvh bg-[#F8FAFC] font-[family-name:var(--font-jakarta),system-ui,sans-serif] text-[#0F172A] antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
