export const studioTracks=[
 {title:'Moody',creator:'lv',src:'/audio/encore-lofi.wav'},
 {title:'Old Mix',creator:'lv',src:'/audio/old-mix.mp3'},
 {title:'New Age Whale',creator:'lv',src:'/audio/new-age-whale.mp3'},
 {title:'Retro Cassete',creator:'lv',src:'/audio/retro-cassete.mp3'},
 {title:'Last Night',creator:'lv',src:'/audio/last-night.mp3'},
] as const;

/** A shuffle bag with listening history; create it after hydration. */
export function createShuffledMusicQueue(size:number,random:()=>number=Math.random){
 if(!Number.isInteger(size)||size<1)throw new RangeError('The music queue needs at least one song.');
 let remaining:number[]=[],history:number[]=[],position=-1;
 const current=()=>history[position];
 function refill(){
  remaining=Array.from({length:size},(_,index)=>index);
  for(let index=size-1;index>0;index--){const other=Math.floor(random()*(index+1));[remaining[index],remaining[other]]=[remaining[other],remaining[index]];}
  if(size>1&&remaining[size-1]===current())[remaining[0],remaining[size-1]]=[remaining[size-1],remaining[0]];
 }
 function remember(index:number){history=history.slice(0,position+1);history.push(index);if(history.length>100)history.shift();position=history.length-1;}
 return {
  next(){if(position<history.length-1)return history[++position];if(!remaining.length)refill();const index=remaining.pop()!;remember(index);return index;},
  previous(){if(position>0)position--;return current();},
  select(index:number){if(!Number.isInteger(index)||index<0||index>=size)throw new RangeError('Unknown song.');if(index!==current())remember(index);remaining=remaining.filter(song=>song!==index);},
  get canGoBack(){return position>0;},
 };
}
