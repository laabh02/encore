import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {teardownPolicy} from '../lib/room-performance.ts';

const ids=Array.from({length:8},(_,i)=>`20000000-0000-4000-8000-00000000000${i+1}`);
async function database(){
 const db=new PGlite();
 await db.exec(`create schema auth; create role authenticated; create role anon; create role service_role; create table auth.users(id uuid primary key,email text); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;`);
 for(const migration of ['001_encore','003_delivery_receipts','004_unique_usernames','005_experience','006_public_signup','007_private_rooms','008_usability']){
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


test('mood and beginner matching preserve language and eligibility',async()=>{const db=await database();try{
 await act(db,0,'queue_join',{role:'musician',languages:['English'],mood:'Calm',beginner:true});
 assert.equal((await act(db,1,'queue_join',{role:'listener',languages:['English'],mood:'Energetic'})).waiting,true);
 assert.equal((await act(db,2,'queue_join',{role:'listener',languages:['English'],mood:'Calm',welcomes_beginners:false})).waiting,true);
 assert.equal((await act(db,3,'queue_join',{role:'listener',languages:['Hindi'],mood:'Calm'})).waiting,true);
 assert.ok((await act(db,4,'queue_join',{role:'listener',languages:['English'],mood:'Calm',welcomes_beginners:true})).session_id);
 const snap=await act(db,2,'snapshot');assert.equal(snap.queue.welcomes_beginners,false);assert.equal(snap.queue.mood,'Calm');
 await assert.rejects(act(db,5,'queue_join',{role:'listener',languages:['English'],mood:'made up'}),/mood/i);
}finally{await db.close();}});
