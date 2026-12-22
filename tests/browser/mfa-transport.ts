export type Config={configured:boolean;supabaseUrl:string;supabaseKey:string};
let pending=true;
export const events:string[]=[];
export async function api(){throw Error('Authenticator verification required.');}
export function authClient(){return {auth:{mfa:{
 listFactors:async()=>({data:{all:pending?[{id:'fixture-pending',status:'unverified',factor_type:'totp',friendly_name:'Encore community desk'}]:[]},error:null}),
 unenroll:async({factorId}:{factorId:string})=>{events.push('remove:'+factorId);pending=false;return {error:null};},
 enroll:async()=>{events.push('enroll');return {data:{id:'fixture-new',totp:{qr_code:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="64" height="64"%3E%3Crect width="64" height="64" fill="white"/%3E%3C/svg%3E'}},error:null};},
 challengeAndVerify:async({factorId}:{factorId:string})=>{events.push('verify:'+factorId);return {error:{message:'Fixture code rejected; no real verification occurred.'}};}
 }}};}
