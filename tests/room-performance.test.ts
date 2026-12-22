import test from 'node:test';
import assert from 'node:assert/strict';
import {createRefreshQueue,teardownPolicy} from '../lib/room-performance.ts';
test('chat, requests, applause and snapshots never wait on global media cleanup',()=>{for(const name of ['chat','request_create','request_update','applause','snapshot'])assert.deepEqual(teardownPolicy(name),{before:false,after:false});});
test('matching retains cleanup before entry and closing retains cleanup after commit',()=>{assert.equal(teardownPolicy('queue_join').before,true);assert.equal(teardownPolicy('session_join').before,true);for(const name of ['session_end','report','block','admin_restrict','admin_launch','guardian_consent'])assert.equal(teardownPolicy(name).after,true);});
test('overlapping refreshes serialize and get a trailing fresh snapshot',async()=>{let release!:()=>void;let calls=0,active=0,max=0;const q=createRefreshQueue(async()=>{calls++;max=Math.max(max,++active);if(calls===1)await new Promise<void>(r=>release=r);active--;return calls;});const first=q();const second=q();release();assert.equal(await first,2);assert.equal(await second,2);assert.equal(max,1);assert.equal(calls,2);});
test('refresh queue recovers after network failure',async()=>{let calls=0;const q=createRefreshQueue(async()=>{if(++calls===1)throw Error('offline');return calls;});await assert.rejects(q(),/offline/);assert.equal(await q(),2);});
