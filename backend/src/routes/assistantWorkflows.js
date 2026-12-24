import { Router } from 'express';
import { deliveryStatus } from '../services/assistantAutomation/deliveryStatus.js';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import { editArtifact, editsSchema, renderArtifact } from '../services/agentHarness/deliverable.js';
import { withAssistantReplay, assertRequestLease, requestTaskId } from '../services/assistantReplay.js';

export const assistantWorkflowsRouter=Router();
assistantWorkflowsRouter.use(requireAuth);
assistantWorkflowsRouter.get('/:id',async(req,res)=>{
 const task=await prisma.harnessTask.findFirst({where:{id:req.params.id,userId:req.user.id}});
 if(!task)return res.status(404).json({error:'NOT_FOUND'});
 let {status,artifact,artifactVersion,artifactId,artifacts,proposal,result}=task.data;
 if(req.query.artifact_id){const entry=await prisma.assistantArtifact.findFirst({where:{id:String(req.query.artifact_id),taskId:task.id,userId:req.user.id}});if(!entry)return res.status(404).json({error:'NOT_FOUND'});artifact=entry.data;artifactVersion=entry.version;artifactId=entry.id;}
 return res.json({diagnostics:task.data.checkpoint?.diagnostics,question:task.data.question,clarification:task.data.checkpoint?.clarification,taskId:task.id,revision:task.revision,status,artifact,artifactVersion,artifactId,artifacts,proposal:status==='awaiting_confirmation'?proposal:undefined,result});
});
const patchSchema=z.object({expected_revision:z.number().int().nonnegative(),artifact_id:z.string().uuid().optional(),edits:editsSchema,request_id:z.string().uuid()}).strict();
assistantWorkflowsRouter.patch('/:id/artifact',withAssistantReplay(prisma,async(req,res)=>{
 const parsed=patchSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'INVALID_INPUT'});
 const result=await prisma.$transaction(async tx=>{
  await assertRequestLease(tx,{requestKey:req.assistantRequestId,requestLeaseToken:req.assistantLeaseToken});
  const task=await tx.harnessTask.findFirst({where:{id:req.params.id,userId:req.user.id}});
  if(!task)return {status:404,body:{error:'NOT_FOUND'}};
  if(task.revision!==parsed.data.expected_revision||['applying','unverified'].includes(task.data.status))return {status:409,body:{error:'TASK_CHANGED'}};
  const selected=parsed.data.artifact_id ? await tx.assistantArtifact.findFirst({where:{id:parsed.data.artifact_id,userId:req.user.id,taskId:task.id}}) : null;
  if(parsed.data.artifact_id&&!selected)return {status:404,body:{error:'NOT_FOUND'}};
  const original=selected?.data??task.data.artifact, artifactId=selected?.id??task.data.artifactId;
  let artifact;
  try{artifact=editArtifact(original,parsed.data.edits);}catch{return {status:400,body:{error:'INVALID_EDIT'}};}
  const workflow={taskId:task.id,runId:randomUUID(),status:'completed',kind:'content',revision:task.revision+1,artifactId,artifactVersion:(selected?.version??task.data.artifactVersion??0)+1,artifact,reply:renderArtifact(artifact)};
  const data={...task.data,status:'completed',artifact,artifactId,artifacts:[...(task.data.artifacts??[]).filter(item=>item.id!==artifactId),{id:artifactId,version:workflow.artifactVersion,title:artifact.title,kind:artifact.kind}],artifactVersion:workflow.artifactVersion,checkpoint:workflow};
  delete data.result;delete data.proposal;
  const changed=await tx.harnessTask.updateMany({where:{id:task.id,userId:req.user.id,revision:task.revision},data:{data,revision:{increment:1}}});
  if(!changed.count)return {status:409,body:{error:'TASK_CHANGED'}};
  if(artifactId)await tx.assistantArtifact.upsert({where:{id:artifactId},create:{id:artifactId,userId:req.user.id,taskId:task.id,version:workflow.artifactVersion,data:artifact},update:{version:workflow.artifactVersion,data:artifact}});
  const reply=await tx.companionMessage.create({data:{id:`request:${req.assistantRequestId}:assistant`,userId:req.user.id,role:'assistant',kind:'chat',content:workflow.reply,meta:{workflow}}});
  const body={workflow,reply:{...reply,created_date:reply.createdAt}};
  if(req.assistantRequestId)await tx.assistantRequest.update({where:{id:req.assistantRequestId},data:{response:JSON.parse(JSON.stringify(body)),statusCode:200}});
  return {status:200,body};
 });
 return res.status(result.status).json(result.body);
},()=>true));

assistantWorkflowsRouter.get('/rules/:id/delivery', async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const version = req.query.version;
  if (typeof version !== 'string' || !/^[1-9]\d*$/.test(version) || !Number.isSafeInteger(Number(version))) {
    return res.status(400).json({ error: 'INVALID_VERSION' });
  }
  const result = await prisma.$transaction(tx =>
    deliveryStatus(tx, req.user.id, req.params.id, Number(version)));
  if (!result) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json(result);
});

const inventorySchema=z.object({request_id:z.string().uuid(),items:z.array(z.object({name:z.string().trim().min(1).max(200),remaining:z.number().nonnegative(),threshold:z.number().nonnegative()}).strict()).min(1).max(100)}).strict().refine(value=>new Set(value.items.map(item=>item.name.toLowerCase())).size===value.items.length,'Duplicate item names');
assistantWorkflowsRouter.post('/inventory/entries',withAssistantReplay(prisma,async(req,res)=>{
 const parsed=inventorySchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'INVALID_INVENTORY'});
 const result=await prisma.$transaction(async tx=>{
  await assertRequestLease(tx,{requestKey:req.assistantRequestId,requestLeaseToken:req.assistantLeaseToken});
  const existing=await tx.assistantInventory.findFirst({where:{userId:req.user.id},orderBy:[{observedAt:'asc'},{id:'asc'}]});
  const observedAt=new Date();
  const merged=new Map((existing?.items??[]).map(item=>[item.name.toLowerCase(),{...item,observedAt:item.observedAt??existing.observedAt.toISOString()}]));
  for(const item of parsed.data.items)merged.set(item.name.toLowerCase(),{...item,observedAt:observedAt.toISOString()});
  let record;
  if(existing){
    const changed=await tx.assistantInventory.updateMany({where:{id:existing.id,userId:req.user.id,version:existing.version},data:{items:[...merged.values()],observedAt,version:{increment:1}}});
    if(changed.count!==1)throw Object.assign(new Error('Inventory changed'),{code:'precondition_changed'});
    record=await tx.assistantInventory.findUnique({where:{id:existing.id}});
  }else record=await tx.assistantInventory.create({data:{id:requestTaskId(`inventory:${req.user.id}`),userId:req.user.id,items:[...merged.values()],observedAt}});
  const body={inventory:record};
  await tx.assistantRequest.update({where:{id:req.assistantRequestId},data:{response:JSON.parse(JSON.stringify(body)),statusCode:201}});
  return body;
 });return res.status(201).json(result);
},()=>true));

assistantWorkflowsRouter.get('/rules/list',async(req,res)=>res.json(await prisma.assistantRule.findMany({where:{userId:req.user.id}})));
const pauseSchema=z.object({request_id:z.string().uuid(),version:z.number().int().positive()}).strict();
assistantWorkflowsRouter.post('/rules/:id/pause',withAssistantReplay(prisma,async(req,res)=>{
 const parsed=pauseSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'INVALID_INPUT'});
 const result=await prisma.$transaction(async tx=>{
  await assertRequestLease(tx,{requestKey:req.assistantRequestId,requestLeaseToken:req.assistantLeaseToken});
  const changed=await tx.assistantRule.updateMany({where:{id:req.params.id,userId:req.user.id,version:parsed.data.version,enabled:true},data:{enabled:false,nextAt:null,version:{increment:1}}});
  if(!changed.count)return {status:409,body:{error:'RULE_CHANGED'}};
  const rule=await tx.assistantRule.findFirst({where:{
    id:req.params.id, userId:req.user.id, version:parsed.data.version+1, enabled:false, nextAt:null,
  }});
  if (!rule) throw new Error('RULE_PAUSE_NOT_VERIFIED');
  const body={rule};await tx.assistantRequest.update({where:{id:req.assistantRequestId},data:{response:JSON.parse(JSON.stringify(body)),statusCode:200}});
  return {status:200,body};
 });return res.status(result.status).json(result.body);
},()=>true));
