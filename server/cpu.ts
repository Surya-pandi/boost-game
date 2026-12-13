import { randomInt } from 'node:crypto';
import type { Card } from '../shared/types';

const key = (name:string) => name.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US');

const vocabulary: Record<string, string[]> = {
  Actor: ['Charlie Chaplin','Buster Keaton','Tom Hanks','Denzel Washington','Jackie Chan','Rajinikanth','Kamal Haasan','Vijay','Ajith'],
  Actress: ['Audrey Hepburn','Meryl Streep','Viola Davis','Cate Blanchett','Sridevi','Revathi','Trisha','Nayanthara','Jyothika'],
  Colour: ['Amber','Indigo','Violet','Coral','Teal','Magenta','Cyan','Crimson','Turquoise'],
  Fruit: ['Mango','Apple','Pear','Banana','Guava','Peach','Plum','Kiwi','Papaya'],
  Vegetable: ['Carrot','Potato','Onion','Cabbage','Spinach','Broccoli','Radish','Pumpkin','Beetroot'],
  Animal: ['Tiger','Elephant','Giraffe','Panda','Zebra','Otter','Koala','Dolphin','Penguin'],
  Sports: ['Cricket','Football','Tennis','Badminton','Hockey','Basketball','Volleyball','Swimming','Cycling'],
  Movies: ['Toy Story','Finding Nemo','Up','Coco','Inside Out','WALL-E','Cars','Ratatouille','The Incredibles'],
  Custom: ['Moonbeam','Starlight','Firefly','Thunder','Comet','Sunflower','Snowflake','Seashell','Rainbow'],
};

// Humans claim first. CPU contributes its own unused four-card set so its cards
// obey the same word-ownership rule. Two humans can claim at most eight words.
export function cpuNames(humanNames:string[], category = 'Custom'): string[] {
  const taken=new Set(humanNames.map(key));
  const available=(vocabulary[category] ?? vocabulary.Custom).filter(name=>!taken.has(key(name)));
  let name=available.length ? available[randomInt(available.length)] : 'CPU choice';
  for(let suffix=1;taken.has(key(name));suffix++) name=`CPU choice ${suffix}`;
  return Array<string>(4).fill(name);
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
