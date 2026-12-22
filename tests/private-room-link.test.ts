import test from 'node:test';
import assert from 'node:assert/strict';
import {privateRoomLink,readPrivateRoomFragment} from '../lib/private-room-code.ts';
test('shared private room links carry only a normalized fragment on the supplied origin',()=>{const link=privateRoomLink('https://encore.example/path?tracking=bad#old','ab12cd-34ef56');assert.equal(link,'https://encore.example/#room=AB12CD34EF56');assert.equal(new URL(link).search,'');assert.equal(readPrivateRoomFragment(new URL(link).hash),'AB12CD34EF56');});
test('private room fragments reject malformed, duplicate or unrelated content',()=>{for(const fragment of ['#other=AB12CD34EF56','#room=ABC','#room=AB12CD34EF56&room=AB12CD34EF56','#room=%3Cscript%3E'])assert.equal(readPrivateRoomFragment(fragment),null);});
