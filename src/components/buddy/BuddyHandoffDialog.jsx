// 搭子接力弹窗：把当前搭子的一段产出交给另一颗已认领的搭子继续跟进。
// 用户会先看到将要存进目标搭子的条目，确认后才写入，不做隐式跨搭子同步。
import React, { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Check, Loader2, Plus, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { httpRequest } from "@/api/httpClient";
import { createPageUrl } from "@/utils";
import { extractHandoffItems, listHandoffTargets } from "@/lib/buddyHandoff";

export default function BuddyHandoffDialog({ open, onClose, fromBuddy, mine, sourceText = "", initialTargetId = "", onSent }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const targets = useMemo(() => listHandoffTargets(mine, fromBuddy?.id), [mine, fromBuddy?.id]);
  const [targetId, setTargetId] = useState("");
  const [items, setItems] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [autoPlanning, setAutoPlanning] = useState(false);

  // 每次打开或切换目标：重新按目标搭子的领域提取条目（读书抽书名，其他按重点行）。
  useEffect(() => {
    if (!open) return;
    const preferred = targets.some((item) => item.id === initialTargetId) ? initialTargetId : "";
    const nextId = preferred || (targets.some((item) => item.id === targetId) ? targetId : targets[0]?.id || "");
    if (nextId !== targetId) setTargetId(nextId);
    if (nextId) {
      setItems(extractHandoffItems(sourceText, nextId));
      setDraft("");
    }
    // 切换目标时由点击处理里重算条目；这里只处理打开弹窗和来源内容变化
  }, [open, targets, sourceText, initialTargetId]);

  const target = targets.find((item) => item.id === targetId) || null;

  const addItem = () => {
    const title = draft.trim().replace(/^《|》$/g, "");
    if (!title) return;
    if (items.some((item) => item.title === title)) {
      setDraft("");
      return;
    }
    setItems((cur) => [...cur, { title }].slice(0, 12));
    setDraft("");
  };

  const submit = async () => {
    if (!target || items.length === 0 || sending) return;
    setSending(true);
    try {
      const res = await httpRequest(`/api/buddies/${fromBuddy.id}/handoff`, {
        method: "POST",
        body: {
          to_buddy_id: target.id,
          items,
          source_text: String(sourceText || "").slice(0, 8000),
        },
      });
      queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
      onSent?.(res, target);

      const kitchenTarget = /(厨房|厨|饮食|菜谱|菜单|做饭|烹饪|meal|kitchen|recipe|chef)/i.test(
        `${target.name} ${target.hint || ""}`
      );
      const goTarget = {
        action: {
          label: "去看看",
          onClick: () => navigate(`${createPageUrl("BuddySpace")}?buddy=${encodeURIComponent(target.id)}`),
        },
      };
      if (!kitchenTarget) {
        toast.success(
          res?.applied?.reading_books > 0
            ? `已交给${target.name}，${res.applied.reading_books} 本排进了想读`
            : `已交给${target.name}`,
          goTarget
        );
      } else {
        // 交给厨房不是结束：立刻让厨房搭子把内容排成可执行餐食；失败时仍保留接力卡一键生成。
        setAutoPlanning(true);
        toast.info(`${target.name}正在把交接内容排成一周可执行餐食…`);
        try {
          const planRes = await httpRequest(`/api/buddies/${target.id}/agent`, {
            method: "POST",
            body: { mode: "handoff", payload: { handoff: res.handoff } },
          });
          const plan = planRes?.data;
          if (plan?.sections?.length) {
            const targetState = mine?.buddies?.[target.id]?.state || {};
            const inbox = Array.isArray(targetState.inbox) ? targetState.inbox : [];
            const nextInbox = [
              { ...res.handoff, status: "processed", result: plan, processed_at: new Date().toISOString() },
              ...inbox.filter((item) => item?.id !== res.handoff.id),
            ].slice(0, 20);
            await httpRequest(`/api/buddies/${target.id}/state`, {
              method: "POST",
              body: { patch: { inbox: nextInbox } },
            });
            queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
            toast.success(`${target.name}已生成 ${plan.sections.length} 天可执行安排`, goTarget);
          } else {
            toast.info(`已交给${target.name}，去它的聊天里点「生成可执行方案」`, goTarget);
          }
        } catch (error) {
          toast.info(`已交给${target.name}，去它的聊天里点「生成可执行方案」`, goTarget);
        } finally {
          setAutoPlanning(false);
        }
      }
      onClose?.();
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "交接失败，再试一次");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose?.()}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-[#384877]" />
            交给别的搭子
          </DialogTitle>
          <DialogDescription className="text-xs leading-5 text-stone-500">
            把{fromBuddy?.name || "这颗搭子"}的这段内容交给另一颗搭子继续跟进。只有你确认的条目会被记录。
          </DialogDescription>
        </DialogHeader>

        {targets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 p-5 text-center">
            <p className="text-sm text-stone-500">还没有其他正在陪伴的搭子</p>
            <p className="mt-1 text-xs leading-5 text-stone-400">
              先去搭子 Store 认识一颗，之后再回来接力。
            </p>
            <Link
              to={createPageUrl("BuddyStore")}
              className="mt-3 inline-flex min-h-[36px] items-center rounded-full bg-[#384877] px-4 text-xs font-medium text-white"
            >
              去搭子 Store
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-[11px] tracking-widest text-stone-400">交给哪颗搭子</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {targets.map((item) => {
                  const active = item.id === targetId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTargetId(item.id);
                        setItems(extractHandoffItems(sourceText, item.id));
                        setDraft("");
                      }}
                      className={`flex min-h-[52px] items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? "border-[#384877] bg-[#eef2ff]"
                          : "border-stone-200 bg-white hover:border-stone-300"
                      }`}
                    >
                      <span
                        className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.tint?.[2] || "#384877" }}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-medium text-stone-800">{item.name}</span>
                        <span className="mt-0.5 block line-clamp-2 text-[10px] leading-4 text-stone-400">{item.hint}</span>
                      </span>
                      {active && <Check className="ml-auto mt-0.5 h-3.5 w-3.5 shrink-0 text-[#384877]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <p className="text-[11px] tracking-widest text-stone-400">要交接的内容</p>
                <span className="text-[10px] text-stone-400">{items.length} 条</span>
              </div>
              {items.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {items.map((item) => (
                    <li
                      key={item.title}
                      className="flex items-center gap-2 rounded-lg bg-[#FAF9F7] px-2.5 py-1.5 text-[12px] text-stone-700"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {target?.id === "reading" ? `《${item.title}》` : item.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => setItems((cur) => cur.filter((entry) => entry.title !== item.title))}
                        aria-label={`移除 ${item.title}`}
                        className="shrink-0 rounded-full p-1 text-stone-300 transition-colors hover:text-rose-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-3 text-[12px] leading-5 text-stone-400">
                  这段回复里没有识别到{target?.id === "reading" ? "书名" : "明确条目"}，可以在下面手动补一条。
                </p>
              )}

              <form
                className="mt-2 flex items-center gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  addItem();
                }}
              >
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={target?.id === "reading" ? "补一本书名…" : "补一条要交接的内容…"}
                  maxLength={60}
                  className="h-9 min-w-0 flex-1 rounded-full border border-stone-200 bg-white px-3 text-[16px] text-stone-700 outline-none placeholder:text-stone-400 focus:border-stone-400 sm:text-[12px]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="添加条目"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-stone-200 text-stone-500 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>
            </div>

            {target?.id === "reading" && items.length > 0 && (
              <p className="rounded-xl bg-[#f4f1ea] px-3 py-2 text-[11px] leading-5 text-[#6b5c45]">
                确认后会排进读书搭子的「想读」队列；已经在读或读完的书会自动跳过。
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={sending}
                className="min-h-[42px] flex-1 rounded-full border border-stone-200 text-sm text-stone-600 disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={!target || items.length === 0 || sending}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#384877] text-sm font-medium text-white disabled:opacity-50"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
                {sending ? (autoPlanning ? "厨房正在排餐食…" : "正在交接…") : `交给${target?.name || "搭子"}`}
              </button>
            </div>
            {autoPlanning && (
              <p className="flex items-center gap-1.5 rounded-xl bg-[#f6f8fd] px-3 py-2 text-[10px] leading-relaxed text-[#4d6180]">
                <Loader2 className="h-3 w-3 animate-spin" />
                {target?.name || "厨房搭子"}正在按交接内容排一周可执行餐食，完成后会自动保存到它的接力卡。
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
