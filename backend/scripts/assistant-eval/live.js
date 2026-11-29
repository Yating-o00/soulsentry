import {summarizeTrials} from './live-summary.js';
import {fork} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {liveCases,gradeTrial} from './live-cases.js';
const option=(name,fallback)=>{const i=process.argv.indexOf(name);return i<0?fallback:process.argv[i+1];};
const checkout=resolve(option('--checkout','.')),out=resolve(option('--out','assistant-live-report.json'));
const provider=option('--provider','deepseek'),repeats=Number(option('--repeats','3'));
if(!['kimi','deepseek'].includes(provider)||!Number.isInteger(repeats)||repeats<1||repeats>10)throw new Error('Invalid live eval configuration');
if(!(provider==='deepseek'?process.env.DEEPSEEK_API_KEY:(process.env.KIMI_API_KEY||process.env.MOONSHOT_API_KEY)))throw new Error('Live provider key is not configured');
const cases=liveCases;
const trials=[];
for(let index=0;index<cases.length;index++)for(let repeat=0;repeat<repeats;repeat++){
 const dir=await mkdtemp(join(tmpdir(),'soulsentry-assistant-live-'));
 const child=fork(fileURLToPath(new URL('./live-child.js',import.meta.url)),[checkout,join(dir,'eval.db')],{cwd:join(checkout,'backend'),silent:true,env:{...process.env,NODE_ENV:'test',DATABASE_URL:`file:${join(dir,'eval.db')}`,JWT_SECRET:'synthetic-assistant-live-only',CHAT_AI_PROVIDER:provider,GENERAL_ASSISTANT_ENABLED:option('--enabled','1'),MEMORY_LEARNING_ENABLED:'0',MEMORY_HYBRID_ENABLED:'0'}});
 // Provider stderr/stdout may contain operational metadata. Never echo it or credentials.
 child.stdout.resume();child.stderr.resume();
 try{
  const ready=await Promise.race([once(child,'message').then(([v])=>v),once(child,'exit').then(()=>{throw new Error('Eval child failed before ready');}),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Eval startup timeout')),30000).unref())]);
  const started=Date.now();
  const response=await fetch(ready.base+'/api/companion/messages',{method:'POST',headers:{authorization:`Bearer ${ready.token}`,'content-type':'application/json'},body:JSON.stringify({content:cases[index].input}),signal:AbortSignal.timeout(120000)});
  const data=await response.json();
  const elapsedMs=Date.now()-started;
  child.send({type:'count'});const [counts]=await once(child,'message');
  trials.push({case:cases[index].id,category:cases[index].category,repeat,input:cases[index].input,requestedProvider:provider,
    actualAttempts:data.ai?.attempts??[],actualProviders:[...new Set((data.ai?.attempts??[]).map(a=>a.provider))],actualModels:[...new Set((data.ai?.attempts??[]).map(a=>a.model))],
    httpStatus:response.status,elapsedMs,reply:data.reply?.content,workflow:data.workflow,usage:data.workflow?.usage??null,counts,grade:gradeTrial(cases[index],data,counts,response.status)});
  await writeFile(out,JSON.stringify({provider,repeats,checkout,referenceClock:"2026-11-16T00:00:00Z",summary:summarizeTrials(trials),trials},null,2));
 }finally{
  if(child.exitCode==null){child.send({type:'stop'});await Promise.race([once(child,'exit'),new Promise(resolve=>setTimeout(()=>{child.kill();resolve();},5000).unref())]);}
  await rm(dir,{recursive:true,force:true});
 }
}
console.log(JSON.stringify({provider,trials:trials.length,report:out}));
