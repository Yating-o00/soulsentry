import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, Loader2, Save } from "lucide-react";
import { createPageUrl } from "@/utils";

function money(value) {
  const number = Number(value) || 0;
  return number.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

/**
 * 搭子从纸面/手写记账单识别出的账单预览。
 * 金额在服务端重算；needs_review 的条目会高亮，保存前提醒用户核对。
 */
export default function LedgerPreviewCard({ ledger, tint = ["#f7efe4", "#a08452", "#7a5f36"], saving = false, onSave }) {
  if (!ledger) return null;
  const entries = Array.isArray(ledger.entries) ? ledger.entries : [];
  const totals = ledger.totals && typeof ledger.totals === "object" ? ledger.totals : {};
  const warnings = Array.isArray(ledger.warnings) ? ledger.warnings : [];
  const saved = Boolean(ledger.saved_note_id);
  const accent = tint?.[2] || "#7a5f36";
  const reviewCount = entries.filter((entry) => entry.needs_review).length;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#e4d5bb] bg-[#fbf7ef]">
      <div className="flex items-start gap-2 px-3 pt-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#a08452]/12" style={{ color: accent }}>
          <FileText className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium tracking-wide" style={{ color: accent }}>
              账单识别
            </span>
            {ledger.document?.date && (
              <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[9px] text-stone-500">
                {ledger.document.date}
              </span>
            )}
            {ledger.confidence != null && (
              <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[9px] text-stone-500">
                置信度 {Math.round(ledger.confidence * 100)}%
              </span>
            )}
            {reviewCount > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] text-amber-700">
                {reviewCount} 笔待核对
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[10px] leading-4 text-stone-500">
            共 {entries.length} 笔 · 支出 {money(totals.expense)} · 收入 {money(totals.income)} · 结余 {money(totals.balance)}
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="mx-3 mt-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-3 text-[12px] leading-5 text-amber-800">
          <div className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-3.5 w-3.5" /> 没有识别到可入账的明细
          </div>
          <p className="mt-1 text-[11px] leading-5 text-amber-700/90">
            请重拍一张完整、正面、光线均匀、没有反光或遮挡的记账单；手写金额尽量清晰，不要把合计行拍掉。
          </p>
        </div>
      ) : (
        <div className="mx-3 mt-2 max-h-[260px] overflow-y-auto rounded-xl border border-[#e4d5bb]/70 bg-white">
          {entries.map((entry, index) => (
            <div
              key={`${entry.line || index}-${entry.item}-${index}`}
              className={`flex items-start gap-2 px-3 py-2 text-[12px] ${
                index > 0 ? "border-t border-stone-100" : ""
              } ${entry.needs_review ? "bg-amber-50/60" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-stone-700">{entry.item || "未命名账目"}</span>
                  {entry.needs_review && <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-stone-400">
                  {entry.category && <span className="rounded bg-stone-50 px-1 py-0.5">{entry.category}</span>}
                  {entry.date && <span>{entry.date}</span>}
                  {entry.note && <span className="truncate">{entry.note}</span>}
                </span>
              </span>
              <span
                className="shrink-0 text-right text-[12px] font-semibold tabular-nums"
                style={{ color: entry.type === "income" ? "#4f8a7a" : "#b07d4f" }}
              >
                {entry.type === "income" ? "+" : "-"}
                {entry.amount > 0 ? money(entry.amount) : "待核对"}
              </span>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#e4d5bb]/60 bg-[#f7efe4]/60 px-3 py-2 text-[11px] text-stone-500">
            <span>支出 <b className="tabular-nums" style={{ color: "#b07d4f" }}>{money(totals.expense)}</b></span>
            <span>收入 <b className="tabular-nums" style={{ color: "#4f8a7a" }}>{money(totals.income)}</b></span>
            <span className="ml-auto">结余 <b className="tabular-nums text-stone-700">{money(totals.balance)}</b></span>
          </div>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="mx-3 mt-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] leading-5 text-amber-800">
          {warnings.slice(0, 3).map((warning) => (
            <p key={warning} className="flex gap-1.5">
              <span className="shrink-0">·</span>
              <span>{warning}</span>
            </p>
          ))}
        </div>
      )}

      <div className="mt-2.5 flex items-center gap-2 border-t border-[#e4d5bb]/60 px-3 py-2.5">
        <p className="min-w-0 flex-1 text-[10px] leading-4 text-stone-400">
          AI 识别可能有误，请先核对金额；保存后会进入心签账本。
        </p>
        {saved ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-emerald-600">
            <CheckCircle2 className="h-3.5 w-3.5" />
            已保存
            <Link
              to={createPageUrl("Notes")}
              className="inline-flex items-center gap-0.5 font-normal underline underline-offset-2"
            >
              查看账本 <ExternalLink className="h-3 w-3" />
            </Link>
          </span>
        ) : entries.length > 0 ? (
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-medium text-white disabled:opacity-50"
            style={{ background: accent }}
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {saving ? "保存中…" : "保存到账本"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
