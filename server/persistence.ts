import { createClient } from '@supabase/supabase-js';
import type { Room } from './game';
const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
// Optional metadata only. Tokens, entered names, and hands never leave memory.
export async function recordWin(room: Room) {
  if (!db || !room.winner || !room.sessionId) return;
  const check = (result: {error: unknown}) => { if (result.error) throw result.error; };
  check(await db.from('profiles').upsert(room.players.map(p => ({ id: p.id, username: p.name }))));
  check(await db.from('game_rooms').upsert({ id: room.id, room_code: room.code, host_id: room.hostId, status: 'won' }));
  check(await db.from('room_players').upsert(room.players.map((p, seat) => ({ room_id: room.id, player_id: p.id, seat_position: seat, is_ready: p.ready, connected: !!p.socketId })), { onConflict: 'room_id,player_id' }));
  check(await db.from('game_sessions').upsert({ id: room.sessionId, room_id: room.id, status: 'won', round_number: room.round, winner_id: room.winner.id }));
  check(await db.from('game_actions').insert({ session_id: room.sessionId, player_id: room.winner.id, action_type: 'game_won' }));
}
