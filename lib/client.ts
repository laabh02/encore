'use client';
import {createClient,type SupabaseClient} from '@supabase/supabase-js';
export type Config={configured:boolean;supabaseUrl:string;supabaseKey:string};
let client:SupabaseClient|null=null;
export function authClient(config:Config){if(!config.supabaseUrl||!config.supabaseKey)return null;return client??=createClient(config.supabaseUrl,config.supabaseKey,{auth:{persistSession:true,detectSessionInUrl:true,autoRefreshToken:true}});}
export async function api<T=Record<string,unknown>>(action:string,payload:Record<string,unknown>={}):Promise<T>{
 const session=await client?.auth.getSession();
 const response=await fetch(`/api/encore/${action}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.data.session?.access_token??''}`},body:JSON.stringify(payload)});
 const data=await response.json() as T&{error?:string};if(!response.ok)throw new Error(data.error||'Please try again.');return data;
}
