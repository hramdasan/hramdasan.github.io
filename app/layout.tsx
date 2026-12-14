import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hari Ramadasan',
  description: 'Hari Ramadasan, PhD researcher in computational proteomics at VIB and Ghent University.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600&family=Spectral:ital,wght@0,300;0,400;1,300;1,400&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
