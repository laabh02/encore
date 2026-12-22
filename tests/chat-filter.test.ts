import test from 'node:test';import assert from 'node:assert/strict';import {maskExplicitWords} from '../lib/chat-filter.ts';
test('chat word preference masks common explicit words case-insensitively and preserves punctuation',()=>{assert.equal(maskExplicitWords('SHIT! Fucking rude.',true),'••••! ••••••• rude.');});
test('chat filtering does not damage music words or change raw text when disabled',()=>{assert.equal(maskExplicitWords('classical bass Scunthorpe',true),'classical bass Scunthorpe');assert.equal(maskExplicitWords('shit',false),'shit');});
