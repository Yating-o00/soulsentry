import { randomUUID } from 'node:crypto';
import { stableHash } from '../assistantReplay.js';
import { nextOccurrence } from './schedule.js';
import { ruleConfigSchema } from './capabilities.js';

async function requireRuleReconfirmation(tx,rule,event){
 const changed=await tx.assistantRule.updateMany({where:{id:rule.id,userId:rule.userId,version:rule.version,enabled:true},data:{enabled:false,nextAt:null,version:{increment:1}}});
 if(!changed.count)return {status:'blocked',code:'RULE_CHANGED'};
 const result={code:'RULE_RECONFIRM_REQUIRED',ruleId:rule.id,ruleVersion:rule.version};
 const id=event?.id??stableHash([rule.userId,rule.id,rule.version,'invalid']);
 if(event)await tx.assistantEvent.update({where:{id},data:{status:'blocked',result,leaseToken:null,leaseUntil:null}});
 else await tx.assistantEvent.upsert({where:{id},create:{id,userId:rule.userId,ruleId:rule.id,ruleVersion:rule.version,occurrence:rule.nextAt??new Date(),status:'blocked',result},update:{}});
 await tx.assistantDelivery.upsert({where:{id:`invalid-notice:${id}`},create:{id:`invalid-notice:${id}`,eventId:id,userId:rule.userId,content:`规则「${rule.title}」已暂停：配置需要重新确认。请确认物品范围、时区和检查条件后再启用。`},update:{}});
 return {status:'blocked',...result};
}

export async function enqueueDue(db,now=new Date()) {
  const due=await db.assistantRule.findMany({where:{enabled:true,nextAt:{lte:now}},take:50,orderBy:{nextAt:'asc'}});
  for(const rule of due)try{await db.$transaction(async tx=>{
    const checked=ruleConfigSchema.safeParse(rule.config);
    if(!checked.success)return requireRuleReconfirmation(tx,rule);
    const nextAt=nextOccurrence(checked.data.schedule,now); // skip old backlog; one useful check now
    const changed=await tx.assistantRule.updateMany({where:{id:rule.id,version:rule.version,enabled:true,nextAt:rule.nextAt},data:{nextAt}});
    if(!changed.count)return;
    const id=stableHash([rule.userId,rule.id,rule.version,rule.nextAt.toISOString()]);
    await tx.assistantEvent.create({data:{id,userId:rule.userId,ruleId:rule.id,ruleVersion:rule.version,occurrence:rule.nextAt}});
  });}catch(error){console.error('[assistantWorker] enqueue',rule.id,error.code??error.name);}
}

export async function runRuleOccurrence(db,{id,leaseToken},now=new Date()) {
  return db.$transaction(async tx=>{
    const event=await tx.assistantEvent.findFirst({where:{id,leaseToken,status:'processing',leaseUntil:{gt:now}}});
    if(!event)return {status:'blocked',code:'LEASE_LOST'};
    const rule=await tx.assistantRule.findFirst({where:{id:event.ruleId,userId:event.userId,version:event.ruleVersion,enabled:true}});
    if(!rule){await tx.assistantEvent.update({where:{id},data:{status:'cancelled',leaseToken:null,leaseUntil:null}});return {status:'blocked',code:'RULE_CHANGED'};}
    const checked=ruleConfigSchema.safeParse(rule.config);
    if(!checked.success)return requireRuleReconfirmation(tx,rule,event);
    const config=checked.data;
    const operationId=stableHash([event.userId,event.id,'notify']);
    let content=config.message;
    if(config.mode==='inventory_check'){
      const inventory=await tx.assistantInventory.findFirst({where:{id:config.inventoryId,userId:event.userId}});
      const selected=config.itemNames.map(name=>({name,item:inventory?.items.find(item=>item.name.toLowerCase()===name.toLowerCase())}));
      const stale=selected.filter(({item})=>{
        const observed=item?Date.parse(item.observedAt??inventory.observedAt.toISOString()):NaN;
        return !Number.isFinite(observed)||+now-observed>86400000||observed>+now;
      });
      const staleNames=new Set(stale.map(({name})=>name));
      const low=selected.filter(({name,item})=>!staleNames.has(name)&&item.remaining<=item.threshold).map(({item})=>item);
      const notices=[];
      if(low.length)notices.push(`${config.message}\n需检查：${low.map(item=>`${item.name}（记录库存 ${item.remaining}）`).join('；')}`);
      if(stale.length)notices.push(`${rule.title}：库存记录已过期或缺失（${stale.map(({name})=>name).join('、')}），请更新这些物品后再判断是否补货。`);
      content=notices.length?notices.join('\n'):null;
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
    const rule=event&&await tx.assistantRule.findFirst({where:{id:event.ruleId,userId:entry.userId}});
    const allowed=rule&&((rule.enabled&&rule.version===event.ruleVersion)||(!rule.enabled&&rule.version===event.ruleVersion+1&&event.status==='blocked'&&event.result?.code==='RULE_RECONFIRM_REQUIRED'));
    if(allowed)await tx.companionMessage.upsert({where:{id:`automation:${entry.id}`},create:{id:`automation:${entry.id}`,userId:entry.userId,role:'assistant',kind:'proactive',content:entry.content,meta:{automation:{ruleId:rule.id,version:rule.version,eventId:entry.eventId,operationId:entry.id}}},update:{}});
    await tx.assistantDelivery.update({where:{id:entry.id},data:allowed?{deliveredAt:now}:{cancelledAt:now}});
  });
}

export async function tickAutomations(db,{now=new Date(),run,hooks={},enqueue=true,claim=true,deliver=true}={}) {
  if(enqueue)await enqueueDue(db,now);await hooks.afterEnqueue?.();
  const events=await db.assistantEvent.findMany({where:{OR:[{status:'pending'},{status:'processing',leaseUntil:{lte:now}}]},take:50,orderBy:{createdAt:'asc'}});
  for(const event of claim?events:[]){
    const leaseToken=randomUUID();
    const claimed=await db.assistantEvent.updateMany({where:{id:event.id,OR:[{status:'pending'},{status:'processing',leaseUntil:{lte:now}}]},data:{status:'processing',leaseToken,leaseUntil:new Date(+now+60000)}});
    if(!claimed.count)continue;
    await hooks.afterClaim?.(event);
    try{await (run??(input=>runRuleOccurrence(db,input,now)))({type:'trigger',id:event.id,leaseToken});}
    catch(error){console.error('[assistantWorker] occurrence',event.id,error.code??error.name);continue;}
    await hooks.afterEffect?.(event);
  }
  await hooks.beforeDelivery?.();
  if(deliver)await deliverOutbox(db,now);await hooks.afterDelivered?.();
}
