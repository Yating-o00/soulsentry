// Wall clocks are interpreted in an explicit IANA zone, independently of the
// host. Reject nonexistent times; choose the first instant in a repeated minute.
const formatters=new Map();
function parts(stamp,timezone){
 if(!formatters.has(timezone))formatters.set(timezone,new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
 return Object.fromEntries(formatters.get(timezone).formatToParts(new Date(stamp)).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
}
export function localDate(stamp,timezone='Asia/Shanghai',offsetDays=0){
 const p=parts(stamp,timezone);return new Date(Date.UTC(+p.year,+p.month-1,+p.day)+offsetDays*86400000).toISOString().slice(0,10);
}
export function localClock(stamp,timezone='Asia/Shanghai'){const p=parts(stamp,timezone);return `${p.hour}:${p.minute}`;}
export function wallTime(date,clock,timezone='Asia/Shanghai'){
 const target=Date.parse(`${date}T${clock}:00Z`),candidates=new Set();
 if(!Number.isFinite(target))return NaN;
 for(const delta of [-36,0,36]){
  const sample=target+delta*3600000,p=parts(sample,timezone);
  const candidate=target-(Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute)-sample);
  if(localDate(candidate,timezone)===date&&localClock(candidate,timezone)===clock)candidates.add(candidate);
 }
 return candidates.size?Math.min(...candidates):NaN;
}

export function localDayStart(date,timezone='Asia/Shanghai'){
 // A calendar date boundary is the first existing instant, which can be 01:00
 // at a midnight DST jump, or the following day for an entirely skipped date.
 const start=Date.parse(`${date}T00:00:00Z`);
 for(let minute=0;minute<=2880;minute++){
  const wall=new Date(start+minute*60000).toISOString(),stamp=wallTime(wall.slice(0,10),wall.slice(11,16),timezone);
  if(Number.isFinite(stamp))return stamp;
 }
 throw new Error('No valid calendar boundary');
}
