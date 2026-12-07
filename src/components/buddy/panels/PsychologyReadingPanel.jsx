// 心理阅读：专业书籍导读、原创慰藉卡片、匿名生活案例。
import React, { useEffect, useState } from "react";
import { BookOpen, Bookmark, Globe2, Loader2, MessageCircleQuestion, Search, Send, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";

const CATEGORIES = ["全部", "情感", "技能", "社交", "成长", "自我觉察"];
const TYPES = [
  { key: "", label: "全部" },
  { key: "book", label: "专业书籍" },
  { key: "comfort", label: "慰藉话语" },
  { key: "case", label: "生活案例" },
];

function EntrySheet({ entry, onClose }) {
  if (!entry) return null;
  const save = async () => {
    try {
      const content = `${entry.title}（${entry.type_label} · ${entry.category}）\n${entry.author ? `作者：${entry.author}\n` : ""}\n${entry.summary}\n\n${entry.key_points?.map((item) => `· ${item}`).join("\n") || ""}\n\n留给自己的问题：${entry.prompt}`;
      await httpRequest("/api/notes", {
        method: "POST",
        body: {
          title: `心理阅读 · ${entry.title}`,
          content,
          plain_text: content,
          source_type: "psychology_reading",
          tags: ["心理阅读", entry.category],
          metadata: { _extraFields: { source: "psychology_reading", entry_id: entry.id } },
        },
      });
      toast.success("已存为心签");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "心签没有存成");
    }
  };
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[86dvh] w-full overflow-y-auto rounded-t-3xl border border-stone-200 bg-[#FDFCF9] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 shadow-2xl sm:max-w-lg sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap gap-1">
              <Badge tone="indigo">{entry.type_label}</Badge>
              <Badge>{entry.category}</Badge>
              <Badge>{entry.minutes} 分钟</Badge>
            </div>
            <h3 className="mt-1.5 text-[16px] font-semibold text-stone-900">{entry.title}</h3>
            {entry.author && <p className="mt-0.5 text-[10px] text-stone-400">{entry.author}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"><X className="h-4 w-4" /></button>
        </div>
        <p className="mt-3 text-[12px] leading-6 text-stone-600">{entry.summary}</p>
        {entry.key_points?.length > 0 && (
          <div className="mt-3 rounded-xl border border-stone-100 bg-white px-3 py-2.5">
            <div className="text-[9px] tracking-widest text-stone-400">可以带走的</div>
            <ul className="mt-1 space-y-1">
              {entry.key_points.map((item, index) => <li key={index} className="text-[11px] leading-5 text-stone-600">· {item}</li>)}
            </ul>
          </div>
        )}
        {entry.prompt && (
          <div className="mt-2 rounded-xl bg-[#f7f2fa] px-3 py-2.5">
            <div className="text-[9px] tracking-widest text-[#7b6488]">留给自己的问题</div>
            <p className="mt-1 text-[11px] leading-5 text-stone-600">{entry.prompt}</p>
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={save} className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#5a4868] px-3 py-2.5 text-[11px] font-medium text-white">
            <Bookmark className="h-3.5 w-3.5" /> 存为心签
          </button>
          <button type="button" onClick={onClose} className="flex-1 rounded-full border border-stone-200 px-3 py-2.5 text-[11px] text-stone-600">继续看</button>
        </div>
      </div>
    </div>
  );
}

export default function PsychologyReadingPanel() {
  const [category, setCategory] = useState("全部");
  const [type, setType] = useState("");
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(null);
  const [need, setNeed] = useState("");
  const [recommendation, setRecommendation] = useState(null);
  const [recommending, setRecommending] = useState(false);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (category !== "全部") params.set("category", category);
    if (type) params.set("type", type);
    if (query.trim()) params.set("q", query.trim());
    httpRequest(`/api/psychology/reading${params.toString() ? `?${params.toString()}` : ""}`)
      .then((data) => { if (alive) setEntries(Array.isArray(data.entries) ? data.entries : []); })
      .catch(() => { if (alive) toast.error("心理阅读暂时没有加载出来"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [category, type, query]);

  const ask = async (override) => {
    const text = String(override || question || "").trim();
    if (!text || asking) {
      if (!text) toast.info("先写下你想问的问题");
      return;
    }
    setAsking(true);
    setAnswer(null);
    try {
      const data = await httpRequest("/api/psychology/reading/ask", {
        method: "POST",
        body: { question: text },
      });
      setAnswer(data.answer);
      setQuestion(text);
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "回答暂时没有准备好");
    } finally {
      setAsking(false);
    }
  };

  const saveAnswerNote = async () => {
    if (!answer) return;
    try {
      const content = `${answer.title}\n\n${answer.answer}\n\n${answer.reflection || ""}\n\n${(answer.steps || []).map((item) => `· ${item}`).join("\n")}\n\n${answer.affirmation || ""}\n\n${(answer.references || []).map((item) => `参考：${item.title} ${item.url}`).join("\n")}`;
      await httpRequest("/api/notes", {
        method: "POST",
        body: {
          title: `心理阅读 · ${answer.title}`.slice(0, 60),
          content,
          plain_text: content,
          source_type: "psychology_reading_answer",
          tags: ["心理阅读", "个性化问答"],
          metadata: { _extraFields: { source: "psychology_reading_answer", web_used: Boolean(answer.web_used) } },
        },
      });
      toast.success("已存为心签");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "心签没有存成");
    }
  };

  const recommend = async (override) => {
    const text = String(override || need || "").trim();
    if (!text || recommending) {
      if (!text) toast.info("先说说你想解决什么");
      return;
    }
    setRecommending(true);
    try {
      const data = await httpRequest("/api/psychology/reading/recommend", {
        method: "POST",
        body: { need: text },
      });
      setRecommendation(data.recommendation);
      setNeed(text);
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "暂时没有找到合适的推荐");
    } finally {
      setRecommending(false);
    }
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={BookOpen} extra={<Badge tone="amber">原创导读 · 不摘录原文</Badge>}>心理阅读</SectionTitle>
        <div className="mt-2 flex flex-wrap gap-1">
          {CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`rounded-full border px-2.5 py-1 text-[9px] ${category === item ? "border-transparent bg-[#5a4868] text-white" : "border-stone-200 text-stone-500"}`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {TYPES.map((item) => (
            <button
              key={item.key || "all"}
              type="button"
              onClick={() => setType(item.key)}
              className={`rounded-full px-2 py-0.5 text-[8px] ${type === item.key ? "bg-stone-800 text-white" : "bg-stone-100 text-stone-500"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center rounded-xl border border-stone-200 px-2.5">
          <Search className="h-3.5 w-3.5 text-stone-300" />
          <input value={query} onChange={(event) => setQuery(event.target.value.slice(0, 60))} placeholder="搜书名、主题或关键词" className="min-w-0 flex-1 px-2 py-2 text-[11px] outline-none" />
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Sparkles}>按我的需求定制</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">说说你最近想解决什么，给你配一本书、一个案例和一段正向文案。</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {["亲密关系怎么相处", "工作很内耗", "总是焦虑", "不敢拒绝别人", "想更了解自己"].map((item) => (
            <button key={item} type="button" onClick={() => { setNeed(item); recommend(item); }} className="rounded-full border border-stone-200 px-2 py-0.5 text-[8px] text-stone-500">{item}</button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            value={need}
            onChange={(event) => setNeed(event.target.value.slice(0, 120))}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); recommend(); } }}
            placeholder="例如：我想知道亲密关系怎么相处，总因为小事冷战"
            className="min-w-0 flex-1 rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] outline-none focus:border-[#7b6488]"
          />
          <button type="button" onClick={() => recommend()} disabled={recommending} className="shrink-0 rounded-xl bg-[#5a4868] px-3 text-[10px] font-medium text-white disabled:opacity-50">{recommending ? "匹配中…" : "给我方案"}</button>
        </div>
        {recommendation && (
          <div className="mt-2 space-y-2 rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-3 py-2.5">
            <p className="text-[10px] leading-5 text-stone-600">{recommendation.summary}</p>
            <ul className="space-y-0.5">{recommendation.plan.map((item, index) => <li key={index} className="text-[9px] leading-4 text-stone-500">· {item}</li>)}</ul>
            <div className="space-y-1">
              {recommendation.entries.map((entry) => (
                <button key={entry.id} type="button" onClick={() => setActive(entry)} className="w-full rounded-lg bg-white px-2.5 py-1.5 text-left">
                  <div className="flex items-center gap-1"><Badge tone="indigo">{entry.type_label}</Badge><span className="text-[10px] font-medium text-stone-700">{entry.title}</span></div>
                  <p className="mt-0.5 text-[8px] leading-4 text-stone-400">{entry.reason}</p>
                </button>
              ))}
            </div>
            <p className="text-[8px] leading-relaxed text-stone-400">{recommendation.disclaimer}</p>
          </div>
        )}
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={MessageCircleQuestion} extra={<Badge tone="emerald">联网检索 · 个性化</Badge>}>问我自己的问题</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">把最近卡住你的具体问题写下来，先联网找专业视角，再结合你的处境回答；通常需要 20-40 秒，不诊断，也不替你做决定。</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {["我总在关系里讨好", "工作让我很内耗", "我总是睡不好", "我不知道自己想要什么"].map((item) => (
            <button key={item} type="button" onClick={() => { setQuestion(item); ask(item); }} disabled={asking} className="rounded-full border border-stone-200 px-2 py-0.5 text-[8px] text-stone-500 disabled:opacity-40">{item}</button>
          ))}
        </div>
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value.slice(0, 300))}
          onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) { event.preventDefault(); ask(); } }}
          rows={3}
          maxLength={300}
          placeholder="例如：每次伴侣不回消息，我就会反复想是不是自己做错了，怎么才能不这么难受？"
          className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] leading-6 outline-none focus:border-[#7b6488]"
        />
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-[8px] text-stone-400">⌘ / Ctrl + Enter 发送</span>
          <button type="button" onClick={() => ask()} disabled={asking} className="inline-flex items-center gap-1 rounded-full bg-[#5a4868] px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50">
            {asking ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            {asking ? "联网回答中…" : "给我个性化回答"}
          </button>
        </div>
        {answer?.risk === "high" && (
          <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5">
            <div className="text-[10px] font-semibold text-rose-700">{answer.title || "先确保你此刻的安全"}</div>
            <p className="mt-1 text-[10px] leading-5 text-stone-700">{answer.answer}</p>
            <ul className="mt-1 space-y-0.5">{(answer.steps || []).map((item, index) => <li key={index} className="text-[9px] leading-4 text-rose-700">· {item}</li>)}</ul>
            <p className="mt-1 text-[8px] text-rose-500">{answer.disclaimer}</p>
          </div>
        )}
        {answer && answer.risk !== "high" && (
          <div className="mt-2 space-y-2 rounded-xl border border-[#d8e6dc] bg-[#f7fbf8] px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1">
              <Badge tone="emerald">个性化回答</Badge>
              {answer.web_used && <Badge>已联网</Badge>}
            </div>
            <div className="text-[12px] font-semibold text-stone-800">{answer.title}</div>
            <p className="whitespace-pre-wrap text-[10px] leading-6 text-stone-600">{answer.answer}</p>
            {answer.reflection && <p className="rounded-lg bg-white px-2.5 py-2 text-[10px] leading-5 text-[#6b5a77]">{answer.reflection}</p>}
            {answer.steps?.length > 0 && (
              <ul className="space-y-0.5">{answer.steps.map((item, index) => <li key={index} className="text-[9px] leading-4 text-stone-500">· {item}</li>)}</ul>
            )}
            {answer.affirmation && <p className="text-[9px] font-medium text-emerald-700">{answer.affirmation}</p>}
            {answer.entries?.length > 0 && (
              <div className="space-y-1">
                <div className="text-[8px] tracking-widest text-stone-400">可以继续读</div>
                {answer.entries.map((entry) => (
                  <button key={entry.id} type="button" onClick={() => setActive(entry)} className="w-full rounded-lg bg-white px-2.5 py-1.5 text-left">
                    <div className="flex items-center gap-1"><Badge tone="indigo">{entry.type_label}</Badge><span className="text-[10px] font-medium text-stone-700">{entry.title}</span></div>
                    <p className="mt-0.5 line-clamp-2 text-[8px] leading-4 text-stone-400">{entry.summary}</p>
                  </button>
                ))}
              </div>
            )}
            {answer.references?.length > 0 && (
              <div className="rounded-lg bg-white px-2.5 py-2">
                <div className="flex items-center gap-1 text-[8px] tracking-widest text-stone-400"><Globe2 className="h-3 w-3" /> 联网来源</div>
                <div className="mt-1 space-y-0.5">
                  {answer.references.map((item) => (
                    <a key={item.url} href={item.url} target="_blank" rel="noreferrer" className="block truncate text-[9px] text-[#6b5a77] underline decoration-[#d8cde0] underline-offset-2">{item.title}</a>
                  ))}
                </div>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <p className="text-[8px] leading-4 text-stone-400">{answer.disclaimer}</p>
              <button type="button" onClick={saveAnswerNote} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500"><Bookmark className="h-3 w-3" /> 存为心签</button>
            </div>
          </div>
        )}
      </PanelCard>

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在找适合你的内容…</div>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-200 px-3 py-6 text-center text-[10px] text-stone-400">暂时没有匹配内容，换个关键词试试。</div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => (
            <button key={entry.id} type="button" onClick={() => setActive(entry)} className="w-full rounded-2xl border border-stone-100 bg-white px-3 py-2.5 text-left transition-colors hover:border-[#cbbfd6]">
              <div className="flex flex-wrap items-center gap-1">
                <Badge tone={entry.type === "comfort" ? "emerald" : entry.type === "case" ? "amber" : "indigo"}>{entry.type_label}</Badge>
                <Badge>{entry.category}</Badge>
                <span className="text-[8px] text-stone-400">{entry.minutes} 分钟</span>
              </div>
              <div className="mt-1 text-[12px] font-semibold text-stone-800">{entry.title}</div>
              {entry.author && <div className="text-[8px] text-stone-400">{entry.author}</div>}
              <p className="mt-0.5 line-clamp-2 text-[10px] leading-5 text-stone-500">{entry.summary}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {(entry.tags || []).slice(0, 4).map((tag) => <span key={tag} className="rounded-full bg-[#f7f2fa] px-1.5 py-0.5 text-[8px] text-[#7b6488]">{tag}</span>)}
              </div>
            </button>
          ))}
        </div>
      )}

      <EntrySheet entry={active} onClose={() => setActive(null)} />
    </div>
  );
}
