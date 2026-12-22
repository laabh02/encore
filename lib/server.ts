import {createClient} from '@supabase/supabase-js';
import {AccessToken} from 'livekit-server-sdk';
import {drainMedia} from './media-service';
import {env as workerEnv} from 'cloudflare:workers';

export function settings(){
 const e=workerEnv as unknown as Record<string,string|undefined>;
 const read=(key:string)=>e[key]||process.env[key]||'';
 return {supabaseUrl:read('SUPABASE_URL'),supabaseKey:read('SUPABASE_PUBLISHABLE_KEY'),serviceKey:read('SUPABASE_SERVICE_ROLE_KEY'),livekitUrl:read('LIVEKIT_URL'),livekitKey:read('LIVEKIT_API_KEY'),livekitSecret:read('LIVEKIT_API_SECRET'),sweepSecret:read('ENCORE_SWEEP_SECRET')};
}
export function isConfigured(){const c=settings();return Boolean(c.supabaseUrl&&c.supabaseKey&&c.serviceKey&&c.livekitUrl&&c.livekitKey&&c.livekitSecret);}
export function service(){const c=settings();return createClient(c.supabaseUrl,c.serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});}
export async function authenticated(request:Request){
 if(!isConfigured())throw new Error('Encore’s private beta is being set up. Sign-in and live matching will open when the services are connected.');
 const token=request.headers.get('authorization')?.replace(/^Bearer /i,'');
 if(!token)throw new Error('Sign in to continue.');
 const c=settings();const db=createClient(c.supabaseUrl,c.supabaseKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.auth.getUser(token);
 if(error||!data.user)throw new Error('Your sign-in has expired. Please sign in again.');
 return {db,user:data.user};
}
export async function hash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function drainTeardowns(sessionId?:string){
 if(!isConfigured())return;
 await drainMedia(service(),settings(),sessionId);
}
export async function roomCredentials(userId:string,name:string,roomName:string){
 const c=settings();const token=new AccessToken(c.livekitKey,c.livekitSecret,{identity:userId,name,ttl:'10m'});
 token.addGrant({room:roomName,roomJoin:true,canPublish:true,canSubscribe:true,canPublishData:false,canUpdateOwnMetadata:false});
 return {token:await token.toJwt(),url:c.livekitUrl};
}
export function json(value:unknown,status=200){return Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
