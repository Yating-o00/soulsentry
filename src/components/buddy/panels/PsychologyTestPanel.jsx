// 心理测试：原创自评问卷，结果用于自我观察，不作为临床诊断。
import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard, TintButton, useBuddyState } from "./shared";
import { Badge, ScoreBar, SectionTitle } from "./destinyUi";

function bandTone(dimension) {
  if (dimension.negative) {
    if (dimension.band === "high") return "rose";
    if (dimension.band === "low") return "emerald";
    return "amber";
  }
  return dimension.band === "high" ? "emerald" : dimension.band === "low" ? "stone" : "amber";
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
  const [tests, setTests] = useState([]);
  const [category, setCategory] = useState("全部");
  const [loading, setLoading] = useState(true);
  const [activeTest, setActiveTest] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState("");

  useEffect(() => {
    let alive = true;
    httpRequest("/api/psychology/tests")
      .then((data) => { if (alive) setTests(Array.isArray(data.tests) ? data.tests : []); })
      .catch(() => { if (alive) toast.error("测试列表暂时没有加载出来"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const categories = useMemo(() => ["全部", ...new Set(tests.map((test) => test.category))], [tests]);
  const visibleTests = category === "全部" ? tests : tests.filter((test) => test.category === category);

  const start = async (test) => {
    if (starting) return;
    setStarting(test.id);
    setResult(null);
    try {
      const data = await httpRequest(`/api/psychology/tests/${encodeURIComponent(test.id)}`);
      setActiveTest(data.test);
      setAnswers({});
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "这张测试暂时打不开");
    } finally {
      setStarting("");
    }
  };

  const startRandom = () => {
    if (visibleTests.length === 0) return;
    const picked = visibleTests[Math.floor(Math.random() * visibleTests.length)];
    start(picked);
  };

  const choose = (questionId, value) => setAnswers((current) => ({ ...current, [questionId]: value }));

  const submit = async () => {
    if (!activeTest || submitting) return;
    if (answeredCount < activeTest.questions.length) {
      toast.info("还有题目没有完成");
      return;
    }
    setSubmitting(true);
    try {
      const data = await httpRequest(`/api/psychology/tests/${encodeURIComponent(activeTest.id)}/score`, {
        method: "POST",
        body: { answers },
      });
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
      const content = `${result.title} · ${result.overall} 分\n\n${result.summary}\n\n${result.dimensions.map((item) => `${item.label}：${item.score}（${item.band_label}）\n${item.interpretation}`).join("\n\n")}\n\n${result.disclaimer}`;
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

  if (activeTest) {
    return (
      <div className="space-y-3">
        <PanelCard>
          <SectionTitle icon={ClipboardList} extra={<Badge>{answeredCount}/{activeTest.questions.length}</Badge>}>{activeTest.title}</SectionTitle>
          <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">{activeTest.tagline} · {activeTest.minutes} 分钟</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full" style={{ width: `${(answeredCount / Math.max(1, activeTest.questions.length)) * 100}%`, backgroundColor: tint?.[2] || "#5a4868" }} />
          </div>
          <div className="mt-3 space-y-3">
            {activeTest.questions.map((question, index) => (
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
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <TintButton tint={tint} onClick={submit} disabled={submitting || answeredCount < activeTest.questions.length} className="!min-h-[36px] !px-3 text-[10px]">
              {submitting ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <CheckCircle2 className="mr-1 h-3 w-3" />}
              {submitting ? "计分中…" : "看结果"}
            </TintButton>
            <button type="button" onClick={() => { setActiveTest(null); setAnswers({}); }} className="rounded-full border border-stone-200 px-3 py-1.5 text-[10px] text-stone-500">返回测试列表</button>
          </div>
          <p className="mt-2 text-[8px] leading-relaxed text-stone-400">{activeTest.disclaimer}</p>
        </PanelCard>
        {result && (
          <>
            <ResultView result={result} onRetake={() => { setResult(null); setAnswers({}); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
            <button type="button" onClick={saveNote} className="rounded-full bg-[#5a4868] px-4 py-2 text-[10px] font-medium text-white">存为心签</button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={ClipboardList} extra={<Badge tone="amber">原创自评 · 不是临床量表</Badge>}>心理测试</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">每个类别都有多套题库，换一套就像抽一张卡。结果只用于自我观察，不做诊断。</p>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`rounded-full border px-2.5 py-1 text-[9px] ${category === item ? "border-transparent bg-[#5a4868] text-white" : "border-stone-200 text-stone-500"}`}
            >
              {item}
            </button>
          ))}
          <button type="button" onClick={startRandom} disabled={visibleTests.length === 0} className="ml-auto rounded-full border border-[#cbbfd6] px-2.5 py-1 text-[9px] text-[#6b5a77] disabled:opacity-40">
            随机来一套
          </button>
        </div>
      </PanelCard>
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在准备测试…</div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {visibleTests.map((test) => {
            const saved = savedResults[test.id];
            return (
              <button
                key={test.id}
                type="button"
                onClick={() => start(test)}
                className="rounded-2xl border border-stone-100 bg-white px-3 py-3 text-left transition-colors hover:border-[#cbbfd6]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge tone="indigo">{test.category}</Badge>
                      <span className="text-[8px] text-stone-400">{test.question_count} 题 · {test.minutes} 分钟</span>
                    </div>
                    <div className="mt-1 text-[12px] font-semibold text-stone-800">{test.title}</div>
                    <p className="mt-0.5 text-[9px] leading-4 text-stone-500">{test.tagline}</p>
                  </div>
                  {starting === test.id ? <Loader2 className="h-4 w-4 animate-spin text-stone-400" /> : <Sparkles className="h-4 w-4 shrink-0 text-[#7b6488]" />}
                </div>
                {saved && (
                  <div className="mt-2 flex items-center gap-1 text-[9px] text-stone-500">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" /> 上次 {saved.overall} 分 · {String(saved.completed_at || "").slice(5, 10)}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
