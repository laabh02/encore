import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {DeviceCheck} from '../../components/device-check';
import {MusicTools,CommunitySchedule,SessionFeedback} from '../../components/community-extras';
import {ReadinessChecklist,QueueEstimate} from '../../components/readiness';
import type {MusicianSettings} from '../../lib/experience-types';
import '../../app/globals.css';
import '../../app/experience.css';
function App(){const [settings,setSettings]=useState<MusicianSettings>({repertoire:[],open_to_requests:true});const [result,setResult]=useState('');const [fail,setFail]=useState(false);const [deviceKey,setDeviceKey]=useState(0);return <main className="site-width"><h1>Isolated experience checks</h1><label><input type="checkbox" checked={fail} onChange={e=>setFail(e.target.checked)}/>Fail saves</label><output>{result}</output><ReadinessChecklist snapshot={null}/><QueueEstimate estimate={null}/><DeviceCheck key={deviceKey} role="listener" busy={false} initialSettings={{deviceId:'missing-device',music:true,echo:true,dataSaver:true}} onBack={()=>setResult('Device preview closed')} onReady={value=>{setResult(JSON.stringify(value));setDeviceKey(v=>v+1);}}/><MusicTools profile={settings} onSave={async value=>{if(fail)return null;setSettings(value);setResult('Saved repertoire '+value.repertoire.length);return {saved:true};}}/><CommunitySchedule sessions={[{id:'fixture-window',title:'An evening of songs',cohort:'18+',starts_at:new Date(Date.now()+3600000).toISOString(),ends_at:new Date(Date.now()+7200000).toISOString(),cancelled_at:null,going:false}]} onRsvp={async(id,going)=>{if(fail)return null;setResult(JSON.stringify({schedule_id:id,going}));return {saved:true};}}/><SessionFeedback sessionId="fixture-ended-session" onSubmit={async value=>{if(fail)return null;setResult(JSON.stringify(value));return {saved:true};}}/></main>}
createRoot(document.getElementById('root')!).render(<App/>);
