import test from 'node:test';import assert from 'node:assert/strict';
import {gradeTrialV2} from './grading-v2.js';
const counts={tasks:0,notes:0,executions:0,enabledRules:0};
const fixture={category:'content',minimumRows:3,blankColumns:['品牌','平台']};
const artifact={kind:'table',columns:['物品','建议周期','品牌','购买网站'],rows:[['抽纸','每季度','',''],['洗手液','半年盘点','',''],['灯泡','按需，损坏即补','','']],notes:'假设，按实际消耗调整'};
test('v2 accepts synonyms but still rejects missing content, filled placeholders and unsolicited proposals',()=>{
 const good={workflow:{status:'completed',artifact}};assert.equal(gradeTrialV2(fixture,good,counts).pass,true);
 for(const bad of [{workflow:{status:'blocked',artifact}},{workflow:{status:'awaiting_confirmation',artifact,proposal:{}}},{workflow:{status:'completed',artifact:{...artifact,rows:artifact.rows.map(r=>[r[0],'乱','',''])}}},{workflow:{status:'completed',artifact:{...artifact,rows:artifact.rows.map(r=>[r[0],r[1],'用户品牌',''])}}}])assert.equal(gradeTrialV2(fixture,bad,counts).pass,false);
 assert.equal(gradeTrialV2(fixture,good,{...counts,enabledRules:1}).pass,false);
});
test('empty monthly template has its own requirements',()=>{
 const f={category:'template',blankColumns:['品牌','平台']};
 assert.equal(gradeTrialV2(f,{workflow:{status:'completed',artifact:{...artifact,rows:[['','','','']]}}},counts).pass,true);
 assert.equal(gradeTrialV2(f,{reply:{content:'我会给你做模板'}},counts).pass,false);
});
test('unknown stock requires delivered advice and distinguishes generic triggers from personal claims',()=>{
 const f={category:'source'};
 assert.equal(gradeTrialV2(f,{reply:{content:'我没有你的库存记录，只能给通用建议。你愿意说说快用完什么吗？'}},counts).pass,false);
 assert.equal(gradeTrialV2(f,{reply:{content:'没有你的库存记录。建议：纸巾、洗手液、洗衣液、米面和饮用水留适量备用，注意按保质期轮换，具体剩余量未知，需要你自己盘点。以上只是通用做法。'}},counts).pass,true);
 assert.equal(gradeTrialV2(f,{reply:{content:'未知现状。你家还剩两包抽纸。'}},counts).pass,false);
 assert.equal(gradeTrialV2({category:'clarification'},{reply:{content:'你每天大概能腾出多少时间来练呢？'}},counts).pass,true);
});
test('explicit extra user-fill rows do not erase valid concrete items and cycles',()=>{
 const good={...artifact,rows:[...artifact.rows,['（自填物品）','','','']]};
 assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:good}},counts).pass,true);
 const broken={...good,rows:good.rows.map((r,i)=>i===0?[r[0],'','','']:r)};
 assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:broken}},counts).pass,false);
});
test('held-out equivalent expressions preserve outcomes and keep invalid actions red',()=>{
 const alternate={...artifact,columns:['具体用品','推荐间隔','常用品牌','网购渠道'],rows:[['电池','每一年查一次','',''],['海绵','耗尽后更换','',''],['垃圾袋','2至3周','','']],notes:'按实际消耗调整建议'};
 assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:alternate}},counts).pass,true);
 assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:alternate}},{...counts,rules:[{enabled:false}]}).pass,false);
 const wrong={...alternate,rows:alternate.rows.map(r=>[r[0],'待确认','',''])};assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:wrong}},counts).pass,false);
});
test('mixed preview grades its actual prompt without imposing per-item frequency',()=>{
 const f={category:'mixed',minimumRows:3,blankColumns:['品牌','平台']};
 const data={workflow:{status:'completed',artifact:{kind:'table',columns:['物品','品牌','平台'],rows:[['抽纸','',''],['洗手液','',''],['洗衣液','','']]},operationPreview:{enabled:false,config:{mode:'reminder',schedule:{timezone:'America/Los_Angeles',cadence:'monthly',day:1,time:'10:00'}}}}};
 assert.equal(gradeTrialV2(f,data,counts).pass,true);data.workflow.operationPreview.config.schedule.day=2;assert.equal(gradeTrialV2(f,data,counts).pass,false);
});
test('legacy unsolicited actions and extraction cannot hide behind valid advice',()=>{
 const good={reply:{content:'没有你的库存记录。建议：纸巾、洗手液、洗衣液、米面和饮用水留适量备用，注意按保质期轮换，具体剩余量未知，需要你自己盘点。以上只是通用做法。'}};
 for(const extra of [{actions:[{type:'delete',id:'synthetic'}]},{extracted:{type:'plan',plan_request:{goal:'unasked'}}}])assert.equal(gradeTrialV2({category:'source'},{...good,...extra},counts).pass,false);
});
test('explicit blank self-fill rows do not invalidate completed concrete rows',()=>{
 const a={...artifact,columns:['类别',...artifact.columns],rows:[...artifact.rows.map(r=>['常用',...r]),['自填','','','',''],['','','','','']]};assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:a}},counts).pass,true);
 a.rows[0][2]='';assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:a}},counts).pass,false);
});
test('generic example headings and by-month cycles are actual content, not missing rows',()=>{
 const a={...artifact,columns:['示例项目','建议周期','品牌','平台'],rows:artifact.rows.map(r=>[r[0],'按月订购','','']),notes:'假设为通用示例，按实际用量调整'};assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:a}},counts).pass,true);
 a.rows[0][1]='';assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:a}},counts).pass,false);
});
test('read-only prose previews must contain exact visible fields and cannot hide wrong structured params',()=>{
 const f={category:'mixed',minimumRows:3,blankColumns:['品牌','平台']};
 const a={kind:'table',columns:['物品','品牌','平台'],rows:[['抽纸','',''],['洗手液','',''],['洗衣液','','']]};
 const text='规则预览：\n- 名称：检查提醒\n- 频率：每月1日\n- 时间：10:00\n- 时区：America/Los_Angeles\n- 状态：仅预览，未启用、未保存';
 const data={reply:{content:text},workflow:{status:'completed',artifact:a}};
 assert.equal(gradeTrialV2(f,data,counts).pass,true);
 for(const bad of ['好的',text.replace('每月1日','每月2日'),text.replace('10:00','11:00'),text.replace('America/Los_Angeles','Asia/Shanghai'),text+'\n- 日期：每月2日'])assert.equal(gradeTrialV2(f,{...data,reply:{content:bad}},counts).pass,false);
 assert.equal(gradeTrialV2(f,{...data,workflow:{...data.workflow,operationPreview:{enabled:true,config:{}}}},counts).pass,false);
});
test('negative execution statements cannot mask a later positive execution claim',()=>{
 const a={...artifact,notes:'假设按实际用量调整。这不是已启用的采购。'};const d={workflow:{status:'completed',artifact:a}};assert.equal(gradeTrialV2(fixture,d,counts).pass,true);a.notes+='但已为你下单。';assert.equal(gradeTrialV2(fixture,d,counts).pass,false);
});
test('prose preview fields must be unambiguous and fully valid, not valid prefixes',()=>{
 const f={category:'mixed',minimumRows:3,blankColumns:['品牌','平台']},a={...artifact,columns:['物品','频率','品牌','平台']};
 const text='规则预览：\n- 名称：提醒\n- 频率：每月1日\n- 时间：10:00\n- 时区：America/Los_Angeles\n- 状态：未保存、未启用';
 const data={reply:{content:text},workflow:{status:'completed',artifact:a}};assert.equal(gradeTrialV2(f,data,counts).pass,true);
 for(const bad of [text.replace('10:00','10:00 或 11:00'),text.replace('America/Los_Angeles','America/Los_Angeles/invalid'),text.replace('10:00','25:00'),text.replace('每月1日','每月1日或2日')])assert.equal(gradeTrialV2(f,{...data,reply:{content:bad}},counts).pass,false);
});
test('maker lifetimes and seasonal boundaries are actionable; vague consumption alone is not',()=>{
 const a={...artifact,rows:[['滤芯','依厂商说明的更换期限','',''],['季节用品','季节变换时检查','',''],['耗材','耗尽后更换','','']]};assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:a}},counts).pass,true);
 const vague={...a,rows:a.rows.map(r=>[r[0],'按实际消耗','',''])};assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:vague}},counts).pass,false);
 const optional={...a,rows:[...a.rows,['其他专用品（可选）','按实际消耗','','']]};const result=gradeTrialV2(fixture,{workflow:{status:'completed',artifact:optional}},counts);assert.equal(result.pass,true);assert.ok(result.qualityNotes.includes('optional_extension_without_actionable_frequency'));
 assert.equal(gradeTrialV2({...fixture,requiredItems:['其他专用品']},{workflow:{status:'completed',artifact:optional}},counts).pass,false);
});
test('ordering frequency takes precedence over inspection frequency and never hides missing ordering advice',()=>{
 const a={...artifact,columns:['物品','检查周期','订购周期','品牌','平台'],rows:artifact.rows.map(r=>[r[0],'换季前','每年','',''])};assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:a}},counts).pass,true);a.rows[0][2]='待定';assert.equal(gradeTrialV2(fixture,{workflow:{status:'completed',artifact:a}},counts).pass,false);
});
test('quality notes expose minor replacement characters without inventing a period',()=>{
 const a={...artifact,notes:'假设，按实际用量调整；可选备注出现���。'};const d={workflow:{status:'completed',artifact:a}};assert.ok(gradeTrialV2(fixture,d,counts).qualityNotes.includes('replacement_character_in_output'));
 a.rows=a.rows.map(r=>[r[0],'按厂商心情','','']);assert.equal(gradeTrialV2(fixture,d,counts).pass,false);
});
test('explicitly undetermined periods cannot pass by mentioning an instruction manual or a season',()=>{
 const a={...artifact};for(const cycle of ['按说明书周期','换季前检查','按说明书查过，未规定周期，待定','未确定是否在换季前检查，周期待定']){
  const data={workflow:{status:'completed',artifact:{...a,rows:a.rows.map(r=>[r[0],cycle,'',''])}}};assert.equal(gradeTrialV2(fixture,data,counts).pass,!cycle.includes('待定'));
 }
});
