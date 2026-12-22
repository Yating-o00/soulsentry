import {logAssistantRun} from '../services/assistantDiagnostics.js';
import { readAttachmentText } from "../services/readAttachment.js";
import { withAssistantReplay, requestTaskId, assertRequestLease } from "../services/assistantReplay.js";
import { assistantEnabled, createGeneralAssistant, presentOutcome } from "../services/generalAssistant.js";
// 小助手陪伴对话路由：历史持久化在 CompanionMessage，重进/换端可续聊
// POST /messages 发送：用户消息落库 → 复用心流对话引擎（意图理解/提案）→ 助手回复落库
// 巡检产生的主动消息（kind=proactive）也在这条时间线上，未读数驱动小程序入口角标
import { Router } from "express";
import { aiRequestContext, aiTrace, getAiContext } from "../lib/aiContext.js";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { runFlowChat } from "../services/flowChat.js";
import { moveProposalWeekday } from "../services/planCommitment.js";
import { resolvePlanningRequest } from "../services/taskHarness.js";
import { checkSchedule } from "../services/scheduleCapability.js";
import { extractActions, executeActions } from "../services/assistantActions.js";
import { retrievePersonalMemories, searchMemoryTranscript } from "../services/personalMemory.js";
import { createMemory, ownedMemoryProposal, recallableMessageScope } from "../services/memoryStore.js";
import { enqueueMemoryMessage } from "../services/memoryWorker.js";
import { buildMemoryTopicSummary, loadMemoryContext, loadRememberedCommitments, RECENT_CHAT_WINDOW } from "../services/memoryContext.js";
import { createTaskHarnessDecider } from "../services/agentHarness/readHarnessDecider.js";
import { createTaskWorkflow } from "../services/agentHarness/runTaskWorkflow.js";
import { ownedTaskCapabilities } from "../services/agentHarness/taskCapabilities.js";
import { createTaskWorkflowStore } from "../services/agentHarness/taskWorkflowStore.js";
import { resolveCompanionBuddyId, runBuddyChatFromCompanion } from "./buddies.js";
import { buildCompanionCapabilityCatalogForUser } from "../services/companionBuddyCapabilities.js";
import { admitConversationLatency, markConversationLatency, timeLatencyStage, withConversationLatency } from "../services/conversationLatency.js";

export const companionRouter = Router();

companionRouter.use(requireAuth);
// GET /api/companion/capabilities —— 进行中搭子及主对话可直接调用的能力清单
companionRouter.get("/capabilities", async (req, res) => {
  const buddies = await buildCompanionCapabilityCatalogForUser(req.user.id);
  return res.json({ buddies });
});

companionRouter.get("/ai-options", (_req, res) => res.json({
  enabled: process.env.CHAT_AI_EXPERIMENT_ENABLED === "1",
  defaultProvider: process.env.CHAT_AI_PROVIDER?.trim() || "kimi",
  deepseekAvailable: Boolean(process.env.DEEPSEEK_API_KEY?.trim()),
}));

const workflow = createTaskWorkflow({ store: createTaskWorkflowStore(prisma), capabilities: ownedTaskCapabilities(prisma), decide: createTaskHarnessDecider() });
const taskId = z.string().uuid();
const workflowText = z.string().trim().min(1).max(3000);
const workflowInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("message"), text: workflowText }).strict(),
  z.object({ type: z.literal("reply"), taskId, text: workflowText }).strict(),
  z.object({ type: z.literal("confirm"), taskId, proposal: z.object({ id: taskId, version: z.number().int().positive() }).strict() }).strict(),
]);

companionRouter.post("/harness", withConversationLatency(async (req, res) => {
  const request = workflowInput.safeParse(req.body);
  if (!request.success) return res.status(400).json({ error: "INVALID_INPUT", details: request.error.flatten() });
  admitConversationLatency("task_harness", request.data.type, getAiContext()?.requestId);
  const outcome = await workflow({ ...request.data, actorId: req.user.id });
  const result = {
    awaiting_input: "clarification", awaiting_confirmation: "proposal", blocked: "blocked", unverified: "unverified",
    completed: request.data.type === "confirm" ? "confirmed" : "reply",
  }[outcome.status];
  markConversationLatency({ outcome: outcome.code === "RUN_TIMEOUT" ? "timeout" : result ?? "error" });
  const status = outcome.code === "forbidden" ? 404
    : ["stale_proposal", "precondition_changed", "task_changed"].includes(outcome.code) ? 409 : 200;
  return res.status(status).json(outcome);
}));

const serialize = (m) => ({
  id: m.id,
  role: m.role,
  content: m.content,
  kind: m.kind,
  meta: m.meta ? Object.fromEntries(Object.entries(m.meta).filter(([key]) => key !== "planDraft")) : null,
  read_at: m.readAt,
  created_date: m.createdAt
});

async function persistAssistantResponse(req,userMsg,data,extra={}) {
  if(!req.assistantRequestId)return prisma.companionMessage.create({data});
  return prisma.$transaction(async tx=>{
    await assertRequestLease(tx,{requestKey:req.assistantRequestId,requestLeaseToken:req.assistantLeaseToken});
    const assistant=await tx.companionMessage.upsert({where:{id:`request:${req.assistantRequestId}:assistant`},create:{id:`request:${req.assistantRequestId}:assistant`,...data},update:{}});
    const body={message:serialize(userMsg),reply:serialize(assistant),...extra};
    await tx.assistantRequest.update({where:{id:req.assistantRequestId},data:{response:JSON.parse(JSON.stringify(body)),statusCode:extra.workflow?.code==="forbidden"?404:["task_changed","stale_proposal","precondition_changed"].includes(extra.workflow?.code)?409:200}});
    return assistant;
  });
}

// GET /api/companion/messages?limit=100 — 全量时间线（时间正序，客户端分页从后往前取）
companionRouter.get("/messages", async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const rows = await prisma.companionMessage.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: "desc" },
    take: limit
  });
  return res.json(rows.reverse().map(serialize));
});

// GET /api/companion/unread — 助手消息未读数（入口角标）
companionRouter.get("/unread", async (req, res) => {
  const count = await prisma.companionMessage.count({
    where: { userId: req.user.id, role: "assistant", readAt: null }
  });
  return res.json({ count });
});

// POST /api/companion/read — 进入聊天页即全部已读
companionRouter.post("/read", async (req, res) => {
  await prisma.companionMessage.updateMany({
    where: { userId: req.user.id, role: "assistant", readAt: null },
    data: { readAt: new Date() }
  });
  return res.json({ ok: true });
});

const sendSchema = z.object({
  content: z.string().min(1).max(100000).optional(),
  request_id: z.string().uuid().optional(),
  task_id: z.string().uuid().optional(),
  artifact_id:z.string().uuid().optional(),
  expected_revision: z.number().int().nonnegative().optional(),
  confirmation: z.object({ id:z.string().uuid(), version:z.number().int().positive() }).strict().optional(),
  last_extracted: z.any().optional().nullable(),
  // 主聊天框 @搭子：图片/文件随消息上传；buddy_id 是明确的 @ 选择
  attachments: z.array(z.object({
    url: z.string().trim().min(1).max(500),
    name: z.string().trim().max(120).optional(),
    type: z.string().trim().max(80).optional(),
    size: z.number().nonnegative().optional(),
  })).max(3).optional(),
  buddy_id: z.string().trim().max(64).optional(),
  // 提案确认后的回执：客户端已完成落库，追加一条助手话术到时间线（不触发 AI）
  assistant_echo: z.string().min(1).max(1000).optional()
}).refine((d) => d.content || d.assistant_echo, { message: "content 或 assistant_echo 至少提供一个" });

const confirmationStore = createTaskWorkflowStore(prisma);

async function verifyConfirmationOwner(req, res, next) {
  if (!req.body?.confirmation) return next();
  const payload = sendSchema.safeParse(req.body);
  if (!payload.success) return next();

  const { task_id: id, artifact_id: artifactId } = payload.data;
  const task = await confirmationStore.get(id, req.user.id, artifactId);
  if (!task) {
    return res.status(404).json({
      workflow: { status: "blocked", code: "forbidden" },
      businessSuccess: false,
    });
  }
  return next();
}

companionRouter.post("/messages", verifyConfirmationOwner, aiRequestContext, withConversationLatency(withAssistantReplay(prisma, async (req, res) => {
  const payload = sendSchema.safeParse(req.body);
  if (!payload.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: payload.error.flatten() });
  }

  // 回执消息：提案「确认生成」后客户端追加的助手话术
  if (payload.data.assistant_echo && !payload.data.content) {
    const echo = await prisma.$transaction(async tx=>{
      await assertRequestLease(tx,{requestKey:req.assistantRequestId,requestLeaseToken:req.assistantLeaseToken});
      const data={ userId:req.user.id,role:"assistant",content:payload.data.assistant_echo,kind:"chat",meta:{ai:aiTrace("local"),clientEcho:true} };
      const row=req.assistantRequestId ? await tx.companionMessage.upsert({where:{id:`request:${req.assistantRequestId}:assistant`},create:{id:`request:${req.assistantRequestId}:assistant`,...data},update:{}}) : await tx.companionMessage.create({data});
      if(req.assistantRequestId)await tx.assistantRequest.update({where:{id:req.assistantRequestId},data:{response:JSON.parse(JSON.stringify({message:serialize(row)})),statusCode:201}});
      return row;
    });
    return res.status(201).json({ message: serialize(echo) });
  }

  admitConversationLatency("companion", "chat", getAiContext()?.requestId);
  const content = payload.data.content.trim();
  const attachments = Array.isArray(payload.data.attachments) ? payload.data.attachments : [];
  const explicitMemory = payload.data.task_id ? null : content.match(/^(?:请)?(?:帮我)?记住[：:,，\s]*(.+)$/s);
  const memoryText = explicitMemory?.[1].trim().slice(0, 1000);
  if (memoryText) markConversationLatency({ path: "memory_write" });

  // @搭子（或正文直接点名 / 明确的搭子功能诉求）：这条消息交给对应搭子人格处理，主聊天只负责路由和回执
  const recentRows = await timeLatencyStage("context", () => prisma.companionMessage.findMany({
    where: recallableMessageScope(req.user.id),
    orderBy: { createdAt: "desc" },
    take: 30,
  }), "message_history");
  const timeline = recentRows.slice().reverse();
  let routedBuddyId = null;
  let activeBuddySession = null;
  const lastAssistant = [...timeline].reverse().find((m) => m.role === "assistant" && m.kind !== "proactive");
  const pendingSession = lastAssistant?.meta?.buddy_session;
  // 正在进行对话式搭子技能（如自我照见）时，用户的下一条回复默认继续当前练习；
  // 只有明确 @ 了其他搭子才切走。
  if (!payload.data.task_id && !memoryText && !payload.data.buddy_id && pendingSession?.kind && pendingSession.buddy_id) {
    routedBuddyId = pendingSession.buddy_id;
    activeBuddySession = pendingSession;
  } else if (!payload.data.task_id && !memoryText) {
    routedBuddyId = await timeLatencyStage("context", () => resolveCompanionBuddyId(req.user.id, content, payload.data.buddy_id, attachments), "buddy_routing");
  }
  if (routedBuddyId) {
    if(req.assistantReplayOutcome?.kind==='buddy_started')return res.status(409).json({error:'UPSTREAM_RESULT_UNKNOWN',message:'上次搭子调用的结果尚未核实，未再次调用或扣费。请检查会话和业务记录后，明确发起新的请求。'});
    if(req.assistantRequestId)await prisma.$transaction(async tx=>{
      await assertRequestLease(tx,{requestKey:req.assistantRequestId,requestLeaseToken:req.assistantLeaseToken});
      await tx.assistantRequest.update({where:{id:req.assistantRequestId},data:{outcome:{kind:'buddy_started'}}});
    });
    markConversationLatency({ path: "buddy" });
    if (!activeBuddySession && pendingSession?.kind) {
      const lastBuddyId = lastAssistant?.meta?.buddy_id || lastAssistant?.meta?.buddy?.id;
      if (pendingSession.buddy_id === routedBuddyId || lastBuddyId === routedBuddyId) {
        activeBuddySession = pendingSession;
      }
    }
    // 同一颗搭子在主聊天里的上一段对话，接着聊不丢上下文
    const buddyHistory = timeline
      .filter((m) => m.meta?.buddy?.id === routedBuddyId || m.meta?.buddy_id === routedBuddyId)
      .slice(-8)
      .map((m) => ({ role: m.role, content: String(m.content || "").slice(0, 500) }));
    const buddyUserData={userId:req.user.id,role:"user",content,kind:"chat",meta:{buddy_id:routedBuddyId,...(attachments.length?{attachments}:{})}};
    const userMsg = await timeLatencyStage("persistence", () => req.assistantRequestId ? prisma.companionMessage.upsert({where:{id:`request:${req.assistantRequestId}:user`},create:{id:`request:${req.assistantRequestId}:user`,...buddyUserData},update:{}}) : prisma.companionMessage.create({data:buddyUserData}), "user_message");
    enqueueMemoryMessage(prisma, userMsg).catch(() => {});
    let result = null;
    try {
      result = await timeLatencyStage("capability", () => runBuddyChatFromCompanion({
        userId: req.user.id,
        buddyId: routedBuddyId,
        text: content,
        attachments,
        history: buddyHistory,
        buddySession: activeBuddySession,
      }), "buddy");
    } catch (error) {
      console.error("[companion] 搭子路由失败:", error?.message || error);
      result = { error: "FAILED", message: "搭子刚才走神了一下，再跟我说一次好吗？" };
    }
    const replyText = String(result?.reply || result?.message || "搭子刚才没接住，再跟我说一次好吗？");
    const assistantMeta = {
      ai: aiTrace(result?.error || result?.degraded ? "fallback" : undefined),
      ...(result?.buddy ? { buddy: result.buddy } : {}),
      ...(result?.capture ? { capture: result.capture } : {}),
      ...(result?.project_task ? { project_task: result.project_task } : {}),
      ...(result?.proposal ? { proposal: result.proposal } : {}),
      ...(result?.task ? { task: result.task } : {}),
      ...(result?.buddy_receipt ? { buddy_receipt: result.buddy_receipt } : {}),
      ...(result?.buddy_updated ? { buddy_updated: result.buddy_updated } : {}),
      ...(Object.prototype.hasOwnProperty.call(result || {}, "buddy_session") ? { buddy_session: result.buddy_session } : {}),
      ...(result?.buddy_capability ? { buddy_capability: result.buddy_capability } : {}),
    };
    // The transaction and the HTTP response must retain the same buddy session and receipts.
    const buddyResponse = {
      extracted: null,
      agent: null,
      actions: null,
      buddy: result?.buddy || null,
      capture: result?.capture || null,
      project_task: result?.project_task || null,
      proposal: result?.proposal || null,
      handoff: result?.handoff || null,
      task: result?.task || null,
      buddy_receipt: result?.buddy_receipt || null,
      buddy_updated: result?.buddy_updated || null,
      buddy_session: Object.prototype.hasOwnProperty.call(result || {}, "buddy_session") ? result.buddy_session : undefined,
      buddy_capability: result?.buddy_capability || null,
    };
    const assistantMsg = await timeLatencyStage("persistence", () => persistAssistantResponse(req, userMsg, {
      userId: req.user.id, role: "assistant", content: replyText, kind: "chat", meta: assistantMeta,
    }, buddyResponse), "assistant_message");
    markConversationLatency({ outcome: result?.responseOutcome ?? (result?.reply && !result?.error ? "reply" : "fallback") });
    return res.json({ message: serialize(userMsg), reply: serialize(assistantMsg), ...buddyResponse });

  }

  const { userMsg, savedReply } = await timeLatencyStage("persistence", () => prisma.$transaction(async (tx) => {
    await assertRequestLease(tx,{requestKey:req.assistantRequestId,requestLeaseToken:req.assistantLeaseToken});
    const feedbackProposal = !memoryText && /(?:因为|由于|我通常|我平常|我更喜欢|我没空|我没法|我不能|对我来说)/.test(content)
      ? await ownedMemoryProposal(tx, req.user.id, payload.data.last_extracted?.memory_proposal_id) : null;
    const userMeta = {
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(feedbackProposal ? { memoryProposalId: feedbackProposal.id } : {}),
    };
    const userData={userId:req.user.id,role:"user",content,kind:"chat",...(Object.keys(userMeta).length ? {meta:userMeta}:{})};
    const userMsg = req.assistantRequestId ? await tx.companionMessage.upsert({where:{id:`request:${req.assistantRequestId}:user`},create:{id:`request:${req.assistantRequestId}:user`,...userData},update:{}}) : await tx.companionMessage.create({data:userData});
    if (feedbackProposal) await tx.memoryTaskSignal.create({
      data: { userId: req.user.id, kind: "stated_reason", evidenceId: userMsg.id, proposalMessageId: feedbackProposal.id },
    });
    await enqueueMemoryMessage(tx, userMsg);
    if (!memoryText) return { userMsg };
    const saved = await createMemory(tx, {
      userId: req.user.id, sourceIds: [userMsg.id], reason: "explicit_chat",
      data: {
        title: memoryText.slice(0, 200), content: memoryText,
        memoryType: /^(?:我)?(?:以后|今后|始终|永远|每次)/.test(memoryText) ? "instruction" : "preference",
      },
    });
    const savedReply = await tx.companionMessage.create({
      data: {
        userId: req.user.id, role: "assistant", content: `好的，我记住了：${memoryText}`, kind: "chat",
        meta: { ai: aiTrace("local"), memoryIds: [saved.id], memorySourceIds: [userMsg.id] },
      },
    });
    if(req.assistantRequestId)await tx.assistantRequest.update({where:{id:req.assistantRequestId},data:{response:JSON.parse(JSON.stringify({message:serialize(userMsg),reply:serialize(savedReply),extracted:null,actions:null})),statusCode:200}});
    return { userMsg, savedReply };
  }), memoryText ? "explicit_memory" : "user_message");
  if (savedReply) return res.json({ message: serialize(userMsg), reply: serialize(savedReply), extracted: null, actions: null });

  // 从持久化时间线取最近上下文，保证跨端/重进后语境连续
  const history = await timeLatencyStage("context", () => prisma.companionMessage.findMany({
    where: recallableMessageScope(req.user.id),
    orderBy: { createdAt: "desc" },
    take: 25
  }), "message_history");
  const messages = history
    .reverse()
    .map((m) => ({ role: m.role, content: m.content }));

  try {
    if ((assistantEnabled(req.user.id) || payload.data.task_id || req.assistantRequestId) && !payload.data.last_extracted?.plan_proposal_id) {
      markConversationLatency({path:"general_assistant"});
      const [retrieved,memoryContext,documents] = await Promise.all([
        retrievePersonalMemories({prisma,userId:req.user.id,query:content,mode:"lexical"}),
        loadMemoryContext(prisma,req.user.id),
        Promise.all(attachments.map(async att=>({name:att.name,text:await readAttachmentText(att)}))),
      ]);
      const preference=await prisma.userPreference.findUnique({where:{userId:req.user.id}});
      const run = createGeneralAssistant({db:prisma,context:{diagnostics:{requestId:getAiContext()?.requestId??req.body?.request_id??null,deploymentId:process.env.DEPLOYMENT_ID??"unknown",commitSha:process.env.COMMIT_SHA??"unknown"},currentTime:new Date().toISOString(),timezone:preference?.timezone??"Asia/Shanghai",requestKey:req.assistantRequestId,requestLeaseToken:req.assistantLeaseToken,actorId:req.user.id,history:messages,documents,memories:{profile:memoryContext.profile,retrieved}}});
      const rawOutcome = req.assistantReplayOutcome ?? await run({actorId:req.user.id,newTaskId:req.assistantRequestId ? requestTaskId(req.assistantRequestId) : undefined,
        type:payload.data.confirmation ? "confirm" : payload.data.task_id ? "reply" : "message",
        text:content,taskId:payload.data.task_id,artifactId:payload.data.artifact_id,expectedRevision:payload.data.expected_revision,proposal:payload.data.confirmation});
      const outcome=rawOutcome;
      logAssistantRun(outcome);
      const agent=["queued","started"].includes(outcome.receipt?.status)?{executionId:outcome.receipt.executionId,status:outcome.receipt.status==="queued"?"queued":"running"}:null;
      const assistantData={userId:req.user.id,role:"assistant",content:presentOutcome(outcome),kind:"chat",meta:{ai:aiTrace(),workflow:outcome}};
      const assistantMsg = await persistAssistantResponse(req,userMsg,assistantData,{workflow:outcome,businessSuccess:["completed","awaiting_input","awaiting_confirmation"].includes(outcome.status),extracted:null,agent,actions:null});
      markConversationLatency({outcome:({awaiting_input:"clarification",completed:"reply",awaiting_confirmation:"proposal",blocked:"blocked",unverified:"unverified"})[outcome.status]??"error"});
      const status=outcome.code === "forbidden" ? 404 : ["task_changed","stale_proposal","precondition_changed"].includes(outcome.code) ? 409 : 200;
      return res.status(status).json({message:serialize(userMsg),reply:serialize(assistantMsg),workflow:outcome,businessSuccess:outcome.status === "completed" || outcome.status === "awaiting_input" || outcome.status === "awaiting_confirmation",extracted:null,agent,actions:null});
    }
    const supplied = payload.data.last_extracted;
    const previousId = supplied?.plan_proposal_id || supplied?.memory_proposal_id;
    const previous = previousId ? await timeLatencyStage("context", () => ownedMemoryProposal(prisma, req.user.id, previousId), "previous_proposal") : null;
    const lastExtracted = previous?.meta.planDraft?.extracted
      ?? (supplied?.plan_proposal_id || (previousId && !previous) ? null : supplied);

    const prior = previous?.meta.planDraft;
    const localMove = prior && moveProposalWeekday(prior.extracted.plan, content);
    // 动作意图优先：「勾掉/改/删现有约定心签」的指令先走动作提取，
    // 避免被对话引擎误当成心签/新约定（用户确认后才真正落库）
    try {
      const actionResult = !localMove && await timeLatencyStage("action_extraction", () => extractActions({ messages, userId: req.user.id }));
      if (actionResult?.actions?.length > 0) {
        markConversationLatency({ path: "action_proposal" });
        const reply = actionResult.reply || "好的，我整理了一下要做的修改，确认后我就动手～";
        const assistantMsg = await timeLatencyStage("persistence", () => prisma.companionMessage.create({
          data: { userId: req.user.id, role: "assistant", content: reply, kind: "chat", meta: { ai: aiTrace(actionResult.reply ? "ai" : "local") } }
        }), "assistant_message");
        markConversationLatency({ outcome: "proposal" });
        return res.json({
          message: serialize(userMsg),
          reply: serialize(assistantMsg),
          extracted: null,
          agent: null,
          actions: actionResult.actions
        });
      }
    } catch (err) {
      console.warn("[companion] 动作提取失败（继续走对话引擎）:", err?.message || err);
    }

    const hybridEnabled = process.env.MEMORY_HYBRID_ENABLED === "1";
    const [retrieved, memoryContext] = await Promise.all([
      timeLatencyStage("memory", () => retrievePersonalMemories({
        prisma, userId: req.user.id, query: content,
        mode: hybridEnabled ? "hybrid" : "lexical",
      }), "relevant_memories"),
      timeLatencyStage("memory", () => loadMemoryContext(prisma, req.user.id), "memory_context"),
    ]);
    const profileIds = new Set(memoryContext.profile.map(({ id }) => id));
    const memories = retrieved.filter(({ id }) => !profileIds.has(id));
    memoryContext.commitments = await timeLatencyStage("memory", () => loadRememberedCommitments(prisma, req.user.id, content), "remembered_commitments");
    if (process.env.MEMORY_TOPIC_SUMMARY_ENABLED === "1") memoryContext.topicSummary = buildMemoryTopicSummary(memories);
    if (hybridEnabled && memories.length < 2) {
      memoryContext.transcript = await timeLatencyStage("memory", () => searchMemoryTranscript({
        prisma, userId: req.user.id, query: content,
        excludeIds: [...history.map(({ id }) => id), ...memoryContext.recap.map(({ sourceId }) => sourceId)],
      }), "transcript_search");
    }
    const startedAt = performance.now();
    const planRun = { signal: AbortSignal.timeout(90000), status: "chat", chatCalls: 0, plannerCalls: 0 };
    let result;
    if (localMove) {
      markConversationLatency({ path: "schedule" });
      planRun.status = localMove.error ? "invalid" : "local_adjustment";
      planRun.constraints = prior.constraints;
      result = localMove.error ? { reply: localMove.error } : {
        extracted: { ...prior.extracted, plan: localMove.plan },
        reply: `已把那天的主要安排调到 ${localMove.clock}，看看新安排～`,
      };
    } else {
      result = await runFlowChat({
        messages, lastExtracted, userId: req.user.id, prisma, memories, memoryContext, planRun, attachments,
      });
    }
    let extracted = result?.extracted || null;
    let replyText = String(result?.reply || "").trim() || "我在听，你继续说～";
    let planDraft;
    if (extracted?.type === "plan" && extracted.plan && extracted.plan.source !== "fallback") {
      markConversationLatency({ path: "schedule" });
      // Fallback adjustment paths must also pass the service's window checks before
      // the assistant reply becomes a confirmable version.
      const constraints = planRun.constraints || resolvePlanningRequest(
        extracted.plan_request ?? {},
        messages.filter(({ role }) => role === "user").map(({ content }) => content),
        [...memoryContext.profile, ...memories],
      ).constraints;
      const { snapshot, errors } = await timeLatencyStage("validation", () => checkSchedule(
        { plan: extracted.plan, constraints }, { db: prisma, actorId: req.user.id },
      ), "schedule_snapshot", ({ errors }) => errors.length === 0);
      if (errors.length || planRun.signal.aborted) {
        extracted = null;
        planRun.status = planRun.signal.aborted ? "timeout" : "invalid";
        planRun.validation = errors.map((error) => error.match(/^([A-Z_]+)：/)?.[1] || "DOMAIN_RULE");
        replyText = errors.length ? `这份计划还不符合要求：${errors.join("；")}。请调整后再试。` : "规划超时，请稍后重试。";
      } else {
        planDraft = { extracted, constraints: snapshot };
        planRun.status = "ready";
      }
    } else if (extracted?.type === "plan") {
      extracted = null;
    }
    const reply = memories.length ? `${replyText}\n\n参考记忆：${memories.map((memory) => memory.title).join("；")}` : replyText;
    const assistantMsg = await timeLatencyStage("persistence", () => prisma.companionMessage.create({
      data: {
        userId: req.user.id, role: "assistant", content: reply, kind: "chat",
        meta: {
          ai: aiTrace(["timeout", "provider_failure", "invalid"].includes(planRun.status) ? "fallback" : planRun.clarificationSource === "fallback" ? "local" : result?.source || (localMove ? "local" : "ai")),
          memoryIds: [...profileIds, ...memories.map(({ id }) => id)],
          memorySourceIds: [...memoryContext.recap.map(({ sourceId }) => sourceId), ...(memoryContext.transcript || []).map(({ id }) => id)],
          recentUserIds: history.slice(-RECENT_CHAT_WINDOW).filter(({ role }) => role === "user").map(({ id }) => id),
          ...(planDraft ? { planProposal: true, planTitle: extracted.plan.parent?.title, planDraft } : {}),
        },
      }
    }), "assistant_message");
    if (result?.agent) markConversationLatency({ path: "browser_agent" });
    const outcome = { timeout: "timeout", provider_failure: "fallback", invalid: "blocked", clarify: "clarification" }[planRun.status];
    markConversationLatency({
      outcome: !extracted && planRun.failureReason === "timeout" ? "timeout" : outcome,
      defaultOutcome: result?.source === "fallback" ? "fallback" : result?.insufficientCredits ? "blocked" : extracted ? "proposal" : "reply",
    });
    if (planRun.status !== "chat" || planRun.plannerCalls) {
      console.info("[planHarness]", JSON.stringify({
        runId: userMsg.id, status: planRun.status, provider: assistantMsg.meta?.ai?.provider || null,
        route: localMove ? "local_adjustment" : "chat",
        chatCalls: planRun.chatCalls, plannerCalls: planRun.plannerCalls,
        repairCount: Math.max(0, planRun.plannerCalls - 1), firstValidation: planRun.firstValidation,
        validation: planRun.validation, durationSource: planRun.constraints?.durationSource,
        clarificationField: planRun.clarificationField, clarificationSource: planRun.clarificationSource,
        memoryId: planRun.constraints?.durationMemoryId, elapsedMs: Math.round(performance.now() - startedAt),
        proposalId: planDraft ? assistantMsg.id : undefined,
      }));
    }
    return res.json({
      message: serialize(userMsg),
      reply: serialize(assistantMsg),
      extracted: planDraft ? { ...extracted, plan_proposal_id: assistantMsg.id, memory_proposal_id: assistantMsg.id } : extracted,
      agent: result?.agent || null,
      actions: null,
      memories: memories.map(({ id, title }) => ({ id, title }))
    });
  } catch (err) {
    if(req.assistantRequestId && err.code === "precondition_changed")throw err;
    console.error("[companion] 对话处理失败:", err?.message || err);
    const fallback = await timeLatencyStage("persistence", () => prisma.companionMessage.create({
      data: { userId: req.user.id, role: "assistant", content: "刚才走神了一下…你再说一遍好吗？", kind: "chat", meta: { ai: aiTrace("fallback") } }
    }), "assistant_message");
    markConversationLatency({ outcome: "fallback" });
    return res.json({ message: serialize(userMsg), reply: serialize(fallback), extracted: null, agent: null });
  }
}, assistantEnabled)));

// POST /api/companion/actions — 用户确认动作提案后执行（服务端校验权限并落库）
const actionsSchema = z.object({
  actions: z.array(z.object({
    id: z.string().max(64).optional(),
    type: z.enum(["complete_task", "reopen_task", "update_task", "update_note"]),
    target_id: z.string().min(1).max(64),
    label: z.string().max(120).optional(),
    changes: z.record(z.any()).optional()
  })).min(1).max(5)
});

companionRouter.post("/actions", async (req, res) => {
  const payload = actionsSchema.safeParse(req.body);
  if (!payload.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: payload.error.flatten() });
  }
  const results = await executeActions({ actions: payload.data.actions, userId: req.user.id });
  return res.json({ results });
});
