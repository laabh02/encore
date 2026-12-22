export function teardownPolicy(name:string){return {before:['queue_join','session_join','private_create','private_join'].includes(name),after:!['journey_sync','journey_clear','availability_save','availability_cancel','private_create','private_check','private_join','private_cancel','ack_events','chat','request_create','request_update','applause','snapshot','admin_snapshot','follow','profile_save','invite_claim','public_join','admin_invite','musician_settings','schedule_rsvp','admin_schedule','admin_schedule_cancel','session_feedback','admin_observability','admin_budget_save'].includes(name)};}
export function createRefreshQueue<T>(load:()=>Promise<T>):()=>Promise<T>{
 let running:Promise<T>|null=null;let again=false;
 return ()=>{
  if(running){again=true;return running;}
  running=(async()=>{try{let result:T;do{again=false;result=await load();}while(again);return result;}finally{running=null;}})();
  return running;
 };
}
