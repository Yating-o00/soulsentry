// 心理测试：原创自评问卷，结果用于自我观察，不作为临床诊断。
import React, { useMemo, useState } from "react";
import { Briefcase, Check, CheckCircle2, ClipboardList, Globe2, Home, Lightbulb, Loader2, RotateCcw, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard, TintButton, useBuddyState } from "./shared";
import { Badge, ScoreBar, SectionTitle } from "./destinyUi";
import { VoiceInput } from "./VoiceInput";
import PsychologyOfficialTests from "./PsychologyOfficialTests";
import PsychologyReadingQa from "./PsychologyReadingPanel";

function bandTone(dimension) {
  if (dimension.negative) {
    if (dimension.band === "high") return "rose";
    if (dimension.band === "low") return "emerald";
    return "amber";
  }
  return dimension.band === "high" ? "emerald" : dimension.band === "low" ? "stone" : "amber";
}

function ComboResultView({ result, onRetake }) {
  if (!result) return null;
  const combo = result.combo && typeof result.combo === "object" ? result.combo : null;
  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="indigo">{result.category}</Badge>
          <Badge>{result.type === "choice" ? "趣味情境 · 非标准化" : "趣味组合 · 非标准化"}</Badge>
        </div>
        <div className="mt-1 text-[14px] font-semibold text-stone-900">{result.title} · 结果</div>
        <p className="mt-1 text-[11px] leading-6 text-stone-600">{result.summary}</p>
        {combo && (combo.daily_life || combo.daily_work) && (
          <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
            {combo.daily_life && (
              <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[9px] font-medium tracking-wide text-stone-400">
                  <Home className="h-3 w-3" /> 生活里常见
                </div>
                <p className="mt-1 text-[9.5px] leading-5 text-stone-600">{combo.daily_life}</p>
              </div>
            )}
            {combo.daily_work && (
              <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[9px] font-medium tracking-wide text-stone-400">
                  <Briefcase className="h-3 w-3" /> 工作 / 学习里常见
                </div>
                <p className="mt-1 text-[9.5px] leading-5 text-stone-600">{combo.daily_work}</p>
              </div>
            )}
          </div>
        )}
        {combo?.suggestion && (
          <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-2.5 py-2">
            <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-[#7b6488]" />
            <p className="text-[9.5px] leading-5 text-[#5a4868]"><span className="font-medium">可以试试：</span>{combo.suggestion}</p>
          </div>
        )}
      </PanelCard>
      <div className="space-y-2.5">
        {result.dimensions.map((dimension) => (
          <div key={dimension.key} className="rounded-2xl border border-stone-200/80 bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="text-[12px] font-semibold text-stone-800">{dimension.label}</div>
              <Badge tone="indigo">{dimension.band_label || "你的选择"}</Badge>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-6 text-stone-600">{dimension.interpretation}</p>
            {(dimension.daily_life || dimension.daily_work) && (
              <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                {dimension.daily_life && (
                  <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[9px] font-medium tracking-wide text-stone-400">
                      <Home className="h-3 w-3" /> 生活里常见
                    </div>
                    <p className="mt-1 text-[9.5px] leading-5 text-stone-600">{dimension.daily_life}</p>
                  </div>
                )}
                {dimension.daily_work && (
                  <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[9px] font-medium tracking-wide text-stone-400">
                      <Briefcase className="h-3 w-3" /> 工作 / 学习里常见
                    </div>
                    <p className="mt-1 text-[9.5px] leading-5 text-stone-600">{dimension.daily_work}</p>
                  </div>
                )}
              </div>
            )}
            {dimension.suggestion && (
              <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-2.5 py-2">
                <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-[#7b6488]" />
                <p className="text-[9.5px] leading-5 text-[#5a4868]"><span className="font-medium">可以试试：</span>{dimension.suggestion}</p>
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{result.disclaimer}</p>
      <button type="button" onClick={onRetake} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-[10px] text-stone-500">
        <RotateCcw className="h-3 w-3" /> 再测一次
      </button>
    </div>
  );
}

function ResultView({ result, onRetake }) {
  if (!result) return null;
  return (
    <div className="space-y-2">
      <PanelCard>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="indigo">{result.category}</Badge>
          <Badge>{result.overall} 分 · 自我观察</Badge>
        </div>
        <div className="mt-1 text-[14px] font-semibold text-stone-900">{result.title} · 结果</div>
        <p className="mt-1 text-[11px] leading-6 text-stone-600">{result.summary}</p>
      </PanelCard>
      {result.dimensions.map((dimension) => (
        <div key={dimension.key} className="rounded-xl border border-stone-100 bg-white px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-stone-800">{dimension.label}</span>
            <div className="flex items-center gap-1">
              <span className="text-[13px] font-semibold text-stone-800">{dimension.score}</span>
              <Badge tone={bandTone(dimension)}>{dimension.band_label}</Badge>
            </div>
          </div>
          <div className="mt-1"><ScoreBar label="" score={dimension.score} tint={["#efe9f2", "#7b6488", "#5a4868"]} /></div>
          <p className="mt-1 text-[10px] leading-5 text-stone-600">{dimension.interpretation}</p>
          {dimension.suggestions?.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {dimension.suggestions.map((item, index) => <li key={index} className="text-[9px] leading-4 text-stone-500">· {item}</li>)}
            </ul>
          )}
        </div>
      ))}
      {result.suggestions?.length > 0 && (
        <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2.5">
          <div className="text-[9px] tracking-widest text-[#4d6180]">可以从这里开始</div>
          <ul className="mt-1 space-y-0.5">
            {result.suggestions.map((item, index) => <li key={index} className="text-[10px] leading-5 text-stone-600">· {item}</li>)}
          </ul>
        </div>
      )}
      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{result.disclaimer}</p>
      <button type="button" onClick={onRetake} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-[10px] text-stone-500">
        <RotateCcw className="h-3 w-3" /> 再测一次
      </button>
    </div>
  );
}

export default function PsychologyTestPanel({ buddy, tint }) {
  const { state, patch } = useBuddyState(buddy.id);
  const savedResults = state?.psychology?.test_results && typeof state.psychology.test_results === "object" ? state.psychology.test_results : {};
  const [activeTest, setActiveTest] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiTopic, setAiTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const [aiSources, setAiSources] = useState([]);
  const [aiCrisis, setAiCrisis] = useState(null);
  const [testMode, setTestMode] = useState("official");

  const isCombo = activeTest?.type === "combo" || activeTest?.type === "choice";
  const comboQuestion = isCombo ? activeTest?.questions?.[0] : null;
  const answeredCount = useMemo(() => {
    if (!activeTest) return 0;
    if (activeTest.type === "combo") {
      const q = activeTest.questions[0];
      const selected = answers[q?.id];
      return Array.isArray(selected) && selected.length === q?.pick ? 1 : 0;
    }
    return Object.keys(answers).length;
  }, [answers, activeTest]);
  const switchMode = (mode) => {
    setTestMode(mode);
    setActiveTest(null);
    setAnswers({});
    setResult(null);
    setAiSources([]);
    setAiNotice("");
    setAiCrisis(null);
  };
  const modeTabs = (
    <PanelCard>
      <div className="flex gap-1 rounded-full bg-stone-100 p-0.5">
        {[{ key: "official", label: "权威题库" }, { key: "original", label: "趣味原创" }, { key: "reading", label: "阅读问答" }].map((item) => (
          <button key={item.key} type="button" onClick={() => switchMode(item.key)} className={`flex-1 rounded-full px-2 py-1.5 text-[10px] font-medium ${testMode === item.key ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}>{item.label}</button>
        ))}
      </div>
      <p className="mt-1 text-[8px] leading-4 text-stone-400">{testMode === "official" ? "基于公开量表与权威框架，可补充自己的具体情境做个性化参考；不做诊断。" : testMode === "reading" ? "把阅读书单、案例和个性化问答合并在这里；说出需求或具体问题，联网找视角。" : "不给你固定题库，根据你输入的主题联网现出趣味题；答案不是符合/不符合，而是组合、排序或情境选择。"}</p>
    </PanelCard>
  );

  const generate = async (override) => {
    const topic = String(override || aiTopic || "").trim();
    if (!topic) {
      toast.info("先说说你想测什么");
      return;
    }
    if (generating) return;
    setGenerating(true);
    setResult(null);
    setAiCrisis(null);
    try {
      const data = await httpRequest("/api/psychology/tests/generate", {
        method: "POST",
        body: { topic },
      });
      const sources = Array.isArray(data.references) ? data.references : [];
      setActiveTest({ ...data.test, sources });
      setAnswers({});
      setAiSources(sources);
      setAiNotice(data.notice || "");
      if (data.test?.generated) toast.success("联网定制测试已生成");
      else toast.info(data.notice || "先为你推荐一套相近的测试");
    } catch (error) {
      if (error?.data?.crisis) {
        setAiCrisis(error.data.crisis);
        toast.error("先照顾此刻的安全");
      } else {
        toast.error(error?.data?.message || error?.message || "这次没有出成题，请稍后再试");
      }
    } finally {
      setGenerating(false);
    }
  };

  const choose = (questionId, value) => setAnswers((current) => ({ ...current, [questionId]: value }));

  const toggleCombo = (questionId, optionId) => {
    setAnswers((current) => {
      const question = activeTest.questions.find((q) => q.id === questionId);
      const selected = Array.isArray(current[questionId]) ? current[questionId] : [];
      const exists = selected.includes(optionId);
      const pick = question?.pick || 0;
      if (activeTest.type === "choice") {
        return { ...current, [questionId]: exists ? [] : [optionId] };
      }
      if (!exists && selected.length >= pick) {
        toast.info(`这道题最多选 ${pick} 项`);
        return current;
      }
      const next = exists ? selected.filter((id) => id !== optionId) : [...selected, optionId];
      return { ...current, [questionId]: next };
    });
  };

  const submit = async () => {
    if (!activeTest || submitting) return;
    if (answeredCount < activeTest.questions.length) {
      toast.info("还有题目没有完成");
      return;
    }
    setSubmitting(true);
    try {
      const generated = Boolean(activeTest.generated);
      const { sources, web_used: webUsed, ...testPayload } = activeTest;
      const data = await httpRequest(
        generated
          ? "/api/psychology/tests/generated/score"
          : `/api/psychology/tests/${encodeURIComponent(activeTest.id)}/score`,
        {
          method: "POST",
          body: generated ? { test: testPayload, answers } : { answers },
        },
      );
      setResult(data.result);
      patch({ psychology: { test_results: { [activeTest.id]: data.result } } });
      toast.success("测试结果已保存到这颗搭子");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "结果暂时算不出来");
    } finally {
      setSubmitting(false);
    }
  };

  const saveNote = async () => {
    if (!result) return;
    try {
      const header = result.type === "combo"
        ? `${result.title} · 选了 ${result.overall} 项`
        : `${result.title} · ${result.overall} 分`;
      const content = `${header}\n\n${result.summary}\n\n${result.dimensions
        .map((item) => [
          `${item.label}：${item.interpretation}`,
          item.daily_life ? `生活里：${item.daily_life}` : "",
          item.daily_work ? `工作/学习里：${item.daily_work}` : "",
          item.suggestion ? `可以试试：${item.suggestion}` : "",
        ].filter(Boolean).join("\n"))
        .join("\n\n")}\n\n${result.disclaimer}`;
      await httpRequest("/api/notes", {
        method: "POST",
        body: {
          title: `心理测试 · ${result.title}`,
          content,
          plain_text: content,
          source_type: "psychology_test",
          tags: ["心理测试", "自我觉察"],
          metadata: { _extraFields: { source: "psychology_test", test_id: result.test_id, overall: result.overall } },
        },
      });
      toast.success("已存为心签");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "心签没有存成");
    }
  };

  if (testMode === "reading") {
    return (
      <div className="space-y-3">
        {modeTabs}
        <PsychologyReadingQa tint={tint} />
      </div>
    );
  }

  if (testMode === "official") {
    return (
      <div className="space-y-3">
        {modeTabs}
        <PsychologyOfficialTests buddy={buddy} tint={tint} />
      </div>
    );
  }

  if (activeTest) {
    return (
      <div className="space-y-3">
        {modeTabs}
        <PanelCard>
          <SectionTitle icon={ClipboardList} extra={<Badge>{answeredCount}/{activeTest.questions.length}</Badge>}>{activeTest.title}</SectionTitle>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            <span className="text-[9px] leading-relaxed text-stone-400">{activeTest.tagline} · {activeTest.minutes} 分钟</span>
            {activeTest.generated && <Badge tone="indigo">联网定制</Badge>}
            {activeTest.fallback && <Badge tone="amber">相近推荐</Badge>}
          </div>
          {aiNotice && <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[9px] leading-5 text-amber-700">{aiNotice}</p>}
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full" style={{ width: `${(answeredCount / Math.max(1, activeTest.questions.length)) * 100}%`, backgroundColor: tint?.[2] || "#5a4868" }} />
          </div>
          <div className="mt-3 space-y-3">
            {activeTest.type === "combo" && comboQuestion ? (
              <div className="rounded-2xl border border-stone-100 bg-white px-4 py-4">
                <div className="text-[12px] font-medium leading-6 text-stone-800">{comboQuestion.text}</div>
                <p className="mt-1 text-[9px] text-stone-400">
                  {activeTest.type === "choice" ? "请选一个最像你的答案" : `请选 ${comboQuestion.pick} 项`}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {comboQuestion.options.map((option) => {
                    const selected = (answers[comboQuestion.id] || []).includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => toggleCombo(comboQuestion.id, option.id)}
                        className={`relative flex flex-col items-center gap-2 rounded-2xl border px-3 py-4 text-center transition-all ${
                          selected
                            ? "border-transparent text-white shadow-sm"
                            : "border-stone-200 bg-white text-stone-600 hover:border-[#cbbfd6]"
                        }`}
                        style={selected ? { backgroundColor: tint?.[2] || "#5a4868" } : undefined}
                      >
                        {selected && (
                          <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-white/90 text-[#5a4868]">
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                        )}
                        <span className="text-2xl">{option.emoji}</span>
                        <span className="text-[10px] font-medium leading-4">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center justify-between text-[9px] text-stone-400">
                  <span>已选 {(answers[comboQuestion.id] || []).length}/{comboQuestion.pick}</span>
                  {(answers[comboQuestion.id] || []).length > comboQuestion.pick && (
                    <span className="text-rose-500">选多了，请取消一项</span>
                  )}
                </div>
              </div>
            ) : (
              activeTest.questions.map((question, index) => (
                <div key={question.id} className="rounded-xl border border-stone-100 bg-white px-3 py-2.5">
                  <div className="text-[11px] font-medium leading-5 text-stone-700">{index + 1}. {question.text}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeTest.scale.map((label, optionIndex) => {
                      const value = optionIndex + 1;
                      const active = answers[question.id] === value;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => choose(question.id, value)}
                          className={`rounded-full border px-2.5 py-1 text-[9px] ${active ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`}
                          style={active ? { backgroundColor: tint?.[2] || "#5a4868" } : undefined}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <TintButton tint={tint} onClick={submit} disabled={submitting || answeredCount < activeTest.questions.length} className="!min-h-[36px] !px-3 text-[10px]">
              {submitting ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <CheckCircle2 className="mr-1 h-3 w-3" />}
              {submitting ? "计分中…" : "看结果"}
            </TintButton>
            <button type="button" onClick={() => { setActiveTest(null); setAnswers({}); setAiSources([]); setAiNotice(""); }} className="rounded-full border border-stone-200 px-3 py-1.5 text-[10px] text-stone-500">返回测试列表</button>
          </div>
          <p className="mt-2 text-[8px] leading-relaxed text-stone-400">{activeTest.disclaimer}</p>
          {aiSources.length > 0 && (
            <div className="mt-2 rounded-xl border border-stone-100 bg-white px-2.5 py-2">
              <div className="flex items-center gap-1 text-[8px] tracking-widest text-stone-400"><Globe2 className="h-3 w-3" /> 联网灵感来源</div>
              <div className="mt-1 space-y-0.5">
                {aiSources.map((source) => (
                  <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="block truncate text-[9px] text-[#6b5a77] underline decoration-[#d8cde0] underline-offset-2">{source.title}</a>
                ))}
              </div>
              <p className="mt-1 text-[8px] leading-4 text-stone-400">来源只作为选题灵感，不是诊断依据。</p>
            </div>
          )}
        </PanelCard>
        {result && (
          <>
            {result.type === "combo" || result.type === "choice" ? (
              <ComboResultView result={result} onRetake={() => { setResult(null); setAnswers({}); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
            ) : (
              <ResultView result={result} onRetake={() => { setResult(null); setAnswers({}); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
            )}
            <button type="button" onClick={saveNote} className="rounded-full bg-[#5a4868] px-4 py-2 text-[10px] font-medium text-white">存为心签</button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {modeTabs}
      <PanelCard>
        <SectionTitle icon={Wand2} extra={<Badge tone="indigo">联网生成 · 原创</Badge>}>测一个你现在的问题</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">这里没有固定题库。输入你最近的工作、关系或生活状态，AI 会联网找视角，为你现出一套趣味非标测试：可能是 6 选 3 的组合题、给选项排序、或情境二选一，答案没有标准对错，只用于自我观察。</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {["工作内耗", "亲密关系", "社交电量", "拖延与自律", "自我价值", "周末怎么过"].map((item) => (
            <button key={item} type="button" onClick={() => { setAiTopic(item); generate(item); }} disabled={generating} className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500 transition-colors hover:border-[#cbbfd6] hover:text-stone-700 disabled:opacity-40">{item}</button>
          ))}
        </div>
        {aiCrisis && (
          <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5">
            <div className="text-[10px] font-semibold text-rose-700">{aiCrisis.title || "先确保你此刻的安全"}</div>
            <p className="mt-1 text-[10px] leading-5 text-stone-700">{aiCrisis.reflection}</p>
            <ul className="mt-1 space-y-0.5">{(aiCrisis.actions || []).map((item, index) => <li key={index} className="text-[9px] leading-4 text-rose-700">· {item}</li>)}</ul>
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <VoiceInput
            value={aiTopic}
            onChange={(value) => setAiTopic(value.slice(0, 120))}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); generate(); } }}
            placeholder="例如：最近一想到上班就耗竭，想看看自己卡在哪"
            inputClassName="px-2.5 py-2 text-[10px]"
            voiceSize="xs"
          />
          <button type="button" onClick={() => generate()} disabled={generating} className="shrink-0 rounded-xl bg-[#5a4868] px-3 text-[10px] font-medium text-white disabled:opacity-50">
            {generating ? "联网出题中…" : "生成测试"}
          </button>
        </div>
      </PanelCard>
      {Object.keys(savedResults).length > 0 && (
        <PanelCard>
          <SectionTitle icon={ClipboardList} extra={<Badge tone="amber">历史记录</Badge>}>做过的趣味测试</SectionTitle>
          <div className="mt-1.5 space-y-1.5">
            {Object.entries(savedResults).slice(0, 5).map(([id, saved]) => (
              <div key={id} className="flex items-center justify-between rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-medium text-stone-800">{saved.title || id}</div>
                  <div className="text-[8px] text-stone-400">{saved.type === "combo" ? `选了 ${saved.overall} 项` : `${saved.overall} 分`} · {String(saved.completed_at || "").slice(5, 10)}</div>
                </div>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              </div>
            ))}
          </div>
        </PanelCard>
      )}
    </div>
  );
}
