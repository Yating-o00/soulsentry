import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import { editArtifact, editsSchema, renderArtifact } from '../services/agentHarness/deliverable.js';
import { withAssistantReplay } from '../services/assistantReplay.js';

export const assistantWorkflowsRouter=Router();
assistantWorkflowsRouter.use(requireAuth);
assistantWorkflowsRouter.get('/:id',async(req,res)=>{
 const task=await prisma.harnessTask.findFirst({where:{id:req.params.id,userId:req.user.id}});
 if(!task)return res.status(404).json({error:'NOT_FOUND'});
 const {status,artifact,artifactVersion,proposal,result}=task.data;
 return res.json({taskId:task.id,revision:task.revision,status,artifact,artifactVersion,proposal:status==='awaiting_confirmation'?proposal:undefined,result});
});
const patchSchema=z.object({expected_revision:z.number().int().nonnegative(),edits:editsSchema,request_id:z.string().uuid()}).strict();
assistantWorkflowsRouter.patch('/:id/artifact',withAssistantReplay(prisma,async(req,res)=>{
 const parsed=patchSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:'INVALID_INPUT'});
 const result=await prisma.$transaction(async tx=>{
  const task=await tx.harnessTask.findFirst({where:{id:req.params.id,userId:req.user.id}});
  if(!task)return {status:404,body:{error:'NOT_FOUND'}};
  if(task.revision!==parsed.data.expected_revision||task.data.status==='applying')return {status:409,body:{error:'TASK_CHANGED'}};
  let artifact;
  try{artifact=editArtifact(task.data.artifact,parsed.data.edits);}catch{return {status:400,body:{error:'INVALID_EDIT'}};}
  const workflow={taskId:task.id,runId:randomUUID(),status:'completed',kind:'content',revision:task.revision+1,artifactVersion:(task.data.artifactVersion??0)+1,artifact,reply:renderArtifact(artifact)};
  const data={...task.data,status:'completed',artifact,artifactVersion:workflow.artifactVersion,checkpoint:workflow};
  delete data.result;delete data.proposal;
  const changed=await tx.harnessTask.updateMany({where:{id:task.id,userId:req.user.id,revision:task.revision},data:{data,revision:{increment:1}}});
  if(!changed.count)return {status:409,body:{error:'TASK_CHANGED'}};
  const reply=await tx.companionMessage.create({data:{id:`request:${req.assistantRequestId}:assistant`,userId:req.user.id,role:'assistant',kind:'chat',content:workflow.reply,meta:{workflow}}});
  const body={workflow,reply:{...reply,created_date:reply.createdAt}};
  if(req.assistantRequestId)await tx.assistantRequest.update({where:{id:req.assistantRequestId},data:{response:JSON.parse(JSON.stringify(body)),statusCode:200}});
  return {status:200,body};
 });
 return res.status(result.status).json(result.body);
},()=>true));
