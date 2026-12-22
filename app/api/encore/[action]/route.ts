import {authenticated,drainTeardowns,hash,json,roomCredentials,service} from '../../../../lib/server';
import {teardownPolicy} from '../../../../lib/room-performance';
const allowed=new Set(['journey_sync','journey_clear','availability_save','availability_cancel','private_create','private_check','private_join','private_cancel','ack_events','snapshot','public_join','invite_claim','profile_save','guardian_consent','deletion_request','queue_join','queue_cancel','session_join','session_connected','session_end','chat','request_create','request_update','applause','follow','report','block','admin_duty','admin_snapshot','admin_restrict','admin_verify','admin_guardian_link','admin_invite','admin_resolve','admin_end','admin_launch','musician_settings','schedule_rsvp','admin_schedule','admin_schedule_cancel','session_feedback','admin_observability','admin_budget_save']);
export async function POST(request:Request,{params}:{params:Promise<{action:string}>}){
 try{
  if(Number(request.headers.get('content-length')??0)>12000)return json({error:'This request is too large.'},413);
  const {action}=await params;
  if(!allowed.has(action))return json({error:'This action is unavailable.'},404);
  const {db,user}=await authenticated(request);
  const raw=await request.text();if(raw.length>12000)return json({error:'This request is too large.'},413);
  const body=JSON.parse(raw||'{}');
  if(action==='invite_claim'){body.token_hash=await hash(String(body.code??''));delete body.code;}
  let invitationCode:string|undefined;
  if(action==='admin_invite'){
   invitationCode=Array.from(crypto.getRandomValues(new Uint8Array(24))).map(x=>x.toString(16).padStart(2,'0')).join('');
   body.token_hash=await hash(invitationCode);
  }
  const cleanup=teardownPolicy(action);
  if(cleanup.before)await drainTeardowns();
  const {data,error}=await db.rpc('encore_action',{p_action:action,p_payload:body});
  if(action==='queue_join'||action==='session_join'){
   // Count only genuine authenticated RPC attempts. Monitoring must never hold up access or cleanup.
   try{await service().rpc('encore_record_operation',{p_action:action,p_success:!error}).abortSignal(AbortSignal.timeout(1500));}catch{/* Metrics are best effort; the original access decision stands. */}
  }
  if(error)return json({error:error.message.includes('profiles_username')?'That username is taken. Choose another.':error.message.includes('duplicate key')?'There is already an active request.':error.message},400);
  if(action.startsWith('private_')&&data?.error)return json(data,400);
  if(cleanup.after)await drainTeardowns(['session_end','report','block'].includes(action)?String(body.session_id):undefined);
  if(action==='session_join'){
   const check=await db.rpc('encore_action',{p_action:'session_join',p_payload:body});
   if(check.error)return json({error:'This session has ended.'},403);
   return json({...data,...await roomCredentials(user.id,user.user_metadata?.display_name||'Encore member',check.data.room_name)});
  }
  if(invitationCode)return json({...data,code:invitationCode});
  return json(data??{});
 }catch(err){
  const message=err instanceof Error?err.message:'This action could not be completed.';
  return json({error:message.includes('Sign in')||message.includes('sign-in')?message:message.includes('private beta')?message:'This action could not be completed. Please try again.'},message.includes('private beta')?503:401);
 }
}
