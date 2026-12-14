import 'dotenv/config';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { Game, GameError, type Room } from './game';
import { recordWin } from './persistence';
import type { Reply } from '../shared/types';
import { Friends } from './friends';
import { resolve } from 'node:path';

export function createGameServer(origins = ['http://localhost:3000'], friendsPath = process.env.FRIENDS_FILE || resolve('data/friends.json')) {
  const game = new Game();
  const friends = new Friends(friendsPath);
  const http = createServer((req, res) => { res.setHeader('Content-Type', 'application/json'); res.writeHead(req.url === '/health' ? 200 : 404); res.end(JSON.stringify(req.url === '/health' ? { status: 'ok', rooms: game.rooms.size } : { error: 'Not found' })); });
  const io = new Server(http, { cors: { origin: origins }, maxHttpBufferSize: 8192, allowRequest: (req, done) => done(null, !req.headers.origin || origins.includes(req.headers.origin)) });
  const persisted = new Set<string>();
  const online = (id: string) => [...io.sockets.sockets.values()].filter(s => s.data.friendId === id);
  const friendRoom = (id: string) => online(id).map(s => game.rooms.get(s.data.code)).find(r => r && r.players.some(p => p.socketId && online(id).some(s => s.id === p.socketId)));
  const joinable = (room: Room | undefined) => !!room && room.phase === 'lobby' && room.players.filter(p => !p.isCpu).length < room.humanSlots;
  const publishFriends = () => {
    for (const s of io.sockets.sockets.values()) if (s.data.friendId) {
      const me = friends.get(s.data.friendId);
      const view = JSON.stringify({ id: me.id, name: me.name, requests: me.requests.map(id => { const p = friends.get(id); return { id, name: p.name }; }),
        friends: me.friends.map(id => { const p = friends.get(id), room = friendRoom(id); return { id, name: p.name, online: online(id).length > 0, joinable: joinable(room), playing: !!room && room.phase !== 'lobby' }; }) });
      if (s.data.friendsView !== view) { s.data.friendsView = view; s.emit('friends_state', JSON.parse(view)); }
    }
  };
  const publish = (room: Room) => {
    for (const p of room.players) if (p.socketId) io.to(p.socketId).emit('room_state', game.view(room, p));
    publishFriends();
    if (room.phase === 'won' && room.sessionId && !persisted.has(room.sessionId)) { persisted.add(room.sessionId); void recordWin(room).catch(() => console.error('Match history write failed; gameplay remains available.')); }
  };
  io.on('connection', socket => {
    let events = 0; let windowStart = Date.now();
    const bind = (event: string, handler: (data: Record<string, unknown>) => Reply | void) => socket.on(event, (payload: unknown, ack: unknown) => {
      const reply = typeof ack === 'function' ? ack as (result: Reply) => void : () => {};
      try {
        if (Date.now() - windowStart > 10_000) { events = 0; windowStart = Date.now(); }
        if (++events > 100) throw new GameError('Slow down for a moment, then try again.');
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new GameError('Invalid request.');
        reply(handler(payload as Record<string, unknown>) ?? { ok: true });
      } catch (error) { reply({ ok: false, error: error instanceof GameError ? error.message : 'Something went wrong. Please try again.' }); }
    });
    const current = () => {
      const room = game.rooms.get(socket.data.code);
      const player = room?.players.find(p => p.id === socket.data.playerId && p.socketId === socket.id);
      if (!room || !player) throw new GameError('Join a room first.');
      room.touchedAt = Date.now(); return { room, player };
    };
    const attach = (result: ReturnType<Game['create']>) => {
      socket.data.code = result.room.code; socket.data.playerId = result.player.id;
      publish(result.room); return { ok: true, token: result.player.token, code: result.room.code };
    };
    const requireUnjoined = () => { if (socket.data.code && game.rooms.get(socket.data.code)?.players.some(p => p.socketId === socket.id)) throw new GameError('Leave your current room first.'); };
    const identity = () => {
      if (!socket.data.friendId) throw new GameError('Set up your friends list first.');
      return friends.get(socket.data.friendId);
    };
    const requireFriend = (id: unknown) => {
      const me = identity();
      if (typeof id !== 'string' || !me.friends.includes(id)) throw new GameError('Accept a friend request first.');
      return id;
    };
    bind('friends_identify', data => {
      const id = friends.identify(data.token, data.name);
      if (socket.data.friendId && socket.data.friendId !== id) throw new GameError('Reconnect before changing identity.');
      socket.data.friendId = id; publishFriends();
    });
    bind('friends_name', data => { friends.rename(identity().id, data.name); publishFriends(); });
    bind('friend_request', data => { friends.request(identity().id, data.code); publishFriends(); });
    bind('friend_respond', data => { friends.respond(identity().id, data.id, data.accept); publishFriends(); });
    bind('friend_remove', data => { friends.remove(identity().id, requireFriend(data.id)); publishFriends(); });
    bind('friend_join', data => {
      requireUnjoined(); const id = requireFriend(data.id), room = friendRoom(id);
      if (!joinable(room)) throw new GameError('Your friend no longer has an open table.');
      return attach(game.join(room!.code, data.name, socket.id));
    });
    let lastInvite = 0;
    bind('friend_invite', data => {
      const id = requireFriend(data.id), { room } = current();
      if (!joinable(room)) throw new GameError('Invites need a lobby with an open seat.');
      if (!online(id).length) throw new GameError('Your friend is offline.');
      if (Date.now() - lastInvite < 3000) throw new GameError('Wait a few seconds before sending another invite.');
      lastInvite = Date.now();
      for (const target of online(id)) target.emit('friend_invitation', { id: identity().id, name: identity().name, expires: Date.now() + 60_000 });
    });
    bind('create_room', data => { requireUnjoined(); return attach(game.create(data.name, socket.id, data.humanSlots)); });
    bind('join_room', data => { requireUnjoined(); return attach(game.join(data.code, data.name, socket.id)); });
    bind('reconnect_player', data => {
      requireUnjoined();
      const room = typeof data.code === 'string' ? game.rooms.get(data.code) : undefined;
      const player = room?.players.find(p => !p.isCpu && typeof data.token === 'string' && p.token === data.token);
      if (!room || !player) throw new GameError('Your previous room has expired. Create or join a new table.');
      if (player.socketId && player.socketId !== socket.id) { const old = io.sockets.sockets.get(player.socketId); if (old) { old.data.code = null; old.emit('session_replaced'); old.disconnect(true); } }
      player.socketId = socket.id; player.disconnectedAt = null; return attach({ room, player });
    });
    bind('leave_room', () => { const { room, player } = current(); game.leave(room, player); socket.data.code = null; socket.data.playerId = null; publish(room); });
    const action = (event: string, fn: (room: Room, player: Room['players'][number], data: Record<string, unknown>) => void) => bind(event, data => { const { room, player } = current(); fn(room, player, data); publish(room); });
    action('room_settings', (r, p, d) => game.settings(r, p, d));
    action('player_ready', (r, p, d) => game.ready(r, p, d.ready));
    action('start_game', (r, p) => game.start(r, p));
    bind('check_names', data => { const {room, player} = current(); return {ok:true, conflicts:game.nameConflicts(room, player, data.names)}; });
    action('submit_names', (r, p, d) => game.submit(r, p, d.names));
    action('select_card', (r, p, d) => game.select(r, p, d.cardId, d.round));
    action('confirm_card', (r, p, d) => game.confirm(r, p, d.round));
    action('boost_attempt', (r, p) => game.boost(r, p));
    action('return_lobby', (r, p) => game.reset(r, p));
    socket.on('disconnect', () => { const room = game.rooms.get(socket.data.code); const p = room?.players.find(p => p.id === socket.data.playerId && p.socketId === socket.id); if (room && p) { p.socketId = null; p.disconnectedAt = Date.now(); publish(room); } publishFriends(); });
  });
  const interval = setInterval(() => { game.tick().forEach(publish); if (persisted.size > 10_000) persisted.clear(); }, 100);
  return { game, io, http, close: () => { clearInterval(interval); return new Promise<void>(resolve => io.close(() => resolve())); } };
}
if (process.env.NODE_ENV !== 'test') {
  const origins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000').split(',').map(s => s.trim());
  const server = createGameServer(origins);
  server.http.listen(Number(process.env.PORT || 3001), '0.0.0.0', () => console.log(`BOOST game server listening on port ${process.env.PORT || 3001}`));
  const shutdown = () => { void server.close().then(() => process.exit(0)); };
  process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
}
