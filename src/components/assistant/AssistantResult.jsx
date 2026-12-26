import React, {useState,useRef,useEffect} from 'react';
import RulePause from './RulePause';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {httpRequest, getAccessToken} from '@/api/httpClient';
import RuleDelivery from './RuleDelivery';

export function AssistantMarkdown({text}) {
 return <div className="min-w-0 break-words whitespace-normal [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h2]:font-semibold [&_h2]:mt-3">
  <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} components={{table:({children})=><div className="max-w-full overflow-x-auto"><table className="border-collapse text-left [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2">{children}</table></div>,a:({href,children})=><a href={href} target="_blank" rel="noreferrer" className="underline">{children}</a>}}>{String(text??'')}</ReactMarkdown>
 </div>;
}
function TableColumnHeading({label, role}) {
 return <th scope="col" className="border p-2 text-left align-top">
  <div>{label}</div>
  {role === 'source' ? (
   <details className="mt-1 text-xs font-normal">
    <summary className="min-h-8 cursor-pointer py-2 text-indigo-800 underline">只读 · 来源说明</summary>
    <p className="whitespace-normal">此列来自原始记录，只能在原记录中更新。</p>
   </details>
  ) : (
   <div className="mt-1 text-xs font-normal text-slate-600">
    {role === 'input' ? '可填写' : role === 'suggestion' ? '建议列' : '来源未知'}
   </div>
  )}
 </th>;
}

export default function AssistantResult(props) {
 return <AssistantResultBody key={JSON.stringify([props.workflow.taskId, props.workflow.artifactId])} {...props}/>;
}

function AssistantResultBody({workflow,content,onUpdate,onContinue,onConfirm}) {
 const [editing,setEditing]=useState(false),[changes,setChanges]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [editBase,setEditBase]=useState(null);
 const [conflict,setConflict]=useState(false),[confirmDiscard,setConfirmDiscard]=useState(false),[conflictNotice,setConflictNotice]=useState(''),[copyError,setCopyError]=useState('');
 const pending=useRef(false), editToken=useRef(null), inputs=useRef(new Map()), focusedCell=useRef(null), copyGeneration=useRef(0), copyOperation=useRef(0);
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
 const artifact=editing&&editBase?editBase.artifact:workflow.artifact;
 const retry=useRef(null);
 function closeEdit(){
  setChanges({});setEditing(false);setEditBase(null);setConflict(false);setConfirmDiscard(false);
  setConflictNotice('');setCopyError('');
  retry.current=null;focusedCell.current=null;copyGeneration.current+=1;
 }
 const edits=editing ? artifact.rows.flatMap((row,r)=>row.flatMap((value,c)=>{
  const key=`${r}:${c}`;
  return artifact.provenance?.columns?.[c]?.role!=='source' && Object.prototype.hasOwnProperty.call(changes,key) && changes[key]!==String(value??'')
   ? [{row:r,column:c,value:changes[key]}] : [];
 })) : [];
 const blanks=editing ? artifact.rows.flatMap((row,r)=>row.flatMap((value,c)=>{
  const key=`${r}:${c}`;
  return artifact.provenance?.columns?.[c]?.role!=='source' && (changes[key]??String(value??''))==='' ? [key] : [];
 })) : [];
 function changeCell(r,c,value){
  const key=`${r}:${c}`;
  setChanges(previous=>{
   const next={...previous};
   if(value===String(artifact.rows[r][c]??''))delete next[key];
   else next[key]=value;
   return next;
  });
 }
 function nextBlank(){
  const current=focusedCell.current;
  const currentCellIndex=current?Number(current.split(':')[0])*artifact.columns.length+Number(current.split(':')[1]):-1;
  const key=blanks.find(key=>{
   const [r,c]=key.split(':').map(Number);
   return r*artifact.columns.length+c>currentCellIndex;
  })??blanks[0];
  inputs.current.get(key)?.focus();
 }
 async function beginEdit(){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');
  const token=getAccessToken();
  try{
   const current=await httpRequest(`/api/assistant-workflows/${workflow.taskId}${workflow.artifactId?`?artifact_id=${encodeURIComponent(workflow.artifactId)}`:''}`);
   if(['applying','unverified'].includes(current.status)||current.artifact?.kind!=='table')throw new Error('这份表格暂不可编辑，请稍后重新打开。');
   if(token!==getAccessToken() || current.taskId!==workflow.taskId || (workflow.artifactId && current.artifactId!==workflow.artifactId))throw new Error('表格或登录状态已变化，请重新打开。');
   editToken.current=token;
   setEditBase(current);setChanges({});setEditing(true);setConflict(false);setConfirmDiscard(false);
  }catch(e){setError(e.message??'载入失败');}finally{pending.current=false;setBusy(false);}
 }
 async function save(){
  if(pending.current||conflict||confirmDiscard)return;
  if(editToken.current!==getAccessToken()){
   closeEdit();setError('登录状态已变化，请重新打开表格。');return;
  }
  if(!edits.length){closeEdit();return;}
  pending.current=true;setBusy(true);setError('');
  try{
   const signature=JSON.stringify([workflow.taskId,editBase.revision,edits]);
   if(retry.current?.signature!==signature)retry.current={signature,id:crypto.randomUUID()};
   const result=await httpRequest(`/api/assistant-workflows/${workflow.taskId}/artifact`,{method:'PATCH',body:{expected_revision:editBase.revision,artifact_id:editBase.artifactId,edits,request_id:retry.current.id}});
   if(!mounted.current)return;
   if(editToken.current!==getAccessToken()){closeEdit();return;}
   onUpdate(result.reply);closeEdit();
  }catch(e){
   if(editToken.current!==getAccessToken()){closeEdit();setError('登录状态已变化，请重新打开表格。');return;}
   if(e.status===409){
    setConflict(true);
    setConflictNotice('这份表格已有新版本。本次修改保留在下方，请手动复制需要的内容，取消后重新打开编辑。');
   }else setError(e.message??'保存失败');
  }finally{pending.current=false;setBusy(false);}
 }
 async function copyText(value, message){
  const generation=copyGeneration.current, operation=++copyOperation.current;
  try{
   const clipboard=navigator.clipboard;
   if(!clipboard?.writeText)throw new Error('clipboard unavailable');
   await clipboard.writeText(value);
   if(generation===copyGeneration.current&&operation===copyOperation.current)setCopyError('');
  }catch{
   if(generation!==copyGeneration.current||operation!==copyOperation.current)return;
   setCopyError(message);
  }
 }
 return <div className="min-w-0 max-w-full">
  {workflow.kind==='content'&&<p className="mb-2 text-xs text-slate-500">内容草案</p>}
  {editing && artifact?.kind==='table' ? <>
   <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
    <span role="status">待填写 {blanks.length} 格</span>
    <button type="button" className="rounded border px-2 py-1" disabled={busy||conflict||!blanks.length} onClick={nextBlank}>下一处空格</button>
   </div>
   <div className="max-w-full overflow-x-auto">
    <table className="border-collapse">
     <thead><tr>{artifact.columns.map((label,index)=>(
      <TableColumnHeading key={index} label={label} role={artifact.provenance?.columns?.[index]?.role}/>
     ))}</tr></thead>
     <tbody>{artifact.rows.map((row,r)=><tr key={r}>{row.map((value,c)=>{
      const key=`${r}:${c}`, source=artifact.provenance?.columns?.[c]?.role==='source';
      return <td className="border p-1" key={c}>
       <input ref={element=>{if(element)inputs.current.set(key,element);else inputs.current.delete(key);}}
        readOnly={source||conflict}
        disabled={busy} onFocus={()=>{focusedCell.current=key;}} aria-label={`${r+1}行 ${artifact.columns[c]}`} className="w-36 rounded p-1"
        value={changes[key]??String(value??'')} onChange={e=>{if(!source&&!conflict&&!pending.current)changeCell(r,c,e.target.value);}}/>
      </td>;
     })}</tr>)}</tbody>
    </table>
   </div>
   <section className="mt-2 rounded border p-2 text-xs" aria-label="修改复核">
    <p className="font-medium">待保存修改 {edits.length} 格</p>
    {edits.length>0&&<ul className="max-h-64 space-y-2 overflow-y-auto">
     {edits.map(({row,column,value})=><li key={`${row}:${column}`} className="rounded border p-2">
      <p className="font-medium">{row+1}行 · {artifact.columns[column]}（第{column+1}列）</p>
      <p className="whitespace-pre-wrap break-words">原值：{String(artifact.rows[row][column]??'')||'（空）'}</p>
      <p className="select-text whitespace-pre-wrap break-words">修改为：{value||'（空）'}</p>
      {conflict ? <button type="button" className="rounded border px-2 py-1" onClick={()=>copyText(value,'复制失败，请手动选择修改值。')}>复制修改值</button>
       : <button type="button" className="rounded border px-2 py-1" disabled={busy} onClick={()=>changeCell(row,column,String(artifact.rows[row][column]??''))}>撤销此格</button>}
     </li>)}
    </ul>}
   </section>
  </> : <AssistantMarkdown text={content}/>}

  <div className="mt-2 flex flex-wrap gap-2 text-xs">
   {workflow.receipt?.rule?.id&&<RuleDelivery key={JSON.stringify([workflow.taskId,workflow.receipt.rule.id,workflow.receipt.rule.version])} rule={workflow.receipt.rule}/>}
   <button type="button" className="rounded border px-2 py-1" onClick={()=>copyText(content,'复制失败，请手动选择正文复制。')}>复制全文</button>
   {workflow.diagnostics?.requestId&&<button type="button" onClick={()=>navigator.clipboard.writeText(workflow.diagnostics.requestId).catch(()=>setError('复制失败'))}>复制诊断 ID</button>}
   {artifact?.kind==='table'&&!editing&&<button type="button" className="rounded border px-2 py-1" disabled={busy} onClick={beginEdit}>编辑表格</button>}

   {workflow.receipt?.rule?.enabled&&<RulePause key={JSON.stringify([workflow.taskId,workflow.receipt.rule.id,workflow.receipt.rule.version])} rule={workflow.receipt.rule} disabled={busy}/>}
   {editing&&<><button type="button" disabled={busy||conflict||confirmDiscard} className="rounded border px-2 py-1" onClick={save}>{busy?'保存中':'保存修改'}</button><button type="button" disabled={busy} onClick={()=>{if(pending.current)return;if(edits.length)setConfirmDiscard(true);else closeEdit();}}>取消</button></>}
   {['completed','awaiting_input','awaiting_confirmation'].includes(workflow.status)&&<button type="button" className="rounded border px-2 py-1" onClick={()=>onContinue(workflow)}>继续此项</button>}
   {workflow.status==='awaiting_confirmation'&&<button type="button" className="rounded bg-indigo-700 px-2 py-1 text-white" onClick={()=>onConfirm(workflow)}>确认这项操作</button>}
  </div>

  {editing&&confirmDiscard&&<div role="group" aria-label="放弃修改确认" className="mt-2 rounded border p-2 text-xs">
   <p>放弃本次 {edits.length} 格未保存修改？</p>
   <div className="mt-1 flex flex-wrap gap-2">
    <button type="button" className="rounded border px-2 py-1" onClick={()=>setConfirmDiscard(false)}>保留修改</button>
    <button type="button" className="rounded border px-2 py-1" onClick={()=>{closeEdit();setError('');}}>放弃修改</button>
   </div>
  </div>}
  {conflictNotice&&<p role="status" className="mt-2 min-w-0 w-full max-w-[318px] break-words whitespace-normal text-xs text-amber-800">{conflictNotice}</p>}
  {copyError&&<p role="alert" className="mt-2 min-w-0 w-full max-w-[318px] break-words whitespace-normal text-xs text-red-700">{copyError}</p>}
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
