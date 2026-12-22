import {hash,isConfigured,json,service} from '../../../lib/server';
export async function POST(request:Request){
 if(!isConfigured())return json({error:'Invitations will open once the private beta is connected. You can explore the listening room in the meantime.'},503);
 try{
  const raw=await request.text();if(raw.length>2000)return json({error:'Invalid invitation.'},400);
  const {email,code}=JSON.parse(raw);
  if(typeof email!=='string'||typeof code!=='string'||code.length!==48)return json({error:'Check your invitation code and email address.'},400);
  const db=service();const {data,error}=await db.from('invitations').select('id,cohort,guardian_id').eq('email',email.trim().toLowerCase()).eq('token_hash',await hash(code)).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(error||!data)return json({error:'This invitation is invalid or has expired.'},400);
  if(data.cohort!=='18+'){
   const {data:consent}=await db.from('guardian_consents').select('granted,verified').eq('guardian_id',data.guardian_id).eq('teen_email',email.trim().toLowerCase()).maybeSingle();
   if(!consent?.granted||!consent.verified)return json({error:'Your guardian approval needs to be completed first.'},403);
  }
  return json({valid:true});
 }catch{return json({error:'Your invitation could not be checked. Please try again.'},400);}
}
