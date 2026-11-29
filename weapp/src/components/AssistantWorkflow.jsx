import {useState} from 'react';
import Taro from '@tarojs/taro';
import {View,Text,ScrollView} from '@tarojs/components';
import {patch} from '@/utils/api';
export const assistantRequestId=()=> 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.floor(Math.random()*16);return (c==='x'?r:(r&3)|8).toString(16);});
export default function AssistantWorkflow({message,onUpdate,onContinue,onConfirm}){
 const [busy,setBusy]=useState(false);
 const w=message.meta.workflow,a=w.artifact;
 async function edit(row,column,value){
  const modal=await Taro.showModal({title:'编辑单元格',editable:true,content:value,placeholderText:'输入新值，留空可清除'});
  if(!modal.confirm)return;setBusy(true);
  try{const result=await patch(`/assistant-workflows/${w.taskId}/artifact`,{expected_revision:w.revision,edits:[{row,column,value:modal.content??''}],request_id:assistantRequestId()});onUpdate(result.reply);}
  catch(error){Taro.showToast({title:error.message||'修改失败，请刷新重试',icon:'none'});}finally{setBusy(false);}
 }
 return <View>
  {w.kind==='content'&&<Text style={{fontSize:'22rpx',color:'#63666e'}}>内容草案</Text>}
  {a?.kind==='table'?<View><Text>{a.title}</Text><ScrollView scrollX style={{width:'100%'}}><View style={{display:'table',minWidth:'600rpx'}}>
   <View style={{display:'table-row'}}>{a.columns.map((c,i)=><Text key={i} style={{display:'table-cell',minWidth:'180rpx',padding:'12rpx',border:'1rpx solid #ccc'}}>{c}</Text>)}</View>
   {a.rows.map((row,r)=><View key={r} style={{display:'table-row'}}>{row.map((value,c)=><Text key={c} onClick={()=>!busy&&edit(r,c,value)} style={{display:'table-cell',minWidth:'180rpx',padding:'12rpx',border:'1rpx solid #ccc'}}>{value||'点击填写'}</Text>)}</View>)}
  </View></ScrollView><Text>{a.notes}</Text></View>:<Text selectable>{message.content}</Text>}
  <View style={{display:'flex',flexWrap:'wrap',gap:'20rpx',marginTop:'16rpx'}}>
   <Text onClick={()=>Taro.setClipboardData({data:message.content})}>复制全文</Text>
   <Text onClick={()=>onContinue(w)}>继续此项</Text>
   {w.status==='awaiting_confirmation'&&<Text onClick={()=>onConfirm(w)}>确认这项操作</Text>}
  </View>
 </View>;
}
