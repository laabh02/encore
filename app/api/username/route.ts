import {isConfigured,json,service} from '../../../lib/server';
import {normalizeUsername} from '../../../lib/username';
export async function POST(request:Request){
 try{const raw=await request.text();if(raw.length>200)return json({error:'Invalid username.'},400);const body=JSON.parse(raw);if(typeof body.username!=='string')return json({error:'Enter a username.'},400);const username=normalizeUsername(body.username);if(!isConfigured())return json({error:'Username checks are unavailable. Try again shortly.'},503);const {data,error}=await service().rpc('encore_username_available',{p_username:username});if(error)return json({error:'Username availability could not be checked. Please try again.'},503);return json({username,available:data===true});}
 catch(e){return json({error:e instanceof Error?e.message:'Enter a valid username.'},400);}
}
