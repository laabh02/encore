'use client';
import {createContext,useCallback,useContext,useEffect,useState,type ReactNode} from 'react';
import {readLanguage,translate,UI_LANGUAGE_KEY,type UiLanguage} from '../lib/ui-language';
type LanguageContextValue={language:UiLanguage;setLanguage:(language:UiLanguage)=>void;t:(english:string)=>string};
const LanguageContext=createContext<LanguageContextValue>({language:'en',setLanguage:()=>{},t:english=>english});
export function LanguageProvider({children}:{children:ReactNode}){
 const [language,setCurrent]=useState<UiLanguage>('en');
 useEffect(()=>{try{setCurrent(readLanguage(localStorage));}catch{}},[]);
 useEffect(()=>{document.documentElement.lang=language;},[language]);
 const setLanguage=useCallback((next:UiLanguage)=>{if(next!=='en'&&next!=='hi')return;setCurrent(next);try{localStorage.setItem(UI_LANGUAGE_KEY,next);}catch{}},[]);
 const t=useCallback((english:string)=>translate(language,english),[language]);
 return <LanguageContext.Provider value={{language,setLanguage,t}}>{children}</LanguageContext.Provider>;
}
export const useLanguage=()=>useContext(LanguageContext);
export function LanguageSwitch(){const {language,setLanguage}=useLanguage();return <label className="language-switch"><span className="sr-only">Interface language / इंटरफ़ेस की भाषा</span><select aria-label="Interface language / इंटरफ़ेस की भाषा" value={language} onChange={e=>setLanguage(e.target.value as UiLanguage)} style={{width:'auto',minHeight:44,maxWidth:140,padding:'6px 10px'}}><option value="en">English</option><option value="hi">हिन्दी</option></select></label>;}
