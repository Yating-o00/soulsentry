import React, {useState} from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {httpRequest} from '@/api/httpClient';

export function AssistantMarkdown({text}) {
 return <div className="min-w-0 break-words whitespace-normal [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h2]:font-semibold [&_h2]:mt-3">
  <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} components={{table:({children})=><div className="max-w-full overflow-x-auto"><table className="border-collapse text-left [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2">{children}</table></div>,a:({href,children})=><a href={href} target="_blank" rel="noreferrer" className="underline">{children}</a>}}>{String(text??'')}</ReactMarkdown>
 </div>;
}
export default function AssistantResult({workflow,content,onUpdate,onContinue,onConfirm}) {
 const [editing,setEditing]=useState(false),[changes,setChanges]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const artifact=workflow.artifact;
 async function save(){
  setBusy(true);setError('');
  try{
   const edits=Object.entries(changes).map(([key,value])=>{const [row,column]=key.split(':').map(Number);return {row,column,value};});
   if(!edits.length){setEditing(false);return;}
   const result=await httpRequest(`/api/assistant-workflows/${workflow.taskId}/artifact`,{method:'PATCH',body:{expected_revision:workflow.revision,edits,request_id:crypto.randomUUID()}});
   onUpdate(result.reply);setChanges({});setEditing(false);
  }catch(e){setError(e.status===409?'这份表格已有新版本，请刷新后再编辑。':e.message??'保存失败');}finally{setBusy(false);}
 }
 return <div className="min-w-0 max-w-full">
  {workflow.kind==='content'&&<p className="mb-2 text-xs text-slate-500">内容草案</p>}
  {editing && artifact?.kind==='table' ? <div className="max-w-full overflow-x-auto"><table className="border-collapse"><thead><tr>{artifact.columns.map((c,i)=><th className="border p-2" key={i}>{c}</th>)}</tr></thead><tbody>{artifact.rows.map((row,r)=><tr key={r}>{row.map((value,c)=><td className="border p-1" key={c}><input aria-label={`${r+1}行 ${artifact.columns[c]}`} className="w-36 rounded p-1" value={changes[`${r}:${c}`]??value} onChange={e=>setChanges({...changes,[`${r}:${c}`]:e.target.value})}/></td>)}</tr>)}</tbody></table></div> : <AssistantMarkdown text={content}/>}
  <div className="mt-2 flex flex-wrap gap-2 text-xs">
   <button type="button" className="rounded border px-2 py-1" onClick={()=>navigator.clipboard.writeText(content).catch(()=>setError('复制失败，请手动选择正文复制。'))}>复制全文</button>
   {artifact?.kind==='table'&&!editing&&<button type="button" className="rounded border px-2 py-1" onClick={()=>setEditing(true)}>编辑表格</button>}
   {editing&&<><button type="button" disabled={busy} className="rounded border px-2 py-1" onClick={save}>{busy?'保存中':'保存修改'}</button><button type="button" disabled={busy} onClick={()=>{setChanges({});setEditing(false);}}>取消</button></>}
   {['completed','awaiting_input','awaiting_confirmation'].includes(workflow.status)&&<button type="button" className="rounded border px-2 py-1" onClick={()=>onContinue(workflow)}>继续此项</button>}
   {workflow.status==='awaiting_confirmation'&&<button type="button" className="rounded bg-indigo-700 px-2 py-1 text-white" onClick={()=>onConfirm(workflow)}>确认这项操作</button>}
  </div>
  {error&&<p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
 </div>;
}
