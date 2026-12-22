'use client';

import {useEffect,useMemo,useRef,useState} from 'react';
import {typingGlyphs} from '../lib/typing';
import {useStudio} from './studio-context';

/** Reserve the complete layout while revealing visible graphemes on scroll. */
export function TypingHeading({id,text}:{id:string;text:string}){
  const heading=useRef<HTMLHeadingElement>(null);
  const total=useMemo(()=>typingGlyphs(text).length,[text]);
  const [visible,setVisible]=useState(id==='story-title'?0:total);
  const [status,setStatus]=useState<'waiting'|'typing'|'done'>('waiting');
  const studio=useStudio();const ready=studio?.ready;const reduced=studio?.reducedMotion;
  const claim=studio?.claimHeading;const sound=studio?.setHeadingTyping;
  useEffect(()=>{
    if(!ready||!heading.current)return;
    let frame=0;let intro:ReturnType<typeof setTimeout>|undefined;let settle:ReturnType<typeof setTimeout>|undefined;let started=false;let finished=false;let disposed=false;
    const finish=()=>{if(disposed||finished)return;finished=true;cancelAnimationFrame(frame);clearTimeout(intro);clearTimeout(settle);setVisible(total);setStatus('done');sound?.(id,false);};
    const begin=()=>{
      if(disposed||started)return;started=true;
      const firstAppearance=claim?.(id);if(id!=='story-title'||reduced||!firstAppearance){finish();return;}
      // Let the section's soft pop settle before its heading begins typing.
      intro=setTimeout(()=>{
        if(disposed||finished)return;setStatus('typing');sound?.(id,true);const start=performance.now();
        const tick=(now:number)=>{if(disposed||finished)return;const count=Math.min(total,1+Math.floor((now-start)/38));setVisible(count);if(count<total)frame=requestAnimationFrame(tick);else settle=setTimeout(finish,100);};
        frame=requestAnimationFrame(tick);
      },600);
    };
    const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting)begin();else if(started)finish();}},{threshold:.25}):null;
    if(observer)observer.observe(heading.current);else begin();
    const visibility=()=>{if(document.hidden&&started)finish();};document.addEventListener('visibilitychange',visibility);
    return()=>{disposed=true;observer?.disconnect();document.removeEventListener('visibilitychange',visibility);cancelAnimationFrame(frame);clearTimeout(intro);clearTimeout(settle);sound?.(id,false);};
  },[id,total,ready,reduced,claim,sound]);

  let index=0;
  const words=text.split(/(\s+)/u).map((word,wordIndex)=>{
    if(word.includes('\n')){index+=typingGlyphs(word).length;return <br key={wordIndex}/>;}
    if(/^\s+$/u.test(word)){index+=word.length;return word;}
    return <span className="typing-word" key={wordIndex}>{typingGlyphs(word).map(glyph=>{const n=index++;return <span key={n} className={'typing-glyph'+(n<visible?' is-visible':'')} data-character={n}>{glyph}</span>;})}</span>;
  });
  return <h2 ref={heading} className="typing-heading" data-typing-id={id} data-typing-state={status} aria-label={text.replace(/\n/g,' ')}><span aria-hidden="true">{words}</span></h2>;
}
