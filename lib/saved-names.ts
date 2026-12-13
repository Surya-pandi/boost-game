import { readStored, writeStored } from './browser-storage';
const keyFor = (player: string, category: string) =>
  `boost-card-names:v1:${encodeURIComponent(player.trim().toLowerCase())}:${encodeURIComponent(category)}`;

export function loadCardNames(player: string, category: string): string[] {
  try {
    const saved: unknown = JSON.parse(readStored('local',keyFor(player, category)) ?? 'null');
    if (Array.isArray(saved) && saved.length === 4 && saved.every(name => typeof name === 'string' && name.length <= 32)) return saved;
  } catch { /* An unavailable or corrupt browser store must not prevent play. */ }
  return ['', '', '', ''];
}

export function saveCardNames(player: string, category: string, names: string[]): boolean {
  try { return writeStored('local',keyFor(player, category), JSON.stringify(names)); }
  catch { return false; }
}
