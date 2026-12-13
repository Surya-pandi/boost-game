import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, matches, normalize } from '../server/game';

function table(count = 2) {
  const game = new Game(); const { room, player } = game.create('Player 1', 'socket-1');
  for (let i = 2; i <= count; i++) game.join(room.code, `Player ${i}`, `socket-${i}`);
  room.players.forEach(p => game.ready(room, p, true)); game.start(room, player);
  room.players.forEach((p,i) => game.submit(room, p, Array(4).fill(`Name ${i}`)));
  game.tick(room.deadline! + 1);
  return { game, room, player };
}
test('rooms require unique names, two ready players, and host authority', () => {
  const game = new Game(); const {room,player} = game.create('Ada', 'a');
  assert.throws(() => game.start(room,player));
  assert.throws(() => game.join(room.code,' ADA ', 'b'));
  const other = game.join(room.code,'Bea','b').player;
  assert.throws(() => game.settings(room,other,{seconds:10,category:'Fruit'}));
  assert.throws(() => game.start(room,other));
  assert.throws(() => game.settings(room,player,{seconds:0,category:'Fruit'}));
  game.ready(room,player,true); assert.throws(() => game.start(room,player));
  game.ready(room,other,true); game.start(room,player); assert.equal(room.phase,'names');
});
test('maximum room size is eight and a running room rejects joins', () => {
  const game = new Game(); const {room} = game.create('P0','0');
  for(let i=1;i<8;i++) game.join(room.code,`P${i}`,`${i}`);
  assert.throws(() => game.join(room.code,'P8','8'));
  const running = table(); assert.throws(() => running.game.join(running.room.code,'Late','late'));
});
test('entries remain exact and a deck without four matches warns instead of replacing names', () => {
  const game = new Game(); const {room,player} = game.create('A','a'); const other = game.join(room.code,'B','b').player;
  room.players.forEach(p => game.ready(room,p,true)); game.start(room,player);
  const names = ['  Mango  ', 'pear', 'apple', 'plum']; game.submit(room,player,names);
  assert.deepEqual(player.names,names); assert.throws(() => game.submit(room,player,names));
  game.submit(room,other,['A','B','C','D']); assert.match(room.warning!,/win is impossible/);
  assert.deepEqual(room.players.flatMap(p=>p.hand.map(c=>c.name)).sort(),[...names,'A','B','C','D'].sort());
});
for(const count of [2,3,4,5,6,7,8]) test(`${count} players exchange atomically clockwise without losing or duplicating cards`, () => {
  const {game,room} = table(count);
  room.players.forEach((p,i)=>{ p.hand = [0,1,2,3].map(n=>({id:`${i}-${n}`,name:`name-${i}-${n}`})); });
  const before = room.players.map(p=>p.hand.map(c=>c.id)); const allIds = before.flat().sort();
  room.players.forEach(p => game.select(room,p,p.hand[0].id,room.round));
  room.players.slice(0,-1).forEach(p => game.confirm(room,p,room.round));
  assert.deepEqual(room.players.map(p=>p.hand.map(c=>c.id)),before);
  game.confirm(room,room.players.at(-1)!,room.round);
  assert.equal(room.round,2);
  room.players.forEach((p,i)=>{ assert.equal(p.hand.length,4); assert.ok(p.hand.some(c=>c.id === before[(i-1+count)%count][0])); assert.equal(p.confirmed,false); });
  assert.deepEqual(room.players.flatMap(p=>p.hand.map(c=>c.id)).sort(),allIds);
});
test('timeout uses selected cards and randomly passes when unselected', () => {
  const {game,room} = table(3);
  const chosen = room.players[0].hand[2].id; game.select(room,room.players[0],chosen,room.round);
  const before = room.players.flatMap(p=>p.hand.map(c=>c.id)).sort(); game.tick(room.deadline!+1);
  assert.ok(room.players[1].hand.some(c=>c.id===chosen));
  assert.deepEqual(room.players.flatMap(p=>p.hand.map(c=>c.id)).sort(),before);
});
test('selection validates ownership and round and prevents duplicate confirmations', () => {
  const {game,room,player} = table();
  assert.throws(()=>game.select(room,player,room.players[1].hand[0].id,1));
  assert.throws(()=>game.select(room,player,player.hand[0].id,0));
  game.select(room,player,player.hand[0].id,1); game.confirm(room,player,1);
  assert.throws(()=>game.select(room,player,player.hand[1].id,1)); assert.throws(()=>game.confirm(room,player,1));
});
test('views expose only the requesting player hand and no credentials or submitted names', () => {
  const {game,room,player} = table(8); const view = game.view(room,player);
  assert.deepEqual(view.hand,player.hand);
  const serialized = JSON.stringify(view);
  room.players.forEach(p=>{ assert.ok(!serialized.includes(p.token)); if(p!==player) p.hand.forEach(c=>assert.ok(!serialized.includes(c.id))); });
  assert.ok(view.players.every(p=>!('names' in p) && !('hand' in p) && !('socketId' in p)));
});
test('BOOST rejects invalid hands and normalized winning hands stop the game', () => {
  const {game,room,player} = table(); player.hand = ['a','b','c','d'].map((name,i)=>({id:`${i}`,name}));
  assert.throws(()=>game.boost(room,player),/Not quite/); assert.equal(room.phase,'playing');
  player.hand = [' Mango ','mango','MANGO','Ｍａｎｇｏ'].map((name,i)=>({id:`${i}`,name}));
  assert.ok(matches(player.hand)); assert.equal(normalize(' Red   Apple '),'red apple');
  game.boost(room,player); assert.equal(room.phase,'won'); assert.equal(room.deadline,null);
  assert.throws(()=>game.boost(room,room.players[1])); assert.throws(()=>game.exchange(room));
});
test('exchange auto-detects a winner and resolves simultaneous wins by clockwise seat order', () => {
  const {game,room} = table();
  room.players[0].hand = ['A','A','A','B'].map((name,i)=>({id:`a${i}`,name}));
  room.players[1].hand = ['B','B','B','A'].map((name,i)=>({id:`b${i}`,name}));
  room.players.forEach(p=>{game.select(room,p,p.hand[3].id,1);game.confirm(room,p,1);});
  assert.equal(room.phase,'won'); assert.equal(room.winner?.id,room.players[0].id);
});
test('expired disconnected players release seats and an active departure resets the deck', () => {
  const {game,room,player} = table(3); player.socketId=null; player.disconnectedAt=Date.now()-120001;
  game.tick(); assert.equal(room.players.length,2); assert.notEqual(room.hostId,player.id); assert.equal(room.phase,'lobby');
  assert.ok(room.players.every(p=>p.hand.length===0 && !p.ready));
  room.players.forEach(p=>game.leave(room,p)); assert.equal(game.rooms.size,0);
});
