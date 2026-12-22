import {validTimeZone} from './international.ts';
export const PUBLIC_JOIN_KEY='encore-public-join';
function shiftedYear(year:number,month:number,day:number,delta:number){const target=year+delta;const last=new Date(Date.UTC(target,month+1,0)).getUTCDate();return `${String(target).padStart(4,'0')}-${String(month+1).padStart(2,'0')}-${String(Math.min(day,last)).padStart(2,'0')}`;}
/** The selected local birthday boundary matches PostgreSQL calendar-year interval arithmetic. */
export function validateBirthDate(value:string,today=new Date(),timeZone='UTC'):string{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Enter your date of birth.');
 const birth=new Date(value+'T00:00:00Z');if(!Number.isFinite(birth.getTime())||birth.toISOString().slice(0,10)!==value)throw Error('Enter a valid date of birth.');
 if(!validTimeZone(timeZone))throw Error('Choose a valid time zone.');
 if(!Number.isFinite(today.getTime()))throw Error('The current date is unavailable. Try again.');
 const parts=new Intl.DateTimeFormat('en-US',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',numberingSystem:'latn'}).formatToParts(today);const part=(name:string)=>Number(parts.find(p=>p.type===name)?.value);const y=part('year'),m=part('month')-1,d=part('day');const localDay=`${String(y).padStart(4,'0')}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
 if(shiftedYear(birth.getUTCFullYear(),birth.getUTCMonth(),birth.getUTCDate(),13)>localDay||value<shiftedYear(y,m,d,-120))throw Error('Encore is for people aged 13 and over. Check your date of birth.');return value;
}
