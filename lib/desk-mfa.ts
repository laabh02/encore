type Factor={id:string;status:string;factor_type:string;friendly_name?:string};
type Mfa={list:()=>Promise<Factor[]>;remove:(id:string)=>Promise<void>;enroll:()=>Promise<{id:string;qr:string}>};
export async function prepareDeskMfa(api:Mfa,restart=false):Promise<{id:string;qr:string;pending:boolean}>{
 const factors=await api.list();
 const verified=factors.find(f=>f.factor_type==='totp'&&f.status==='verified');
 if(verified)return {id:verified.id,qr:'',pending:false};
 const pending=factors.filter(f=>f.factor_type==='totp'&&f.status==='unverified'&&f.friendly_name==='Encore community desk');
 if(pending.length&&!restart)return {id:pending[0].id,qr:'',pending:true};
 for(const factor of pending)await api.remove(factor.id);
 return {...await api.enroll(),pending:true};
}
