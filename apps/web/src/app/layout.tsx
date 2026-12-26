import type { Metadata } from 'next';
import { SmoothScrollProvider } from '@/components/providers/SmoothScrollProvider';
import './globals.css';
import './turno.css';
import './tours.css';

export const metadata: Metadata = {
  title: 'Turno — Book appointments and track your turn',
  description:
    'Discover clinics, salons and gyms, book appointments and track your place in line.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Archivo:wght@300;400;500;600;700&family=Caveat:wght@400;500;600&family=Cormorant+Garamond:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Story+Script&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased selection:bg-[#f8e2e5] selection:text-[#1d1b3a]">
        <SmoothScrollProvider>{children}</SmoothScrollProvider>
      </body>
    </html>
  );
}
