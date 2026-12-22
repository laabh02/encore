import test from 'node:test';import assert from 'node:assert/strict';import {normalizeRoomCode,displayRoomCode} from '../lib/private-room-code.ts';
test('private codes accept pasted spaces/hyphens and normalize case',()=>{assert.equal(normalizeRoomCode(' ab12cd-34 ef56 '),'AB12CD34EF56');assert.equal(displayRoomCode('AB12CD34EF56'),'AB12CD-34EF56');});
test('private codes reject incomplete and unexpected characters',()=>{for(const code of ['', 'AB12', 'AB12CD34EF5Z','AB12CD34EF560','<script>'])assert.throws(()=>normalizeRoomCode(code));});
