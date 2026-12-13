import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'BOOST — A little paper. A lot of chaos.', description: 'The folded-paper party game, reimagined. Bring your friends, pass your cards, and race to four of a kind.', manifest: '/manifest.webmanifest', appleWebApp: { capable: true, title: 'BOOST', statusBarStyle: 'black-translucent' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#171512' };
export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) { return <html lang="en"><body>{children}</body></html>; }
