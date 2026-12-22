import type {Snapshot} from '../../lib/types';
export type Config={configured:boolean;supabaseUrl:string;supabaseKey:string};
const id='lobby-fixture-member';
let snapshot:Snapshot={profile:{id,display_name:'Studio guest',bio:'',languages:['English'],genres:[],instruments:[]},eligibility:{allowed:true,cohort:'18+',restricted:false,verified_until:'2099-01-01'},launch_ready:true,staffed:true,is_moderator:false,queue:null,session:null,partner:null,messages:[],requests:[],following:[],applause_count:0,follower_count:0,consents:[],readiness:[{key:'access',label:'Calling access',ready:true}]};
const listeners=new Set<()=>void>();
export const actions:Array<{action:string;payload:Record<string,unknown>}>=[];
export function refreshFixture(patch:Partial<Snapshot>={}){snapshot={...snapshot,...patch};for(const listener of listeners)listener();}
export async function api<T=Record<string,unknown>>(action:string,payload:Record<string,unknown>={}):Promise<T>{
 actions.push({action,payload});
 let result:unknown={saved:true};
 if(action==='snapshot')result=structuredClone(snapshot);
 if(action==='private_create'){snapshot.private_room={code:'A1B2C3D4E5F6',expires_at:new Date(Date.now()+900000).toISOString(),role:payload.role as 'listener'|'musician'};result=snapshot.private_room;}
 if(action==='private_cancel')snapshot.private_room=null;
 if(action==='private_check')result={role:'listener'};
 if(action==='private_join'){refreshFixture({private_room:null,session:{id:'fixture-private-session',musician_id:'fixture-friend',listener_id:id,room_name:'fixture-no-media',created_at:new Date().toISOString(),connected_at:null,ended_at:null,cohort:'18+'}});result={session_id:'fixture-private-session',role:'listener'};}
 if(action==='queue_join'){snapshot.queue={role:String(payload.role),joined_at:new Date().toISOString()};result={waiting:true};}
 if(action==='queue_cancel')snapshot.queue=null;
 if(action==='session_join')throw Error('Fixture only: no media service is contacted.');
 return result as T;
}
export function authClient(_config:Config){return {auth:{getSession:async()=>({data:{session:{user:{id}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>{}},channel:()=>{let listener:()=>void;const channel={on:(_kind:string,_filter:unknown,callback:()=>void)=>{listener=callback;return channel;},subscribe:()=>{listeners.add(listener);return channel;},unsubscribe:()=>listeners.delete(listener)};return channel;},removeChannel:(channel:{unsubscribe:()=>unknown})=>channel.unsubscribe()};}
