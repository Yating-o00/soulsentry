import React from "react";
import { Loader2 } from "lucide-react";

export const OPS_BLUE = "#384877";

export const inputClass = "w-full rounded-xl border border-[#c9d5ef] bg-white px-3 py-2 text-sm text-[#384877] outline-none transition-colors placeholder:text-[#384877]/35 focus:border-[#384877]";
export const textareaClass = `${inputClass} resize-y leading-6`;
export const selectClass = inputClass;

export function OpsCard({ title, subtitle, icon: Icon, action, children, className = "" }) {
  return (
    <section className={`rounded-2xl border border-[#c9d5ef] bg-white p-4 sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {title && (
              <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#384877]">
                {Icon && <Icon className="h-4 w-4 shrink-0" />}
                {title}
              </h2>
            )}
            {subtitle && <p className="mt-1 text-xs leading-5 text-[#384877]/55">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Pill({ children, tone = "blue", className = "" }) {
  const tones = {
    blue: "bg-[#EEF2FF] text-[#384877]",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
    gray: "bg-stone-100 text-stone-600",
    purple: "bg-purple-50 text-purple-700",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${tones[tone] || tones.blue} ${className}`}>
      {children}
    </span>
  );
}

export function BusyButton({ busy, children, variant = "primary", className = "", disabled, ...rest }) {
  const styles = {
    primary: "bg-[#384877] text-white hover:bg-[#2e3a62]",
    outline: "border border-[#c9d5ef] bg-white text-[#384877] hover:bg-[#F4F6FB]",
    ghost: "text-[#384877]/70 hover:bg-[#F4F6FB]",
    danger: "border border-rose-200 bg-white text-rose-600 hover:bg-rose-50",
  };
  return (
    <button
      type="button"
      {...rest}
      disabled={busy || disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant] || styles.primary} ${className}`}
    >
      {busy && <Loader2 className="h-3 w-3 animate-spin" />}
      {children}
    </button>
  );
}

export function EmptyState({ children }) {
  return (
    <p className="rounded-xl border border-dashed border-[#c9d5ef] bg-[#F8FAFE] px-4 py-6 text-center text-xs text-[#384877]/45">
      {children}
    </p>
  );
}

export function fmtNumber(value) {
  const number = Number(value) || 0;
  return number.toLocaleString("zh-CN");
}

export function fmtRate(value) {
  const number = Number(value) || 0;
  return `${number}%`;
}

export function fmtDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export async function copyToClipboard(text) {
  const value = String(text || "");
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (_error) {
    // 回退到 textarea 复制
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch (_error) {
    return false;
  }
}

export function recordTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}
