// 搭子分享弹窗：
// - 内置搭子：直接生成认领页分享链接和二维码，朋友打开即可认领同款搭子
// - 自己设计的搭子：生成协同邀请，对方接受后获得共享副本并可进入协同空间
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Copy, Link as LinkIcon, Loader2, Share2, Check } from "lucide-react";
import QRCodeImage from "@/components/ui/QRCode";
import { httpRequest } from "@/api/httpClient";
import { createPageUrl } from "@/utils";
import { inviteCodeFromShareResponse } from "@/lib/buddyInvite";
import { toast } from "sonner";

function copyText(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return Promise.resolve(ok);
  } catch {
    return Promise.resolve(false);
  }
}

export default function BuddyShareDialog({ buddy, open, onClose }) {
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [invite, setInvite] = useState(null);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef(null);

  // 内置搭子不需要生成邀请：直接分享认领页链接，朋友打开就能认领同款搭子。
  const isBuiltin = Boolean(buddy) && !buddy.custom;
  const builtinUrl = useMemo(() => {
    if (!isBuiltin || !buddy?.id) return "";
    const url = new URL(createPageUrl("BuddyClaim"), window.location.origin);
    url.searchParams.set("buddy", buddy.id);
    return url.toString();
  }, [isBuiltin, buddy?.id]);

  const fullUrl = useMemo(() => {
    if (isBuiltin) return builtinUrl;
    const code = inviteCodeFromShareResponse(invite);
    if (!code) return "";
    return `${window.location.origin}/invite/${code}`;
  }, [isBuiltin, builtinUrl, invite]);
  const shareReady = Boolean(fullUrl);

  useEffect(() => {
    setNote("");
    setInvite(null);
    setCopied(false);
    if (copiedTimerRef.current) {
      clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
  }, [open, buddy?.id]);

  const createInvite = async () => {
    if (!buddy?.id || creating) return;
    setCreating(true);
    try {
      const res = await httpRequest(`/api/buddies/${buddy.id}/share`, {
        method: "POST",
        body: { note: note.trim() || undefined },
      });
      setInvite(res);
      toast.success("搭子分享链接已生成");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "生成分享链接失败");
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!fullUrl) return;
    const ok = await copyText(fullUrl);
    if (ok) {
      setCopied(true);
      toast.success("链接已复制");
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopied(false), 2500);
    } else {
      toast.error("复制失败，请长按手动复制");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-[#384877]" />
            分享「{buddy?.name || "搭子"}」
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {isBuiltin
              ? "把链接或二维码发给朋友，对方打开后即可认领同款搭子。"
              : "对方接受邀请后，会获得这颗搭子的共享副本，并可与你一起使用协同空间。"}
          </DialogDescription>
        </DialogHeader>

        {!shareReady ? (
          <div className="space-y-3">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="想对 TA 说的一句话（可选）"
              maxLength={200}
              rows={2}
              className="text-xs resize-none"
            />
            <Button
              className="w-full bg-[#384877] hover:bg-[#2e3a62]"
              onClick={createInvite}
              disabled={creating}
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <LinkIcon className="w-4 h-4 mr-1.5" />}
              {creating ? "生成中…" : "生成邀请链接"}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-3 py-2.5 text-[12px] leading-5 text-[#4d6180]">
              {isBuiltin
                ? `链接发给朋友后，对方打开即可认领「${buddy?.name}」，和你用同款搭子。`
                : `链接发给朋友后，对方打开即可预览并接受；接受后「${buddy?.name}」会出现在 TA 的搭子 Store 里。`}
            </div>

            <div className="flex items-center gap-2">
              <Input
                value={fullUrl}
                readOnly
                onFocus={(e) => e.target.select()}
                className="text-xs h-9"
              />
              <Button
                size="sm"
                className="h-9 shrink-0 bg-[#384877] hover:bg-[#2e3a62]"
                onClick={handleCopy}
              >
                {copied ? <Check className="w-3.5 h-3.5 mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                {copied ? "已复制" : "复制"}
              </Button>
            </div>

            <div className="flex justify-center py-2">
              <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-sm">
                <QRCodeImage value={fullUrl} size={160} className="w-36 h-36" alt="邀请二维码" />
              </div>
            </div>
            <p className="text-center text-[10px] leading-relaxed text-stone-400">
              对方打开链接，或在「搭子 Store → 扫码添加朋友的搭子」里扫描这张码即可
            </p>

            {!isBuiltin && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setInvite(null);
                  setNote("");
                  setCopied(false);
                }}
              >
                生成新的链接
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
