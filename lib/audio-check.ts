export type AudioReading={rms:number;peak:number;clipped:number};
export function audioReading(samples:Float32Array):AudioReading{
 let sum=0,peak=0,clipped=0;for(const sample of samples){const value=Math.abs(sample);sum+=value*value;peak=Math.max(peak,value);if(value>=.98)clipped++;}
 return {rms:samples.length?Math.sqrt(sum/samples.length):0,peak,clipped:samples.length?clipped/samples.length:0};
}
export function signalGuidance(readings:AudioReading[]):'waiting'|'quiet'|'good'|'clipping'{
 if(!readings.length)return 'waiting';
 if(readings.some(r=>r.clipped>.01))return 'clipping';
 return readings.some(r=>r.rms>=.012)?'good':'quiet';
}
export const audioPresets={speakers:{music:true,echo:true},headphones:{music:true,echo:false},interface:{music:true,echo:false},speech:{music:false,echo:true}};
/** URLs are local-only and stale asynchronous recorder results are rejected. */
export function createReplayGuard(revoke:(url:string)=>void){
 let generation=0,url='';
 function clear(){generation++;if(url)revoke(url);url='';}
 return {begin(){clear();return generation;},valid(ticket:number){return ticket===generation;},accept(ticket:number,next:string){if(ticket!==generation){revoke(next);return false;}if(url)revoke(url);url=next;return true;},clear};
}
