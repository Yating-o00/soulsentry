// 运营 Agent 团队自治运行器：服务端定时检查并自主推进各 Agent 的工作。
// 所有 Agent 仍然只处理公开数据/已授权线索，外部发布与发送保持“准备草稿 + 人工确认”的安全边界。
import {
  analyzeBuddiesWithAgent,
  analyzeFeedbackWithAgent,
  cleanText,
  collectOpsIntel,
  createOpsCampaign,
  extractLeadFeedback,
  generateCopiesWithAgent,
  generateLeadReply,
  generatePlanWithAgent,
  listBuddyInsights,
  listUserFeedbackForOps,
  logAgentRun,
  mergeFeedbackItems,
  newId,
  normalizeAutopilot,
  pushFeedbackDigest,
  readOpsWorkspace,
  resolveOpsOwnerId,
  updateOpsWorkspace,
} from "./opsTeam.js";
import { listOpsBuddies } from "./opsCatalog.js";

const AGENT_ORDER = ["strategist", "intel", "planner", "copywriter", "campaigns", "outreach", "feedback"];
const AGENT_LABELS = {
  strategist: "策略分析",
  intel: "市场情报",
  planner: "投放策划",
  copywriter: "文案策划",
  campaigns: "投放准备",
  outreach: "用户触达",
  feedback: "反馈分析",
};

// 对高成本外部检索和 AI 分析失败后的重试做冷却；其它 Agent 每次周期按“是否有新任务”自然推进。
const AGENT_COOLDOWN_MS = {
  strategist: 6 * 3600 * 1000,
  intel: 6 * 3600 * 1000,
};

const DAY_MS = 24 * 3600 * 1000;

let opsAutopilotRunning = false;
let schedulerInterval = null;
let schedulerBootTimer = null;

function parseTime(value) {
  const ms = Date.parse(String(value || ""));
  return Number.isFinite(ms) ? ms : 0;
}

function nowIso() {
  return new Date().toISOString();
}

function latestByCreatedAt(list) {
  const map = new Map();
  for (const item of Array.isArray(list) ? list : []) {
    if (!item) continue;
    const key = item.buddyId || "";
    const time = parseTime(item.createdAt);
    const existing = map.get(key);
    if (!existing || time > existing.time) map.set(key, { item, time });
  }
  return map;
}

function buddyNameOf(ws, buddyId) {
  return listOpsBuddies().find((item) => item.id === buddyId)?.name || buddyId || "搭子";
}

async function recordAgentState(ownerId, agent, result) {
  await updateOpsWorkspace(ownerId, (ws) => {
    const ap = normalizeAutopilot(ws.autopilot);
    const previous = ap.agentStates?.[agent] && typeof ap.agentStates[agent] === "object"
      ? ap.agentStates[agent]
      : {};
    const now = nowIso();
    const status = result.status || "idle";
    const summary = cleanText(result.summary, 300);
    ap.agentStates = {
      ...ap.agentStates,
      [agent]: {
        ...previous,
        lastAttemptAt: now,
        lastRunAt: status === "idle" ? (previous.lastRunAt || null) : now,
        lastStatus: status,
        lastSummary: summary || previous.lastSummary || "",
        lastBuddyId: result.buddyId ?? previous.lastBuddyId ?? "",
        nextRunAt: result.nextRunAt ?? previous.nextRunAt ?? null,
      },
    };
    ws.autopilot = ap;
    return ws;
  });
}

async function stepStrategist(ownerId) {
  const workspace = await readOpsWorkspace(ownerId);
  const insights = listBuddyInsights(workspace);
  const now = Date.now();
  const stale = insights.filter((item) => {
    const generatedAt = parseTime(item.analysis?.generatedAt);
    return item.analysis_source !== "agent" || !generatedAt || now - generatedAt > 7 * DAY_MS;
  });
  if (stale.length === 0) {
    return { status: "idle", summary: "全部搭子画像都在有效期内" };
  }
  const result = await analyzeBuddiesWithAgent({ userId: ownerId, all: true });
  return {
    status: result.ai_used ? "success" : "degraded",
    summary: result.ai_used
      ? `自动分析了 ${result.analyses.length} 颗搭子的运营画像`
      : `模型暂不可用，已为 ${stale.length} 颗搭子更新基础画像`,
    buddyId: "all",
  };
}

async function stepIntel(ownerId) {
  const workspace = await readOpsWorkspace(ownerId);
  const catalog = listOpsBuddies();
  const focusIds = new Set([
    ...(workspace.campaigns || []).map((item) => item.buddyId),
    ...(workspace.plans || []).map((item) => item.buddyId),
    ...(workspace.leads || []).map((item) => item.buddyId),
  ].filter(Boolean));
  const pool = focusIds.size > 0 ? catalog.filter((item) => focusIds.has(item.id)) : catalog;
  const latestIntel = latestByCreatedAt(workspace.intel || []);
  const now = Date.now();
  const due = pool.filter((buddy) => {
    const latest = latestIntel.get(buddy.id);
    return !latest || now - latest.time > 2 * DAY_MS;
  });
  if (due.length === 0) {
    return { status: "idle", summary: "近期各重点搭子的公开情报都在有效期内" };
  }
  due.sort((a, b) => parseTime(latestIntel.get(a.id)?.item?.createdAt) - parseTime(latestIntel.get(b.id)?.item?.createdAt));
  const target = due[0];
  try {
    const result = await collectOpsIntel({ userId: ownerId, buddyId: target.id, mode: "search" });
    return {
      status: "success",
      summary: `自动检索「${target.name}」公开趋势，收录 ${result.intel.references?.length || 0} 个参考来源`,
      buddyId: target.id,
    };
  } catch (error) {
    return {
      status: "degraded",
      summary: `「${target.name}」公开检索暂不可用：${cleanText(error?.message || "稍后重试", 100)}`,
      buddyId: target.id,
    };
  }
}

async function stepPlanner(ownerId) {
  const workspace = await readOpsWorkspace(ownerId);
  const catalog = listOpsBuddies();
  const latestPlans = latestByCreatedAt(workspace.plans || []);
  const now = Date.now();
  const due = catalog.filter((buddy) => {
    const latest = latestPlans.get(buddy.id);
    return !latest || now - latest.time > 7 * DAY_MS;
  });
  if (due.length === 0) {
    return { status: "idle", summary: "全部搭子都有近期投放方案" };
  }
  const target = due[0];
  const result = await generatePlanWithAgent({ userId: ownerId, buddyId: target.id, focusPlatform: "", budget: "" });
  return {
    status: result.ai_used ? "success" : "degraded",
    summary: `自动为「${target.name}」更新投放方案${result.ai_used ? "" : "（模板兜底）"}`,
    buddyId: target.id,
  };
}

async function stepCopywriter(ownerId) {
  const workspace = await readOpsWorkspace(ownerId);
  const plansByBuddy = latestByCreatedAt(workspace.plans || []);
  const copies = Array.isArray(workspace.copies) ? workspace.copies : [];
  const candidates = [];
  for (const buddy of listOpsBuddies()) {
    const latest = plansByBuddy.get(buddy.id);
    if (!latest?.item) continue;
    const plan = latest.item;
    const platform = plan.focusPlatform || plan.platforms?.[0]?.name || "小红书";
    const planTime = parseTime(plan.createdAt);
    const hasFreshCopy = copies.some((copy) => (
      copy.buddyId === buddy.id
      && copy.platform === platform
      && parseTime(copy.createdAt) >= planTime
    ));
    if (!hasFreshCopy) candidates.push({ buddy, plan, platform });
  }
  if (candidates.length === 0) {
    return { status: "idle", summary: "最新投放方案都已有对应文案" };
  }
  const target = candidates[0];
  const angle = target.plan.contentPillars?.[0]?.theme || target.plan.targetSegments?.[0] || "";
  const audience = target.plan.targetSegments?.[0] || "";
  const result = await generateCopiesWithAgent({
    userId: ownerId,
    buddyId: target.buddy.id,
    platform: target.platform,
    objective: "拉新",
    angle,
    audience,
    count: 3,
  });
  return {
    status: result.ai_used ? "success" : "degraded",
    summary: `自动为「${target.buddy.name}」生成 ${result.copies?.length || 0} 条${target.platform}文案`,
    buddyId: target.buddy.id,
  };
}

async function stepCampaigns(ownerId) {
  const workspace = await readOpsWorkspace(ownerId);
  const existingCopyIds = new Set((workspace.campaigns || []).map((campaign) => campaign.copyId).filter(Boolean));
  const copy = (workspace.copies || []).find((item) => !existingCopyIds.has(item.id) && !item.campaignId);
  if (!copy) {
    return { status: "idle", summary: "暂时没有需要准备成投放草稿的新文案" };
  }
  const latestPlan = latestByCreatedAt(workspace.plans || []);
  const plan = latestPlan.get(copy.buddyId)?.item;
  const platform = copy.platform || "小红书";
  const name = `${platform} · ${copy.buddyName || buddyNameOf(workspace, copy.buddyId)} · Agent 自动准备`;
  const campaign = await createOpsCampaign(ownerId, {
    buddyId: copy.buddyId,
    platform,
    name,
    objective: copy.objective || "拉新",
    copyId: copy.id,
    copyText: copy.body,
    targetSegment: plan?.targetSegments?.[0] || copy.audience || "",
    angle: copy.angle || plan?.contentPillars?.[0]?.theme || "",
    status: "draft",
    notes: "由运营 Agent 团队自动准备，等待人工确认发布账号与渠道后再标记为投放中。",
  });
  await updateOpsWorkspace(ownerId, (ws) => {
    ws.copies = (ws.copies || []).map((item) => (item.id === copy.id ? { ...item, campaignId: campaign.id } : item));
    logAgentRun(ws, {
      agent: "planner",
      buddyId: copy.buddyId || "",
      status: "success",
      summary: `自动为「${copy.buddyName || buddyNameOf(ws, copy.buddyId)}」准备${platform}投放草稿和追踪链接`,
      durationMs: 0,
    });
    return ws;
  });
  return {
    status: "success",
    summary: `自动为「${copy.buddyName || buddyNameOf(workspace, copy.buddyId)}」准备${platform}投放草稿，等待人工确认发布`,
    buddyId: copy.buddyId,
  };
}

function latestLeadMessageTime(lead, role) {
  const messages = Array.isArray(lead?.messages) ? lead.messages : [];
  let latest = 0;
  for (const message of messages) {
    if (message?.role !== role) continue;
    latest = Math.max(latest, parseTime(message.at));
  }
  return latest;
}

async function stepOutreach(ownerId) {
  const workspace = await readOpsWorkspace(ownerId);
  const leads = Array.isArray(workspace.leads) ? workspace.leads : [];
  const activeLeads = leads.filter((lead) => lead.optIn && !["declined", "converted"].includes(lead.stage));
  const needsReply = (lead) => {
    const latestLeadAt = latestLeadMessageTime(lead, "lead");
    const latestOurAt = latestLeadMessageTime(lead, "us");
    const lastReplyAt = parseTime(lead.lastReplyAt);
    if (latestLeadAt && latestLeadAt > Math.max(latestOurAt, lastReplyAt)) return true;
    if (!lead.lastDraft && !latestLeadAt && !latestOurAt) return true;
    return false;
  };
  const replyTarget = activeLeads.find(needsReply);
  if (replyTarget) {
    const reply = await generateLeadReply({ userId: ownerId, leadId: replyTarget.id, instruction: "" });
    let feedbackSummary = "";
    const hasIncoming = latestLeadMessageTime(replyTarget, "lead") > 0;
    if (hasIncoming && !replyTarget.feedbackId) {
      try {
        await extractLeadFeedback({ userId: ownerId, leadId: replyTarget.id });
        feedbackSummary = "，同时沉淀了需求反馈";
      } catch (error) {
        console.warn("[opsAutopilot] 自动沉淀线索反馈失败:", error?.message || error);
      }
    }
    return {
      status: reply.ai_used ? "success" : "degraded",
      summary: `为线索「${replyTarget.name || replyTarget.handle || "未命名"}」自动生成回复草稿${feedbackSummary}`,
      buddyId: replyTarget.buddyId || "",
    };
  }
  const feedbackTarget = activeLeads.find((lead) => !lead.feedbackId && latestLeadMessageTime(lead, "lead") > 0);
  if (feedbackTarget) {
    const result = await extractLeadFeedback({ userId: ownerId, leadId: feedbackTarget.id });
    return {
      status: result.ai_used ? "success" : "degraded",
      summary: `从线索「${feedbackTarget.name || feedbackTarget.handle || "未命名"}」对话中自动沉淀反馈`,
      buddyId: feedbackTarget.buddyId || "",
    };
  }
  return { status: "idle", summary: "没有等待回复或需要沉淀反馈的新线索" };
}

async function stepFeedback(ownerId) {
  const analyzed = await analyzeFeedbackWithAgent({ userId: ownerId, force: false });
  const workspace = await readOpsWorkspace(ownerId);
  const userFeedback = await listUserFeedbackForOps(120).catch(() => []);
  const merged = mergeFeedbackItems(workspace, userFeedback);
  const important = merged.filter((item) => item.analysis?.important);
  if (important.length === 0) {
    return {
      status: analyzed.analyzed > 0 ? "success" : "idle",
      summary: analyzed.analyzed > 0 ? `自动分析 ${analyzed.analyzed} 条反馈，暂无重要反馈` : "暂无新的重要反馈",
    };
  }
  const pushedKeys = new Set(
    (workspace.digests || []).flatMap((digest) => (digest.items || []).map((item) => item.key)).filter(Boolean)
  );
  const unpushed = important.filter((item) => !pushedKeys.has(item.key));
  if (unpushed.length === 0) {
    return {
      status: analyzed.analyzed > 0 ? "success" : "idle",
      summary: analyzed.analyzed > 0 ? `自动分析 ${analyzed.analyzed} 条反馈，重要反馈均已推送` : "重要反馈均已推送",
    };
  }
  const digest = await pushFeedbackDigest({ userId: ownerId });
  return {
    status: "success",
    summary: `自动推送 ${digest.digest.count} 条重要反馈给核心团队（站内通知 ${digest.notified_admins} 人${digest.email_status === "sent" ? "，邮件已发送" : "，邮件未配置"}）`,
    buddyId: "",
  };
}

async function runAgentStep(ownerId, agent) {
  switch (agent) {
    case "strategist": return stepStrategist(ownerId);
    case "intel": return stepIntel(ownerId);
    case "planner": return stepPlanner(ownerId);
    case "copywriter": return stepCopywriter(ownerId);
    case "campaigns": return stepCampaigns(ownerId);
    case "outreach": return stepOutreach(ownerId);
    case "feedback": return stepFeedback(ownerId);
    default: return { status: "idle", summary: "未知 Agent" };
  }
}

async function runCycleInternal({ userId = null, trigger = "schedule" } = {}) {
  if (opsAutopilotRunning) return { started: false, running: true };
  opsAutopilotRunning = true;
  const startedAt = nowIso();
  let ownerId = null;
  try {
    ownerId = await resolveOpsOwnerId(userId);
    if (!ownerId) return { started: false, reason: "NO_ADMIN_OWNER" };
    await updateOpsWorkspace(ownerId, (ws) => {
      const ap = normalizeAutopilot(ws.autopilot);
      ap.status = "running";
      ap.runningSince = startedAt;
      ap.lastCycleStatus = "running";
      ap.lastCycleSummary = "";
      ws.autopilot = ap;
      return ws;
    });

    const results = [];
    for (const agent of AGENT_ORDER) {
      const current = await readOpsWorkspace(ownerId);
      const ap = normalizeAutopilot(current.autopilot);
      const cooldown = AGENT_COOLDOWN_MS[agent] || 0;
      const lastAttemptAt = parseTime(ap.agentStates?.[agent]?.lastAttemptAt);
      if (cooldown > 0 && lastAttemptAt > 0 && Date.now() - lastAttemptAt < cooldown) {
        results.push({ agent, status: "idle", summary: "按计划等待下次自动运行" });
        continue;
      }
      let result;
      try {
        result = await runAgentStep(ownerId, agent);
      } catch (error) {
        console.warn(`[opsAutopilot] ${agent} 执行失败:`, error?.message || error);
        result = {
          status: "error",
          summary: `${AGENT_LABELS[agent] || agent}执行失败：${cleanText(error?.message || "稍后重试", 120)}`,
          buddyId: "",
        };
      }
      await recordAgentState(ownerId, agent, result);
      results.push({ agent, status: result.status || "idle", summary: result.summary || "", buddyId: result.buddyId || "" });
    }

    const worked = results.filter((item) => ["success", "degraded", "error"].includes(item.status));
    const failures = results.filter((item) => item.status === "error");
    const summary = worked.length > 0
      ? worked.map((item) => `${AGENT_LABELS[item.agent] || item.agent}：${item.summary}`).join("；").slice(0, 600)
      : "本轮已检查，暂无到期任务";
    const finishedAt = nowIso();
    const status = failures.length > 0 && worked.every((item) => item.status === "error")
      ? "error"
      : (worked.length > 0 ? "success" : "idle");
    const saved = await updateOpsWorkspace(ownerId, (ws) => {
      const autopilot = normalizeAutopilot(ws.autopilot);
      autopilot.status = "idle";
      autopilot.runningSince = null;
      autopilot.lastCycleAt = finishedAt;
      autopilot.lastCycleStatus = status;
      autopilot.lastCycleSummary = summary;
      autopilot.nextRunAt = new Date(Date.now() + autopilot.intervalMinutes * 60000).toISOString();
      autopilot.cycles = [
        {
          id: newId("cycle"),
          startedAt,
          finishedAt,
          trigger,
          status,
          summary,
          results: results.map((item) => ({
            agent: item.agent,
            agent_label: AGENT_LABELS[item.agent] || item.agent,
            status: item.status,
            summary: item.summary,
            buddyId: item.buddyId || "",
          })),
        },
        ...(autopilot.cycles || []),
      ].slice(0, 20);
      ws.autopilot = autopilot;
      logAgentRun(ws, {
        agent: "strategist",
        buddyId: "all",
        status: status === "error" ? "degraded" : "success",
        summary: `自治运行一轮：${summary}`,
        durationMs: Date.parse(finishedAt) - parseTime(startedAt),
      });
      return ws;
    });
    return { started: true, summary, results, autopilot: saved.autopilot };
  } catch (error) {
    console.error("[opsAutopilot] cycle failed:", error?.message || error);
    if (ownerId) {
      try {
        await updateOpsWorkspace(ownerId, (ws) => {
          const ap = normalizeAutopilot(ws.autopilot);
          ap.status = "idle";
          ap.runningSince = null;
          ap.lastCycleAt = nowIso();
          ap.lastCycleStatus = "error";
          ap.lastCycleSummary = `本轮自治运行失败：${cleanText(error?.message || "稍后重试", 160)}`;
          ap.nextRunAt = new Date(Date.now() + ap.intervalMinutes * 60000).toISOString();
          ws.autopilot = ap;
          return ws;
        });
      } catch (_saveError) {
        // 忽略状态写回失败
      }
    }
    return { started: false, error: error?.message || "cycle failed" };
  } finally {
    opsAutopilotRunning = false;
  }
}

/** 异步发起一轮自治工作，立即返回；后台继续推进。 */
export function startOpsAutopilotCycle({ userId = null, trigger = "manual" } = {}) {
  if (opsAutopilotRunning) return { started: false, running: true };
  runCycleInternal({ userId, trigger }).catch((error) => {
    console.warn("[opsAutopilot] background cycle failed:", error?.message || error);
  });
  return { started: true };
}

/** 供测试或需要等待结果的内部调用：等待一整轮完成。 */
export function runOpsAutopilotCycle(options = {}) {
  return runCycleInternal(options);
}

export function isOpsAutopilotRunning() {
  return opsAutopilotRunning;
}

export async function updateOpsAutopilotSettings({ userId, enabled, intervalMinutes }) {
  let saved = null;
  await updateOpsWorkspace(userId, (ws) => {
    const ap = normalizeAutopilot(ws.autopilot);
    if (enabled !== undefined) ap.enabled = Boolean(enabled);
    if (intervalMinutes !== undefined) {
      ap.intervalMinutes = Math.min(720, Math.max(5, Math.round(Number(intervalMinutes) || 30)));
    }
    if (ap.enabled) {
      const last = parseTime(ap.lastCycleAt);
      const next = last ? last + ap.intervalMinutes * 60000 : Date.now();
      ap.nextRunAt = new Date(Math.max(next, Date.now() + 1000)).toISOString();
    } else {
      ap.nextRunAt = null;
    }
    ws.autopilot = ap;
    saved = ap;
    return ws;
  });
  if (saved?.enabled) {
    // 开启或调整间隔后迅速检查一次，但不阻塞接口响应
    setTimeout(() => { runSchedulerTick().catch(() => {}); }, 300);
  }
  return saved;
}

async function runSchedulerTick() {
  if (opsAutopilotRunning) return;
  const ownerId = await resolveOpsOwnerId(null);
  if (!ownerId) return;
  const workspace = await readOpsWorkspace(ownerId);
  const ap = normalizeAutopilot(workspace.autopilot);
  if (!ap.enabled) return;
  const last = parseTime(ap.lastCycleAt);
  const intervalMs = ap.intervalMinutes * 60000;
  if (last && Date.now() - last < intervalMs) return;
  await runCycleInternal({ userId: ownerId, trigger: "schedule" });
}

export function startOpsAutopilot() {
  if (process.env.DISABLE_OPS_AUTOPILOT === "1") return;
  if (schedulerInterval) return;
  schedulerBootTimer = setTimeout(() => {
    runSchedulerTick().catch((error) => console.warn("[opsAutopilot] boot tick failed:", error?.message || error));
  }, 15000);
  schedulerBootTimer.unref?.();
  schedulerInterval = setInterval(() => {
    runSchedulerTick().catch((error) => console.warn("[opsAutopilot] tick failed:", error?.message || error));
  }, 60000);
  schedulerInterval.unref?.();
  console.log("[opsAutopilot] 运营 Agent 团队自治运行器已启动（按工作区设置定时工作）");
}

export function stopOpsAutopilot() {
  if (schedulerBootTimer) clearTimeout(schedulerBootTimer);
  if (schedulerInterval) clearInterval(schedulerInterval);
  schedulerBootTimer = null;
  schedulerInterval = null;
}
