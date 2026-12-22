'use client';
import {useLanguage} from './language-provider';
import {useStudio} from './studio-context';

import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowRight,ArrowUpRight,Guitar,HandHeart,Headphones,Mic,Music2,Piano,Settings2,ShieldCheck} from 'lucide-react';
import {HeadphonePlant,PopIn} from './studio-experience';
import {TypingHeading} from './typing-heading';
import {writeEntryIntent,type EntryIntent} from '../lib/entry-intent';

type Props={onPerform:()=>void;onListen:()=>void;onJoin:()=>void;onTour:()=>void;onCommunity:()=>void;onSafety:()=>void;onStyle:(style:string)=>void;onEntranceChange:(active:boolean)=>void};
const sounds=[
  {title:'Soft strings, big feelings.',kind:'Acoustic',image:'clay-guitar.webp',alt:'A handmade peach clay guitar resting on a sage cushion',description:'A few familiar chords. A song that feels like home.',icon:Guitar,modal:'Acoustic'},
  {title:'A few keys to somewhere.',kind:'Piano',image:'clay-piano.webp',alt:'A miniature sage clay piano with peach headphones and a soft stool',description:'Quiet melodies, little discoveries, and a moment to slow down.',icon:Piano,modal:'Piano'},
  {title:'Something only you could play.',kind:'Originals',image:'clay-originals.webp',alt:'An open clay songwriting notebook, peach pencil and sage microphone',description:'Unfinished songs and new sounds. There’s room for all of it.',icon:Music2,modal:'Originals'},
];

export function ClayHome(props:Props){
  const {t}=useLanguage();
  const studio=useStudio();
  const [phase,setPhase]=useState<'menu'|'moving'|'ready'>('menu');
  const [filter,setFilter]=useState('All sounds');
  const [note,setNote]=useState<{id:number;instrument:string}|null>(null);
  const nextNote=useRef(0);
  const heading=useRef<HTMLHeadingElement>(null);
  const moveFocus=useRef(false);
  const initialized=useRef(false);
  const onEntranceChange=useRef(props.onEntranceChange);onEntranceChange.current=props.onEntranceChange;
  useEffect(()=>{if(initialized.current)return;initialized.current=true;let visited=false;try{visited=sessionStorage.getItem('encore-studio-entered')==='yes';}catch{}if(visited){setPhase('ready');onEntranceChange.current(false);}},[]);
  useEffect(()=>{if(phase!=='moving')return;const timer=setTimeout(()=>{setPhase('ready');onEntranceChange.current(false);},studio?.reducedMotion?0:1250);return()=>clearTimeout(timer);},[phase,studio?.reducedMotion]);
  useLayoutEffect(()=>{if(phase==='ready'&&moveFocus.current){moveFocus.current=false;heading.current?.focus({preventScroll:true});}},[phase]);
  useEffect(()=>{if(phase==='ready')studio?.reveal('homepage-hero');},[phase]);
  useEffect(()=>{if(!note)return;const timer=setTimeout(()=>setNote(null),950);return()=>clearTimeout(timer);},[note]);
  function enter(withSound:boolean){if(phase!=='menu')return;moveFocus.current=true;if(withSound){if(!studio?.settings.music)studio?.toggleMusic();else studio?.startMusic();}else studio?.enterQuietly();try{sessionStorage.setItem('encore-studio-entered','yes');}catch{}setPhase(studio?.reducedMotion?'ready':'moving');if(studio?.reducedMotion)onEntranceChange.current(false);}
  function choose(role:'musician'|'listener',extra:Partial<EntryIntent>={}){try{writeEntryIntent(sessionStorage,{...extra,role});}catch{}if(role==='musician')props.onPerform();else props.onListen();}
  function discover(kind:string){if(kind==='Originals'){props.onStyle('Originals');return;}choose('listener',kind==='Piano'?{instruments:['Piano']}:{genres:['Acoustic']});}
  function play(instrument:'guitar'|'piano'|'drums'){setNote({id:++nextNote.current,instrument});studio?.instrument(instrument);}

  return <main className={'clay-home studio-phase-'+phase}>
    <section className="studio-hero" aria-label={t(phase==='menu'?'Welcome to Encore':'Your little music studio')}>
      {phase!=='ready'&&<div className="studio-opening-menu" aria-hidden={phase==='moving'}>
        <span className="studio-menu-intro">{t("Your little corner of music")}</span><h1>{t("encore")}<span>.</span></h1><p>{t("Meet someone for a private, live,")}<br/>{t("one-to-one music session.")}</p>
        <div className="studio-menu-actions entry-role-actions"><button className="button primary" onClick={()=>choose('musician')} disabled={phase==='moving'}><Mic size={18}/>{t("I want to perform")}</button><button className="button outlined" onClick={()=>choose('listener')} disabled={phase==='moving'}><Headphones size={18}/>{t("I’m here to listen")}</button><button className="text-link entry-tour" onClick={props.onTour} disabled={phase==='moving'}>{t("Try the interactive tour")} <ArrowUpRight size={17}/></button></div><div className="entry-sound-options" aria-label={t("Explore the studio")}><span>{t("Or explore the studio")}</span><div><button onClick={()=>enter(true)} disabled={phase==='moving'||!studio?.ready}>{t("Enter with sound")}</button><button onClick={()=>enter(false)} disabled={phase==='moving'||!studio?.ready}>{t("Enter quietly")}</button></div></div>
        <span className="studio-entry-caption">{t("Free to join · Camera optional · Separate age groups")}</span>
      </div>}
      <div className="studio-hero-introduction" aria-hidden={phase!=='ready'} inert={phase!=='ready'}>
        <span className="studio-overline"><span/>{t("Good music. Real people.")}<span/></span>
        <h1 ref={heading} tabIndex={-1}>{t("A little less scrolling.")}<br/>{t("A little more listening.")}</h1>
        <p>{t("Private, live music. One musician and one listener. Your camera is optional.")}</p>
      </div>
      <div className="studio-scene" aria-label={t("A cozy handmade music studio")}>
        <div className="studio-artwork">
          <img className="studio-room-angle" src="/images/studio-angle-cutout.webp" alt="An angled clay music studio with guitar, piano, drums and smiling plants wearing headphones" width="1440" height="960" fetchPriority="high"/>
          <img className="studio-room-front" src="/images/studio-front-cutout.webp" alt="The front of the clay music studio, ready for a little music" width="1440" height="960" fetchPriority="high"/>
        </div>
        {(['guitar','piano','drums'] as const).map(name=><button key={name} className={'instrument-spot instrument-'+name+(note?.instrument===name?' instrument-playing':'')} aria-label={'Play the '+name} disabled={phase!=='ready'} onClick={()=>play(name)}><span className="instrument-label">{name==='guitar'?<Guitar size={15}/>:name==='piano'?<Piano size={15}/>:<Music2 size={15}/>} {name}</span>{note?.instrument===name&&<span key={note.id} className="floating-music-note" aria-hidden="true">♪</span>}</button>)}
      </div>
      <div className="studio-hero-actions" aria-hidden={phase!=='ready'} inert={phase!=='ready'}><div><button className="button primary" onClick={()=>choose('musician')}><Mic size={18}/>{t("I want to perform")}</button><button className="button outlined" onClick={()=>choose('listener')}><Headphones size={18}/>{t("I’m here to listen")}</button></div><p><button className="text-link" onClick={props.onTour}>{t("Try the interactive tour")} <ArrowUpRight size={16}/></button></p></div>
    </section>
    {phase==='ready'&&<>
      <section className="clay-story site-width" id="how-it-works">
        <PopIn id="connection-story"><div className="clay-section-intro"><span className="clay-caption">{t("A connection, not a competition")}</span><TypingHeading id="story-title" text={t("One song. Two people.\nA little connection.")}/><p>{t("You don’t need a following to move someone.")}<br/>{t("You just need someone who’s listening.")}</p></div>
          <div className="clay-story-steps">
            <article><div className="story-object story-mic"><Mic size={66} strokeWidth={1.5}/><i>♪</i></div><span className="story-step-number">01</span><h3>{t("Bring your music.")}</h3><p>{t("A favorite, an original, or the song you’re still figuring out.")}</p></article>
            <article><div className="story-object"><HeadphonePlant/></div><span className="story-step-number">02</span><h3>{t("Find your listener.")}</h3><p>{t("A shared musical mood. A real person. Just the two of you.")}</p></article>
            <article><div className="story-object story-applause"><HandHeart size={72} strokeWidth={1.4}/><i>✧</i></div><span className="story-step-number">03</span><h3>{t("Leave a little lighter.")}</h3><p>{t("A request, a little applause, a moment that stays with you.")}</p></article>
          </div>
        </PopIn>
      </section>
      <section className="clay-sounds site-width" id="sounds"><PopIn id="music-shelf"><div className="clay-section-heading"><div><span className="clay-caption">{t("Find your kind of feeling")}</span><TypingHeading id="sounds-title" text={t("What does today sound like?")}/></div><button className="text-link" onClick={props.onTour}>{t("Take a look inside")} <ArrowUpRight size={17}/></button></div>
        <div className="clay-filters" role="group" aria-label={t("Music styles")}>{['All sounds','Acoustic','Piano','Originals'].map(style=><button key={t(style)} className={'clay-filter '+(filter===style?'selected':'')} aria-pressed={filter===style} onClick={()=>setFilter(style)}>{style==='All sounds'&&<Music2 size={15}/>} {t(style)}</button>)}</div>
        <div className="clay-sound-grid">{sounds.filter(sound=>filter==='All sounds'||filter===sound.kind).map(sound=><button className="clay-sound-card" key={t(sound.kind)} onClick={()=>discover(sound.kind)}><span className="clay-sound-art"><img src={'/images/'+sound.image} alt={sound.alt} width="680" height="453" loading="lazy"/></span><span className="clay-sound-kind"><sound.icon size={15}/>{t(sound.kind)}<ArrowUpRight size={19}/></span><h3>{t(sound.title)}</h3><p>{t(sound.description)}</p></button>)}</div>
        <p className="clay-discovery-note">{t("A few ways to find your people. Actual matches depend on who’s in the room.")}</p>
      </PopIn></section>
      <section className="clay-preview site-width"><PopIn id="room-invitation"><div className="clay-preview-layout"><div className="clay-preview-copy"><span className="clay-caption">{t("A small stage, just for you")}</span><TypingHeading id="preview-title" text={t("A real person.\nA real little moment.")}/><p>{t("Make a song request, share a hello, and let someone know their music mattered.")}</p><button className="button primary" onClick={props.onTour}>{t("Take a look inside")} <ArrowRight size={17}/></button></div><div className="clay-preview-art"><div className="clay-preview-stage"><div className="clay-preview-badge"><span/>{t("Interactive tour")}</div><HeadphonePlant/><span className="preview-note note-one">♪</span><span className="preview-note note-two">♫</span></div><div className="clay-request-slip"><Music2 size={22}/><div><span>{t("It starts with a song")}</span><strong>{t("“Can you play my favorite?”")}</strong></div><HandHeart size={21}/></div><span className="clay-preview-footnote">{t("Requests. A hello. A little appreciation.")}</span></div></div></PopIn></section>
      <section className="clay-community site-width"><PopIn id="community"><div className="clay-community-layout"><div><ShieldCheck size={28}/><TypingHeading id="community-title" text={t("Good music needs\na good space.")}/><p>{t("Separate age groups. Respect at every volume.")}<br/>{t("Leave or report whenever you need.")}</p><button className="text-link" onClick={props.onSafety}>{t("How we look after each other")} <ArrowUpRight size={17}/></button></div><div className="clay-community-note"><HeadphonePlant/><p>{t("Beginners belong here.")}<br/>{t("So do imperfect notes.")}</p><button className="text-link" onClick={props.onCommunity}>{t("The idea behind Encore")} <ArrowUpRight size={16}/></button></div></div></PopIn></section>
      <section className="clay-closing site-width"><PopIn id="last-note"><span className="clay-closing-note" aria-hidden="true">♪</span><TypingHeading id="closing-title" text={t("Someone’s favorite moment\ncould be your next song.")}/><button className="button primary" onClick={props.onJoin}>{t("Find my music connection")} <ArrowRight size={18}/></button><p>{t("Free to join. Made for music. Connecting across the world.")}</p></PopIn></section>
    </>}
  </main>;
}
