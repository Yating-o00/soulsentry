import {assertRequestLease} from "../assistantReplay.js";
import {z} from 'zod';
import {defineCapability} from './capability.js';

export function createCapabilities(db){
 const input=z.object({title:z.string().trim().min(1).max(200),description:z.string().max(100000).default(''),reminderAt:z.string().datetime({offset:true}).optional(),kind:z.enum(['task','note','link'])}).strict().refine(args=>args.kind==='task'||!args.reminderAt,'Only tasks support reminders');
 return [defineCapability({name:'create_record',effect:'write',requiresEvidence:false,input,
  description:'按用户明确请求创建一条约定、心签或资料链接。单次提醒使用 reminderAt，不需要每日分钟数。内容草案无需创建业务记录。',
  modelInput:{type:'object',required:['title','kind'],properties:{title:{type:'string'},description:{type:'string'},kind:{enum:['task','note','link']},reminderAt:{type:'string',description:'带显式时区的ISO时间，仅用户要求提醒时填写'}}},
  prepare(args){return {title:args.title,summary:`创建${args.kind==='task'?'约定':'心签'}「${args.title}」${args.reminderAt?`，提醒时间 ${args.reminderAt}`:''}。\n${args.description}`,kind:args.kind,description:args.description,reminderAt:args.reminderAt??null};},
  async execute(args,{actorId,operationId,...requestContext}){
   await db.$transaction(async tx=>{
    await assertRequestLease(tx,requestContext);
    if(await tx.assistantOperation.findFirst({where:{id:operationId,userId:actorId,kind:'create_record'}}))return;
    let record;
    if(args.kind==='task')record=await tx.task.create({data:{userId:actorId,title:args.title,description:args.description,reminderTime:args.reminderAt?new Date(args.reminderAt):null,dueAt:args.reminderAt?new Date(args.reminderAt):null}});
    else record=await tx.note.create({data:{userId:actorId,title:args.title,content:args.description,plainText:args.description}});
    await tx.assistantOperation.create({data:{id:operationId,userId:actorId,kind:'create_record',result:{id:record.id,title:record.title,kind:args.kind}}});
   });
  },
  async verify(_args,{actorId,operationId}){
   const op=await db.assistantOperation.findFirst({where:{id:operationId,userId:actorId,kind:'create_record'}});
   if(!op)return null;
   const record=op.result.kind==='task'?await db.task.findFirst({where:{id:op.result.id,userId:actorId,deletedAt:null}}):await db.note.findFirst({where:{id:op.result.id,userId:actorId}});
   return record?{operationId,record:op.result}:null;
  }
 })];
}
