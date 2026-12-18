import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {defineCapability} from './capability.js';
import {runHarnessDecision} from './runReadHarness.js';
import {createGroundedView,editGroundedView} from './groundedView.js';
const facts=[{id:'paper',name:'抽纸',remaining:2,threshold:12},{id:'soap',name:'洗手液',remaining:12,threshold:2}];
const read=defineCapability({name:'read_test_inventory',description:'Synthetic owned records',effect:'read',outputFields:{name:'物品',remaining:'记录库存',threshold:'补货阈值'},input:z.object({}),modelInput:{type:'object'},execute:async()=>facts});
const sources=Object.fromEntries(facts.map(f=>[f.id,{capability:'read_test_inventory',fields:read.outputFields}]));
const view=kind=>({kind,title:'记录和建议',columns:[{role:'source',key:'item',label:'物品',field:'name'},{role:'source',key:'stock',label:'记录库存',field:'remaining'},{role:'suggestion',key:'frequency',label:'建议检查频率'},{role:'input',key:'platform',label:'平台'}],rows:[{factId:'paper',suggestions:{frequency:'建议每月检查，按用量调整'}},{factId:'soap',suggestions:{frequency:'建议每两周检查，按用量调整'}}]});
async function run(extra,deliverables=[{kind:'content',description:'来源展示'},{kind:'account',description:'记录'}]){
 let step=0;return runHarnessDecision({actorId:'owner',input:'记录、建议频率和留空平台',allowContent:true,capabilities:[read],decide:async()=>step++===0?{type:'call',tool:read.name,args:{}}:{type:'finish',kind:'grounded',reply:'结果',facts,evidenceIds:['obs-1'],contract:{goal:'混合交付',deliverables},...extra}});
}
for(const kind of ['table','document'])test(`server-generated ${kind} keeps source identity, suggestions and empty inputs`,async()=>{
 const result=await run({groundedView:view(kind)});assert.equal(result.status,'completed');
 if(kind==='table')assert.deepEqual(result.artifact.rows,[['抽纸','2','建议每月检查，按用量调整',''],['洗手液','12','建议每两周检查，按用量调整','']]);
 else{assert.ok(result.artifact.body.includes('| 抽纸 | 2 | 建议每月检查'));assert.ok(result.artifact.body.includes('| 洗手液 | 12 | 建议每两周检查'));}
});
test('raw account prose, cross-record coordinate bindings and missing artifacts cannot finish',async()=>{
 for(const extra of [{artifact:{kind:'document',title:'库存',body:'| 物品 | 库存 |\n| 抽纸 | 999 |'}},{artifact:{title:'库存',columns:['物品','数量'],rows:[['抽纸','12'],['洗手液','2']]},factBindings:[{row:0,column:0,factId:'paper',field:'name'},{row:0,column:1,factId:'soap',field:'remaining'}]},{}])assert.equal((await run(extra)).status,'blocked');
 assert.throws(()=>createGroundedView({...view('document'),body:'抽纸库存999'},facts,sources));
 const crossed=view('table');crossed.rows[0].suggestions.stock='12';assert.throws(()=>createGroundedView(crossed,facts,sources));
});
test('operation contracts cannot finish from verified reads alone',async()=>{
 const result=await run({},[{kind:'operation',description:'提交动作'}]);assert.equal(result.code,'MISSING_OPERATION');
});
test('source patches resolve the record and field after reordering and retain user values',()=>{
 const reordered=view('table');reordered.rows.reverse();const current=createGroundedView(reordered,facts,sources);current.rows[0][3]='用户平台B';current.rows[1][3]='用户平台A';
 assert.throws(()=>editGroundedView(current,[{row:0,column:1,factId:'paper',field:'remaining'}],[{id:'paper',remaining:3}],sources));
 const next=editGroundedView(current,[{factId:'paper',field:'remaining'}],[{id:'paper',remaining:3}],sources);
 assert.deepEqual(next.rows,[['洗手液','12','建议每两周检查，按用量调整','用户平台B'],['抽纸','3','建议每月检查，按用量调整','用户平台A']]);
});
for(const kind of ['table','document'])test(`trusted field names and heading claims are enforced for ${kind}`,async()=>{
 const mismatched=view(kind);mismatched.title='抽纸库存999';mismatched.columns[1]={role:'source',key:'stock',label:'库存数量',field:'threshold'};
 const result=await run({groundedView:mismatched});assert.equal(result.status,'completed');assert.ok(!result.artifact.title.includes('999'));
 if(kind==='table'){assert.equal(result.artifact.columns[1],'补货阈值');assert.equal(result.artifact.rows[0][1],'12');}
 else{assert.ok(result.artifact.body.includes('补货阈值'));assert.ok(!result.artifact.body.includes('库存数量'));}
 for(const modify of [v=>{v.title='已为你下单';},v=>{v.columns[2].label='已帮你启用';}]){
  const bad=view(kind);modify(bad);assert.equal((await run({groundedView:bad})).status,'blocked');
 }
});
test('source documents retain structure for same-document refreshes',()=>{
 const current=createGroundedView(view('document'),facts,sources);
 const next=editGroundedView(current,[{factId:'paper',field:'remaining'}],[{id:'paper',remaining:5}],sources);
 assert.equal(next.kind,'document');assert.ok(next.body.includes('| 抽纸 | 5 | 建议每月检查'));
 assert.ok(next.body.includes('| 洗手液 | 12 | 建议每两周检查'));assert.deepEqual(next.provenance.rows,current.provenance.rows);
});
test('ordinary content edits cannot replace a verified document or remove its provenance',async()=>{
 const current=createGroundedView(view('document'),facts,sources);
 const result=await runHarnessDecision({actorId:'owner',input:'改标题但保留来源数据',allowContent:true,continuation:{artifact:current},decide:async()=>({type:'finish',kind:'content',reply:'新标题',disposition:'edit',artifact:{kind:'document',title:'新标题',body:'抽纸库存999'}})});
 assert.equal(result.status,'blocked');assert.equal(result.code,'SOURCE_EDIT_REQUIRED');assert.equal(current.sourceTable.rows[0][1],'2');
});

test('refresh chooses persisted source identity independently of read order',async()=>{
 const inventory=defineCapability({name:'inventory',description:'Synthetic stock',effect:'read',outputTitle:'库存',outputFields:{remaining:'记录库存'},input:z.object({}),modelInput:{type:'object'},execute:async()=>[{id:'shared',remaining:2}]});
 const wallet=defineCapability({name:'wallet',description:'Synthetic credits',effect:'read',outputTitle:'额度',outputFields:{remaining:'额度余额'},input:z.object({}),modelInput:{type:'object'},execute:async()=>[{id:'shared',remaining:2}]});
 const layout={kind:'document',title:'来源',columns:[{role:'source',key:'remaining',label:'记录库存',field:'remaining'}],rows:[{factId:'shared',suggestions:{}}]};
 const current=createGroundedView(layout,[{id:'shared',remaining:1}],{shared:{capability:'inventory',title:'库存',fields:inventory.outputFields}});
 async function refresh(order,withCurrent=true,createNew=false){let step=0;return runHarnessDecision({actorId:'owner',input:'刷新库存报告',allowContent:true,continuation:withCurrent?{artifact:current}:undefined,capabilities:[inventory,wallet],decide:async()=>step<order.length?{type:'call',tool:order[step++],args:{}}:{type:'finish',kind:'grounded',reply:'刷新',facts:[{id:'shared',remaining:2}],evidenceIds:order.map((_,i)=>`obs-${i+1}`),...(createNew?{disposition:'new',groundedView:layout}:withCurrent?{factPatches:[{factId:'shared',field:'remaining'}]}:{groundedView:layout})}});}
 for(const order of [['inventory','wallet'],['wallet','inventory']]){
  const result=await refresh(order);assert.equal(result.status,'completed');assert.equal(result.artifact.sourceTable.rows[0][0],'2');assert.equal(result.artifact.provenance.sources.shared.capability,'inventory');
 }
 assert.equal((await refresh(['wallet'])).status,'blocked');
 assert.equal((await refresh(['wallet','inventory'],false)).code,'AMBIGUOUS_SOURCE');
 const newWallet=await refresh(['wallet'],true,true);assert.equal(newWallet.status,'completed');assert.equal(newWallet.artifact.provenance.sources.shared.capability,'wallet');assert.equal(newWallet.artifact.title,'额度');
 assert.equal((await refresh(['wallet','inventory'],true,true)).code,'AMBIGUOUS_SOURCE');
});
test('a preview-only contract may deliver content without completed-operation receipts',async()=>{
 const result=await runHarnessDecision({actorId:'owner',input:'只解释规则方案',allowContent:true,decide:async()=>({type:'finish',kind:'content',reply:'预览',artifact:{kind:'document',title:'方案',body:'这是规则草案，需要确认后才保存。'},contract:{goal:'解释和预览',deliverables:[{kind:'automation',stage:'preview',description:'规则方案'}]}})});
 assert.equal(result.status,'completed');assert.ok(result.artifact);
});
test('validation feedback permits one corrective decision without repeating tools',async()=>{
 let calls=0;const result=await runHarnessDecision({actorId:'owner',input:'给出框架',allowContent:true,decide:async({feedback})=>{
 calls++;if(!feedback)return {type:'finish',kind:'content',reply:'草稿',artifact:{kind:'document',title:'框架',body:'尚未启用。'},contract:{goal:'框架',deliverables:[{kind:'automation',description:'未执行的方案'}]}};
 assert.equal(feedback.code,'MISSING_EVIDENCE');return {type:'finish',kind:'content',reply:'草案',artifact:{kind:'document',title:'框架',body:'通用建议，尚未启用。'},contract:{goal:'框架',deliverables:[{kind:'content',description:'方案'}]}};
 }});assert.equal(calls,2);assert.equal(result.status,'completed');
});
test('malformed JSON has one corrective chance, repeated malformed output stops',async()=>{
 for(const recover of [true,false]){
  let calls=0;const result=await runHarnessDecision({actorId:'owner',input:'说明方法',allowContent:true,decide:async({feedback})=>{
   calls++;if(calls===1||!recover)throw Object.assign(new Error('invalid json'),{code:'PLAN_JSON'});
   assert.equal(feedback.code,'PLAN_JSON');return {type:'finish',kind:'content',reply:'通用建议',artifact:{kind:'document',title:'方法',body:'建议按实际情况调整。'}};
  }});assert.equal(calls,2);assert.equal(result.status,recover?'completed':'blocked');
 }
});
test('a proposal missing evidence can read evidence and retry identical business args',async()=>{
 let reads=0,prepares=0;const capability=defineCapability({name:'save_test',description:'write',effect:'write',requiresEvidence:true,input:z.object({}),modelInput:{type:'object'},prepare:async()=>{prepares++;return {summary:'save'};},execute:async()=>{throw new Error('must never write');},verify:async()=>true});
 const source=defineCapability({name:'options_test',description:'read',effect:'read',input:z.object({}),modelInput:{type:'object'},execute:async()=>{reads++;return [{id:'options'}];}});
 let step=0;const result=await runHarnessDecision({actorId:'owner',input:'保存停用',allowProposal:true,allowContent:true,capabilities:[capability,source],decide:async()=>[
  {type:'propose',tool:'save_test',args:{},evidenceIds:[]},
  {type:'call',tool:'options_test',args:{}},
  {type:'propose',tool:'save_test',args:{},evidenceIds:['obs-1']},
 ][step++]});assert.equal(result.status,'awaiting_confirmation');assert.equal(reads,1);assert.equal(prepares,1);
});
test('failed source checks cannot checkpoint unverified replacement content as a partial artifact',async()=>{
 const current=createGroundedView(view('document'),facts,sources);
 const result=await runHarnessDecision({actorId:'owner',input:'修改标题',allowContent:true,continuation:{artifact:current},decide:async()=>({type:'finish',kind:'content',disposition:'edit',reply:'库存',artifact:{kind:'document',title:'库存',body:'抽纸999'}})});
 assert.equal(result.status,'blocked');assert.equal(result.artifact,undefined);assert.ok(!JSON.stringify({artifact:result.artifact,reply:result.reply,factsReply:result.factsReply}).includes('999'));
});
test('unread account values cannot checkpoint as content, even with a partial flag',async()=>{
 for(const partial of [false,true]){
  const result=await runHarnessDecision({actorId:'owner',input:'查询实际库存',allowContent:true,decide:async()=>({type:'finish',kind:'content',reply:'实际库存',partial,question:'补充来源？',artifact:{kind:'table',title:'库存',columns:['物品','实际余量'],rows:[['纸巾','999']]},contract:{goal:'实际库存',deliverables:[{kind:'account',description:'实际库存'}]}})});
  assert.equal(result.status,'blocked');assert.equal(result.artifact,undefined);assert.ok(!JSON.stringify({artifact:result.artifact,reply:result.reply,factsReply:result.factsReply}).includes('999'));
 }
});
test('content contracts cannot propose writes and stages match a specific capability',async()=>{
 const cap=name=>defineCapability({name,description:'synthetic',effect:'write',requiresEvidence:false,input:z.object({}),modelInput:{type:'object'},prepare:async()=>({summary:'preview'}),execute:async()=>{throw new Error('not authorized');},verify:async()=>null});
 const a=cap('alpha'),b=cap('beta');
 for(const [deliverables,expected] of [
  [[{kind:'content',description:'only content'}],'blocked'],
  [[{kind:'operation',description:'ambiguous',stage:'execute'}],'blocked'],
  [[{kind:'operation',description:'alpha preview',stage:'preview',capability:'alpha'},{kind:'operation',description:'beta execution',stage:'execute',capability:'beta'}],'completed'],
  [[{kind:'operation',description:'alpha execution',stage:'execute',capability:'alpha'},{kind:'operation',description:'beta preview',stage:'preview',capability:'beta'}],'awaiting_confirmation'],
 ]){
  const r=await runHarnessDecision({actorId:'owner',input:'synthetic',allowContent:true,allowProposal:true,capabilities:[a,b],decide:async()=>({type:'propose',tool:'alpha',args:{},contract:{goal:'stages',deliverables}})});assert.equal(r.status,expected);if(expected!=='awaiting_confirmation')assert.equal(r.action,undefined);
 }
});
test('one repair cannot promote an already declared preview to execution',async()=>{
 const cap=defineCapability({name:'action',description:'synthetic',effect:'write',requiresEvidence:false,input:z.object({}),modelInput:{type:'object'},prepare:async()=>({summary:'preview'}),execute:async()=>{},verify:async()=>null});let calls=0;
 const r=await runHarnessDecision({actorId:'owner',input:'preview',allowContent:true,allowProposal:true,capabilities:[cap],decide:async()=>({type:calls++?'propose':'bad',tool:'action',args:{},contract:{goal:'preview',deliverables:[{kind:'operation',capability:'action',stage:calls===1?'preview':'execute',description:'action'}]}})});
 assert.equal(r.code,'ACTION_SCOPE_ESCALATION');assert.equal(r.action,undefined);
});
test('validated independent content survives a later proposal, preview or necessary question',async()=>{
 const artifact={kind:'document',title:'通用框架',body:'通用建议，按实际用量调整。'};
 const cap=defineCapability({name:'action',description:'synthetic',effect:'write',requiresEvidence:false,input:z.object({}),modelInput:{type:'object'},prepare:async()=>({summary:'preview'}),execute:async()=>{},verify:async()=>null});
 for(const next of ['propose','preview','ask']){
  let calls=0;const result=await runHarnessDecision({actorId:'owner',input:'先框架后操作',allowContent:true,allowProposal:true,capabilities:[cap],decide:async()=>{
   calls++;const contract={goal:'混合目标',deliverables:[{kind:'content',description:'框架'},{kind:'operation',capability:'action',stage:next==='preview'?'preview':'execute',description:'操作'}]};
   if(calls===1)return {type:'finish',kind:'content',reply:'框架',artifact,contract:{...contract,deliverables:contract.deliverables.map(d=>({...d,stage:d.kind==='operation'?'execute':undefined}))}};
   if(next==='ask')return {type:'ask',question:'必要参数？'};
   return {type:'propose',tool:'action',args:{},contract};
  }});assert.deepEqual(result.artifact,artifact);assert.equal(result.status,next==='ask'?'awaiting_input':next==='preview'?'completed':'awaiting_confirmation');
 }
});
test('proposal artifacts cannot bypass account checks or replace a source document',async()=>{
 const cap=defineCapability({name:'action',description:'synthetic',effect:'write',requiresEvidence:false,input:z.object({}),modelInput:{type:'object'},prepare:async()=>({summary:'preview'}),execute:async()=>{},verify:async()=>null});
 for(const sourced of [true,false]){
  const result=await runHarnessDecision({actorId:'owner',input:'操作',allowContent:true,allowProposal:true,capabilities:[cap],continuation:sourced?{artifact:createGroundedView(view('document'),facts,sources)}:undefined,decide:async()=>({type:'propose',tool:'action',args:{},artifact:{kind:'table',title:'库存',columns:['物品','实际余量'],rows:[['纸巾','999']]},contract:{goal:'操作',deliverables:[{kind:sourced?'content':'account',description:'内容'},{kind:'operation',capability:'action',stage:'execute',description:'操作'}]}})});
  assert.equal(result.status,'blocked');assert.equal(result.artifact,undefined);assert.equal(result.action,undefined);
 }
});
test('strict public assistant cannot propose without a contract or gain new write scope during repair',async()=>{
 let prepares=0;const cap=defineCapability({name:'action',description:'synthetic',effect:'write',requiresEvidence:false,input:z.object({}),modelInput:{type:'object'},prepare:async()=>{prepares++;return {summary:'preview'};},execute:async()=>{},verify:async()=>null});
 for(const missing of [true,false]){
  let calls=0;const r=await runHarnessDecision({actorId:'owner',input:'content',allowContent:true,allowProposal:true,context:{requireActionContract:true},capabilities:[cap],decide:async()=>{calls++;return {type:'propose',tool:'action',args:{},...(missing?{}:{contract:{goal:'content',deliverables:calls===1?[{kind:'content',description:'content'}]:[{kind:'operation',capability:'action',stage:'execute',description:'new unrequested action'}]}})};}});
  assert.equal(r.status,'blocked');assert.equal(r.action,undefined);
 }assert.equal(prepares,0);
 const nextTurn=await runHarnessDecision({actorId:'owner',input:'now prepare action',allowContent:true,allowProposal:true,context:{requireActionContract:true},capabilities:[cap],decide:async()=>({type:'propose',tool:'action',args:{},contract:{goal:'action',deliverables:[{kind:'operation',capability:'action',stage:'execute',description:'explicit user request'}]}})});assert.equal(nextTurn.status,'awaiting_confirmation');assert.equal(prepares,1);
});
test('templateView delivers a content-only request without blocking on an optional follow-up',async()=>{
 const r=await runHarnessDecision({actorId:'owner',input:'通用建议，别查账户',allowContent:true,decide:async()=>({type:'finish',kind:'content',reply:'模板',partial:true,questionKind:'optional',question:'以后要细化吗？',templateView:{columns:[{key:'item',label:'项目',role:'example'},{key:'value',label:'实际值',role:'input'}],rows:[{example:'示例物品'}]},contract:{goal:'通用模板',deliverables:[{kind:'content',description:'通用建议'}]}})});assert.equal(r.status,'completed');assert.equal(r.artifact.kind,'table');assert.equal(r.artifact.rows[0][1],'');
});
test('misplaced top-level notes are preserved and checked with the artifact',async()=>{
 for(const notes of ['假设为通用示例，按实际用量调整。','已为你下单']){
  const r=await runHarnessDecision({actorId:'owner',input:'框架',allowContent:true,decide:async()=>({type:'finish',kind:'content',reply:'摘要',notes,artifact:{kind:'table',title:'模板',columns:['项目'],rows:[['示例']]}})});
  if(notes.startsWith('假设')){assert.equal(r.status,'completed');assert.equal(r.artifact.notes,notes);}else{assert.equal(r.status,'blocked');assert.equal(r.artifact,undefined);}
 }
});
test('new templates cannot replace an existing edited table',async()=>{
 const current={kind:'table',title:'原表',columns:['物品','平台'],rows:[['甲','平台A'],['乙','平台B']],notes:''};
 const r=await runHarnessDecision({actorId:'owner',input:'只改第一格',allowContent:true,continuation:{artifact:current},decide:async()=>({type:'finish',kind:'content',reply:'新模板',disposition:'edit',templateView:{columns:[{key:'item',label:'项目',role:'example'},{key:'value',label:'平台',role:'input'}],rows:[{example:'新项目'}]},contract:{goal:'单格编辑',deliverables:[{kind:'content',description:'edit'}]}})});
 assert.equal(r.status,'blocked');assert.equal(r.artifact,undefined);assert.deepEqual(current.rows,[['甲','平台A'],['乙','平台B']]);
});
test('a necessary missing input remains blocking for a content deliverable',async()=>{
 const r=await runHarnessDecision({actorId:'owner',input:'比较两份方案',allowContent:true,decide:async()=>({type:'finish',kind:'content',partial:true,question:'请提供第二份方案',reply:'第一份已整理',artifact:{kind:'document',title:'已有部分',body:'第一份方案的摘要。'},contract:{goal:'比较两份',deliverables:[{kind:'content',description:'两份方案对比'}]}})});
 assert.equal(r.status,'awaiting_input');assert.equal(r.question,'请提供第二份方案');assert.ok(r.artifact);
});
