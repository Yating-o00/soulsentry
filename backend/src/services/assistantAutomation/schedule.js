import { z } from 'zod';
// Calendar matching uses Intl, independent of the server timezone. Gap times
// are skipped; repeated local minutes fire only at their first occurrence.
export const scheduleSchema=z.object({
  timezone:z.string().refine(value=>{try{new Intl.DateTimeFormat('en',{timeZone:value}).format();return true;}catch{return false;}},'Invalid timezone'),
  cadence:z.enum(['daily','weekly','monthly']), time:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  weekday:z.number().int().min(0).max(6).optional(), day:z.number().int().min(1).max(31).optional(),
}).strict().superRefine((v,ctx)=>{if((v.cadence==='weekly'&&v.weekday==null)||(v.cadence==='monthly'&&v.day==null))ctx.addIssue({code:'custom',message:'Missing calendar day'});});
const formatters=new Map();
function local(date,timezone) {
  if(!formatters.has(timezone))formatters.set(timezone,new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
  return Object.fromEntries(formatters.get(timezone).formatToParts(date).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
}
export function nextOccurrence(raw,after) {
  const s=scheduleSchema.parse(raw), start=local(new Date(after),s.timezone);
  const dayStart=Date.UTC(+start.year,+start.month-1,+start.day);
  for(let offset=0;offset<370;offset++) {
    const calendar=new Date(dayStart+offset*86400000);
    if(s.cadence==='weekly'&&calendar.getUTCDay()!==s.weekday)continue;
    if(s.cadence==='monthly'&&calendar.getUTCDate()!==s.day)continue;
    const date=calendar.toISOString().slice(0,10), [hour,minute]=s.time.split(':').map(Number);
    const target=Date.parse(`${date}T${s.time}:00Z`);
    // Discover offsets on both sides of a potential DST transition.
    const candidates=new Set();
    for(const delta of [-36,0,36]) {
      const sample=target+delta*3600000,p=local(new Date(sample),s.timezone);
      const wall=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
      const candidate=target-(wall-sample);
      const got=local(new Date(candidate),s.timezone);
      if(`${got.year}-${got.month}-${got.day}`===date && +got.hour===hour && +got.minute===minute)candidates.add(candidate);
    }
    const first=Math.min(...candidates);
    if(Number.isFinite(first)&&first>+new Date(after))return new Date(first);
  }
  throw new Error('No next occurrence');
}
