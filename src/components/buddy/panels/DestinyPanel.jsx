// 命理搭子：确定性排盘 → 情境 Agent → 解读 Agent → 命理知识库。
// 页面只负责展示盘面与解读；排盘由服务端的 iztro / lunar-javascript / qimen-dunjia 完成，
// 解读必须带出处，并明确「传统文化参考、不构成现实决策」。
import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen, Compass, History, Loader2, MapPin, Search, Send, Sparkles, User,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { formatShanghai } from "@/lib/timeCore";
import {
  destinyNowTime, destinyTodayKey, DESTINY_DIMENSION_LABELS, formatScope, loadBirthProfile, normalizeBirthForm, saveBirthProfile,
} from "@/lib/destinyBuddy";
import { explainBaziPillar, explainPalace, explainQimenPalace, explainScope, explainStar } from "@/lib/destinyGlossary";
import { PanelCard, TintButton, useBuddyState } from "./shared";
import AuspiciousPanel from "./AuspiciousPanel";
import BaziProfilePanel from "./BaziProfilePanel";
import LiuyaoPanel from "./LiuyaoPanel";
import MeihuaPanel from "./MeihuaPanel";
import DaliurenPanel from "./DaliurenPanel";
import GanzhiKnowledgePanel from "./GanzhiKnowledgePanel";
import GanzhiChangePanel from "./GanzhiChangePanel";
import DreamPanel from "./DreamPanel";
import DestinyExplainSheet from "./DestinyExplainSheet";
import DestinyKnowledgeVisual from "./DestinyKnowledgeVisual";
import { ChengGuSection, DaYunSection, ShenshaSection } from "./BaziExtras";



const PALACE_ORDER = ["命宫", "兄弟", "夫妻", "子女", "财帛", "疾厄", "迁移", "仆役", "官禄", "田宅", "福德", "父母"];
const QUICK_KNOWLEDGE = [
  "京房的八宫卦与纳甲体系是什么",
  "管辂的易学与占验方法有哪些",
  "京房和管辂的象数传统有什么区别",
  "世应和飞伏在六爻里怎么用",
  "纳甲筮法的五行六亲怎么看",
  "卦气说和六日七分是什么",
  "命宫和身宫的区别",
  "四化里的化忌怎么理解",
  "十神是什么",
  "奇门八门怎么看",
  "梅花易数怎么时间起卦",
  "大六壬三传怎么看",
];

function Badge({ tone = "stone", children }) {
  const cls = tone === "rose"
    ? "border-rose-200 bg-rose-50 text-rose-700"
    : tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-700"
      : tone === "emerald"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : tone === "indigo"
          ? "border-[#c9d5ef] bg-[#f6f8fd] text-[#384877]"
          : "border-stone-200 bg-white text-stone-500";
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-medium ${cls}`}>{children}</span>;
}

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="text-[9px] tracking-wide text-stone-400">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[8px] leading-relaxed text-stone-400">{hint}</span>}
    </label>
  );
}

function SectionTitle({ icon: Icon, children, extra }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 text-[11px] tracking-widest text-stone-400">
        {Icon && <Icon className="h-3 w-3" />} {children}
      </div>
      {extra}
    </div>
  );
}

function ScopeBadge({ label, scope, onExplain }) {
  if (!scope) return null;
  return (
    <button
      type="button"
      onClick={() => onExplain(explainScope(label, scope))}
      className="rounded-xl border border-stone-100 bg-white px-2.5 py-1.5 text-left transition-colors hover:border-[#c9d5ef]"
    >
      <div className="text-[8px] text-stone-400">{label}</div>
      <div className="mt-0.5 text-[11px] font-semibold text-stone-800">{formatScope(scope) || "—"}</div>
      <div className="text-[8px] text-stone-400">{(scope.mutagen || []).join(" · ") || "四化待看"}</div>
    </button>
  );
}

function PalaceCard({ palace, tint, onExplain }) {
  const major = palace.major_stars || [];
  const minor = palace.minor_stars || [];
  return (
    <button
      type="button"
      onClick={() => onExplain(explainPalace(palace))}
      className="rounded-xl border border-stone-100 bg-white p-2 text-left transition-colors hover:border-[#c9d5ef]"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-semibold text-stone-800">{palace.name}</span>
        <span className="text-[8px] text-stone-400">{palace.heavenly_stem}{palace.earthly_branch}</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {major.length > 0 ? major.map((star) => (
          <span key={`${star.name}-${star.brightness}`} className="rounded-full px-1.5 py-0.5 text-[8px]" style={{ background: `${tint?.[1] || "#5b6c9e"}18`, color: tint?.[2] || "#384877" }}>
            {star.name}{star.brightness ? `·${star.brightness}` : ""}{star.mutagen ? `·${star.mutagen}` : ""}
          </span>
        )) : <span className="text-[8px] text-stone-300">空宫 · 借对宫</span>}
      </div>
      {minor.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {minor.slice(0, 3).map((star) => (
            <span key={star.name} className="text-[8px] text-stone-400">{star.name}</span>
          ))}
          {minor.length > 3 && <span className="text-[8px] text-stone-300">+{minor.length - 3}</span>}
        </div>
      )}
      <div className="mt-1 flex items-center justify-between text-[8px] text-stone-300">
        <span>{palace.is_body_palace ? "身宫" : palace.is_original_palace ? "来因宫" : ""}</span>
        <span>点击看解释</span>
      </div>
    </button>
  );
}
function QimenGrid({ qimen, tint, onExplain }) {
  const palaces = qimen?.palaces || [];
  if (palaces.length < 9) {
    return <p className="rounded-xl border border-dashed border-stone-200 px-3 py-2 text-[10px] text-stone-400">这次没有排到奇门时盘：{qimen?.error || "换一个问事时刻试试"}</p>;
  }
  return (
    <div className="grid grid-cols-3 gap-1">
      {palaces.map((palace) => {
        const favorable = ["開門", "休門", "生門"].includes(palace.door);
        const caution = ["死門", "驚門", "傷門"].includes(palace.door);
        return (
          <button
            type="button"
            key={`${palace.index}-${palace.direction}`}
            onClick={() => onExplain(explainQimenPalace(palace))}
            className={`rounded-lg border px-1.5 py-1 text-left ${favorable ? "border-emerald-200 bg-emerald-50/60" : caution ? "border-rose-100 bg-rose-50/40" : "border-stone-100 bg-white"}`}
          >
            <div className="flex items-baseline justify-between">
              <span className="text-[8px] text-stone-400">{palace.direction}</span>
              <span className="text-[8px] text-stone-300">{palace.index === 4 ? "中" : ""}</span>
            </div>
            <div className="text-[10px] font-medium text-stone-700">{palace.door || "—"}</div>
            <div className="text-[8px] leading-4 text-stone-500">{palace.star} · {palace.god}</div>
            <div className="text-[8px] text-stone-400">{palace.heaven_stem}/{palace.earth_stem}</div>
          </button>
        );
      })}
    </div>
  );
}

function DestinationChart({ chart, tint, onExplain }) {
  if (!chart) return null;
  const ziwei = chart.ziwei || {};
  const bazi = chart.bazi || {};
  const horoscope = chart.horoscope || {};
  const qimen = chart.qimen || {};
  const palaces = [...(ziwei.palaces || [])].sort((a, b) => {
    const ai = PALACE_ORDER.indexOf(a.name);
    const bi = PALACE_ORDER.indexOf(b.name);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] tracking-widest text-stone-400">本命盘 · 紫微斗数</div>
            <div className="mt-0.5 text-[13px] font-semibold text-stone-900">{ziwei.solar_date} · {ziwei.time}</div>
            <div className="text-[9px] text-stone-400">农历 {ziwei.lunar_date} · {ziwei.chinese_date}</div>
          </div>
          <div className="flex flex-wrap gap-1">
            <button type="button" onClick={() => onExplain(explainStar({ name: ziwei.soul }, "命主"))} className="inline-flex items-center gap-1 rounded-full border border-[#c9d5ef] bg-[#f6f8fd] px-2 py-0.5 text-[9px] font-medium text-[#384877]">命主 {ziwei.soul || "—"}</button>
            <button type="button" onClick={() => onExplain(explainStar({ name: ziwei.body }, "身主"))} className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[9px] font-medium text-stone-500">身主 {ziwei.body || "—"}</button>
            <button
              type="button"
              onClick={() => onExplain({
                title: ziwei.five_elements_class || "五行局",
                badge: "紫微",
                sections: [{ title: "五行局是什么", content: "五行局是紫微斗数排大限时用到的结构，用来把命盘分成不同节奏。它本身不是好坏判断，要结合命宫、主星和四化一起看。" }],
                disclaimer: chart.disclaimer,
              })}
              className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[9px] font-medium text-stone-500"
            >
              {ziwei.five_elements_class || "—"}
            </button>
            <button
              type="button"
              onClick={() => onExplain(explainPalace((ziwei.palaces || []).find((palace) => palace.name === "命宫")))}
              className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[9px] font-medium text-stone-500"
            >
              命宫 {ziwei.soul_palace_branch || "—"}
            </button>
            <button
              type="button"
              onClick={() => onExplain(explainPalace((ziwei.palaces || []).find((palace) => palace.is_body_palace)))}
              className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[9px] font-medium text-stone-500"
            >
              身宫 {ziwei.body_palace_branch || "—"}
            </button>
          </div>
        </div>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
          <ScopeBadge label="大限" scope={horoscope.decadal} onExplain={onExplain} />
          <ScopeBadge label={`流年 ${chart.target_date || ""}`} scope={horoscope.yearly} onExplain={onExplain} />
          <ScopeBadge label="流日" scope={horoscope.daily} onExplain={onExplain} />
        </div>
      </PanelCard>

      <p className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2 text-[9px] leading-relaxed text-[#4d6180]">
        想看某个词是什么意思？点击十二宫、四柱、运限或奇门格，会打开对应解释；空宫会借对宫参考，不直接下结论。
      </p>

      <PanelCard>
        <SectionTitle icon={Compass}>十二宫</SectionTitle>
        <p className="mt-0.5 text-[8px] leading-relaxed text-stone-400">点任意宫位查看宫位含义、主星、辅星与四化的通俗解释。</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
          {palaces.map((palace) => (
            <PalaceCard
              key={`${palace.index}-${palace.name}`}
              palace={palace}
              tint={tint}
              onExplain={onExplain}
            />
          ))}
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={BookOpen}>八字 · 四柱与十神</SectionTitle>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {Object.entries(bazi.pillars || {}).map(([key, pillar]) => (
            <button
              type="button"
              key={key}
              onClick={() => onExplain(explainBaziPillar(key, {
                gan_zhi: pillar.gan_zhi,
                shi_shen: pillar.shi_shen_gan,
                hidden_stems: pillar.hide_gan,
                na_yin: pillar.na_yin,
                di_shi: pillar.di_shi,
              }))}
              className="rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2 text-left transition-colors hover:border-[#c9d5ef]"
            >
              <div className="text-[8px] text-stone-400">{key === "year" ? "年柱" : key === "month" ? "月柱" : key === "day" ? "日柱" : "时柱"} · 点击解释</div>
              <div className="mt-0.5 text-[15px] font-semibold text-stone-800">{pillar.gan_zhi}</div>
              <div className="mt-0.5 text-[9px] text-stone-500">{pillar.shi_shen_gan || "—"}</div>
              <div className="text-[8px] leading-4 text-stone-400">藏干 {pillar.hide_gan?.join("、") || "—"}</div>
              <div className="text-[8px] leading-4 text-stone-400">{pillar.na_yin} · {pillar.di_shi}</div>
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone="indigo">日主 {bazi.day_master || "—"}</Badge>
          <Badge>大运起排 {bazi.da_yun?.[0]?.gan_zhi || "—"}</Badge>
          <Badge>命宫 {bazi.ming_gong || "—"}</Badge>
          <Badge>身宫 {bazi.shen_gong || "—"}</Badge>
        </div>
        {(bazi.da_yun || []).length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {bazi.da_yun.slice(0, 8).map((item) => (
              <span key={`${item.start_year}-${item.gan_zhi}`} className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-500">{item.start_year} {item.gan_zhi || "—"}</span>
            ))}
          </div>
        )}
      </PanelCard>

      <ShenshaSection shensha={bazi.shensha} />
      <ChengGuSection chengGu={bazi.cheng_gu} />
      <DaYunSection daYun={bazi.da_yun} />

      <PanelCard>
        <SectionTitle
          icon={MapPin}
          extra={<Badge tone="indigo">{qimen.time || ""} · {qimen.yin_yang || ""}{qimen.ju || "?"}局</Badge>}
        >
          奇门时盘
        </SectionTitle>
        <p className="mt-0.5 text-[8px] leading-relaxed text-stone-400">
          值符 {qimen.zhi_fu || "—"} 落 {qimen.zhi_fu_palace || "—"}；值使 {qimen.zhi_shi || "—"} 落 {qimen.zhi_shi_palace || "—"}；绿色为开/休/生门方位。
        </p>
        <div className="mt-2">
          <QimenGrid qimen={qimen} tint={tint} onExplain={onExplain} />
        </div>
      </PanelCard>

      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{chart.disclaimer}</p>
      <p className="text-[8px] text-stone-300">排盘引擎：{chart.engine || "iztro · lunar-javascript · qimen-dunjia"}</p>
    </div>
  );
}

function ContextView({ context }) {
  if (!context) return null;
  return (
    <div className="rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="indigo">情境 Agent</Badge>
        <Badge>{context.question_type || "综合"}</Badge>
        {(context.dimensions || []).map((dimension) => (
          <Badge key={dimension} tone="emerald">{DESTINY_DIMENSION_LABELS[dimension] || dimension}</Badge>
        ))}
        {context.fallback && <Badge tone="amber">关键词回退</Badge>}
      </div>
      {context.main_concern && <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{context.main_concern}</p>}
      {context.reason && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">{context.reason}</p>}
      {(context.focus_palaces || []).length > 0 && <p className="mt-0.5 text-[9px] text-stone-400">重点宫位：{context.focus_palaces.join("、")}</p>}
    </div>
  );
}

function SecurityNote({ reading, entries }) {
  return (
    <div className="space-y-2">
      {(reading?.sources || []).length > 0 && (
        <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[9px] tracking-widest text-stone-400">出处</div>
          <div className="mt-1 space-y-1.5">
            {reading.sources.map((source, index) => (
              <div key={`${source.source}-${source.chapter}-${index}`} className="rounded-lg bg-[#FAF9F7] px-2 py-1.5">
                <div className="text-[10px] font-medium text-stone-700">{source.source} · {source.chapter}</div>
                {source.quote && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">“{source.quote}”</p>}
                {source.meaning && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">{source.meaning}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      {(entries || []).length > 0 && (
        <div className="text-[8px] leading-relaxed text-stone-400">
          本次检索的知识条目：{entries.map((entry) => entry.title).join("、")}
        </div>
      )}
      {reading?.disclaimer && <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{reading.disclaimer}</p>}
    </div>
  );
}

function ReadingView({ reading, entries }) {
  if (!reading) return null;
  const tone = reading.confidence === "high" ? "emerald" : reading.confidence === "low" ? "rose" : "amber";
  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-stone-200 bg-white px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="indigo">解读 Agent</Badge>
          <Badge tone={tone}>可信度 {reading.confidence === "high" ? "较高" : reading.confidence === "low" ? "有限" : "中等"}</Badge>
        </div>
        <div className="mt-1 text-[13px] font-semibold text-stone-900">{reading.title}</div>
        {reading.summary && <p className="mt-1 text-[12px] leading-6 text-stone-700">{reading.summary}</p>}
      </div>
      {(reading.sections || []).map((section, index) => (
        <div key={`${section.title}-${index}`} className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[10px] font-semibold text-stone-800">{index + 1}. {section.title}</div>
          {section.content && <p className="mt-1 whitespace-pre-wrap text-[11px] leading-6 text-stone-600">{section.content}</p>}
          {section.items?.length > 0 && (
            <ul className="mt-0.5 space-y-0.5">
              {section.items.map((item, itemIndex) => <li key={itemIndex} className="text-[11px] leading-6 text-stone-600">· {item}</li>)}
            </ul>
          )}
        </div>
      ))}
      {(reading.actions || []).length > 0 && (
        <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
          <div className="text-[9px] tracking-widest text-[#4d6180]">可以怎么做</div>
          <ul className="mt-0.5 space-y-0.5">
            {reading.actions.map((item, index) => <li key={index} className="text-[11px] leading-6 text-stone-600">· {item}</li>)}
          </ul>
        </div>
      )}
      <SecurityNote reading={reading} entries={entries} />
    </div>
  );
}

export default function DestinyPanel({ buddy, tint, view }) {
  const { state, patch } = useBuddyState(buddy.id);
  const savedDestiny = state?.destiny && typeof state.destiny === "object" ? state.destiny : {};
  const [tab, setTab] = useState("chart");
  const [birth, setBirth] = useState(() => normalizeBirthForm(savedDestiny.birth || loadBirthProfile()));
  const [targetDate, setTargetDate] = useState(destinyTodayKey);
  const [targetTime, setTargetTime] = useState(destinyNowTime);
  const [chart, setChart] = useState(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState("");
  const [question, setQuestion] = useState("");
  const [askMode, setAskMode] = useState("meihua");
  const [knowledgeMode, setKnowledgeMode] = useState("qna");
  const [explain, setExplain] = useState(null);
  const [context, setContext] = useState(null);
  const [reading, setReading] = useState(null);
  const [entries, setEntries] = useState([]);
  const [askLoading, setAskLoading] = useState(false);
  const [askStep, setAskStep] = useState("");
  const [askError, setAskError] = useState("");
  const [knowledgeQuery, setKnowledgeQuery] = useState("");
  const [knowledge, setKnowledge] = useState(null);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [history, setHistory] = useState(() => (Array.isArray(savedDestiny.history) ? savedDestiny.history : []));
  const loadedBirthRef = useRef(false);

  useEffect(() => {
    if (loadedBirthRef.current || !savedDestiny.birth) return;
    loadedBirthRef.current = true;
    setBirth(normalizeBirthForm(savedDestiny.birth));
  }, [savedDestiny.birth]);

  useEffect(() => {
    if (Array.isArray(savedDestiny.history)) setHistory(savedDestiny.history);
  }, [savedDestiny.history]);

  const accent = tint?.[2] || "#384877";
  const activeTab = view || tab;

  const buildChart = async () => {
    if (chartLoading) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birth.date)) {
      toast.info("先选择出生日期；没有出生信息也可以直接问事，用奇门时盘");
      return null;
    }
    setChartLoading(true);
    setChartError("");
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/destiny/chart`, {
        method: "POST",
        body: { birth, target_date: targetDate || undefined, target_time: targetTime || undefined },
      });
      setChart(data.chart);
      patch({ destiny: { birth, last_target: { date: targetDate, time: targetTime } } });
      saveBirthProfile(birth);
      return data.chart;
    } catch (error) {
      setChartError(error?.data?.message || error?.message || "排盘失败，请检查出生日期和时间");
      return null;
    } finally {
      setChartLoading(false);
    }
  };

  const saveHistory = (entry) => {
    const next = [entry, ...history].slice(0, 50);
    setHistory(next);
    patch({ destiny: { birth, history: next } });
  };

  const recordReading = (entry) => saveHistory({
    ...entry,
    birth,
    target_date: entry.target_date || targetDate,
    target_time: entry.target_time || targetTime,
  });

  const ask = async () => {
    const text = question.trim();
    if (!text) {
      toast.info("先写一句你想问的事");
      return;
    }
    if (askLoading) return;
    setAskLoading(true);
    setAskError("");
    setReading(null);
    setEntries([]);
    setContext(null);
    try {
      let currentChart = chart;
      if (!currentChart && birth.date) {
        setAskStep("排盘 Agent");
        currentChart = await buildChart();
      }
      setAskStep("情境 Agent");
      const contextData = await httpRequest(`/api/buddies/${buddy.id}/destiny/context`, {
        method: "POST",
        body: {
          question: text,
          birth,
          chart: currentChart,
          target_date: targetDate || undefined,
          target_time: targetTime || undefined,
        },
      });
      setContext(contextData.context);
      setAskStep("解读 Agent");
      const interpretData = await httpRequest(`/api/buddies/${buddy.id}/destiny/interpret`, {
        method: "POST",
        body: {
          question: text,
          birth,
          chart: currentChart,
          context: contextData.context,
          target_date: targetDate || undefined,
          target_time: targetTime || undefined,
        },
      });
      setReading(interpretData.reading);
      setEntries(interpretData.knowledge || []);
      saveHistory({
        id: `destiny_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        method: "bazi",
        method_label: "命盘问事",
        question: text,
        title: interpretData.reading?.title || "命理解读",
        summary: interpretData.reading?.summary || "",
        dimensions: contextData.context?.dimensions || [],
        sources: (interpretData.reading?.sources || []).map((source) => ({ source: source.source, chapter: source.chapter })),
        birth,
        target_date: targetDate,
        target_time: targetTime,
      });
      toast.success("这次推演已完成");
    } catch (error) {
      setAskError(error?.data?.message || error?.message || "这次推演没有完成，请稍后重试");
    } finally {
      setAskLoading(false);
      setAskStep("");
    }
  };

  const askKnowledge = async (override) => {
    const query = String(override || knowledgeQuery || "").trim().slice(0, 800);
    if (!query) {
      toast.info("输入一个想问的命理问题");
      return;
    }
    if (knowledgeLoading) return;
    setKnowledgeLoading(true);
    setKnowledge(null);
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/destiny/knowledge`, {
        method: "POST",
        body: { query },
      });
      setKnowledge({ ...data, query });
      setKnowledgeQuery(query);
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "问答中心暂时没有返回");
    } finally {
      setKnowledgeLoading(false);
    }
  };

  const loadHistoryEntry = (entry) => {
    setBirth(normalizeBirthForm(entry.birth));
    setTargetDate(entry.target_date || destinyTodayKey());
    setTargetTime(entry.target_time || destinyNowTime());
    setQuestion(entry.question || "");
    setChart(null);
    setReading(null);
    setContext(null);
    const historyMode = { ganzhi_change: "change", dream: "dream" }[entry.method];
    setAskMode(historyMode || (["meihua", "daliuren", "liuyao"].includes(entry.method) ? entry.method : "question"));
    setTab("ask");
  };

  return (
    <div className="space-y-3">
      {activeTab === "chart" && (
        <>
          <PanelCard>
            <SectionTitle icon={User}>出生信息</SectionTitle>
            <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">时间不确定时可先按 12:00 排，解读会标注这是近似盘；出生地时区、真太阳时与农历闰月暂按标准时间处理，严格排盘请以专业排盘结果复核。</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="称呼"><input value={birth.name} onChange={(event) => setBirth((current) => ({ ...current, name: event.target.value.slice(0, 20) }))} placeholder="可选" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="性别"><select value={birth.gender} onChange={(event) => setBirth((current) => ({ ...current, gender: event.target.value }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]"><option value="female">女</option><option value="male">男</option></select></Field>
              <Field label="历法"><select value={birth.calendar} onChange={(event) => setBirth((current) => ({ ...current, calendar: event.target.value }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]"><option value="solar">公历</option><option value="lunar">农历</option></select></Field>
              <Field label={birth.calendar === "lunar" ? "农历日期" : "公历日期"}><input type="date" value={birth.date} onChange={(event) => setBirth((current) => ({ ...current, date: event.target.value }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" /></Field>
              <Field label="出生时间"><input type="time" value={birth.time} onChange={(event) => setBirth((current) => ({ ...current, time: event.target.value || "12:00" }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" /></Field>
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <Field label="观察日期"><input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} className="mt-0.5 rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" /></Field>
              <Field label="观察时刻"><input type="time" value={targetTime} onChange={(event) => setTargetTime(event.target.value || destinyNowTime())} className="mt-0.5 rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" /></Field>
              <button type="button" onClick={() => { setTargetDate(destinyTodayKey()); setTargetTime(destinyNowTime()); }} className="rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-500">用此刻</button>
              <TintButton tint={tint} onClick={buildChart} disabled={chartLoading} className="!min-h-[38px] !px-3 text-[10px]">
                {chartLoading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Compass className="mr-1 h-3 w-3" />}
                {chartLoading ? "排盘中…" : "开始排盘"}
              </TintButton>
            </div>
            {chartError && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{chartError}</p>}
          </PanelCard>
          <BaziProfilePanel birth={birth} tint={tint} onExplain={setExplain} />
          <DestinationChart chart={chart} tint={tint} onExplain={setExplain} />
        </>
      )}

      {activeTab === "ask" && (
        <>
          <PanelCard>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionTitle icon={Sparkles}>问事</SectionTitle>
              <div className="flex flex-wrap gap-0.5 rounded-2xl border border-stone-200 bg-white p-0.5">
                {[{ key: "meihua", label: "梅花易数" }, { key: "daliuren", label: "大六壬" }, { key: "question", label: "命盘问事" }, { key: "liuyao", label: "六爻" }, { key: "change", label: "万象" }, { key: "dream", label: "解梦" }].map((mode) => (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => setAskMode(mode.key)}
                    className={`rounded-full px-2.5 py-1 text-[9px] font-medium ${askMode === mode.key ? "text-white" : "text-stone-500"}`}
                    style={askMode === mode.key ? { backgroundColor: accent } : undefined}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
            {askMode === "question" ? (
              <>
                <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
                  先由情境 Agent 判断这次该看哪些维度，再由解读 Agent 结合盘面和问答中心知识库给出详细、通俗、有出处的解释：会尽量围绕这件事展开现状、关键变量、推进/等待的差别、时间窗口和具体行动。没有出生信息时，以问事时刻的奇门盘为主。
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["今年事业怎么走", "这段关系要不要继续", "最近财务上要注意什么", "这件事现在推进还是再等", "最近总是焦虑怎么调整"].map((item) => (
                    <button key={item} type="button" onClick={() => setQuestion(item)} className={`rounded-full border px-2.5 py-1 text-[9px] ${question === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={question === item ? { backgroundColor: accent } : undefined}>{item}</button>
                  ))}
                </div>
                <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={3} maxLength={800} placeholder="把问题说得具体一点，例如：我已经拿到两个 offer，一个稳定一个成长快，今年更适合选哪个？" className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]" />
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[9px] text-stone-400">
                    {!birth.date ? "未填写出生信息 · 只用奇门时盘" : chart ? "已排本命盘 · 结合流年/流日" : "点推演会自动排盘"}
                  </div>
                  <button type="button" onClick={ask} disabled={askLoading || !question.trim()} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                    {askLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                    {askLoading ? askStep || "推演中…" : "开始推演"}
                  </button>
                </div>
                {askLoading && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {["排盘 Agent", "情境 Agent", "解读 Agent"].map((step) => (
                      <Badge key={step} tone={askStep === step ? "emerald" : "stone"}>{step}</Badge>
                    ))}
                  </div>
                )}
                {askError && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{askError}</p>}
              </>
            ) : askMode === "meihua" ? (
              <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">默认用梅花易数时间起卦，适合一件具体事的快速推演。问题较复杂、涉及多方关系或长期推进时，可切换到「大六壬」专业模式。</p>
            ) : askMode === "daliuren" ? (
              <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">大六壬专业模式会用月将加时排出天地盘、四课、三传与天将，适合多方关系、长期决策与复杂推进；本页为简化专业盘。</p>
            ) : askMode === "change" ? (
              <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">干支易象「万象」用日柱作主象、时柱作客象，再以问题指纹选出变象；任何问题都可以放进象意里看变化，适合整理关系、时机与行动节奏。</p>
            ) : askMode === "dream" ? (
              <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">解梦把传统梦象与心理视角放在一起，先识别梦里的象征与情绪，再回到近期生活的线索；它不是对未来的预告，也不替代睡眠或心理专业帮助。</p>
            ) : (
              <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">铜钱摇六次逐爻成卦；服务端装出本卦与变卦，经文取自《周易》古经，再由解读 Agent 给出白话解释。六爻适合问一件具体、近期、可验证的事。</p>
            )}
          </PanelCard>
          {askMode === "meihua" && (
            <MeihuaPanel
              tint={tint}
              question={question}
              setQuestion={setQuestion}
              onRecord={recordReading}
              onSwitchDaliuren={() => setAskMode("daliuren")}
            />
          )}
          {askMode === "daliuren" && (
            <DaliurenPanel
              tint={tint}
              question={question}
              setQuestion={setQuestion}
              onRecord={recordReading}
              onSwitchMeihua={() => setAskMode("meihua")}
            />
          )}
          {askMode === "liuyao" && <LiuyaoPanel tint={tint} onRecord={recordReading} />}
          {askMode === "change" && (
            <GanzhiChangePanel buddy={buddy} tint={tint} onRecord={recordReading} />
          )}
          {askMode === "dream" && (
            <DreamPanel buddy={buddy} tint={tint} onRecord={recordReading} />
          )}
          {askMode === "question" && (
            <>
              <ContextView context={context} />
              <ReadingView reading={reading} entries={entries} />
              {chart && activeTab === "ask" && (
                <details className="rounded-xl border border-stone-200 bg-white px-3 py-2">
                  <summary className="cursor-pointer text-[10px] text-stone-500">查看这次使用的盘面</summary>
                  <div className="mt-2"><DestinationChart chart={chart} tint={tint} onExplain={setExplain} /></div>
                </details>
              )}
            </>
          )}
        </>
      )}

      {activeTab === "auspicious" && <AuspiciousPanel tint={tint} />}

      {activeTab === "knowledge" && (
        <>
          <PanelCard>
            <SectionTitle icon={BookOpen} extra={<Badge tone="indigo">京房 · 管辂 · 象数问答</Badge>}>命理问答中心</SectionTitle>
            <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
              问任意与命理相关的问题：术语、经典体系、盘面方法、京房八宫纳甲与世应飞伏、管辂风角占候与射覆外应等，搭子会检索高关联知识条目，给出专业、通俗、有出处的解释，并配动态图解。
            </p>
            <div className="mt-2 flex gap-1 rounded-full bg-stone-100 p-0.5">
              {[{ key: "qna", label: "问答中心" }, { key: "ganzhi", label: "干支图谱" }].map((item) => (
                <button key={item.key} type="button" onClick={() => setKnowledgeMode(item.key)} className={`flex-1 rounded-full px-2 py-1.5 text-[9px] font-medium ${knowledgeMode === item.key ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}>{item.label}</button>
              ))}
            </div>
            {knowledgeMode === "qna" && (
              <>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_KNOWLEDGE.map((item) => (
                    <button key={item} type="button" onClick={() => askKnowledge(item)} disabled={knowledgeLoading} className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500 transition-colors hover:border-[#c9d5ef] hover:text-[#384877] disabled:opacity-50">{item}</button>
                  ))}
                </div>
                <div className="mt-2 rounded-xl border border-stone-200 px-2.5 py-2 focus-within:border-[#384877]">
                  <textarea
                    value={knowledgeQuery}
                    onChange={(event) => setKnowledgeQuery(event.target.value.slice(0, 800))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                        event.preventDefault();
                        askKnowledge();
                      }
                    }}
                    rows={3}
                    maxLength={800}
                    placeholder="问任意命理问题，例如：京房八宫卦和纳甲是什么关系？管辂如何用风角与射覆取象？六爻世应怎么判断？…（⌘/Ctrl + Enter 发送）"
                    className="w-full resize-none border-0 bg-transparent p-0 text-[11px] leading-5 text-stone-700 outline-none placeholder:text-stone-400"
                  />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[8.5px] text-stone-400"><Sparkles className="h-2.5 w-2.5" /> 自动检索高关联条目，并生成动态图解与关联追问</span>
                    <button type="button" onClick={() => askKnowledge()} disabled={knowledgeLoading || !knowledgeQuery.trim()} className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                      {knowledgeLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} {knowledgeLoading ? "检索与图解中…" : "开始解答"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </PanelCard>
          {knowledgeMode === "ganzhi" && <GanzhiKnowledgePanel />}
          {knowledgeMode === "qna" && knowledgeLoading && (
            <PanelCard>
              <div className="flex items-center gap-2 py-3 text-[10px] text-stone-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在检索高关联知识条目、生成专业解释与动态图解…
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["检索关联条目", "提炼体系关系", "绘制动态图解", "核对出处"].map((step, index) => (
                  <Badge key={step} tone={index === 0 ? "indigo" : "stone"}>{step}</Badge>
                ))}
              </div>
            </PanelCard>
          )}
          {knowledgeMode === "qna" && !knowledge && !knowledgeLoading && (
            <PanelCard>
              <div className="rounded-xl border border-dashed border-stone-200 bg-[#FAF9F7] px-3 py-5 text-center">
                <Sparkles className="mx-auto h-5 w-5 text-stone-300" />
                <p className="mt-2 text-[11px] font-medium text-stone-600">问一个命理问题，搭子来画图解释</p>
                <p className="mx-auto mt-1 max-w-md text-[9px] leading-relaxed text-stone-400">
                  可以问概念区别、体系源流、经典著作、盘面读法或两个方法的关联。例如「京房八宫和纳甲怎么配合」「管辂的占验体系有什么特点」「世应飞伏在六爻里怎么看」。
                </p>
              </div>
            </PanelCard>
          )}
          {knowledgeMode === "qna" && knowledge && (
            <div className="space-y-2">
              <PanelCard>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="indigo">问答中心 Agent</Badge>
                  <Badge>{knowledge.query}</Badge>
                  {knowledge.failed && <Badge tone="amber">已降级为条目摘要</Badge>}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-relaxed text-stone-700">{knowledge.answer}</p>
                {(knowledge.key_points || []).length > 0 && (
                  <ul className="mt-2 space-y-0.5 rounded-xl bg-[#FAF9F7] px-3 py-2">
                    {knowledge.key_points.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}
                  </ul>
                )}
              </PanelCard>
              {knowledge.visual && <DestinyKnowledgeVisual visual={knowledge.visual} tint={tint} query={knowledge.query} />}
              {(knowledge.related_questions || []).length > 0 && (
                <PanelCard>
                  <SectionTitle icon={Sparkles}>继续追问 · 高关联问题</SectionTitle>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {knowledge.related_questions.map((item) => (
                      <button key={item} type="button" onClick={() => askKnowledge(item)} disabled={knowledgeLoading} className="rounded-full border border-[#d8e2f0] bg-[#f7f9fd] px-2.5 py-1 text-[9px] text-[#384877] transition-colors hover:bg-[#eef3fb] disabled:opacity-50">
                        {item}
                      </button>
                    ))}
                  </div>
                </PanelCard>
              )}
              {(knowledge.related_entries || []).length > 0 && (
                <PanelCard>
                  <SectionTitle icon={BookOpen} extra={<span className="text-[8px] text-stone-400">关联 {knowledge.related_entries.length} 条</span>}>关联知识条目</SectionTitle>
                  <div className="mt-1.5 space-y-1.5">
                    {knowledge.related_entries.map((entry) => (
                      <button key={entry.id} type="button" onClick={() => askKnowledge(entry.title)} disabled={knowledgeLoading} className="w-full rounded-xl border border-stone-100 bg-white px-2.5 py-2 text-left transition-colors hover:border-[#c9d5ef] disabled:opacity-60">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[10px] font-medium text-stone-800">{entry.title}</span>
                          <Badge tone="indigo">{entry.category}</Badge>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[9px] leading-relaxed text-stone-500">{entry.meaning}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className="text-[8px] text-stone-400">{entry.source} · {entry.chapter}</span>
                          {(entry.keywords || []).slice(0, 3).map((keyword) => <span key={keyword} className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[8px] text-stone-400">{keyword}</span>)}
                        </div>
                      </button>
                    ))}
                  </div>
                </PanelCard>
              )}
              <SecurityNote reading={{ sources: knowledge.sources || [], disclaimer: "" }} entries={[]} />
              <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{knowledge.disclaimer}</p>
            </div>
          )}
        </>
      )}

      {activeTab === "history" && (
        <PanelCard>
          <SectionTitle icon={History} extra={<span className="text-[9px] text-stone-400">{history.length} 条</span>}>最近问事记录</SectionTitle>
          {history.length === 0 ? (
            <div className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-6 text-center">
              <History className="mx-auto h-5 w-5 text-stone-300" />
              <p className="mt-2 text-[10px] text-stone-400">还没有推演记录。去「问事」问一个具体问题，结果会自动留在这里。</p>
            </div>
          ) : (
            <div className="mt-2 space-y-1.5">
              {history.map((entry) => (
                <button key={entry.id} type="button" onClick={() => loadHistoryEntry(entry)} className="w-full rounded-xl border border-stone-100 px-2.5 py-2 text-left transition-colors hover:border-stone-300">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1">
                      {entry.method_label && <span className="rounded-full bg-[#f6f8fd] px-1.5 py-0.5 text-[8px] text-[#384877]">{entry.method_label}</span>}
                      <span className="text-[10px] font-medium text-stone-800">{entry.title || entry.question}</span>
                    </div>
                    <span className="text-[8px] text-stone-400">{formatShanghai(entry.at, "MM-dd HH:mm")}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[9px] leading-relaxed text-stone-500">{entry.summary || entry.question}</p>
                  {entry.chart_brief && <p className="mt-0.5 text-[8px] text-stone-400">卦课：{entry.chart_brief}</p>}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(entry.dimensions || []).slice(0, 4).map((dimension) => <span key={dimension} className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[8px] text-stone-500">{DESTINY_DIMENSION_LABELS[dimension] || dimension}</span>)}
                    {(entry.sources || []).slice(0, 2).map((source) => <span key={`${source.source}-${source.chapter}`} className="text-[8px] text-stone-400">{source.source}</span>)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </PanelCard>
      )}
      <DestinyExplainSheet explain={explain} onClose={() => setExplain(null)} />
    </div>
  );
}
