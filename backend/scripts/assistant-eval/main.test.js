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
  } finally {
    sqlite.close();
  }

  ({ prisma: db } = await import("../../src/lib/prisma.js"));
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
    const data = typeof next.data === "function" ? next.data(JSON.parse(body.messages[1].content)) : next.data;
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
 answers.push({data:({context})=>{assert.equal(context.history.at(-1).content,'第一条需要记得的上下文XYZ');return {type:'finish',kind:'content',reply:'收到',artifact:{kind:'document',title:'回复',body:'收到XYZ'}};}});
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
