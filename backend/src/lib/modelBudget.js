import {AsyncLocalStorage} from 'node:async_hooks';
import {setTimeout as delay} from 'node:timers/promises';
const storage=new AsyncLocalStorage();
export const currentModelBudget=()=>storage.getStore();
export function createModelBudget({durationMs=90000,maxAttempts=8,now=()=>performance.now(),sleep=(ms,signal)=>delay(ms,undefined,{signal})}={}){
 return {deadline:now()+durationMs,maxAttempts,attempts:0,retries:0,now,sleep,attemptReports:[]};
}
export const withModelBudget=(budget,run)=>storage.run(budget,run);
export function reserveModelAttempt(timeout,signal){
 signal?.throwIfAborted();const budget=currentModelBudget();if(!budget)return timeout;
 const left=budget.deadline-budget.now();
 if(left<1||budget.attempts>=budget.maxAttempts)throw Object.assign(new Error('Model budget exhausted'),{code:'MODEL_BUDGET_EXHAUSTED'});
 budget.attempts++;return Math.max(1,Math.floor(Math.min(timeout,left)));
}
export async function recoverModelRequest(run,{signal,onFailure}={}){
 const budget=currentModelBudget();
 try{return await run();}catch(error){
  if(!budget||signal?.aborted)throw error;
  const transient=['TimeoutError'].includes(error.name)||['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_SOCKET'].includes(error.cause?.code)||[429,500,502,503,504].includes(error.status);
  const remaining=budget.deadline-budget.now();
  const pause=Math.max(200,Math.min(Number(error.retryAfterMs)||250,2000));
  if(!transient||budget.retries>=1||budget.attempts>=budget.maxAttempts||remaining<pause+12000)throw error;
  budget.retries++;await onFailure?.(error);
  await budget.sleep(pause,signal);signal?.throwIfAborted();
  if(budget.deadline-budget.now()<12000)throw Object.assign(new Error('Model budget exhausted'),{code:'MODEL_BUDGET_EXHAUSTED'});
  return run();
 }
}
