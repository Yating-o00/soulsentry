import { httpRequest } from "@/api/httpClient";
import { buildRunningLogPatch, buildRunnerProfile, formatPace, todayKeyBJ } from "@/lib/running";
import { buildFamilyHealthMedicationPatch, buildFamilyHealthPatch, buildModuleEntryPatch, buildParentingGrowthPatch, buildReadingPatch, cleanText, toNumber } from "./buddyCapturePatch.js";

/**
 * 搭子对话里的「随口记录」落到真实数据：
 * - 跑步：识别出的跑量写进 state.logs（与手动记录、截图识别同一条数据链）
 * - 育儿：身高体重写进 state.parenting.growth，和手动记录共用同一条成长曲线
 * - 自定义搭子：明确指定数值追踪模块时写进 state.module_data，否则进 state.captures
 * - 读书：今日分钟数、读书笔记、读完状态、想读队列，并在每天的读书打卡约定上自动打卡
 * - 学习 / 早起：写进 state.captures，并在对应打卡约定上自动打卡
 * - 旅行：写进 state.captures，保留可回看的日常记录
 *
 * 后端只负责从对话里提取 capture（见 buildCaptureSpec），这里统一做校验和落库，
 * 返回 { patch, receipt }：patch 交给 useBuddyState 一次性合并，receipt 作为对话里的回执卡片。
 */

const MIN_CONFIDENCE = 0.6;

function normalizeCapture(capture) {
  let raw = capture;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch (_error) {
      return null;
    }
  }
  if (!raw || typeof raw !== "object" || !raw.kind || raw.kind === "none") return null;
  const confidence = raw.confidence == null ? 0.75 : Number(raw.confidence);
  if (!Number.isFinite(confidence) || confidence < MIN_CONFIDENCE) return null;
  let data = raw.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch (_error) {
      data = null;
    }
  }
  return {
    ...raw,
    data: data && typeof data === "object" && !Array.isArray(data) ? data : {},
    checkin: raw.checkin === true,
    summary: cleanText(raw.summary, 30),
  };
}

function sanitizeCaptureData(data) {
  const out = {};
  for (const [key, value] of Object.entries(data).slice(0, 10)) {
    if (typeof value === "string") out[key] = value.trim().slice(0, 200);
    else if (typeof value === "number" || typeof value === "boolean" || value === null) out[key] = value;
  }
  return out;
}

function makeCaptureRecord(kind, data, summary, today) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    day: today,
    kind,
    topic: cleanText(data.topic || summary, 40),
    text: cleanText(data.note || data.summary || summary, 120),
    data: sanitizeCaptureData(data),
    at: new Date().toISOString(),
  };
}

function appendCapture(state, record) {
  const list = Array.isArray(state.captures) ? state.captures : [];
  return [...list, record].slice(-60);
}

function buildRunningPatch(state, profile, data, today) {
  const distance = Math.max(0, toNumber(data.distance_km) ?? 0);
  const duration = Math.max(0, toNumber(data.duration_min) ?? 0);
  if (!distance && !duration) return null;

  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(data.date || "")) ? String(data.date) : today;
  const result = buildRunningLogPatch(
    state,
    {
      date: parsedDate,
      distance_km: distance || "",
      duration_min: duration || "",
      avg_hr: toNumber(data.avg_hr) > 0 ? toNumber(data.avg_hr) : "",
      note: cleanText(data.note, 80),
      source: "chat",
    },
    buildRunnerProfile(profile?.answers || {})
  );
  if (!result) return null;

  const { log } = result;
  const pace = log.distance_km > 0 ? formatPace((log.duration_min * 60) / log.distance_km) : null;
  const detail = `${log.date} · ${log.distance_km} km · ${log.duration_min} 分钟${pace ? ` · ${pace}` : ""}`;
  return { patch: result.patchData, detail, log };
}

/**
 * @returns {Promise<{patch: object, receipt: {kind: string, title: string, detail: string}} | null>}
 */
export async function applyBuddyCapture({
  buddyId,
  buddy = null,
  capture,
  state = {},
  profile,
  projectTask,
  attachments = [],
  queryClient,
  medicationRequestId,
  assertSession,
}) {
  const parsed = normalizeCapture(capture);
  if (!parsed) return null;

  const today = todayKeyBJ();
  const data = parsed.data;
  let patch = {};
  let title = "已记入日常记录";
  let detail = parsed.summary;
  let runningLog = null;
  // 自定义搭子的数值追踪：只在模块确实存在且是 tracker 时写入，防止模型编造模块 id。
  const trackerModule = parsed.kind === "module_entry"
    ? (Array.isArray(buddy?.modules) ? buddy.modules : []).find(
        (module) => module?.id === data.module_id && module.type === "tracker"
      )
    : null;
  const moduleEntry = trackerModule ? buildModuleEntryPatch(state, trackerModule, data) : null;

  if (parsed.kind === "parenting_growth") {
    const applied = buildParentingGrowthPatch(state, data, today);
    if (!applied) return null;
    patch = applied.patch;
    title = "已同步到成长曲线";
    detail = applied.detail;
  } else if (parsed.kind === "family_health_record") {
    const applied = buildFamilyHealthPatch(state, data, today);
    if (!applied) return null;
    patch = applied.patch;
    title = "已记入健康档案";
    detail = applied.detail;
  } else if (parsed.kind === "family_health_medication") {
    const applied = buildFamilyHealthMedicationPatch(state, data, today);
    if (!applied) return { patch: {}, receipt: { kind: parsed.kind, failed: true, title: "用药记录待确认",
      detail: "请先在健康档案确认唯一的记录对象。记在自己名下时，请选中对应成员并确认该档案为本人。" } };
    const requestId = medicationRequestId ?? crypto.randomUUID();
    const saveMedication = () => httpRequest("/api/buddies/" + buddyId + "/medication-capture", {
      method: "POST", body: { member_id: applied.med.member_id, data, request_id: requestId }, assertSession,
    });
    let record;
    try {
      record = await saveMedication();
    } catch (error) {
      if (error.name === "AbortError" || (error.status && error.status < 500 && error.data?.error !== "REQUEST_IN_PROGRESS")) throw error;
      record = await saveMedication();
    }
    await queryClient?.invalidateQueries({ queryKey: ["buddies", "mine"] });
    assertSession?.();
    return { patch: {}, receipt: {
      kind: parsed.kind, title: "已加入用药管理",
      detail: [record.member_label ?? applied.memberLabel, record.detail ?? applied.detail].filter(Boolean).join(" · "),
      member_id: record.member_id, record_id: record.record_id,
    } };
  } else if (moduleEntry) {
    patch = moduleEntry.patch;
    title = `已记入${trackerModule.label || "数值记录"}`;
    detail = moduleEntry.detail;
  } else if (buddyId === "running") {
    const applied = buildRunningPatch(state, profile, data, today);
    if (!applied) return null;
    patch = applied.patch;
    title = "已同步到跑步记录";
    detail = applied.detail;
    runningLog = applied.log;
  } else if (buddyId === "reading") {
    // 认领时填过的书可能还没写进 state.current_book，去重时把它当成在读，避免又排进想读。
    const readingState = state.current_book
      ? state
      : { ...state, current_book: profile?.answers?.book || "" };
    const applied = buildReadingPatch(readingState, data, today);
    patch = applied.patch;
    const hasSomething =
      Object.keys(patch).length > 0 ||
      (parsed.checkin && projectTask?.category === "checkin") ||
      (toNumber(data.minutes) ?? 0) > 0;
    if (!hasSomething) return null;
    title = "已同步到读书记录";
    detail = applied.details.filter(Boolean).join(" · ") || parsed.summary;
  } else {
    const record = makeCaptureRecord(parsed.kind, data, parsed.summary, today);
    patch = { captures: appendCapture(state, record) };
    if (parsed.kind === "travel_note") {
      title = "已记入旅行手记";
      detail = cleanText(data.note || data.summary, 60) || (data.dest ? cleanText(data.dest, 30) : "");
    } else if (parsed.kind === "wake_log") {
      title = "已记入早起记录";
      detail = data.wake_time
        ? `${cleanText(data.wake_time, 10)} 起床`
        : cleanText(data.note || parsed.summary, 40);
    } else if (parsed.kind === "study_log") {
      title = "已记入学习记录";
      detail =
        [
          cleanText(data.topic, 30),
          (toNumber(data.minutes) ?? 0) > 0 ? `${data.minutes} 分钟` : "",
          cleanText(data.note, 30),
        ]
          .filter(Boolean)
          .join(" · ") || cleanText(parsed.summary, 40);
    } else {
      title = "已记入日常记录";
      detail = cleanText(data.topic || data.note || parsed.summary, 60);
    }
  }

  // 今日打卡：读书 / 学习 / 早起按「每天打卡」约定走；跑步只要今天记了真实跑量，
  // 也顺手打卡——跑步搭子的打卡需要能同步给协同伙伴，而不只存在跑步记录里。
  let checkinState = null;
  const isRunningToday = buddyId === "running" && runningLog?.date === today;
  const shouldCheckin =
    Boolean(projectTask?.id) &&
    (isRunningToday ||
      (projectTask.category === "checkin" &&
        (parsed.checkin ||
          (buddyId === "reading" && ((toNumber(data.minutes) ?? 0) > 0 || (toNumber(data.pages_read) ?? 0) > 0)))));
  if (shouldCheckin) {
    const photo = attachments.find((att) => String(att?.type || "").startsWith("image/"));
    const runningNote = isRunningToday
      ? `完成跑步：${runningLog.distance_km} km${runningLog.duration_min ? ` / ${runningLog.duration_min} 分钟` : ""}`
      : "";
    try {
      await httpRequest(`/api/tasks/${projectTask.id}/checkins`, {
        method: "POST",
        body: {
          note: runningNote || cleanText(parsed.summary || data.note, 200) || `来自${buddyId === "reading" ? "读书" : ""}搭子的对话记录`,
          ...(photo?.url ? { photo_url: photo.url } : {}),
          source: "buddy_chat",
        },
      });
      checkinState = "done";
      queryClient?.invalidateQueries({ queryKey: ["checkins", projectTask.id] });
      queryClient?.invalidateQueries({ queryKey: ["tasks"] });
    } catch (error) {
      checkinState =
        error?.status === 409 || error?.data?.error === "ALREADY_CHECKED_TODAY" ? "already" : "failed";
    }
  }

  if (checkinState === "done") detail = [detail, "今日已打卡"].filter(Boolean).join(" · ");
  if (checkinState === "already") detail = [detail, "今天已打过卡"].filter(Boolean).join(" · ");
  if (checkinState === "failed") detail = [detail, "打卡未同步，可在打卡页补一次"].filter(Boolean).join(" · ");

  return {
    patch,
    receipt: { kind: parsed.kind, title, detail, checkin: checkinState },
  };
}
