import {assertRequestLease} from "../assistantReplay.js";
import {z} from 'zod';
import {defineCapability} from './capability.js';
import {planCommitmentWithKimi} from '../planCommitment.js';
import {resolvePlanningRequest,loadPlanningBusy,validateScheduledSessions} from '../taskHarness.js';
import {assertAICredits,chargeAICredits,usageCost} from '../aiCredits.js';
import {stableHash} from '../assistantReplay.js';
import {checkSchedule} from '../scheduleCapability.js';

export function scheduleCapabilities(db){
 const request=z.object({goal:z.string().min(1).max(200),horizon_days:z.number().int().min(2).max(90).nullable(),daily_minutes:z.number().int().min(10).max(180).nullable(),preferences:z.string().max(2000).nullable().optional()}).strict();
 const draft=defineCapability({name:'schedule_draft',effect:'read',description:'仅在用户要把活动排入具体日期时生成个人执行日程。方法、方案和周期机制不调用。缺必要时长时返回澄清，不写约定。',input:request,
 modelInput:{type:'object',required:['goal','horizon_days','daily_minutes'],properties:{goal:{type:'string'},horizon_days:{type:['integer','null']},daily_minutes:{type:['integer','null']},preferences:{type:['string','null']}}},
 async execute(args,{actorId,signal,history=[],memories={},currentTime,timezone='Asia/Shanghai',onUsage}){
  await assertAICredits(actorId,1,'schedule_draft');
  const now=currentTime?new Date(currentTime):new Date();
  const texts=history.filter(m=>m.role==='user').map(m=>m.content);
  const resolved=resolvePlanningRequest(args,texts.length?texts:[args.goal],[...(memories.profile??[]),...(memories.retrieved??[])],now,timezone);
  if(resolved.clarification)return [{id:'schedule-clarification',question:resolved.clarification.fallback,reasonCode:'MISSING_CAPABILITY_INPUT',field:resolved.clarification.field,blockingAction:'schedule_draft'}];
  const constraints={...resolved.constraints,busy:await loadPlanningBusy(db,actorId,resolved.constraints)};
  const planned=await planCommitmentWithKimi({goal:args.goal,horizonDays:args.horizon_days,dailyMinutes:resolved.request.daily_minutes,preferences:args.preferences,constraints,now,signal,onModelUsage:async report=>{
    onUsage?.(report);
    if(report.usage){const {cost}=usageCost(report.usage);await chargeAICredits({userId:actorId,cost,feature:'schedule_draft'});}
  }});
  if(planned.source==='fallback'||validateScheduledSessions(planned,constraints).length)throw Object.assign(new Error('Schedule invalid'),{code:'INVALID_PLAN'});
  const value={extracted:{type:'plan',plan_request:resolved.request,plan:planned},constraints};
  const version=stableHash(value);return [{id:version,version,...value}];
 }
 });
 const confirm=defineCapability({name:'confirm_schedule',effect:'write',deliveryKind:'schedule',evidenceFrom:['schedule_draft'],description:'确认并保存本轮 schedule_draft 中经校验的日程，使用读取返回的 id/version。',input:z.object({id:z.string(),version:z.string(),draft:z.unknown().optional()}).strict(),
 modelInput:{type:'object',properties:{id:{type:'string'},version:{type:'string'}},required:['id','version']},
 async prepare(args,{actorId,evidence}){
  const found=evidence.find(e=>e.id===args.id&&e.version===args.version&&e.extracted?.plan);
  if(!found)throw Object.assign(new Error('Missing draft'),{code:'precondition_changed'});
  const {errors}=await checkSchedule({plan:found.extracted.plan,constraints:found.constraints},{db,actorId});
  if(errors.length)throw Object.assign(new Error('Schedule changed'),{code:'precondition_changed'});
  return {preparedArgs:{id:args.id,version:args.version,draft:{extracted:found.extracted,constraints:found.constraints}},preview:{...found.extracted.plan,markdown:`时区 ${found.constraints.timezone??'Asia/Shanghai'}\n${found.extracted.plan.parent.title}\n\n${found.extracted.plan.children.map(child=>`${child.date} ${child.start_time}–${child.end_time} ${child.title}`).join("\n")}`}};
 },
 async execute(args,{actorId,operationId,...requestContext}){
  if(!args.draft)throw new Error('Missing prepared draft');
  const proposalId=`schedule:${stableHash([actorId,operationId])}`;
  await db.$transaction(async tx=>{await assertRequestLease(tx,requestContext);return tx.companionMessage.upsert({where:{id:proposalId},create:{id:proposalId,userId:actorId,role:'assistant',content:'日程确认记录，实际保存结果以执行回执为准',meta:{planProposal:true,planTitle:args.draft.extracted.plan.parent.title,planDraft:args.draft}},update:{}});});
  const {confirmSchedule}=await import('../scheduleCapability.js');
  const {saveTaskPlan}=await import('../../routes/tasks.js');
  const result=await confirmSchedule(proposalId,{actorId,db,savePlan:input=>saveTaskPlan(actorId,{...input,requestContext})});
  if(!result||result.status>=400)throw Object.assign(new Error('Schedule conflict'),{code:'precondition_changed'});
 },
 async verify(args,{actorId,operationId}){
  const proposalId=`schedule:${stableHash([actorId,operationId])}`;
  const {createHash}=await import('node:crypto');
  const key=createHash('sha256').update(`${actorId}:companion:${proposalId}`).digest('hex');
  const record=await db.task.findFirst({where:{id:key,userId:actorId}});
  return record?{operationId,record:{id:record.id,title:record.title}}:null;
 }});
 return [draft,confirm];
}
