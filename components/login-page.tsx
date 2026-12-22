'use client';
import {useLanguage,LanguageSwitch} from './language-provider';
import {capturePrivateRoomLink} from '../lib/private-room-code';
import {HeadphonePlant} from './studio-experience';
import {useEffect,useState} from 'react';
import {ArrowLeft,AudioLines,Headphones,ShieldCheck} from 'lucide-react';
import {authClient,api,type Config} from '../lib/client';
import type {Profile,Snapshot} from '../lib/types';
import {JoinForm} from './join-form';
import {PUBLIC_JOIN_KEY} from '../lib/public-signup';
export function LoginPage(){
 const {t,language}=useLanguage();
 const [regionOnly,setRegionOnly]=useState(false);
 const [profile,setProfile]=useState<Profile|null>(null);const [config,setConfig]=useState<Config>({configured:false,supabaseUrl:'',supabaseKey:''});const [userId,setUserId]=useState<string|null>(null);const [error,setError]=useState('');const [loading,setLoading]=useState(true);
 useEffect(()=>{capturePrivateRoomLink();let active=true;try{const prior=sessionStorage.getItem('encore-login-error');if(prior){setError(prior);sessionStorage.removeItem('encore-login-error');}}catch{}
  (async()=>{try{const response=await fetch('/api/config');if(!response.ok)throw Error('Sign-in settings could not be loaded. Refresh to try again.');const c:Config=await response.json();if(!active)return;setConfig(c);const client=authClient(c);const current=await client?.auth.getSession();if(!active)return;if(current?.error)throw current.error;const id=current?.data.session?.user.id??null;setUserId(id);if(id){const snapshot=await api<Snapshot>('snapshot');if(active){setProfile(snapshot.profile);setRegionOnly(Boolean(snapshot.profile&&snapshot.public_onboarding_required&&snapshot.eligibility?.access_source==='reviewed'&&snapshot.eligibility?.verified_until&&Date.parse(snapshot.eligibility.verified_until)>Date.now()));if(snapshot.profile&&!snapshot.public_onboarding_required&&!sessionStorage.getItem(PUBLIC_JOIN_KEY))window.location.replace('/');}}}
   catch(e){if(active)setError((e as Error).message);}finally{if(active)setLoading(false);}})();return()=>{active=false;};
 },[]);
 return <div className="login-page"><header className="login-header"><a href="/" className="brand" aria-label={t("Encore home")}><span className="brand-mark"><AudioLines size={23}/></span><span>encore<span className="brand-dot">.</span></span></a><LanguageSwitch/><a className="text-link" href="/"><ArrowLeft size={16}/> {t("Back to Encore")} </a></header><main className="login-layout"><section className="login-story"><span className="section-caption"> {t("Your sound belongs here")} </span><h1> {t("A little courage.")} <br/> {t("A real connection.")} </h1><p> {t("Someone out there is waiting to hear what you play. Start with the name you’d like them to know.")} </p><div className="login-story-note"><Headphones size={24}/><span> {t("One musician. One listener.")} <br/> {t("A moment that matters.")} </span></div><p className="login-privacy"><ShieldCheck size={16}/> {t("Your email stays private. Your camera stays optional.")} </p><div className="login-clay-illustration"><HeadphonePlant/></div></section><section className="login-card" aria-label={t("Join or sign in")}><span className="section-caption"> {t("Come on in")} </span><h2> {t("Find your place in the room.")} </h2>{error&&<p className="error-message" role="alert">{t(error)}</p>}{loading?<p role="status"> {t("Getting sign-in ready…")} </p>:<JoinForm regionOnly={regionOnly} profile={profile} config={config} userId={userId} onClaim={async()=>{window.location.replace('/');}} onTour={()=>window.location.assign('/?tour=1')}/>}</section></main></div>;
}
