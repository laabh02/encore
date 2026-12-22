'use client';

import {createContext,useContext} from 'react';
import type {StudioSettings} from '../lib/studio';

export type Instrument='guitar'|'piano'|'drums';
export type StudioContextValue={ready:boolean;settings:StudioSettings;reducedMotion:boolean;blocked:boolean;playing:boolean;callActive:boolean;trackIndex:number;canGoBack:boolean;musicError:string;selectTrack:(index:number,play?:boolean)=>void;skipTrack:(direction:number)=>void;setMusicVolume:(volume:number)=>void;openSettings:()=>void;toggleMusic:()=>void;enterQuietly:()=>void;startMusic:()=>void;instrument:(name:Instrument)=>void;reveal:(id:string)=>void;claimHeading:(id:string)=>boolean;setHeadingTyping:(id:string,active:boolean)=>void;suspendForCall:(active:boolean)=>void};
export const StudioContext=createContext<StudioContextValue|null>(null);
export function useStudio(){return useContext(StudioContext);}
