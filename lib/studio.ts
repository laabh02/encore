export type StudioSettings={music:boolean;effects:boolean;reducedMotion:boolean;volume:number};
export const defaultStudioSettings:StudioSettings={music:true,effects:true,reducedMotion:false,volume:.24};
export const STUDIO_SETTINGS_KEY='encore-studio-settings-v1';
type Reader={getItem:(key:string)=>string|null};
type Writer={setItem:(key:string,value:string)=>void};
export function readStudioSettings(storage:Reader|null):StudioSettings {
  try {
    const value=JSON.parse(storage?.getItem(STUDIO_SETTINGS_KEY)??'null');
    if(!value||typeof value!=='object')return {...defaultStudioSettings};
    return {
      music:typeof value.music==='boolean'?value.music:defaultStudioSettings.music,
      effects:typeof value.effects==='boolean'?value.effects:defaultStudioSettings.effects,
      reducedMotion:typeof value.reducedMotion==='boolean'?value.reducedMotion:defaultStudioSettings.reducedMotion,
      volume:typeof value.volume==='number'&&Number.isFinite(value.volume)&&value.volume>=0&&value.volume<=1?value.volume:defaultStudioSettings.volume,
    };
  }catch{return {...defaultStudioSettings};}
}
export function writeStudioSettings(storage:Writer|null,settings:StudioSettings){try{storage?.setItem(STUDIO_SETTINGS_KEY,JSON.stringify(settings));}catch{/* Private browsing may disable storage. */}}
export function ambientMayPlay({settings,callActive,afterCall,visible}:{settings:StudioSettings;callActive:boolean;afterCall:boolean;visible:boolean}){return settings.music&&!callActive&&!afterCall&&visible;}

type Playable={play:()=>Promise<void>;pause:()=>void};
/** Cancel both playing and pending playback before a call can start. */
export function createAmbientController(audio:Playable){
  let wanted=false;
  return {
    stop(){wanted=false;audio.pause();},
    async play(){wanted=true;try{await audio.play();if(!wanted){audio.pause();return false;}return true;}catch{return false;}},
  };
}
