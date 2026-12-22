import test from 'node:test';
import assert from 'node:assert/strict';
import {startGoogleSignIn,googleReturnError} from '../lib/google-sign-in.ts';

function fixture(){
 const events:string[]=[];const saved=new Map<string,string>();
 const deps={storage:{setItem:(k:string,v:string)=>{events.push('save');saved.set(k,v);},removeItem:(k:string)=>{events.push('clear');saved.delete(k);}},validateInvite:async(email:string,code:string)=>{events.push(`validate:${email}:${code}`);},signIn:async(options:unknown)=>{events.push('google');return {error:null as Error|null};}};
 return {events,saved,deps};
}
const input={existing:false,email:' TEST@Example.com ',code:' invite-code ',name:'Listener',origin:'https://encore.example'};
test('unique handle and display name survive the Google round trip separately',async()=>{const f=fixture();await startGoogleSignIn({...input,username:'guitar_one'},f.deps);assert.deepEqual(JSON.parse(f.saved.get('encore-invite')!),{code:'invite-code',display_name:'Listener',username:'guitar_one'});});
test('invitation is checked and retained before Google redirect',async()=>{
 const f=fixture();let options:unknown;f.deps.signIn=async o=>{options=o;f.events.push('google');return {error:null};};
 await startGoogleSignIn(input,f.deps);
 assert.deepEqual(f.events,['validate:test@example.com:invite-code','save','google']);
 assert.deepEqual(JSON.parse(f.saved.get('encore-invite')!),{code:'invite-code',display_name:'Listener'});
 assert.deepEqual(options,{provider:'google',options:{redirectTo:input.origin,queryParams:{prompt:'select_account',login_hint:'test@example.com'}}});
});
test('invalid invitation never starts Google sign-in',async()=>{
 const f=fixture();f.deps.validateInvite=async()=>{throw Error('Invalid invitation');};
 await assert.rejects(startGoogleSignIn(input,f.deps),/Invalid invitation/);assert.deepEqual(f.events,[]);
});
test('returning member clears stale invitation without prevalidation',async()=>{
 const f=fixture();f.saved.set('encore-invite','stale');await startGoogleSignIn({...input,existing:true,email:''},f.deps);
 assert.deepEqual(f.events,['clear','google']);assert.equal(f.saved.size,0);
});
test('provider errors are surfaced and pending invitation is cleared',async()=>{
 const f=fixture();f.deps.signIn=async()=>({error:Error('Provider unavailable')});
 await assert.rejects(startGoogleSignIn(input,f.deps),/Provider unavailable/);assert.equal(f.saved.size,0);
});
test('Google cancellation returns an actionable error without exposing URL data',()=>{
 assert.match(googleReturnError('#error=access_denied&error_description=private-data','')!,/cancelled/);
 assert.match(googleReturnError('','?error=server_error')!,/try again/i);
 assert.equal(googleReturnError('#access_token=secret',''),null);
});
