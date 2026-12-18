import React from "react";
import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { bookCoverTheme } from "@/lib/readingStudio";

/**
 * 图书馆里的书籍封面：按书名生成稳定的配色、书脊与几何纹样，
 * 不依赖外部封面图，也能在书架上像一排排实体书一样整齐排列。
 */
export default function BookCover({ title, author = "", badge = "", size = "md", className = "" }) {
  const theme = bookCoverTheme(title);
  const compact = size === "sm";
  return (
    <div
      className={cn(
        "relative aspect-[3/4] w-full select-none overflow-hidden rounded-r-[7px] rounded-l-[3px] text-left shadow-[2px_8px_18px_-8px_rgba(45,32,60,0.55),inset_-2px_0_0_rgba(255,255,255,0.08)] transition-transform duration-200",
        className
      )}
      style={{ background: `linear-gradient(145deg, ${theme.cover} 0%, ${theme.spine} 100%)`, color: theme.ink }}
      aria-hidden="true"
    >
      {/* 书脊与装订线 */}
      <span
        className="absolute inset-y-0 left-0 w-[9%]"
        style={{ background: `linear-gradient(90deg, rgba(0,0,0,0.28), rgba(255,255,255,0.08) 55%, rgba(0,0,0,0.12))` }}
      />
      <span className="absolute inset-y-1 left-[10%] w-px bg-white/15" />
      {/* 右页边与底部书页 */}
      <span className="absolute inset-y-1 right-[3px] w-[2px] rounded-full bg-white/20" />
      <span className="absolute bottom-0 right-1 h-[3px] w-[72%] bg-white/25" />

      {/* 封面纹样 */}
      {theme.pattern === "arch" && (
        <span
          className="absolute left-1/2 top-[15%] h-[38%] w-[52%] -translate-x-1/2 rounded-t-full border-2"
          style={{ borderColor: `${theme.accent}66` }}
        />
      )}
      {theme.pattern === "circle" && (
        <>
          <span
            className="absolute -right-8 top-[8%] h-24 w-24 rounded-full opacity-30"
            style={{ background: theme.accent }}
          />
          <span className="absolute right-[14%] top-[24%] h-10 w-10 rounded-full border" style={{ borderColor: `${theme.accent}77` }} />
        </>
      )}
      {theme.pattern === "lines" && (
        <span className="absolute inset-x-[22%] top-[18%] space-y-1.5">
          {[0, 1, 2, 3].map((index) => (
            <span
              key={index}
              className="block h-px"
              style={{ background: `${theme.accent}55`, width: `${96 - index * 14}%` }}
            />
          ))}
        </span>
      )}
      {theme.pattern === "grid" && (
        <span
          className="absolute inset-x-[24%] top-[16%] h-[36%] opacity-35"
          style={{
            backgroundImage: `linear-gradient(${theme.accent}88 1px, transparent 1px), linear-gradient(90deg, ${theme.accent}88 1px, transparent 1px)`,
            backgroundSize: "14px 14px",
          }}
        />
      )}

      {/* 标签与书名 */}
      <div className="relative flex h-full flex-col pl-[17%] pr-[10%] pt-[13%]">
        <span
          className="inline-flex w-fit items-center gap-0.5 rounded-sm px-1 py-[1px] text-[6px] font-medium uppercase tracking-[0.16em]"
          style={{ background: `${theme.ink}22`, color: `${theme.ink}cc` }}
        >
          <BookOpen className="h-2 w-2" /> {compact ? "READ" : "LIBRARY"}
        </span>
        <span
          className={cn(
            "mt-[12%] line-clamp-4 break-words font-semibold leading-[1.3] tracking-wide",
            compact ? "text-[10px]" : "text-[11px] sm:text-[12px]"
          )}
        >
          {String(title || "未命名").replace(/[《》]/g, "")}
        </span>
        {author && (
          <span className="mt-1 line-clamp-1 text-[7px] opacity-65">{String(author).slice(0, 14)}</span>
        )}
        <span className="mt-auto pb-[10%] text-[6px] tracking-[0.22em] opacity-45">
          {String(title || "").length > 0 ? "心栈藏书" : ""}
        </span>
      </div>

      {badge && (
        <span
          className="absolute right-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[7px] font-semibold shadow-sm"
          style={{ background: theme.ink, color: theme.spine }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}
