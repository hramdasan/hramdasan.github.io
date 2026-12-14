import type { Metadata, Viewport } from 'next';
import './globals.css';

// Shared by every page: the description and the Open Graph / Twitter tags make pasted links render as a
// preview card (title, text and image) in Slack, email, LinkedIn and messaging apps.
const SITE = 'https://hramdasan.github.io';
const DESCRIPTION =
  'Hari Ramadasan, PhD researcher at VIB and Ghent University, working on agentic engineering and AI for proteins and biomolecular systems.';
const IMAGE = { url: '/og.png', width: 1200, height: 630, alt: 'Hari Ramadasan, written in Game of Life cells' };

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: 'Hari Ramadasan',
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', url: '/', siteName: 'Hari Ramadasan', title: 'Hari Ramadasan', description: DESCRIPTION, images: [IMAGE] },
  twitter: { card: 'summary_large_image', title: 'Hari Ramadasan', description: DESCRIPTION, images: [IMAGE.url] },
};

// Dark only: browser toolbars and form controls match the page.
export const viewport: Viewport = { themeColor: '#0f0f0e', colorScheme: 'dark' };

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
