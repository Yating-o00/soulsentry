import {fork} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
export async function startLiveSession(checkout,{provider='deepseek',enabled='1'}={}){
 const dir=await mkdtemp(join(tmpdir(),'soulsentry-assistant-live-'));
 const child=fork(fileURLToPath(new URL('./live-child.js',import.meta.url)),[checkout,join(dir,'eval.db')],{cwd:join(checkout,'backend'),silent:true,env:{...process.env,NODE_ENV:'test',DATABASE_URL:`file:${join(dir,'eval.db')}`,JWT_SECRET:'synthetic-live-only',CHAT_AI_PROVIDER:provider,GENERAL_ASSISTANT_ENABLED:enabled,GENERAL_ASSISTANT_USERS:'',GENERAL_ASSISTANT_WORKER_ENABLED:'0',MEMORY_LEARNING_ENABLED:'0',MEMORY_HYBRID_ENABLED:'0'}});
 child.stdout.resume();child.stderr.resume();
 function receive(send){return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>done(new Error('Child response timeout')),30000);
  const onExit=()=>done(new Error('Eval child exited')),onMessage=data=>done(null,data);
  function done(error,data){clearTimeout(timer);child.off('exit',onExit);child.off('message',onMessage);error?reject(error):resolve(data);}
  child.once('exit',onExit);child.once('message',onMessage);if(send)child.send(send);
 });}
 try{
  const ready=await receive();
  return {async post(body,path='/api/companion/messages'){
   const response=await fetch(ready.base+path,{method:'POST',headers:{authorization:`Bearer ${ready.token}`,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(110000)});
   const data=await response.json();return {status:response.status,data};
  },async command(message){const result=await receive(message);if(result.token){ready.token=result.token;delete result.token;}return result;},async close(){
   if(child.exitCode===null){const exited=new Promise(resolve=>child.once('exit',resolve));child.send({type:'stop'});let timer;await Promise.race([exited,new Promise(resolve=>{timer=setTimeout(()=>{child.kill();resolve();},5000);})]);clearTimeout(timer);}
   await rm(dir,{recursive:true,force:true});
  }};
 }catch(error){child.kill();await rm(dir,{recursive:true,force:true});throw error;}
}
