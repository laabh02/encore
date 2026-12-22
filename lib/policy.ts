import {validCountry} from './international.ts';
export type Cohort = '13-15' | '16-17' | '18+';
export type Role = 'musician' | 'listener';
export type Eligibility = {cohort:string|null;verified:boolean;consent:boolean;restricted:boolean;recheckAt:string;country:string};
export function eligibility(p:Eligibility, staffed:boolean, now=new Date()) {
  if (!validCountry(p.country)) return {allowed:false,reason:'Choose a valid country or region.'};
  if (p.restricted) return {allowed:false,reason:'This account is paused. Contact the community team.'};
  if (!p.verified || !['13-15','16-17','18+'].includes(p.cohort??'')) return {allowed:false,reason:'Your age verification needs to be completed by the community team.'};
  if (!p.recheckAt || new Date(p.recheckAt).getTime() <= now.getTime()) return {allowed:false,reason:'Your age group needs to be verified again.'};
  if (p.cohort!=='18+' && !p.consent) return {allowed:false,reason:'Guardian approval is required before joining.'};
  if (p.cohort!=='18+' && !staffed) return {allowed:false,reason:'Teen listening rooms open when a moderator is on duty.'};
  return {allowed:true,reason:null};
}
type Candidate={id:string;role:string;cohort:string;languages:string[];genres:string[];instruments:string[];broad:boolean};
const overlaps=(a:string[],b:string[])=>a.some(x=>b.includes(x));
export function compatible(a:Candidate,b:Candidate,blocks:string[][]) {
  if(a.id===b.id||a.role===b.role||a.cohort!==b.cohort||!overlaps(a.languages,b.languages))return false;
  if(blocks.some(([x,y])=>(x===a.id&&y===b.id)||(x===b.id&&y===a.id)))return false;
  const genre=!a.genres.length||!b.genres.length||overlaps(a.genres,b.genres);
  const instrument=!a.instruments.length||!b.instruments.length||overlaps(a.instruments,b.instruments);
  return a.broad||b.broad||(genre&&instrument);
}
export function musicCapture(music:boolean,echo:boolean) {return {echoCancellation:echo,noiseSuppression:!music,autoGainControl:!music};}
export function canTransitionRequest(from:string,to:string,role:string) {
  return role==='musician'&&((from==='pending'&&['accepted','declined'].includes(to))||(from==='accepted'&&to==='completed'));
}
