import type {SupabaseClient} from '@supabase/supabase-js';
import {RoomServiceClient,WebhookReceiver} from 'livekit-server-sdk';
export type MediaConfig={livekitUrl:string;livekitKey:string;livekitSecret:string};
function roomService(c:MediaConfig){return new RoomServiceClient(c.livekitUrl.replace(/^ws/,'http'),c.livekitKey,c.livekitSecret);}
function notFound(error:unknown){return /not found|does not exist/i.test(String(error));}
export async function drainMedia(db:SupabaseClient,c:MediaConfig,sessionId?:string){
 const rooms=roomService(c);let query=db.from('media_teardown').select('*').is('completed_at',null);
 if(sessionId)query=query.eq('session_id',sessionId);
 const {data,error}=await query.limit(30);
 if(error)throw new Error('The room shutdown queue could not be checked.');
 for(const job of data??[]){try{
  for(const identity of job.participant_ids){try{await rooms.removeParticipant(job.room_name,identity,{revokeTokenTs:BigInt(Math.floor(Date.now()/1000)+1)});}catch(err){if(!notFound(err))throw err;}}
  try{await rooms.deleteRoom(job.room_name);}catch(err){if(!notFound(err))throw err;}
  const result=await db.from('media_teardown').update({completed_at:new Date().toISOString(),attempts:job.attempts+1,last_error:null}).eq('id',job.id);if(result.error)throw result.error;
 }catch{await db.from('media_teardown').update({attempts:job.attempts+1,last_error:'Media service could not confirm room closure.'}).eq('id',job.id);}}
}
export async function reconcileMedia(db:SupabaseClient,c:MediaConfig,roomName?:string){
 let query=db.from('sessions').select('*').is('ended_at',null);if(roomName)query=query.eq('room_name',roomName);
 const {data,error}=await query.limit(20);if(error)throw error;const rooms=roomService(c);
 for(const s of data??[]){
  let identities:string[];
  try{identities=(await rooms.listParticipants(s.room_name)).map(p=>p.identity);}catch(err){if(notFound(err))identities=[];else throw err;}
  const musician=identities.includes(s.musician_id),listener=identities.includes(s.listener_id),now=new Date().toISOString();
  // Query current media state, rather than trusting delivery order or repeated callbacks.
  const patch={musician_media_joined:s.musician_media_joined||musician,listener_media_joined:s.listener_media_joined||listener,musician_media_lost_at:musician?null:(s.musician_media_joined?s.musician_media_lost_at??now:null),listener_media_lost_at:listener?null:(s.listener_media_joined?s.listener_media_lost_at??now:null),connected_at:musician&&listener?s.connected_at??now:s.connected_at};
  const result=await db.from('sessions').update(patch).eq('id',s.id).is('ended_at',null);if(result.error)throw result.error;
 }
}
export async function receiveMediaWebhook(request:Request,db:SupabaseClient,c:MediaConfig){
 const raw=await request.text();if(raw.length>100000)return Response.json({error:'Too large'},{status:413});
 let event;try{event=await new WebhookReceiver(c.livekitKey,c.livekitSecret).receive(raw,request.headers.get('authorization')??'');}catch{return Response.json({error:'Invalid webhook signature'},{status:401});}
 try{if(event.room?.name)await reconcileMedia(db,c,event.room.name);const result=await db.rpc('encore_sweep');if(result.error)throw result.error;await drainMedia(db,c);return Response.json({ok:true});}catch{return Response.json({error:'Media update could not complete; retry required.'},{status:500});}
}
