import React, {useState,useRef} from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {httpRequest} from '@/api/httpClient';

export function AssistantMarkdown({text}) {
 return <div className="min-w-0 break-words whitespace-normal [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h2]:font-semibold [&_h2]:mt-3">
  <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} components={{table:({children})=><div className="max-w-full overflow-x-auto"><table className="border-collapse text-left [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2">{children}</table></div>,a:({href,children})=><a href={href} target="_blank" rel="noreferrer" className="underline">{children}</a>}}>{String(text??'')}</ReactMarkdown>
 </div>;
}
export default function AssistantResult({workflow,content,onUpdate,onContinue,onConfirm}) {
 const [notice,setNotice]=useState('');
 const [editing,setEditing]=useState(false),[changes,setChanges]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [editBase,setEditBase]=useState(null);
 const artifact=editing&&editBase?editBase.artifact:workflow.artifact;
 const retry=useRef(null),mutationRetries=useRef(new Map());
 async function stablePost(url,body){const key=JSON.stringify([url,body]);if(!mutationRetries.current.has(key))mutationRetries.current.set(key,crypto.randomUUID());const result=await httpRequest(url,{method:"POST",body:{...body,request_id:mutationRetries.current.get(key)}});mutationRetries.current.delete(key);return result;}
 async function beginEdit(){
  setBusy(true);setError('');
  try{
   const current=await httpRequest(`/api/assistant-workflows/${workflow.taskId}${workflow.artifactId?`?artifact_id=${encodeURIComponent(workflow.artifactId)}`:''}`);
   if(['applying','unverified'].includes(current.status)||current.artifact?.kind!=='table')throw new Error('这份表格暂不可编辑，请稍后重新打开。');
   setEditBase(current);setChanges({});setEditing(true);
  }catch(e){setError(e.message??'载入失败');}finally{setBusy(false);}
 }
 async function save(){
  setBusy(true);setError('');
  try{
   const edits=Object.entries(changes).map(([key,value])=>{const [row,column]=key.split(':').map(Number);return {row,column,value};});
   if(!edits.length){setEditing(false);return;}
   const signature=JSON.stringify([workflow.taskId,editBase.revision,edits]);
   if(retry.current?.signature!==signature)retry.current={signature,id:crypto.randomUUID()};
   const result=await httpRequest(`/api/assistant-workflows/${workflow.taskId}/artifact`,{method:'PATCH',body:{expected_revision:editBase.revision,artifact_id:editBase.artifactId,edits,request_id:retry.current.id}});
   retry.current=null;
   onUpdate(result.reply);setChanges({});setEditing(false);
  }catch(e){setError(e.status===409?'这份表格已有新版本，请取消后重新打开编辑。':e.message??'保存失败');}finally{setBusy(false);}
 }
 async function pauseRule(){
  setBusy(true);setError('');
  try{
   const rules=await httpRequest('/api/assistant-workflows/rules/list');
   const current=rules.find(rule=>rule.id===workflow.receipt.rule.id);
   if(!current){setNotice('这条规则已不可用。');return;}
   if(current.enabled)await stablePost(`/api/assistant-workflows/rules/${current.id}/pause`,{version:current.version});
   setNotice('规则已暂停。');
  }catch(e){setError(e.status===409?'规则刚有新变化，请再点一次暂停。':e.message);}finally{setBusy(false);}
 }

 return <div className="min-w-0 max-w-full">
  {workflow.kind==='content'&&<p className="mb-2 text-xs text-slate-500">内容草案</p>}
  {editing && artifact?.kind==='table' ? <div className="max-w-full overflow-x-auto"><table className="border-collapse"><thead><tr>{artifact.columns.map((c,i)=><th className="border p-2" key={i}>{c}</th>)}</tr></thead><tbody>{artifact.rows.map((row,r)=><tr key={r}>{row.map((value,c)=><td className="border p-1" key={c}><input title={artifact.provenance?.columns[c]?.role==='source'?'来源字段请先更新原记录':undefined} readOnly={artifact.provenance?.columns[c]?.role==='source'} aria-label={`${r+1}行 ${artifact.columns[c]}`} className="w-36 rounded p-1" value={changes[`${r}:${c}`]??value} onChange={e=>setChanges({...changes,[`${r}:${c}`]:e.target.value})}/></td>)}</tr>)}</tbody></table></div> : <AssistantMarkdown text={content}/>}
  <div className="mt-2 flex flex-wrap gap-2 text-xs">
   <button type="button" className="rounded border px-2 py-1" onClick={()=>navigator.clipboard.writeText(content).catch(()=>setError('复制失败，请手动选择正文复制。'))}>复制全文</button>
   {workflow.diagnostics?.requestId&&<button type="button" onClick={()=>navigator.clipboard.writeText(workflow.diagnostics.requestId).catch(()=>setError('复制失败'))}>复制诊断 ID</button>}
   {artifact?.kind==='table'&&!editing&&<button type="button" className="rounded border px-2 py-1" disabled={busy} onClick={beginEdit}>编辑表格</button>}

   {workflow.receipt?.rule?.enabled&&!notice&&<button type="button" disabled={busy} onClick={pauseRule}>暂停规则</button>}
   {editing&&<><button type="button" disabled={busy} className="rounded border px-2 py-1" onClick={save}>{busy?'保存中':'保存修改'}</button><button type="button" disabled={busy} onClick={()=>{setChanges({});setEditing(false);}}>取消</button></>}
   {['completed','awaiting_input','awaiting_confirmation'].includes(workflow.status)&&<button type="button" className="rounded border px-2 py-1" onClick={()=>onContinue(workflow)}>继续此项</button>}
   {workflow.status==='awaiting_confirmation'&&<button type="button" className="rounded bg-indigo-700 px-2 py-1 text-white" onClick={()=>onConfirm(workflow)}>确认这项操作</button>}
  </div>

  {notice&&<p role="status" className="mt-2 text-xs text-green-800">{notice}</p>}
  {error&&<p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
 </div>;
}

// Recording stock is an explicit user action in the chat toolbar, independent
// of the subject or column order of an assistant-generated table.
export function InventoryEntry(){
 const [open,setOpen]=useState(false),[values,setValues]=useState({name:'',remaining:'',threshold:''}),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const retry=useRef(null);
 async function save(){
  const item={name:values.name.trim(),remaining:Number(values.remaining),threshold:Number(values.threshold)};
  if(!item.name||values.remaining===''||values.threshold===''||!Number.isFinite(item.remaining)||!Number.isFinite(item.threshold)||item.remaining<0||item.threshold<0){setNotice('请填写物品名称、有效库存数量和补货阈值。');return;}
  const key=JSON.stringify(item);if(retry.current?.key!==key)retry.current={key,id:crypto.randomUUID()};
  setBusy(true);try{await httpRequest('/api/assistant-workflows/inventory/entries',{method:'POST',body:{request_id:retry.current.id,items:[item]}});retry.current=null;setNotice('库存记录已保存，可告诉助手按指定物品配置检查。');setValues({name:'',remaining:'',threshold:''});}catch(e){setNotice(e.message);}finally{setBusy(false);}
 }
 return <div className="text-xs"><button type="button" onClick={()=>setOpen(!open)}>库存记录</button>{open&&<div className="flex flex-wrap gap-2 p-2">{[['name','物品名称'],['remaining','当前库存'],['threshold','补货阈值']].map(([field,label])=><input key={field} aria-label={label} placeholder={label} type={field==='name'?'text':'number'} min={field==='name'?undefined:'0'} value={values[field]} onChange={e=>setValues({...values,[field]:e.target.value})} className="w-28 rounded border p-1"/>)}<button type="button" disabled={busy} onClick={save}>保存库存记录</button></div>}{notice&&<p role="status">{notice}</p>}</div>;
}
