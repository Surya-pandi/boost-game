'use client';

import { motion } from 'framer-motion';
import { Check, Users, PencilLine, Repeat2, Zap } from 'lucide-react';
import type { RoomView } from '@/shared/types';

export function GameProgress({phase}: {phase: RoomView['phase']}) {
  const steps = [{label:'Gather',icon:Users},{label:'Write & fold',icon:PencilLine},{label:'Pass & collect',icon:Repeat2},{label:'BOOST',icon:Zap}];
  const current = phase === 'lobby' ? 0 : phase === 'names' || phase === 'dealing' ? 1 : phase === 'playing' ? 2 : 3;
  return <ol className="game-progress" aria-label="Game progress">{steps.map(({label,icon:Icon},i)=><li key={label} className={i===current ? 'current' : i<current ? 'complete' : ''} aria-current={i===current ? 'step' : undefined}><span className="progress-node">{i<current ? <Check size={14}/> : <Icon size={14}/>}</span><span>{label}</span>{i<steps.length-1 && <i aria-hidden="true"/>}</li>)}</ol>;
}

export function CardPass({room}: {room: RoomView}) {
  if(room.phase !== 'playing' || room.round <= 1) return null;
  const local=room.players.findIndex(p=>p.id===room.selfId);
  const to=room.players.findIndex(p=>p.id===room.activePlayerId);
  const from=(to-1+room.players.length)%room.players.length;
  const start=((from-local+room.players.length)%room.players.length)/room.players.length*Math.PI*2+Math.PI/2;
  const arc=Math.PI*2/room.players.length;
  const points=Array.from({length:9},(_,i)=>{
    const angle=start+arc*i/8;
    return {left:`${50+Math.cos(angle)*43}%`,top:`${50+Math.sin(angle)*40}%`};
  });
  return <div className="pass-flight" aria-hidden="true"><motion.span key={room.round} className="flying-card" initial={{left:points[0].left,top:points[0].top,opacity:0,scale:.7,rotate:-18}} animate={{left:points.map(p=>p.left),top:points.map(p=>p.top),opacity:[0,1,1,1,1,1,1,1,0],scale:[.7,1,1.1,1.1,1.1,1.1,1,.8,.5],rotate:[-18,12,25]}} transition={{duration:.75,ease:'easeInOut'}}><span>✳</span></motion.span></div>;
}
