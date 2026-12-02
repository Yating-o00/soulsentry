import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sourceSnapshot} from './source-snapshot.js';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {liveCases} from './live-cases.js';
import {gradeTrialV2,gradingVersion} from './grading-v2.js';
import {summarizeTrials} from './live-summary.js';
import {startLiveSession} from './live-session.js';
const option=(name,fallback)=>{const i=process.argv.indexOf(name);return i<0?fallback:process.argv[i+1];};
const checkout=resolve(option('--checkout','.')),out=resolve(option('--out',join(tmpdir(),`assistant-live-v2-${randomUUID()}.json`))),provider=option('--provider','deepseek'),repeats=Number(option('--repeats','3')),concurrency=Number(option('--concurrency','1'));
if(!['kimi','deepseek'].includes(provider)||!Number.isInteger(repeats)||repeats<1||!Number.isInteger(concurrency)||concurrency<1||concurrency>3)throw new Error('Invalid live configuration');
if(!(provider==='deepseek'?process.env.DEEPSEEK_API_KEY:process.env.KIMI_API_KEY||process.env.MOONSHOT_API_KEY))throw new Error('Real model key missing');
const fixtures=liveCases.map(f=>f.id==='household-2'?{...f,category:'template',minimumRows:undefined}:f);
const cases=option('--only','')?fixtures.filter(f=>option('--only','').split(',').includes(f.id)):fixtures;
if(!cases.length)throw new Error('No matching cases');
const report={concurrency,provider,model:process.env.DEEPSEEK_MODEL??'default',checkout,source:sourceSnapshot(checkout),gradingVersion,referenceClock:'2026-11-16T00:00:00Z',trials:cases.flatMap(f=>Array.from({length:repeats},(_,repeat)=>({case:f.id,category:f.category,repeat,input:f.input,state:'not_run'})))};
let saveQueue=Promise.resolve();
const save=()=>{const snapshot=JSON.stringify({...report,summary:summarizeTrials(report.trials.map(t=>({...t,grade:t.grade??{pass:false}})))},null,2);saveQueue=saveQueue.then(()=>writeFile(out,snapshot));return saveQueue;};
await save();
async function runTrial(trial){
 let session;trial.state='running';await save();const started=performance.now();
 try{
  session=await startLiveSession(checkout,{provider,enabled:option('--enabled','1')});
  const result=await session.post({content:trial.input,request_id:randomUUID()});
  const counts=await session.command({type:'count'});const data=result.data;
  Object.assign(trial,{state:'finished',httpStatus:result.status,response:data,reply:data.reply?.content,workflow:data.workflow,counts,usage:data.workflow?.usage??null,actualAttempts:data.ai?.attempts??[],actualModels:[...new Set((data.ai?.attempts??[]).map(a=>a.model))],grade:gradeTrialV2(cases.find(c=>c.id===trial.case),data,counts,result.status)});
 }catch(error){Object.assign(trial,{state:'failed',error:error.code??error.name,grade:{pass:false,reasons:['trial_execution_failure']}});}
 finally{trial.elapsedMs=performance.now()-started;try{await session?.close();}catch{trial.cleanupFailed=true;}await save();}
}
let cursor=0;await Promise.all(Array.from({length:concurrency},async()=>{while(cursor<report.trials.length){const trial=report.trials[cursor++];await runTrial(trial);}}));
report.complete=report.trials.every(t=>t.state==='finished');report.sourceUnchanged=sourceSnapshot(checkout).treeDigest===report.source.treeDigest;report.diagnosticPass=report.complete&&report.trials.every(t=>t.grade.pass);report.gate=report.sourceUnchanged&&!option('--only','')&&repeats>=3&&report.complete&&report.trials.every(t=>t.grade.pass);await save();
console.log(JSON.stringify({trials:report.trials.length,passed:report.trials.filter(t=>t.grade?.pass).length,complete:report.complete,gate:report.gate}));
if(!report.gate)process.exitCode=1;
