import test from 'node:test';
import assert from 'node:assert/strict';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import type { Reply, RoomView } from '../shared/types';
Object.assign(process.env, { NODE_ENV: 'test' });
const { createGameServer } = await import('../server/index');
test('real Socket.IO clients join, keep hands private, reconnect, and play to a server-verified win', async () => {
  const server = createGameServer(); await new Promise<void>(resolve=>server.http.listen(0,'127.0.0.1',resolve));
  const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
  const sockets: Socket[]=[]; const views=new Map<Socket,RoomView>();
  const connect = async () => {const s=io(url,{transports:['websocket'],autoConnect:false});sockets.push(s);s.on('room_state',(v:RoomView)=>views.set(s,v));await new Promise<void>(resolve=>{s.once('connect',resolve);s.connect();});return s;};
  const emit = (s:Socket,e:string,d:object={})=>s.timeout(2000).emitWithAck(e,d) as Promise<Reply>;
  try {
    const a=await connect(),b=await connect();
    const created=await emit(a,'create_room',{name:'Ada'});assert.ok(created.ok && created.token);
    const joined=await emit(b,'join_room',{name:'Bea',code:created.code});assert.ok(joined.ok);
    assert.equal((await emit(b,'start_game')).ok,false);
    assert.equal((await emit(a,'reconnect_player',{code:created.code,token:joined.token})).ok,false);
    await emit(a,'player_ready',{ready:true});await emit(b,'player_ready',{ready:true});await emit(a,'start_game');
    await emit(a,'submit_names',{names:['Mango','Mango','Mango','Pear']});
    await emit(b,'submit_names',{names:['Pear','Pear','Pear','Mango']});
    const room=server.game.rooms.get(created.code!)!;assert.equal(room.phase,'dealing');
    assert.equal(views.get(a)?.hand.length,0);assert.equal(views.get(b)?.hand.length,0);
    // Advance only the server clock deadline, keeping the production tick and transport.
    room.deadline=Date.now()-1;
    await new Promise(r=>setTimeout(r,180));
    const aView=views.get(a)!, bView=views.get(b)!;
    assert.equal(aView.phase,'playing');assert.equal(aView.hand.length,4);
    assert.ok(aView.hand.every(c=>!bView.hand.some(bc=>bc.id===c.id)));
    assert.equal((await emit(a,'select_card',{cardId:bView.hand[0].id,round:1})).ok,false);
    a.disconnect();await new Promise(r=>setTimeout(r,40));assert.equal(room.players[0].socketId,null);
    const replacement=await connect();
    assert.equal((await emit(replacement,'reconnect_player',{code:created.code,token:'forged'})).ok,false);
    assert.ok((await emit(replacement,'reconnect_player',{code:created.code,token:created.token})).ok);
    assert.equal(views.get(replacement)?.selfId,aView.selfId);assert.deepEqual(views.get(replacement)?.hand,aView.hand);
    room.players[0].hand=['Mango','Mango','Mango','Pear'].map((name,i)=>({id:`a${i}`,name}));
    room.players[1].hand=['Pear','Pear','Pear','Mango'].map((name,i)=>({id:`b${i}`,name}));
    assert.equal((await emit(replacement,'boost_attempt')).ok,false);
    await emit(replacement,'select_card',{cardId:'a3',round:1});await emit(b,'select_card',{cardId:'b3',round:1});
    await emit(replacement,'confirm_card',{round:1});await emit(b,'confirm_card',{round:1});
    assert.equal(views.get(b)?.phase,'won');assert.equal(views.get(b)?.winner?.name,'Ada');
    assert.equal((await emit(b,'boost_attempt')).ok,false);
    await emit(replacement,'return_lobby');assert.equal(views.get(replacement)?.hand.length,0);
  } finally { sockets.forEach(s=>s.disconnect());await server.close(); }
});
