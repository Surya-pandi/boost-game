import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game';
import { snapshotWin } from '../server/persistence';

test('completed-match metadata survives immediate replay and contains no private card data',()=>{
  const game=new Game();const {room,player}=game.create('Ada','a');game.join(room.code,'Bea','b');
  room.players.forEach(p=>game.ready(room,p,true));game.start(room,player);
  player.hand=[0,1,2,3].map(i=>({id:`secret-card-${i}`,name:'private name'}));
  room.round=7;game.win(room,player);
  const snapshot=snapshotWin(room)!;const sessionId=room.sessionId;
  game.reset(room,player);game.leave(room,player);
  assert.equal(snapshot.session.id,sessionId);assert.equal(snapshot.session.round_number,7);
  assert.equal(snapshot.session.winner_id,player.id);assert.equal(snapshot.profiles.length,3);
  assert.equal(snapshot.room.host_id,player.id);
  const json=JSON.stringify(snapshot);assert.ok(!json.includes(player.token));assert.ok(!json.includes('private name'));assert.ok(!json.includes('secret-card'));
});
