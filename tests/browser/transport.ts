export type Config={configured:boolean;supabaseUrl:string;supabaseKey:string};
let handle:(action:string,payload:Record<string,unknown>)=>Promise<unknown>=async()=>{throw new Error('No fixture transport configured');};
export function configureTransport(next:typeof handle){handle=next;}
export async function api<T=Record<string,unknown>>(action:string,payload:Record<string,unknown>={}):Promise<T>{return await handle(action,payload) as T;}
export function authClient(_config:Config){return null;}