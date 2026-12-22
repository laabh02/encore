import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const ids=Array.from({length:5},(_,i)=>`00000000-0000-4000-8000-00000000000${i+1}`);
async function database(){
 const db=new PGlite();
 await db.exec(`create schema auth; create role authenticated; create role anon; create role service_role; create table auth.users(id uuid primary key,email text); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;`);
 for(const migration of ['001_encore','003_delivery_receipts','004_unique_usernames','005_experience']){
  await db.exec(await readFile(new URL(`../supabase/migrations/${migration}.sql`,import.meta.url),'utf8'));
 }
 for(let i=0;i<ids.length;i++){
  await db.query('insert into auth.users values($1,$2)',[ids[i],`member${i}@example.test`]);
  await db.query('insert into profiles(id) values($1)',[ids[i]]);
  await db.query("insert into eligibility(user_id,cohort,verified_until) values($1,$2,now()+interval '1 year')",[ids[i],i===2?'16-17':'18+']);
 }
 await db.exec('update launch_settings set privacy_ready=true,rights_ready=true,guardian_process_ready=true');return db;
}
async function act(db:PGlite,user:string,action:string,payload:object={},aal='aal1'){
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[user,JSON.stringify({aal})]);
 return (await db.query<{result:any}>('select encore_action($1,$2::jsonb) result',[action,JSON.stringify(payload)])).rows[0].result;
}
async function match(db:PGlite){await act(db,ids[0],'queue_join',{role:'musician',languages:['English']});return (await act(db,ids[1],'queue_join',{role:'listener',languages:['English']})).session_id as string;}
test('readiness enumerates unmet gates without changing identity or access',async()=>{const db=await database();try{
 const snap=await act(db,ids[2],'snapshot');assert.ok(snap.readiness.some((r:any)=>r.key==='guardian'&&!r.ready));assert.equal(snap.eligibility.allowed,false);
 await db.exec('update launch_settings set privacy_ready=false,rights_ready=false');const closed=await act(db,ids[0],'snapshot');assert.ok(closed.readiness.some((r:any)=>r.key==='privacy'&&!r.ready));assert.ok(closed.readiness.some((r:any)=>r.key==='rights'&&!r.ready));
}finally{await db.close();}});
test('musician settings are actor scoped, validate repertoire and enforce closed requests',async()=>{const db=await database();try{
 await act(db,ids[0],'musician_settings',{repertoire:[{title:'Original',artist:'Me'}],open_to_requests:false,user_id:ids[1]});
 assert.equal((await act(db,ids[1],'snapshot')).profile.open_to_requests,true);
 const sid=await match(db);await assert.rejects(act(db,ids[1],'request_create',{session_id:sid,title:'Please'}),/requests.*closed|not.*requests/i);
 await act(db,ids[0],'musician_settings',{repertoire:[],open_to_requests:true});await act(db,ids[1],'request_create',{session_id:sid,title:'Please'});
 await assert.rejects(act(db,ids[0],'musician_settings',{repertoire:Array(21).fill({title:'Too many',artist:''}),open_to_requests:true}),/repertoire/i);
 const stored=(await act(db,ids[0],'snapshot')).profile;assert.equal(stored.repertoire.length,0,'Rejected edits must keep the saved repertoire');assert.equal(stored.open_to_requests,true);
}finally{await db.close();}});
test('schedule reads and private RSVP are same-cohort and MFA organizer gated',async()=>{const db=await database();try{
 const input={title:'Original songs',cohort:'18+',starts_at:new Date(Date.now()+3600000).toISOString(),ends_at:new Date(Date.now()+7200000).toISOString()};
 await assert.rejects(act(db,ids[0],'admin_schedule',input,'aal2'),/Moderator/);await db.query('insert into moderators(user_id) values($1)',[ids[0]]);
 await assert.rejects(act(db,ids[0],'admin_schedule',input),/two-factor/);const {id}=await act(db,ids[0],'admin_schedule',input,'aal2');assert.ok(id);
 await db.query("insert into guardian_consents(guardian_id,teen_email,granted,verified) values($1,'member2@example.test',true,true)",[ids[0]]);await db.exec('update moderators set on_duty=true,heartbeat_at=now()');assert.equal((await act(db,ids[2],'snapshot')).eligibility.allowed,true);
 await act(db,ids[1],'schedule_rsvp',{schedule_id:id,going:true,user_id:ids[3]});const own=await act(db,ids[1],'snapshot');assert.equal(own.scheduled_sessions[0].going,true);assert.equal((await act(db,ids[3],'snapshot')).scheduled_sessions[0].going,false);
 assert.deepEqual((await act(db,ids[2],'snapshot')).scheduled_sessions,[]);await assert.rejects(act(db,ids[2],'schedule_rsvp',{schedule_id:id,going:true}),/cohort|eligible/i);
 await act(db,ids[0],'admin_schedule_cancel',{schedule_id:id},'aal2');await assert.rejects(act(db,ids[1],'schedule_rsvp',{schedule_id:id,going:true}),/cancelled|available/i);
}finally{await db.close();}});
test('feedback requires ended-call participation, is private and remains unique',async()=>{const db=await database();try{
 const sid=await match(db);const input={session_id:sid,sound:4,connection:3,note:'Helpful private feedback'};
 await assert.rejects(act(db,ids[1],'session_feedback',input),/ended/i);await act(db,ids[1],'session_end',{session_id:sid});await assert.rejects(act(db,ids[3],'session_feedback',input),/membership|particip/i);
 await act(db,ids[1],'session_feedback',input);await act(db,ids[1],'session_feedback',{...input,sound:5});
 assert.equal((await db.query('select * from session_feedback')).rows.length,1);assert.ok((await act(db,ids[1],'snapshot')).own_feedback_session_ids.includes(sid));assert.deepEqual((await act(db,ids[3],'snapshot')).own_feedback_session_ids,[]);
 await assert.rejects(act(db,ids[0],'session_feedback',{...input,note:'x'.repeat(501)}),/feedback|note|500/i);
 await db.exec('set role authenticated');await assert.rejects(db.query('select * from session_feedback'),/permission/i);await db.exec('reset role');
}finally{await db.close();}});
test('queue estimates require three measured connected same-cohort samples',async()=>{const db=await database();try{
 assert.equal((await act(db,ids[0],'snapshot')).wait_estimate,null);
 for(let i=0;i<3;i++){
  await act(db,ids[0],'queue_join',{role:'musician',languages:['English']});await db.query("update queue_entries set joined_at=now()-interval '40 seconds' where user_id=$1",[ids[0]]);
  const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['English']});await db.query('update sessions set connected_at=now() where id=$1',[session_id]);
  await act(db,ids[1],'session_end',{session_id});await db.exec('update media_teardown set completed_at=now()');
  if(i<2)assert.equal((await act(db,ids[0],'snapshot')).wait_estimate,null);
 }
 const estimate=(await act(db,ids[0],'snapshot')).wait_estimate;assert.equal(estimate.samples,3);assert.ok(estimate.lower_seconds>=39);assert.ok(estimate.upper_seconds>=estimate.lower_seconds);
 assert.equal((await act(db,ids[2],'snapshot')).wait_estimate,null);
 await db.exec("update sessions set connected_at=now()-interval '25 hours'");assert.equal((await act(db,ids[0],'snapshot')).wait_estimate,null,'Old matches must not produce a current estimate');
}finally{await db.close();}});
test('new feature writes deny anonymous access and raw tables deny authenticated access',async()=>{const db=await database();try{
 for(const action of ['musician_settings','schedule_rsvp','session_feedback','admin_schedule','admin_schedule_cancel','admin_observability','admin_budget_save'])await assert.rejects(act(db,'',action),/sign in/i);
 await db.exec('set role authenticated');
 for(const table of ['community_schedule','schedule_rsvps','session_feedback','queue_wait_samples','experience_budget','experience_health','experience_operations'])await assert.rejects(db.query(`select * from ${table}`),/permission/i);
 await assert.rejects(db.query("select encore_record_operation('queue_join',true)"),/permission/i);await db.exec('reset role');
}finally{await db.close();}});
test('unconnected matches do not become estimate samples; request receipt retry stays idempotent after switch closes',async()=>{const db=await database();try{
 const sid=await match(db);const event='00000000-0000-4000-9000-000000000001';const payload={session_id:sid,title:'A song',client_event_id:event};
 await act(db,ids[1],'request_create',payload);await act(db,ids[0],'musician_settings',{repertoire:[],open_to_requests:false});await act(db,ids[1],'request_create',payload);
 assert.equal((await db.query('select * from song_requests')).rows.length,1);await assert.rejects(act(db,ids[1],'request_create',{...payload,client_event_id:'00000000-0000-4000-9000-000000000002'}),/requests.*closed/i);
 assert.equal((await act(db,ids[0],'snapshot')).wait_estimate,null);assert.equal((await db.query('select * from queue_wait_samples')).rows.length,1);
}finally{await db.close();}});
test('identical chat bodies retain separate event identities and earlier retries cannot attach to later messages',async()=>{const db=await database();try{
 const sid=await match(db);const first='00000000-0000-4000-9000-000000000011';const second='00000000-0000-4000-9000-000000000012';const spoof='00000000-0000-4000-9000-000000000013';
 const payload={session_id:sid,body:'The same words',client_event_id:first,sender_id:ids[0]};
 await act(db,ids[1],'chat',payload);await act(db,ids[1],'chat',{...payload,client_event_id:second});await act(db,ids[1],'chat',payload);
 const snap=await act(db,ids[0],'snapshot');assert.equal(snap.messages.length,2);assert.deepEqual(snap.messages.map((m:any)=>m.client_event_id).sort(),[first,second]);assert.ok(snap.messages.every((m:any)=>m.sender_id===ids[1]));
 await assert.rejects(act(db,ids[0],'chat',{...payload,body:'Stolen event'}),/invalid event/i);
 await db.exec('begin');await db.query("select set_config('encore.client_event_id',$1,true)",[first]);await act(db,ids[1],'chat',{session_id:sid,body:'Another event',client_event_id:spoof});
 assert.equal((await db.query<{value:string}>("select current_setting('encore.client_event_id',true) value")).rows[0].value,'');
 await db.exec('commit');
 await db.query("select set_config('encore.client_event_id',$1,false)",[first]);await act(db,ids[1],'chat',{session_id:sid,body:'Without metadata',sender_id:ids[0]});
 const messages=(await act(db,ids[1],'snapshot')).messages;assert.equal(messages.find((m:any)=>m.body==='Without metadata').client_event_id,null);assert.equal(messages.find((m:any)=>m.client_event_id===spoof).sender_id,ids[1]);
 await db.exec('set role authenticated');await assert.rejects(db.query('update messages set client_event_id=$1 where client_event_id=$2',[second,first]),/permission/i);await db.exec('reset role');
}finally{await db.close();}});
test('health exposes actual aggregate usage only to MFA organizers; service heartbeat cannot be forged',async()=>{const db=await database();try{
 await db.query('insert into moderators(user_id) values($1)',[ids[0]]);await assert.rejects(act(db,ids[0],'admin_observability'),/two-factor/);await assert.rejects(act(db,ids[1],'admin_observability',{},'aal2'),/Moderator/);
 const sid=await match(db);await db.query("update sessions set connected_at=now()-interval '5 minutes',ended_at=now() where id=$1",[sid]);
 await act(db,ids[1],'session_feedback',{session_id:sid,sound:4,connection:3});await act(db,ids[0],'admin_budget_save',{database_bytes:500000000,connection_minutes:10000},'aal2');
 let health=await act(db,ids[0],'admin_observability',{},'aal2');assert.ok(health.usage.database_bytes>0);assert.ok(health.usage.connection_minutes>=9.9);assert.equal(health.feedback.count,1);assert.equal(health.feedback.sound_average,4);assert.equal(health.usage.provider_bandwidth_bytes,null);assert.equal(health.maintenance.last_success_at,null);
 await db.exec('set role authenticated');for(const name of ['encore_action_usernames','encore_action_receipts','encore_action_core'])await assert.rejects(db.query(`select ${name}('snapshot','{}')`),/permission/i);await assert.rejects(db.query("select encore_maintenance_heartbeat('ok')"),/permission/i);await db.exec('reset role; set role service_role');await db.query("select encore_maintenance_heartbeat('ok')");await db.query("select encore_record_operation('queue_join',true),encore_record_operation('queue_join',false)");await db.exec('reset role');
 health=await act(db,ids[0],'admin_observability',{},'aal2');assert.ok(health.maintenance.last_success_at);assert.equal(health.activity.queue_attempts_today,2);assert.equal(health.activity.queue_failures_today,1);
}finally{await db.close();}});
