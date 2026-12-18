import test from 'node:test';import assert from 'node:assert/strict';
import {createModelBudget,withModelBudget,reserveModelAttempt,recoverModelRequest} from './modelBudget.js';
test('one shared transport retry observes deadline, retry-after and physical attempt cap',async()=>{
 let clock=0,calls=0,failures=0;const budget=createModelBudget({now:()=>clock,sleep:async ms=>{clock+=ms;},maxAttempts:2});
 const result=await withModelBudget(budget,()=>recoverModelRequest(async()=>{reserveModelAttempt(45000);calls++;if(calls===1)throw Object.assign(new Error('busy'),{status:429,retryAfterMs:1000});return 'ok';},{onFailure:()=>failures++}));
 assert.equal(result,'ok');assert.equal(calls,2);assert.equal(failures,1);assert.equal(clock,1000);
 await assert.rejects(withModelBudget(budget,()=>recoverModelRequest(async()=>{reserveModelAttempt(45000);return 'no';})),e=>e.code==='MODEL_BUDGET_EXHAUSTED');
});
test('timeouts can retry, cancellation and low remaining time cannot start new attempts',async()=>{
 for(const mode of ['timeout','cancel','budget','permission']){
  let calls=0,clock=0;const controller=new AbortController();const budget=createModelBudget({durationMs:mode==='budget'?1000:90000,now:()=>clock,sleep:async()=>{}});
  const task=withModelBudget(budget,()=>recoverModelRequest(async()=>{reserveModelAttempt(45000,controller.signal);calls++;if(calls>1)return 'ok';if(mode==='cancel')controller.abort();throw mode==='permission'?Object.assign(new Error('unauthorized'),{status:401}):new DOMException('timeout','TimeoutError');},{signal:controller.signal}));
  if(mode==='timeout'){assert.equal(await task,'ok');assert.equal(calls,2);}else{await assert.rejects(task);assert.equal(calls,1);}
 }
});
test('transient classifications share one retry across nested logical calls and await accounting',async()=>{
 for(const failure of [Object.assign(new Error('busy'),{status:503}),Object.assign(new TypeError('fetch failed'),{cause:{code:'ECONNRESET'}}),new DOMException('body read timed out','TimeoutError')]){
  let attempts=0,accounted=false;const budget=createModelBudget({sleep:async()=>{assert.equal(accounted,true);}});
  await withModelBudget(budget,async()=>{
   assert.equal(await recoverModelRequest(async()=>{reserveModelAttempt(45000);attempts++;if(attempts===1)throw failure;return 'ok';},{onFailure:async()=>{await Promise.resolve();accounted=true;}}),'ok');
   await assert.rejects(recoverModelRequest(async()=>{reserveModelAttempt(45000);attempts++;throw failure;}));
  });assert.equal(attempts,3);assert.equal(budget.retries,1);
 }
});
test('cancellation during backoff and elapsed deadline prevent the second fetch',async()=>{
 for(const cancelled of [true,false]){
  let calls=0,clock=0;const controller=new AbortController();const budget=createModelBudget({now:()=>clock,sleep:async()=>{if(cancelled)controller.abort();else clock=90001;}});
  await assert.rejects(withModelBudget(budget,()=>recoverModelRequest(async()=>{reserveModelAttempt(45000,controller.signal);calls++;throw Object.assign(new Error('busy'),{status:429});},{signal:controller.signal})));assert.equal(calls,1);
 }
});
test('physical timeouts are integral and sub-millisecond remaining budget cannot reserve a fetch',async()=>{
 let clock=0;const budget=createModelBudget({durationMs:43700.75,now:()=>clock});
 await withModelBudget(budget,async()=>{assert.equal(reserveModelAttempt(45000),43700);clock=43700.25;assert.throws(()=>reserveModelAttempt(45000),e=>e.code==='MODEL_BUDGET_EXHAUSTED');});assert.equal(budget.attempts,1);
});
