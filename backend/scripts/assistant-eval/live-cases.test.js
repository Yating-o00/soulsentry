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
