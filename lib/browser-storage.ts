type Store = 'local' | 'session';
const memory = {local:new Map<string,string | null>(), session:new Map<string,string | null>()};
const storage = (kind: Store) => kind === 'local' ? window.localStorage : window.sessionStorage;

export function readStored(kind: Store, key: string): string | null {
  if (memory[kind].has(key)) return memory[kind].get(key) ?? null;
  try { return storage(kind).getItem(key); }
  catch { return memory[kind].get(key) ?? null; }
}
export function writeStored(kind: Store, key: string, value: string): boolean {
  memory[kind].set(key,value);
  try { storage(kind).setItem(key,value); memory[kind].delete(key); return true; }
  catch { return false; }
}
export function removeStored(kind: Store, key: string): void {
  memory[kind].set(key,null);
  try { storage(kind).removeItem(key); memory[kind].delete(key); } catch { /* Keep playing without persistent storage. */ }
}
