'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Copy, UserRound, Users } from 'lucide-react';
import type { FriendsView } from '@/shared/types';
import './profile.css';

export function PlayerProfile({ profile, connected, error }: { profile: FriendsView | null; connected: boolean; error: string }) {
  const [feedback, setFeedback] = useState('');
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', dismiss); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div className="player-profile" ref={container} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false); }}>
    <button ref={trigger} type="button" className="profile-avatar" aria-label="Player profile" aria-expanded={open} aria-controls="player-profile-details" onClick={() => { setOpen(!open); setFeedback(''); }}><UserRound size={19}/></button>
    <section id="player-profile-details" className="profile-info" aria-label="Profile details" hidden={!open}>
      <div className="profile-name"><strong>{profile?.name || 'Your profile'}</strong><span className={connected && profile ? 'profile-online' : ''}>{connected && profile ? 'Online' : 'Connecting…'}</span></div>
      <div className="profile-code"><span>Friend code</span><strong>{profile?.id || (!connected || error ? 'Unavailable' : 'Loading…')}</strong><button type="button" aria-label="Copy friend code" disabled={!profile} onClick={async () => {
        if (!profile) return;
        try { await navigator.clipboard.writeText(profile.id); setFeedback('Friend code copied!'); }
        catch { setFeedback(`Share this code: ${profile.id}`); }
      }}><Copy size={14}/></button></div>
      {!connected && <p className="profile-feedback" role="status">Connecting to the game server. Your friend code will appear once connected.</p>}
      {error && <p className="profile-feedback" role="alert">{error}</p>}
      <Link href="/friends" onClick={() => setOpen(false)}><Users size={13}/> Profile &amp; friends{profile?.requests.length ? ` (${profile.requests.length} new)` : ''}</Link>
      {feedback && <span className="profile-feedback" role="status">{feedback}</span>}
    </section>
  </div>;
}
