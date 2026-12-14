import type { Metadata, Viewport } from 'next';
import GameShell from './components/game-shell';
import './globals.css';
import './polish.css';
import './notebook.css';
import './install.css';
export const metadata: Metadata = { title: 'BOOST — A little paper. A lot of chaos.', description: 'The folded-paper party game, reimagined. Bring your friends, pass your cards, and race to four of a kind.', manifest: '/manifest.webmanifest', icons: { apple: '/apple-touch-icon.png' }, appleWebApp: { capable: true, title: 'BOOST', statusBarStyle: 'black-translucent' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f7f1df' };
export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) { return <html lang="en"><body><div className="notebook-binding" aria-hidden="true">{Array.from({length:14},(_,i)=><span key={i}/>)}</div><GameShell>{children}</GameShell><div className="creator-watermark">Made by <strong>Manscripts</strong></div></body></html>; }
