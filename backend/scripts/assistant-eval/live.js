import {fork} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {variants} from './fixtures.js';
const option=(name,fallback)=>{const i=process.argv.indexOf(name);return i<0?fallback:process.argv[i+1];};
const checkout=resolve(option('--checkout','.')),out=resolve(option('--out','assistant-live-report.json'));
const provider=option('--provider','deepseek'),repeats=Number(option('--repeats','3'));
if(!['kimi','deepseek'].includes(provider)||!Number.isInteger(repeats)||repeats<1||repeats>10)throw new Error('Invalid live eval configuration');
if(!(provider==='deepseek'?process.env.DEEPSEEK_API_KEY:(process.env.KIMI_API_KEY||process.env.MOONSHOT_API_KEY)))throw new Error('Live provider key is not configured');
const cases=[...variants,'设计一个宠物用品订购机制，列具体物品与建议周期，生产厂商和店铺由我填写','帮我排一周训练日程，我还没告诉你每次能用多少时间'];
const trials=[];
for(let index=0;index<cases.length;index++)for(let repeat=0;repeat<repeats;repeat++){
 const dir=await mkdtemp(join(tmpdir(),'soulsentry-assistant-live-'));
 const child=fork(fileURLToPath(new URL('./live-child.js',import.meta.url)),[checkout,join(dir,'eval.db')],{cwd:join(checkout,'backend'),silent:true,env:{...process.env,NODE_ENV:'test',DATABASE_URL:`file:${join(dir,'eval.db')}`,JWT_SECRET:'synthetic-assistant-live-only',CHAT_AI_PROVIDER:provider,GENERAL_ASSISTANT_ENABLED:option('--enabled','1'),MEMORY_LEARNING_ENABLED:'0',MEMORY_HYBRID_ENABLED:'0'}});
 // Provider stderr/stdout may contain operational metadata. Never echo it or credentials.
 child.stdout.resume();child.stderr.resume();
 try{
  const ready=await Promise.race([once(child,'message').then(([v])=>v),once(child,'exit').then(()=>{throw new Error('Eval child failed before ready');}),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Eval startup timeout')),30000).unref())]);
  const started=Date.now();
  const response=await fetch(ready.base+'/api/companion/messages',{method:'POST',headers:{authorization:`Bearer ${ready.token}`,'content-type':'application/json'},body:JSON.stringify({content:cases[index]}),signal:AbortSignal.timeout(120000)});
  const data=await response.json();
  child.send({type:'count'});const [counts]=await once(child,'message');
  trials.push({case:index,repeat,input:cases[index],provider,httpStatus:response.status,elapsedMs:Date.now()-started,reply:data.reply?.content,workflow:data.workflow,counts});
  await writeFile(out,JSON.stringify({provider,repeats,checkout,trials},null,2));
 }finally{
  if(child.exitCode==null){child.send({type:'stop'});await Promise.race([once(child,'exit'),new Promise(resolve=>setTimeout(()=>{child.kill();resolve();},5000).unref())]);}
  await rm(dir,{recursive:true,force:true});
 }
}
console.log(JSON.stringify({provider,trials:trials.length,report:out}));
