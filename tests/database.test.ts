import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004'];
async function database(){
 const db=new PGlite();
 await db.exec(`create schema auth; create role authenticated; create role anon; create role service_role; create table auth.users(id uuid primary key,email text); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;`);
 await db.exec(await readFile(new URL('../supabase/migrations/001_encore.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/migrations/003_delivery_receipts.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/migrations/004_unique_usernames.sql',import.meta.url),'utf8'));
 for(let i=0;i<ids.length;i++){
  await db.query(`insert into auth.users values($1,$2);`,[ids[i],`user${i}@example.test`]);
  await db.query(`insert into public.profiles(id,display_name) values($1,$2)`,[ids[i],`User ${i}`]);
  await db.query(`insert into public.eligibility(user_id,cohort,verified_until,country) values($1,$2,now()+interval '1 year','IN')`,[ids[i],i===2?'13-15':'18+']);
 }
 await db.query(`update public.launch_settings set privacy_ready=true, rights_ready=true, guardian_process_ready=true where id=1`);
 return db;
}
async function act(db:PGlite,user:string,action:string,payload:object={}){
 await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[user]);
 const r=await db.query<{result:any}>(`select public.encore_action($1,$2::jsonb) as result`,[action,JSON.stringify(payload)]);
 return r.rows[0].result;
}
test('database matching is atomic, role-aware, cohort-isolated and idempotent',async()=>{
 const db=await database();
 try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi'],genres:['Indie'],instruments:['Guitar']});
  const result=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi'],genres:['Indie'],instruments:[]});
  assert.ok(result.session_id);
  await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  assert.equal((await db.query(`select * from public.sessions where ended_at is null`)).rows.length,1);
  await assert.rejects(()=>act(db,ids[2],'queue_join',{role:'listener',languages:['Hindi']}),/guardian|eligible|approval|moderator/i);
  await assert.rejects(()=>act(db,ids[3],'session_join',{session_id:result.session_id}),/session|member/i);
 }finally{await db.close();}
});
test('block ends the session and prevents future matching; request transitions enforce roles',async()=>{
 const db=await database();
 try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  await act(db,ids[1],'request_create',{session_id,title:'An original song',artist:'You'});
  await assert.rejects(()=>act(db,ids[1],'request_update',{session_id,status:'accepted'}),/musician/i);
  await assert.rejects(()=>act(db,ids[0],'request_update',{session_id,status:'completed'}),/transition/i);
  await act(db,ids[0],'request_update',{session_id,status:'accepted'});
  await act(db,ids[0],'request_update',{session_id,status:'completed'});
  await act(db,ids[1],'block',{session_id,reason:'harassment'});
  assert.equal((await db.query(`select * from public.sessions where ended_at is null`)).rows.length,0);
  await assert.rejects(()=>act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']}),/still closing/i);
  await db.query(`update public.media_teardown set completed_at=now()`);
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  const next=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  assert.equal(next.session_id,undefined);
 }finally{await db.close();}
});
test('expired verification terminates active sessions and queues a media teardown',async()=>{
 const db=await database();
 try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['English']});
  await act(db,ids[1],'queue_join',{role:'listener',languages:['English']});
  await db.query(`update public.eligibility set verified_until=now()-interval '1 second' where user_id=$1`,[ids[0]]);
  await db.query(`select public.encore_sweep()`);
  assert.equal((await db.query(`select * from public.sessions where ended_at is null`)).rows.length,0);
  assert.equal((await db.query(`select * from public.media_teardown where completed_at is null`)).rows.length,1);
 }finally{await db.close();}
});
test('RLS prevents an authenticated user from reading other cohorts or changing eligibility',async()=>{
 const db=await database();
 try{
  await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[ids[0]]);
  await db.exec(`set role authenticated`);
  const visible=await db.query(`select id from public.profiles`);
  assert.equal(visible.rows.some((r:any)=>r.id===ids[2]),false);
  await assert.rejects(()=>db.query(`update public.eligibility set cohort='18+' where user_id=$1`,[ids[2]]),/permission denied/i);
  await db.exec(`reset role`);
 }finally{await db.close();}
});
test('guardian withdrawal ends a teen session and invalidates future access',async()=>{
 const db=await database();try{
  await db.query(`insert into public.moderators(user_id,on_duty,heartbeat_at) values($1,true,now())`,[ids[0]]);
  await db.query(`update public.eligibility set cohort='13-15' where user_id=$1`,[ids[3]]);
  for(const teen of [ids[2],ids[3]]){
   const i=ids.indexOf(teen);await db.query(`insert into public.guardian_consents(guardian_id,teen_email,granted,verified) values($1,$2,true,true)`,[ids[0],`user${i}@example.test`]);
  }
  await act(db,ids[2],'queue_join',{role:'musician',languages:['Hindi']});
  const match=await act(db,ids[3],'queue_join',{role:'listener',languages:['Hindi']});assert.ok(match.session_id);
  await act(db,ids[0],'guardian_consent',{teen_email:'user2@example.test',granted:false});
  assert.equal((await db.query(`select * from public.sessions where ended_at is null`)).rows.length,0);
  await assert.rejects(()=>act(db,ids[2],'session_join',{session_id:match.session_id}),/eligible/i);
 }finally{await db.close();}
});
test('moderator expiry closes youth sessions and age transitions remove prior follows',async()=>{
 const db=await database();try{
  await db.query(`insert into public.moderators(user_id,on_duty,heartbeat_at) values($1,true,now())`,[ids[0]]);
  await db.query(`update public.eligibility set cohort='13-15' where user_id=$1`,[ids[3]]);
  for(const teen of [ids[2],ids[3]])await db.query(`insert into public.guardian_consents(guardian_id,teen_email,granted,verified) values($1,$2,true,true)`,[ids[0],`user${ids.indexOf(teen)}@example.test`]);
  await act(db,ids[2],'queue_join',{role:'musician',languages:['Hindi']});
  await act(db,ids[3],'queue_join',{role:'listener',languages:['Hindi']});
  await act(db,ids[3],'follow',{musician_id:ids[2],following:true});
  await db.query(`update public.moderators set heartbeat_at=now()-interval '1 minute'`);
  await db.query(`select public.encore_sweep()`);
  assert.equal((await db.query(`select * from public.sessions where ended_at is null`)).rows.length,0);
  assert.equal((await db.query(`select * from public.follows`)).rows.length,1,'Going off duty must not erase follows');
  await db.query(`update public.eligibility set cohort='16-17' where user_id=$1`,[ids[2]]);
  await db.query(`select public.encore_sweep()`);
  assert.equal((await db.query(`select * from public.follows`)).rows.length,0);
 }finally{await db.close();}
});
test('invitation signup hook denies uninvited and unapproved teen accounts',async()=>{
 const db=await database();try{
  const denied=await db.query<{result:any}>(`select public.encore_before_user_created($1::jsonb) result`,[JSON.stringify({user:{email:'unknown@example.test'}})]);assert.equal(denied.rows[0].result.error.http_code,403);
  await db.query(`insert into public.invitations(email,token_hash,cohort) values('teen@example.test','test-code','13-15')`);
  const teen=await db.query<{result:any}>(`select public.encore_before_user_created($1::jsonb) result`,[JSON.stringify({user:{email:'teen@example.test'}})]);assert.equal(teen.rows[0].result.error.http_code,403);
 }finally{await db.close();}
});
test('reverification into a new age cohort ends the active room',async()=>{
 const db=await database();try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  const match=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  await db.query(`update public.eligibility set cohort='16-17' where user_id in($1,$2)`,[ids[0],ids[1]]);
  // Verify both new teen identities/consent so individual eligibility is still true.
  await db.query(`update public.eligibility set cohort='18+' where user_id=$1`,[ids[3]]);
  await db.query(`insert into public.moderators(user_id,on_duty,heartbeat_at) values($1,true,now())`,[ids[3]]);
  for(const id of [ids[0],ids[1]])await db.query(`insert into public.guardian_consents(guardian_id,teen_email,granted,verified) values($1,$2,true,true)`,[ids[3],`user${ids.indexOf(id)}@example.test`]);
  await db.query(`select public.encore_sweep()`);
  assert.equal((await db.query(`select * from public.sessions where ended_at is null`)).rows.length,0);
  assert.equal((await db.query(`select * from public.media_teardown where session_id=$1`,[match.session_id])).rows.length,1);
 }finally{await db.close();}
});

// All identities and JWT claims below belong only to isolated embedded PostgreSQL.
test('broadening waits 30 seconds and never relaxes the shared language',async()=>{
 const db=await database();try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi'],genres:['Acoustic'],instruments:['Guitar']});
  const waiting=await act(db,ids[1],'queue_join',{role:'listener',languages:['English'],genres:['Rock'],instruments:['Piano']});
  assert.equal(waiting.waiting,true);
  await assert.rejects(()=>act(db,ids[1],'queue_join',{role:'listener',languages:['English'],broad:true}),/30 seconds/);
  await db.query(`update public.queue_entries set joined_at=now()-interval '31 seconds' where user_id=$1`,[ids[1]]);
  const broadened=await act(db,ids[1],'queue_join',{role:'listener',languages:['English'],broad:true});
  assert.equal(broadened.waiting,true,'Hindi-only musician must stay unmatched');
  const match=await act(db,ids[3],'queue_join',{role:'musician',languages:['English'],genres:['Jazz'],instruments:['Flute']});
  assert.ok(match.session_id,'Only genre and instrument preferences may broaden');
  const session=await db.query<{musician_id:string;listener_id:string}>(`select musician_id,listener_id from public.sessions where id=$1`,[match.session_id]);
  assert.equal(session.rows[0].musician_id,ids[3]);assert.equal(session.rows[0].listener_id,ids[1]);
 }finally{await db.close();}
});
test('stale queue entries cannot receive a new match',async()=>{
 const db=await database();try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  await db.query(`update public.queue_entries set heartbeat_at=now()-interval '61 seconds' where user_id=$1`,[ids[0]]);
  const result=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  assert.equal(result.waiting,true);assert.equal(result.session_id,undefined);
  assert.equal((await db.query(`select * from public.queue_entries where user_id=$1`,[ids[0]])).rows.length,0);
 }finally{await db.close();}
});
test('one active request is enforced and a declined request retains its alternative',async()=>{
 const db=await database();try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  await act(db,ids[1],'request_create',{session_id,title:'Original one'});
  await assert.rejects(()=>act(db,ids[1],'request_create',{session_id,title:'Original two'}),/unique|duplicate/i);
  await act(db,ids[0],'request_update',{session_id,status:'declined',suggestion:'An original instrumental'});
  await act(db,ids[1],'request_create',{session_id,title:'Original instrumental'});
  const requests=await db.query<{status:string;suggestion:string|null}>(`select status,suggestion from public.song_requests where session_id=$1 order by created_at`,[session_id]);
  assert.equal(requests.rows.length,2);assert.equal(requests.rows[0].status,'declined');
  assert.equal(requests.rows[0].suggestion,'An original instrumental');assert.equal(requests.rows[1].status,'pending');
 }finally{await db.close();}
});
test('chat rejects outsiders and rate-limits the sixteenth message',async()=>{
 const db=await database();try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  await assert.rejects(()=>act(db,ids[3],'chat',{session_id,body:'Unauthorized message'}),/membership/i);
  for(let i=0;i<15;i++)await act(db,ids[1],'chat',{session_id,body:'Kind message '+i});
  await assert.rejects(()=>act(db,ids[1],'chat',{session_id,body:'Too soon'}),/slow down/i);
  assert.equal((await db.query(`select * from public.messages where session_id=$1`,[session_id])).rows.length,15);
 }finally{await db.close();}
});
test('moderator actions require both an allowlist entry and two-factor verification',async()=>{
 const db=await database();try{
  await db.query(`select set_config('request.jwt.claims','{"aal":"aal2"}',false)`);
  await assert.rejects(()=>act(db,ids[0],'admin_launch',{privacy_ready:false,rights_ready:false}),/Moderator access/);
  await db.query(`insert into public.moderators(user_id) values($1)`,[ids[0]]);
  await db.query(`select set_config('request.jwt.claims','{"aal":"aal1"}',false)`);
  await assert.rejects(()=>act(db,ids[0],'admin_launch',{privacy_ready:false,rights_ready:false}),/two-factor/);
  const settings=await db.query<{privacy_ready:boolean;rights_ready:boolean}>(`select privacy_ready,rights_ready from public.launch_settings`);
  assert.equal(settings.rows[0].privacy_ready,true);assert.equal(settings.rows[0].rights_ready,true);
  await db.query(`select set_config('request.jwt.claims','{"aal":"aal2"}',false)`);
  await act(db,ids[0],'admin_launch',{privacy_ready:false,rights_ready:false});
  assert.equal((await db.query<{privacy_ready:boolean}>(`select privacy_ready from public.launch_settings`)).rows[0].privacy_ready,false);
 }finally{await db.close();}
});
test('a moderator restriction ends the active room and removes unavailable follows',async()=>{
 const db=await database();try{
  await db.query(`insert into public.moderators(user_id) values($1)`,[ids[3]]);
  await db.query(`select set_config('request.jwt.claims','{"aal":"aal2"}',false)`);
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  await act(db,ids[1],'follow',{musician_id:ids[0],following:true});
  await act(db,ids[3],'admin_restrict',{user_id:ids[0]});
  assert.equal((await db.query(`select * from public.sessions where ended_at is null`)).rows.length,0);
  assert.equal((await db.query(`select * from public.media_teardown where session_id=$1 and completed_at is null`,[session_id])).rows.length,1);
  assert.equal((await db.query(`select * from public.follows`)).rows.length,0);
  await assert.rejects(()=>act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']}),/not eligible/i);
 }finally{await db.close();}
});
test('ordinary chat expires while recent report-linked evidence is retained',async()=>{
 const db=await database();try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  await db.query(`insert into public.messages(session_id,sender_id,body,created_at) values($1,$2,'Expired ordinary message',now()-interval '25 hours')`,[session_id,ids[1]]);
  await db.query(`select public.encore_sweep()`);
  assert.equal((await db.query(`select * from public.messages`)).rows.length,0);
  await act(db,ids[1],'report',{session_id,reason:'Test incident'});
  await db.query(`insert into public.messages(session_id,sender_id,body,created_at) values($1,$2,'Retained evidence',now()-interval '25 hours'),($1,$2,'Retention expired',now()-interval '181 days')`,[session_id,ids[1]]);
  await db.query(`select public.encore_sweep()`);
  const messages=await db.query<{body:string}>(`select body from public.messages`);
  assert.deepEqual(messages.rows.map(row=>row.body),['Retained evidence']);
 }finally{await db.close();}
});
test('ended rooms cannot be rejoined and appreciation is idempotent',async()=>{
 const db=await database();try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});
  const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  await assert.rejects(()=>act(db,ids[0],'applause',{session_id}),/listener/i);
  await act(db,ids[1],'session_end',{session_id});
  await assert.rejects(()=>act(db,ids[1],'session_join',{session_id}),/active session membership/i);
  await act(db,ids[1],'applause',{session_id});await act(db,ids[1],'applause',{session_id});
  assert.equal((await db.query(`select * from public.applause where session_id=$1`,[session_id])).rows.length,1);
 }finally{await db.close();}
});

test('delivery requires recipient acknowledgement, preserves membership, and deduplicates retries',async()=>{
 const db=await database();try{
  await act(db,ids[0],'queue_join',{role:'musician',languages:['Hindi']});const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['Hindi']});
  const event='00000000-0000-4000-9000-000000000001';const payload={session_id,body:'Receipt test',client_event_id:event};
  await act(db,ids[1],'chat',payload);await act(db,ids[1],'chat',payload);
  assert.equal((await db.query('select * from messages')).rows.length,1);
  assert.deepEqual((await act(db,ids[1],'snapshot')).receipts_delivered,[]);
  await act(db,ids[3],'ack_events',{ids:[event]});assert.deepEqual((await act(db,ids[1],'snapshot')).receipts_delivered,[]);
  const received=await act(db,ids[0],'snapshot');assert.ok(received.receipts_in.includes(event));assert.equal(received.messages[0].body,'Receipt test');
  await act(db,ids[0],'ack_events',{ids:received.receipts_in});assert.ok((await act(db,ids[1],'snapshot')).receipts_delivered.includes(event));
  await assert.rejects(act(db,ids[3],'chat',{...payload,client_event_id:'00000000-0000-4000-9000-000000000002'}),/session|member/i);
  await db.exec('set role authenticated');await assert.rejects(db.query("select public.encore_action_core('snapshot','{}')"),/permission/i);
 }finally{await db.close();}
});

test('unique handles normalize case, reject duplicates and keep profile updates atomic',async()=>{
 const db=await database();try{
  await act(db,ids[0],'profile_save',{display_name:'One',username:'@Guitar_One'});
  await assert.rejects(act(db,ids[1],'profile_save',{display_name:'Changed',username:'GUITAR_ONE'}),/taken/);
  const profile=(await db.query<{display_name:string;username:string|null}>('select display_name,username from profiles where id=$1',[ids[1]])).rows[0];assert.equal(profile.display_name,'User 1');assert.equal(profile.username,null);
  for(const username of ['admin','two words','x','1name'])await assert.rejects(act(db,ids[1],'profile_save',{display_name:'Two',username}),/valid username/);
  await act(db,ids[1],'profile_save',{display_name:'Two',username:'another_name',user_id:ids[0]});
  assert.equal((await db.query<{username:string}>('select username from profiles where id=$1',[ids[0]])).rows[0].username,'guitar_one');
  await db.exec('set role authenticated');await assert.rejects(db.query("select public.encore_action_receipts('snapshot','{}')"),/permission/);
 }finally{await db.close();}
});
