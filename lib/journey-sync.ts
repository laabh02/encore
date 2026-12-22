import {funnelSteps,readFunnel,type FunnelStep} from './usability.ts';
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export type JourneyPayload={opt_in:true;account_id:string;stages:FunnelStep[]};
const ACTIVE='encore:journey-active-account',BASE='encore:journey-baseline',GEN='encore:journey-baseline-generation';
const pending=new Map<string,Promise<void>>();
export function sharingEnabled(store:Store,userId?:string|null){try{return Boolean(userId)&&store.getItem('encore:journey-optin')==='yes'&&store.getItem('encore:journey-share-optin:'+userId)==='yes';}catch{return false;}}
/** Baseline on every account transition. Historical/shared-browser activity is never uploaded. */
export function beginJourneyAccount(store:Store,userId:string|null){try{const generation=Number(store.getItem(GEN)??'0');store.setItem(GEN,String(Number.isSafeInteger(generation)&&generation<Number.MAX_SAFE_INTEGER?generation+1:0));store.setItem(ACTIVE,userId??'');store.setItem(BASE,JSON.stringify(readFunnel(store)));}catch{}}
export async function waitJourneySync(userId:string){await pending.get(userId)?.catch(()=>{});}
export async function syncJourney(store:Store,userId:string,send:(payload:JourneyPayload)=>Promise<unknown>){
 if(!userId||!sharingEnabled(store,userId)||pending.has(userId))return;
 let current:Record<FunnelStep,number>,stages:FunnelStep[],generation:string|null;
 try{if(store.getItem(ACTIVE)!==userId)return;generation=store.getItem(GEN);current=readFunnel(store);const baseline=JSON.parse(store.getItem(BASE)??'{}');stages=funnelSteps.filter(k=>Number.isSafeInteger(baseline[k])&&current[k]>baseline[k]);}catch{return;}
 if(!stages.length)return;
 const task=(async()=>{const result=await send({opt_in:true,account_id:userId,stages});if(!result)throw Error('Journey counts could not be shared.');try{if(store.getItem(ACTIVE)===userId&&store.getItem(GEN)===generation)store.setItem(BASE,JSON.stringify(current));}catch{}})();pending.set(userId,task);
 try{await task;}finally{if(pending.get(userId)===task)pending.delete(userId);}
}

/** Only the current actor's fresh snapshot can contribute room stages. */
export function ownedJourneyStages(userId:string,snapshot:{profile:{id:string}|null;queue?:{joined_at:string}|null;session?:{id:string;connected_at:string|null}|null}|null):Array<[FunnelStep,string]>{if(snapshot?.profile?.id!==userId)return [];const stages:Array<[FunnelStep,string]>=[];if(snapshot.queue)stages.push(['queue',snapshot.queue.joined_at]);if(snapshot.session?.connected_at)stages.push(['connected',snapshot.session.id]);return stages;}
