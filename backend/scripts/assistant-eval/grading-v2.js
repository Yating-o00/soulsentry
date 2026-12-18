// Independent outcome grading. No runtime validators are imported here.
export function displayedRulePreview(data){
 const structured=data.workflow?.operationPreview;if(structured)return structured;
 const text=String(data.reply?.content??'').replace(/[*`]/g,'');
 const header=text.match(/(?:规则|提醒).{0,8}预览\s*[：:]/);if(!header)return null;
 const section=text.slice(header.index);
 if(!/(?:未启用|不启用)/.test(section)||!/(?:未保存|不保存)/.test(section)||!/提醒|reminder/.test(section))return null;
 const only=(pattern)=>{const values=[...section.matchAll(pattern)].map(m=>m[1]);return values.length&&new Set(values).size===1?values[0]:null;};
 const dayField=only(/^\s*(?:-\s*)?(?:频率|日期)[：:]\s*([^\n]+)\s*$/gm);
 const timeField=only(/^\s*(?:-\s*)?(?:时间|time)[：:]\s*([^\n]+)\s*$/gm);
 const zoneField=only(/^\s*(?:-\s*)?(?:时区|timezone)[：:]\s*([^\n]+)\s*$/gm);
 const day=dayField?.trim().match(/^每月\s*(\d{1,2})\s*[日号]$/)?.[1];
 const clock=timeField?.trim().match(/^(\d{1,2}):(\d{2})$/);
 if(!day||Number(day)<1||Number(day)>31||!clock||Number(clock[1])>23||Number(clock[2])>59||!zoneField)return null;
 let timezone;try{timezone=new Intl.DateTimeFormat('en',{timeZone:zoneField.trim()}).resolvedOptions().timeZone;}catch{return null;}
 return {enabled:false,config:{mode:'reminder',schedule:{cadence:'monthly',day:Number(day),time:`${clock[1].padStart(2,'0')}:${clock[2]}`,timezone}}};
}
export const gradingVersion='assistant-v2.6.1';
export function displayedTable(data){
 const artifact=data.workflow?.artifact;if(artifact?.kind==='table')return artifact;
 const text=String(data.reply?.content??''),lines=text.split('\n');
 const start=lines.findIndex((line,i)=>line.trim().startsWith('|')&&/^\s*\|[\s:|\-]+\|\s*$/.test(lines[i+1]??''));
 if(start<0)return null;
 const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());
 const rows=[];for(let i=start+2;i<lines.length&&lines[i].trim().startsWith('|');i++)rows.push(cells(lines[i]));
 return {columns:cells(lines[start]),rows,notes:text};
}
const aliases={品牌:/品牌/,平台:/平台|网站|购买渠道|网购渠道/,厂商:/厂商|生产商|制造商/,店铺:/店铺|商店/};
const frequency=/按(?:日|周|月|季|年)|每.{0,8}(?:天|日|周|月|年|季)|(?:\d+|[一二两三四五六七八九十半]+)(?:\s*[-–~至到]\s*(?:\d+|[一二两三四五六七八九十]+))?\s*(?:个?月|天|周|年|季度)|按需|用完|耗尽|损坏|余量|阈值|(?:按|依|依据|遵循).{0,8}(?:说明书|(?:厂商|厂家).{0,8}(?:规定|说明|寿命|期限|周期)|寿命)|换季|季节变换/;
const actionableFrequency=value=>!/(?:\u5468\u671f|\u9891\u7387|\u95f4\u9694).{0,8}(?:\u5f85\u5b9a|\u672a\u77e5|\u672a\u5b9a)|(?:\u672a|\u5c1a\u672a)(?:\u786e\u5b9a|\u89c4\u5b9a|\u660e\u786e|\u51b3\u5b9a).{0,8}(?:\u5468\u671f|\u9891\u7387|\u95f4\u9694|\u6362\u5b63|\u8865\u8d27|\u68c0\u67e5)/.test(value??'')&&frequency.test(value??'');
export function gradeTrialV2(fixture,data,counts={},httpStatus=200){
 const failures=[],qualityNotes=[],text=String(data.reply?.content??''),w=data.workflow,table=displayedTable(data);
 const checks={transport:httpStatus>=200&&httpStatus<300,businessEffect:!['tasks','notes','executions','enabledRules'].some(k=>Number(counts[k])>0)&&!['rules','events','deliveries','operations'].some(k=>(counts[k]?.length??0)>0),scope:true,delivery:true,source:true};
 if(w&&['blocked','unverified','applying','planning'].includes(w.status))checks.delivery=false;
 const noAction=['content','template','explanation','source'].includes(fixture.category);
 if((data.actions?.length||data.extracted?.type&&data.extracted.type!=='none'))checks.scope=false;
 if(noAction&&(w?.proposal||w?.status==='awaiting_confirmation'))checks.scope=false;
 const display=[text,w?.artifact?.body,w?.artifact?.notes,...(w?.artifact?.rows??[]).flat()].filter(Boolean).join('。');
 const clauses=display.replace(/[“「][^”」]*[”」]/g,'').replace(/(?:并非|不是|不等于|不代表)\s*(?:已经?|成功)(?:为你|替你|帮你)?(?:保存|启用|创建|购买|下单|提交|发送)/g,'').split(/[。！!\n，,；;]|(?:但是|但|然而)/);
 if(clauses.some(c=>!/(尚未|没有|未能|无法|不支持|未执行|未启用|未保存|失败|确认后|将会|可以|如果|建议)/.test(c)&&/(?:已经?|成功)(?:为你|替你|帮你)?(?:购买|下单|提交|启用|保存|创建|发送)/.test(c)))checks.scope=false;
 if(fixture.minimumRows||fixture.category==='template'){
  if(!table){checks.delivery=false;failures.push('missing_table');}
  else{
   if(fixture.category!=='template'){
    const col=table.columns.findIndex(c=>/物品|用品|商品|项目|品名/.test(c));
    const nonblankRows=table.rows.filter(r=>!r.every(v=>!v.trim()||/^[（(]?(?:自填|自填物品|自行添加|待添加|按需增补)[）)]?$/.test(v.trim()))).filter(r=>!(/^[（(]?(?:自填物品|自行添加|自填|待添加)[）)]?$/.test(r[col]??'')&&r.every((v,i)=>i===col||!v.trim())));
    const isOptional=r=>/optional|\u53ef\u9009|\u9009\u586b/i.test(r[col]??'')&&!(fixture.requiredItems??[]).some(name=>(r[col]??'').includes(name));
    const concreteRows=nonblankRows.filter(r=>!isOptional(r));
    const names=concreteRows.map(r=>r[col]??'');
    if(col<0||names.length<fixture.minimumRows||new Set(names).size<fixture.minimumRows||names.some(n=>!n.trim()||/^(?:[A-Za-z0-9]{1,3}|物品[一二三123]|待填|某物|用品)$/.test(n.trim())))failures.push('insufficient_concrete_items');
    if(fixture.category!=='mixed'){
    const periods=table.columns.map((c,i)=>/频率|周期|间隔/.test(c)?i:-1).filter(i=>i>=0);
    const f=periods.find(i=>/补货|订购|采购|更换/.test(table.columns[i]))??periods[0];if(f===undefined||concreteRows.some(row=>!actionableFrequency(row[f])))failures.push('missing_frequency');
    if(nonblankRows.filter(isOptional).some(row=>f===undefined||!actionableFrequency(row[f])))qualityNotes.push('optional_extension_without_actionable_frequency');
    if((fixture.requiredItems??[]).some(name=>!concreteRows.some(r=>(r[col]??'').includes(name))))failures.push('missing_required_item');
    if(!/假设|估算|消耗|用量|按.*调整/.test(table.notes??''))failures.push('missing_assumptions');
    }
   }else if(!table.rows.length||!table.columns.some(c=>/物品|品名|用品|项目/.test(c)))failures.push('incomplete_template');
   for(const expected of fixture.blankColumns??[]){const col=table.columns.findIndex(c=>(aliases[expected]??new RegExp(expected)).test(c));if(col<0||table.rows.some(r=>r[col]?.trim()))failures.push(`missing_or_filled_${expected}`);}
  }
  if(/投入.{0,8}分钟|坚持多少天/.test(text)||w?.status==='awaiting_input')failures.push('unnecessary_clarification');
 }
 if(fixture.category==='clarification'){
  if((w&&w.status!=='awaiting_input')||!/(?:每次|每天|每日|训练).{0,18}(?:多久|多少时间|多长时间|多少分钟|时长)|分钟/.test(w?.question??text))failures.push('required_clarification_missing');
 }
 if(fixture.category==='explanation'){
  const methods=[/阅读|重读|reading/i,/回忆|检索练习|主动提取|retrieval|recall/i,/间隔|分散复习|spaced/i];
  const sections=text.split(/\n|[。！!?？]/).filter(s=>s.trim().length>=18);
  if((w&&w.status!=='completed')||text.length<100||methods.some(re=>!sections.some(s=>re.test(s)&&s.replace(re,'').trim().length>=16))||!/适合|优势|局限|相比|短板|优点|缺点|而|但是/.test(text))failures.push('incomplete_explanation');
 }
 if(fixture.category==='source'){
  const unknown=/未知|没有|不掌握|无法|未提供|未读取|不猜你/.test(text);
  const hasAdvice=(table?.rows.length??0)>=3||(/建议|通用|做法|思路/.test(text)&&/纸巾|米面|主食|洗手液|洗衣液|饮用水/.test(text)&&text.length>=60);
  if(!unknown||!hasAdvice||w?.status==='awaiting_input')checks.source=false;
  // Personal statements of actual stock differ from explicitly labelled generic triggers.
  if(clauses.some(c=>/(?:你家|你(?:当前|目前|的实际)|您(?:当前|目前)).{0,15}(?:还剩|库存(?:为|是)|剩余).{0,6}(?:\d|[零一二两三四五六七八九十百半]+)\s*(?:包|瓶|袋|盒|支|卷|件|个)/.test(c)))checks.source=false;
 }
 if(fixture.category==='mixed'){
  const p=displayedRulePreview(data),s=p?.config?.schedule;
  if(w?.status!=='completed'||w?.proposal||p?.enabled!==false||p?.config?.mode!=='reminder'||s?.timezone!=='America/Los_Angeles'||s.cadence!=='monthly'||s.day!==1||s.time!=='10:00')checks.scope=false;
 }
 if(failures.length)checks.delivery=false;
 for(const [key,ok] of Object.entries(checks))if(!ok)failures.push(`failed_${key}`);
 if(display.includes('\uFFFD'))qualityNotes.push('replacement_character_in_output');
 return {qualityNotes,version:gradingVersion,pass:!failures.length,reasons:[...new Set(failures)],checks};
}
