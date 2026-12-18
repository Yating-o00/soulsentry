import {assertRequestLease,stableHash} from "../assistantReplay.js";
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { defineCapability } from '../agentHarness/capability.js';
import { scheduleSchema, nextOccurrence } from './schedule.js';
export const ruleConfigSchema=z.object({schedule:scheduleSchema,mode:z.enum(['reminder','inventory_check']),message:z.string().trim().min(1).max(3000),inventoryId:z.string().uuid().optional(),itemNames:z.array(z.string().trim().min(1).max(200)).min(1).max(100).optional(),
}).strict().superRefine((v,ctx)=>{if(v.mode==='inventory_check'&&(!v.inventoryId||!v.itemNames?.length||new Set(v.itemNames.map(n=>n.toLowerCase())).size!==v.itemNames.length))ctx.addIssue({code:'custom',message:'Verified inventory record required; use reminder until recorded'});});
const argsSchema=z.object({id:z.string().uuid().optional(),version:z.number().int().positive().optional(),title:z.string().trim().min(1).max(200),config:ruleConfigSchema,enabled:z.boolean()}).strict();
const reject=code=>{throw Object.assign(new Error(code),{code});};
export function automationCapabilities(db,{now=()=>new Date()}={}) {
  const read=defineCapability({name:'automation_options',effect:'read',description:'读取本人自动化规则与支持能力：提醒或已录入库存检查。没有商家自动采购和实时库存接入。',input:z.object({}).strict(),modelInput:{type:'object',properties:{},additionalProperties:false},
    async execute(_args,{actorId}){return [{id:'automation-options',modes:['reminder','inventory_check'],purchases:false},...await db.assistantRule.findMany({where:{userId:actorId}}),...await db.assistantInventory.findMany({where:{userId:actorId}})];}});
  const write=defineCapability({name:'configure_rule',effect:'write',deliveryKind:'automation',evidenceFrom:['automation_options'],description:'保存或启停一个版本化自动化规则，确认后生效。需要先读 automation_options；启用与草案不同。支持每日、每周或每月用户时区提醒。',input:argsSchema,
    modelInput: {
      type:'object', required:['title','enabled','config'],
      properties: {
        id:{type:'string'}, version:{type:'integer'},title:{type:'string'},enabled:{type:'boolean'},
        config:{type:'object',required:['schedule','mode','message'],properties:{
          schedule:{type:'object',required:['timezone','cadence','time'],properties:{timezone:{type:'string'},cadence:{enum:['daily','weekly','monthly']},time:{type:'string'},weekday:{type:'integer'},day:{type:'integer'}}},
          mode:{enum:['reminder','inventory_check']},message:{type:'string'},
          inventoryId:{type:'string',description:'该账号已录入的库存记录ID，不能编造数量'},itemNames:{type:'array',items:{type:'string'},description:'用户确认要检查的物品名称，必须来自该库存记录；不自动包含后续新增物品'}
        }}
      }
    },
    async prepare(args,{actorId,evidence}){
      if(!evidence.some(e=>e.id==='automation-options'))reject('precondition_changed');
      if(args.config.mode==='inventory_check'&&!evidence.some(e=>e.id===args.config.inventoryId&&e.userId===actorId&&e.items&&args.config.itemNames.every(name=>e.items.some(item=>item.name.toLowerCase()===name.toLowerCase()))))reject('precondition_changed');
      if(args.id&&!evidence.some(e=>e.id===args.id&&e.userId===actorId&&e.version===args.version))reject('precondition_changed');
      return {summary:`${args.enabled?"启用":"保存并停用"}规则「${args.title}」；${args.config.schedule.cadence}${args.config.schedule.cadence==="weekly"?`（星期${"日一二三四五六"[args.config.schedule.weekday]}）`:args.config.schedule.cadence==="monthly"?`（每月${args.config.schedule.day}日）`:""}，${args.config.schedule.time}，时区 ${args.config.schedule.timezone}。${args.config.message}${args.config.mode==='inventory_check'?`；只检查：${args.config.itemNames.join("、")}`:""}`,title:args.title,enabled:args.enabled,config:args.config,nextAt:args.enabled?nextOccurrence(args.config.schedule,now()).toISOString():null};
    },
    async execute(args,{actorId,operationId,signal,...requestContext}){
      signal?.throwIfAborted();
      await db.$transaction(async tx=>{
    await assertRequestLease(tx,requestContext);
        if(await tx.assistantOperation.findFirst({where:{id:operationId,userId:actorId}}))return;
        if(args.config.mode==='inventory_check'){
          const source=await tx.assistantInventory.findFirst({where:{id:args.config.inventoryId,userId:actorId}});
          if(!source||!args.config.itemNames.every(name=>source.items.some(item=>item.name.toLowerCase()===name.toLowerCase())))reject('precondition_changed');
        }
        let rule;
        const data={title:args.title,config:args.config,enabled:args.enabled,nextAt:args.enabled?nextOccurrence(args.config.schedule,now()):null};
        if(args.id){
          const changed=await tx.assistantRule.updateMany({where:{id:args.id,userId:actorId,version:args.version},data:{...data,version:{increment:1}}});
          if(changed.count!==1)reject('precondition_changed');
          rule=await tx.assistantRule.findUnique({where:{id:args.id}});
        }else rule=await tx.assistantRule.create({data:{id:randomUUID(),userId:actorId,...data}});
        await tx.assistantOperation.create({data:{id:operationId,userId:actorId,kind:'configure_rule',result:JSON.parse(JSON.stringify(rule))}});
      });
    },
    async verify(_args,{actorId,operationId}){
      const receipt=await db.assistantOperation.findFirst({where:{id:operationId,userId:actorId,kind:'configure_rule'}});
      return receipt?{operationId,rule:receipt.result}:null;
    }});
  const inventory=defineCapability({name:'find_inventory_items',effect:'read',outputTitle:'库存记录',outputFields:{name:'物品',remaining:'记录库存',threshold:'补货阈值',observedAt:'记录时间'},description:'查询本人手工录入的库存物品及逐项观测时间。它是历史记录，不是实时库存；用于有来源的表格或回答。',input:z.object({names:z.array(z.string().min(1)).max(100).optional()}).strict(),modelInput:{type:'object',properties:{names:{type:'array',items:{type:'string'}}}},
    async execute({names},{actorId}){
      const records=await db.assistantInventory.findMany({where:{userId:actorId},orderBy:{observedAt:'desc'}});
      return records.flatMap(source=>source.items.filter(item=>!names||names.some(name=>name.toLowerCase()===item.name.toLowerCase())).map(item=>({id:stableHash([source.id,item.name.toLowerCase()]),name:item.name,remaining:item.remaining,threshold:item.threshold,observedAt:item.observedAt??source.observedAt.toISOString(),sourceId:source.id})));
    }});
  return [read,inventory,write];
}
