'use client';
import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { FriendsView, Reply, RoomView } from '@/shared/types';
import { readStored, writeStored } from '@/lib/browser-storage';
import './friends.css';

type Invitation = { id: string; name: string; expires: number };
export function FriendsPanel({ socket, connected, room, name, onJoined, onProfileChange, onProfileError, showList }: {
  socket: Socket | null; connected: boolean; room: RoomView | null; name: string;
  onJoined: (result: Reply) => void;
  onProfileChange: (profile: FriendsView) => void;
  onProfileError: (error: string) => void;
  showList: boolean;
}) {
  const [view, setView] = useState<FriendsView | null>(null);
  const [code, setCode] = useState('');
  const [profileName, setProfileName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [dismissedRequests, setDismissedRequests] = useState<string[]>([]);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  useEffect(() => {
    if (!socket) return;
    const identify = () => {
      onProfileError('');
      let token = readStored('local', 'boost-friend-token');
      if (!token || !/^[a-f0-9]{64}$/.test(token)) {
        token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
      }
      if (!writeStored('local', 'boost-friend-token', token)) {
        setMessage('Enable browser storage to save your friends list.'); onProfileError('Enable browser storage to create your friend code.'); return;
      }
      socket.timeout(5000).emit('friends_identify', { token, name: readStored('local', 'boost-name') || 'Player' }, (error: Error | null, result: Reply) => {
        if (error || !result?.ok) {
          const message = result?.error || 'Could not load your friend code. The game server may need updating. Refresh to retry.';
          setMessage(message); onProfileError(message);
        }
      });
    };
    const update = (state: FriendsView) => {
      setView(state);
      setDismissedRequests(ids => ids.filter(id => state.requests.some(request => request.id === id)));
    };
    const invite = (value: Invitation) => setInvitation(value);
    socket.on('connect', identify); socket.on('friends_state', update); socket.on('friend_invitation', invite);
    if (socket.connected) identify();
    return () => { socket.off('connect', identify); socket.off('friends_state', update); socket.off('friend_invitation', invite); };
  }, [socket, onProfileError]);
  useEffect(() => { if (view?.name) setProfileName(view.name); }, [view?.name]);
  useEffect(() => { if (view) onProfileChange(view); }, [view, onProfileChange]);
  useEffect(() => {
    if (!invitation) return;
    const timer = setTimeout(() => setInvitation(null), Math.max(0, invitation.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [invitation]);
  async function send(event: string, data: object) {
    if (!socket?.connected) { setMessage('Reconnect to manage friends.'); return null; }
    try {
      const result = await socket.timeout(5000).emitWithAck(event, data) as Reply;
      if (!result.ok) { setMessage(result.error || 'Please try again.'); return null; }
      return result;
    } catch { setMessage('The server did not respond. Please try again.'); return null; }
  }
  async function act(task: () => Promise<void>) {
    setBusy(true); setMessage('');
    try { await task(); } finally { setBusy(false); }
  }
  async function join(id: string) {
    const result = await send('friend_join', { id, name: name.trim() || view?.name });
    if (result) { onJoined(result); setInvitation(null); }
  }
  async function invite(id: string) {
    if (!room) {
      const result = await send('create_room', { name: name.trim() || view?.name, humanSlots: 2 });
      if (!result) return;
      onJoined(result);
    }
    if (await send('friend_invite', { id })) setMessage('Game invite sent. Your friend can join your table.');
  }
  async function respond(id: string, accept: boolean) {
    if (await send('friend_respond', { id, accept })) setMessage(accept ? 'Friend request accepted. You can now invite each other to play.' : 'Friend request declined.');
  }
  const disabled = !connected || busy || !view;
  const pendingRequest = view?.requests.find(request => !dismissedRequests.includes(request.id));
  return <section className="friends-panel" id="friends-panel" aria-label="Friends">
    <div className="friend-notification-stack">
    {!showList && connected && pendingRequest && <aside className="friend-request-notification" aria-label="New friend request">
      <span className="notification-label">Friend request</span>
      <div role="status"><strong>{pendingRequest.name} sent you a friend request.</strong><small>Friend code: {pendingRequest.id}</small>{view!.requests.length > 1 && <small>{view!.requests.length} requests waiting</small>}</div>
      <div className="friend-request-actions">
        <button disabled={disabled} onClick={() => void act(() => respond(pendingRequest.id, true))}>Accept</button>
        <button disabled={disabled} onClick={() => void act(() => respond(pendingRequest.id, false))}>Decline</button>
        <button aria-label="Dismiss friend request notification" onClick={() => setDismissedRequests(ids => [...ids, pendingRequest.id])}>Later</button>
      </div>
    </aside>}
    {invitation && connected && view?.friends.some(f => f.id === invitation.id) && <div className="friend-invitation" role="status"><span className="notification-label">Game invitation</span><strong>{invitation.name} invited you to play.</strong><button disabled={disabled || !!room} onClick={() => void act(() => join(invitation.id))}>Join game</button><button onClick={() => setInvitation(null)}>Dismiss</button>{room && <small>Leave your current table to accept.</small>}</div>}
    </div>
    {showList && <div className="friends-card" id="friends-list">
      <div className="friends-summary">Friends <span>{connected && view ? `${view.friends.filter(f => f.online).length} online · ${view.friends.length} saved` : 'Connecting…'}{view?.requests.length ? ` · ${view.requests.length} requests` : ''}</span></div>
      <div className="friends-content">
        <p>Your friends stay saved between games. Keep using this browser to access your list; clearing browser data removes your access.</p>
        {!!view?.requests.length && <section className="friend-requests" aria-label="Friend requests">
          <h2>Friend requests</h2>
          <p role="status">{view.requests.length} pending request(s). Accept to add them to My friends, or decline.</p>
          {view.requests.map(p => <div className="friend-row" key={p.id}><div><strong>{p.name}</strong><small>{p.id}</small></div><button disabled={disabled} onClick={() => void act(() => respond(p.id, true))}>Accept</button><button disabled={disabled} onClick={() => void act(() => respond(p.id, false))}>Decline</button></div>)}
        </section>}
        <section className="my-friends" aria-labelledby="my-friends-title">
          <h2 id="my-friends-title">My friends <span>{view?.friends.length ?? 0}</span></h2>
          <p>Add a friend once. After they accept, their name stays here for future games.</p>
          {room?.phase === 'lobby' && <p className="friends-room-hint">Invite your online friends to room <strong>{room.code}</strong>.</p>}
        {view?.friends.length === 0 && <p>No friends yet. Share your code or enter a friend’s code below.</p>}
        {view?.friends.map(friend => <div className="friend-row" key={friend.id}>
          <div><strong>{friend.name}</strong><small>{!connected ? 'Status unavailable' : !friend.online ? 'Offline' : friend.playing ? 'Playing' : friend.joinable ? 'Online · Open table' : 'Online'}</small></div>
          <button disabled={disabled || !friend.online || !!room || !friend.joinable} onClick={() => void act(() => join(friend.id))}>Join</button>
          <button disabled={disabled || !friend.online || (!!room && (room.phase !== 'lobby' || room.players.filter(p => !p.isCpu).length >= room.humanSlots))} onClick={() => void act(() => invite(friend.id))}>Invite to play</button>
          <button aria-label={`Remove ${friend.name} from friends`} disabled={disabled} onClick={() => void act(async () => { await send('friend_remove', { id: friend.id }); })}>Remove</button>
        </div>)}
        </section>
        {view && <div className="friend-code">Your friend code: <strong>{view.id}</strong> <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(view.id); setMessage('Friend code copied.'); } catch { setMessage(`Share your friend code: ${view.id}`); } }}>Copy</button></div>}
        <form onSubmit={e => { e.preventDefault(); void act(async () => { if (await send('friends_name', { name: profileName })) setMessage('Friend profile updated.'); }); }}>
          <label>Friend profile name<input value={profileName} maxLength={20} required onChange={e => setProfileName(e.target.value)}/></label><button disabled={disabled}>Save name</button>
        </form>
        <h2 className="add-friends-heading">Add a new friend</h2>
        <p>Paste their friend code and send a request. They must accept before you become friends.</p>
        <form onSubmit={e => { e.preventDefault(); void act(async () => { if (await send('friend_request', { code })) { setCode(''); setMessage('Friend request sent.'); } }); }}>
          <label>Add by friend code<input value={code} maxLength={12} required autoCapitalize="characters" placeholder="12-character code" onChange={e => setCode(e.target.value.trim().toUpperCase())} onPaste={e => { e.preventDefault(); setCode(e.clipboardData.getData('text').trim().toUpperCase()); }}/></label><button disabled={disabled}>Send request</button>
        </form>
        {room && <p>Leave your current table before joining another friend.</p>}
      </div>
    </div>}

    {message && <p className="friends-message" role="status">{message}</p>}
  </section>;
}
