'use client';
import {Check,LockKeyhole} from 'lucide-react';
import type {Snapshot} from '../lib/types';
export function ReadinessChecklist({snapshot,onReview}:{snapshot:Snapshot|null;onReview?:()=>void}){
 const fallback=[{key:'profile',label:'Invitation claimed and profile created',ready:Boolean(snapshot?.profile)},{key:'identity',label:'Current age verification',ready:Boolean(snapshot?.eligibility?.verified_until&&Date.parse(snapshot.eligibility.verified_until)>Date.now())},{key:'restriction',label:'Account is not paused',ready:Boolean(snapshot?.eligibility&&!snapshot.eligibility.restricted)},{key:'launch',label:'Community launch reviews complete',ready:Boolean(snapshot?.launch_ready)},{key:'access',label:'All applicable access requirements cleared',ready:Boolean(snapshot?.eligibility?.allowed)}];
 const checks=snapshot?.readiness?.length?snapshot.readiness:fallback;const remaining=checks.filter(item=>!item.ready).length;
 return <section className="readiness-checklist" aria-label="Call readiness"><h3>{remaining?'Before your first note':'You’re ready to connect'}</h3><p className="helper">{remaining?`${remaining} requirement${remaining===1?'':'s'} still need attention. These checks protect every listening room.`:'Your current calling requirements are complete.'}</p><ul>{checks.map(item=><li key={item.key} className={item.ready?'ready':'pending'}>{item.ready?<Check size={15}/>:<LockKeyhole size={15}/>}<span>{item.label}</span><strong>{item.ready?'Ready':'Pending'}</strong></li>)}</ul>{remaining>0&&<p className="helper">{snapshot?.is_moderator&&onReview?<button className="text-link" onClick={onReview}>Open Community desk to review pending checks</button>:'Your community organizer can help complete pending reviews.'}</p>}</section>;
}
export function QueueEstimate({estimate}:{estimate:Snapshot['wait_estimate']}){
 if(!estimate||estimate.samples<3)return <p className="queue-estimate">Not enough recent matches to estimate your wait. We’ll show a range once there are at least three recent connected matches in your age group.</p>;
 const duration=(seconds:number)=>seconds<60?`${Math.max(0,Math.round(seconds))}s`:`${Math.floor(seconds/60)}m ${Math.round(seconds%60)}s`;
 return <p className="queue-estimate">Recent matches connected in {duration(estimate.lower_seconds)}–{duration(estimate.upper_seconds)}. Based on {estimate.samples} connected matches in your age group over the last 24 hours; your wait may differ.</p>;
}
