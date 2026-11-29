import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {defineCapability} from './capability.js';
import {runHarnessDecision} from './runReadHarness.js';
const read=defineCapability({name:'read_test_inventory',description:'Synthetic account-owned inventory fixture',effect:'read',input:z.object({}),modelInput:{type:'object'},execute:async(_,{actorId})=>[{id:'stock',name:'抽纸',remaining:2,owner:actorId}]});
async function run(deliverables,withTable){
 let step=0;
 return runHarnessDecision({actorId:'owner',input:'交付内容和账户信息',allowContent:true,capabilities:[read],decide:async()=>step++===0?{type:'call',tool:read.name,args:{}}:{type:'finish',kind:'grounded',reply:'结果',facts:[{id:'stock',name:'抽纸',remaining:2}],evidenceIds:['obs-1'],contract:{goal:'混合交付',deliverables},...(withTable?{artifact:{kind:'table',title:'通用表格',columns:['物品','录入数量','平台'],rows:[['','999','']],notes:'依据记录，平台留空。'},factBindings:[{row:0,column:0,factId:'stock',field:'name'},{row:0,column:1,factId:'stock',field:'remaining'}]}:{})}});
}
test('existing read protocol preserves mixed artifact and binds verified cells',async()=>{
 const result=await run([{kind:'content',description:'表格'},{kind:'account',description:'来源'}],true);
 assert.equal(result.status,'completed');assert.deepEqual(result.artifact.rows,[['抽纸','2','']]);
});
test('an operation contract cannot complete from an existing read protocol alone',async()=>{
 const result=await run([{kind:'operation',description:'提交业务动作'}],false);
 assert.equal(result.status,'blocked');assert.equal(result.code,'MISSING_OPERATION');
});

async function sourcedFinish(extra){
 let step=0;
 return runHarnessDecision({actorId:'owner',input:'交付表格与账户事实',allowContent:true,capabilities:[read],decide:async()=>step++===0?{type:'call',tool:read.name,args:{}}:{type:'finish',kind:'grounded',reply:'结果',facts:[{id:'stock',name:'抽纸',remaining:2}],evidenceIds:['obs-1'],contract:{goal:'交付',deliverables:[{kind:'content',description:'表格'},{kind:'account',description:'库存'}]},...extra}});
}
test('sourced output rejects unbound fields and missing promised artifacts',async()=>{
 const artifact={columns:['物品','数量','平台'],rows:[['抽纸','999','虚构平台']],title:'记录'};
 const nameOnly=await sourcedFinish({artifact,factBindings:[{row:0,column:0,factId:'stock',field:'name'}]});
 assert.equal(nameOnly.status,'blocked');assert.equal(nameOnly.code,'INVALID_GROUNDED_ARTIFACT');
 const missing=await sourcedFinish({});assert.equal(missing.code,'MISSING_ARTIFACT');
 const bound=await sourcedFinish({artifact,factBindings:[{row:0,column:0,factId:'stock',field:'name'},{row:0,column:1,factId:'stock',field:'remaining'}]});
 assert.equal(bound.status,'completed');assert.deepEqual(bound.artifact.rows,[['抽纸','2','']]);
});
