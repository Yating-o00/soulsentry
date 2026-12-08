// 命盘建档：简化四柱、五行强弱、日主性格、丙午流年与双人合盘入口。
// 四柱与流年由服务端确定性算法生成；这里只负责展示与触发。
import React, { useState } from "react";
import { CalendarDays, HeartHandshake, Loader2, ScrollText, UserRound } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { normalizeBirthForm, saveBirthProfile } from "@/lib/destinyBuddy";
import { explainBaziPillar, explainElement } from "@/lib/destinyGlossary";
import { PanelCard, TintButton } from "./shared";
import { Badge, BirthFields, SectionTitle } from "./destinyUi";
import { ChengGuSection, DaYunSection, ShenshaSection } from "./BaziExtras";

const PILLAR_LABELS = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
const ELEMENT_COLORS = { 木: "#5f8f6d", 火: "#c56a4a", 土: "#b08a4f", 金: "#8a8f9c", 水: "#4f6f9e" };

function Pillars({ bazi, onExplain }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
      {Object.entries(bazi.pillars || {}).map(([key, pillar]) => (
        <button
          type="button"
          key={key}
          onClick={() => onExplain?.(explainBaziPillar(key, pillar))}
          className="rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2 text-left transition-colors hover:border-[#c9d5ef]"
        >
          <div className="text-[8px] text-stone-400">{PILLAR_LABELS[key]} · 点击解释</div>
          <div className="mt-0.5 text-[16px] font-semibold text-stone-800">{pillar.gan_zhi}</div>
          <div className="mt-0.5 text-[9px] text-stone-500">{pillar.shi_shen || "—"}</div>
          <div className="text-[8px] leading-4 text-stone-400">藏干 {pillar.hidden_stems?.join("、") || "—"}</div>
          <div className="text-[8px] leading-4 text-[#6b5a77]">纳音 {pillar.na_yin || "—"}</div>
        </button>
      ))}
    </div>
  );
}

function FiveElements({ items, onExplain }) {
  return (
    <div className="space-y-1.5">
      {items.map((item) => (
        <button
          type="button"
          key={item.element}
          onClick={() => onExplain?.(explainElement(item))}
          className="flex w-full items-center gap-2 rounded-lg px-0.5 py-0.5 text-left transition-colors hover:bg-stone-50"
        >
          <span className="w-3 text-[10px] font-medium text-stone-600">{item.element}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full" style={{ width: `${Math.max(3, item.pct)}%`, backgroundColor: ELEMENT_COLORS[item.element] || "#8a8f9c" }} />
          </div>
          <span className="w-14 text-right text-[8px] text-stone-400">{item.pct}% · {item.role}</span>
        </button>
      ))}
    </div>
  );
}

function AnnualReport({ report }) {
  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="indigo">{report.year} · {report.year_gan_zhi}</Badge>
          <Badge>{report.ten_god}</Badge>
          <Badge>{report.focus}</Badge>
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{report.summary}</p>
      </div>
      {report.sections.map((section) => (
        <div key={section.title} className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[10px] font-semibold text-stone-800">{section.title}</div>
          <p className="mt-0.5 text-[10px] leading-relaxed text-stone-600">{section.content}</p>
        </div>
      ))}
      <div className="rounded-xl bg-[#FAF9F7] px-3 py-2">
        <div className="text-[9px] tracking-widest text-stone-400">流年重点月份</div>
        <div className="mt-1 space-y-1">
          {report.key_months.map((month) => (
            <div key={month.month} className="text-[9px] leading-relaxed text-stone-500"><span className="font-medium text-stone-700">{month.month}</span> · {month.note}</div>
          ))}
        </div>
      </div>
      <ul className="space-y-0.5">
        {report.advice.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}
      </ul>
      <p className="text-[8px] leading-relaxed text-stone-400">{report.disclaimer}</p>
    </div>
  );
}

function Compatibility({ compatibility }) {
  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-rose-100 bg-rose-50/60 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-stone-800">{compatibility.people[0].name} × {compatibility.people[1].name}</div>
          <div className="flex items-center gap-1">
            <span className="text-[18px] font-semibold text-rose-700">{compatibility.score}</span>
            <Badge tone="rose">{compatibility.level}</Badge>
          </div>
        </div>
        <p className="mt-1 text-[9px] leading-relaxed text-stone-500">传统结构分，不是关系判决。真实关系看沟通、边界和共同经历。</p>
      </div>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {compatibility.people.map((person) => (
          <div key={person.name} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
            <div className="text-[9px] font-medium text-stone-700">{person.name} · 日主{person.day_master}{person.day_element}</div>
            <div className="mt-0.5 text-[10px] text-stone-500">{person.pillars.join(" · ")}</div>
          </div>
        ))}
      </div>
      {compatibility.sections.map((section) => (
        <div key={section.title} className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[10px] font-semibold text-stone-800">{section.title}</div>
          <p className="mt-0.5 text-[10px] leading-relaxed text-stone-600">{section.content}</p>
        </div>
      ))}
      <ul className="space-y-0.5">
        {compatibility.advice.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}
      </ul>
      <p className="text-[8px] leading-relaxed text-stone-400">{compatibility.disclaimer}</p>
    </div>
  );
}

export default function BaziProfilePanel({ birth, tint, onExplain }) {
  const [bazi, setBazi] = useState(null);
  const [baziLoading, setBaziLoading] = useState(false);
  const [annual, setAnnual] = useState(null);
  const [annualLoading, setAnnualLoading] = useState(false);
  const [year, setYear] = useState(2026);
  const [compatOpen, setCompatOpen] = useState(false);
  const [partner, setPartner] = useState(() => normalizeBirthForm({ gender: "male", calendar: "solar", time: "12:00" }));
  const [compatibility, setCompatibility] = useState(null);
  const [compatLoading, setCompatLoading] = useState(false);
  const [error, setError] = useState("");

  const build = async () => {
    if (!birth.date) {
      toast.info("先填写出生日期");
      return;
    }
    setBaziLoading(true);
    setError("");
    try {
      const data = await httpRequest("/api/destiny/bazi", { method: "POST", body: { birth } });
      setBazi(data.bazi);
      saveBirthProfile(birth);
      toast.success("四柱档案已生成");
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "四柱暂时排不出来");
    } finally {
      setBaziLoading(false);
    }
  };

  const buildAnnual = async () => {
    if (!birth.date) {
      toast.info("先填写出生日期");
      return;
    }
    setAnnualLoading(true);
    setError("");
    try {
      const data = await httpRequest("/api/destiny/annual", { method: "POST", body: { birth, year: Number(year) || 2026 } });
      setAnnual(data.report);
      saveBirthProfile(birth);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "流年报告暂时生成不了");
    } finally {
      setAnnualLoading(false);
    }
  };

  const buildCompat = async () => {
    if (!birth.date || !partner.date) {
      toast.info("两个人的出生日期都要填");
      return;
    }
    setCompatLoading(true);
    setError("");
    try {
      const data = await httpRequest("/api/destiny/compat", {
        method: "POST",
        body: { birth_a: birth, birth_b: partner },
      });
      setCompatibility(data.compatibility);
      saveBirthProfile(birth);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "合盘暂时生成不了");
    } finally {
      setCompatLoading(false);
    }
  };

  return (
    <PanelCard>
      <SectionTitle
        icon={UserRound}
        extra={<Badge tone="indigo">年柱立春 · 月柱节气 · 日柱累加</Badge>}
      >
        命盘建档 · 简化四柱
      </SectionTitle>
      <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
        用出生日期与时辰排出四柱：日柱以 2000-01-01 戊午日校准，月柱按节气换月，时柱用五鼠遁；晚子时按次日日柱。五行强弱是权重模型，不是命运结论。
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <TintButton tint={tint} onClick={build} disabled={baziLoading || !birth.date} className="!min-h-[36px] !px-3 text-[10px]">
          {baziLoading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <ScrollText className="mr-1 h-3 w-3" />}
          {baziLoading ? "建档中…" : "建档 · 排四柱"}
        </TintButton>
        <button type="button" onClick={buildAnnual} disabled={annualLoading || !birth.date} className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-600 disabled:opacity-50">
          {annualLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <CalendarDays className="h-3 w-3" />}
          {annualLoading ? "流年生成中…" : Number(year) === 2026 ? "丙午流年报告" : `${year || ""} 流年报告`}
        </button>
        <label className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-2 py-1.5 text-[9px] text-stone-500">
          流年
          <input type="number" min="1900" max="2100" value={year} onChange={(event) => setYear(event.target.value)} className="w-14 rounded border border-stone-200 px-1 py-0.5 text-[10px] outline-none" />
        </label>
        <button type="button" onClick={() => setCompatOpen((open) => !open)} className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-600">
          <HeartHandshake className="h-3 w-3" /> 双人合盘
        </button>
      </div>
      {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}

      {bazi && (
        <div className="mt-3 space-y-2">
          <Pillars bazi={bazi} onExplain={onExplain} />
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[9px] tracking-widest text-stone-400">五行强弱</span>
                <Badge>日主 {bazi.day_master}{bazi.day_master_element} · {bazi.day_master_strength.label}</Badge>
              </div>
              <div className="mt-1.5"><FiveElements items={bazi.five_elements} onExplain={onExplain} /></div>
            </div>
            <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
              <div className="text-[9px] tracking-widest text-stone-400">日主性格</div>
              <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{bazi.day_master_personality}</p>
              <p className="mt-1 text-[8px] text-stone-400">{bazi.month_commander} · 节气{bazi.solar_term}</p>
            </div>
          </div>
          <div className="rounded-xl bg-[#FAF9F7] px-3 py-2 text-[9px] leading-relaxed text-stone-500">
            {bazi.day_master_strength.notes.join("；")}
          </div>
          <ShenshaSection shensha={bazi.shensha} />
          <ChengGuSection chengGu={bazi.cheng_gu} />
          <DaYunSection daYun={bazi.da_yun} />
          <p className="text-[8px] leading-relaxed text-stone-400">{bazi.disclaimer}</p>
        </div>
      )}

      {annual && (
        <div className="mt-3">
          <SectionTitle icon={CalendarDays}>流年报告</SectionTitle>
          <div className="mt-1.5"><AnnualReport report={annual} /></div>
        </div>
      )}

      {compatOpen && (
        <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50/30 px-3 py-2">
          <SectionTitle icon={HeartHandshake} extra={<Badge tone="rose">仅看结构 · 不做关系判决</Badge>}>另一个人的出生信息</SectionTitle>
          <div className="mt-2"><BirthFields value={partner} onChange={setPartner} compact /></div>
          <button type="button" onClick={buildCompat} disabled={compatLoading || !partner.date} className="mt-2 inline-flex items-center gap-1 rounded-full bg-rose-700 px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50">
            {compatLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <HeartHandshake className="h-3 w-3" />}
            {compatLoading ? "合盘中…" : "看合盘"}
          </button>
          {compatibility && <div className="mt-2"><Compatibility compatibility={compatibility} /></div>}
        </div>
      )}
    </PanelCard>
  );
}
