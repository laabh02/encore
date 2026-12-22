import {createClient} from '@supabase/supabase-js';
import {drainMedia,reconcileMedia,receiveMediaWebhook} from '../../../lib/media-service.ts';
// Deploy outside Sites' owner-private page gate so signed callbacks and the watchdog
// remain reachable without exposing the private website to visitors.
Deno.serve(async(request:Request)=>{
 const read=(key:string)=>Deno.env.get(key)||'';
 const c={livekitUrl:read('LIVEKIT_URL'),livekitKey:read('LIVEKIT_API_KEY'),livekitSecret:read('LIVEKIT_API_SECRET')};
 if(!c.livekitUrl||!c.livekitKey||!c.livekitSecret)return Response.json({error:'Not configured'},{status:503});
 const db=createClient(read('SUPABASE_URL'),read('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
 if(new URL(request.url).searchParams.get('action')==='webhook')return receiveMediaWebhook(request,db,c);
 const secret=read('ENCORE_SWEEP_SECRET');
 if(!secret||request.headers.get('authorization')!==`Bearer ${secret}`)return Response.json({error:'Unauthorized'},{status:401});
 try{await reconcileMedia(db,c);const result=await db.rpc('encore_sweep');if(result.error)throw result.error;await drainMedia(db,c);return Response.json({ok:true});}catch{return Response.json({error:'Maintenance failed; retry required'},{status:500});}
});
