import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {teardownPolicy} from '../lib/room-performance.ts';

const ids=Array.from({length:8},(_,i)=>`20000000-0000-4000-8000-00000000000${i+1}`);
async function database(){
 const db=new PGlite();
 await db.exec(`create schema auth; create role authenticated; create role anon; create role service_role; create table auth.users(id uuid primary key,email text); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;`);
 for(const migration of ['001_encore','003_delivery_receipts','004_unique_usernames','005_experience','006_public_signup','007_private_rooms']){
  await db.exec(await readFile(new URL(`../supabase/migrations/${migration}.sql`,import.meta.url),'utf8'));
 }
 await db.exec('update launch_settings set privacy_ready=true,rights_ready=true');
 for(let i=0;i<ids.length;i++){
  await db.query('insert into auth.users values($1,$2)',[ids[i],`private${i}@example.test`]);
  await db.query('insert into profiles(id,username) values($1,$2)',[ids[i],`private_${i}`]);
  await db.query("insert into eligibility(user_id,cohort,verified_until,access_source) values($1,'18+',now()+interval '1 year','self_declared')",[ids[i]]);
 }
 return db;
}
async function act(db:PGlite,index:number,action:string,payload:object={}){
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims','{\"aal\":\"aal1\"}',false)",[index<0?'':ids[index]]);
 return (await db.query<{result:any}>('select encore_action($1,$2::jsonb) result',[action,JSON.stringify(payload)])).rows[0].result;
}
async function create(db:PGlite,index=0,role='musician'){return act(db,index,'private_create',{role});}
async function count(db:PGlite,table:string){return (await db.query<{n:number}>(`select count(*)::int n from ${table}`)).rows[0].n;}

test('public pairing still reaches both snapshots after private creation, cancellation and polling',async()=>{const db=await database();try{
 await create(db,0,'musician');await act(db,0,'snapshot');await act(db,0,'private_cancel');
 assert.equal((await act(db,0,'queue_join',{role:'musician',languages:['English'],genres:['Indie'],instruments:['Guitar']})).waiting,true);
 for(let i=0;i<3;i++){const snapshot=await act(db,0,'snapshot');assert.equal(snapshot.queue.role,'musician');assert.equal(snapshot.private_room,null);}
 const result=await act(db,1,'queue_join',{role:'listener',languages:['English'],genres:['Indie'],instruments:['Guitar']});assert.ok(result.session_id);
 for(const actor of [0,1]){const snapshot=await act(db,actor,'snapshot');assert.equal(snapshot.session.id,result.session_id);assert.equal(snapshot.queue,null);assert.equal(snapshot.private_room,null);assert.ok((await act(db,actor,'session_join',{session_id:result.session_id})).room_name);}
 assert.equal(await count(db,'sessions'),1);
}finally{await db.close();}});

test('private host waits outside matchmaking and media; guest preview assigns the opposite role without membership',async()=>{const db=await database();try{
 const room=await create(db);assert.match(room.code,/^[A-F0-9]{12}$/);assert.equal(room.role,'musician');assert.ok(new Date(room.expires_at).getTime()>Date.now());
 assert.deepEqual(await create(db,0,'listener'),room,'Create retries preserve the original role and expiry');
 assert.equal(await count(db,'sessions'),0);assert.equal(await count(db,'queue_entries'),0);
 assert.deepEqual((await act(db,0,'snapshot')).private_room,room);assert.equal((await act(db,1,'snapshot')).private_room,null);
 assert.deepEqual(await act(db,1,'private_check',{code:room.code}),{role:'listener',expires_at:room.expires_at});assert.equal(await count(db,'sessions'),0);
 const guest=await act(db,1,'private_join',{code:room.code});assert.ok(guest.session_id);assert.equal(guest.role,'listener');
 const s=(await db.query<any>('select * from sessions')).rows[0];assert.equal(s.musician_id,ids[0]);assert.equal(s.listener_id,ids[1]);assert.equal(s.is_private,true);
 assert.deepEqual(await act(db,1,'private_join',{code:room.code}),guest);assert.ok((await act(db,2,'private_join',{code:room.code})).error);
 assert.equal((await act(db,0,'snapshot')).private_room,null);assert.equal((await act(db,1,'snapshot')).session.id,guest.session_id);assert.equal(await count(db,'queue_wait_samples'),0);
 await act(db,1,'session_end',{session_id:guest.session_id});assert.equal(await count(db,'media_teardown'),1);assert.ok((await act(db,1,'private_join',{code:room.code})).error);
}finally{await db.close();}});

test('code lookup is private, authenticated, generic on failure and enforces organizer MFA',async()=>{const db=await database();try{
 const room=await create(db,0,'listener');assert.equal((await act(db,1,'private_check',{code:room.code})).role,'musician');
 const invalid=await act(db,1,'private_join',{code:'AAAAAAAAAAAA'});assert.ok(invalid.error);assert.deepEqual(await act(db,0,'private_join',{code:room.code}),invalid);
 assert.deepEqual(await act(db,1,'private_check',{code:12}),invalid);assert.ok(!JSON.stringify(await act(db,1,'snapshot')).includes(room.code));
 await assert.rejects(act(db,-1,'private_create',{role:'musician'}),/sign in/i);
 await db.exec('set role anon');await assert.rejects(db.query("select encore_action('private_check','{}')"),/permission/i);await db.exec('reset role');
 await db.exec('set role authenticated');for(const table of ['private_rooms','private_room_attempts'])await assert.rejects(db.query(`select * from ${table}`),/permission/i);for(const fn of ['encore_action_public_signup','encore_action_experience','encore_sweep_public'])await assert.rejects(db.query(`select ${fn}(${fn==='encore_sweep_public'?'':"'snapshot','{}'"})`),/permission/i);await db.exec('reset role');
 await db.query('insert into moderators(user_id) values($1)',[ids[1]]);await assert.rejects(act(db,1,'admin_snapshot'),/two-factor/i);
}finally{await db.close();}});

test('waiting lobbies expire on fixed deadline or missing host heartbeat and cancel only for their owner',async()=>{const db=await database();try{
 const room=await create(db);await act(db,1,'private_cancel',{code:room.code,user_id:ids[0]});assert.equal((await act(db,0,'snapshot')).private_room.code,room.code);
 await db.query("update private_rooms set host_seen_at=now()-interval '80 seconds' where host_id=$1",[ids[0]]);await act(db,0,'snapshot');assert.ok((await act(db,1,'private_check',{code:room.code})).role);
 await db.query("update private_rooms set host_seen_at=now()-interval '91 seconds' where host_id=$1",[ids[0]]);assert.ok((await act(db,1,'private_join',{code:room.code})).error);assert.equal((await act(db,0,'snapshot')).private_room,null);
 const fresh=await create(db);assert.notEqual(fresh.code,room.code);await db.query("update private_rooms set expires_at=now()-interval '1 second' where code=$1",[fresh.code]);assert.equal((await act(db,0,'snapshot')).private_room,null);
 const last=await create(db);await act(db,0,'private_cancel');assert.ok((await act(db,1,'private_join',{code:last.code})).error);assert.equal((await act(db,0,'snapshot')).private_room,null);
}finally{await db.close();}});

test('failed guesses commit their throttle and cancelled creation records keep the creation limit',async()=>{const db=await database();try{
 const room=await create(db);for(let i=0;i<10;i++)assert.ok((await act(db,1,i%2?'private_check':'private_join',{code:'BAD'})).error);
 assert.equal(await count(db,'private_room_attempts'),10);assert.match((await act(db,1,'private_join',{code:room.code})).error,/wait|many|slow/i);assert.equal(await count(db,'private_room_attempts'),10);
 await db.exec("update private_room_attempts set created_at=now()-interval '11 minutes'");assert.ok((await act(db,1,'private_check',{code:room.code})).role);
 for(let i=0;i<5;i++){const x=await create(db,2);assert.ok(x.code);await act(db,2,'private_cancel');}assert.ok((await create(db,2)).error);assert.equal((await db.query('select * from private_rooms where host_id=$1',[ids[2]])).rows.length,5);
 await db.exec("update private_rooms set created_at=now()-interval '11 minutes' where host_id='20000000-0000-4000-8000-000000000003'");assert.ok((await create(db,2)).code);assert.ok(await count(db,'private_rooms')>=7);
}finally{await db.close();}});

test('public queue and private lobby states cannot overlap or silently match a waiting host',async()=>{const db=await database();try{
 const room=await create(db);await assert.rejects(act(db,0,'queue_join',{role:'musician',languages:['English']}),/private|cancel/i);
 await act(db,1,'queue_join',{role:'listener',languages:['English']});assert.equal(await count(db,'sessions'),0);assert.ok((await create(db,1)).error);assert.ok((await act(db,1,'private_join',{code:room.code})).error);
 await act(db,1,'queue_cancel');const other=await create(db,1);assert.ok((await act(db,1,'private_join',{code:room.code})).error);await act(db,1,'private_cancel');
 const results=await Promise.all([act(db,1,'private_join',{code:room.code}),act(db,1,'private_join',{code:room.code})]);assert.equal(results[0].session_id,results[1].session_id);assert.equal(await count(db,'sessions'),1);
 assert.ok((await create(db,0)).error);assert.ok((await act(db,2,'private_join',{code:other.code})).error);
}finally{await db.close();}});

test('private entry revalidates cohort, blocks, access, capacity and teardown for both participants',async()=>{const db=await database();try{
 const room=await create(db);const denied=async()=>{assert.ok((await act(db,1,'private_check',{code:room.code})).error);assert.ok((await act(db,1,'private_join',{code:room.code})).error);};
 await db.query("update eligibility set cohort='16-17' where user_id=$1",[ids[1]]);await denied();await db.query("update eligibility set cohort='18+' where user_id=$1",[ids[1]]);
 await db.query('insert into blocks(blocker_id,blocked_id) values($1,$2)',[ids[0],ids[1]]);await denied();await db.exec('delete from blocks');
 await db.query('update eligibility set restricted=true where user_id=$1',[ids[1]]);await denied();await db.query('update eligibility set restricted=false where user_id=$1',[ids[1]]);
 const another=await create(db,2);const session=await act(db,3,'private_join',{code:another.code});await db.exec('update launch_settings set capacity=1');await denied();await db.exec('update launch_settings set capacity=10');
 await act(db,3,'session_end',{session_id:session.session_id});await db.query('update media_teardown set participant_ids=array[$1::uuid,$2::uuid]',[ids[0],ids[1]]);
 // Teardown membership is determined by the actual session, not client-provided participant metadata.
 await db.query('update sessions set musician_id=$1,listener_id=$2 where id=$3',[ids[0],ids[3],session.session_id]);assert.ok((await create(db)).error);
 await db.exec("update private_room_attempts set created_at=now()-interval '11 minutes'");await denied();
 await db.query('update sessions set musician_id=$1,listener_id=$2 where id=$3',[ids[2],ids[1],session.session_id]);await denied();
 await db.exec('update media_teardown set completed_at=now()');assert.ok((await act(db,1,'private_join',{code:room.code})).session_id);
}finally{await db.close();}});

test('guest eligibility and a successful preview never bypass entry checks after access changes',async()=>{const db=await database();try{
 const room=await create(db);assert.equal((await act(db,1,'private_check',{code:room.code})).role,'listener');
 await db.query("update eligibility set country='US' where user_id=$1",[ids[1]]);assert.ok((await act(db,1,'private_join',{code:room.code})).error);
 await db.query("update eligibility set country='IN',verified_until=now()-interval '1 second' where user_id=$1",[ids[1]]);assert.ok((await act(db,1,'private_join',{code:room.code})).error);
 await db.query("update eligibility set verified_until=now()+interval '1 year' where user_id=$1",[ids[1]]);await act(db,1,'deletion_request');assert.ok((await act(db,1,'private_join',{code:room.code})).error);
 await db.exec('update launch_settings set rights_ready=false');assert.ok((await create(db,2)).error);assert.ok((await act(db,2,'private_join',{code:room.code})).error);assert.equal(await count(db,'sessions'),0);
}finally{await db.close();}});

test('private room guards preserve all three cohorts and close a lobby when host loses access',async()=>{const db=await database();try{
 for(const cohort of ['13-15','16-17','18+']){
  await db.query('update eligibility set cohort=$1 where user_id in($2,$3)',[cohort,ids[0],ids[1]]);const room=await create(db);const joined=await act(db,1,'private_join',{code:room.code});assert.ok(joined.session_id);await act(db,0,'session_end',{session_id:joined.session_id});await db.exec('update media_teardown set completed_at=now()');
 }
 const room=await create(db);await db.query('update eligibility set restricted=true where user_id=$1',[ids[0]]);assert.equal((await act(db,0,'snapshot')).private_room,null);assert.ok((await act(db,1,'private_join',{code:room.code})).error);assert.ok((await create(db)).error);
}finally{await db.close();}});

test('an expired owner can renew even when bounded maintenance has a larger stale lobby backlog',async()=>{const db=await database();try{
 await db.exec(`insert into auth.users(id,email) select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'backlog'||i||'@example.test' from generate_series(1,405) i;
 insert into profiles(id) select id from auth.users where id::text like '30000000%';
 insert into eligibility(user_id,cohort,verified_until,access_source) select id,'18+',now()+interval '1 year','self_declared' from profiles where id::text like '30000000%';
 insert into private_rooms(code,host_id,role,cohort,created_at,expires_at) select upper(lpad(i::text,12,'0')),('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'listener','18+',now()-interval '1 hour',now()-interval '1 second' from generate_series(1,405) i;`);
 const room=await create(db);await db.query("update private_rooms set expires_at=now()-interval '1 second' where code=$1",[room.code]);
 // Reopen enough older expired rows to place this owner's row beyond the sweep batch.
 await db.exec("update private_rooms set closed_at=null where host_id::text like '30000000%'");
 const renewed=await create(db);assert.ok(renewed.code);assert.notEqual(renewed.code,room.code);assert.ok(new Date(renewed.expires_at).getTime()>Date.now());
}finally{await db.close();}});

test('private admission drains cleanup before create and join, while preview and waiting cancellation avoid global cleanup',()=>{
 for(const name of ['private_create','private_join'])assert.deepEqual(teardownPolicy(name),{before:true,after:false});for(const name of ['private_check','private_cancel'])assert.deepEqual(teardownPolicy(name),{before:false,after:false});
});

