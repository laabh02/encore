import test from 'node:test';
import assert from 'node:assert/strict';
import {onboardingName} from '../lib/onboarding.ts';
test('onboarding keeps a trimmed display name without treating it as an authentication credential',()=>{assert.equal(onboardingName('  संगीत lover  '),'संगीत lover');assert.equal(onboardingName('A'),'A');});
test('onboarding requires a nonempty name within the stored profile limit',()=>{for(const value of ['','   ','a'.repeat(61)])assert.throws(()=>onboardingName(value),/username/);});
