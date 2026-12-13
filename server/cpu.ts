import { randomInt } from 'node:crypto';
import type { Card } from '../shared/types';

const key = (name:string) => name.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US');

// Use the submitted vocabulary without modifying a human's entries. Fill one
// potential set when needed, then distribute the remaining CPU entries.
export function cpuNames(humanNames:string[]): string[] {
  const counts=new Map<string,{name:string;count:number}>();
  for(const name of humanNames) { const normalized=key(name);const item=counts.get(normalized)??{name,count:0};item.count++;counts.set(normalized,item); }
  const choices=[...counts.values()];
  for(let i=choices.length-1;i>0;i--){const j=randomInt(i+1);[choices[i],choices[j]]=[choices[j],choices[i]];}
  const target=[...choices].sort((a,b)=>b.count-a.count)[0];
  const names=Array<string>(Math.max(0,4-target.count)).fill(target.name);
  for(let i=0;names.length<4;i++) names.push(choices[i%choices.length].name);
  return names;
}

// Only this hand is available to the strategy: no opponent hands or future cards.
export function chooseCpuCard(hand:Card[]): string {
  let best=-Infinity;let candidates:Card[]=[];
  for(const outgoing of hand) {
    const counts=new Map<string,number>();
    for(const card of hand) if(card.id!==outgoing.id) counts.set(key(card.name),(counts.get(key(card.name))??0)+1);
    const values=[...counts.values()];
    const score=Math.max(...values)*100+values.reduce((sum,n)=>sum+n*n,0);
    if(score>best){best=score;candidates=[outgoing];}else if(score===best)candidates.push(outgoing);
  }
  return candidates[randomInt(candidates.length)].id;
}
