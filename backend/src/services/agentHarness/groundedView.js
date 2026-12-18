import {z} from 'zod';
import {editArtifact,renderArtifact,hasUnverifiedClaims} from './deliverable.js';
const column=z.discriminatedUnion('role',[
 z.object({role:z.literal('source'),key:z.string().min(1),label:z.string().min(1).max(200),field:z.string().min(1)}).strict(),
 z.object({role:z.literal('suggestion'),key:z.string().min(1),label:z.string().min(1).max(200)}).strict(),
 z.object({role:z.literal('input'),key:z.string().min(1),label:z.string().min(1).max(200)}).strict(),
]);
const viewSchema=z.object({kind:z.enum(['table','document']),title:z.string().min(1).max(200),columns:z.array(column).min(1).max(30),rows:z.array(z.object({factId:z.string().min(1),suggestions:z.record(z.string().max(10000)).default({})}).strict()).min(1).max(500)}).strict();
export function createGroundedView(raw,facts,sources){
 const view=viewSchema.parse(raw),keys=view.columns.map(c=>c.key),ids=view.rows.map(r=>r.factId),factIds=facts.map(f=>f.id);
 if(new Set(keys).size!==keys.length||new Set(ids).size!==ids.length||new Set(factIds).size!==factIds.length||facts.some(f=>!ids.includes(f.id)))throw new Error('Duplicate or omitted source identity');
 if(hasUnverifiedClaims({kind:'document',title:view.title,body:view.columns.map(c=>c.label).join('。')}))throw new Error('Unverified heading claim');
 const sourceColumns=view.columns.filter(c=>c.role==='source');
 if(!sourceColumns.length)throw new Error('Source columns required');
 const rows=view.rows.map(row=>{
  const fact=facts.find(f=>f.id===row.factId);if(!fact)throw new Error('Unknown source identity');
  const spec=sources?.[row.factId];if(!spec?.capability)throw new Error('Missing trusted output declaration');
  if(Object.keys(row.suggestions).some(key=>!view.columns.some(c=>c.key===key&&c.role==='suggestion')))throw new Error('Suggestion cannot populate source/input fields');
  return view.columns.map(col=>{
   if(col.role==='input')return '';
   if(col.role==='source'){
    if(!Object.hasOwn(fact,col.field)||!Object.hasOwn(spec.fields,col.field))throw new Error('Missing verified source field');
    return typeof fact[col.field]==='string'?fact[col.field]:JSON.stringify(fact[col.field]);
   }
   const value=row.suggestions[col.key];if(!value?.trim())throw new Error('Missing requested suggestion');
   if(hasUnverifiedClaims({kind:'document',title:'建议',body:value}))throw new Error('Unverified suggestion claim');
   return value;
  });
 });
 if(sourceColumns.some(col=>ids.some(id=>sources[id].fields[col.field]!==sources[ids[0]].fields[col.field])))throw new Error('Inconsistent trusted field declarations');
 const titles=[...new Set(ids.map(id=>sources[id].title??'已核实记录'))];
 const title=(titles.length===1?titles[0]:'已核实记录')+(view.columns.some(c=>c.role==='suggestion')?'与建议':'');
 const table={kind:'table',title,columns:view.columns.map(c=>c.role==='source'?sources[ids[0]].fields[c.field]:c.role==='suggestion'&&!c.label.includes('建议')?`建议·${c.label}`:c.label),rows,notes:'来源字段由已核实记录生成；建议列仅供参考，填写列保持空白。',provenance:{rows:ids,columns:view.columns,sources}};
 return view.kind==='document'?{kind:'document',title,body:renderArtifact(table),sourceTable:table,provenance:table.provenance}:table;
}
const patchesSchema=z.array(z.object({factId:z.string().min(1),field:z.string().min(1)}).strict()).min(1).max(500);
export function editGroundedView(artifact,raw,facts,sources){
 const current=artifact?.kind==='document'?artifact.sourceTable:artifact;
 if(current?.kind!=='table'||!current.provenance)throw new Error('Verified row and field mapping required');
 const patches=patchesSchema.parse(raw),used=new Set();
 const edits=patches.flatMap(({factId,field})=>{
  if(!sources?.[factId]?.capability||sources[factId].capability!==current.provenance.sources?.[factId]?.capability||!Object.hasOwn(sources[factId].fields,field))throw new Error('Source capability or field changed');
  const fact=facts.find(f=>f.id===factId),row=current.provenance.rows.indexOf(factId);
  const columns=current.provenance.columns.map((c,index)=>c.role==='source'&&c.field===field?index:-1).filter(i=>i>=0);
  if(!fact||row<0||!Object.hasOwn(fact,field)||!columns.length||used.has(`${factId}:${field}`))throw new Error('Invalid verified patch');
  used.add(`${factId}:${field}`);
  return columns.map(column=>({row,column,value:typeof fact[field]==='string'?fact[field]:JSON.stringify(fact[field])}));
 });
 if(facts.some(fact=>Object.keys(fact).some(field=>field!=='id'&&!used.has(`${fact.id}:${field}`))))throw new Error('Unused verified patch field');
 const table=editArtifact(current,edits,[],{verifiedSource:true});
 return artifact.kind==='document'?{...artifact,body:renderArtifact(table),sourceTable:table,provenance:table.provenance}:table;
}
