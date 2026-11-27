import React, { useMemo } from "react";
import {
  Bookmark,
  Check,
  ChevronRight,
  MessageCircle,
  Mic,
  NotebookPen,
  Sparkles,
} from "lucide-react";
import { useBuddyState, todayKey } from "./shared";
import BuddyChatPanel from "./BuddyChatPanel";

const HOME_KIND_LABEL = {
  language: "口语训练",
  practice: "今天这样练",
  checklist: "动手清单",
  tracker: "状态追踪",
  notes: "随手记",
};

function fillAnswers(value, answers) {
  return String(value || "").replace(/\{([a-z0-9_]+)\}/gi, (_, key) => {
    const answer = String(answers?.[key] || "").trim().slice(0, 30);
    return answer || "待定";
  });
}

function asActions(value, answers) {
  return (Array.isArray(value) ? value : [])
    .map((item) => ({
      label: fillAnswers(item?.label, answers).trim().slice(0, 16),
      prompt: fillAnswers(item?.prompt, answers).trim().slice(0, 220),
    }))
    .filter((item) => item.label && item.prompt)
    .slice(0, 4);
}

function asScenarios(value, answers) {
  return (Array.isArray(value) ? value : [])
    .map((item) => ({
      title: fillAnswers(item?.title, answers).trim().slice(0, 24),
      goal: fillAnswers(item?.goal, answers).trim().slice(0, 80),
      prompt: fillAnswers(item?.prompt, answers).trim().slice(0, 240),
    }))
    .filter((item) => item.title && (item.goal || item.prompt))
    .slice(0, 4);
}

/**
 * 自定义搭子的首页功能方案由设计阶段一并生成：
 * 口语类重点是「水平 + 场景 + 直接开口」，其他领域按清单/练习/记录来组织。
 */
export function normalizeCustomHome(home, buddy, profile) {
  const raw = home && typeof home === "object" ? home : {};
  const answers = profile?.answers || {};
  const kind = Object.prototype.hasOwnProperty.call(HOME_KIND_LABEL, raw.kind) ? raw.kind : "practice";
  const claimedLevel = Object.entries(answers).find(([key, value]) =>
    /(level|水平|基础|级别|年级)/i.test(key) ||
    /^(入门|初级|中级|高级|A[12]|B[12]|C[12])/i.test(String(value || ""))
  )?.[1];
  const planLines = (Array.isArray(profile?.plan_lines) ? profile.plan_lines : []).map((line) => fillAnswers(line, answers));
  const actions = asActions(raw.quick_actions, answers);
  const fallbackActions = (Array.isArray(buddy?.quickAsks) ? buddy.quickAsks : [])
    .map((question) => ({ label: String(question).slice(0, 12), prompt: String(question) }))
    .filter((item) => item.label && item.prompt)
    .slice(0, 4);
  return {
    kind,
    title: fillAnswers(raw.title || profile?.plan_title || `${buddy?.name || "搭子"}·今天`, answers).slice(0, 40),
    subtitle: fillAnswers(raw.subtitle || "先从一件最小的事开始，聊两句我会帮你继续细化。", answers).slice(0, 100),
    level: String(
      raw.level && raw.level !== "按认领时的水平调整"
        ? fillAnswers(raw.level, answers)
        : claimedLevel || raw.level || ""
    ).slice(0, 40),
    focus: fillAnswers(raw.focus || planLines[0] || "", answers).slice(0, 100),
    quick_actions: actions.length > 0 ? actions : fallbackActions,
    scenarios: asScenarios(raw.scenarios, answers),
    checklist: (Array.isArray(raw.checklist) ? raw.checklist : [])
      .map((item) => fillAnswers(item, answers).trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 8),
    plan_lines: planLines.slice(0, 4),
  };
}

function CustomHomeArtifact({ buddy, profile, state, tint, onSend, onPrefill, onToggleCheck }) {
  const home = useMemo(() => normalizeCustomHome(buddy?.home, buddy, profile), [buddy, profile]);
  const captures = Array.isArray(state.captures) ? [...state.captures].reverse().slice(0, 3) : [];
  const today = todayKey();
  const checkedItems = state.home_checks?.[today] && typeof state.home_checks[today] === "object"
    ? Object.keys(state.home_checks[today]).filter((key) => state.home_checks[today][key])
    : [];
  const checked = new Set(checkedItems);
  const isLanguage = home.kind === "language";
  const hasScenarios = home.scenarios.length > 0;
  const hasChecklist = home.checklist.length > 0;
  const start = (prompt) => {
    if (prompt) onSend?.(prompt);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div
        className="px-3.5 pb-3 pt-3"
        style={{ background: `linear-gradient(135deg, ${tint[0]} 0%, #ffffff 82%)` }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[9px] tracking-widest text-stone-400">
            <Sparkles className="h-3 w-3" /> {HOME_KIND_LABEL[home.kind]}
          </span>
          <div className="flex items-center gap-1">
            {home.level && (
              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[8px] text-stone-500">
                {home.level}
              </span>
            )}
            {isLanguage && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-white/80 px-1.5 py-0.5 text-[8px] text-stone-500">
                <Mic className="h-2.5 w-2.5" /> 语音练习
              </span>
            )}
          </div>
        </div>
        <h3 className="mt-1 text-[16px] font-semibold leading-snug text-stone-900">{home.title}</h3>
        <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{home.subtitle}</p>
        {home.focus && (
          <p className="mt-1.5 inline-flex max-w-full rounded-full bg-white/70 px-2 py-0.5 text-[9px] text-stone-600">
            当前重点 · {home.focus}
          </p>
        )}
      </div>

      <div className="max-h-[min(300px,34dvh)] space-y-3 overflow-y-auto p-3">
        {hasScenarios && (
          <div>
            <div className="flex items-center justify-between gap-2 text-[9px] text-stone-400">
              <span>{isLanguage ? "场景练习 · 点一个开始" : "今天这样练"}</span>
              <span>{home.scenarios.length} 个</span>
            </div>
            <div className="mt-1.5 space-y-1.5">
              {home.scenarios.map((scenario, index) => (
                <button
                  key={`${scenario.title}-${index}`}
                  type="button"
                  onClick={() => start(scenario.prompt || scenario.title)}
                  className="flex w-full items-start gap-2 rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2 text-left transition-colors hover:border-stone-200 hover:bg-white"
                >
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[8px] font-medium"
                    style={{ background: tint[0], color: tint[2] }}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[11px] font-medium text-stone-700">
                      {scenario.title}
                      {isLanguage && <Mic className="h-2.5 w-2.5 text-stone-300" />}
                    </span>
                    {scenario.goal && (
                      <span className="mt-0.5 block text-[9px] leading-relaxed text-stone-500">
                        {scenario.goal}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-stone-300" />
                </button>
              ))}
            </div>
          </div>
        )}

        {hasChecklist && (
          <div>
            <div className="flex items-center justify-between gap-2 text-[9px] text-stone-400">
              <span>今日清单</span>
              <span>{checked.size}/{home.checklist.length}</span>
            </div>
            <div className="mt-1.5 space-y-1">
              {home.checklist.map((item) => {
                const done = checked.has(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => onToggleCheck?.(item, !done)}
                    className="flex w-full items-start gap-2 rounded-lg px-1 py-1 text-left"
                  >
                    <span
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors"
                      style={done ? { background: tint[2], borderColor: tint[2] } : { borderColor: "#d6d3d1" }}
                    >
                      {done && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}
                    </span>
                    <span className={`text-[10px] leading-relaxed ${done ? "text-stone-300 line-through" : "text-stone-600"}`}>
                      {item}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {home.quick_actions.length > 0 && (
          <div>
            <div className="text-[9px] text-stone-400">快捷开始</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {home.quick_actions.map((action) => (
                <button
                  key={`${action.label}-${action.prompt}`}
                  type="button"
                  onClick={() => start(action.prompt)}
                  className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-800"
                >
                  <MessageCircle className="h-2.5 w-2.5" /> {action.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!hasScenarios && !hasChecklist && home.plan_lines.length > 0 && (
          <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
            <div className="text-[9px] text-stone-400">陪伴计划</div>
            <div className="mt-1 space-y-0.5">
              {home.plan_lines.map((line) => (
                <p key={line} className="text-[10px] leading-relaxed text-stone-600">· {line}</p>
              ))}
            </div>
          </div>
        )}

        {captures.length > 0 && (
          <div>
            <div className="flex items-center justify-between text-[9px] text-stone-400">
              <span>最近手记</span>
              <span>{captures.length} 条</span>
            </div>
            <div className="mt-1 space-y-1">
              {captures.map((item, index) => (
                <div key={item.id || `${item.day}-${index}`} className="flex gap-1.5">
                  <Bookmark className="mt-0.5 h-2.5 w-2.5 shrink-0 text-stone-300" />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate text-[9px] font-medium text-stone-600">
                        {item.topic || item.text || "一条记录"}
                      </span>
                      {item.day && <span className="shrink-0 text-[8px] text-stone-400">{String(item.day).slice(5)}</span>}
                    </div>
                    {item.text && item.topic && (
                      <p className="mt-0.5 line-clamp-2 text-[8px] leading-relaxed text-stone-500">{item.text}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {home.kind === "notes" && (
          <button
            type="button"
            onClick={() => onPrefill?.("记一笔：")}
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600"
          >
            <NotebookPen className="h-2.5 w-2.5" /> 写一条手记
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * 自定义搭子第一栏：聊天 + 设计阶段生成的个性化首页功能。
 * 首页不是固定模板：口语搭子给水平/场景/语音，其他领域给清单或练习入口。
 */
export default function CustomChatPanel({ buddy, profile, tint, projectTask = null }) {
  const { state, patch } = useBuddyState(buddy.id);

  const toggleCheck = (item, checked) => {
    const today = todayKey();
    const current = state.home_checks?.[today] && typeof state.home_checks[today] === "object"
      ? { ...state.home_checks[today] }
      : {};
    current[item] = Boolean(checked);
    patch({ home_checks: { [today]: current } });
  };

  return (
    <BuddyChatPanel
      buddy={buddy}
      profile={profile}
      tint={tint}
      projectTask={projectTask}
      artifacts={({ send, prefill }) => (
        <CustomHomeArtifact
          buddy={buddy}
          profile={profile}
          state={state}
          tint={tint}
          onSend={send}
          onPrefill={prefill}
          onToggleCheck={toggleCheck}
        />
      )}
    />
  );
}
