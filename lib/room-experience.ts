export type DeliveryPhase='sending'|'saved'|'delivered'|'failed';
export function deliveryLabel(phase:DeliveryPhase,started:number,now:number):string{if(phase==='failed')return 'Not sent';if(phase==='delivered')return 'Delivered';return now-started>=8000?'Waiting for recipient…':'Sending…';}
export function shortcutAction(key:string,editor:boolean,dialog:boolean,modifier:boolean):'mic'|'chat'|null{if(editor||dialog||modifier)return null;return key.toLowerCase()==='m'?'mic':key.toLowerCase()==='c'?'chat':null;}
export function reconnectRemaining(started:number,now:number):number{return Math.max(0,20-Math.floor(Math.max(0,now-started)/1000));}
export function formatChatTime(value:string):string{const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'';}
