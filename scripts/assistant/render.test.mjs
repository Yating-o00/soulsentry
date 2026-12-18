import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';

test('real message renderer retains long table tail and rejects raw executable markup',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'assistant-render-'));
 try{
  await build({stdin:{contents:`
    import React from 'react';
    import {renderToStaticMarkup} from 'react-dom/server';
    import AssistantResult,{AssistantMarkdown} from './src/components/assistant/AssistantResult.jsx';
    const rows=Array.from({length:90},(_,i)=>[i===89?'末行XYZ':String(i),'每月','','']);
    const artifact={kind:'table',title:'长表',columns:['物品','频率','品牌','平台'],rows,notes:'估算'};
    const text='| 物品 | 频率 | 品牌 | 平台 |\\n| --- | --- | --- | --- |\\n'+rows.map(r=>'| '+r.join(' | ')+' |').join('\\n');
    const html=renderToStaticMarkup(React.createElement(AssistantResult,{workflow:{status:'completed',kind:'content',artifact},content:text,onUpdate(){},onContinue(){},onConfirm(){}}));
    const unsafe=renderToStaticMarkup(React.createElement(AssistantMarkdown,{text:'<script>alert(1)</script>\\n[x](javascript:alert(1))'}));
    console.log(JSON.stringify({html,unsafe}));
  `,resolveDir:resolve('.'),loader:'jsx'},outfile:join(dir,'render.cjs'),bundle:true,platform:'node',format:'cjs',define:{'import.meta.env':'{}'},logLevel:'silent'});
  const result=JSON.parse(execFileSync(process.execPath,[join(dir,'render.cjs')],{encoding:'utf8'}));
  assert.ok(result.html.includes('末行XYZ'));
  assert.equal((result.html.match(/<tr>/g)??[]).length,91);
  assert.ok(result.html.includes('overflow-x-auto'));assert.ok(result.html.includes('复制全文'));assert.ok(result.html.includes('编辑表格'));
  assert.ok(!result.unsafe.includes('<script'));assert.ok(!result.unsafe.includes('href="javascript:'));
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('both clients keep inventory entry independent and retain table questions and operation previews',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'assistant-ui-contract-'));
 try{
  await build({stdin:{contents:`
   import React from 'react';
   import {renderToStaticMarkup as render} from 'react-dom/server';
   import Web,{InventoryEntry as WebInventory} from './src/components/assistant/AssistantResult.jsx';
   import Mini,{InventoryEntry as MiniInventory} from './weapp/src/components/AssistantWorkflow.jsx';
   const table={kind:'table',title:'通用表',columns:['方法','说明'],rows:[['回忆','学习方法']],notes:'说明'};
   const stock={...table,columns:['频率','物品'],rows:[['每月','洗手液']]};
   const outputs=[];
   for(const Component of [Web,Mini])for(const workflow of [
    {status:'completed',artifact:{...table,title:'旅行打包',columns:['物品','放在哪个包']}},
    {status:'awaiting_input',diagnostics:{requestId:'synthetic-diagnostic-id'},artifact:stock,question:'请提供真实库存来源'},
    {status:'awaiting_confirmation',artifact:stock,inventoryEntry:{nameColumn:1},proposal:{preview:{summary:'每月1日10:00，America/Los_Angeles，保存并停用'}}}
   ])outputs.push(render(React.createElement(Component,{workflow,content:'表格正文',message:{content:'表格正文',meta:{workflow}},onContinue(){},onConfirm(){}})));
   outputs.push(render(React.createElement(WebInventory)),render(React.createElement(MiniInventory)));console.log(JSON.stringify(outputs));
  `,resolveDir:resolve('.'),loader:'jsx'},outfile:join(dir,'render.cjs'),bundle:true,platform:'node',format:'cjs',jsx:'automatic',alias:{react:resolve('node_modules/react')},define:{'import.meta.env':'{}'},logLevel:'silent',plugins:[{
   name:'native-host-stubs',setup(b){
    b.onResolve({filter:/^@tarojs\/(taro|components)$|^@\/utils\/api$/},args=>({path:args.path,namespace:'test-host'}));
    b.onLoad({filter:/.*/,namespace:'test-host'},args=>({contents:args.path==='@tarojs/components'?`import React from 'react'; export const View=({children})=>React.createElement('div',null,children),Text=({children})=>React.createElement('span',null,children),ScrollView=View;`:args.path==='@tarojs/taro'?'export default {};':'export const get=()=>{},patch=()=>{},post=()=>{};',resolveDir:resolve('.'),loader:'js'}));
   }
  }]});
  const outputs=JSON.parse(execFileSync(process.execPath,[join(dir,'render.cjs')],{encoding:'utf8'}));
  for(const offset of [0,3]){
   assert.ok(!outputs[offset].includes('录入库存'));
   assert.ok(!outputs[offset+1].includes('录入库存'));assert.ok(outputs[offset+1].includes('复制诊断 ID'));
   assert.ok(!outputs[offset+2].includes('录入库存'));
   // Web receives the full server-composed content; Mini renders its table separately.
   if(offset===3){assert.ok(outputs[offset+1].includes('请提供真实库存来源'));assert.ok(outputs[offset+2].includes('每月1日10:00'));}
  }
  assert.ok(outputs[6].includes('库存记录'));assert.ok(outputs[7].includes('库存记录'));
 }finally{await rm(dir,{recursive:true,force:true});}
});
