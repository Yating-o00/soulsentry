// Synthetic DOM component tests, with mocked transport. No browser, origin,
// local site, real clipboard or external network is accessed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';

test('both real components load current versions for historical edits and rule pauses',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'assistant-edit-flow-'));
 try{
  await build({stdin:{contents:`
   import React,{act} from 'react';
   import {createRoot} from 'react-dom/client';
   import {Simulate} from 'react-dom/test-utils';
   import {createRequire} from 'node:module';
   import assert from 'node:assert/strict';
   import Web from './src/components/assistant/AssistantResult.jsx';
   import Mini from './weapp/src/components/AssistantWorkflow.jsx';
   (async()=>{
   const {JSDOM}=createRequire(${JSON.stringify(resolve('package.json'))})('jsdom');
   const dom=new JSDOM('<!doctype html><div id="root"></div>');
   globalThis.window=dom.window;globalThis.document=dom.window.document;
   globalThis.IS_REACT_ACT_ENVIRONMENT=true;
   const table={kind:'table',title:'表A',columns:['物品','品牌'],rows:[['抽纸','旧品牌']],notes:''};
   const old={taskId:'task-1',artifactId:'artifact-a',revision:1,status:'completed',artifact:table};
   let root,transport,showModal,toast,updated,requests;
   globalThis.assistantTransport=(url,options)=>transport(url,options);
   globalThis.assistantModal=options=>showModal(options);
   globalThis.assistantToast=options=>{toast=options.title;};
   for(const client of ['web','mini'])for(const conflict of [false,true]){
    requests=[];updated=null;toast='';
    const current={...old,revision:8,artifact:{...table,rows:[['抽纸','最新品牌']]}};let actualRevision=8;
    transport=async(url,options={})=>{
     requests.push({url,options});
     if(!options.method||options.method==='GET')return structuredClone(current);
     assert.equal(options.body.expected_revision,8);assert.equal(options.body.artifact_id,'artifact-a');
     assert.deepEqual(options.body.edits,[{row:0,column:1,value:'用户新品牌'}]);
     if(actualRevision!==8)throw Object.assign(new Error('版本冲突'),{status:409});
     return {reply:{id:'updated',content:'已保存',meta:{workflow:{...current,revision:9}}}};
    };
    showModal=async(options)=>{assert.equal(options.content,'最新品牌');if(conflict)actualRevision=9;return {confirm:true,content:'用户新品牌'};};
    await act(async()=>{
     root=createRoot(document.getElementById('root'));
     root.render(client==='web'?React.createElement(Web,{workflow:old,content:'旧表格',onUpdate:value=>{updated=value;},onContinue(){},onConfirm(){}}):React.createElement(Mini,{message:{content:'旧表格',meta:{workflow:old}},onUpdate:value=>{updated=value;},onContinue(){},onConfirm(){}}));
    });
    if(client==='web'){
     const button=()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='编辑表格');
     await act(async()=>{button().click();});
     const input=document.querySelectorAll('input')[1];assert.equal(input.value,'最新品牌');
     await act(async()=>{Simulate.change(input,{target:{value:'用户新品牌'}});});
     if(conflict)actualRevision=9;
     await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='保存修改').click();});
     if(conflict){
      assert.ok(document.body.textContent.includes('取消后重新打开编辑'));
      assert.ok(document.body.textContent.includes('用户新品牌'));
      assert.equal([...document.querySelectorAll('button')].find(b=>b.textContent==='保存修改').disabled,true);
      await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='取消').click();});
      await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='保留修改').click();});
      assert.ok(document.body.textContent.includes('用户新品牌'));
      await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='取消').click();});
      await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='放弃修改').click();});
      assert.equal(document.querySelectorAll('input').length,0);
     }
    }else await act(async()=>{[...document.querySelectorAll('span')].find(s=>s.textContent==='旧品牌').click();});
    assert.ok(requests[0].url.endsWith('?artifact_id=artifact-a'));assert.equal(requests.length,2);
    assert.equal(!!updated,!conflict);if(client==='mini'&&conflict)assert.equal(toast,'版本冲突');
    await act(async()=>{root.unmount();});
   }
   const sourced={...old,artifact:{...table,provenance:{rows:['paper'],columns:[{role:'source',field:'name'},{role:'input',key:'brand'}]}}};
   requests=[];transport=async(url)=>{requests.push(url);return sourced;};
   await act(async()=>{root=createRoot(document.getElementById('root'));root.render(React.createElement(Web,{workflow:sourced,content:'来源表',onContinue(){},onConfirm(){}}));});
   await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='编辑表格').click();});
   assert.equal(document.querySelectorAll('input')[0].readOnly,true);assert.equal(document.querySelectorAll('input')[1].readOnly,false);
   await act(async()=>{root.unmount();});requests=[];
   await act(async()=>{root=createRoot(document.getElementById('root'));root.render(React.createElement(Mini,{message:{content:'来源表',meta:{workflow:sourced}},onContinue(){},onConfirm(){}}));});
   await act(async()=>{[...document.querySelectorAll('span')].find(s=>s.textContent==='抽纸').click();});assert.equal(requests.length,0);await act(async()=>{root.unmount();});
   for(const client of ['web','mini']){
    const original={status:'completed',receipt:{rule:{id:'rule-1',version:1,enabled:true}}};
    let currentRule={id:'rule-1',version:2,enabled:true,title:'晨读',config:{schedule:{cadence:'daily',time:'07:45',timezone:'Asia/Shanghai'}}},posts=0;requests=[];
    transport=async(url,options={})=>{
     requests.push({url,options});
     if(!options.method)return [structuredClone(currentRule)];
     assert.equal(options.method,'POST');assert.equal(options.body.version,currentRule.version);
     posts++;currentRule={...currentRule,version:3,enabled:false,nextAt:null};return {rule:currentRule};
    };
    for(let reload=0;reload<2;reload++){
     await act(async()=>{root=createRoot(document.getElementById('root'));root.render(client==='web'?React.createElement(Web,{workflow:original,content:'历史规则回执',onContinue(){},onConfirm(){}}):React.createElement(Mini,{message:{content:'历史规则回执',meta:{workflow:original}},onContinue(){},onConfirm(){}}));});
     await act(async()=>{[...document.querySelectorAll(client==='web'?'button':'span')].find(el=>el.textContent==='暂停规则').click();});
     assert.ok(requests[0].url.endsWith('/rules/list'));
     if(client==='web' && reload===0){
      assert.equal(posts,0);
      for(const label of ['晨读','已启用','每天','07:45','Asia/Shanghai'])assert.ok(document.body.textContent.includes(label));
      await act(async()=>{[...document.querySelectorAll('button')].find(el=>el.textContent==='确认暂停').click();});
     }
     assert.equal(posts,1);
     if(client==='web')assert.ok(document.body.textContent.includes('规则已暂停'));
     else assert.equal(toast,'规则已暂停');
     await act(async()=>{root.unmount();});requests=[];
    }
   }
   console.log('four edit scenarios passed');dom.window.close();process.exit(0);
   })().catch(error=>{console.error(error);process.exit(1);});
  `,resolveDir:resolve('.'),loader:'jsx'},outfile:join(dir,'edit.cjs'),bundle:true,platform:'node',format:'cjs',jsx:'automatic',alias:{react:resolve('node_modules/react')},define:{'import.meta.env':'{}'},logLevel:'silent',plugins:[{
   name:'mock-transport-native-host',setup(b){
    b.onResolve({filter:/^@tarojs\/(taro|components)$|^@\/utils\/api$|^@\/api\/httpClient$/},args=>({path:args.path,namespace:'test-host'}));
    b.onLoad({filter:/.*/,namespace:'test-host'},args=>({contents:args.path==='@tarojs/components'?`import React,{act} from 'react';export const View=({children,onClick,style})=>React.createElement('div',{onClick,style},children),Text=({children,onClick,style})=>React.createElement('span',{onClick,style},children),ScrollView=View;`:args.path==='@tarojs/taro'?`export default {showModal:o=>globalThis.assistantModal(o),showToast:o=>globalThis.assistantToast(o)};`:args.path==='@/api/httpClient'?`export const getAccessToken=()=> 'synthetic-session'; export const httpRequest=(url,options)=>globalThis.assistantTransport(url,options);`:`export const get=url=>globalThis.assistantTransport(url),patch=(url,body)=>globalThis.assistantTransport(url,{method:'PATCH',body}),post=(url,body)=>globalThis.assistantTransport(url,{method:'POST',body});`,resolveDir:resolve('.'),loader:'js'}));
   }
  }]});
  const output=execFileSync(process.execPath,[join(dir,'edit.cjs')],{encoding:'utf8',timeout:30000});assert.ok(output.includes('four edit scenarios passed'));
 }finally{await rm(dir,{recursive:true,force:true});}
});
