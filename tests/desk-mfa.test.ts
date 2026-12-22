import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDeskMfa} from '../lib/desk-mfa.ts';
const pending={id:'pending',status:'unverified',factor_type:'totp',friendly_name:'Encore community desk'};
function fixture(factors:typeof pending[]){const events:string[]=[];return {events,api:{list:async()=>factors,remove:async(id:string)=>{events.push('remove:'+id);},enroll:async()=>{events.push('enroll');return {id:'new',qr:'fixture-qr'};}}};}
test('unfinished enrollment resumes without duplicate enrollment',async()=>{const f=fixture([pending]);assert.deepEqual(await prepareDeskMfa(f.api),{id:'pending',qr:'',pending:true});assert.deepEqual(f.events,[]);});
test('verified authenticator is preserved even when restart was requested',async()=>{const f=fixture([pending,{...pending,id:'verified',status:'verified'}]);assert.deepEqual(await prepareDeskMfa(f.api,true),{id:'verified',qr:'',pending:false});assert.deepEqual(f.events,[]);});
test('explicit restart replaces only the unfinished desk authenticator',async()=>{const f=fixture([pending,{...pending,id:'other',friendly_name:'Other app'}]);assert.deepEqual(await prepareDeskMfa(f.api,true),{id:'new',qr:'fixture-qr',pending:true});assert.deepEqual(f.events,['remove:pending','enroll']);});
test('failed removal prevents replacement enrollment',async()=>{const f=fixture([pending]);f.api.remove=async()=>{throw Error('Removal failed');};await assert.rejects(prepareDeskMfa(f.api,true),/Removal failed/);assert.deepEqual(f.events,[]);});
test('failed listing never enrolls another factor',async()=>{const f=fixture([]);f.api.list=async()=>{throw Error('Listing failed');};await assert.rejects(prepareDeskMfa(f.api),/Listing failed/);assert.deepEqual(f.events,[]);});
test('new setup enrolls when only unrelated unfinished factors exist',async()=>{const f=fixture([{...pending,friendly_name:'Other app'}]);assert.equal((await prepareDeskMfa(f.api)).qr,'fixture-qr');assert.deepEqual(f.events,['enroll']);});
