import test from 'node:test';
import assert from 'node:assert/strict';
import {createShuffledMusicQueue} from '../lib/studio-music.ts';

test('the first song comes from the shuffle rather than a fixed index',()=>{assert.notEqual(createShuffledMusicQueue(5,()=>0).next(),createShuffledMusicQueue(5,()=>.999).next());});
test('a shuffled pass plays every song once before refilling',()=>{const queue=createShuffledMusicQueue(5,()=>.4);const pass=Array.from({length:5},()=>queue.next());assert.equal(new Set(pass).size,5);assert.deepEqual([...pass].sort(),[0,1,2,3,4]);});
test('refilling the shuffle never repeats the song at the boundary',()=>{let calls=0;const queue=createShuffledMusicQueue(5,()=>++calls<=4?.999:0);const first=Array.from({length:5},()=>queue.next());const second=Array.from({length:5},()=>queue.next());assert.notEqual(first.at(-1),second[0]);assert.equal(new Set(second).size,5);});
test('previous and next follow listening history without inventing another previous song',()=>{const queue=createShuffledMusicQueue(5,()=>.9);const first=queue.next();assert.equal(queue.canGoBack,false);assert.equal(queue.previous(),first);const second=queue.next();assert.equal(queue.canGoBack,true);assert.equal(queue.previous(),first);assert.equal(queue.next(),second);});
test('an explicit selection becomes history and is excluded from the remaining shuffle',()=>{const queue=createShuffledMusicQueue(5,()=>.9);const first=queue.next();queue.select(2);assert.equal(queue.previous(),first);assert.equal(queue.next(),2);assert.notEqual(queue.next(),2);});
