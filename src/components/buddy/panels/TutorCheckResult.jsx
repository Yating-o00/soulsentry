// 教陪搭子拍照批改结果：照片上逐题标注对错 + 底部题数/正确率汇总，
// 全对时可以打开一张学习证书。
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Award, Check, X } from "lucide-react";

function countOf(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : null;
}

function markPosition(mark) {
  // 对错符号放在题目区域右缘稍外一点，尽量不压住孩子的答案
  const left = Math.min(98.5, Math.max(2.5, (Number(mark.x) + Number(mark.w)) * 100 + 1.2));
  const top = Math.min(97.5, Math.max(2.5, (Number(mark.y) + Number(mark.h) / 2) * 100));
  return { left: `${left}%`, top: `${top}%` };
}

function MarkBadge({ status }) {
  if (status === "wrong") {
    return (
      <span className="block -rotate-3 text-rose-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
        <X className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={4} />
      </span>
    );
  }
  if (status === "unclear") {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white/90 bg-amber-500 text-[11px] font-bold text-white shadow-[0_2px_8px_rgba(0,0,0,0.35)] sm:h-6 sm:w-6">?</span>
    );
  }
  return (
    <span className="block -rotate-6 text-emerald-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
      <Check className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={4} />
    </span>
  );
}

function Certificate({ report, assignment, tint, onClose }) {
  const total = countOf(report?.total_count);
  const correct = countOf(report?.correct_count);
  const accuracy = countOf(report?.accuracy);
  const date = new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="relative w-full max-w-sm overflow-hidden rounded-[26px] border border-[#eadfc8] bg-[#fffaf0] px-6 pb-6 pt-7 text-center shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pointer-events-none absolute inset-2 rounded-[20px] border border-[#e6d6b8]" />
        <p className="text-[11px] tracking-[0.45em] text-[#b08968]">全 对 证 书</p>
        <div
          className="mx-auto mt-3 flex h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: tint?.[0] || "#eef5f1", color: tint?.[2] || "#356456" }}
        >
          <Award className="h-7 w-7" />
        </div>
        <h3 className="mt-3 text-lg font-bold text-stone-800">作业批改全对</h3>
        <p className="mt-1 truncate text-xs text-stone-500">{assignment || "今日作业"}</p>
        <div className="relative mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/70 px-3 py-3">
          <div>
            <div className="text-lg font-semibold text-stone-800">{total ?? "—"}</div>
            <div className="text-[10px] text-stone-400">识别题目</div>
          </div>
          <div>
            <div className="text-lg font-semibold text-emerald-600">{correct ?? "—"}</div>
            <div className="text-[10px] text-stone-400">全部正确</div>
          </div>
          <div>
            <div className="text-lg font-semibold text-[#b08968]">{accuracy ?? 100}%</div>
            <div className="text-[10px] text-stone-400">正确率</div>
          </div>
        </div>
        <p className="relative mt-4 text-[10px] leading-5 text-stone-500">
          {report?.encouragement || "认真检查、独立思考，就是今天最棒的进步。"}
        </p>
        <div className="relative mt-4 flex items-center justify-between text-[10px] text-stone-400">
          <span>{date}</span>
          <span>心栈 · 教陪搭子</span>
        </div>
        <button type="button" onClick={onClose} className="relative mt-4 text-[11px] text-stone-500 underline underline-offset-4">
          回到批改结果
        </button>
      </div>
    </div>
  );
}

export default function TutorCheckResult({ open, imageUrl, report, assignment, tint, onClose }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [certificateOpen, setCertificateOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setImageFailed(false);
    setCertificateOpen(false);
  }, [open, imageUrl]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (certificateOpen) setCertificateOpen(false);
      else onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, certificateOpen, onClose]);

  if (!open || !imageUrl) return null;

  const marks = Array.isArray(report?.marks) ? report.marks.filter((item) => item && typeof item === "object") : [];
  const total = countOf(report?.total_count);
  const correct = countOf(report?.correct_count);
  const wrong = countOf(report?.wrong_count);
  const unclear = marks.filter((item) => item.status === "unclear").length;
  const accuracy = countOf(report?.accuracy) ?? (total && correct != null ? Math.round((correct / total) * 100) : null);
  const allCorrect = total != null && total > 0 && correct === total;
  const summaryLine = total != null && correct != null && wrong != null
    ? `共识别出题目 ${total} 道，正确 ${correct} 道，错误 ${wrong} 道，正确率 ${accuracy ?? 0}%`
    : "";

  return createPortal(
    <div className="fixed inset-0 z-[95] flex flex-col bg-[#0d0d10]" role="dialog" aria-modal="true" aria-label="作业拍照批改结果">
      <div className="flex shrink-0 items-start justify-between gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] text-white/85">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">作业批改结果</div>
          {assignment && <div className="mt-0.5 truncate text-[10px] text-white/45">{assignment}</div>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭批改结果"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2">
        <div className="relative inline-block max-w-full">
          {imageFailed ? (
            <div className="rounded-2xl border border-dashed border-white/20 px-8 py-14 text-center text-xs text-white/55">
              照片暂时加载不出来，批改结果仍可查看
            </div>
          ) : (
            <img
              src={imageUrl}
              alt="作业照片"
              onError={() => setImageFailed(true)}
              className="block max-h-[calc(100vh-230px)] max-w-full rounded-lg object-contain"
              style={{ maxHeight: "calc(100dvh - 230px)" }}
            />
          )}
          {!imageFailed && marks.map((mark, index) => (
            <span
              key={`${mark.index || index}-${index}`}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={markPosition(mark)}
            >
              <MarkBadge status={mark.status} />
            </span>
          ))}
        </div>
      </div>

      <div className="shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 text-center text-white">
        {allCorrect && (
          <button
            type="button"
            onClick={() => setCertificateOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-7 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-transform active:scale-[0.98]"
            style={{ backgroundColor: tint?.[2] || "#356456" }}
          >
            <Award className="h-4 w-4" />
            查看证书
          </button>
        )}
        {summaryLine ? (
          <p className="mt-3 text-[13px] font-medium leading-6 text-white/90 sm:text-sm">{summaryLine}</p>
        ) : (
          <p className="mt-3 text-[12px] leading-5 text-white/70">{report?.summary || "这次没有识别出可标注的题目"}</p>
        )}
        {unclear > 0 && <p className="mt-1 text-[10px] text-amber-300/80">另有 {unclear} 道看不清，建议对照原题核对</p>}
        {!imageFailed && marks.length === 0 && total != null && total > 0 && (
          <p className="mt-1 text-[10px] text-white/40">这张照片没有可显示的逐题标注，当前展示统计结果</p>
        )}
        {!imageFailed && marks.length > 0 && total != null && marks.length < total && (
          <p className="mt-1 text-[10px] text-white/40">其中 {marks.length} 道已在照片上标出，其余可对照原题核对</p>
        )}
        {summaryLine && report?.summary && (
          <p className="mx-auto mt-1 max-w-lg text-[10px] leading-4 text-white/45">{report.summary}</p>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[9px] text-white/30">
          <span>识别可能有误，请以孩子和老师核对为准</span>
          <button type="button" onClick={onClose} className="text-[10px] text-white/60 underline underline-offset-2">关闭</button>
        </div>
      </div>

      {certificateOpen && (
        <Certificate report={report} assignment={assignment} tint={tint} onClose={() => setCertificateOpen(false)} />
      )}
    </div>,
    document.body
  );
}
