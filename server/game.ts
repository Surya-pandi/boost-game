import { randomInt, randomUUID, randomBytes } from 'node:crypto';
import type { Card, Phase, RoomView } from '../shared/types';
import { CATEGORIES } from '../shared/types';
import { dealCards } from './deal';
import { cpuNames, chooseCpuCard } from './cpu';

export const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
export const matches = (hand: Card[]) => hand.length === 4 && hand.every(c => normalize(c.name) === normalize(hand[0].name));
export type Player = { id: string; token: string; isCpu: boolean; socketId: string | null; name: string; ready: boolean; names: string[] | null; hand: Card[]; receivedCardId: string | null; selected: string | null; confirmed: boolean; disconnectedAt: number | null };
export type Room = { id: string; code: string; humanSlots: number; cpuActAt: number | null; hostId: string; players: Player[]; phase: Phase; category: string; seconds: number; round: number; activeSeat: number; deadline: number | null; winner: RoomView['winner']; warning: string | null; sessionId: string | null; touchedAt: number };
export class GameError extends Error {}
function requireThat(condition: unknown, message: string): asserts condition { if (!condition) throw new GameError(message); }
export function displayName(value: unknown) {
  requireThat(typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= 20, 'Use a display name of 1–20 characters.');
  requireThat(normalize(value) !== 'cpu', 'CPU is reserved for the computer opponent.');
  return value.trim();
}
export class Game {
  rooms = new Map<string, Room>();
  create(name: unknown, socketId: string, humanSlots: unknown = 2) {
    requireThat(this.rooms.size < 1000, 'The tables are full. Please try again shortly.');
    requireThat(typeof humanSlots === 'number' && Number.isInteger(humanSlots) && humanSlots >= 2 && humanSlots <= 8, 'Choose 2 to 8 human players.');
    const player = this.player(name, socketId);
    let code: string;
    do { code = Array.from({length: 6}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join(''); } while (this.rooms.has(code));
    const room: Room = { id: randomUUID(), code, humanSlots, cpuActAt: null, hostId: player.id, players: humanSlots === 2 ? [player, this.player('CPU', null, true)] : [player], phase: 'lobby', category: 'Fruit', seconds: 10, round: 0, activeSeat: 0, deadline: null, winner: null, warning: null, sessionId: null, touchedAt: Date.now() };
    this.rooms.set(code, room); return { room, player };
  }
  player(name: unknown, socketId: string | null, isCpu = false): Player { return { id: randomUUID(), token: randomBytes(32).toString('hex'), isCpu, socketId, name: isCpu ? 'CPU' : displayName(name), ready: isCpu, names: null, hand: [], receivedCardId: null, selected: null, confirmed: false, disconnectedAt: null }; }
  join(code: unknown, name: unknown, socketId: string) {
    requireThat(typeof code === 'string', 'Enter a room code.');
    const room = this.rooms.get(code.trim().toUpperCase());
    requireThat(room, 'That room does not exist or has expired.');
    requireThat(room.phase === 'lobby', 'This game has already started. Join after the round.');
    requireThat(room.players.filter(p => !p.isCpu).length < room.humanSlots, 'All human seats in this room are taken.');
    const player = this.player(name, socketId);
    requireThat(!room.players.some(p => normalize(p.name) === normalize(player.name)), 'That name is already at the table. Pick another.');
    room.players.splice(room.players.filter(p => !p.isCpu).length, 0, player); room.touchedAt = Date.now(); return { room, player };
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
    requireThat(room.phase === 'lobby' && room.players.filter(p => !p.isCpu).length === room.humanSlots && room.players.every(p => p.ready && (p.isCpu || p.socketId)), `All ${room.humanSlots} human players must join and be ready.`);
    room.phase = 'names'; room.sessionId = randomUUID(); room.warning = null;
  }
  nameConflicts(room: Room, player: Player, names: unknown): number[] {
    requireThat(room.phase === 'names', 'Names can only be checked before dealing.');
    requireThat(Array.isArray(names) && names.length === 4 && names.every(n => typeof n === 'string' && n.length <= 32), 'Enter four names of up to 32 characters.');
    const taken = new Set(room.players.filter(p => p.id !== player.id).flatMap(p => p.names ?? []).map(normalize));
    return names.flatMap((name, index) => name.trim() && taken.has(normalize(name)) ? [index] : []);
  }
  submit(room: Room, player: Player, names: unknown) {
    requireThat(!player.isCpu, 'CPU cards are entered by the server.');
    requireThat(room.phase === 'names' && !player.names, 'Your cards are already folded.');
    requireThat(Array.isArray(names) && names.length === 4 && names.every(n => typeof n === 'string' && n.trim().length > 0 && n.length <= 32), 'Enter four names, each 1–32 characters.');
    const conflicts = this.nameConflicts(room, player, names);
    requireThat(conflicts.length === 0, `Already taken: ${conflicts.map(i => `card ${i + 1}`).join(', ')}. Choose another word. Repeats on your own cards are allowed.`);
    player.names = [...names];
    const humans = room.players.filter(p => !p.isCpu);
    if (!humans.every(p => p.names)) return;
    const cpu = room.players.find(p => p.isCpu);
    if (cpu) cpu.names = cpuNames(humans.flatMap(p => p.names!), room.category);
    const deck = room.players.flatMap(p => p.names!.map(name => ({ id: randomUUID(), name })));
    const counts = new Map<string, number>();
    deck.forEach(c => counts.set(normalize(c.name), (counts.get(normalize(c.name)) ?? 0) + 1));
    if (![...counts.values()].some(n => n >= 4)) room.warning = 'No name occurs four times in this deck, so a win is impossible. The host can return everyone to the lobby so each player can choose four copies of their own word. Your entries have not been changed.';
    const hands = dealCards(deck, room.players.length, normalize);
    room.players.forEach((p, i) => { p.hand = hands[i]; });
    room.phase = 'dealing'; room.deadline = Date.now() + 3600;
  }
  select(room: Room, player: Player, cardId: unknown, round: unknown) {
    requireThat(room.phase === 'playing' && round === room.round && Date.now() < room.deadline!, 'This turn has ended.');
    requireThat(room.players[room.activeSeat].id === player.id, 'Wait until you receive a card and it is your turn.');
    requireThat(typeof cardId === 'string' && player.hand.some(c => c.id === cardId), 'That card is not in your hand.');
    player.selected = cardId;
  }
  confirm(room: Room, player: Player, round: unknown) {
    requireThat(room.phase === 'playing' && round === room.round && Date.now() < room.deadline!, 'This turn has ended.');
    requireThat(room.players[room.activeSeat].id === player.id, 'It is not your turn.');
    requireThat(player.selected, 'Select one card before confirming.');
    this.exchange(room);
  }
  exchange(room: Room) {
    requireThat(room.phase === 'playing', 'There is no active turn.');
    const sender = room.players[room.activeSeat];
    const nextSeat = (room.activeSeat + 1) % room.players.length;
    const recipient = room.players[nextSeat];
    const card = sender.hand.find(c => c.id === sender.selected) ?? sender.hand[randomInt(sender.hand.length)];
    sender.hand = sender.hand.filter(c => c.id !== card.id);
    sender.selected = null; sender.receivedCardId = null;
    recipient.hand.push(card); recipient.receivedCardId = card.id; recipient.selected = null;
    // Passing never claims a win. Humans must explicitly press BOOST.
    room.activeSeat = nextSeat; room.round++; room.deadline = Date.now() + room.seconds * 1000; room.cpuActAt = recipient.isCpu ? Date.now() + 1400 : null;
  }
  boost(room: Room, player: Player) { requireThat(room.phase === 'playing', 'Wait for an active turn.'); requireThat(matches(player.hand), 'Not quite! You need four matching names. Keep passing.'); this.win(room, player); }
  win(room: Room, player: Player) { room.phase = 'won'; room.deadline = null; room.cpuActAt = null; room.winner = { id: player.id, name: player.name, cards: [...player.hand] }; }
  reset(room: Room, player: Player) {
    requireThat(room.hostId === player.id, 'Only the host can bring everyone back to the lobby.');
    room.phase = 'lobby'; room.cpuActAt = null; room.round = 0; room.activeSeat = 0; room.deadline = null; room.winner = null; room.warning = null;
    room.players.forEach(p => { p.names = null; p.hand = []; p.receivedCardId = null; p.ready = p.isCpu; p.selected = null; p.confirmed = false; });
  }
  leave(room: Room, player: Player) {
    room.players = room.players.filter(p => p.id !== player.id);
    if (!room.players.some(p => !p.isCpu)) { this.rooms.delete(room.code); return; }
    if (room.hostId === player.id) room.hostId = (room.players.find(p => !p.isCpu && p.socketId) ?? room.players.find(p => !p.isCpu)!).id;
    if (room.phase !== 'lobby') { this.reset(room, room.players.find(p => p.id === room.hostId)!); room.warning = `${player.name} left the table. Start a fresh game with the remaining players.`; }
  }
  tick(now = Date.now()) {
    const changed: Room[] = [];
    for (const room of this.rooms.values()) {
      for (const player of [...room.players]) if (player.disconnectedAt && now - player.disconnectedAt > 120_000) { this.leave(room, player); if (!changed.includes(room)) changed.push(room); }
      if (!this.rooms.has(room.code)) continue;
      if (room.phase === 'playing' && room.cpuActAt && now >= room.cpuActAt) {
        const cpu = room.players[room.activeSeat];
        if (cpu.isCpu) {
          if (!matches(cpu.hand)) { cpu.selected = chooseCpuCard(cpu.hand); this.exchange(room); }
          // The computer makes its own BOOST action, through the same validation.
          if (matches(cpu.hand)) this.boost(room, cpu);
          if (!changed.includes(room)) changed.push(room); continue;
        }
      }
      if (room.deadline && now >= room.deadline) {
        if (room.phase === 'dealing') { room.phase = 'playing'; room.activeSeat = 0; room.round = 1; room.deadline = now + room.seconds * 1000; }
        else if (room.phase === 'playing') this.exchange(room);
        if (!changed.includes(room)) changed.push(room);
      }
    }
    return changed;
  }
  view(room: Room, self: Player): RoomView {
    return { code: room.code, humanSlots: room.humanSlots, hostId: room.hostId, phase: room.phase, category: room.category, seconds: room.seconds, round: room.round, activePlayerId: room.phase === 'playing' ? room.players[room.activeSeat].id : null, receivedCardId: self.receivedCardId, deadline: room.deadline, serverTime: Date.now(), hand: room.phase === 'dealing' ? [] : self.hand, selected: self.selected, selfId: self.id, winner: room.winner, warning: room.warning, players: room.players.map((p, seat) => ({ id: p.id, name: p.name, seat, isCpu: p.isCpu, ready: p.ready, connected: p.isCpu || !!p.socketId, submitted: !!p.names, confirmed: p.confirmed, cardCount: room.phase === 'dealing' ? 0 : p.hand.length })) };
  }
}
