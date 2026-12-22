import test from 'node:test';
import assert from 'node:assert/strict';
import {audioReading,signalGuidance,audioPresets,createReplayGuard} from '../lib/audio-check.ts';
test('signal readings distinguish quiet input, normal speech and clipping',()=>{
 assert.equal(signalGuidance([audioReading(new Float32Array(256))]),'quiet');
 assert.equal(signalGuidance([audioReading(new Float32Array(256).fill(.12))]),'good');
 assert.equal(signalGuidance([audioReading(new Float32Array(256).fill(.99))]),'clipping');
 assert.equal(signalGuidance([]),'waiting');
});
test('an occasional quiet window does not erase a healthy sound check',()=>{
 assert.equal(signalGuidance([audioReading(new Float32Array(256)),audioReading(new Float32Array(256).fill(.1))]),'good');
});
test('presets preserve headphone requirement and safe speaker echo protection',()=>{
 assert.equal(audioPresets.speakers.echo,true);
 assert.equal(audioPresets.headphones.echo,false);
 assert.equal(audioPresets.interface.music,true);
});
test('clearing replay revokes its URL and invalidates late recorder completion',()=>{
 const revoked:string[]=[];const guard=createReplayGuard(url=>revoked.push(url));
 const old=guard.begin();assert.equal(guard.accept(old,'blob:one'),true);
 const next=guard.begin();assert.deepEqual(revoked,['blob:one']);
 assert.equal(guard.accept(old,'blob:late'),false);
 assert.equal(guard.accept(next,'blob:two'),true);guard.clear();
 assert.deepEqual(revoked,['blob:one','blob:late','blob:two']);
});
