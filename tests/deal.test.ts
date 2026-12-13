import test from 'node:test';
import assert from 'node:assert/strict';
import { dealCards } from '../server/deal';
import { normalize } from '../server/game';
const peak = (hand: {name:string}[]) => Math.max(...Object.values(hand.reduce<Record<string,number>>((counts,c)=>{const key=normalize(c.name);counts[key]=(counts[key]??0)+1;return counts;},{})));
for (let seats=2;seats<=8;seats++) test(`hard deal spreads matches for ${seats} players without changing cards`,()=>{
  const deck=Array.from({length:seats*4},(_,i)=>({id:`${i}`,name:` Name ${Math.floor(i/4)} `}));
  for(let repeat=0;repeat<40;repeat++) {
    const hands=dealCards(deck,seats,normalize);
    assert.ok(hands.every(h=>h.length===4 && peak(h)<=Math.ceil(4/seats)));
    // With three names and three players, everyone starts with one pair and
    // two singles, rather than giving some players two easy pairs.
    if(seats===3) assert.ok(hands.every(h=>new Set(h.map(c=>normalize(c.name))).size===3));
    assert.deepEqual(hands.flat().sort((a,b)=>a.id.localeCompare(b.id)),[...deck].sort((a,b)=>a.id.localeCompare(b.id)));
  }
});
test('uses four distinct starting names for every player when the deck allows it',()=>{
  const deck=['A','A','B','B','C','C','D','D'].map((name,i)=>({id:`${i}`,name}));
  for(let i=0;i<30;i++) assert.ok(dealCards(deck,2,normalize).every(h=>peak(h)===1));
});
test('unavoidable triples are allocated without replacing names or looping forever',()=>{
  const deck=['A','A','A','A','A','A','B','B'].map((name,i)=>({id:`${i}`,name}));
  const hands=dealCards(deck,2,normalize);assert.ok(hands.every(h=>h.length===4 && peak(h)<=3));
  const identical=deck.map(c=>({...c,name:'same'}));assert.ok(dealCards(identical,2,normalize).every(h=>h.length===4));
});
test('duplicate caps use normalized names while preserving original spelling',()=>{
  const deck=['Mango',' mango ','MANGO','Ｍａｎｇｏ','Pear','pear','PEAR',' pear '].map((name,i)=>({id:`${i}`,name}));
  assert.ok(dealCards(deck,2,normalize).every(h=>peak(h)===2));
});
test('skewed two-player decks match the best possible spread across all partitions',()=>{
  const score=(hands:{name:string}[][])=>{
    const counts=hands.map(h=>Object.values(h.reduce<Record<string,number>>((acc,c)=>{acc[c.name]=(acc[c.name]??0)+1;return acc;},{})));
    return Math.max(...counts.flat())*1000+counts.flat().reduce((sum,n)=>sum+[0,0,1,5,14][n],0);
  };
  for(const names of ['AAAAABCD','AAAABBCC','AAABBBCC','AAAAAABB','AABBCCDD']) {
    const deck=[...names].map((name,i)=>({id:`${i}`,name}));
    let best=Infinity;
    for(let mask=0;mask<256;mask++) {
      const first=deck.filter((_,i)=>mask&(1<<i));
      if(first.length!==4) continue;
      best=Math.min(best,score([first,deck.filter((_,i)=>!(mask&(1<<i)))]));
    }
    for(let i=0;i<10;i++) assert.equal(score(dealCards(deck,2,normalize)),best);
  }
});
