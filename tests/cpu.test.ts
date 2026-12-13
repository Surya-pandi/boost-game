import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, normalize } from '../server/game';
import { chooseCpuCard } from '../server/cpu';

function cpuTable(){
  const game=new Game();const {room,player}=game.create('Ada','a',2);const other=game.join(room.code,'Bea','b').player;
  game.ready(room,player,true);game.ready(room,other,true);game.start(room,player);
  game.submit(room,player,['A','A','A','A']);game.submit(room,other,['B','B','B','B']);
  game.tick(room.deadline!+1);return {game,room,player,other,cpu:room.players.find(p=>p.isCpu)!};
}
test('room sizes are enforced and two humans get exactly one labeled CPU',()=>{
  for(const invalid of [0,1,9,2.5,'2',null]) assert.throws(()=>new Game().create('A','a',invalid));
  const game=new Game();const {room,player}=game.create('Ada','a',2);
  assert.equal(room.players.length,2);assert.equal(room.players[1].name,'CPU');
  assert.equal(game.view(room,player).players[1].isCpu,true);
  game.join(room.code,'Bea','b');assert.throws(()=>game.join(room.code,'Extra','c'));
  assert.deepEqual(room.players.map(p=>p.name),['Ada','Bea','CPU']);
  assert.throws(()=>new Game().create('CPU','c',2));
});
test('three-human room waits for all seats and has no CPU',()=>{
  const game=new Game();const {room,player}=game.create('Ada','a',3);
  game.join(room.code,'Bea','b');room.players.forEach(p=>game.ready(room,p,true));assert.throws(()=>game.start(room,player));
  const third=game.join(room.code,'Cia','c').player;game.ready(room,third,true);game.start(room,player);
  assert.ok(room.players.every(p=>!p.isCpu));assert.equal(room.phase,'names');
});
test('CPU contributes four names and automatically passes on its own turn',()=>{
  const {game,room,player,other,cpu}=cpuTable();
  assert.equal(cpu.names?.length,4);assert.equal(room.players.flatMap(p=>p.hand).length,12);
  assert.deepEqual(player.names,['A','A','A','A']);assert.deepEqual(other.names,['B','B','B','B']);
  room.players.forEach((p,i)=>{p.hand=[0,1,2,3].map(n=>({id:`${i}-${n}`,name:`${i}-${n}`}));});
  game.select(room,player,player.hand[0].id,1);game.confirm(room,player,1);
  game.select(room,other,other.hand[0].id,2);game.confirm(room,other,2);
  assert.equal(room.players[room.activeSeat],cpu);assert.equal(cpu.hand.length,5);
  const ids=room.players.flatMap(p=>p.hand.map(c=>c.id)).sort();
  game.tick(room.cpuActAt!-1);assert.equal(room.round,3);
  game.tick(room.cpuActAt!);assert.equal(room.round,4);assert.equal(room.players[room.activeSeat],player);
  assert.equal(cpu.hand.length,4);assert.equal(player.hand.length,4);
  assert.deepEqual(room.players.flatMap(p=>p.hand.map(c=>c.id)).sort(),ids);
});
test('CPU keeps a winning four-card set, then wins using normal server validation',()=>{
  const {game,room,cpu}=cpuTable();
  cpu.hand=['Mango',' mango ','MANGO','Mango','Pear'].map((name,i)=>({id:`cpu-${i}`,name}));
  assert.equal(chooseCpuCard(cpu.hand),'cpu-4');
  room.activeSeat=2;room.cpuActAt=Date.now();game.tick();
  assert.equal(room.phase,'won');assert.equal(room.winner?.name,'CPU');assert.equal(room.winner?.cards.length,4);
  assert.ok(room.winner?.cards.every(c=>normalize(c.name)==='mango'));
});
test('CPU is reset for replay, never becomes host, and cannot keep an empty room alive',()=>{
  const {game,room,player,other,cpu}=cpuTable();
  game.reset(room,player);assert.equal(cpu.ready,true);assert.equal(cpu.names,null);assert.equal(room.cpuActAt,null);
  game.leave(room,player);assert.equal(room.hostId,other.id);game.leave(room,other);assert.equal(game.rooms.size,0);
});
