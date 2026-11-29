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
const {prisma}=await import(pathToFileURL(join(backend,'src/lib/prisma.js')));
const {app}=await import(pathToFileURL(join(backend,'src/app.js')));
const {signAccessToken}=await import(pathToFileURL(join(backend,'src/lib/jwt.js')));
const user=await prisma.user.create({data:{aiCredits:10000}});
const server=app.listen(0,'127.0.0.1',()=>process.send({base:`http://127.0.0.1:${server.address().port}`,token:signAccessToken(user),userId:user.id}));
process.on('message',async message=>{
 if(message.type==='count')process.send({type:'count',chargedCredits:10000-(await prisma.user.findUnique({where:{id:user.id},select:{aiCredits:true}})).aiCredits,notes:await prisma.note.count({where:{userId:user.id}}),tasks:await prisma.task.count({where:{userId:user.id}}),executions:await prisma.taskExecution.count({where:{userId:user.id}}),enabledRules:prisma.assistantRule?await prisma.assistantRule.count({where:{userId:user.id,enabled:true}}).catch(()=>0):0});
 if(message.type==='stop'){await new Promise(resolve=>server.close(resolve));await prisma.$disconnect();process.exit(0);}
});
