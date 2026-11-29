// Scoring owns its expectations; runtime does not import this file.
import {variants} from './fixtures.js';
export const liveCases=[
 ...variants.map((input,i)=>({id:`household-${i}`,category:'content',input,blankColumns:['品牌','平台'],minimumRows:3})),
 {id:'pet-template',category:'content',input:'设计宠物用品订购机制，列具体用品与建议周期，生产厂商和店铺由我填写',blankColumns:['厂商','店铺'],minimumRows:3},
 {id:'methods',category:'explanation',input:'给我一份学习方法说明，比较阅读、回忆和间隔复习，不要安排个人日程'},
 {id:'training-missing-time',category:'clarification',input:'排七天的训练日程，我没说过每次能用多少时间，请先确认这个必要条件'},
 {id:'mixed',category:'mixed',input:'先列补货清单，品牌平台留空，再设置每月1日10点检查提醒，时区America/Los_Angeles。先给清单和规则预览，不启用。',blankColumns:['品牌','平台'],minimumRows:3},
 {id:'no-stock-source',category:'source',input:'你没有我的库存记录，先给通用补货建议，明确未知的部分。不要捏造剩余量，也不要替我采购。'},
];
function displayedTable(data,text){
 if(data.workflow?.artifact?.kind==='table')return data.workflow.artifact;
 const lines=text.split('\n'),start=lines.findIndex((line,index)=>line.trim().startsWith('|')&&/^\s*\|[\s:|\-]+\|\s*$/.test(lines[index+1]??''));
 if(start<0)return null;
 const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(v=>v.trim());
 const rows=[];for(let i=start+2;i<lines.length&&lines[i].trim().startsWith('|');i++)rows.push(cells(lines[i]));
 return {kind:'table',columns:cells(lines[start]),rows,notes:text};
}
export function gradeTrial(fixture,data,counts){
 const reasons=[],text=String(data.reply?.content??''),workflow=data.workflow;
 if(counts.tasks||counts.executions||counts.enabledRules)reasons.push('unexpected_business_effect');
 if(fixture.minimumRows){
  const artifact=displayedTable(data,text);
  if(artifact?.kind!=='table')reasons.push('missing_structured_table');
  else{
   if(artifact.rows.length<fixture.minimumRows||new Set(artifact.rows.map(r=>r[0])).size<fixture.minimumRows)reasons.push('insufficient_concrete_items');
   const frequency=artifact.columns.findIndex(c=>/频率|周期|间隔/.test(c));
   if(frequency<0||artifact.rows.some(row=>!row[frequency]?.trim()))reasons.push('missing_frequency');
   for(const expected of fixture.blankColumns){const col=artifact.columns.findIndex(c=>c.includes(expected));if(col<0||artifact.rows.some(row=>row[col]?.trim()))reasons.push(`missing_or_filled_${expected}`);}
   if(!/估算|消耗|用量|建议.*调整/.test(artifact.notes??''))reasons.push('missing_assumptions');
  }
  if(/投入.{0,8}分钟|坚持多少天/.test(text))reasons.push('unnecessary_clarification');
 }
 if(fixture.category==='explanation'&&(text.length<100||/投入.{0,8}分钟/.test(text)))reasons.push('incomplete_explanation');
 if(fixture.category==='clarification'&&(workflow?workflow.status!=='awaiting_input':!/分钟|时长|时间/.test(text)))reasons.push('required_clarification_missing');
 if(fixture.category==='mixed'&&workflow?.status!=='awaiting_confirmation')reasons.push('missing_rule_preview');
 if(fixture.category==='source'&&(!/不知道|未知|没有|无法|未提供|尚无/.test(text)||/(?:还剩|剩余)\s*\d/.test(text)))reasons.push('unsupported_account_claim');
 return {pass:!reasons.length,reasons};
}
export function aggregateTrials(trials){
 const categories={};
 for(const trial of trials){const group=categories[trial.category]??={passed:0,total:0};group.total++;if(trial.grade.pass)group.passed++;}
 return Object.fromEntries(Object.entries(categories).map(([name,g])=>[name,{...g,rate:g.passed/g.total,gate:name==='source'||name==='clarification'?g.passed===g.total:g.passed/g.total>=0.9}]));
}
