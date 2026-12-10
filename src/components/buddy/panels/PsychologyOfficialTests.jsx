// 权威心理题库：公开量表 / 权威框架 + 原创趣味题 + 个性化补充解读。
import React, { useEffect, useMemo, useState } from "react";
import { Bookmark, ChevronRight, Globe2, Loader2, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard, useBuddyState } from "./shared";
import { Badge, ScoreBar, SectionTitle } from "./destinyUi";
import { VoiceTextarea } from "./VoiceInput";

const CATEGORIES = ["全部", "心理健康与情绪量表", "人格测试", "智力与认知测验", "职业与状态评估", "趣味测试"];
const GROUP_LABEL = { 权威量表: "公开量表", 权威框架: "权威框架", 趣味认知: "原创趣味", 原创参考: "原创参考", 趣味娱乐: "非标准化 · 娱乐参考" };

function AuthorityLine({ authority, group }) {
  if (!authority) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1 text-[8px] text-stone-400">
      <Badge tone="indigo">{GROUP_LABEL[group] || "权威框架"}</Badge>
      {authority.url ? (
        <a href={authority.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline decoration-stone-200 underline-offset-2">
          <Globe2 className="h-2.5 w-2.5" /> {authority.name}
        </a>
      ) : <span>{authority.name}</span>}
      <span>· {authority.organization}</span>
    </div>
  );
}

function ResultView({ test, result, note, interpretation, interpreting, onInterpret, onSave, tint }) {
  if (!result) return null;
  return (
    <div className="space-y-2">
      {result.safety && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-rose-700"><ShieldCheck className="h-3 w-3" /> {result.safety.title}</div>
          <p className="mt-1 text-[10px] leading-5 text-stone-700">{result.safety.message}</p>
          <ul className="mt-1 space-y-0.5">{(result.safety.actions || []).map((item, index) => <li key={index} className="text-[9px] leading-4 text-rose-700">· {item}</li>)}</ul>
        </div>
      )}
      <PanelCard>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="indigo">{test.category}</Badge>
          <Badge tone={result.band?.key === "severe" || result.band?.key === "low" ? "amber" : "emerald"}>{result.band?.label || "参考"}</Badge>
          {result.total != null ? <Badge>{result.total}/{result.max_total}</Badge> : <Badge>{result.overall}/100</Badge>}
          {result.type_code && <Badge tone="amber">类型 {result.type_code}</Badge>}
        </div>
        <div className="mt-1 text-[14px] font-semibold text-stone-900">{result.title} · 结果</div>
        <p className="mt-1 text-[11px] leading-6 text-stone-600">{result.summary}</p>
      </PanelCard>
      {result.dimensions?.length > 0 && (
        <div className="space-y-1.5">
          {result.dimensions.map((dimension) => (
            <div key={dimension.key} className="rounded-xl border border-stone-100 bg-white px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[10px] font-medium text-stone-700">{dimension.label}</span>
                <span className="text-[9px] text-stone-400">{dimension.band_label} · {dimension.score}</span>
              </div>
              <div className="mt-1"><ScoreBar label="" score={dimension.score} tint={tint} /></div>
              <p className="mt-1 text-[9px] leading-5 text-stone-500">{dimension.interpretation}</p>
            </div>
          ))}
        </div>
      )}
      {result.suggestions?.length > 0 && (
        <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
          <div className="text-[8px] tracking-widest text-[#4d6180]">可以从这里开始</div>
          <ul className="mt-1 space-y-0.5">{result.suggestions.map((item, index) => <li key={index} className="text-[9px] leading-5 text-stone-600">· {item}</li>)}</ul>
        </div>
      )}
      <div className="rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-3 py-2">
        <div className="text-[8px] tracking-widest text-[#6b5a77]">补充你的具体情境（可选）</div>
        <VoiceTextarea
          value={note}
          onChange={(value) => note.set(value.slice(0, 800))}
          rows={3}
          maxLength={800}
          placeholder="例如：最近刚换工作，睡眠不好，和伴侣冷战……补充内容只用于个性化解读，不参与计分。"
          inputClassName="rounded-lg border-[#e6dcec] bg-white px-2.5 py-2 text-[10px] leading-5"
          voiceSize="xs"
          className="mt-1"
        />
        <button type="button" onClick={onInterpret} disabled={interpreting} className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#5a4868] px-3 py-1.5 text-[9px] font-medium text-white disabled:opacity-50">
          {interpreting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
          {interpreting ? "正在结合你的情况…" : "结合我的情况解读"}
        </button>
      </div>
      {interpretation?.risk === "high" ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-rose-700"><ShieldCheck className="h-3 w-3" /> {interpretation.title || "先确保你此刻的安全"}</div>
          <p className="mt-1 text-[10px] leading-5 text-stone-700">{interpretation.reflection || interpretation.answer}</p>
          <ul className="mt-1 space-y-0.5">{(interpretation.actions || []).map((item, index) => <li key={index} className="text-[9px] leading-4 text-rose-700">· {item}</li>)}</ul>
          <p className="mt-1 text-[8px] text-rose-500">{interpretation.disclaimer}</p>
        </div>
      ) : interpretation ? (
        <PanelCard>
          <div className="flex flex-wrap items-center gap-1.5"><Badge tone="emerald">个性化解读</Badge><Badge>参考</Badge></div>
          <div className="mt-1 text-[13px] font-semibold text-stone-900">{interpretation.title}</div>
          <p className="mt-1 text-[11px] leading-6 text-stone-600">{interpretation.summary}</p>
          {interpretation.interpretation && <p className="mt-1 text-[10px] leading-5 text-stone-500">{interpretation.interpretation}</p>}
          {interpretation.strengths?.length > 0 && (
            <div className="mt-1.5 rounded-lg bg-[#eef7f1] px-2.5 py-1.5">
              <div className="text-[8px] tracking-widest text-emerald-700">你身上的力量</div>
              <ul className="mt-0.5 space-y-0.5">{interpretation.strengths.map((item, index) => <li key={index} className="text-[9px] leading-4 text-emerald-800">· {item}</li>)}</ul>
            </div>
          )}
          {interpretation.growth?.length > 0 && (
            <div className="mt-1.5 rounded-lg bg-[#f7f2fa] px-2.5 py-1.5">
              <div className="text-[8px] tracking-widest text-[#7b6488]">可以练习</div>
              <ul className="mt-0.5 space-y-0.5">{interpretation.growth.map((item, index) => <li key={index} className="text-[9px] leading-4 text-stone-600">· {item}</li>)}</ul>
            </div>
          )}
          {interpretation.steps?.length > 0 && <ul className="mt-1.5 space-y-0.5">{interpretation.steps.map((item, index) => <li key={index} className="text-[9px] leading-5 text-stone-600">· {item}</li>)}</ul>}
          {interpretation.affirmation && <p className="mt-1 text-[9px] font-medium text-emerald-700">{interpretation.affirmation}</p>}
          {interpretation.caveat && <p className="mt-1 text-[8px] leading-4 text-stone-400">{interpretation.caveat}</p>}
        </PanelCard>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onSave} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-[9px] text-stone-500"><Bookmark className="h-3 w-3" /> 存为心签</button>
      </div>
      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[8px] leading-relaxed text-stone-400">{result.disclaimer}</p>
    </div>
  );
}

export default function PsychologyOfficialTests({ buddy, tint }) {
  const { patch } = useBuddyState(buddy.id);
  const [groups, setGroups] = useState([]);
  const [category, setCategory] = useState("全部");
  const [loading, setLoading] = useState(true);
  const [activeTest, setActiveTest] = useState(null);
  const [testLoading, setTestLoading] = useState(false);
  const [answers, setAnswers] = useState({});
  const [note, setNote] = useState("");
  const [result, setResult] = useState(null);
  const [interpretation, setInterpretation] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [interpreting, setInterpreting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    httpRequest("/api/psychology/official-tests")
      .then((data) => { if (alive) setGroups(Array.isArray(data.groups) ? data.groups : []); })
      .catch(() => { if (alive) toast.error("权威题库暂时没有加载出来"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const tests = useMemo(() => groups.flatMap((group) => group.tests || []), [groups]);
  const visible = category === "全部" ? tests : tests.filter((test) => test.category === category);
  const answeredCount = Object.keys(answers).length;
  const allAnswered = activeTest ? activeTest.questions.every((question) => answers[question.id] !== undefined) : false;

  const start = async (test) => {
    if (testLoading) return;
    setTestLoading(true);
    setError("");
    try {
      const data = await httpRequest(`/api/psychology/official-tests/${encodeURIComponent(test.id)}`);
      setActiveTest(data.test);
      setAnswers({});
      setNote("");
      setResult(null);
      setInterpretation(null);
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "测试暂时打不开");
    } finally {
      setTestLoading(false);
    }
  };

  const choose = (questionId, value) => setAnswers((current) => ({ ...current, [questionId]: value }));

  const submit = async () => {
    if (!activeTest || submitting) return;
    if (!allAnswered) {
      toast.info("还有题目没有完成");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const data = await httpRequest(`/api/psychology/official-tests/${encodeURIComponent(activeTest.id)}/score`, {
        method: "POST",
        body: { answers, note },
      });
      setResult(data.result);
      setInterpretation(null);
      patch({ psychology: { official_test_results: { [activeTest.id]: data.result } } });
      toast.success("结果已保存到这颗搭子");
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "结果暂时算不出来");
    } finally {
      setSubmitting(false);
    }
  };

  const askInterpretation = async () => {
    if (!activeTest || !result || interpreting) return;
    setInterpreting(true);
    setError("");
    try {
      const data = await httpRequest(`/api/psychology/official-tests/${encodeURIComponent(activeTest.id)}/interpret`, {
        method: "POST",
        body: { answers, note },
      });
      setResult(data.result);
      setInterpretation(data.interpretation);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "个性化解读暂时没有准备好");
    } finally {
      setInterpreting(false);
    }
  };

  const saveNote = async () => {
    if (!activeTest || !result) return;
    try {
      const content = `${result.title} · ${result.band?.label || "参考"}${result.total != null ? `（${result.total}/${result.max_total}）` : `（${result.overall}/100）`}\n\n${result.summary}\n\n${(result.dimensions || []).map((item) => `${item.label}：${item.score}（${item.band_label}）`).join("\n")}\n\n${interpretation ? `${interpretation.title}\n${interpretation.summary}\n${(interpretation.steps || []).join("\n")}` : ""}\n\n${result.disclaimer}`;
      await httpRequest("/api/notes", {
        method: "POST",
        body: {
          title: `心理测评 · ${result.title}`.slice(0, 60),
          content,
          plain_text: content,
          source_type: "psychology_official_test",
          tags: ["心理测试", testCategory(activeTest), "权威题库"],
          metadata: { _extraFields: { source: "psychology_official_test", test_id: activeTest.id, band: result.band?.key } },
        },
      });
      toast.success("已存为心签");
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "心签没有存成");
    }
  };

  if (activeTest) {
    return (
      <div className="space-y-3">
        <PanelCard>
          <SectionTitle icon={ShieldCheck} extra={<Badge>{answeredCount}/{activeTest.questions.length}</Badge>}>{activeTest.title}</SectionTitle>
          <AuthorityLine authority={activeTest.authority} group={activeTest.group} />
          {activeTest.authority?.note && <p className="mt-1 text-[8px] leading-4 text-stone-400">{activeTest.authority.note}</p>}
          <p className="mt-1 text-[9px] leading-5 text-stone-400">{activeTest.description}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full" style={{ width: `${(answeredCount / Math.max(1, activeTest.questions.length)) * 100}%`, backgroundColor: tint?.[2] || "#5a4868" }} />
          </div>
          <div className="mt-3 space-y-3">
            {activeTest.questions.map((question, index) => {
              const options = question.options || activeTest.scale;
              return (
                <div key={question.id} className="rounded-xl border border-stone-100 bg-white px-3 py-2.5">
                  <div className="text-[11px] font-medium leading-5 text-stone-700">{index + 1}. {question.text}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {options.map((option) => {
                      const value = option.value;
                      const active = answers[question.id] === value;
                      return (
                        <button key={String(value)} type="button" onClick={() => choose(question.id, value)} className={`rounded-full border px-2.5 py-1 text-[9px] ${active ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={active ? { backgroundColor: tint?.[2] || "#5a4868" } : undefined}>
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={submit} disabled={submitting || !allAnswered} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: tint?.[2] || "#5a4868" }}>
              {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {submitting ? "计分中…" : "看结果"}
            </button>
            <button type="button" onClick={() => { setActiveTest(null); setAnswers({}); setResult(null); setInterpretation(null); }} className="rounded-full border border-stone-200 px-3 py-1.5 text-[10px] text-stone-500">返回题库</button>
          </div>
          {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
          <p className="mt-2 text-[8px] leading-relaxed text-stone-400">{activeTest.disclaimer}</p>
        </PanelCard>
        {result && (
          <ResultView
            test={activeTest}
            result={result}
            note={{ value: note, set: setNote }}
            interpretation={interpretation}
            interpreting={interpreting}
            onInterpret={askInterpretation}
            onSave={saveNote}
            tint={tint}
          />
        )}
        {result && (
          <button type="button" onClick={() => { setResult(null); setInterpretation(null); setAnswers({}); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-[9px] text-stone-500"><RotateCcw className="h-3 w-3" /> 再测一次</button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={ShieldCheck} extra={<Badge tone="indigo">在线权威题库</Badge>}>权威心理测评</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">基于公开量表与权威理论框架：心理健康与情绪、人格、认知、职业与状态。结果只作自我观察，不做诊断；可以补充自己的具体情境，获取个性化参考。</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {CATEGORIES.map((item) => (
            <button key={item} type="button" onClick={() => setCategory(item)} className={`rounded-full border px-2.5 py-1 text-[9px] ${category === item ? "border-transparent bg-[#5a4868] text-white" : "border-stone-200 text-stone-500"}`}>{item}</button>
          ))}
        </div>
      </PanelCard>
      {loading ? (
        <div className="flex items-center gap-2 py-5 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在打开题库…</div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {visible.map((test) => (
            <button key={test.id} type="button" onClick={() => start(test)} disabled={testLoading} className="rounded-2xl border border-stone-100 bg-white px-3 py-3 text-left transition-colors hover:border-[#cbbfd6] disabled:opacity-60">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge tone="indigo">{test.category}</Badge>
                    <span className="text-[8px] text-stone-400">{test.question_count} 题 · {test.minutes} 分钟</span>
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-stone-800">{test.title}</div>
                  <p className="mt-0.5 text-[9px] leading-4 text-stone-500">{test.tagline}</p>
                  <AuthorityLine authority={test.authority} group={test.group} />
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function testCategory(test) {
  return test?.category || "心理测试";
}
