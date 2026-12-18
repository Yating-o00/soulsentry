import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {once} from 'node:events';
import {createModelBudget,withModelBudget,recoverModelRequest} from './modelBudget.js';
test('timeout after HTTP 200 while reading the body gets one physical retry',async()=>{
 let requests=0;const server=createServer((_req,res)=>{
  requests++;res.writeHead(200,{'content-type':'application/json'});
  if(requests===1){res.write('{"choices":');return;}
  res.end(JSON.stringify({choices:[{message:{content:'{"ok":true}'}}],usage:{prompt_tokens:2,completion_tokens:3,total_tokens:5}}));
 });server.listen(0,'127.0.0.1');await once(server,'listening');
 const previous={...process.env};Object.assign(process.env,{NODE_ENV:'test',CHAT_AI_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'synthetic-local-only',DEEPSEEK_MODEL:'synthetic-model',DEEPSEEK_BASE_URL:`http://127.0.0.1:${server.address().port}`,JWT_SECRET:'synthetic-transport-only'});
 try{
  const {invokeDashboardAi}=await import('./dashboardAi.js');const budget=createModelBudget({durationMs:30000});let failed=0;
  const result=await withModelBudget(budget,()=>recoverModelRequest(()=>invokeDashboardAi({prompt:'synthetic',fetchTimeout:300,withUsage:true}),{onFailure:()=>failed++}));
  assert.deepEqual(result.data,{ok:true});assert.equal(requests,2);assert.equal(budget.attempts,2);assert.equal(budget.retries,1);assert.equal(failed,1);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));for(const k of Object.keys(process.env))if(!(k in previous))delete process.env[k];Object.assign(process.env,previous);}
});
