export type Phase = 'lobby' | 'names' | 'dealing' | 'playing' | 'won';
export type Card = { id: string; name: string };
export type PublicPlayer = { id: string; name: string; seat: number; isCpu: boolean; ready: boolean; connected: boolean; submitted: boolean; confirmed: boolean; cardCount: number };
export type RoomView = { code: string; humanSlots: number; hostId: string; phase: Phase; players: PublicPlayer[]; seconds: number; category: string; round: number; activePlayerId: string | null; receivedCardId: string | null; deadline: number | null; serverTime: number; hand: Card[]; selected: string | null; selfId: string; winner: { id: string; name: string; cards: Card[] } | null; warning: string | null };
export type Reply = { ok: boolean; error?: string; token?: string; code?: string; conflicts?: number[] };
export const CATEGORIES = ['Actor', 'Actress', 'Colour', 'Fruit', 'Vegetable', 'Animal', 'Sports', 'Movies', 'Custom'];
export type FriendsView = {
  id: string; name: string;
  friends: { id: string; name: string; online: boolean; joinable: boolean; playing: boolean }[];
  requests: { id: string; name: string }[];
};
