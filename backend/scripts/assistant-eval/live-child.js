import {readFile} from 'node:fs/promises';
import {mock} from "node:test";
// Run the actual HTTP app without cron or production records.
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const [checkout,database]=process.argv.slice(2),backend=join(checkout,'backend');
if(process.env.NODE_ENV!=='test'||!database.includes('soulsentry-assistant-live-'))throw new Error('Synthetic live-eval database required');
const sql=execFileSync(process.execPath,[join(backend,'node_modules/prisma/build/index.js'),'migrate','diff','--from-empty','--to-schema-datamodel',join(backend,'prisma/schema.prisma'),'--script'],{cwd:backend,encoding:'utf8'});
const sqlite=new DatabaseSync(database);sqlite.exec(sql);sqlite.close();
mock.timers.enable({apis:["Date"],now:new Date("2026-11-16T00:00:00Z")});
process.env.ASSISTANT_EVAL_CAPTURE=database+'.decisions.jsonl';
const {prisma}=await import(pathToFileURL(join(backend,'src/lib/prisma.js')));
const {app}=await import(pathToFileURL(join(backend,'src/app.js')));
const {signAccessToken}=await import(pathToFileURL(join(backend,'src/lib/jwt.js')));
const user=await prisma.user.create({data:{aiCredits:10000}});
const server=app.listen(0,'127.0.0.1',()=>process.send({base:`http://127.0.0.1:${server.address().port}`,token:signAccessToken(user),userId:user.id}));
process.on('message',async message=>{
 if(message.type==='count'){
  const own={userId:user.id};
  const state={type:'count',chargedCredits:10000-(await prisma.user.findUnique({where:{id:user.id},select:{aiCredits:true}})).aiCredits,notes:await prisma.note.count({where:own}),tasks:await prisma.task.count({where:own}),executions:await prisma.taskExecution.count({where:own}),enabledRules:prisma.assistantRule?await prisma.assistantRule.count({where:{...own,enabled:true}}).catch(()=>0):0};
  if(prisma.assistantRule){state.rules=await prisma.assistantRule.findMany({where:own});state.events=await prisma.assistantEvent.findMany({where:own});state.deliveries=await prisma.assistantDelivery.findMany({where:own});state.operations=await prisma.assistantOperation.findMany({where:own});state.messages=await prisma.companionMessage.findMany({where:{...own,kind:'proactive'}});}
  state.decisions=await readFile(database+'.decisions.jsonl','utf8').then(s=>s.trim().split('\n').filter(Boolean).map(JSON.parse)).catch(()=>[]);
  process.send(state);
 }
 if(message.type==='advance'){
  const stamp=new Date(message.stamp);mock.timers.reset();mock.timers.enable({apis:['Date'],now:stamp});
  const {tickAutomations}=await import(pathToFileURL(join(backend,'src/services/assistantAutomation/worker.js')));
  try{await tickAutomations(prisma,{now:stamp});process.send({type:'advanced',token:signAccessToken(user)});}catch(error){process.send({type:'error',error:error.code??error.name});}
 }
 if(message.type==='stop'){await new Promise(resolve=>server.close(resolve));await prisma.$disconnect();process.exit(0);}
});
