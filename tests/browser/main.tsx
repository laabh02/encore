import {useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {SessionRoom} from '../../components/session-room';
import {configureTransport} from './transport';
import type {Profile,Snapshot} from '../../lib/types';
import '../../app/globals.css';
import '../../app/experience.css';
const musician:Profile={id:'fixture-musician',display_name:'Fixture musician',bio:'Isolated test profile',instruments:['Guitar'],genres:['Acoustic'],languages:['Hindi']};
const listener:Profile={...musician,id:'fixture-listener',display_name:'Fixture listener',instruments:[]};
function initial(mode:string):Snapshot{return {profile:mode==='musician'?musician:listener,partner:mode==='musician'?listener:musician,eligibility:{cohort:'18+',allowed:true,restricted:false,verified_until:'2099-01-01T00:00:00Z'},launch_ready:true,staffed:false,is_moderator:false,queue:null,session:{id:'fixture-session',musician_id:musician.id,listener_id:listener.id,room_name:'fixture-never-connected',cohort:'18+',created_at:new Date().toISOString(),connected_at:null,ended_at:null},messages:[],requests:mode==='musician'?[{id:'fixture-request',title:'Fixture listener original',artist:'',status:'pending'}]:[],following:mode==='following'?[musician]:[],applause_count:0,follower_count:0,consents:[]};}
function Scenario({mode}:{mode:string}){
 const receiptIds=useRef<string[]>([]);const [snapshot,setSnapshot]=useState(()=>initial(mode));const ref=useRef(snapshot);ref.current=snapshot;
 const [loseClose,setLoseClose]=useState(false);const [slow,setSlow]=useState(false);const [failActions,setFailActions]=useState(false);const [notice,setNotice]=useState('');const [failFollow,setFailFollow]=useState(false);const [exited,setExited]=useState(false);
 configureTransport(async(action,payload)=>{
  if(action!=='session_join'&&slow)await new Promise(resolve=>setTimeout(resolve,1200));if(failActions&&['chat','request_create','request_update','applause','session_end'].includes(action))throw Error('Fixture action failed.');
  if(action==='session_join')throw new Error('Isolated fixture: no real call is connected.');
  if(action==='session_end'){ref.current={...ref.current,session:null,partner:null};if(loseClose)throw Error('Fixture close response lost after commit.');}
  else if(action==='chat'){if(!ref.current.messages.some(m=>m.client_event_id===payload.client_event_id))ref.current={...ref.current,messages:[...ref.current.messages,{id:crypto.randomUUID(),client_event_id:String(payload.client_event_id),sender_id:listener.id,body:String(payload.body),created_at:new Date().toISOString()}]};}
  else if(action==='request_create'){ref.current={...ref.current,requests:[...ref.current.requests,{id:crypto.randomUUID(),title:String(payload.title),artist:String(payload.artist),status:'pending'}]};}
  else if(action==='request_update'){ref.current={...ref.current,requests:ref.current.requests.map(r=>({...r,status:payload.status as 'accepted',suggestion:String(payload.suggestion)}))};}
  else if(action==='follow'){

   if(payload.musician_id!==musician.id)throw new Error('Incorrect musician identity');
   if(failFollow)throw new Error('Fixture follow request failed.');
   ref.current={...ref.current,following:payload.following?[musician]:[]};
  }else if(action==='applause'){ref.current={...ref.current,applause_count:ref.current.applause_count+1};}
  else throw new Error('Unexpected fixture action: '+action);
  if(payload.client_event_id)receiptIds.current.push(String(payload.client_event_id));return {saved:true,...(payload.client_event_id?{delivery_id:payload.client_event_id}:{})};
 });
 return <><div className="site-width notice"><strong>Local component fixture only. No real accounts or calls.</strong><label><input type="checkbox" checked={loseClose} onChange={e=>setLoseClose(e.target.checked)}/>Lose close response</label><label><input type="checkbox" checked={slow} onChange={e=>setSlow(e.target.checked)}/>Slow actions</label><label><input type="checkbox" checked={failActions} onChange={e=>setFailActions(e.target.checked)}/>Fail room actions</label><label><input type="checkbox" checked={failFollow} onChange={e=>setFailFollow(e.target.checked)}/>Fail follow request</label><button onClick={()=>{ref.current={...ref.current,following:[]};setSnapshot(ref.current);}}>Refresh without followed musician</button><button onClick={()=>{ref.current={...ref.current,session:null,partner:null};setSnapshot(ref.current);}}>Simulate partner leave</button><button onClick={()=>{ref.current={...ref.current,receipts_delivered:[...receiptIds.current]};setSnapshot(ref.current);}}>Confirm recipient receipt</button><output aria-label="Saved follows">Saved follows: {snapshot.following.length}</output></div>{exited?<p>Fixture room exited.</p>:<SessionRoom tour={false} role={mode==='musician'?'musician':'listener'} snapshot={snapshot} refresh={async()=>{setSnapshot(ref.current);return ref.current;}} notify={setNotice} onExit={()=>setExited(true)} onJoin={()=>{}} deviceSettings={{deviceId:'',music:true,echo:true}}/>}{notice&&<div role="status">{notice}</div>}</>;
}
function App(){const [mode,setMode]=useState('following');const [key,setKey]=useState(0);return <><nav className="site-width button-row" aria-label="Fixture scenarios">{['following','new','musician'].map(value=><button className="button outlined small" key={value} onClick={()=>{setMode(value);setKey(key+1);}}>{value==='following'?'Existing follower':value==='new'?'New listener':'Musician'}</button>)}</nav><Scenario key={key} mode={mode}/></>;}
createRoot(document.getElementById('root')!).render(<App/>);import '../../app/usability-room.css';
