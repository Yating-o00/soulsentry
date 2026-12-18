import {z} from 'zod';
import {defineCapability} from './capability.js';
import {startStandaloneBrowserExecution} from '../autoAutomation.js';
import {stableHash} from '../assistantReplay.js';
export function browserCapabilities(db){
 return [defineCapability({name:'start_browser',effect:'write',requiresEvidence:false,description:'启动原有浏览器小助手以打开网页办理用户明确请求的事项。展示原始诉求供确认；回执区分已排队与已启动，不代表网页事项已完成。登录和重要操作由小助手既有交互处理。',input:z.object({goal:z.string().min(1).max(2000)}).strict(),modelInput:{type:'object',properties:{goal:{type:'string'}},required:['goal']},
 prepare({goal}){return {summary:`启动浏览器小助手：${goal}。这里只创建并尝试启动执行单，办理结果将另行回报。`,action:'启动浏览器小助手',goal};},
 async execute({goal},{actorId,operationId,...requestContext}){
  const started=await startStandaloneBrowserExecution({goal,userId:actorId,prisma:db,operationId,requestContext});
  if(!['queued','started'].includes(started.status))throw Object.assign(new Error(started.reason),{code:'invalid_input'});
 },
 async verify(_args,{actorId,operationId}){
  const record=await db.taskExecution.findFirst({where:{id:stableHash(['browser',actorId,operationId]),userId:actorId}});
  return record?{operationId,status:record.executionStatus==='pending'?'queued':'started',executionId:record.id,executionStatus:record.executionStatus}:null;
 }
 })];
}
