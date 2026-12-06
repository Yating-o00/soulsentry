// 搭子分享弹窗：
// - 内置搭子：直接生成认领页分享链接和二维码，朋友打开即可认领同款搭子
// - 自己设计的搭子：生成协同邀请，对方接受后获得共享副本并可进入协同空间
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const [creating, setCreating] = useState(false);
  const [invite, setInvite] = useState(null);
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const copiedTimerRef = useRef(null);
  const autoKeyRef = useRef("");

  // 内置搭子不需要生成邀请：直接分享认领页链接，朋友打开就能认领同款搭子。
  const isBuiltin = Boolean(buddy) && !buddy.custom;
  const builtinUrl = useMemo(() => {
    if (!isBuiltin || !buddy?.id) return "";
    return new URL(`/buddy-preview/${encodeURIComponent(buddy.id)}`, window.location.origin).toString();
  }, [isBuiltin, buddy?.id]);

  const fullUrl = useMemo(() => {
    if (isBuiltin) return builtinUrl;
    const code = inviteCodeFromShareResponse(invite);
    if (!code) return "";
    return `${window.location.origin}/invite/${code}`;
  }, [isBuiltin, builtinUrl, invite]);
  const shareReady = Boolean(fullUrl);
  const inviteCode = isBuiltin ? "" : inviteCodeFromShareResponse(invite);

  useEffect(() => {
    setInvite(null);
    setCopied(false);
    setCodeCopied(false);
    autoKeyRef.current = "";
    if (copiedTimerRef.current) {
      clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
  }, [open, buddy?.id]);

  const createInvite = async ({ silent = false } = {}) => {
    if (!buddy?.id || creating) return;
    setCreating(true);
    try {
      const res = await httpRequest(`/api/buddies/${buddy.id}/share`, {
        method: "POST",
        body: {},
      });
      setInvite(res);
      if (!silent) toast.success("搭子分享链接已生成");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "生成分享链接失败");
    } finally {
      setCreating(false);
    }
  };

  // 点分享即生成：自定义搭子打开弹窗就请求邀请链接/邀请码，不再让用户多点一次。
  useEffect(() => {
    if (!open || isBuiltin || !buddy?.id) return;
    if (autoKeyRef.current === buddy.id) return;
    autoKeyRef.current = buddy.id;
    createInvite({ silent: true });
  }, [open, isBuiltin, buddy?.id]);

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

  const handleCopyCode = async () => {
    if (!inviteCode) return;
    const ok = await copyText(inviteCode);
    if (ok) {
      setCodeCopied(true);
      toast.success("邀请码已复制");
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCodeCopied(false), 2500);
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
        </DialogHeader>

        {!shareReady ? (
          <div className="space-y-3">
            {creating ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-3 py-8 text-center">
                <Loader2 className="h-5 w-5 animate-spin text-[#384877]" />
                <p className="text-[12px] text-[#4d6180]">正在生成邀请链接和邀请码…</p>
              </div>
            ) : (
              <Button
                className="w-full bg-[#384877] hover:bg-[#2e3a62]"
                onClick={() => createInvite()}
              >
                <LinkIcon className="w-4 h-4 mr-1.5" />
                重新生成邀请链接
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {inviteCode && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-[10px] text-amber-700">邀请码</div>
                  <div className="mt-0.5 truncate font-mono text-[14px] font-semibold tracking-wide text-stone-800">{inviteCode}</div>
                </div>
                <Button size="sm" variant="outline" className="h-8 shrink-0 border-amber-300 text-amber-800" onClick={handleCopyCode}>
                  {codeCopied ? <Check className="w-3.5 h-3.5 mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                  {codeCopied ? "已复制" : "复制邀请码"}
                </Button>
              </div>
            )}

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
            {!isBuiltin && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => createInvite()}
              >
                重新生成邀请链接
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
