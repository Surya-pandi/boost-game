export type Phase = 'lobby' | 'names' | 'dealing' | 'playing' | 'won';
export type Card = { id: string; name: string };
export type PublicPlayer = { id: string; name: string; seat: number; ready: boolean; connected: boolean; submitted: boolean; confirmed: boolean };
export type RoomView = { code: string; hostId: string; phase: Phase; players: PublicPlayer[]; seconds: number; category: string; round: number; deadline: number | null; serverTime: number; hand: Card[]; selected: string | null; selfId: string; winner: { id: string; name: string; cards: Card[] } | null; warning: string | null };
export type Reply = { ok: boolean; error?: string; token?: string; code?: string };
export const CATEGORIES = ['Actor', 'Actress', 'Colour', 'Fruit', 'Vegetable', 'Animal', 'Sports', 'Movies', 'Custom'];
