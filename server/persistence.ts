import { createClient } from '@supabase/supabase-js';
import type { Room } from './game';
const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
// Optional metadata only. Tokens, entered names, and hands never leave memory.
export async function recordWin(room: Room) {
  if (!db || !room.winner || !room.sessionId) return;
  const match = snapshotWin(room);
  if (!match) return;
  const check = (result: {error: unknown}) => { if (result.error) throw result.error; };
  check(await db.from('profiles').upsert(match.profiles));
  check(await db.from('game_rooms').upsert(match.room));
  check(await db.from('room_players').upsert(match.players, { onConflict: 'room_id,player_id' }));
  check(await db.from('game_sessions').upsert(match.session));
  check(await db.from('game_actions').insert(match.action));
}

// Copy metadata before the first database await: replay/leave can mutate the room.
export function snapshotWin(room: Room) {
  if (!room.winner || !room.sessionId) return null;
  return {
    profiles: room.players.map(p => ({id:p.id, username:p.name})),
    room: {id:room.id, room_code:room.code, host_id:room.hostId, status:'won', max_players:room.humanSlots === 2 ? 3 : room.humanSlots},
    players: room.players.map((p,seat)=>({room_id:room.id, player_id:p.id, seat_position:seat, is_ready:p.ready, connected:!!p.socketId})),
    session: {id:room.sessionId, room_id:room.id, status:'won', round_number:room.round, winner_id:room.winner.id},
    action: {session_id:room.sessionId, player_id:room.winner.id, action_type:'game_won'},
  };
}
