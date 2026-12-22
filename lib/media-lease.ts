// A browser permission prompt can outlive the screen that requested it.
// Only the latest still-mounted capture operation may keep its returned tracks.
export function createMediaLease(){
 let generation=0;
 return {
  begin(){return ++generation;},
  valid(ticket:number){return ticket===generation;},
  invalidate(){generation++;},
  adopt(stream:MediaStream,ticket:number){
   if(ticket===generation)return true;
   stream.getTracks().forEach(track=>track.stop());return false;
  }
 };
}
