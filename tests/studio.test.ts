import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultStudioSettings,readStudioSettings,writeStudioSettings,ambientMayPlay,createAmbientController} from '../lib/studio.ts';

test('sound settings default safely when storage is missing, corrupt or unavailable',()=>{
  assert.deepEqual(readStudioSettings(null),defaultStudioSettings);
  assert.deepEqual(readStudioSettings({getItem:()=>'{broken'}),defaultStudioSettings);
  assert.deepEqual(readStudioSettings({getItem:()=>{throw Error('blocked');}}),defaultStudioSettings);
});
test('stored mute and comfort choices survive reload without trusting arbitrary values',()=>{
  const saved={music:false,effects:false,reducedMotion:true,volume:.2};
  assert.deepEqual(readStudioSettings({getItem:()=>JSON.stringify(saved)}),saved);
  assert.deepEqual(readStudioSettings({getItem:()=>JSON.stringify({music:'yes',effects:4,reducedMotion:'false',volume:90})}),defaultStudioSettings);
});
test('saving settings works with unavailable storage',()=>{
  assert.doesNotThrow(()=>writeStudioSettings({setItem:()=>{throw Error('blocked');}},defaultStudioSettings));
});
test('a call, ended call, hidden tab or user mute always suppresses background music',()=>{
  const ready={settings:defaultStudioSettings,callActive:false,afterCall:false,visible:true};
  assert.equal(ambientMayPlay(ready),true);
  for(const override of [{callActive:true},{afterCall:true},{visible:false},{settings:{...defaultStudioSettings,music:false}}])assert.equal(ambientMayPlay({...ready,...override}),false);
});
test('stopping a pending browser play also pauses when that request later resolves',async()=>{
  let finish!:()=>void;let pauses=0;
  const controller=createAmbientController({play:()=>new Promise<void>(resolve=>finish=resolve),pause:()=>pauses++});
  const pending=controller.play();controller.stop();assert.equal(pauses,1);finish();assert.equal(await pending,false);assert.equal(pauses,2);
});
test('overlapping play attempts do not let an earlier completion pause the current music',async()=>{
  const resolves:Array<()=>void>=[];let pauses=0;
  const controller=createAmbientController({play:()=>new Promise<void>(resolve=>resolves.push(resolve)),pause:()=>pauses++});
  const first=controller.play();const second=controller.play();resolves[0]();resolves[1]();await Promise.all([first,second]);assert.equal(pauses,0);
});
