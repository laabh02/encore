type GoogleOptions={provider:'google';options:{redirectTo:string;queryParams:Record<string,string>}};
type Dependencies={storage:Pick<Storage,'setItem'|'removeItem'>;validateInvite:(email:string,code:string)=>Promise<void>;signIn:(options:GoogleOptions)=>Promise<{error:{message:string}|null}>};
export async function startGoogleSignIn(input:{existing:boolean;email:string;code:string;name:string;username?:string;origin:string},deps:Dependencies){
 const email=input.email.trim().toLowerCase();const code=input.code.trim();
 if(input.existing)deps.storage.removeItem('encore-invite');
 else{
  await deps.validateInvite(email,code);
  deps.storage.setItem('encore-invite',JSON.stringify({code,display_name:input.name,...(input.username?{username:input.username}:{})}));
 }
 try{
  const result=await deps.signIn({provider:'google',options:{redirectTo:input.origin,queryParams:{prompt:'select_account',...(email?{login_hint:email}:{})}}});
  if(result.error)throw new Error(result.error.message);
 }catch(error){deps.storage.removeItem('encore-invite');throw error;}
}
export function googleReturnError(hash:string,search:string){
 const error=new URLSearchParams(hash.replace(/^#/,'' )).get('error')||new URLSearchParams(search).get('error');
 if(!error)return null;
 return error==='access_denied'?'Google sign-in was cancelled or access was denied. Please try again.':'Google sign-in could not finish. Check that you chose the invited Google account and try again.';
}
