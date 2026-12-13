import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, normalize } from '../server/game';
import { cpuNames } from '../server/cpu';

function setup(){
  const game=new Game();const {room,player}=game.create('Ada','a',3);
  const other=game.join(room.code,'Bea','b').player;game.join(room.code,'Cia','c');
  room.players.forEach(p=>game.ready(room,p,true));game.start(room,player);
  return {game,room,player,other};
}
test('confirmation reserves normalized words and allows repeats on the owner cards',()=>{
  const {game,room,player,other}=setup();
  game.submit(room,player,['Mango',' mango ','MANGO','Ｍａｎｇｏ']);
  assert.deepEqual(game.nameConflicts(room,player,['Mango','Mango','Mango','Mango']),[]);
  assert.deepEqual(game.nameConflicts(room,other,[' mango ','Ｍａｎｇｏ','Pear','']),[0,1]);
  assert.throws(()=>game.submit(room,other,['Pear',' mango ','Pear','Pear']),/Already taken: card 2/);
  assert.equal(other.names,null);
  // A rejected batch cannot reserve even its nonconflicting words.
  assert.deepEqual(game.nameConflicts(room,room.players[2],['Pear','','','']),[]);
  game.submit(room,other,['Pear','Pear','Pear','Pear']);assert.deepEqual(other.names,['Pear','Pear','Pear','Pear']);
});
test('availability checks do not reserve drafts and replay releases word ownership',()=>{
  const {game,room,player,other}=setup();
  assert.deepEqual(game.nameConflicts(room,player,['Mango','','','']),[]);
  game.submit(room,other,Array(4).fill('Mango'));assert.throws(()=>game.submit(room,player,Array(4).fill('Mango')),/Already taken/);
  game.reset(room,player);room.players.forEach(p=>game.ready(room,p,true));game.start(room,player);
  game.submit(room,player,Array(4).fill('Mango'));assert.equal(player.names?.length,4);
});
test('claims are private and scoped to one room',()=>{
  const a=setup(),b=setup();a.game.submit(a.room,a.player,Array(4).fill('Secret word'));
  assert.ok(!JSON.stringify(a.game.view(a.room,a.other)).includes('Secret word'));
  assert.deepEqual(b.game.nameConflicts(b.room,b.player,Array(4).fill('Secret word')),[]);
});
test('CPU takes a separate unused word even when humans claim eight category words',()=>{
  const claimed=['Mango','Apple','Pear','Banana','Guava','Peach','Plum','Kiwi'];
  const names=cpuNames(claimed,'Fruit');assert.deepEqual(names,Array(4).fill('Papaya'));
  assert.ok(names.every(name=>!claimed.map(normalize).includes(normalize(name))));
});
