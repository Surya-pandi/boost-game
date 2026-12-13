import { randomInt } from 'node:crypto';
import type { Card } from '../shared/types';

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) { const j = randomInt(i + 1); [items[i], items[j]] = [items[j], items[i]]; }
  return items;
}

// First minimize the largest matching group in any hand, then minimize duplicate
// copies across the table. A min-cost flow avoids unnecessary starting pairs.
// Randomized group/seat ordering and hand order keep the deal unpredictable.
export function dealCards(deck: Card[], seats: number, normalize: (name: string) => string): Card[][] {
  const groups = new Map<string, Card[]>();
  for (const card of deck) { const key = normalize(card.name); const group = groups.get(key) ?? []; group.push(card); groups.set(key, group); }
  const piles = shuffle([...groups.values()].map(cards => shuffle([...cards])));
  const seatOrder = shuffle(Array.from({length:seats}, (_,i) => i));
  for (let cap = 1; cap <= 4; cap++) {
    const source = 0, playerStart = piles.length + 1, sink = playerStart + seats, size = sink + 1;
    type Edge = { to: number; reverse: number; capacity: number; cost: number };
    const graph: Edge[][] = Array.from({length:size}, () => []);
    const add = (from: number, to: number, capacity: number, cost: number) => {
      const edge = {to, reverse:graph[to].length, capacity, cost};
      graph[from].push(edge);
      graph[to].push({to:from, reverse:graph[from].length-1, capacity:0, cost:-cost});
      return edge;
    };
    const allocations: Edge[][][] = piles.map(() => Array.from({length:seats}, () => []));
    piles.forEach((pile,g) => {
      add(source,g+1,pile.length,0);
      seatOrder.forEach(p => {
        for(let copy=0;copy<cap;copy++) allocations[g][p].push(add(g+1,playerStart+p,1,copy*copy));
      });
    });
    seatOrder.forEach(p => add(playerStart+p,sink,4,0));
    let flow = 0;
    while (flow < deck.length) {
      const distance = Array<number>(size).fill(Infinity); distance[source]=0;
      const parent = Array<number>(size).fill(-1), edgeIndex = Array<number>(size).fill(-1);
      const queued = Array<boolean>(size).fill(false); queued[source]=true;
      const queue = [source];
      // Reverse edges have negative costs, so use queue-based shortest paths.
      for (let q=0; q<queue.length; q++) {
        const u = queue[q];
        queued[u]=false;
        graph[u].forEach((edge,index) => {
          if(edge.capacity>0 && distance[edge.to]>distance[u]+edge.cost) {
            distance[edge.to]=distance[u]+edge.cost; parent[edge.to]=u; edgeIndex[edge.to]=index;
            if(!queued[edge.to]) { queue.push(edge.to); queued[edge.to]=true; }
          }
        });
      }
      if (parent[sink]===-1) break;
      for (let v=sink; v!==source; v=parent[v]) {
        const edge=graph[parent[v]][edgeIndex[v]];
        edge.capacity--; graph[v][edge.reverse].capacity++;
      }
      flow++;
    }
    if (flow !== deck.length) continue;
    const hands = Array.from({length:seats}, () => [] as Card[]);
    piles.forEach((pile,g) => { let index=0; seatOrder.forEach(p => { const count=allocations[g][p].filter(edge=>edge.capacity===0).length; hands[p].push(...pile.slice(index,index+count)); index+=count; }); });
    return hands.map(shuffle);
  }
  throw new Error('Cannot allocate a four-card hand to every seat.');
}
