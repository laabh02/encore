import test from 'node:test';
import assert from 'node:assert/strict';
import {createMediaLease} from '../lib/media-lease.ts';
test('late permission result is stopped after leaving a screen',async()=>{
 const lease=createMediaLease();let stopped=0;
 const stream={getTracks:()=>[{stop:()=>stopped++}]} as unknown as MediaStream;
 const ticket=lease.begin();let resolve!:(s:MediaStream)=>void;
 const permission=new Promise<MediaStream>(done=>{resolve=done;});
 const result=permission.then(s=>lease.adopt(s,ticket));
 lease.invalidate();resolve(stream);
 assert.equal(await result,false);assert.equal(stopped,1);
});
test('a newer capture request invalidates an older permission prompt',()=>{
 const lease=createMediaLease();const old=lease.begin();const current=lease.begin();let stopped=0;
 const stream={getTracks:()=>[{stop:()=>stopped++}]} as unknown as MediaStream;
 assert.equal(lease.adopt(stream,old),false);
 assert.equal(lease.adopt(stream,current),true);assert.equal(stopped,1);
});
