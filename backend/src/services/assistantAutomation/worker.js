import { randomUUID } from 'node:crypto';
import { stableHash } from '../assistantReplay.js';
import { nextOccurrence } from './schedule.js';
import { ruleConfigSchema } from './capabilities.js';

export async function enqueueDue(db,now=new Date()) {
  const due=await db.assistantRule.findMany({where:{enabled:true,nextAt:{lte:now}},take:50,orderBy:{nextAt:'asc'}});
  for(const rule of due) await db.$transaction(async tx=>{
    const nextAt=nextOccurrence(rule.config.schedule,now); // skip old backlog; one useful check now
    const changed=await tx.assistantRule.updateMany({where:{id:rule.id,version:rule.version,enabled:true,nextAt:rule.nextAt},data:{nextAt}});
    if(!changed.count)return;
    const id=stableHash([rule.userId,rule.id,rule.version,rule.nextAt.toISOString()]);
    await tx.assistantEvent.create({data:{id,userId:rule.userId,ruleId:rule.id,ruleVersion:rule.version,occurrence:rule.nextAt}});
  });
}

export async function runRuleOccurrence(db,{id,leaseToken},now=new Date()) {
  return db.$transaction(async tx=>{
    const event=await tx.assistantEvent.findFirst({where:{id,leaseToken,status:'processing',leaseUntil:{gt:now}}});
    if(!event)return {status:'blocked',code:'LEASE_LOST'};
    const rule=await tx.assistantRule.findFirst({where:{id:event.ruleId,userId:event.userId,version:event.ruleVersion,enabled:true}});
    if(!rule){await tx.assistantEvent.update({where:{id},data:{status:'cancelled',leaseToken:null,leaseUntil:null}});return {status:'blocked',code:'RULE_CHANGED'};}
    const config=ruleConfigSchema.parse(rule.config);
    const operationId=stableHash([event.userId,event.id,'notify']);
    let content=config.message;
    if(config.mode==='inventory_check'){
      const inventory=await tx.assistantInventory.findFirst({where:{id:config.inventoryId,userId:event.userId}});
      const stale=!inventory || +now-+inventory.observedAt>86400000 || +inventory.observedAt>+now;
      if(stale) content=`${rule.title}：库存记录已过期，请更新库存后再判断是否补货。`;
      else {
        const low=inventory.items.filter(item=>item.remaining<=item.threshold);
        content=low.length?`${config.message}\n需检查：${low.map(item=>`${item.name}（记录库存 ${item.remaining}）`).join('；')}`:null;
      }
    }
    if(content) await tx.assistantDelivery.upsert({where:{id:operationId},create:{id:operationId,userId:event.userId,eventId:id,content},update:{}});
    const result={operationId,ruleId:rule.id,ruleVersion:rule.version,delivery:content?'queued':'quiet'};
    await tx.assistantOperation.upsert({where:{id:operationId},create:{id:operationId,userId:event.userId,kind:'rule_occurrence',result},update:{}});
    await tx.assistantEvent.update({where:{id},data:{status:'completed',result,leaseToken:null,leaseUntil:null}});
    return {status:'completed',operationId,receipt:result};
  });
}

export async function deliverOutbox(db,now=new Date()) {
  const pending=await db.assistantDelivery.findMany({where:{deliveredAt:null,cancelledAt:null},take:50});
  for(const entry of pending)await db.$transaction(async tx=>{
    const current=await tx.assistantDelivery.findFirst({where:{id:entry.id,deliveredAt:null,cancelledAt:null}});
    if(!current)return;
    const event=await tx.assistantEvent.findUnique({where:{id:entry.eventId}});
    const rule=event&&await tx.assistantRule.findFirst({where:{id:event.ruleId,userId:entry.userId,version:event.ruleVersion,enabled:true}});
    if(rule)await tx.companionMessage.upsert({where:{id:`automation:${entry.id}`},create:{id:`automation:${entry.id}`,userId:entry.userId,role:'assistant',kind:'proactive',content:entry.content,meta:{automation:{ruleId:rule.id,version:rule.version,eventId:entry.eventId,operationId:entry.id}}},update:{}});
    await tx.assistantDelivery.update({where:{id:entry.id},data:rule?{deliveredAt:now}:{cancelledAt:now}});
  });
}

export async function tickAutomations(db,{now=new Date(),run,hooks={}}={}) {
  await enqueueDue(db,now);await hooks.afterEnqueue?.();
  const events=await db.assistantEvent.findMany({where:{OR:[{status:'pending'},{status:'processing',leaseUntil:{lte:now}}]},take:50,orderBy:{createdAt:'asc'}});
  for(const event of events){
    const leaseToken=randomUUID();
    const claimed=await db.assistantEvent.updateMany({where:{id:event.id,OR:[{status:'pending'},{status:'processing',leaseUntil:{lte:now}}]},data:{status:'processing',leaseToken,leaseUntil:new Date(+now+60000)}});
    if(!claimed.count)continue;
    await hooks.afterClaim?.(event);
    await (run??(input=>runRuleOccurrence(db,input,now)))({type:'trigger',id:event.id,leaseToken});
    await hooks.afterEffect?.(event);
  }
  await hooks.beforeDelivery?.();
  await deliverOutbox(db,now);await hooks.afterDelivered?.();
}
