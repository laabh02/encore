'use client';

import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Settings2,Volume2,VolumeX,X} from 'lucide-react';
import {ambientMayPlay,createAmbientController,defaultStudioSettings,readStudioSettings,writeStudioSettings,type StudioSettings} from '../lib/studio';
import {createTypingAudioController} from '../lib/typing';
import {StudioContext,useStudio,type Instrument} from './studio-context';
import {studioTracks,createShuffledMusicQueue} from '../lib/studio-music';
import {MusicToast} from './music-toast';

export function StudioProvider({children}:{children:ReactNode}){
  const [settings,setSettings]=useState<StudioSettings>(defaultStudioSettings);
  const [hydrated,setHydrated]=useState(false);
  const [systemReduced,setSystemReduced]=useState(false);
  const [visible,setVisible]=useState(true);
  const [callActive,setCallActive]=useState(false);
  const [afterCall,setAfterCall]=useState(false);
  const [blocked,setBlocked]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [trackIndex,setTrackIndex]=useState(0);
  const [musicError,setMusicError]=useState('');
  const playAttempt=useRef(0);
  const musicAllowed=useRef(false);
  const musicQueue=useRef<ReturnType<typeof createShuffledMusicQueue>|null>(null);
  const [dialogOpen,setDialogOpen]=useState(false);
  const audio=useRef<HTMLAudioElement>(null);
  const keyboard=useRef<HTMLAudioElement>(null);
  const typingPlayback=useRef<ReturnType<typeof createTypingAudioController>|null>(null);
  const playback=useRef<ReturnType<typeof createAmbientController>|null>(null);
  const current=useRef({settings,callActive,afterCall,visible,playing,trackIndex,reducedMotion:systemReduced||settings.reducedMotion});
  current.current={settings,callActive,afterCall,visible,playing,trackIndex,reducedMotion:systemReduced||settings.reducedMotion};
  const context=useRef<AudioContext|null>(null);
  const effectSounds=useRef(new Set<HTMLAudioElement>());
  const effectNodes=useRef(new Set<AudioScheduledSourceNode>());
  const revealed=useRef(new Set<string>());
  const lastInstrument=useRef(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const pendingReturnFocus=useRef<HTMLElement|null>(null);
  const requestMusic=useCallback(()=>{
    if(!audio.current)return;
    if(!audio.current.getAttribute('src'))audio.current.src=studioTracks[current.current.trackIndex].src;
    if(!playback.current)playback.current=createAmbientController(audio.current);
    const attempt=++playAttempt.current;
    void playback.current.play().then(ok=>{if(attempt===playAttempt.current&&ambientMayPlay(current.current)){setBlocked(!ok);setPlaying(ok);}});
  },[]);

  useEffect(()=>{
    let saved=defaultStudioSettings;try{saved=readStudioSettings(localStorage);}catch{}
    if(!musicQueue.current){musicQueue.current=createShuffledMusicQueue(studioTracks.length);const first=musicQueue.current.next();current.current.trackIndex=first;setTrackIndex(first);if(audio.current)audio.current.src=studioTracks[first].src;}
    setSettings(saved);setHydrated(true);
    const query=matchMedia('(prefers-reduced-motion: reduce)');
    const motion=()=>setSystemReduced(query.matches);motion();query.addEventListener('change',motion);
    const visibility=()=>setVisible(document.visibilityState!=='hidden');visibility();document.addEventListener('visibilitychange',visibility);
    return()=>{query.removeEventListener('change',motion);document.removeEventListener('visibilitychange',visibility);};
  },[]);
  useEffect(()=>{if(hydrated)try{writeStudioSettings(localStorage,settings);}catch{}},[settings,hydrated]);
  useEffect(()=>{
    if(!audio.current||!hydrated)return;
    if(!playback.current)playback.current=createAmbientController(audio.current);
    audio.current.volume=settings.volume;
    if(musicAllowed.current&&ambientMayPlay(current.current))requestMusic();
    else{playAttempt.current++;playback.current.stop();setPlaying(false);}
  },[settings.music,settings.volume,callActive,afterCall,visible,hydrated,requestMusic]);
  const stopEffects=useCallback(()=>{
    typingPlayback.current?.setEnabled(false);
    for(const sound of effectSounds.current){sound.pause();sound.currentTime=0;}effectSounds.current.clear();
    for(const node of effectNodes.current)try{node.stop();}catch{}effectNodes.current.clear();
  },[]);
  useEffect(()=>{if(!settings.effects||callActive||!visible)stopEffects();},[settings.effects,callActive,visible,stopEffects]);
  useEffect(()=>()=>{playback.current?.stop();stopEffects();typingPlayback.current?.dispose();void context.current?.close();},[stopEffects]);
  const claimHeading=useCallback((id:string)=>{const key='heading:'+id;if(revealed.current.has(key))return false;revealed.current.add(key);return true;},[]);
  const setHeadingTyping=useCallback((id:string,active:boolean)=>{
    if(!keyboard.current)return;
    if(!typingPlayback.current)typingPlayback.current=createTypingAudioController(keyboard.current);
    const state=current.current;keyboard.current.volume=.35;
    typingPlayback.current.setEnabled(state.settings.effects&&!state.callActive&&state.visible&&!state.reducedMotion);
    typingPlayback.current.setTyping(id,active);
  },[]);
  useEffect(()=>{typingPlayback.current?.setEnabled(settings.effects&&!callActive&&visible&&!systemReduced&&!settings.reducedMotion);},[settings.effects,callActive,visible,systemReduced,settings.reducedMotion]);

  const startMusic=useCallback(()=>{
    const state=current.current;if(state.callActive)return;musicAllowed.current=true;
    if(state.afterCall){current.current={...state,afterCall:false};setAfterCall(false);}
    if(!state.settings.music)return;
    if(audio.current&&!playback.current)playback.current=createAmbientController(audio.current);
    if(audio.current)audio.current.volume=state.settings.volume;
    setMusicError('');requestMusic();
  },[requestMusic]);
  const selectTrack=useCallback((index:number,play=true,remember=true)=>{
    if(current.current.callActive||!Number.isInteger(index)||index<0||index>=studioTracks.length||!audio.current)return;
    musicAllowed.current=true;if(remember)musicQueue.current?.select(index);
    playAttempt.current++;playback.current?.stop();setPlaying(false);setBlocked(false);setMusicError('');
    current.current.trackIndex=index;current.current.playing=false;setTrackIndex(index);
    audio.current.src=studioTracks[index].src;audio.current.load();
    if(play){current.current.settings={...current.current.settings,music:true};setSettings(s=>({...s,music:true}));current.current.afterCall=false;setAfterCall(false);audio.current.volume=current.current.settings.volume;requestMusic();}
  },[requestMusic]);
  const skipTrack=useCallback((direction:number)=>{const state=current.current;if(state.callActive||!direction||!musicQueue.current)return;const index=direction>0?musicQueue.current.next():musicQueue.current.previous();if(index!==undefined)selectTrack(index,state.playing,false);},[selectTrack]);
  const setMusicVolume=useCallback((volume:number)=>{if(Number.isFinite(volume))setSettings(s=>({...s,volume:Math.min(1,Math.max(0,volume))}));},[]);
  const toggleMusic=useCallback(()=>{
    if(current.current.callActive)return;
    musicAllowed.current=true;const music=!current.current.settings.music;current.current.settings={...current.current.settings,music};
    setSettings(s=>({...s,music}));if(music)startMusic();else{playAttempt.current++;playback.current?.stop();setPlaying(false);}
  },[startMusic]);
  const enterQuietly=useCallback(()=>{musicAllowed.current=false;playAttempt.current++;playback.current?.stop();stopEffects();current.current.settings={...current.current.settings,music:false,effects:false};setSettings(s=>({...s,music:false,effects:false}));setPlaying(false);},[stopEffects]);
  const suspendForCall=useCallback((active:boolean)=>{
    if(active){current.current.callActive=true;playAttempt.current++;playback.current?.stop();stopEffects();setPlaying(false);setCallActive(true);}
    else if(current.current.callActive){current.current.callActive=false;current.current.afterCall=true;setCallActive(false);setAfterCall(true);}
  },[stopEffects]);
  function audioContext(){if(!context.current)context.current=new AudioContext();if(context.current.state==='suspended')void context.current.resume().catch(()=>{});return context.current;}
  function thock(delay=0){
    try{const ac=audioContext();const length=Math.round(ac.sampleRate*.055);const buffer=ac.createBuffer(1,length,ac.sampleRate);const data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/(length*.13));
      const source=ac.createBufferSource();source.buffer=buffer;const filter=ac.createBiquadFilter();filter.type='lowpass';filter.frequency.value=950;const gain=ac.createGain();gain.gain.value=.075;
      source.connect(filter).connect(gain).connect(ac.destination);effectNodes.current.add(source);source.onended=()=>{effectNodes.current.delete(source);source.disconnect();filter.disconnect();gain.disconnect();};source.start(ac.currentTime+delay);
    }catch{/* Audio is optional. */}
  }
  const reveal=(id:string)=>{
    revealed.current.add(id);
  };
  const instrument=(name:Instrument)=>{
    if(!current.current.settings.effects||current.current.callActive||Date.now()-lastInstrument.current<140)return;lastInstrument.current=Date.now();
    if(name!=='drums'){
      const sound=new Audio('/audio/'+name+'.mp3');sound.volume=.55;effectSounds.current.add(sound);sound.onended=()=>effectSounds.current.delete(sound);sound.onerror=()=>effectSounds.current.delete(sound);void sound.play().catch(()=>effectSounds.current.delete(sound));return;
    }
    try{const ac=audioContext();const kick=ac.createOscillator();const gain=ac.createGain();kick.frequency.setValueAtTime(135,ac.currentTime);kick.frequency.exponentialRampToValueAtTime(43,ac.currentTime+.18);gain.gain.setValueAtTime(.38,ac.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.32);kick.connect(gain).connect(ac.destination);effectNodes.current.add(kick);kick.onended=()=>{effectNodes.current.delete(kick);kick.disconnect();gain.disconnect();};kick.start();kick.stop(ac.currentTime+.34);thock(.025);}catch{}
  };
  const openSettings=()=>{pendingReturnFocus.current=document.activeElement as HTMLElement;setDialogOpen(true);};
  useEffect(()=>{if(dialogOpen)dialog.current?.showModal();else if(dialog.current?.open)dialog.current.close();},[dialogOpen]);
  const closeSettings=()=>{dialog.current?.close();setDialogOpen(false);pendingReturnFocus.current?.focus();};

  return <StudioContext.Provider value={{ready:hydrated,settings,reducedMotion:systemReduced||settings.reducedMotion,blocked,playing,callActive,trackIndex,canGoBack:musicQueue.current?.canGoBack??false,musicError,selectTrack,skipTrack,setMusicVolume,openSettings,toggleMusic,enterQuietly,startMusic,instrument,reveal,claimHeading,setHeadingTyping,suspendForCall}}>
    <div className="studio-app" data-studio-ready={hydrated?'true':'false'} data-reduced-motion={systemReduced||settings.reducedMotion?'true':'false'}>{children}</div>
    <audio ref={audio} data-testid="studio-music" preload="metadata" aria-hidden="true" onEnded={()=>{if(ambientMayPlay(current.current)&&musicQueue.current)selectTrack(musicQueue.current.next(),true,false);}} onPlay={()=>{current.current.playing=true;setPlaying(true);}} onPause={()=>{current.current.playing=false;setPlaying(false);}} onError={()=>{setMusicError('This song couldn’t load. Try the next one.');setPlaying(false);}}/>
    <audio ref={keyboard} data-testid="studio-typing" src="/audio/creamy-keyboard.mp3" loop preload="auto" aria-hidden="true"/>
    <MusicToast/>
    <dialog ref={dialog} role={dialogOpen?'dialog':undefined} className="studio-settings" aria-labelledby="studio-settings-title" onCancel={()=>setDialogOpen(false)} onClose={()=>{setDialogOpen(false);pendingReturnFocus.current?.focus();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSettings();}}}>
      <button className="icon-button studio-settings-close" onClick={closeSettings} aria-label="Close settings"><X size={22}/></button>
      <span className="studio-settings-icon"><HeadphonePlant small/></span>
      <h2 id="studio-settings-title">Make yourself comfortable.</h2><p>Your little studio. Your kind of quiet.</p>
      <label className="studio-setting"><span><strong>Background music</strong><small>{callActive?'Paused while you’re in a room.':blocked?'Your browser needs a tap to start the music.':'Your lo-fi beat, on repeat.'}</small></span><input type="checkbox" role="switch" checked={settings.music} disabled={callActive} onChange={toggleMusic}/></label>
      {settings.music&&<label className="studio-volume"><Volume2 size={18}/><span>Music volume</span><input aria-label="Music volume" type="range" min="0" max="100" value={Math.round(settings.volume*100)} onChange={e=>setSettings(s=>({...s,volume:Number(e.target.value)/100}))}/></label>}
      <label className="studio-setting"><span><strong>Little sound effects</strong><small>Instruments and soft, creamy keystrokes.</small></span><input type="checkbox" role="switch" checked={settings.effects} onChange={e=>setSettings(s=>({...s,effects:e.target.checked}))}/></label>
      <label className="studio-setting"><span><strong>Gentler motion</strong><small>A stiller studio and simpler reveals.</small></span><input type="checkbox" role="switch" checked={settings.reducedMotion||systemReduced} disabled={systemReduced} onChange={e=>setSettings(s=>({...s,reducedMotion:e.target.checked}))}/></label>
      {blocked&&settings.music&&!callActive&&<button className="button outlined full" onClick={startMusic}><Volume2 size={18}/>Turn sound on</button>}
      <button className="button primary full" onClick={closeSettings}>Back to the studio</button>
      <details className="sound-credits"><summary>Sound credits</summary><p>Background music by lv: Moody, Old Mix, New Age Whale, Retro Cassete and Last Night. Guitar and piano samples from <a href="https://github.com/nbrosowsky/tonejs-instruments" target="_blank" rel="noreferrer">Nicholas Brosowsky’s instrument library</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>. Percussion and interface sounds made for Encore.</p></details>
    </dialog>
  </StudioContext.Provider>;
}

export function StudioCallBoundary({active}:{active:boolean}){const studio=useStudio();const suspend=studio?.suspendForCall;useLayoutEffect(()=>{if(active)suspend?.(true);else suspend?.(false);return()=>{if(active)suspend?.(false);};},[active,suspend]);return null;}
export function SoundControl(){const studio=useStudio();if(!studio)return null;const label=studio.callActive?'Music paused for call':studio.playing?'Pause background music':studio.settings.music?'Play background music':'Turn background music on';return <div className="studio-sound-controls"><button className="studio-sound-toggle" aria-label={label} title={label} disabled={studio.callActive} onClick={()=>{if(studio.settings.music&&!studio.playing)studio.startMusic();else studio.toggleMusic();}}>{studio.playing?<Volume2 size={18}/>:<VolumeX size={18}/>}<span>{studio.callActive?'In a room':studio.playing?'Sound on':'Sound off'}</span></button><button className="icon-button" aria-label="Sound and motion settings" onClick={studio.openSettings}><Settings2 size={18}/></button></div>;}

export function PopIn({id,children,className=''}:{id:string;children:ReactNode;className?:string}){
  const element=useRef<HTMLDivElement>(null);const [seen,setSeen]=useState(false);const studio=useStudio();const latest=useRef(studio);latest.current=studio;
  useEffect(()=>{const n=element.current;if(!n)return;if(!('IntersectionObserver' in window)){setSeen(true);return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setSeen(true);latest.current?.reveal(id);observer.disconnect();}},{threshold:.12});observer.observe(n);return()=>observer.disconnect();},[id]);
  return <div ref={element} className={'clay-pop '+(seen?'is-seen ':'')+className} data-reveal-id={id}>{children}</div>;
}

export function HeadphonePlant({small=false}:{small?:boolean}){return <svg className={'headphone-plant '+(small?'plant-small':'')} viewBox="0 0 180 220" aria-hidden="true"><defs><linearGradient id={small?'pot-small':'pot-large'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f0c8ad"/><stop offset="1" stopColor="#dba484"/></linearGradient></defs><ellipse cx="90" cy="204" rx="58" ry="9" fill="#7a6044" opacity=".10"/><g className="plant-leaves"><path d="M90 140Q95 90 90 45M90 102Q65 80 45 67M91 80Q120 60 140 40" fill="none" stroke="#718765" strokeWidth="7" strokeLinecap="round"/><path d="M90 71Q42 49 68 18Q111 22 90 71" fill="#a4b394"/><path d="M68 103Q20 104 20 61Q66 51 68 103" fill="#849d72"/><path d="M99 83Q100 34 143 27Q161 71 99 83" fill="#a7b79a"/><path d="M101 122Q114 80 157 97Q151 137 101 122" fill="#8fa27d"/></g><path d="M37 134Q90 123 143 134L130 191Q90 213 50 191Z" fill={'url(#'+(small?'pot-small':'pot-large')+')'}/><ellipse cx="90" cy="134" rx="53" ry="13" fill="#ca9477"/><path d="M38 158V138C38 92 142 92 142 138V158" fill="none" stroke="#4b493b" strokeWidth="13" strokeLinecap="round"/><rect x="29" y="142" width="23" height="36" rx="10" fill="#5c5b48"/><rect x="128" y="142" width="23" height="36" rx="10" fill="#5c5b48"/><circle cx="73" cy="162" r="4" fill="#413a32"/><circle cx="107" cy="162" r="4" fill="#413a32"/><path d="M76 177Q90 191 104 177" fill="none" stroke="#413a32" strokeWidth="4" strokeLinecap="round"/></svg>;}
