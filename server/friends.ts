import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { displayName, GameError } from './game';

type Profile = { id: string; hash: string; name: string; friends: string[]; requests: string[] };
export class Friends {
  private profiles: Profile[];
  constructor(private path: string) {
    this.profiles = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
  }
  private commit(change: () => void) {
    const previous = structuredClone(this.profiles);
    try {
      change();
      mkdirSync(dirname(this.path), { recursive: true });
      writeFileSync(`${this.path}.tmp`, JSON.stringify(this.profiles), { mode: 0o600 });
      renameSync(`${this.path}.tmp`, this.path);
    } catch (error) { this.profiles = previous; throw error; }
  }
  get(id: unknown) {
    const profile = this.profiles.find(p => p.id === id);
    if (!profile) throw new GameError('Friend code not found.');
    return profile;
  }
  identify(token: unknown, name: unknown) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new GameError('Invalid friend identity.');
    const hash = createHash('sha256').update(token).digest('hex');
    let profile = this.profiles.find(p => p.hash === hash);
    if (!profile) {
      let id: string;
      do { id = randomBytes(6).toString('hex').toUpperCase(); } while (this.profiles.some(p => p.id === id));
      profile = { id, hash, name: displayName(name), friends: [], requests: [] };
      this.commit(() => this.profiles.push(profile!));
    }
    return profile.id;
  }
  rename(id: string, name: unknown) {
    const profile = this.get(id), valid = displayName(name);
    if (profile.name !== valid) this.commit(() => { profile.name = valid; });
  }
  request(id: string, code: unknown) {
    const me = this.get(id), friend = this.get(typeof code === 'string' ? code.trim().toUpperCase() : code);
    if (me.id === friend.id) throw new GameError('That is your own friend code.');
    if (me.friends.includes(friend.id)) throw new GameError('You are already friends.');
    if (friend.requests.includes(id)) throw new GameError('Your request is already pending.');
    if (me.friends.length >= 100 || friend.friends.length >= 100 || friend.requests.length >= 100) throw new GameError('Friend list or requests are full.');
    this.commit(() => { friend.requests.push(id); });
  }
  respond(id: string, other: unknown, accept: unknown) {
    const me = this.get(id), friend = this.get(other);
    if (!me.requests.includes(friend.id) || typeof accept !== 'boolean') throw new GameError('This friend request is no longer available.');
    if (accept && (me.friends.length >= 100 || friend.friends.length >= 100)) throw new GameError('Friend list is full.');
    this.commit(() => {
      me.requests = me.requests.filter(p => p !== friend.id);
      if (accept) {
        friend.requests = friend.requests.filter(p => p !== id);
        if (!me.friends.includes(friend.id)) me.friends.push(friend.id);
        if (!friend.friends.includes(id)) friend.friends.push(id);
      }
    });
  }
  remove(id: string, other: unknown) {
    const me = this.get(id), friend = this.get(other);
    this.commit(() => { me.friends = me.friends.filter(p => p !== friend.id); friend.friends = friend.friends.filter(p => p !== id); });
  }
}
