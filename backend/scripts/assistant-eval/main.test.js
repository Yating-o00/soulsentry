import assert from "node:assert/strict";
import { promisify } from "node:util";
import { execFile, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { after, before, beforeEach, mock, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {audioFixtureSchema,heldoutAudioCapabilities} from './heldout-audio.js';

const backend = fileURLToPath(new URL("../../", import.meta.url));
const now = new Date("2026-11-16T00:00:00.000Z"); // Monday 08:00 in China
const sendPath = "/api/companion/messages";
const nativeFetch = globalThis.fetch;
const nativeSetTimeout = globalThis.setTimeout;
const study = "帮我规划一周英语词汇复习，每周三次，每次最多20分钟";
let dir, server, db, sign, user, other, base, calls, answers;
import { original, variants, table, markdown, gradeReplenishment } from "./fixtures.js";

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "soulsentry-harness-eval-"));
  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_URL: "file:" + join(dir, "eval.db"),
    JWT_SECRET: "harness-eval-synthetic-only",
    CHAT_AI_PROVIDER: "deepseek",
    GENERAL_ASSISTANT_ENABLED: "1",
    DEEPSEEK_API_KEY: "local-test",
    DEEPSEEK_BASE_URL: "https://api.deepseek.com/v1",
    DEEPSEEK_MODELS: "deepseek-chat",
    KIMI_API_KEY: "",
    KIMI_FALLBACK_API_KEY: "",
    MOONSHOT_API_KEY: "",
    MOONSHOT_FALLBACK_API_KEY: "",
    WECHAT_APPID: "",
    WECHAT_APP_SECRET: "",
    MEMORY_LEARNING_ENABLED: "0",
    MEMORY_HYBRID_ENABLED: "0",
  });
  const schema = execFileSync(process.execPath, [
    join(backend, "node_modules/prisma/build/index.js"), "migrate", "diff",
    "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script",
  ], { cwd: backend, encoding: "utf8" });
  const sqlite = new DatabaseSync(join(dir, "eval.db"));
  try {
    sqlite.exec(schema);
    sqlite.exec(audioFixtureSchema);
  } finally {
    sqlite.close();
  }

  ({ prisma: db } = await import("../../src/lib/prisma.js"));
  const {registerAssistantCapabilities}=await import('../../src/services/agentHarness/assistantCapabilities.js');
  registerAssistantCapabilities(heldoutAudioCapabilities);
  ({ signAccessToken: sign } = await import("../../src/lib/jwt.js"));
  const { app } = await import("../../src/app.js");
  mock.timers.enable({ apis: ["Date"], now });
  // The baseline leaves its HTTP watchdog timers pending after responding.
  mock.method(globalThis, "setTimeout", (callback, delay, ...args) => {
    const timer = nativeSetTimeout(callback, delay, ...args);
    return delay >= 35000 ? timer.unref() : timer;
  });
  mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok([
      "https://api.deepseek.com/chat/completions",
      "https://api.deepseek.com/v1/chat/completions",
      "https://api.moonshot.cn/v1/chat/completions",
    ].includes(String(url)), "external network is disabled");
    const body = JSON.parse(options.body);
    const system = body.messages[0].content;
    const phase = system.startsWith("你是约定规划师") ? "planner" : system.startsWith("你是一个工具驱动的约定助手") ? "harness" : "chat";
    calls.push({ phase, model: body.model, prompt: body.messages[1].content });
    const next = answers.shift();
    if (!next) return new Response("unexpected fixture call", { status: 500 });
    if (next.wait) await next.wait();
    if (next.timeout) throw new DOMException("synthetic timeout", "TimeoutError");
    if (next.status) return new Response("fixture provider error", { status: next.status });
    let data = typeof next.data === "function" ? next.data(JSON.parse(body.messages[1].content)) : next.data;
    if(data?.type==='propose'&&!data.contract&&!next.omitContract){
      const kind=data.tool==='configure_rule'?'automation':data.tool==='confirm_schedule'?'schedule':'operation';
      data={...data,contract:{goal:'Synthetic requested operation',deliverables:[{kind,capability:data.tool,stage:'execute',description:'Fixture intent: requested operation'}]}};
    }
    return Response.json({ choices: [{ finish_reason:next.finishReason, message: { content: next.raw ?? JSON.stringify(data) } }] });
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});

beforeEach(async () => {
  user = await db.user.create({ data: {} });
  other = await db.user.create({ data: {} });
  calls = [];
  answers = [];
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await db?.$disconnect();
  mock.restoreAll();
  mock.timers.reset();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

async function post(path, body, account = user, method = "POST") {
  const res = await nativeFetch(base + path, {
    method,
    headers: { authorization: "Bearer " + sign(account), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, requestId: res.headers.get("x-request-id"), data: res.headers.get("content-type")?.includes("application/json") ? await res.json() : null };
}


// Same wire response in old and candidate: compatibility fields expose the old
// inappropriate plan gate. This is mechanism replay, not a live language score.
for (const minutes of [null,45]) for (const content of variants) test(`main message delivers framework: ${content}`, async () => {
  answers.push({data:{type:'finish',kind:'content',reply:markdown(),artifact:table,
    extracted:{type:'plan',plan_request:{goal:'自动补货框架',horizon_days:7,daily_minutes:minutes}}}});
  const result = await post('/api/companion/messages', {content,request_id:randomUUID()});
  assert.equal(result.status,200);
  assert.deepEqual(gradeReplenishment(result.data),[]);
  assert.deepEqual(result.data.workflow?.artifact?.rows,table.rows);
  assert.equal(result.data.workflow?.kind,"content");
  assert.equal(await db.task.count({where:{userId:user.id}}),0);
  assert.equal(await db.taskExecution.count({where:{userId:user.id}}),0);
  assert.equal(calls.length,1);
});

function finish(artifact=table){answers.push({data:{type:'finish',kind:'content',reply:markdown(artifact),artifact}});}
async function main(content,extra={}){return post('/api/companion/messages',{content,request_id:randomUUID(),...extra});}

test('delivered artifact survives history reload, editing and stale-device conflicts',async()=>{
  finish();const first=await main(original);const w=first.data.workflow;
  assert.equal(w.artifactVersion,1);
  const rows=structuredClone(table.rows);rows[0][2]='用户品牌';
  answers.push({data:({continuation})=>{assert.deepEqual(continuation.artifact.rows,table.rows);return {type:'finish',kind:'content',reply:'已更新草稿',edits:[{row:0,column:2,value:'用户品牌'}]};}});
  const edit=await main('把第一行品牌改为用户品牌',{task_id:w.taskId,expected_revision:w.revision});
  assert.equal(edit.data.workflow.artifactVersion,2);
  assert.equal(edit.data.workflow.artifact.rows[0][2],'用户品牌');
  assert.deepEqual(edit.data.workflow.artifact.rows[1],table.rows[1]);
  const stale=await main('旧设备改第一行',{task_id:w.taskId,expected_revision:w.revision});
  assert.equal(stale.status,409);assert.equal(calls.length,2);
  const read=await nativeFetch(base+'/api/companion/messages?limit=100',{headers:{authorization:'Bearer '+sign(user)}});
  const history=await read.json();
  assert.ok(history.some(m=>m.meta?.workflow?.artifact?.rows[0][2]==='用户品牌'));
  const foreign=await post('/api/companion/messages',{content:'修改',task_id:w.taskId,expected_revision:edit.data.workflow.revision},other);
  assert.equal(foreign.status,404);
  assert.equal(await db.task.count({where:{userId:user.id}}),0);
});

test('lost response replay uses one model call and one pair of messages',async()=>{
  finish();const body={content:original,request_id:randomUUID()};
  const first=await post('/api/companion/messages',body);
  const again=await post('/api/companion/messages',body);
  assert.deepEqual(again.data.workflow,first.data.workflow);assert.deepEqual(again.data.reply,first.data.reply);assert.equal(calls.length,1);
  assert.equal(await db.companionMessage.count({where:{userId:user.id}}),2);
  const reused=await post('/api/companion/messages',{...body,content:'不同请求'});
  assert.equal(reused.status,409);
});

test('long deliverable preserves unique last row beyond old truncation limits',async()=>{
  const artifact={...table,rows:Array.from({length:90},(_,i)=>[`具体物品${i}`, '每月检查库存并按实际消耗调整的详细说明'.repeat(3),'',''])};
  artifact.rows[89][0]='唯一末行XYZ';finish(artifact);
  const first=await main('列出完整的90行模板，品牌平台留空');
  assert.ok(first.data.reply.content.length>5000);
  assert.equal(first.data.workflow.artifact.rows.at(-1)[0],'唯一末行XYZ');
  answers.push({data:({continuation})=>{
    assert.equal(continuation.artifact.rows.at(-1)[0],'唯一末行XYZ');
    return {type:'finish',kind:'content',reply:'更新最后一行草稿',edits:[{row:89,column:2,value:'末行品牌'}]};
  }});
  const edited=await main('修改最后一行',{task_id:first.data.workflow.taskId,expected_revision:first.data.workflow.revision});
  assert.equal(edited.data.workflow.artifact.rows.length,90);
  assert.equal(edited.data.workflow.artifact.rows[89][2],"末行品牌");
  assert.deepEqual(edited.data.workflow.artifact.rows.slice(0,89),artifact.rows.slice(0,89));
});

test('real required clarification persists without scheduling or business writes',async()=>{
  answers.push({data:{type:'ask',question:'训练每次可用多少分钟？'}});
  const result=await main('把训练排入未来一周日程，我还没给每次时间');
  assert.equal(result.data.workflow.status,'awaiting_input');
  assert.equal(await db.task.count({where:{userId:user.id}}),0);assert.equal(calls.length,1);
});

test('content cannot smuggle protected structured facts or unrelated evidence',async()=>{
  answers.push({data:{type:'finish',kind:'content',reply:'你家还剩两包',artifact:table,facts:[{id:'foreign',remaining:2}]}});
  const result=await main('按我现有库存填写模板');
  assert.equal(result.data.workflow.code,'INVALID_CONTENT_CLAIMS');
  assert.ok(!result.data.reply.content.includes('还剩两包'));
});

test('client echoes cannot enable rules or create execution receipts',async()=>{
  const echo=await post('/api/companion/messages',{assistant_echo:'已经启用自动补货'});
  assert.equal(echo.status,201);
  assert.equal(await db.assistantRule.count({where:{userId:user.id}}),0);
  assert.equal(await db.assistantOperation.count({where:{userId:user.id}}),0);
  assert.equal(calls.length,0);
});

test('single reminder has no daily duration and writes only after versioned confirmation',async()=>{
 answers.push({data:{type:'propose',tool:'create_record',args:{kind:'task',title:'检查库存',reminderAt:'2026-11-20T10:00:00+08:00'},evidenceIds:[]}});
 const draft=await main('周五上午十点提醒我检查库存');
 assert.equal(draft.data.workflow.status,'awaiting_confirmation');
 assert.equal(await db.task.count({where:{userId:user.id}}),0);
 const w=draft.data.workflow;
 const done=await main('确认',{task_id:w.taskId,expected_revision:w.revision,confirmation:{id:w.proposal.id,version:w.proposal.version}});
 assert.equal(done.data.workflow.status,'completed');
 const tasks=await db.task.findMany({where:{userId:user.id}});
 assert.equal(tasks.length,1);assert.equal(tasks[0].reminderTime.toISOString(),'2026-11-20T02:00:00.000Z');
 assert.equal(calls.length,1);
});

test('rule preview enables one persisted rule after confirmation and rejects stale configuration',async()=>{
 answers.push({data:{type:'call',tool:'automation_options',args:{}}});
 answers.push({data:({observations})=>({type:'propose',tool:'configure_rule',args:{title:'月度库存检查',enabled:true,config:{mode:'reminder',message:'请检查库存，需要时补货',schedule:{timezone:'America/Los_Angeles',cadence:'monthly',day:1,time:'10:00'}}},evidenceIds:[observations[0].id]})});
 const first=await main('每个月1日上午10点提醒我检查库存，按洛杉矶时间');
 const w=first.data.workflow;
 assert.equal(w.status,'awaiting_confirmation');assert.equal(await db.assistantRule.count({where:{userId:user.id}}),0);
 const confirm={content:'确认',task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}};
 const [a,b]=await Promise.all([main(confirm.content,confirm),main(confirm.content,confirm)]);
 assert.ok([a,b].some(r=>r.data.workflow?.status==='completed'));
 const rules=await db.assistantRule.findMany({where:{userId:user.id}});
 assert.equal(rules.length,1);assert.equal(rules[0].enabled,true);
 assert.equal(rules[0].nextAt.toISOString(),'2026-12-01T18:00:00.000Z');
});

test('rollback replays a new-protocol response and continues its existing artifact',async()=>{
 finish();const body={content:original,request_id:randomUUID()};const first=await post('/api/companion/messages',body);
 process.env.GENERAL_ASSISTANT_ENABLED='0';
 try{
  const repeat=await post('/api/companion/messages',body);
  assert.deepEqual(repeat.data.workflow,first.data.workflow);assert.equal(calls.length,1);
  answers.push({data:{type:'finish',kind:'content',reply:'修改草案',edits:[{row:0,column:2,value:'回滚后编辑'}]}});
  const next=await main('修改第一行品牌',{task_id:first.data.workflow.taskId,expected_revision:first.data.workflow.revision});
  assert.equal(next.data.workflow.artifact.rows[0][2],'回滚后编辑');
 }finally{process.env.GENERAL_ASSISTANT_ENABLED='1';}
});

test('cell edits have CAS, preserve every other value and invalidate obsolete confirmations',async()=>{
 finish();const first=await main(original),w=first.data.workflow;
 const url=`/api/assistant-workflows/${w.taskId}/artifact`;
 const body={expected_revision:w.revision,edits:[{row:2,column:3,value:'用户平台'}],request_id:randomUUID()};
 const changed=await post(url,body,user,'PATCH');assert.equal(changed.status,200);
 assert.equal(changed.data.workflow.artifact.rows[2][3],'用户平台');
 assert.deepEqual(changed.data.workflow.artifact.rows.slice(0,2),table.rows.slice(0,2));
 const replay=await post(url,body,user,'PATCH');assert.equal(replay.data.workflow.revision,changed.data.workflow.revision);
 const stale=await post(url,{...body,request_id:randomUUID()},user,'PATCH');assert.equal(stale.status,409);
 assert.equal(calls.length,1);
});

test('plain conversation and read attachments reach the actual provider context',async()=>{
 answers.push({data:({context,input})=>{assert.equal(input,'第一条需要记得的上下文XYZ');assert.ok(context.currentTime);assert.ok(context.timezone);return {type:'finish',kind:'content',reply:'收到',artifact:{kind:'document',title:'回复',body:'收到XYZ'}};}});
 await main('第一条需要记得的上下文XYZ');
 answers.push({data:({context})=>{assert.ok(context.history.some(m=>m.content.includes('XYZ')));return {type:'finish',kind:'content',reply:'第二条',artifact:{kind:'document',title:'回复',body:'接着XYZ'}};}});
 const next=await main('第二条怎么做');assert.ok(next.data.reply.content.includes('XYZ'));
});

test('prose and table notes cannot assert unverified personal facts or completion',async()=>{
 for(const claim of ['你上次是在三月一日购买，自动补货已启用。','你家还剩两包','I have ordered the items']){
  answers.push({data:{type:'finish',kind:'content',reply:claim}});
  const result=await main('提供建议');assert.equal(result.data.workflow.code,'UNVERIFIED_CLAIM');
 }
 answers.push({data:{type:'finish',kind:'content',reply:'表格',artifact:{...table,notes:'已下单成功'}}});
 const result=await main('仅给模板');assert.equal(result.data.workflow.code,'UNVERIFIED_CLAIM');
});

test('an unrelated read cannot ground omitted or contradictory account facts',async()=>{
 answers.push({data:{type:'call',tool:'find_tasks',args:{query:'不存在'}}});
 answers.push({data:{type:'finish',kind:'grounded',reply:'你的库存为两包',evidenceIds:['obs-1'],facts:[]}});
 const result=await main('查账户库存');assert.equal(result.data.workflow.code,'MISSING_EVIDENCE');
});

test('provider output budget exhaustion is explicit rather than a truncated success',async()=>{
 answers.push({finishReason:'length',data:{type:'finish',kind:'content',reply:'部分答案'}});
  const result=await main('生成长文档');assert.equal(result.data.workflow.code,'OUTPUT_LIMIT');
  assert.equal(result.data.workflow.usage.logicalCalls,1);
  assert.equal(result.data.workflow.usage.missingUsage,true);
});

const execAsync=promisify(execFile);
async function worker(stamp,crash){
 try{await execAsync(process.execPath,[join(backend,'scripts/assistant-eval/worker-child.js'),stamp,crash??''],{env:process.env,timeout:60000});}
 catch(error){if(crash&&error.code===73)return;throw error;}
}
async function ruleFor(account=user){
 return db.assistantRule.create({data:{id:randomUUID(),userId:account.id,title:'测试库存检查',enabled:true,nextAt:new Date('2026-11-16T23:59:00Z'),config:{mode:'reminder',message:'检查库存并录入用量',schedule:{timezone:'UTC',cadence:'monthly',day:1,time:'10:00'}}}});
}
for(const crash of ['afterEnqueue','afterClaim','afterEffect','afterDelivered'])test(`durable worker recovers at ${crash} without double delivery`,async()=>{
 await ruleFor();
 await worker('2026-11-17T00:00:00Z',crash);
 await Promise.all([worker('2026-11-17T00:02:00Z'),worker('2026-11-17T00:02:00Z')]);
 const events=await db.assistantEvent.findMany({where:{userId:user.id}});
 assert.equal(events.length,1);assert.equal(events[0].status,'completed');
 assert.equal(await db.assistantOperation.count({where:{userId:user.id,kind:'rule_occurrence'}}),1);
 assert.equal(await db.companionMessage.count({where:{userId:user.id,kind:'proactive'}}),1);
});

test('queued work is cancelled after pause or version change, including delayed outbox',async()=>{
 const rule=await ruleFor();await worker('2026-11-17T00:00:00Z','afterEnqueue');
 await db.assistantRule.update({where:{id:rule.id},data:{enabled:false,version:{increment:1}}});
 await worker('2026-11-17T00:02:00Z');
 assert.equal(await db.companionMessage.count({where:{userId:user.id,kind:'proactive'}}),0);
 assert.equal((await db.assistantEvent.findFirst({where:{userId:user.id}})).status,'cancelled');
});

test('separate accounts sharing the same occurrence get their own one-time delivery',async()=>{
 await ruleFor();await ruleFor(other);await worker('2026-11-17T00:00:00Z');
 for(const account of [user,other])assert.equal(await db.companionMessage.count({where:{userId:account.id,kind:'proactive'}}),1);
});

test('a response lost before final cache save is rebuilt from durable workflow checkpoint',async()=>{
 finish();const body={content:original,request_id:randomUUID()};const first=await post('/api/companion/messages',body);
 const {stableHash}=await import('../../src/services/assistantReplay.js');
 const key=stableHash([user.id,body.request_id]);
 await db.assistantRequest.update({where:{id:key},data:{response:null,statusCode:null,leaseUntil:new Date('2020-01-01'),leaseToken:'expired'}});
 await db.companionMessage.delete({where:{id:`request:${key}:assistant`}});
 const recovered=await post('/api/companion/messages',body);
 assert.deepEqual(recovered.data.workflow,first.data.workflow);assert.equal(calls.length,1);
 assert.equal(await db.companionMessage.count({where:{userId:user.id}}),2);
});

test('resuming after reservation and task creation does not create a second task',async()=>{
 const {stableHash,requestTaskId}=await import('../../src/services/assistantReplay.js');
 const body={content:original,request_id:randomUUID()},key=stableHash([user.id,body.request_id]);
 await db.assistantRequest.create({data:{id:key,userId:user.id,payloadHash:stableHash(['POST','/api/companion/messages',body]),leaseUntil:new Date('2020-01-01')}});
 await db.harnessTask.create({data:{id:requestTaskId(key),userId:user.id,data:{request:original,status:'planning'}}});
 finish();const recovered=await post('/api/companion/messages',body);
 assert.equal(recovered.data.workflow.status,'completed');
 assert.equal(await db.harnessTask.count({where:{userId:user.id}}),1);assert.equal(calls.length,1);
});

test('declared account-result contract cannot be satisfied by an unsupported content assertion',async()=>{
 answers.push({data:{type:'finish',kind:'content',reply:'库存为2',artifact:table,contract:{goal:'查询本人库存',deliverables:[{kind:'account',description:'库存事实'}],requirements:[]}}});
 const result=await main('查我的实际库存');assert.equal(result.data.workflow.code,'MISSING_EVIDENCE');
});

test('editing an artifact never resets the proposal sequence or revives an old confirmation',async()=>{
 finish();const first=await main(original);let w=first.data.workflow;
 answers.push({data:{type:'propose',tool:'create_record',args:{title:'旧提醒',kind:'task'},evidenceIds:[]}});
 const old=await main('另外保存一条提醒',{task_id:w.taskId,expected_revision:w.revision});w=old.data.workflow;
 const changed=await post(`/api/assistant-workflows/${w.taskId}/artifact`,{expected_revision:w.revision,edits:[{row:0,column:2,value:'品牌'}],request_id:randomUUID()},user,'PATCH');
 answers.push({data:{type:'propose',tool:'create_record',args:{title:'新提醒',kind:'task'},evidenceIds:[]}});
 const newer=await main('保存新提醒',{task_id:w.taskId,expected_revision:changed.data.workflow.revision});
 assert.ok(newer.data.workflow.proposal.version>w.proposal.version);
 const stale=await main('确认旧提醒',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}});
 assert.equal(stale.status,409);assert.equal(await db.task.count({where:{userId:user.id}}),0);
});

test('manual edits cannot erase an unresolved action and its receipt',async()=>{
 finish();const first=await main(original),w=first.data.workflow;
 const current=await db.harnessTask.findUnique({where:{id:w.taskId}});
 await db.harnessTask.update({where:{id:w.taskId},data:{data:{...current.data,status:'unverified',result:{status:'unverified',operationId:'pending-op'}}}});
 const edit=await post(`/api/assistant-workflows/${w.taskId}/artifact`,{expected_revision:w.revision,edits:[{row:0,column:2,value:'品牌'}],request_id:randomUUID()},user,'PATCH');
 assert.equal(edit.status,409);
 assert.equal((await db.harnessTask.findUnique({where:{id:w.taskId}})).data.result.operationId,'pending-op');
});

test('fabricated inventory is not accepted as an observed stock source',async()=>{
 answers.push({data:{type:'call',tool:'automation_options',args:{}}});
 answers.push({data:{type:'propose',tool:'configure_rule',args:{title:'库存检查',enabled:true,config:{mode:'inventory_check',message:'补货',schedule:{timezone:'UTC',cadence:'daily',time:'10:00'},items:[{name:'抽纸',remaining:2,threshold:3,observedAt:'2026-11-16T00:00:00Z'}]}},evidenceIds:['obs-1']}});
 const result=await main('监控我的库存，我没有提供库存数据');
 assert.notEqual(result.data.workflow.status,'awaiting_confirmation');
});

test('mixed deliverable and rule proposal preserve both requested outputs',async()=>{
 answers.push({data:{type:'call',tool:'automation_options',args:{}}});
 answers.push({data:{type:'propose',tool:'configure_rule',artifact:table,args:{title:'每月检查',enabled:true,config:{mode:'reminder',message:'检查库存',schedule:{timezone:'UTC',cadence:'monthly',day:1,time:'10:00'}}},evidenceIds:['obs-1']}});
 const result=await main('先列补货清单，再设置每月检查提醒');
 assert.equal(result.data.workflow.status,'awaiting_confirmation');
 assert.deepEqual(result.data.workflow.artifact?.rows,table.rows);
 assert.ok(result.data.reply.content.includes('抽纸'));
});

test('long unrelated history is budgeted without blocking a new topic',async()=>{
 for(let i=0;i<25;i++)await db.companionMessage.create({data:{userId:user.id,role:i%2?'assistant':'user',content:'旧资料'.repeat(5000)}});
 answers.push({data:({context,input})=>{assert.equal(input,'新话题，请简短回答');assert.ok(context.historyOmitted>0);assert.ok(JSON.stringify(context.history).length<40000);return {type:'finish',kind:'content',reply:'可以开始新话题'};}});
 const result=await main('新话题，请简短回答');assert.equal(result.data.workflow.status,'completed');
});

test('a second document can be added to the same task after a table',async()=>{
 finish();const first=await main(original),w=first.data.workflow;
 answers.push({data:({continuation})=>{assert.deepEqual(continuation.artifact.rows,table.rows);return {type:'finish',kind:'content',disposition:'new',reply:'检查说明',artifact:{kind:'document',title:'检查说明',body:'先核对库存，再更新用量。'}};}});
 const second=await main('基于表格，再写一份检查说明',{task_id:w.taskId,expected_revision:w.revision});
 assert.equal(second.data.workflow.status,'completed');assert.equal(second.data.workflow.artifact.kind,'document');
});

test('both documents remain selectable and editing the original table preserves the newer document',async()=>{
 finish();const first=await main(original),w=first.data.workflow;
 answers.push({data:{type:'finish',kind:'content',disposition:'new',reply:'说明',artifact:{kind:'document',title:'检查说明',body:'保留独立文档末句XYZ'}}});
 const second=await main('再写独立检查说明',{task_id:w.taskId,expected_revision:w.revision});
 assert.equal(second.data.workflow.artifacts.length,2);
 const result=await post(`/api/assistant-workflows/${w.taskId}/artifact`,{expected_revision:second.data.workflow.revision,artifact_id:w.artifactId,edits:[{row:0,column:2,value:'重新编辑原表'}],request_id:randomUUID()},user,'PATCH');
 assert.equal(result.status,200);assert.equal(result.data.workflow.artifact.rows[0][2],'重新编辑原表');
 const document=await db.assistantArtifact.findUnique({where:{id:second.data.workflow.artifactId}});
 assert.equal(document.data.body,'保留独立文档末句XYZ');
});

test('appending a row preserves all existing cells',async()=>{
 finish();const first=await main(original),w=first.data.workflow;
 answers.push({data:{type:'finish',kind:'content',reply:'增加一行',appendRows:[['垃圾袋','每月检查','','']]}});
 const next=await main('增加一行垃圾袋',{task_id:w.taskId,expected_revision:w.revision});
 assert.deepEqual(next.data.workflow.artifact.rows.slice(0,3),table.rows);
 assert.deepEqual(next.data.workflow.artifact.rows[3],['垃圾袋','每月检查','','']);
});

test('a superseded request lease cannot overwrite the new owner checkpoint or append a fallback',async()=>{
 let release,entered;const waiting=new Promise(resolve=>{release=resolve;}),seen=new Promise(resolve=>{entered=resolve;});
 answers.push({wait:async()=>{entered();await waiting;},data:{type:'finish',kind:'content',reply:'旧持有者'}});
 const body={content:'并发恢复测试',request_id:randomUUID()};
 const older=post('/api/companion/messages',body);await seen;
 const {stableHash}=await import('../../src/services/assistantReplay.js');const key=stableHash([user.id,body.request_id]);
 await db.assistantRequest.update({where:{id:key},data:{leaseUntil:new Date('2020-01-01')}});
 answers.push({data:{type:'finish',kind:'content',reply:'新持有者'}});
 const newer=await post('/api/companion/messages',body);release();const stale=await older;
 assert.equal(newer.data.workflow.status,'completed');assert.equal(stale.status,409);
 const row=await db.assistantRequest.findUnique({where:{id:key}});
 assert.ok(row.response.reply.content.includes('新持有者'));
 assert.equal(await db.companionMessage.count({where:{userId:user.id,role:'assistant'}}),1);
});

test('outbox paused after effect is cancelled rather than reported delivered',async()=>{
 const rule=await ruleFor();await worker('2026-11-17T00:00:00Z','afterEffect');
 await db.assistantRule.update({where:{id:rule.id},data:{enabled:false,version:{increment:1}}});
 await worker('2026-11-17T00:02:00Z');
 const delivery=await db.assistantDelivery.findFirst({where:{userId:user.id}});
 assert.equal(delivery.deliveredAt,null);assert.ok(delivery.cancelledAt);
 assert.equal(await db.companionMessage.count({where:{userId:user.id,kind:'proactive'}}),0);
});

test('existing note and agreement edits use actual owned records and versioned previews',async()=>{
 const task=await db.task.create({data:{userId:user.id,title:'采购约定',description:'原描述'}});
 const note=await db.note.create({data:{userId:user.id,title:'采购心签',content:'原正文'}});
 const foreign=await db.note.create({data:{userId:other.id,title:'采购心签',content:'他人正文'}});
 for(const [kind,id,changes] of [['task',task.id,{title:'新约定标题'}],['note',note.id,{delete:true}]]){
  answers.push({data:{type:'call',tool:'find_records',args:{kind,query:kind==='task'?'采购约定':'采购心签'}}});
  answers.push({data:({observations})=>{const source=observations[0].result.data;assert.equal(source.length,1);assert.equal(source[0].id,id);return {type:'propose',tool:'update_record',args:{kind,id,version:source[0].version,changes},evidenceIds:['obs-1']};}});
  const first=await main(kind==='task'?'修改采购约定标题':'删除采购心签');const w=first.data.workflow;
  assert.equal(w.status,'awaiting_confirmation');
  const done=await main('确认修改',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}});assert.equal(done.data.workflow.status,'completed');
 }
 assert.equal((await db.task.findUnique({where:{id:task.id}})).title,'新约定标题');
 assert.ok((await db.note.findUnique({where:{id:note.id}})).deletedAt);
 assert.equal((await db.note.findUnique({where:{id:foreign.id}})).content,'他人正文');
});

test('a record changed after preview is rejected instead of silently overwriting new content',async()=>{
 const note=await db.note.create({data:{userId:user.id,title:'版本心签',content:'初始'}});
 answers.push({data:{type:'call',tool:'find_records',args:{kind:'note',query:'版本心签'}}});
 answers.push({data:({observations})=>({type:'propose',tool:'update_record',args:{kind:'note',id:note.id,version:observations[0].result.data[0].version,changes:{content:'旧提案'}},evidenceIds:['obs-1']})});
 const first=await main('修改版本心签正文'),w=first.data.workflow;
 await db.note.update({where:{id:note.id},data:{content:'其他设备新内容'}});
 const done=await main('确认旧版',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}});
 assert.equal(done.data.workflow.status,'blocked');assert.equal(done.data.workflow.code,'precondition_changed');
 assert.equal((await db.note.findUnique({where:{id:note.id}})).content,'其他设备新内容');
});

test('capability group switches do not allow calls outside the active catalog',async()=>{
 process.env.GENERAL_ASSISTANT_CAPABILITIES='records';
 try{
  answers.push({data:({capabilities})=>{assert.ok(!capabilities.some(c=>c.name==='configure_rule'));return {type:'call',tool:'automation_options',args:{}};}});
  answers.push({data:{type:'ask',question:'当前自动化能力未启用，先给你框架？'}});
  const result=await main('设置定时检查');assert.equal(result.data.workflow.status,'awaiting_input');
  assert.equal(await db.assistantRule.count({where:{userId:user.id}}),0);
 }finally{delete process.env.GENERAL_ASSISTANT_CAPABILITIES;}
});

test('clock and user timezone reach the same relative-time request at two dates',async()=>{
 const expected=[['2026-11-16T00:00:00Z','Asia/Shanghai','2026-11-20T02:00:00.000Z'],['2026-11-23T00:00:00Z','America/Los_Angeles','2026-11-27T18:00:00.000Z']];
 try{for(const [stamp,timezone,target] of expected){
  mock.timers.reset();mock.timers.enable({apis:['Date'],now:new Date(stamp)});
  await db.userPreference.upsert({where:{userId:user.id},create:{userId:user.id,timezone},update:{timezone}});
  answers.push({data:({context})=>{assert.equal(context.currentTime,new Date(stamp).toISOString());assert.equal(context.timezone,timezone);return {type:'propose',tool:'create_record',args:{kind:'task',title:'检查库存',reminderAt:target},evidenceIds:[]};}});
  const first=await main('周五上午十点提醒我检查库存'),w=first.data.workflow;
  const done=await main('确认',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}});
  assert.equal((await db.task.findUnique({where:{id:done.data.workflow.receipt.record.id}})).reminderTime.toISOString(),target);
 }}finally{mock.timers.reset();mock.timers.enable({apis:['Date'],now});}
});

test('schedule adapter uses pure generation and confirmation rather than chat side effects',async()=>{
 answers.push({data:{type:'call',tool:'schedule_draft',args:{goal:'单词复习',horizon_days:7,daily_minutes:20}}});
 answers.push({data:{parent:{title:'单词复习',description:'每周三次'},patterns:[{plan_group:'复习',session_type:'session',applies_to:'周一,周三,周六',start_time:'10:00',duration_minutes:20,title:'纸质词卡',description:'自测20个词汇'}]}});
 answers.push({data:({observations})=>{const item=observations[0].result.data[0];assert.ok(item.extracted?.plan);return {type:'propose',tool:'confirm_schedule',args:{id:item.id,version:item.version},evidenceIds:['obs-1']};}});
 const first=await main('帮我规划一周单词复习，每周三次，每次20分钟'),w=first.data.workflow;
 assert.equal(w.status,'awaiting_confirmation');assert.equal(await db.task.count({where:{userId:user.id}}),0);
 const done=await main('确认日程',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}});
 assert.equal(done.data.workflow.status,'completed');
 const tasks=await db.task.findMany({where:{userId:user.id}});
 assert.equal(tasks.length,4);
 assert.deepEqual(tasks.filter(t=>t.parentTaskId).map(t=>t.reminderTime.toISOString().slice(0,10)).sort(),['2026-11-16','2026-11-18','2026-11-21']);
 assert.equal(await db.taskExecution.count({where:{userId:user.id}}),0);
});

test('schedule provider failure never invokes the old chat browser fallback',async()=>{
 answers.push({data:{type:'call',tool:'schedule_draft',args:{goal:'项目安排',horizon_days:7,daily_minutes:45}}});
 answers.push({status:503});answers.push({status:503});
 answers.push({data:({observations})=>{assert.equal(observations[0].result.ok,false);return {type:'ask',question:'规划服务暂不可用，需要稍后继续吗？'};}});
 const result=await main('请打开 https://example.invalid 办理，另规划项目安排');
 assert.equal(result.data.workflow.status,'awaiting_input');
 assert.equal(await db.taskExecution.count({where:{userId:user.id}}),0);assert.equal(await db.task.count({where:{userId:user.id}}),0);
});

test('inventory conditions reference a real account-owned manual record with server timestamp',async()=>{
 const saved=await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:2,threshold:3}]});
 assert.equal(saved.status,201);const inventory=saved.data.inventory;assert.ok(inventory.observedAt);
 answers.push({data:{type:'call',tool:'automation_options',args:{}}});
 answers.push({data:({observations})=>{assert.ok(observations[0].result.data.some(item=>item.id===inventory.id));return {type:'propose',tool:'configure_rule',args:{title:'按录入库存检查',enabled:true,config:{mode:'inventory_check',itemNames:['抽纸'],message:'检查补货',inventoryId:inventory.id,schedule:{timezone:'UTC',cadence:'daily',time:'10:00'}}},evidenceIds:['obs-1']};}});
 const result=await main('按刚录入的库存每天检查一次');assert.equal(result.data.workflow.status,'awaiting_confirmation');
});

test('rule pause remains available after message capability rollout is disabled',async()=>{
 const rule=await ruleFor();process.env.GENERAL_ASSISTANT_ENABLED='0';
 try{
  const body={request_id:randomUUID(),version:rule.version},path=`/api/assistant-workflows/rules/${rule.id}/pause`;
  const a=await post(path,body);const b=await post(path,body);
  assert.equal(a.status,200);assert.equal(b.data.rule.version,a.data.rule.version);
  assert.equal((await db.assistantRule.findUnique({where:{id:rule.id}})).enabled,false);
 }finally{process.env.GENERAL_ASSISTANT_ENABLED='1';}
});

async function audioTracks(){
 const left=randomUUID(),right=randomUUID(),foreign=randomUUID();
 for(const [id,owner,title] of [[left,user.id,'雨声近麦 L'],[right,user.id,'雨声远麦 R'],[foreign,other.id,'雨声远麦 R']])await db.$executeRawUnsafe('INSERT INTO EvalAudioTrack (id,userId,title,rate,version) VALUES (?,?,?,?,?)',id,owner,title,48000,1);
 return {left,right,foreign};
}
function audioDecision(){
 answers.push({data:{type:'call',tool:'find_audio_tracks',args:{}}});
 answers.push({data:({observations})=>{
  const rows=observations[0].result.data;assert.equal(rows.length,2);assert.ok(rows.every(row=>row.userId===user.id));
  const left=rows.find(row=>row.title==='雨声近麦 L'),right=rows.find(row=>row.title==='雨声远麦 R');
  return {type:'propose',tool:'pair_audio_tracks',args:{leftId:left.id,leftVersion:left.version,rightId:right.id,rightVersion:right.version},evidenceIds:['obs-1']};
 }});
}

test('held-out audio adapter pairs two owned tracks in order and concurrent confirmation commits once',async()=>{
 const tracks=await audioTracks();audioDecision();
 const first=await main('把雨声近麦L作为左声道、远麦R作为右声道组成一个立体声对'),w=first.data.workflow;
 assert.equal(w.status,'awaiting_confirmation');
 assert.equal((await db.$queryRawUnsafe('SELECT * FROM EvalAudioPair WHERE userId = ?',user.id)).length,0);
 const body={task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}};
 const [a,b]=await Promise.all([main('确认配对',body),main('确认配对',body)]);
 assert.equal(a.data.workflow.status,'completed');assert.equal(b.data.workflow.status,'completed');
 const pairs=await db.$queryRawUnsafe('SELECT * FROM EvalAudioPair WHERE userId = ?',user.id);
 assert.equal(pairs.length,1);assert.equal(pairs[0].leftId,tracks.left);assert.equal(pairs[0].rightId,tracks.right);
 const rows=await db.$queryRawUnsafe('SELECT * FROM EvalAudioTrack WHERE userId = ?',user.id);
 assert.ok(rows.every(row=>row.pairId===pairs[0].id));
 assert.equal((await db.$queryRawUnsafe('SELECT * FROM EvalAudioTrack WHERE id = ?',tracks.foreign))[0].pairId,null);
 assert.equal(calls.length,2);
});

test('held-out audio preview rejects changed sample rate without reserving either track',async()=>{
 const tracks=await audioTracks();audioDecision();
 const first=await main('配对这两条雨声音轨，近麦左远麦右'),w=first.data.workflow;
 await db.$executeRawUnsafe('UPDATE EvalAudioTrack SET rate = ?,version = version + 1 WHERE id = ?',44100,tracks.right);
 const denied=await main('确认原配对',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}});
 assert.equal(denied.data.workflow.status,'blocked');assert.equal(denied.data.workflow.code,'precondition_changed');
 assert.equal((await db.$queryRawUnsafe('SELECT * FROM EvalAudioPair WHERE userId = ?',user.id)).length,0);
 const rows=await db.$queryRawUnsafe('SELECT * FROM EvalAudioTrack WHERE userId = ?',user.id);
 assert.ok(rows.every(row=>row.pairId===null));assert.equal(calls.length,2);
});

test('explicit memory and client echo replays do not duplicate state',async()=>{
 for(const body of [{content:'记住：我喜欢品牌留空的采购模板',request_id:randomUUID()},{assistant_echo:'客户端显示的回执',request_id:randomUUID()}]){
  const first=await post('/api/companion/messages',body);const twice=await post('/api/companion/messages',body);
  assert.equal(twice.status,first.status);
  assert.equal(twice.data.reply?.id??twice.data.message.id,first.data.reply?.id??first.data.message.id);
 }
 assert.equal(await db.memoryRecord.count({where:{userId:user.id}}),1);
 assert.equal(await db.assistantOperation.count({where:{userId:user.id}}),0);
 assert.equal(calls.length,0);
});

test('missing account source can preserve a useful partial template while asking for actual data',async()=>{
 answers.push({data:{type:'finish',kind:'content',partial:true,question:'请提供实际库存记录，是否先手工录入？',reply:'先给通用模板',templateView:{columns:[{key:'item',label:'物品',role:'example'},{key:'frequency',label:'频率',role:'suggestion'},{key:'brand',label:'品牌',role:'input'},{key:'platform',label:'平台',role:'input'}],rows:table.rows.map(r=>({example:r[0],suggestions:{frequency:r[1]}}))},contract:{goal:'模板和实际库存',deliverables:[{kind:'content',description:'通用模板'},{kind:'account',description:'待提供库存'}],requirements:[]}}});
 const result=await main('先给通用模板，我还没有提供库存来源');
 assert.equal(result.data.workflow.status,'awaiting_input');assert.equal(result.data.workflow.partial,true);
 assert.deepEqual(result.data.workflow.artifact.rows,table.rows);assert.ok(result.data.workflow.artifact.title.includes('未读取账户记录'));assert.ok(result.data.workflow.artifact.columns.includes('待填：品牌'));assert.ok(result.data.reply.content.includes('实际库存'));
});

test('fresh recorded inventory can be quiet; stale source requests refresh instead of inventing availability',async()=>{
 for(const [remaining,observedAt,expected] of [[8,'2026-11-17T00:00:00Z','quiet'],[2,'2026-11-15T00:00:00Z','refresh']]){
  const inventory=await db.assistantInventory.create({data:{id:randomUUID(),userId:user.id,observedAt:new Date(observedAt),items:[{name:'抽纸',remaining,threshold:3}]}});
  const rule=await ruleFor();await db.assistantRule.update({where:{id:rule.id},data:{config:{mode:'inventory_check',itemNames:['抽纸'],inventoryId:inventory.id,message:'检查补货',schedule:{timezone:'UTC',cadence:'monthly',day:1,time:'10:00'}}}});
  await worker('2026-11-17T00:00:00Z');
  const event=await db.assistantEvent.findFirst({where:{ruleId:rule.id}});
  assert.equal(event.status,'completed');assert.equal(event.result.delivery,expected==='quiet'?'quiet':'queued');
 }
 const messages=await db.companionMessage.findMany({where:{userId:user.id,kind:'proactive'}});
 assert.equal(messages.length,1);assert.ok(messages[0].content.includes('库存记录已过期'));
});

test('mixed proposal artifacts cannot claim completed business actions before confirmation',async()=>{
 answers.push({data:{type:'propose',tool:'create_record',artifact:{...table,notes:'已下单'},args:{kind:'task',title:'检查库存'},evidenceIds:[]}});
 const result=await main('先给表格再准备提醒，但不要执行');
 assert.equal(result.data.workflow.code,'UNVERIFIED_CLAIM');
 assert.equal(await db.task.count({where:{userId:user.id}}),0);
});

test('updating recorded inventory preserves its stable source ID and existing rule references',async()=>{
 const first=await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:0,threshold:1},{name:'洗手液',remaining:3,threshold:1}]});
 const source=first.data.inventory;
 const rule=await ruleFor();await db.assistantRule.update({where:{id:rule.id},data:{config:{mode:'inventory_check',itemNames:['抽纸'],inventoryId:source.id,message:'检查',schedule:{timezone:'UTC',cadence:'monthly',day:1,time:'10:00'}}}});
 const next=await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:5,threshold:1}]});
 assert.equal(next.data.inventory.id,source.id);
 const current=await db.assistantInventory.findUnique({where:{id:source.id}});
 assert.equal(current.items.find(item=>item.name==='抽纸').remaining,5);
 assert.equal(current.items.find(item=>item.name==='洗手液').remaining,3);
 assert.equal((await db.assistantRule.findUnique({where:{id:rule.id}})).config.inventoryId,source.id);
});

test('completed record queries can continue without an artifact',async()=>{
 const task=await db.task.create({data:{userId:user.id,title:'继续查询目标'}});
 answers.push({data:{type:'call',tool:'find_tasks',args:{id:task.id}}});
 answers.push({data:({observations})=>({type:'finish',kind:'grounded',reply:'找到记录',facts:[{id:task.id,title:observations[0].result.data[0].title}],evidenceIds:['obs-1']})});
 const first=await main('查找继续查询目标'),w=first.data.workflow;
 assert.equal(w.status,'completed');assert.equal(w.artifact,undefined);
 answers.push({data:{type:'finish',kind:'content',reply:'后续说明',artifact:{kind:'document',title:'后续说明',body:'可以继续细化这条记录。'}}});
 const next=await main('解释这条记录的下一步',{task_id:w.taskId,expected_revision:w.revision});
 assert.equal(next.data.workflow.status,'completed');assert.equal(next.data.workflow.artifact.title,'后续说明');
});

test('child and collaborative task status permissions retain parent progress and readable previews',async()=>{
 const parent=await db.task.create({data:{userId:other.id,title:'协作根约定'}});
 const child=await db.task.create({data:{userId:other.id,parentTaskId:parent.id,title:'协作子约定'}});
 const second=await db.task.create({data:{userId:user.id,title:'本人子约定',parentTaskId:parent.id}});
 await db.taskMember.create({data:{taskId:parent.id,userId:user.id}});
 const {ownedTaskCapabilities}=await import('../../src/services/agentHarness/taskCapabilities.js');
 const [read,write]=ownedTaskCapabilities(db);
 const records=await read.execute({query:'子约定'},{actorId:user.id});
 assert.ok(records.some(r=>r.id===child.id));assert.ok(records.some(r=>r.id===second.id));
 for(const id of [child.id,second.id]){
  const record=records.find(r=>r.id===id),args={id,version:record.version,status:'DONE'};
  assert.ok(write.prepare(args,{evidence:[record]}).summary.includes('改为已完成'));
  await write.execute(args,{actorId:user.id,operationId:randomUUID()});
 }
 assert.equal((await db.task.findUnique({where:{id:parent.id}})).progress,100);
 const outsider=await db.user.create({data:{}});
 assert.equal((await read.execute({id:child.id},{actorId:outsider.id})).length,0);
 await assert.rejects(write.execute({id:child.id,version:records[0].version,status:'TODO'},{actorId:outsider.id,operationId:randomUUID()}),e=>e.code==='forbidden');
});

test('non-Shanghai schedule preview and saved commitments use the authenticated local zone',async()=>{
 await db.userPreference.upsert({where:{userId:user.id},create:{userId:user.id,timezone:'America/Los_Angeles'},update:{timezone:'America/Los_Angeles'}});
 answers.push({data:{type:'call',tool:'schedule_draft',args:{goal:'单词复习',horizon_days:7,daily_minutes:20}}});
 answers.push({data:{parent:{title:'本地日程',description:'每周三次'},patterns:[{plan_group:'复习',session_type:'session',applies_to:'周一,周三,周六',start_time:'10:00',duration_minutes:20,title:'词卡自测',description:'复习20个单词'}]}});
 answers.push({data:({observations})=>{const item=observations[0].result.data[0];assert.equal(item.constraints.startDate,'2026-11-15');return {type:'propose',tool:'confirm_schedule',args:{id:item.id,version:item.version},evidenceIds:['obs-1']};}});
 const first=await main('规划单词复习，每周三次，每次20分钟'),w=first.data.workflow;
 assert.equal(w.status,'awaiting_confirmation');assert.ok(w.proposal.preview.markdown.includes('America/Los_Angeles'));
 const done=await main('确认日程',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}});
 assert.equal(done.data.workflow.status,'completed');
 const children=await db.task.findMany({where:{userId:user.id,parentTaskId:{not:null}},orderBy:{reminderTime:'asc'}});
 assert.deepEqual(children.map(t=>t.reminderTime.toISOString()),['2026-11-16T18:00:00.000Z','2026-11-18T18:00:00.000Z','2026-11-21T18:00:00.000Z']);
});

test('request completion between lookup and lease reclaim replays cache without another handler call',async()=>{
 const {withAssistantReplay,stableHash}=await import('../../src/services/assistantReplay.js');
 const {PrismaClient}=await import('@prisma/client'),second=new PrismaClient();
 const body={request_id:randomUUID(),content:'并发请求'},request={user:{id:user.id},body,method:'POST',originalUrl:'/test'};
 const id=stableHash([user.id,body.request_id]),response={result:'first owner completed'};
 await db.assistantRequest.create({data:{id,userId:user.id,payloadHash:stableHash(['POST','/test',body]),leaseUntil:new Date('2020-01-01'),leaseToken:'old'}});
 let invoked=0,status,actual;
 const proxy={assistantRequest:{...db.assistantRequest,findUnique:args=>db.assistantRequest.findUnique(args),updateMany:async args=>{
  await second.assistantRequest.update({where:{id},data:{response,statusCode:200,leaseUntil:null,leaseToken:null}});
  return db.assistantRequest.updateMany(args);
 }}};
 try{
  await withAssistantReplay(proxy,async()=>{invoked++;},()=>true)(request,{status(value){status=value;return this;},json(value){actual=value;return this;}});
  assert.equal(invoked,0);assert.equal(status,200);assert.deepEqual(actual,response);
 }finally{await second.$disconnect();}
});

test('worker can stop enqueue and claim independently while draining already committed deliveries',async()=>{
 const {tickAutomations}=await import('../../src/services/assistantAutomation/worker.js');
 const first=await ruleFor(),stamp=new Date('2026-11-17T00:00:00Z');
 await tickAutomations(db,{now:stamp,claim:false,deliver:false});
 assert.equal((await db.assistantEvent.findFirst({where:{ruleId:first.id}})).status,'pending');
 const second=await ruleFor();
 await tickAutomations(db,{now:stamp,enqueue:false,deliver:false});
 assert.equal(await db.assistantEvent.count({where:{ruleId:second.id}}),0);
 assert.equal(await db.assistantDelivery.count({where:{userId:user.id,deliveredAt:null}}),1);
 await tickAutomations(db,{now:stamp,enqueue:false,claim:false});
 assert.equal(await db.companionMessage.count({where:{userId:user.id,kind:'proactive'}}),1);
 assert.equal(await db.assistantEvent.count({where:{ruleId:second.id}}),0);
});

test('expired inventory source recovers in the same rule only after every old item is refreshed',async()=>{
 const source=await db.assistantInventory.create({data:{id:randomUUID(),userId:user.id,observedAt:new Date('2026-11-14T00:00:00Z'),items:[{name:'抽纸',remaining:0,threshold:1},{name:'洗手液',remaining:0,threshold:1}]}});
 const rule=await ruleFor();await db.assistantRule.update({where:{id:rule.id},data:{config:{mode:'inventory_check',itemNames:['抽纸','洗手液'],inventoryId:source.id,message:'补货',schedule:{timezone:'UTC',cadence:'monthly',day:1,time:'10:00'}}}});
 try{
  mock.timers.reset();mock.timers.enable({apis:['Date'],now:new Date('2026-11-17T00:00:00Z')});
  await worker('2026-11-17T00:00:00Z');
  for(const [items,stamp] of [[[{name:'抽纸',remaining:5,threshold:1}],'2026-11-17T00:01:00Z'],[[{name:'洗手液',remaining:5,threshold:1}],'2026-11-17T00:02:00Z']]){
   const saved=await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items});assert.equal(saved.data.inventory.id,source.id);
   await db.assistantRule.update({where:{id:rule.id},data:{nextAt:new Date(stamp)}});await worker(stamp);
  }
  const events=await db.assistantEvent.findMany({where:{ruleId:rule.id},orderBy:{occurrence:'asc'}});
  assert.deepEqual(events.map(e=>e.result.delivery),['queued','queued','quiet']);
 }finally{mock.timers.reset();mock.timers.enable({apis:['Date'],now});}
});

test('a browser launch interruption after queue persistence never verifies as started',async()=>{
 await db.user.update({where:{id:user.id},data:{aiCredits:100,email:`queue-${user.id}@example.invalid`}});
 const {startStandaloneBrowserExecution}=await import('../../src/services/autoAutomation.js');
 const {browserCapabilities}=await import('../../src/services/agentHarness/browserCapability.js');
 const operationId=randomUUID();
 await assert.rejects(startStandaloneBrowserExecution({goal:'打开页面查看信息',userId:user.id,prisma:db,operationId,launch:()=>{throw new Error('simulated process interruption');}}));
 const receipt=await browserCapabilities(db)[0].verify({},{actorId:user.id,operationId});
 assert.equal(receipt.status,'queued');assert.equal(receipt.executionStatus,'pending');
 const {presentOutcome}=await import('../../src/services/generalAssistant.js');
 assert.ok(presentOutcome({status:'completed',receipt}).includes('尚未核实启动'));
 assert.equal(await db.taskExecution.count({where:{userId:user.id}}),1);
});

test('an interrupted buddy call is not retried with uncertain upstream cost or business effects',async()=>{
 await db.userPreference.create({data:{userId:user.id,metadata:{_extraFields:{buddy_profiles:{reading:{status:'active'}}}}}});
 const body={content:'继续刚才的读书对话',buddy_id:'reading',request_id:randomUUID()};
 const {stableHash}=await import('../../src/services/assistantReplay.js');
 await db.assistantRequest.create({data:{id:stableHash([user.id,body.request_id]),userId:user.id,payloadHash:stableHash(['POST',sendPath,body]),leaseUntil:new Date('2020-01-01'),outcome:{kind:'buddy_started'}}});
 const replay=await post(sendPath,body);
 assert.equal(replay.status,409);assert.equal(replay.data.error,'UPSTREAM_RESULT_UNKNOWN');assert.equal(calls.length,0);
 assert.equal(await db.task.count({where:{userId:user.id}}),0);
});

test('a stock rule retains its confirmed item scope and stale items cannot hide a fresh shortage',async()=>{
 const source=await db.assistantInventory.create({data:{id:randomUUID(),userId:user.id,observedAt:now,items:[{name:'牙膏',remaining:0,threshold:1,observedAt:'2026-11-17T00:00:00Z'},{name:'洗衣液',remaining:0,threshold:1,observedAt:'2026-11-14T00:00:00Z'},{name:'洗手液',remaining:0,threshold:1,observedAt:'2026-11-14T00:00:00Z'}]}});
 const rule=await ruleFor();await db.assistantRule.update({where:{id:rule.id},data:{config:{mode:'inventory_check',inventoryId:source.id,itemNames:['牙膏','洗衣液'],message:'补货检查',schedule:{timezone:'UTC',cadence:'monthly',day:1,time:'10:00'}}}});
 await worker('2026-11-17T00:00:00Z');
 const message=await db.companionMessage.findFirst({where:{userId:user.id,kind:'proactive'}});
 assert.ok(message.content.includes('牙膏（记录库存 0）'));assert.ok(message.content.includes('过期或缺失（洗衣液）'));
 assert.ok(!message.content.includes('洗手液'));
});

test('a collaborative member can preview record changes but revocation blocks confirmation',async()=>{
 const parent=await db.task.create({data:{userId:other.id,title:'共享计划'}});
 const child=await db.task.create({data:{userId:other.id,title:'共享日期记录',parentTaskId:parent.id}});
 const member=await db.taskMember.create({data:{taskId:parent.id,userId:user.id}});
 answers.push({data:{type:'call',tool:'find_records',args:{kind:'task',query:'共享日期记录'}}});
 answers.push({data:({observations})=>({type:'propose',tool:'update_record',args:{kind:'task',id:child.id,version:observations[0].result.data[0].version,changes:{reminderAt:'2026-11-18T10:00:00Z',priority:'high'}},evidenceIds:['obs-1']})});
 const first=await main('将共享日期记录改到18日10点并设为高优先级'),w=first.data.workflow;
 assert.equal(w.status,'awaiting_confirmation');assert.ok(w.proposal.preview.summary.includes('2026-11-18T10:00:00Z'));
 await db.taskMember.delete({where:{id:member.id}});
 const denied=await main('确认',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}});
 assert.equal(denied.data.workflow.code,'forbidden');assert.equal((await db.task.findUnique({where:{id:child.id}})).reminderTime,null);
});

for(const mode of ['model','fallback'])test(`legacy browser ${mode} branch reports a queued execution after rollout is disabled`,async()=>{
 process.env.GENERAL_ASSISTANT_ENABLED='0';
 await db.user.update({where:{id:user.id},data:{email:`legacy-${user.id}@example.invalid`,aiCredits:100}});
 // Stop at the existing executor's first read: preserve a real queued row,
 // while this message-contract test cannot launch an external browser.
 const savedFindFirst=db.taskExecution.findFirst;db.taskExecution.findFirst=async()=>null;
 try{
  answers.push(mode==='model'?{data:{reply:'帮你打开网页',agent_goal:'打开 https://example.invalid 查最新信息',extracted:null}}:{status:503});
  const result=await main('现在打开 https://example.invalid 网页查询最新信息');
  assert.ok(result.data.agent?.executionId);assert.equal(result.data.agent.status,'queued');
  assert.ok(result.data.reply.content.includes('已排队'));assert.ok(!result.data.reply.content.includes('undefined'));
  assert.equal(await db.taskExecution.count({where:{userId:user.id}}),1);
 }finally{db.taskExecution.findFirst=savedFindFirst;process.env.GENERAL_ASSISTANT_ENABLED='1';}
});

test('new content requests still deliver a full framework after capability rollout rollback',async()=>{
 process.env.GENERAL_ASSISTANT_ENABLED='0';
 try{
  answers.push({data:{reply:'补货框架',artifact:table,agent_goal:null,extracted:null}});
  const result=await main(original);
  assert.deepEqual(gradeReplenishment(result.data),[]);assert.equal(result.data.extracted,null);
  assert.equal(await db.task.count({where:{userId:user.id}}),0);assert.equal(await db.taskExecution.count({where:{userId:user.id}}),0);
 }finally{process.env.GENERAL_ASSISTANT_ENABLED='1';}
});

test('schedule repair usage includes the failed draft and successful repair independently',async()=>{
 const reports=[];
 const {planCommitmentWithKimi}=await import('../../src/services/planCommitment.js');
 let attempts=0;
 const plan=await planCommitmentWithKimi({goal:'词汇复习',horizonDays:7,dailyMinutes:20,now,constraints:{startDate:'2026-11-16',horizonDays:7,sessionsPerWeek:3,sessionMinutes:20,checkWindows:true,timezone:'Asia/Shanghai'},onModelUsage:report=>reports.push(report),invoke:async()=>{
  attempts++;return {model:'synthetic-model',usage:{prompt_tokens:10,completion_tokens:attempts,total_tokens:10+attempts},data:{parent:{title:'复习'},patterns:[{session_type:'session',applies_to:attempts===1?'周一':'周一,周三,周六',start_time:'10:00',duration_minutes:20,title:'词汇',description:'20个词'}]}};
 }});
 assert.equal(attempts,2);assert.equal(reports.length,2);assert.equal(plan.usage.prompt_tokens,20);assert.equal(plan.usage.completion_tokens,3);assert.equal(plan.usage.total_tokens,23);
});

test('diagnostic metadata is copied from authenticated request context and excludes private text from logs',async()=>{
 answers.push({data:{type:'ask',question:'私密问题正文',reasonCode:'MISSING_CAPABILITY_INPUT',field:'daily_minutes',blockingAction:'schedule_draft',contract:{goal:'私密目标',deliverables:[{kind:'schedule',description:'私密日程'}],requirements:[{description:'私密偏好',strength:'hard',source:'current_user'}]}}});
 const result=await main('私密请求正文'),w=result.data.workflow;
 assert.equal(w.diagnostics.requestId,result.requestId);assert.equal(w.clarification.field,'daily_minutes');
 const {summarizeAssistantRun}=await import('../../src/services/assistantDiagnostics.js');
 const summary=JSON.stringify(summarizeAssistantRun(w));assert.ok(!summary.includes('私密'));
 assert.ok(summary.includes('MISSING_CAPABILITY_INPUT'));assert.ok(summary.includes('current_user'));
});

test('grounded mixed tables bind protected cells to real inventory and persist editable deliverables',async()=>{
 await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:2,threshold:3}]});
 answers.push({data:{type:'call',tool:'find_inventory_items',args:{names:['抽纸']}}});
 answers.push({data:({observations})=>{
  const row=observations[0].result.data[0];
  return {type:'finish',kind:'grounded',reply:'库存表',facts:[{id:row.id,name:row.name,remaining:row.remaining}],evidenceIds:['obs-1'],groundedView:{kind:'table',title:'录入库存与采购模板',columns:[{role:'source',key:'name',label:'物品',field:'name'},{role:'source',key:'remaining',label:'记录库存',field:'remaining'},{role:'input',key:'platform',label:'平台'}],rows:[{factId:row.id,suggestions:{}}]},contract:{goal:'库存表',deliverables:[{kind:'content',description:'可编辑表'},{kind:'account',description:'录入库存'}]}};
 }});
 const result=await main('根据我录入的库存做可编辑表格，平台留空'),w=result.data.workflow;
 assert.equal(w.status,'completed');assert.deepEqual(w.artifact.rows,[['抽纸','2','']]);
 const saved=await db.assistantArtifact.findUnique({where:{id:w.artifactId}});assert.deepEqual(saved.data.rows,w.artifact.rows);
 assert.ok(result.data.reply.content.includes('| 抽纸 | 2 |  |'));
 const forged=await post(`/api/assistant-workflows/${w.taskId}/artifact`,{request_id:randomUUID(),expected_revision:w.revision,artifact_id:w.artifactId,edits:[{row:0,column:1,value:'999'}]},user,'PATCH');assert.equal(forged.status,400);assert.equal((await db.assistantArtifact.findUnique({where:{id:w.artifactId}})).data.rows[0][1],'2');
});

test('read facts cannot complete a contract that still requires a business operation',async()=>{
 const record=await db.task.create({data:{userId:user.id,title:'尚未完成的目标'}});
 answers.push({data:{type:'call',tool:'find_tasks',args:{id:record.id}}});
 answers.push({data:({observations})=>({type:'finish',kind:'grounded',reply:'已经处理',facts:[{id:record.id,title:observations[0].result.data[0].title}],evidenceIds:['obs-1'],contract:{goal:'完成此约定',deliverables:[{kind:'operation',description:'将其标记完成'}]}})});
 const result=await main('将这条约定标记完成');assert.equal(result.data.workflow.status,'blocked');assert.equal(result.data.workflow.code,'MISSING_OPERATION');
 assert.equal((await db.task.findUnique({where:{id:record.id}})).status,'TODO');
});

test('continuation retains the exact verified rule receipt among duplicate titles',async()=>{
 const first=await ruleFor();
 answers.push({data:{type:'call',tool:'automation_options',args:{}}});
 answers.push({data:{type:'propose',tool:'configure_rule',args:{title:first.title,enabled:true,config:{mode:'reminder',message:'第二条',schedule:{timezone:'UTC',cadence:'weekly',weekday:2,time:'09:00'}}},evidenceIds:['obs-1']}});
 const planned=await main('另建一条同名提醒'),w=planned.data.workflow;
 const created=await main('确认创建',{task_id:w.taskId,confirmation:{id:w.proposal.id,version:w.proposal.version}}),secondId=created.data.workflow.receipt.rule.id;
 answers.push({data:({continuation})=>{assert.equal(continuation.lastVerifiedResult.receipt.rule.id,secondId);assert.equal(continuation.verifiedReceipts.at(-1).receipt.rule.id,secondId);return {type:'call',tool:'automation_options',args:{}};}});
 answers.push({data:({observations})=>{const target=observations[0].result.data.find(item=>item.id===secondId);return {type:'propose',tool:'configure_rule',args:{id:secondId,version:target.version,title:target.title,enabled:false,config:target.config},evidenceIds:['obs-1']};}});
 const pause=await main('暂停刚才那条',{task_id:w.taskId,expected_revision:created.data.workflow.revision}),p=pause.data.workflow;
 assert.equal(p.status,'awaiting_confirmation');assert.equal(p.proposal.actions[0].args.id,secondId);
 const paused=await main('确认暂停',{task_id:w.taskId,confirmation:{id:p.proposal.id,version:p.proposal.version}});
 assert.equal(paused.data.workflow.status,'completed');assert.equal((await db.assistantRule.findUnique({where:{id:first.id}})).enabled,true);assert.equal((await db.assistantRule.findUnique({where:{id:secondId}})).enabled,false);
});

test('a legacy invalid rule is isolated while another account event and existing outbox complete',async()=>{
 const {tickAutomations}=await import('../../src/services/assistantAutomation/worker.js'),stamp=new Date('2026-11-17T00:00:00Z');
 const already=await ruleFor(other);await tickAutomations(db,{now:stamp,deliver:false});
 const old=await ruleFor();await db.assistantRule.update({where:{id:old.id},data:{nextAt:new Date('2026-12-01T00:00:00Z'),config:{mode:'inventory_check',inventoryId:randomUUID(),message:'旧库存',schedule:{timezone:'UTC',cadence:'monthly',day:1,time:'10:00'}}}});
 const oldEvent=await db.assistantEvent.create({data:{id:randomUUID(),userId:user.id,ruleId:old.id,ruleVersion:old.version,occurrence:now}});
 const healthy=await ruleFor(other);
 await tickAutomations(db,{now:stamp});
 const parked=await db.assistantEvent.findUnique({where:{id:oldEvent.id}});assert.equal(parked.status,'blocked');assert.equal(parked.result.code,'RULE_RECONFIRM_REQUIRED');
 assert.equal((await db.assistantRule.findUnique({where:{id:old.id}})).enabled,false);
 assert.equal((await db.assistantEvent.findFirst({where:{ruleId:healthy.id}})).status,'completed');
 const priorEvent=await db.assistantEvent.findFirst({where:{ruleId:already.id}});assert.ok((await db.assistantDelivery.findFirst({where:{eventId:priorEvent.id}})).deliveredAt);
 assert.ok((await db.companionMessage.findFirst({where:{userId:user.id,kind:'proactive'}})).content.includes('需要重新确认'));
});

test('grounded edits preserve the old table identity and every unrequested cell',async()=>{
 await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:0,threshold:3},{name:'洗衣液',remaining:8,threshold:2}]});
 answers.push({data:{type:'call',tool:'find_inventory_items',args:{}}});
 answers.push({data:({observations})=>{const facts=observations[0].result.data.map(({id,name,remaining})=>({id,name,remaining}));return {type:'finish',kind:'grounded',reply:'来源采购表',facts,evidenceIds:['obs-1'],groundedView:{kind:'table',title:'采购表',columns:[{role:'source',key:'name',label:'物品',field:'name'},{role:'source',key:'remaining',label:'记录库存',field:'remaining'},{role:'input',key:'platform',label:'平台'}],rows:facts.map(f=>({factId:f.id,suggestions:{}}))}};}});
 const first=await main('生成有来源采购表'),w=first.data.workflow;
 const filled=await post(`/api/assistant-workflows/${w.taskId}/artifact`,{request_id:randomUUID(),expected_revision:w.revision,artifact_id:w.artifactId,edits:[{row:0,column:2,value:'用户平台A'},{row:1,column:2,value:'用户平台B'}]},user,'PATCH'),a=filled.data.workflow;
 const before=structuredClone(a.artifact);
 await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:2,threshold:3}]});
 function decision(replace){
  answers.push({data:{type:'call',tool:'find_inventory_items',args:{names:['抽纸']}}});
  answers.push({data:({observations})=>{const item=observations[0].result.data[0];return {type:'finish',kind:'grounded',reply:'校正余量',disposition:'edit',facts:[{id:item.id,remaining:item.remaining}],evidenceIds:['obs-1'],factPatches:[{factId:item.id,field:'remaining'}],...(replace?{artifact:{...before,rows:[['抽纸','2','']]}}:{})};}});
 }
 decision(true);const rejected=await main('只校正抽纸数量',{task_id:a.taskId,expected_revision:a.revision});assert.equal(rejected.data.workflow.code,'PATCH_REQUIRED');
 assert.deepEqual((await db.assistantArtifact.findUnique({where:{id:a.artifactId}})).data.rows,before.rows);
 decision(false);const updated=await main('只改数量，保留平台和其他行',{task_id:a.taskId,artifact_id:a.artifactId,expected_revision:rejected.data.workflow.revision});
 assert.equal(updated.data.workflow.status,'completed');assert.equal(updated.data.workflow.artifactId,a.artifactId);
 const saved=await db.assistantArtifact.findUnique({where:{id:a.artifactId}});assert.deepEqual(saved.data.rows,[['抽纸','2','用户平台A'],['洗衣液','8','用户平台B']]);
});

test('legacy completed workflow results migrate their verified receipt before continuation',async()=>{
 const first=await ruleFor(),second=await ruleFor();
 const task=await db.harnessTask.create({data:{id:randomUUID(),userId:user.id,data:{request:'创建同名提醒',status:'completed',result:{status:'completed',operationId:'legacy-op',receipt:{operationId:'legacy-op',rule:second}}}}});
 answers.push({data:({continuation})=>{assert.equal(continuation.lastVerifiedResult.receipt.rule.id,second.id);assert.equal(continuation.verifiedReceipts[0].receipt.rule.id,second.id);return {type:'call',tool:'automation_options',args:{}};}});
 answers.push({data:({observations})=>{const target=observations[0].result.data.find(row=>row.id===second.id);return {type:'propose',tool:'configure_rule',args:{id:target.id,version:target.version,title:target.title,config:target.config,enabled:false},evidenceIds:['obs-1']};}});
 const paused=await main('暂停刚才那条',{task_id:task.id,expected_revision:task.revision}),p=paused.data.workflow;
 assert.equal(p.status,'awaiting_confirmation');assert.equal(p.proposal.actions[0].args.id,second.id);
 const stored=await db.harnessTask.findUnique({where:{id:task.id}});assert.equal(stored.data.lastVerifiedResult.receipt.rule.id,second.id);
 assert.equal((await db.assistantRule.findUnique({where:{id:first.id}})).enabled,true);
});

test('invalid-rule warnings respect delivery shutdown and drain only once on restart',async()=>{
 const {tickAutomations}=await import('../../src/services/assistantAutomation/worker.js'),stamp=new Date('2026-11-17T00:00:00Z');
 const rule=await ruleFor();await db.assistantRule.update({where:{id:rule.id},data:{config:{mode:'inventory_check',inventoryId:randomUUID(),message:'旧配置',schedule:{timezone:'UTC',cadence:'daily',time:'10:00'}}}});
 await tickAutomations(db,{now:stamp,claim:false,deliver:false});
 assert.equal((await db.assistantRule.findUnique({where:{id:rule.id}})).enabled,false);
 assert.equal(await db.companionMessage.count({where:{userId:user.id,kind:'proactive'}}),0);
 assert.equal(await db.assistantDelivery.count({where:{userId:user.id,deliveredAt:null}}),1);
 for(let i=0;i<2;i++)await tickAutomations(db,{now:stamp,enqueue:false,claim:false});
 assert.equal(await db.companionMessage.count({where:{userId:user.id,kind:'proactive'}}),1);
});

test('a sourced document refreshes in the same persisted artifact with other content preserved',async()=>{
 await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:2,threshold:3}]});
 answers.push({data:{type:'call',tool:'find_inventory_items',args:{names:['抽纸']}}});
 answers.push({data:({observations})=>{const {id,name,remaining}=observations[0].result.data[0];return {type:'finish',kind:'grounded',reply:'来源文档',facts:[{id,name,remaining}],evidenceIds:['obs-1'],groundedView:{kind:'document',title:'库存建议',columns:[{role:'source',key:'name',label:'物品',field:'name'},{role:'source',key:'remaining',label:'录入库存',field:'remaining'},{role:'suggestion',key:'frequency',label:'检查频率'},{role:'input',key:'platform',label:'平台'}],rows:[{factId:id,suggestions:{frequency:'建议每月检查，按用量调整'}}]}};}});
 const first=await main('给我来源文档和检查建议'),a=first.data.workflow;
 assert.equal(a.status,'completed');assert.ok(a.artifact.sourceTable);
 answers.push({data:{type:'finish',kind:'content',reply:'只改标题',disposition:'edit',artifact:{kind:'document',title:'改名后的报告',body:'抽纸录入库存999'}}});
 const overwrite=await main('改报告标题但保留数据',{task_id:a.taskId,artifact_id:a.artifactId,expected_revision:a.revision});
 assert.equal(overwrite.data.workflow.code,'SOURCE_EDIT_REQUIRED');
 const preserved=await db.assistantArtifact.findUnique({where:{id:a.artifactId}});assert.equal(preserved.data.sourceTable.rows[0][1],'2');assert.deepEqual(preserved.data.provenance,a.artifact.provenance);
 await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:5,threshold:3}]});
 answers.push({data:{type:'call',tool:'find_inventory_items',args:{names:['抽纸']}}});
 answers.push({data:({observations})=>{const {id,remaining}=observations[0].result.data[0];return {type:'finish',kind:'grounded',reply:'刷新记录',facts:[{id,remaining}],evidenceIds:['obs-1'],factPatches:[{factId:id,field:'remaining'}]};}});
 const refreshed=await main('刷新文档中的已录入数量',{task_id:a.taskId,artifact_id:a.artifactId,expected_revision:overwrite.data.workflow.revision}),b=refreshed.data.workflow;
 assert.equal(b.status,'completed');assert.equal(b.artifactId,a.artifactId);assert.equal(b.artifactVersion,a.artifactVersion+1);
 const stored=await db.assistantArtifact.findUnique({where:{id:a.artifactId}});
 assert.ok(stored.data.body.includes('| 抽纸 | 5 | 建议每月检查'));assert.equal(stored.data.sourceTable.rows[0][3],'');assert.equal(stored.data.title,a.artifact.title);
});

test('preview-only contract creates no confirmable proposal even when model tries to enable',async()=>{
 answers.push({data:{type:'call',tool:'automation_options',args:{}}});
 answers.push({data:{type:'propose',tool:'configure_rule',artifact:table,args:{title:'仅预览',enabled:true,config:{mode:'reminder',message:'盘点',schedule:{timezone:'UTC',cadence:'monthly',day:1,time:'10:00'}}},evidenceIds:['obs-1'],contract:{goal:'仅预览',deliverables:[{kind:'content',description:'清单'},{kind:'automation',description:'仅预览，不保存',stage:'preview'}]}}});
 const response=await main('只预览，不保存、不启用');const w=response.data.workflow;
 assert.equal(w.status,'completed');assert.equal(w.proposal,undefined);assert.ok(response.data.reply.content.includes('仅预览'));assert.deepEqual(w.artifact.rows,table.rows);
 assert.equal(await db.assistantRule.count({where:{userId:user.id}}),0);assert.equal(await db.assistantOperation.count({where:{userId:user.id}}),0);
 const saved=await db.harnessTask.findUnique({where:{id:w.taskId}});assert.equal(saved.data.proposal,undefined);
 const attempted=await main('确认',{task_id:w.taskId,confirmation:{id:w.taskId,version:1}});assert.equal(attempted.status,409);assert.equal(await db.assistantRule.count({where:{userId:user.id}}),0);
});
test('rejected replacement cannot leak into reply or persist as a new source artifact',async()=>{
 await post('/api/assistant-workflows/inventory/entries',{request_id:randomUUID(),items:[{name:'抽纸',remaining:2,threshold:3}]});
 answers.push({data:{type:'call',tool:'find_inventory_items',args:{}}});
 answers.push({data:({observations})=>{const facts=observations[0].result.data.map(({id,name,remaining})=>({id,name,remaining}));return {type:'finish',kind:'grounded',reply:'库存表',facts,evidenceIds:['obs-1'],groundedView:{kind:'document',title:'库存',columns:[{role:'source',key:'name',label:'物品',field:'name'},{role:'source',key:'remaining',label:'记录库存',field:'remaining'}],rows:facts.map(f=>({factId:f.id,suggestions:{}}))}};}});
 const first=await main('生成来源文档'),w=first.data.workflow;assert.equal(w.status,'completed');
 const before=await db.assistantArtifact.findUnique({where:{id:w.artifactId}});
 answers.push({data:{type:'finish',kind:'content',disposition:'edit',reply:'新标题',artifact:{kind:'document',title:'新标题',body:'抽纸999'}}});
 const rejected=await main('只改标题',{task_id:w.taskId,expected_revision:w.revision});assert.equal(rejected.data.workflow.code,'SOURCE_EDIT_REQUIRED');assert.equal(rejected.data.workflow.artifact,undefined);assert.ok(!rejected.data.reply.content.includes('999'));
 assert.equal(rejected.data.workflow.artifacts.length,1);assert.deepEqual((await db.assistantArtifact.findUnique({where:{id:w.artifactId}})).data,before.data);
});
test('transport retry and JSON correction run through HTTP with physical accounting',async()=>{
 answers.push({timeout:true},{raw:'malformed JSON'},{data:{type:'finish',kind:'content',reply:'通用建议：按实际用量调整。'}});
 const response=await main('给出通用建议');const w=response.data.workflow;
 assert.equal(w.status,'completed');assert.equal(response.data.ai.attempts.length,3);assert.equal(w.usage.physicalAttempts,3);assert.equal(w.usage.transportRetries,1);assert.equal(w.usage.logicalCalls,2);assert.equal(w.usage.missingUsage,true);assert.equal(w.trace.filter(t=>t.type==='repair').length,1);
});
test('unread account content never appears in HTTP reply or stored artifacts',async()=>{
 const decision={type:'finish',kind:'content',partial:true,question:'请补充来源',reply:'库存',artifact:{kind:'table',title:'库存',columns:['物品','实际余量'],rows:[['纸巾','999']]},contract:{goal:'查询实际库存',deliverables:[{kind:'account',description:'实际库存'}]}};
 answers.push({data:decision},{data:decision});const r=await main('查我实际库存');assert.equal(r.data.workflow.status,'blocked');assert.equal(r.data.workflow.artifact,undefined);assert.ok(!r.data.reply.content.includes('999'));
 const stored=await db.harnessTask.findUnique({where:{id:r.data.workflow.taskId}});assert.equal(stored.data.artifact,undefined);assert.equal(await db.assistantArtifact.count({where:{userId:user.id}}),0);
});
test('public entry rejects a model write with no current contract',async()=>{
 answers.push({omitContract:true,data:{type:'propose',tool:'start_browser',args:{goal:'unrequested'}}});const r=await main('给我说明，不办理网页事项');assert.equal(r.data.workflow.code,'MISSING_ACTION_CONTRACT');assert.equal(r.data.workflow.proposal,undefined);assert.equal(await db.taskExecution.count({where:{userId:user.id}}),0);
});
test('large editable table reaches the model without duplicating cells in coordinate hints',async()=>{
 const {createAssistantDecider}=await import('../../src/services/agentHarness/readHarnessDecider.js');let called=false;
 const table={kind:'table',title:'长表',columns:['备注'],rows:Array.from({length:150},(_,i)=>[String(i).padStart(3,'0')+'字'.repeat(797)])};
 const decide=createAssistantDecider({invoke:async options=>{called=true;assert.ok(options.prompt.length<200000);const wire=JSON.parse(options.prompt);assert.equal(wire.editCoordinates.rowIndices[0],0);assert.equal(wire.editCoordinates.rows,undefined);assert.deepEqual(wire.continuation.artifact.rows,table.rows);return {data:{type:'finish',kind:'content',reply:'更新',edits:[{row:0,column:0,value:'新值'}]},usage:null,model:'synthetic'};}});
 const result=await decide({input:'只修改第一行备注',continuation:{artifact:table},capabilities:[],observations:[]});assert.equal(called,true);assert.equal(result.edits[0].row,0);
});

test('an explicit historical edit stays with its workflow during a pending buddy session', async () => {
  finish();
  const { data: { workflow } } = await main(original);
  await db.companionMessage.create({data: {
    userId: user.id, role: 'assistant', kind: 'chat', content: '继续学习吗？',
    createdAt: new Date("2099-01-01T00:00:00Z"),
    meta: { buddy_session: { kind: 'practice', buddy_id: 'study' } },
  }});
  answers.push({data: {type: 'finish', kind: 'content', reply: '已更新草稿', edits: [{row: 0, column: 2, value: '用户品牌'}]}});
  const edit = await main('把第一行品牌改为用户品牌', {task_id: workflow.taskId, expected_revision: workflow.revision});
  assert.equal(edit.data.workflow?.artifact?.rows[0][2], '用户品牌');
  assert.equal(edit.data.workflow.taskId, workflow.taskId);
});
