import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const ids=Array.from({length:6},(_,i)=>`10000000-0000-4000-8000-00000000000${i+1}`);
async function database(){
 const db=new PGlite();
 await db.exec(`create schema auth; create role authenticated; create role anon; create role service_role; create table auth.users(id uuid primary key,email text); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;`);
 for(const migration of ['001_encore','003_delivery_receipts','004_unique_usernames','005_experience','006_public_signup']){
  await db.exec(await readFile(new URL(`../supabase/migrations/${migration}.sql`,import.meta.url),'utf8'));
 }
 for(let i=0;i<ids.length;i++)await db.query('insert into auth.users values($1,$2)',[ids[i],`public${i}@example.test`]);
 await db.exec('update launch_settings set privacy_ready=true,rights_ready=true');return db;
}
async function act(db:PGlite,user:string,action:string,payload:object={},aal='aal1'){
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[user,JSON.stringify({aal})]);
 return (await db.query<{result:any}>('select encore_action($1,$2::jsonb) result',[action,JSON.stringify(payload)])).rows[0].result;
}
async function dob(db:PGlite,interval:string){return (await db.query<{date:string}>("select to_char(current_date-($1::interval),'YYYY-MM-DD') date",[interval])).rows[0].date;}
async function join(db:PGlite,index=0,birth?:string,extra:object={}){return act(db,ids[index],'public_join',{username:`member_${index}`,display_name:`Member ${index}`,birth_date:birth??await dob(db,'20 years'),country:'IN',accept_rules:true,...extra});}

test('public signup immediately admits all three declared age groups without invitations, guardian consent or staffing',async()=>{const db=await database();try{
 for(const [i,years,cohort] of [[0,13,'13-15'],[1,16,'16-17'],[2,18,'18+']] as const){
  assert.equal((await join(db,i,await dob(db,`${years} years`))).joined,true);
  const snap=await act(db,ids[i],'snapshot');assert.equal(snap.eligibility.cohort,cohort);assert.equal(snap.eligibility.access_source,'self_declared');assert.equal(snap.eligibility.allowed,true);assert.equal(snap.public_onboarding_required,false);
  assert.ok(snap.readiness.some((r:any)=>r.key==='identity'&&r.label==='Age group declared'&&r.ready));assert.ok(!snap.readiness.some((r:any)=>['guardian','coverage','guardian_process'].includes(r.key)));
  assert.equal(snap.profile.username,`member_${i}`);assert.equal(snap.eligibility.review_reference,null);assert.ok(!JSON.stringify(snap).includes('birth_date'));
 }
 assert.equal((await db.query('select * from invitations')).rows.length,0);assert.equal((await db.query('select * from guardian_consents')).rows.length,0);
 await act(db,ids[0],'queue_join',{role:'musician',languages:['English']});await act(db,ids[1],'queue_join',{role:'listener',languages:['English']});assert.equal((await db.query('select * from sessions')).rows.length,0,'Different teen cohorts cannot match');
 await join(db,3,await dob(db,'13 years'));assert.ok((await act(db,ids[3],'queue_join',{role:'listener',languages:['English']})).session_id);
}finally{await db.close();}});

test('signup rejects anonymous, invalid age, non-India and missing rules without partial accounts',async()=>{const db=await database();try{
 await assert.rejects(act(db,'','public_join'),/sign in/i);
 for(const birth of [await dob(db,'12 years'),await dob(db,'-1 day'),'2020-02-30','not-a-date',await dob(db,'121 years')])await assert.rejects(join(db,0,birth),/birth|age|13|date/i);
 await assert.rejects(join(db,0,undefined,{country:'US'}),/India/i);await assert.rejects(join(db,0,undefined,{accept_rules:false}),/rules/i);
 assert.equal((await db.query('select * from profiles')).rows.length,0);
 await db.exec('set role anon');await assert.rejects(db.query("select encore_action('public_join','{}')"),/permission/i);await db.exec('reset role');
}finally{await db.close();}});

test('age declaration expires at 16 or 18 boundary, or one year; renewal requires leaving the active queue',async()=>{const db=await database();try{
 for(const [index,interval,cohort] of [[0,'16 years - 1 day','13-15'],[1,'18 years - 1 day','16-17'],[2,'18 years','18+']] as const){await join(db,index,await dob(db,interval));const row=(await db.query<{cohort:string;days:number}>("select cohort,(extract(epoch from(verified_until-((now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata')))/86400)::double precision days from eligibility where user_id=$1",[ids[index]])).rows[0];assert.equal(row.cohort,cohort);if(index<2)assert.equal(row.days,1);else assert.ok(row.days>=365&&row.days<366);}
 await act(db,ids[0],'queue_join',{role:'musician',languages:['English']});await assert.rejects(join(db,0,await dob(db,'20 years')),/queue|room/i);
 await act(db,ids[0],'queue_cancel');await db.query("update eligibility set verified_until=now()-interval '1 second' where user_id=$1",[ids[0]]);assert.equal((await act(db,ids[0],'snapshot')).public_onboarding_required,true);await join(db,0,await dob(db,'16 years'));assert.equal((await act(db,ids[0],'snapshot')).eligibility.cohort,'16-17');
 const columns=(await db.query<{column_name:string}>("select column_name from information_schema.columns where table_schema='public' and table_name in('profiles','eligibility')")).rows.map(r=>r.column_name);assert.ok(!columns.some(c=>/birth|dob/i.test(c)));
}finally{await db.close();}});

test('unique handles and actor scoping keep signup atomic and preserve reviewed members',async()=>{const db=await database();try{
 await join(db,0,undefined,{username:'@HELLO_world',user_id:ids[1]});assert.equal((await act(db,ids[0],'snapshot')).profile.username,'hello_world');assert.equal((await act(db,ids[1],'snapshot')).public_onboarding_required,true);
 await assert.rejects(join(db,1,undefined,{username:'hello_world'}),/username.*taken/i);assert.equal((await db.query('select * from profiles where id=$1',[ids[1]])).rows.length,0);assert.equal((await db.query('select * from eligibility where user_id=$1',[ids[1]])).rows.length,0);
 await db.query('insert into profiles(id,username) values($1,$2)',[ids[2],'reviewed_user']);await db.query("insert into eligibility(user_id,cohort,verified_until,review_reference) values($1,'18+',now()+interval '1 year','review123')",[ids[2]]);
 const before=(await db.query('select to_jsonb(e) data from eligibility e where user_id=$1',[ids[2]])).rows[0];assert.equal((await join(db,2,await dob(db,'13 years'))).already_joined,true);assert.deepEqual((await db.query('select to_jsonb(e) data from eligibility e where user_id=$1',[ids[2]])).rows[0],before);assert.equal((await act(db,ids[2],'snapshot')).profile.username,'reviewed_user');
}finally{await db.close();}});

test('public signup cannot clear restrictions, deletions, launch switches or organizer MFA',async()=>{const db=await database();try{
 await join(db);await db.query('update eligibility set restricted=true where user_id=$1',[ids[0]]);await assert.rejects(join(db),/restricted|access/i);assert.equal((await act(db,ids[0],'snapshot')).eligibility.restricted,true);
 await join(db,1);await act(db,ids[1],'deletion_request');await assert.rejects(join(db,1),/deletion|restricted|access/i);
 await join(db,2,await dob(db,'13 years'));await db.exec('update launch_settings set privacy_ready=false');assert.equal((await act(db,ids[2],'snapshot')).eligibility.allowed,false);await assert.rejects(act(db,ids[2],'queue_join',{role:'listener',languages:['English']}),/eligible/i);
 await db.exec('update launch_settings set privacy_ready=true,rights_ready=false');assert.equal((await act(db,ids[2],'snapshot')).eligibility.allowed,false);
 await db.query('insert into moderators(user_id) values($1)',[ids[2]]);await assert.rejects(act(db,ids[2],'admin_snapshot'),/two-factor/i);assert.ok((await act(db,ids[2],'admin_snapshot',{},'aal2')).profiles);
 const review={user_id:ids[2],cohort:'16-17',verified_until:new Date(Date.now()+86400000).toISOString(),reference:'age-review-123'};await assert.rejects(act(db,ids[2],'admin_verify',review),/two-factor/i);await act(db,ids[2],'admin_verify',review,'aal2');assert.equal((await act(db,ids[2],'snapshot')).eligibility.access_source,'reviewed');
 await db.exec('set role authenticated');for(const fn of ['encore_action_experience','encore_action_usernames','encore_action_receipts','encore_action_core'])await assert.rejects(db.query(`select ${fn}('snapshot','{}')`),/permission/i);await assert.rejects(db.query("update eligibility set access_source='self_declared'"),/permission/i);await db.exec('reset role');
}finally{await db.close();}});

test('Google account creation needs an email and no invitation; other providers remain denied',async()=>{const db=await database();try{
 const hook=async(user:object)=>(await db.query<{result:any}>('select encore_before_user_created($1::jsonb) result',[JSON.stringify({user})])).rows[0].result;
 assert.deepEqual(await hook({email:'new@example.test',app_metadata:{provider:'google'}}),{});assert.ok((await hook({app_metadata:{provider:'google'}})).error);assert.ok((await hook({email:'new@example.test',app_metadata:{provider:'email'}})).error);assert.ok((await hook({email:'new@example.test',user_metadata:{provider:'google'}})).error);
}finally{await db.close();}});

test('public rooms retain blocks, capacity, cleanup and reviewed teen safeguards',async()=>{const db=await database();try{
 for(let i=0;i<4;i++)await join(db,i);
 await act(db,ids[0],'queue_join',{role:'musician',languages:['English']});const {session_id}=await act(db,ids[1],'queue_join',{role:'listener',languages:['English']});
 await assert.rejects(join(db,0,await dob(db,'13 years')),/queue|room/i);assert.equal((await act(db,ids[0],'snapshot')).eligibility.cohort,'18+');
 await db.exec('update launch_settings set capacity=1');await assert.rejects(act(db,ids[2],'queue_join',{role:'musician',languages:['English']}),/capacity/i);
 await act(db,ids[1],'block',{session_id});await assert.rejects(act(db,ids[0],'queue_join',{role:'musician',languages:['English']}),/closing/i);
 await db.exec('update media_teardown set completed_at=now()');await act(db,ids[0],'queue_join',{role:'musician',languages:['English']});assert.ok(!(await act(db,ids[1],'queue_join',{role:'listener',languages:['English']})).session_id);assert.equal((await db.query('select * from blocks')).rows.length,1);
 await db.query('insert into profiles(id) values($1)',[ids[4]]);await db.query("insert into eligibility(user_id,cohort,verified_until) values($1,'16-17',now()+interval '1 year')",[ids[4]]);const legacy=await act(db,ids[4],'snapshot');assert.equal(legacy.eligibility.access_source,'reviewed');assert.equal(legacy.eligibility.allowed,false);assert.ok(legacy.readiness.some((r:any)=>r.key==='guardian'&&!r.ready));
 await db.query('insert into profiles(id) values($1)',[ids[5]]);await db.query('insert into eligibility(user_id) values($1)',[ids[5]]);assert.equal((await act(db,ids[5],'snapshot')).public_onboarding_required,true);await join(db,5);assert.equal((await act(db,ids[5],'snapshot')).eligibility.allowed,true);
}finally{await db.close();}});
