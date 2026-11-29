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
