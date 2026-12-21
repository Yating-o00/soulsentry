// 共同学习内容编辑弹窗：从学习搭子首页迁移到学习场景后仍可随时调整目标。
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function StudyGoalEditor({ goal, tint, onSave, onClose }) {
  const [draft, setDraft] = useState({ title: goal.title, task: goal.task });
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#231f20]/45 p-4 sm:items-center" onClick={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const title = draft.title.trim();
          const task = draft.task.trim();
          if (!title || !task) return;
          onSave({ ...goal, title, task });
        }}
        className="w-full max-w-md rounded-3xl bg-white p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-stone-900">共同学习内容</h3>
          <button type="button" onClick={onClose} aria-label="关闭" className="rounded-full p-1 text-stone-400 hover:bg-stone-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[10px] text-stone-400">想学什么</span>
            <input
              autoFocus
              value={draft.title}
              onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value.slice(0, 40) }))}
              placeholder="例如：通过雅思 / 学会手机摄影 / 减掉 5 斤"
              className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
            />
          </label>
          <label className="block">
            <span className="text-[10px] text-stone-400">每天做的一件小事</span>
            <input
              value={draft.task}
              onChange={(event) => setDraft((current) => ({ ...current, task: event.target.value.slice(0, 80) }))}
              placeholder="例如：练 20 分钟口语 / 读 10 页"
              className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
            />
          </label>
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-full border border-stone-200 py-2.5 text-sm text-stone-600">取消</button>
          <button type="submit" className="flex-1 rounded-full py-2.5 text-sm font-medium text-white" style={{ backgroundColor: tint?.[2] || "#384877" }}>保存</button>
        </div>
      </form>
    </div>,
    document.body
  );
}
