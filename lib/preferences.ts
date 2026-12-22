export type FavoriteSong={title:string;artist:string};
export type Preferences={mood:string;beginner:boolean;welcomes_beginners:boolean;languages:string[];genres:string[];instruments:string[];deviceId:string;music:boolean;echo:boolean;dataSaver:boolean;censorChat:boolean;favorites:FavoriteSong[]};
type Store=Pick<Storage,'getItem'|'setItem'>;
const listeners=new Map<string,Set<(preferences:Preferences)=>void>>();
export function subscribePreferences(user:string,listener:(preferences:Preferences)=>void){
 const group=listeners.get(user)??new Set();group.add(listener);listeners.set(user,group);
 return ()=>{group.delete(listener);if(!group.size)listeners.delete(user);};
}
const defaults=():Preferences=>({mood:'',beginner:false,welcomes_beginners:true,languages:['English'],genres:[],instruments:[],deviceId:'',music:true,echo:true,dataSaver:false,censorChat:true,favorites:[]});
function clean(value:unknown):Preferences{
 const base=defaults();if(!value||typeof value!=='object')return base;const v=value as Record<string,unknown>;
 const list=(x:unknown)=>Array.isArray(x)?[...new Set(x.filter((s):s is string=>typeof s==='string'&&s.length>0&&s.length<=60))].slice(0,20):[];
 const language=list(v.languages);const favorites=Array.isArray(v.favorites)?v.favorites.filter((f):f is FavoriteSong=>Boolean(f&&typeof f==='object'&&typeof f.title==='string'&&f.title.trim()&&f.title.length<=120&&typeof f.artist==='string'&&f.artist.length<=100)).slice(0,10).map(f=>({title:f.title.trim(),artist:f.artist.trim()})):[];
 return {mood:['Calm','Uplifting','Reflective','Energetic'].includes(String(v.mood))?String(v.mood):'',beginner:v.beginner===true,welcomes_beginners:v.welcomes_beginners!==false,languages:language.length?language:base.languages,genres:list(v.genres),instruments:list(v.instruments),deviceId:typeof v.deviceId==='string'&&v.deviceId.length<=500?v.deviceId:'',music:typeof v.music==='boolean'?v.music:true,echo:typeof v.echo==='boolean'?v.echo:true,dataSaver:typeof v.dataSaver==='boolean'?v.dataSaver:false,censorChat:typeof v.censorChat==='boolean'?v.censorChat:true,favorites};
}
export function loadPreferences(store:Store,user:string):Preferences{try{return clean(JSON.parse(store.getItem(`encore:prefs:v1:${user}`)||'null'));}catch{return defaults();}}
export function updatePreferences(store:Store,user:string,patch:Partial<Preferences>){const next=clean({...loadPreferences(store,user),...patch});try{store.setItem(`encore:prefs:v1:${user}`,JSON.stringify(next));}catch{}for(const listener of listeners.get(user)??[])listener(next);return next;}
