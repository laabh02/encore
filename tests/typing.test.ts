import test from 'node:test';
import assert from 'node:assert/strict';
import {createTypingAudioController,typingGlyphs} from '../lib/typing.ts';

function audio(){return {paused:true,currentTime:3,plays:0,pauses:0,async play(){this.paused=false;this.plays++;},pause(){this.paused=true;this.pauses++;}};}
test('heading sound loops once across overlapping headings and stops only after the last finishes',async()=>{
  const sound=audio();const typing=createTypingAudioController(sound);
  typing.setTyping('first',true);typing.setTyping('second',true);await Promise.resolve();
  assert.equal(sound.plays,1);assert.equal(sound.paused,false);
  typing.setTyping('first',false);assert.equal(sound.paused,false);
  typing.setTyping('second',false);assert.equal(sound.paused,true);assert.equal(sound.currentTime,0);
});
test('muting or entering a call stops typing sound and finished headings never restart it',async()=>{
  const sound=audio();const typing=createTypingAudioController(sound);
  typing.setTyping('heading',true);await Promise.resolve();typing.setEnabled(false);assert.equal(sound.paused,true);
  typing.setTyping('heading',false);typing.setEnabled(true);assert.equal(sound.plays,1);assert.equal(sound.paused,true);
});
test('a heading that is still typing resumes safely after a temporary pause',async()=>{
  const sound=audio();const typing=createTypingAudioController(sound);
  typing.setTyping('heading',true);await Promise.resolve();typing.setEnabled(false);typing.setEnabled(true);await Promise.resolve();
  assert.equal(sound.plays,2);assert.equal(sound.paused,false);typing.dispose();assert.equal(sound.paused,true);
});
test('a late play completion cannot sound after the heading finishes',async()=>{
  let resolve!:()=>void;const sound={paused:true,currentTime:0,play(){return new Promise<void>(r=>resolve=()=>{this.paused=false;r();});},pause(){this.paused=true;}};
  const typing=createTypingAudioController(sound);typing.setTyping('heading',true);typing.setTyping('heading',false);resolve();await Promise.resolve();await Promise.resolve();assert.equal(sound.paused,true);
});
test('typewriter reveals complete visible characters, including combined accents and emoji',()=>{
  assert.deepEqual(typingGlyphs('A e\u0301 🎵'),['A',' ','e\u0301',' ','🎵']);
});
