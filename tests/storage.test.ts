import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCardNames, saveCardNames } from '../lib/saved-names';
import { readStored, writeStored, removeStored } from '../lib/browser-storage';

test('saved names are exact and isolated by player and category; corrupt data is ignored',()=>{
  const data=new Map<string,string>();
  const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value),removeItem:(key:string)=>data.delete(key)};
  Object.defineProperty(globalThis,'window',{value:{localStorage:storage,sessionStorage:storage},configurable:true});
  try {
    const names=['  Mango  ','PEAR','apple','plum'];
    assert.ok(saveCardNames('Ada','Fruit',names));assert.deepEqual(loadCardNames('Ada','Fruit'),names);
    assert.deepEqual(loadCardNames('Bea','Fruit'),['','','','']);assert.deepEqual(loadCardNames('Ada','Colour'),['','','','']);
    for(const key of data.keys()) data.set(key,'{broken');
    assert.deepEqual(loadCardNames('Ada','Fruit'),['','','','']);
    for(const key of data.keys()) data.set(key,JSON.stringify(['a',null,'c','d']));
    assert.deepEqual(loadCardNames('Ada','Fruit'),['','','','']);
  } finally { Reflect.deleteProperty(globalThis,'window'); }
});

test('blocked browser storage retains names and reconnect token for the current page',()=>{
  const blocked={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');},removeItem:()=>{throw new Error('blocked');}};
  Object.defineProperty(globalThis,'window',{value:{localStorage:blocked,sessionStorage:blocked},configurable:true});
  try {
    const names=['a','b','c','d'];assert.equal(saveCardNames('Blocked','Fruit',names),false);
    assert.deepEqual(loadCardNames('Blocked','Fruit'),names);
    assert.equal(writeStored('session','test-token','value'),false);assert.equal(readStored('session','test-token'),'value');
    removeStored('session','test-token');assert.equal(readStored('session','test-token'),null);
  } finally { Reflect.deleteProperty(globalThis,'window'); }
});
