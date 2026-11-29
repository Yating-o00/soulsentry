import {z} from 'zod';
import {defineCapability} from './capability.js';
import {stableHash,assertRequestLease} from '../assistantReplay.js';
const version=record=>stableHash(record);
const invalid=()=>{throw Object.assign(new Error('Record changed'),{code:'precondition_changed'});};
export function recordCapabilities(db){
 const read=defineCapability({name:'find_records',effect:'read',description:'查找本人约定或心签，用于修改标题、正文、提醒或删除。返回记录版本；不查询其他账号。',input:z.object({kind:z.enum(['task','note']),query:z.string().min(1).max(200)}).strict(),modelInput:{type:'object',properties:{kind:{enum:['task','note']},query:{type:'string'}},required:['kind','query']},
 async execute({kind,query},{actorId}){
  const table=kind==='task'?db.task:db.note;
  const records=await table.findMany({where:{userId:actorId,title:{contains:query},deletedAt:null},take:30});
  return records.map(record=>({id:record.id,kind,title:record.title,content:kind==='task'?record.description:record.content,version:version(record)}));
 }});
 const schema=z.object({kind:z.enum(['task','note']),id:z.string(),version:z.string(),changes:z.object({title:z.string().min(1).max(200).optional(),content:z.string().max(100000).optional(),reminderAt:z.string().datetime({offset:true}).optional(),delete:z.boolean().optional(),priority:z.enum(['high','medium','low']).optional()}).strict()}).strict();
 const update=defineCapability({name:'update_record',effect:'write',description:'修改或删除本人已有约定或心签。先查 find_records，再以版本生成提案；确认时原子复验。删除心签保留恢复副本。',input:schema,modelInput:{type:'object',required:['kind','id','version','changes'],properties:{kind:{enum:['task','note']},id:{type:'string'},version:{type:'string'},changes:{type:'object',properties:{title:{type:'string'},content:{type:'string'},reminderAt:{type:'string'},delete:{type:'boolean'}}}}},
 prepare(args,{evidence}){const source=evidence.find(e=>e.id===args.id&&e.kind===args.kind&&e.version===args.version);if(!source)invalid();return {summary:`${args.changes.delete?'删除':'修改'}「${source.title}」：${Object.entries(args.changes).map(([field,value])=>`${field}: ${value}`).join('；')}`,before:source,changes:args.changes};},
 async execute(args,{actorId,operationId,...requestContext}){
  await db.$transaction(async tx=>{
   await assertRequestLease(tx,requestContext);
   if(await tx.assistantOperation.findFirst({where:{id:operationId,userId:actorId}}))return;
   const table=args.kind==='task'?tx.task:tx.note;
   const record=await table.findFirst({where:{id:args.id,userId:actorId}});
   if(!record||version(record)!==args.version)invalid();
   const {title,content,reminderAt,delete:remove,priority}=args.changes;
   let updated;
   if(remove&&args.kind==='note')updated=await table.update({where:{id:args.id},data:{deletedAt:new Date(),status:'DELETED'}});
   else updated=await table.update({where:{id:args.id},data:{...(title?{title}:{}),...(content!==undefined?(args.kind==='task'?{description:content}:{content,plainText:content}):{}),...(reminderAt&&args.kind==='task'?{dueAt:new Date(reminderAt),reminderTime:new Date(reminderAt)}:{}),...(priority&&args.kind==='task'?{priority}:{}),...(remove?{deletedAt:new Date()}:{} )}});
   await tx.assistantOperation.create({data:{id:operationId,userId:actorId,kind:'update_record',result:JSON.parse(JSON.stringify({record:{id:updated.id,title:updated.title??record.title,deleted:!!remove},...(remove?{restore:record}:{})}))}});
  });
 },
 async verify(_args,{actorId,operationId}){const op=await db.assistantOperation.findFirst({where:{id:operationId,userId:actorId,kind:'update_record'}});return op?{operationId,record:op.result.record}:null;}
 });return [read,update];
}
