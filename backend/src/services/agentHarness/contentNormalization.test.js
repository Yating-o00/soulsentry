import test from 'node:test';import assert from 'node:assert/strict';import {z} from 'zod';
import {normalizeArtifact,hasUnverifiedClaims} from './deliverable.js';import {contractSchema} from './contract.js';import {defineCapability} from './capability.js';import {runHarnessDecision} from './runReadHarness.js';
test('omitted trailing cells mean empty slots; presentation disposition cannot replace provenance',()=>{
 const a=normalizeArtifact({kind:'table',title:'模板',disposition:'new',columns:['项目','频率','品牌','平台'],rows:[['示例','每月']]});assert.deepEqual(a.rows,[['示例','每月','','']]);assert.equal(a.disposition,undefined);
 assert.throws(()=>normalizeArtifact({kind:'table',title:'坏表',columns:['一'],rows:[['多','余']]}));assert.throws(()=>normalizeArtifact({...a,provenance:{invented:true}}));
});
test('empty optional content capability is absent; actual write scope stays explicit',()=>{
 const result=contractSchema.safeParse({goal:'内容',deliverables:[{kind:'content',description:'模板',capability:''}]});assert.equal(result.success,true);assert.equal(result.data.deliverables[0].capability,undefined);
});
test('negated completion is not a receipt, while another positive completion is still rejected',()=>{
 const doc=body=>({kind:'document',title:'草案',body});assert.equal(hasUnverifiedClaims(doc('本表不是已启用的自动采购。')),false);assert.equal(hasUnverifiedClaims(doc('这不等于已为你下单。')),false);assert.equal(hasUnverifiedClaims(doc('不是已启用，但已为你下单。')),true);
});
test('server capability identity survives a generic operation category without granting execute',async()=>{
 const cap=defineCapability({name:'configure_test',description:'规则',effect:'write',deliveryKind:'automation',requiresEvidence:false,input:z.object({}),modelInput:{type:'object'},prepare:async()=>({summary:'只读预览'}),execute:async()=>{throw new Error('no write');},verify:async()=>null});let calls=0;
 const read=defineCapability({name:'options',description:'选项',effect:'read',input:z.object({}),modelInput:{type:'object'},execute:async()=>[]});
 const r=await runHarnessDecision({actorId:'owner',input:'只预览',allowContent:true,allowProposal:true,context:{requireActionContract:true},capabilities:[cap,read],decide:async()=>{calls++;return {type:calls===1?'call':'propose',tool:calls===1?'options':cap.name,args:{},contract:{goal:'只预览',deliverables:[{kind:calls===1?'operation':'automation',capability:cap.name,stage:'preview',description:'只预览'}]}};}});assert.equal(r.status,'completed');assert.equal(r.action,undefined);
});
test('a specific schedule kind cannot be recast into automation before prepare',async()=>{
 let prepares=0;const cap=defineCapability({name:'configure_test',description:'规则',effect:'write',deliveryKind:'automation',requiresEvidence:false,input:z.object({}),modelInput:{type:'object'},prepare:async()=>{prepares++;return {summary:'write'};},execute:async()=>{},verify:async()=>null});
 const r=await runHarnessDecision({actorId:'owner',input:'保存具体日程',allowContent:true,allowProposal:true,context:{requireActionContract:true},capabilities:[cap],decide:async()=>({type:'propose',tool:cap.name,args:{},contract:{goal:'日程',deliverables:[{kind:'schedule',capability:cap.name,stage:'execute',description:'保存日程'}]}})});assert.equal(r.status,'blocked');assert.equal(r.action,undefined);assert.equal(prepares,0);
});
