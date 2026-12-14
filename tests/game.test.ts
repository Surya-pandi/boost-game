import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, matches, normalize } from '../server/game';

function table(count = 2) {
  const game = new Game(); const { room, player } = game.create('Player 1', 'socket-1', count);
  for (let i = 2; i <= count; i++) game.join(room.code, `Player ${i}`, `socket-${i}`);
  room.players.forEach(p => game.ready(room, p, true)); game.start(room, player);
  room.players.filter(p=>!p.isCpu).forEach((p,i) => game.submit(room, p, Array(4).fill(`Name ${i}`)));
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
  const game = new Game(); const {room} = game.create('P0','0',8);
  for(let i=1;i<8;i++) game.join(room.code,`P${i}`,`${i}`);
  assert.throws(() => game.join(room.code,'P8','8'));
  const running = table(); assert.throws(() => running.game.join(running.room.code,'Late','late'));
});
test('entries remain exact and a deck without four matches warns instead of replacing names', () => {
  const game = new Game(); const {room,player} = game.create('A','a',3); const other = game.join(room.code,'B','b').player; const third=game.join(room.code,'C','c').player;
  room.players.forEach(p => game.ready(room,p,true)); game.start(room,player);
  const names = ['  Mango  ', 'pear', 'apple', 'plum']; game.submit(room,player,names);
  assert.deepEqual(player.names,names); assert.throws(() => game.submit(room,player,names));
  game.submit(room,other,['A','B','C','D']); game.submit(room,third,['E','F','G','H']); assert.match(room.warning!,/win is impossible/);
  assert.deepEqual(room.players.flatMap(p=>p.hand.map(c=>c.name)).sort(),[...names,'A','B','C','D','E','F','G','H'].sort());
});
for(const count of [2,3,4,5,6,7,8]) test(`${count} players receive before deciding and preserve every card`, () => {
  const {game,room} = table(count);
  room.players.forEach((p,i)=>{ p.hand = [0,1,2,3].map(n=>({id:`${i}-${n}`,name:`name-${i}-${n}`})); });
  const allIds = room.players.flatMap(p=>p.hand.map(c=>c.id)).sort();
  for (let step=0;step<room.players.length*3;step++) {
    const active=room.players[room.activeSeat], next=room.players[(room.activeSeat+1)%room.players.length];
    const chosen=active.hand.at(-1)!;
    assert.throws(()=>game.select(room,next,next.hand[0].id,room.round),/Wait until/);
    const turn=room.round;
    game.select(room,active,chosen.id,turn); game.confirm(room,active,turn);
    assert.ok(next.hand.some(c=>c.id===chosen.id)); assert.equal(next.receivedCardId,chosen.id);
    assert.equal(room.players[room.activeSeat].id,next.id);
    assert.equal(next.hand.length,room.activeSeat===0 ? 4 : 5);
    assert.equal(active.hand.length,active===room.players[0] ? 3 : 4);
    assert.throws(()=>game.confirm(room,active,turn));
    assert.deepEqual(room.players.flatMap(p=>p.hand.map(c=>c.id)).sort(),allIds);
  }
});
test('timeout uses selected cards and randomly passes when unselected', () => {
  const {game,room} = table(3);
  const chosen = room.players[0].hand[2].id; game.select(room,room.players[0],chosen,room.round);
  const before = room.players.flatMap(p=>p.hand.map(c=>c.id)).sort(); game.tick(room.deadline!+1);
  assert.ok(room.players[1].hand.some(c=>c.id===chosen));
  assert.deepEqual(room.players.flatMap(p=>p.hand.map(c=>c.id)).sort(),before);
});
test('selection validates ownership, active seat, and stale turn IDs', () => {
  const {game,room,player} = table();
  room.players.forEach((p,i)=>{p.hand=[0,1,2,3].map(n=>({id:`${i}-${n}`,name:`${i}-${n}`}));});
  assert.throws(()=>game.select(room,player,room.players[1].hand[0].id,1));
  assert.throws(()=>game.select(room,player,player.hand[0].id,0));
  const passed=player.hand[0].id;
  game.select(room,player,passed,1); game.confirm(room,player,1);
  assert.throws(()=>game.select(room,player,player.hand[0].id,2));
  assert.throws(()=>game.confirm(room,player,1));
  // The recipient may immediately choose the newly received fifth card.
  game.select(room,room.players[1],passed,2); assert.equal(room.players[1].selected,passed);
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
test('recipient receives five; passing the extra card requires an explicit BOOST to win', () => {
  const {game,room} = table();
  room.players[0].hand = ['A','X','Y','Z'].map((name,i)=>({id:`a${i}`,name}));
  room.players[1].hand = ['A','A','A','B'].map((name,i)=>({id:`b${i}`,name}));
  game.select(room,room.players[0],'a0',1); game.confirm(room,room.players[0],1);
  assert.equal(room.players[1].hand.length,5); assert.equal(room.phase,'playing');
  assert.throws(()=>game.boost(room,room.players[1]),/Not quite/);
  game.select(room,room.players[1],'b3',2); game.confirm(room,room.players[1],2);
  assert.equal(room.phase,'playing'); assert.equal(game.view(room,room.players[0]).winner,null);
  game.tick(); assert.equal(room.phase,'playing');
  game.boost(room,room.players[1]);
  assert.equal(room.phase,'won'); assert.equal(room.winner?.id,room.players[1].id);
  assert.equal(room.winner?.cards.length,4); assert.equal(room.deadline,null);
});

test('timeout-created matches do not win, and the first valid BOOST claim wins', () => {
  const {game,room} = table(3);
  room.players[0].hand = ['A','A','A','A','B'].map((name,i)=>({id:`a${i}`,name}));
  room.players[1].hand = ['B','B','B'].map((name,i)=>({id:`b${i}`,name}));
  room.players[2].hand = ['X','Y','Z','W'].map((name,i)=>({id:`c${i}`,name}));
  game.select(room,room.players[0],'a4',room.round);
  game.tick(room.deadline!+1);
  assert.ok(matches(room.players[0].hand)); assert.ok(matches(room.players[1].hand));
  assert.equal(room.phase,'playing'); assert.equal(game.view(room,room.players[0]).winner,null);
  // The recipient can claim first; passing order does not award a winner.
  game.boost(room,room.players[1]);
  assert.equal(room.winner?.id,room.players[1].id);
  assert.throws(()=>game.boost(room,room.players[0]));
});
test('timeout passes from a five-card hand and advances the active seat', () => {
  const {game,room} = table(3);
  room.players.forEach((p,i)=>{p.hand=[0,1,2,3].map(n=>({id:`${i}-${n}`,name:`${i}-${n}`}));});
  game.tick(room.deadline!+1); assert.equal(room.players[1].hand.length,5);
  const received=room.players[1].receivedCardId!;
  game.select(room,room.players[1],received,room.round);
  game.tick(room.deadline!+1);
  assert.equal(room.activeSeat,2); assert.equal(room.players[1].hand.length,4);
  assert.equal(room.players[2].receivedCardId,received);
});
test('expired disconnected players release seats and an active departure resets the deck', () => {
  const {game,room,player} = table(3); player.socketId=null; player.disconnectedAt=Date.now()-120001;
  game.tick(); assert.equal(room.players.length,2); assert.notEqual(room.hostId,player.id); assert.equal(room.phase,'lobby');
  assert.ok(room.players.every(p=>p.hand.length===0 && !p.ready));
  room.players.forEach(p=>game.leave(room,p)); assert.equal(game.rooms.size,0);
});
