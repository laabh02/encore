export function normalizeRoomCode(input:string):string{
 const code=input.replace(/[\s-]/g,'').toUpperCase();
 if(!/^[A-F0-9]{12}$/.test(code))throw Error('Enter the full 12-character room code.');
 return code;
}
export function displayRoomCode(code:string):string{const normalized=normalizeRoomCode(code);return normalized.slice(0,6)+'-'+normalized.slice(6);}

/** Fragment codes stay out of request URLs and referrer headers. */
export function privateRoomLink(origin:string,code:string):string{
 const url=new URL(origin);url.pathname='/';url.search='';url.hash='room='+normalizeRoomCode(code);return url.toString();
}
export function readPrivateRoomFragment(fragment:string):string|null{
 const params=new URLSearchParams(fragment.replace(/^#/,''));
 if(params.getAll('room').length!==1)return null;
 try{return normalizeRoomCode(params.get('room')??'');}catch{return null;}
}
export const PRIVATE_ROOM_LINK_KEY='encore-private-room-link';
export function capturePrivateRoomLink():string|null{
 if(typeof window==='undefined')return null;
 const code=readPrivateRoomFragment(window.location.hash);
 if(code){try{sessionStorage.setItem(PRIVATE_ROOM_LINK_KEY,code);}catch{}window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);}
 try{return code??sessionStorage.getItem(PRIVATE_ROOM_LINK_KEY);}catch{return code;}
}
