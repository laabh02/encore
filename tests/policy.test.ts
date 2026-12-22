import test from 'node:test';
import assert from 'node:assert/strict';
import { eligibility, compatible, musicCapture, canTransitionRequest } from '../lib/policy.ts';

const ready = { cohort: '18+', verified: true, consent: true, restricted: false, recheckAt: '2030-01-01', country: 'IN' };
test('unverified, restricted, underage, expired and invalid-region accounts fail closed', () => {
  for (const patch of [{verified:false},{restricted:true},{cohort:null},{recheckAt:'2020-01-01'},{country:'XX'}]) {
    assert.equal(eligibility({...ready,...patch}, true).allowed, false);
  }
  assert.equal(eligibility(ready,true).allowed,true);
});
test('teen access requires consent and current moderation coverage', () => {
  const teen = {...ready,cohort:'13-15'};
  assert.equal(eligibility(teen,false).allowed,false);
  assert.equal(eligibility({...teen,consent:false},true).allowed,false);
  assert.equal(eligibility(teen,true).allowed,true);
});
test('matching never relaxes cohort, opposite role, language or blocks', () => {
  const a = {id:'a',role:'musician',cohort:'13-15',languages:['Hindi'],genres:['Indie'],instruments:['Guitar'],broad:false};
  const b = {...a,id:'b',role:'listener'};
  assert.equal(compatible(a,b,[]),true);
  assert.equal(compatible(a,{...b,cohort:'16-17'},[]),false);
  assert.equal(compatible(a,{...b,role:'musician'},[]),false);
  assert.equal(compatible(a,{...b,languages:['English']},[]),false);
  assert.equal(compatible({...a,broad:true},b,[['b','a']]),false);
  assert.equal(compatible(a,{...b,genres:['Jazz']},[]),false);
  assert.equal(compatible({...a,broad:true},{...b,genres:['Jazz']},[]),true);
});
test('music capture preserves instruments and retains optional echo protection', () => {
  assert.deepEqual(musicCapture(true,true),{echoCancellation:true,noiseSuppression:false,autoGainControl:false});
  assert.equal(musicCapture(false,true).noiseSuppression,true);
  assert.equal(musicCapture(true,false).echoCancellation,false);
});
test('request state machine rejects listener changes and invalid transitions', () => {
  assert.equal(canTransitionRequest('pending','accepted','musician'),true);
  assert.equal(canTransitionRequest('accepted','completed','musician'),true);
  assert.equal(canTransitionRequest('pending','completed','musician'),false);
  assert.equal(canTransitionRequest('pending','accepted','listener'),false);
  assert.equal(canTransitionRequest('completed','accepted','musician'),false);
});
