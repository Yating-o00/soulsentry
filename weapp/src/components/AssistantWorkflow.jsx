import {useState,useRef} from 'react';
import Taro from '@tarojs/taro';
import {View,Text,ScrollView} from '@tarojs/components';
import {get,patch,post} from '@/utils/api';
export const assistantRequestId=()=> 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.floor(Math.random()*16);return (c==='x'?r:(r&3)|8).toString(16);});
export default function AssistantWorkflow({message,onUpdate,onContinue,onConfirm}){
 const [busy,setBusy]=useState(false);
 const retry=useRef(null),mutations=useRef(new Map());
 async function stablePost(url,body){const key=JSON.stringify([url,body]);if(!mutations.current.has(key))mutations.current.set(key,assistantRequestId());const result=await post(url,{...body,request_id:mutations.current.get(key)});mutations.current.delete(key);return result;}
 async function pause(){
  if(busy)return;setBusy(true);
  try{
   const rules=await get('/assistant-workflows/rules/list'),current=rules.find(rule=>rule.id===w.receipt.rule.id);
   if(!current){Taro.showToast({title:'这条规则已不可用',icon:'none'});return;}
   if(current.enabled)await stablePost(`/assistant-workflows/rules/${current.id}/pause`,{version:current.version});
   Taro.showToast({title:'规则已暂停',icon:'success'});
  }catch(error){Taro.showToast({title:error.status===409?'规则刚有新变化，请再点一次暂停':error.message,icon:'none'});}finally{setBusy(false);}
 }


 const w=message.meta.workflow,a=w.artifact;
 async function edit(row,column){
  setBusy(true);
  try{
   const current=await get(`/assistant-workflows/${w.taskId}${w.artifactId?`?artifact_id=${encodeURIComponent(w.artifactId)}`:''}`);
   if(['applying','unverified'].includes(current.status)||current.artifact?.kind!=='table'||current.artifact.rows[row]?.[column]===undefined)throw new Error('这份表格暂不可编辑，请重新载入。');
   const modal=await Taro.showModal({title:'编辑单元格',editable:true,content:current.artifact.rows[row][column],placeholderText:'输入新值，留空可清除'});
   if(!modal.confirm)return;
   const edits=[{row,column,value:modal.content??''}],signature=JSON.stringify([w.taskId,current.revision,edits]);
   if(retry.current?.signature!==signature)retry.current={signature,id:assistantRequestId()};
   const result=await patch(`/assistant-workflows/${w.taskId}/artifact`,{expected_revision:current.revision,artifact_id:current.artifactId,edits,request_id:retry.current.id});retry.current=null;onUpdate(result.reply);}
  catch(error){Taro.showToast({title:error.message||'修改失败，请刷新重试',icon:'none'});}finally{setBusy(false);}
 }
 return <View>
  {w.kind==='content'&&<Text style={{fontSize:'22rpx',color:'#63666e'}}>内容草案</Text>}
  {a?.kind==='table'?<View><Text>{a.title}</Text><ScrollView scrollX style={{width:'100%'}}><View style={{display:'table',minWidth:'600rpx'}}>
   <View style={{display:'table-row'}}>{a.columns.map((c,i)=><Text key={i} style={{display:'table-cell',minWidth:'180rpx',padding:'12rpx',border:'1rpx solid #ccc'}}>{c}</Text>)}</View>
   {a.rows.map((row,r)=><View key={r} style={{display:'table-row'}}>{row.map((value,c)=><Text key={c} onClick={()=>!busy&&a.provenance?.columns[c]?.role!=='source'&&edit(r,c)} style={{display:'table-cell',minWidth:'180rpx',padding:'12rpx',border:'1rpx solid #ccc'}}>{value||(a.provenance?.columns[c]?.role==='source'?'—':'点击填写')}</Text>)}</View>)}
  </View></ScrollView><Text>{a.notes}</Text></View>:<Text selectable>{message.content}</Text>}
  {a?.kind==='table'&&w.factsReply&&<Text selectable>{`本次读取记录：\n${w.factsReply}`}</Text>}
  {a?.kind==='table'&&w.status==='awaiting_input'&&<Text selectable>{w.question}</Text>}
  {a?.kind==='table'&&w.status==='awaiting_confirmation'&&<Text selectable>{w.proposal?.preview?.summary??w.proposal?.preview?.markdown??'请检查这项操作的预览。'}</Text>}
  <View style={{display:'flex',flexWrap:'wrap',gap:'20rpx',marginTop:'16rpx'}}>
   <Text onClick={()=>Taro.setClipboardData({data:message.content})}>复制全文</Text>
   {w.diagnostics?.requestId&&<Text onClick={()=>Taro.setClipboardData({data:w.diagnostics.requestId})}>复制诊断 ID</Text>}
   <Text onClick={()=>onContinue(w)}>继续此项</Text>
   {w.receipt?.rule?.enabled&&<Text onClick={pause}>暂停规则</Text>}
   {w.status==='awaiting_confirmation'&&<Text onClick={()=>onConfirm(w)}>确认这项操作</Text>}
  </View>
 </View>;
}

export function InventoryEntry(){
 const retry=useRef(null),[busy,setBusy]=useState(false);
 async function record(){
  if(busy)return;
  const name=await Taro.showModal({title:'物品名称',editable:true});if(!name.confirm)return;
  const remaining=await Taro.showModal({title:'当前库存数量',editable:true});if(!remaining.confirm)return;
  const threshold=await Taro.showModal({title:'补货阈值',editable:true});if(!threshold.confirm)return;
  const item={name:name.content?.trim()??'',remaining:Number(remaining.content),threshold:Number(threshold.content)};
  if(!item.name||!remaining.content||!threshold.content||!Number.isFinite(item.remaining)||!Number.isFinite(item.threshold)||item.remaining<0||item.threshold<0){Taro.showToast({title:'请填写有效数量',icon:'none'});return;}
  const key=JSON.stringify(item);if(retry.current?.key!==key)retry.current={key,id:assistantRequestId()};setBusy(true);
  try{await post('/assistant-workflows/inventory/entries',{request_id:retry.current.id,items:[item]});retry.current=null;Taro.showToast({title:'库存记录已保存',icon:'success'});}catch(error){Taro.showToast({title:error.message,icon:'none'});}finally{setBusy(false);}
 }
 return <Text onClick={record}>库存记录</Text>;
}
