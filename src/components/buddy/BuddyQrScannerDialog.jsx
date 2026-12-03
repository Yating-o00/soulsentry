// 搭子 Store 扫码添加：扫描朋友分享的搭子二维码，
// 自定义搭子走 /invite/:code 接受共享副本，内置搭子走认领页直接认领；
// 同时支持上传二维码截图、拍照识别和粘贴分享链接。
import React, { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, ImageUp, Keyboard, Loader2, QrCode } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseBuddyShareTarget } from "@/lib/buddyInvite";

const SCAN_INTERVAL_MS = 280;
const MAX_IMAGE_SIDE = 1200;

function stopStream(stream) {
  try {
    stream?.getTracks?.().forEach((track) => track.stop());
  } catch (_error) {
    // 关闭页面/权限回收时忽略
  }
}

export default function BuddyQrScannerDialog({ open, onClose, onScan }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const scanStateRef = useRef({ running: false, done: false, lastValue: "", lastAt: 0 });
  const finishRef = useRef(null);
  const handleValueRef = useRef(null);
  const fileRef = useRef(null);
  const cameraFileRef = useRef(null);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [manual, setManual] = useState("");

  const stopCamera = useCallback(() => {
    scanStateRef.current.running = false;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const stream = streamRef.current;
    streamRef.current = null;
    stopStream(stream);
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const finish = useCallback((target) => {
    if (!target || scanStateRef.current.done) return;
    scanStateRef.current.done = true;
    stopCamera();
    onScan?.(target);
  }, [onScan, stopCamera]);
  finishRef.current = finish;

  const handleValue = useCallback((value) => {
    const target = parseBuddyShareTarget(value);
    if (!target) {
      const now = Date.now();
      const state = scanStateRef.current;
      // 同一个无关二维码不反复弹提示，但允许用户换一张继续扫。
      if (value !== state.lastValue || now - state.lastAt > 2500) {
        state.lastValue = value;
        state.lastAt = now;
        toast.info("这不是搭子分享二维码，请扫描朋友分享的搭子二维码");
      }
      return false;
    }
    finish(target);
    return true;
  }, [finish]);
  handleValueRef.current = handleValue;

  const decodeBlob = useCallback(async (file) => {
    if (!file) return;
    setUploading(true);
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
      if (!result?.data) {
        toast.info("图片里没有识别到二维码，换一张更清晰的截图试试");
        return;
      }
      handleValueRef.current?.(result.data);
    } catch (_error) {
      toast.error("图片读取失败，换一张截图再试");
    } finally {
      URL.revokeObjectURL(url);
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
      if (cameraFileRef.current) cameraFileRef.current.value = "";
    }
  }, []);

  // 打开时启动摄像头和后置镜头；关闭/切换页面立即释放。
  useEffect(() => {
    if (!open) return undefined;
    setManual("");
    setCameraError("");
    scanStateRef.current = { running: true, done: false, lastValue: "", lastAt: 0 };
    let cancelled = false;

    const start = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) setCameraError("当前浏览器不支持摄像头，可以上传二维码截图或粘贴邀请链接");
        return;
      }
      setStarting(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (cancelled) {
          stopStream(stream);
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play?.().catch?.(() => {});
        }
        if (!scanStateRef.current.running) return;
        timerRef.current = setInterval(() => {
          if (!scanStateRef.current.running) return;
          const video = videoRef.current;
          if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
          const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
          const width = Math.max(1, Math.round(video.videoWidth * scale));
          const height = Math.max(1, Math.round(video.videoHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, width, height);
          const pixels = ctx.getImageData(0, 0, width, height);
          const result = jsQR(pixels.data, width, height, { inversionAttempts: "attemptBoth" });
          if (result?.data) handleValueRef.current?.(result.data);
        }, SCAN_INTERVAL_MS);
      } catch (error) {
        if (cancelled) return;
        const name = error?.name || "";
        setCameraError(
          name === "NotAllowedError" || name === "SecurityError"
            ? "需要摄像头权限才能扫码；也可以在下方上传二维码截图"
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? "没有找到可用的摄像头，可以上传二维码截图"
              : "摄像头启动失败，可以上传二维码截图或粘贴邀请链接"
        );
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, stopCamera]);

  const submitManual = () => {
    const target = parseBuddyShareTarget(manual);
    if (!target) {
      toast.info("请输入完整的搭子分享链接或邀请码");
      return;
    }
    finishRef.current?.(target);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose?.()}>
      <DialogContent className="max-w-sm max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#384877]" />
            扫码添加搭子
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-stone-500">
            扫描朋友分享的搭子二维码：内置搭子直接认领，自定义搭子接受后作为共享副本放进你的 Store。
          </DialogDescription>
        </DialogHeader>

        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-stone-900">
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            playsInline
            muted
            autoPlay
            aria-label="扫码摄像头画面"
          />
          {!cameraError && (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute inset-[12%] rounded-2xl border-2 border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]" />
              <div className="absolute left-1/2 top-[12%] h-[2px] w-[76%] -translate-x-1/2 animate-pulse bg-emerald-300/90" />
              <div className="absolute inset-x-0 bottom-3 text-center text-[10px] text-white/85">
                把搭子二维码放进框内
              </div>
            </div>
          )}
          {starting && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-stone-900/55 text-white">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-[11px]">正在打开摄像头…</span>
            </div>
          )}
          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-stone-900 px-6 text-center text-white/90">
              <Camera className="h-6 w-6 opacity-70" />
              <p className="text-[11px] leading-relaxed">{cameraError}</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 text-xs"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ImageUp className="mr-1.5 h-4 w-4" />}
            {uploading ? "识别中…" : "上传二维码截图"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10 text-xs"
            onClick={() => cameraFileRef.current?.click()}
            disabled={uploading}
          >
            <Camera className="mr-1.5 h-4 w-4" />
            拍照识别
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => decodeBlob(event.target.files?.[0])}
        />
        <input
          ref={cameraFileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(event) => decodeBlob(event.target.files?.[0])}
        />

        <div className="space-y-1.5">
          <div className="flex items-center gap-1 text-[10px] tracking-wide text-stone-400">
            <Keyboard className="h-3 w-3" /> 或粘贴朋友发来的分享链接 / 邀请码
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={manual}
              onChange={(event) => setManual(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  submitManual();
                }
              }}
              placeholder="粘贴分享链接或邀请码"
              className="h-9 text-xs"
            />
            <Button
              type="button"
              className="h-9 shrink-0 bg-[#384877] text-xs hover:bg-[#2e3a62]"
              disabled={!manual.trim()}
              onClick={submitManual}
            >
              打开
            </Button>
          </div>
        </div>

        <p className="text-center text-[10px] leading-relaxed text-stone-400">
          二维码只用于打开邀请页，不会上传或保存摄像头画面。
        </p>
      </DialogContent>
    </Dialog>
  );
}
