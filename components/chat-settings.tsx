'use client';
import {useEffect,useState} from 'react';
import {loadPreferences,updatePreferences} from '../lib/preferences';
export function ChatSettings({userId}:{userId:string}){
 const [enabled,setEnabled]=useState(true);useEffect(()=>{try{setEnabled(loadPreferences(localStorage,userId).censorChat);}catch{setEnabled(true);}},[userId]);
 return <section className="panel experience-panel"><h2>Chat settings</h2><label className="check-row"><input type="checkbox" checked={enabled} onChange={e=>{setEnabled(e.target.checked);try{updatePreferences(localStorage,userId,{censorChat:e.target.checked});}catch{}}}/>Mask explicit words in chat</label><p className="helper">On by default, including for teens. Masks common English explicit words on this browser. It may miss slang, spellings and other languages. It does not filter live audio or video or change what the other person sees. You can always leave, report and block.</p></section>;
}
