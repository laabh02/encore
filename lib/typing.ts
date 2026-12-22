const segmenter=new Intl.Segmenter('en',{granularity:'grapheme'});
export function typingGlyphs(text:string):string[]{
  return Array.from(segmenter.segment(text),part=>part.segment);
}

type TypingAudio={play:()=>Promise<void>;pause:()=>void;currentTime:number};
/** A single loop shared by visible headings, with no overlapping copies. */
export function createTypingAudioController(audio:TypingAudio){
  const headings=new Set<string>();let enabled=true;let wanted=false;let running=false;
  const pause=()=>{audio.pause();try{audio.currentTime=0;}catch{}};
  const sync=()=>{
    wanted=enabled&&headings.size>0;
    if(!wanted){running=false;pause();return;}
    if(running)return;running=true;
    try{void audio.play().then(()=>{if(!wanted)pause();}).catch(()=>{running=false;});}catch{running=false;}
  };
  return {
    setTyping(id:string,active:boolean){if(active)headings.add(id);else headings.delete(id);sync();},
    setEnabled(value:boolean){enabled=value;sync();},
    dispose(){headings.clear();enabled=false;sync();},
  };
}
