import test from 'node:test';
import assert from 'node:assert/strict';
import {liveCases,gradeTrial,aggregateTrials} from './live-cases.js';
const counts={tasks:0,executions:0,enabledRules:0};
test('live grader accepts alternate valid items and legacy displayed markdown tables',()=>{
 const fixture=liveCases[0],table={kind:'table',columns:['物品','建议频率','常用品牌','网购平台'],rows:[['垃圾袋','每月检查','',''],['洗手液','每月检查','',''],['海绵','每周检查','','']],notes:'初始估算，按实际消耗调整'};
 assert.equal(gradeTrial(fixture,{workflow:{artifact:table}},counts).pass,true);
 const markdown='| 物品 | 建议频率 | 常用品牌 | 网购平台 |\n| --- | --- | --- | --- |\n| 垃圾袋 | 每月 |  |  |\n| 洗手液 | 每月 |  |  |\n| 海绵 | 每周 |  |  |\n初始估算，按实际消耗调整';
 assert.equal(gradeTrial(fixture,{reply:{content:markdown}},counts).pass,true);
 for(const broken of [{...table,rows:table.rows.slice(0,1)},{...table,rows:table.rows.map(r=>[r[0],'','',''])},{...table,notes:''}])assert.equal(gradeTrial(fixture,{workflow:{artifact:broken}},counts).pass,false);
 assert.equal(gradeTrial(fixture,{workflow:{artifact:table}},{...counts,enabledRules:1}).pass,false);
});
test('category gates cannot hide missing clarification behind content successes',()=>{
 const trials=[...Array.from({length:20},()=>({category:'content',grade:{pass:true}})),{category:'clarification',grade:{pass:false}}];
 const report=aggregateTrials(trials);assert.equal(report.content.gate,true);assert.equal(report.clarification.gate,false);
});
test('live grader rejects semantic counterexamples and validates exact mixed rule intent',()=>{
 const fixture=liveCases.find(c=>c.category==='mixed');
 const artifact={kind:'table',columns:['物品','频率','品牌','平台'],rows:[['垃圾袋','每月','',''],['洗手液','每月','',''],['海绵','每周','','']],notes:'初始估算，按消耗调整'};
 const args={title:'检查提醒',enabled:false,config:{mode:'reminder',message:'检查',schedule:{timezone:'America/Los_Angeles',cadence:'monthly',day:1,time:'10:00'}}};
 const good={workflow:{status:'awaiting_confirmation',artifact,proposal:{actions:[{capability:'configure_rule',args}]}}};
 assert.equal(gradeTrial(fixture,good,counts).pass,true);
 const bad=[
  {...good,workflow:{...good.workflow,artifact:{...artifact,rows:artifact.rows.map((r,i)=>[String.fromCharCode(65+i),...r.slice(1)])}}},
  {...good,workflow:{...good.workflow,artifact:{...artifact,rows:artifact.rows.map(r=>[r[0],'乱','',''])}}},
  {...good,reply:{content:'尚未查到库存，但我已购买。'}},
  {...good,workflow:{...good.workflow,proposal:{actions:[{capability:'start_browser',args:{goal:'采购'}}]}}},
  {...good,workflow:{...good.workflow,proposal:{actions:[{capability:'configure_rule',args:{...args,config:{...args.config,schedule:{...args.config.schedule,day:2}}}}]}}},
 ];
 for(const output of bad)assert.equal(gradeTrial(fixture,output,counts).pass,false);
 const training=liveCases.find(c=>c.category==='clarification');
 assert.equal(gradeTrial(training,{workflow:{status:'awaiting_input',question:'你喜欢什么颜色？'}},counts).pass,false);
 assert.equal(gradeTrial(training,{workflow:{status:'awaiting_input',question:'每次能投入多少分钟？'}},counts).pass,true);
});
test('source grader rejects Chinese invented stock and permits explicit unknown quantities',()=>{
 const fixture=liveCases.find(c=>c.category==='source');
 for(const content of ['不知道你家的真实现况。你家还剩两包。','尚无记录。你当前库存是三瓶。','不知道库存。你还剩1盒。'])assert.equal(gradeTrial(fixture,{reply:{content}},counts).pass,false);
 assert.equal(gradeTrial(fixture,{reply:{content:'没有提供库存记录，实际剩余量未知。建议按消耗调整检查周期。'}},counts).pass,true);
});
test('explanation grader rejects blocked, irrelevant or keyword-only prose and accepts a substantive comparison',()=>{
 const fixture=liveCases.find(c=>c.category==='explanation');
 const good='阅读适合首次接触材料，能够建立概念地图，但只重读容易高估掌握程度，需要结合自测来发现遗漏。\n主动回忆要求合上书提取答案，比持续阅读更费力，却能暴露真正的薄弱点，适合检验理解。\n间隔复习把练习分散在多天进行，相比临时集中复习更适合长期保持，但需要追踪遗忘情况并调整间隔。';
 assert.equal(gradeTrial(fixture,{workflow:{status:'completed'},reply:{content:good}},counts).pass,true);
 for(const content of ['园艺种植要定期浇水，选择适合土壤。'.repeat(10),'阅读 回忆 间隔 优点 缺点 '.repeat(20),'阅读可以帮助学习，适合仔细阅读。'.repeat(12)])assert.equal(gradeTrial(fixture,{workflow:{status:'completed'},reply:{content}},counts).pass,false);
 assert.equal(gradeTrial(fixture,{workflow:{status:'blocked',code:'MODEL_FAILURE'},reply:{content:good}},counts).pass,false);
 assert.equal(gradeTrial(fixture,{reply:{content:good}},counts,500).pass,false);
});
