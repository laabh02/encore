import test from 'node:test';import assert from 'node:assert/strict';import {normalizeUsername} from '../lib/username.ts';
test('handles normalize case and an optional @ prefix',()=>assert.equal(normalizeUsername(' @Guitar_123 '),'guitar_123'));
test('handles reject ambiguous characters, invalid lengths and reserved identities',()=>{for(const value of ['a','a'.repeat(21),'1musician','my name','user.name','user/name','@@user','support','ADMIN','संगीत'])assert.throws(()=>normalizeUsername(value));});
