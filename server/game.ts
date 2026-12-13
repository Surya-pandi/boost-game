import { randomInt, randomUUID, randomBytes } from 'node:crypto';
import type { Card, Phase, RoomView } from '../shared/types';
import { CATEGORIES } from '../shared/types';

export const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
export const matches = (hand: Card[]) => hand.length === 4 && hand.every(c => normalize(c.name) === normalize(hand[0].name));
export type Player = { id: string; token: string; socketId: string | null; name: string; ready: boolean; names: string[] | null; hand: Card[]; selected: string | null; confirmed: boolean; disconnectedAt: number | null };
export type Room = { id: string; code: string; hostId: string; players: Player[]; phase: Phase; category: string; seconds: number; round: number; deadline: number | null; winner: RoomView['winner']; warning: string | null; sessionId: string | null; touchedAt: number };
export class GameError extends Error {}
function requireThat(condition: unknown, message: string): asserts condition { if (!condition) throw new GameError(message); }
export function displayName(value: unknown) {
  requireThat(typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= 20, 'Use a display name of 1–20 characters.');
  return value.trim();
}
export class Game {
  rooms = new Map<string, Room>();
  create(name: unknown, socketId: string) {
    requireThat(this.rooms.size < 1000, 'The tables are full. Please try again shortly.');
    const player = this.player(name, socketId);
    let code: string;
    do { code = Array.from({length: 6}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join(''); } while (this.rooms.has(code));
    const room: Room = { id: randomUUID(), code, hostId: player.id, players: [player], phase: 'lobby', category: 'Fruit', seconds: 10, round: 0, deadline: null, winner: null, warning: null, sessionId: null, touchedAt: Date.now() };
    this.rooms.set(code, room); return { room, player };
  }
  player(name: unknown, socketId: string): Player { return { id: randomUUID(), token: randomBytes(32).toString('hex'), socketId, name: displayName(name), ready: false, names: null, hand: [], selected: null, confirmed: false, disconnectedAt: null }; }
  join(code: unknown, name: unknown, socketId: string) {
    requireThat(typeof code === 'string', 'Enter a room code.');
    const room = this.rooms.get(code.trim().toUpperCase());
    requireThat(room, 'That room does not exist or has expired.');
    requireThat(room.phase === 'lobby', 'This game has already started. Join after the round.');
    requireThat(room.players.length < 8, 'This room already has eight players.');
    const player = this.player(name, socketId);
    requireThat(!room.players.some(p => normalize(p.name) === normalize(player.name)), 'That name is already at the table. Pick another.');
    room.players.push(player); room.touchedAt = Date.now(); return { room, player };
  }
  settings(room: Room, player: Player, data: { seconds?: unknown; category?: unknown }) {
    requireThat(room.hostId === player.id && room.phase === 'lobby', 'Only the host can change lobby settings.');
    requireThat(typeof data.seconds === 'number' && Number.isInteger(data.seconds) && data.seconds >= 5 && data.seconds <= 30, 'Choose a timer from 5 to 30 seconds.');
    requireThat(typeof data.category === 'string' && CATEGORIES.includes(data.category), 'Choose an available category.');
    room.seconds = data.seconds; room.category = data.category;
  }
  ready(room: Room, player: Player, ready: unknown) { requireThat(room.phase === 'lobby' && typeof ready === 'boolean', 'Ready status can only change in the lobby.'); player.ready = ready; }
  start(room: Room, player: Player) {
    requireThat(room.hostId === player.id, 'Only the host can start.');
    requireThat(room.phase === 'lobby' && room.players.length >= 2 && room.players.every(p => p.ready && p.socketId), 'At least two connected, ready players are needed.');
    room.phase = 'names'; room.sessionId = randomUUID(); room.warning = null;
  }
  submit(room: Room, player: Player, names: unknown) {
    requireThat(room.phase === 'names' && !player.names, 'Your cards are already folded.');
    requireThat(Array.isArray(names) && names.length === 4 && names.every(n => typeof n === 'string' && n.trim().length > 0 && n.length <= 32), 'Enter four names, each 1–32 characters.');
    player.names = [...names];
    if (!room.players.every(p => p.names)) return;
    const deck = room.players.flatMap(p => p.names!.map(name => ({ id: randomUUID(), name })));
    const counts = new Map<string, number>();
    deck.forEach(c => counts.set(normalize(c.name), (counts.get(normalize(c.name)) ?? 0) + 1));
    if (![...counts.values()].some(n => n >= 4)) room.warning = 'No name occurs four times in this deck, so a win is impossible. The host can return everyone to the lobby to agree on shared names. Your entries have not been changed.';
    for (let i = deck.length - 1; i > 0; i--) { const j = randomInt(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    room.players.forEach((p, i) => { p.hand = deck.slice(i * 4, i * 4 + 4); });
    room.phase = 'dealing'; room.deadline = Date.now() + 3600;
  }
  select(room: Room, player: Player, cardId: unknown, round: unknown) {
    requireThat(room.phase === 'playing' && round === room.round && Date.now() < room.deadline!, 'This turn has ended.');
    requireThat(!player.confirmed, 'Your pass is already locked in.');
    requireThat(typeof cardId === 'string' && player.hand.some(c => c.id === cardId), 'That card is not in your hand.');
    player.selected = cardId;
  }
  confirm(room: Room, player: Player, round: unknown) {
    requireThat(room.phase === 'playing' && round === room.round && Date.now() < room.deadline!, 'This turn has ended.');
    requireThat(player.selected && !player.confirmed, 'Select one card before confirming.');
    player.confirmed = true;
    if (room.players.every(p => p.confirmed)) this.exchange(room);
  }
  exchange(room: Room) {
    requireThat(room.phase === 'playing', 'There is no active turn.');
    const outgoing = room.players.map(p => p.hand.find(c => c.id === p.selected) ?? p.hand[randomInt(4)]);
    room.players.forEach((p, i) => { p.hand = [...p.hand.filter(c => c.id !== outgoing[i].id), outgoing[(i - 1 + room.players.length) % room.players.length]]; p.selected = null; p.confirmed = false; });
    const winner = room.players.find(p => matches(p.hand));
    if (winner) this.win(room, winner); else { room.round++; room.deadline = Date.now() + room.seconds * 1000; }
  }
  boost(room: Room, player: Player) { requireThat(room.phase === 'playing', 'Wait for an active turn.'); requireThat(matches(player.hand), 'Not quite! You need four matching names. Keep passing.'); this.win(room, player); }
  win(room: Room, player: Player) { room.phase = 'won'; room.deadline = null; room.winner = { id: player.id, name: player.name, cards: [...player.hand] }; }
  reset(room: Room, player: Player) {
    requireThat(room.hostId === player.id, 'Only the host can bring everyone back to the lobby.');
    room.phase = 'lobby'; room.round = 0; room.deadline = null; room.winner = null; room.warning = null;
    room.players.forEach(p => { p.names = null; p.hand = []; p.ready = false; p.selected = null; p.confirmed = false; });
  }
  leave(room: Room, player: Player) {
    room.players = room.players.filter(p => p.id !== player.id);
    if (!room.players.length) { this.rooms.delete(room.code); return; }
    if (room.hostId === player.id) room.hostId = (room.players.find(p => p.socketId) ?? room.players[0]).id;
    if (room.phase !== 'lobby') { this.reset(room, room.players.find(p => p.id === room.hostId)!); room.warning = `${player.name} left the table. Start a fresh game with the remaining players.`; }
  }
  tick(now = Date.now()) {
    const changed: Room[] = [];
    for (const room of this.rooms.values()) {
      for (const player of [...room.players]) if (player.disconnectedAt && now - player.disconnectedAt > 120_000) { this.leave(room, player); if (!changed.includes(room)) changed.push(room); }
      if (!room.players.length) continue;
      if (room.deadline && now >= room.deadline) {
        if (room.phase === 'dealing') { room.phase = 'playing'; room.round = 1; room.deadline = now + room.seconds * 1000; }
        else if (room.phase === 'playing') this.exchange(room);
        if (!changed.includes(room)) changed.push(room);
      }
    }
    return changed;
  }
  view(room: Room, self: Player): RoomView {
    return { code: room.code, hostId: room.hostId, phase: room.phase, category: room.category, seconds: room.seconds, round: room.round, deadline: room.deadline, serverTime: Date.now(), hand: room.phase === 'dealing' ? [] : self.hand, selected: self.selected, selfId: self.id, winner: room.winner, warning: room.warning, players: room.players.map((p, seat) => ({ id: p.id, name: p.name, seat, ready: p.ready, connected: !!p.socketId, submitted: !!p.names, confirmed: p.confirmed })) };
  }
}
