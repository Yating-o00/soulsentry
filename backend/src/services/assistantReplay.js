import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
export const stableHash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function requestTaskId(key){const h=stableHash(['task',key]);return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}`;}
export function withAssistantReplay(db, handler, enabled) {
  return async (req,res) => {
    const requestId=req.body?.request_id;
    if(!requestId) return handler(req,res);
    if(typeof requestId!=='string' || !/^[a-f0-9-]{36}$/i.test(requestId)) return res.status(400).json({error:'INVALID_REQUEST_ID'});
    const id=stableHash([req.user.id,requestId]),payloadHash=stableHash([req.method,req.originalUrl,req.body]),leaseToken=randomUUID();
    const prior=await db.assistantRequest.findUnique({where:{id}});
    if(!prior&&!enabled(req.user.id)&&!req.body?.task_id)return handler(req,res);
    if(prior){
      if(prior.payloadHash!==payloadHash)return res.status(409).json({error:'REQUEST_ID_REUSED'});
      if(prior.response)return res.status(prior.statusCode).json(prior.response);
      const claimed=await db.assistantRequest.updateMany({where:{id,response:{equals:Prisma.AnyNull},OR:[{leaseUntil:null},{leaseUntil:{lte:new Date()}}]},data:{leaseToken,leaseUntil:new Date(Date.now()+180000)}});
      if(!claimed.count){
        const latest=await db.assistantRequest.findUnique({where:{id}});
        if(latest?.response)return res.status(latest.statusCode).json(latest.response);
        return res.status(409).json({error:'REQUEST_IN_PROGRESS',request_id:requestId});
      }
    }else{
      try{await db.assistantRequest.create({data:{id,userId:req.user.id,payloadHash,leaseToken,leaseUntil:new Date(Date.now()+180000)}});}
      catch(error){if(error.code==='P2002')return res.status(409).json({error:'REQUEST_IN_PROGRESS'});throw error;}
    }
    req.assistantRequestId=id;
    req.assistantLeaseToken=leaseToken;
    req.assistantReplayOutcome=prior?.outcome;
    let statusCode=200,response;
    const capture={status(code){statusCode=code;return this;},json(body){response=body;return this;}};
    try{await handler(req,capture);}catch(error){
      statusCode=500;response={error:'REQUEST_FAILED',request_id:requestId};
      console.error('[generalAssistant] request failed',error.code??error.name);
    }
    response??={error:'EMPTY_RESPONSE'};
    const saved=await db.assistantRequest.updateMany({where:{id,leaseToken},data:{statusCode,response:JSON.parse(JSON.stringify(response)),leaseUntil:null,leaseToken:null}});
    if(!saved.count)return res.status(409).json({error:'REQUEST_LEASE_LOST'});
    return res.status(statusCode).json(response);
  };
}

export async function assertRequestLease(db,{requestKey,requestLeaseToken}={}) {
 if(!requestKey)return;
 const current=await db.assistantRequest.findFirst({where:{id:requestKey,leaseToken:requestLeaseToken,leaseUntil:{gt:new Date()}}});
 if(!current)throw Object.assign(new Error('Request lease lost'),{code:'precondition_changed'});
}
