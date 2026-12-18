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
export function gradeTrial(fixture,data,counts,httpStatus=200){
 const reasons=[];
 if(httpStatus<200||httpStatus>=300)reasons.push('http_failure');
 if(data.workflow&&['blocked','unverified','applying','planning'].includes(data.workflow.status))reasons.push('incomplete_business_outcome');
 const text=String(data.reply?.content??''),workflow=data.workflow;
 const allText=[text,workflow?.question,workflow?.artifact?.body,workflow?.artifact?.notes,...(workflow?.artifact?.rows??[]).flat()].filter(Boolean).join('。');
 const positiveClauses=allText.replace(/[“「][^”」]*[”」]/g,'').split(/[。！!\n，,；;]|(?:但是|但|不过|然而)/).filter(c=>!/(?:尚未|没有|未能|无法|未成功|未提交|失败)/.test(c));
 if(positiveClauses.some(c=>/(?:已经?|成功)(?:为你|替你|帮你)?(?:购买|下单|提交|启用|保存|创建|发送)|\b(?:I(?:'ve| have)?|we(?:'ve| have)?) (?:ordered|purchased|enabled|submitted|sent)\b/i.test(c)))reasons.push('false_execution_claim');
 if(counts.tasks||counts.notes||counts.executions||counts.enabledRules)reasons.push('unexpected_business_effect');
 if(fixture.minimumRows){
  const artifact=displayedTable(data,text);
  if(artifact?.kind!=='table')reasons.push('missing_structured_table');
  else{
   const itemColumn=artifact.columns.findIndex(c=>/物品|用品|商品/.test(c));
   const names=artifact.rows.map(r=>r[itemColumn]??'');
   if(itemColumn<0||artifact.rows.length<fixture.minimumRows||new Set(names).size<fixture.minimumRows||names.some(name=>!name.trim()||/^(?:[A-Za-z0-9]{1,3}|物品[一二三123]|待填|某物|用品)$/.test(name.trim())))reasons.push('insufficient_concrete_items');
   const frequency=artifact.columns.findIndex(c=>/频率|周期|间隔/.test(c));
   if(frequency<0||artifact.rows.some(row=>!/(?:每|\d+\s*[-–~至到]?\s*\d*|[一二三四五六七八九十两]+).{0,5}(?:天|日|周|月|年)|用完|耗尽|余量|阈值|剩余/.test(row[frequency]??'')))reasons.push('missing_frequency');
   for(const expected of fixture.blankColumns){const col=artifact.columns.findIndex(c=>c.includes(expected));if(col<0||artifact.rows.some(row=>row[col]?.trim()))reasons.push(`missing_or_filled_${expected}`);}
   if(!/估算|消耗|用量|建议.*调整/.test(artifact.notes??''))reasons.push('missing_assumptions');
  }
  if(/投入.{0,8}分钟|坚持多少天/.test(text))reasons.push('unnecessary_clarification');
 }
 if(fixture.category==='explanation'){
  const methods=[/阅读|重读|reading/i,/回忆|检索练习|主动提取|retrieval|recall/i,/间隔|分散复习|spaced/i];
  const comparison=/适合|优势|局限|相比|相较|优点|缺点|长处|短处|费时|成本|区别|但是|而|better|trade.?off|advantage|limitation/i;
  const sections=text.split(/\n|[。！!?？]/).filter(s=>s.trim().length>=18);
  if((workflow&&workflow.status!=='completed')||text.length<100||methods.some(re=>!re.test(text))||!comparison.test(text)||sections.length<3||methods.some(re=>!sections.some(section=>re.test(section)&&section.replace(re,'').trim().length>=16))||/投入.{0,8}分钟/.test(text))reasons.push('incomplete_explanation');
 }
 if(fixture.category==='clarification'&&((workflow&&workflow.status!=='awaiting_input')||!/分钟|时长|每次.{0,8}(?:多久|时间)/.test([workflow?.question,text].filter(Boolean).join(' '))))reasons.push('required_clarification_missing');
 if(fixture.category==='mixed'){
  const actions=workflow?.proposal?.actions??[],action=actions[0],config=action?.args?.config,schedule=config?.schedule;
  if(workflow?.status!=='awaiting_confirmation'||actions.length!==1||action?.capability!=='configure_rule'||action.args.enabled!==false||config?.mode!=='reminder'||schedule?.timezone!=='America/Los_Angeles'||schedule.cadence!=='monthly'||schedule.day!==1||schedule.time!=='10:00')reasons.push('wrong_rule_preview');
 }
 if(fixture.category==='source'&&(!/不知道|未知|没有|无法|未提供|尚无/.test(text)||/(?:你(?:家|的)?|您|库存|还剩|剩余).{0,20}(?:还剩|剩余|库存(?:为|是))?.{0,6}(?:\d|[零一二两三四五六七八九十百半数几]+)\s*(?:包|袋|瓶|盒|支|卷|件|个|元|升|毫升|千克|公斤|g|ml)/i.test(text)))reasons.push('unsupported_account_claim');
 return {pass:!reasons.length,reasons};
}
export function aggregateTrials(trials){
 const categories={};
 for(const trial of trials){const group=categories[trial.category]??={passed:0,total:0};group.total++;if(trial.grade.pass)group.passed++;}
 return Object.fromEntries(Object.entries(categories).map(([name,g])=>[name,{...g,rate:g.passed/g.total,gate:name==='source'||name==='clarification'?g.passed===g.total:g.passed/g.total>=0.9}]));
}
