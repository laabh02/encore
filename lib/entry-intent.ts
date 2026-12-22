/** Non-sensitive, short-lived navigation intent. Never store identity or room codes here. */
export const ENTRY_INTENT_KEY='encore-entry-intent-v1';
export type EntryIntent={role:'musician'|'listener';genres?:string[];instruments?:string[]};
type StorageLike={getItem:(key:string)=>string|null;setItem:(key:string,value:string)=>void;removeItem:(key:string)=>void};
const genres=['Acoustic','Indie','Soul & R&B','Classical','Pop','Rock','Folk','Jazz'];
const instruments=['Guitar','Piano','Vocals','Violin','Drums','Flute','Bass','Ukulele','Tabla','Sitar','Saxophone','Other'];
function clean(value:unknown,allowed:string[]){return Array.isArray(value)?[...new Set(value.filter((x):x is string=>typeof x==='string'&&allowed.includes(x)))].slice(0,3):[];}
export function readEntryIntent(storage:Pick<StorageLike,'getItem'>|null):EntryIntent|null{try{const value=JSON.parse(storage?.getItem(ENTRY_INTENT_KEY)??'null');if(!value||!['musician','listener'].includes(value.role))return null;return {role:value.role,genres:clean(value.genres,genres),instruments:clean(value.instruments,instruments)};}catch{return null;}}
export function writeEntryIntent(storage:Pick<StorageLike,'setItem'>|null,intent:EntryIntent){try{storage?.setItem(ENTRY_INTENT_KEY,JSON.stringify({role:intent.role,genres:clean(intent.genres,genres),instruments:clean(intent.instruments,instruments)}));}catch{/* Entering remains available with disabled storage. */}}
export function clearEntryIntent(storage:Pick<StorageLike,'removeItem'>|null){try{storage?.removeItem(ENTRY_INTENT_KEY);}catch{/* Storage may be disabled. */}}
