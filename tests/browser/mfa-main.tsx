import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CommunityAdmin} from '../../components/community-admin';
import {events} from './mfa-transport';
import '../../app/globals.css';
function Fixture(){const [notice,setNotice]=useState('');return <><p>Isolated MFA fixture. No real credentials or accounts.</p><CommunityAdmin config={{configured:true,supabaseUrl:'',supabaseKey:''}} notify={setNotice} onExit={()=>{}}/><p role="status">{notice}</p><button onClick={()=>setNotice(events.join(', '))}>Show fixture events</button></>;}
createRoot(document.getElementById('root')!).render(<Fixture/>);
