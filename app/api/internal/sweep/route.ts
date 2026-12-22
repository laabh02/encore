import {settings,isConfigured,json,service,drainTeardowns} from '../../../../lib/server';
import {reconcileMedia} from '../../../../lib/media-service';
export async function POST(request:Request){
 const secret=settings().sweepSecret;
 if(!secret||request.headers.get('authorization')!==`Bearer ${secret}`)return json({error:'Unauthorized'},401);
 if(!isConfigured())return json({error:'Services not configured'},503);
 const db=service();
 try {
  const started=await db.rpc('encore_maintenance_heartbeat',{p_status:'start'}).abortSignal(AbortSignal.timeout(2000));
  if(started.error)return json({error:'Maintenance heartbeat could not be recorded'},500);
  await reconcileMedia(db,settings());
  const {error}=await db.rpc('encore_sweep');
  if(error)throw new Error('Cleanup could not complete');
  await drainTeardowns();
  const pendingFailures=await db.from('media_teardown').select('id',{count:'exact',head:true}).is('completed_at',null).not('last_error','is',null).abortSignal(AbortSignal.timeout(2000));
  if(pendingFailures.error||pendingFailures.count)throw new Error('Some media shutdowns still require retry');
  const completed=await db.rpc('encore_maintenance_heartbeat',{p_status:'ok'}).abortSignal(AbortSignal.timeout(2000));
  if(completed.error)throw new Error('Maintenance completion could not be recorded');
  return json({ok:true});
 } catch {
  try{await db.rpc('encore_maintenance_heartbeat',{p_status:'error',p_error:'Cleanup or media reconciliation failed; retry required.'}).abortSignal(AbortSignal.timeout(2000));}catch{/* A missing heartbeat remains visible as unavailable or stale. */}
  return json({error:'Media cleanup could not complete; retry required.'},500);
 }
}
