import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { buildApiUrl, getAccessToken } from "@/api/httpClient";
import { encodeWav16k } from "@/lib/audioWav";

/**
 * 浏览器自带 SpeechRecognition 在国内网络经常不可用（依赖 Google 语音服务）。
 * 这里用 getUserMedia 录一小段音频，转成 16k WAV 交给后端阿里云一句话识别，
 * 返回的文本再交给调用方校准/填充输入框。
 */
export function useSpeechRecorder({ onText, maxSeconds = 45 } = {}) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const onTextRef = useRef(onText);
  const audioRef = useRef(null);
  const stopTimerRef = useRef(null);
  const stoppingRef = useRef(false);
  const stopRef = useRef(null);

  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  const supported = typeof window !== "undefined"
    && !!navigator.mediaDevices?.getUserMedia
    && typeof (window.AudioContext || window.webkitAudioContext) !== "undefined";

  const cleanupAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return null;
    audioRef.current = null;
    try { audio.processor.disconnect(); } catch (_error) { /* ignore */ }
    try { audio.source.disconnect(); } catch (_error) { /* ignore */ }
    try { audio.stream.getTracks().forEach((track) => track.stop()); } catch (_error) { /* ignore */ }
    try { audio.ctx.close(); } catch (_error) { /* ignore */ }
    return audio;
  }, []);

  const cancel = useCallback(() => {
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    cleanupAudio();
    stoppingRef.current = false;
    setRecording(false);
    setTranscribing(false);
  }, [cleanupAudio]);

  const stop = useCallback(async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    const audio = cleanupAudio();
    setRecording(false);
    try {
      if (!audio) return;
      const { chunks, sampleRate } = audio;
      const totalSamples = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      if (totalSamples < sampleRate * 0.3) {
        toast.error("录音太短，请再按住多说一点");
        return;
      }
      const wav = encodeWav16k(chunks, sampleRate);
      if (wav.size < 800) {
        toast.error("没录到声音，再试一次");
        return;
      }
      setTranscribing(true);
      const response = await fetch(buildApiUrl("/api/voice/transcribe?format=wav&sample_rate=16000"), {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        body: wav,
      });
      if (response.status === 501) {
        toast.error("语音服务未开通，先用键盘输入或联系管理员");
        return;
      }
      if (!response.ok) {
        toast.error("语音识别失败，再试一次");
        return;
      }
      const data = await response.json().catch(() => null);
      const text = String(data?.text || "").trim();
      if (!text) {
        toast.error("没听清内容，请再说一次");
        return;
      }
      await onTextRef.current?.(text);
    } catch (_error) {
      toast.error("语音识别服务暂不可用，先用键盘输入也可以");
    } finally {
      setTranscribing(false);
      stoppingRef.current = false;
    }
  }, [cleanupAudio]);

  stopRef.current = stop;

  const start = useCallback(async () => {
    if (recording || transcribing || audioRef.current || stoppingRef.current) return;
    if (!supported) {
      toast.info("当前浏览器不支持录音，先用键盘输入也可以");
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
    } catch (error) {
      toast.error(
        error?.name === "NotAllowedError" || error?.name === "SecurityError"
          ? "需要麦克风权限才能语音输入"
          : "麦克风启动失败，请检查设备后重试"
      );
      return;
    }
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtor();
      await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      // ScriptProcessor 已废弃但全平台可用；一次只录一句话，性能足够。
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const chunks = [];
      let heardSpeech = false;
      let voicedMs = 0;
      let silenceMs = 0;
      let autoStopRequested = false;
      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(input));
        // 说完停顿约 2 秒自动结束并识别：用户不需要再点一次麦克风。
        // 只统计到说话后的静音，避免一开始还没开口就自动停止。
        let energy = 0;
        for (let index = 0; index < input.length; index += 4) energy += input[index] * input[index];
        const rms = Math.sqrt(energy / Math.max(1, Math.ceil(input.length / 4)));
        const chunkMs = (input.length / ctx.sampleRate) * 1000;
        if (rms >= 0.012) {
          heardSpeech = true;
          voicedMs += chunkMs;
          silenceMs = 0;
        } else if (heardSpeech) {
          silenceMs += chunkMs;
          // 说完后约 1 秒静音就结束识别：比原来的 1.8 秒更快，也留出自然停顿。
          if (!autoStopRequested && voicedMs >= 300 && silenceMs >= 1000) {
            autoStopRequested = true;
            stopRef.current?.();
          }
        }
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      audioRef.current = { stream, ctx, source, processor, chunks, sampleRate: ctx.sampleRate };
      setRecording(true);
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      stopTimerRef.current = setTimeout(() => {
        stopRef.current?.();
      }, Math.max(5, maxSeconds) * 1000);
    } catch (_error) {
      try { stream.getTracks().forEach((track) => track.stop()); } catch (_e) { /* ignore */ }
      toast.error("录音启动失败，先用键盘输入也可以");
    }
  }, [maxSeconds, recording, supported, transcribing]);

  const toggle = useCallback(() => {
    if (recording) stop();
    else start();
  }, [recording, start, stop]);

  useEffect(() => () => {
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    const audio = audioRef.current;
    if (!audio) return;
    audioRef.current = null;
    try { audio.processor.disconnect(); } catch (_error) { /* ignore */ }
    try { audio.source.disconnect(); } catch (_error) { /* ignore */ }
    try { audio.stream.getTracks().forEach((track) => track.stop()); } catch (_error) { /* ignore */ }
    try { audio.ctx.close(); } catch (_error) { /* ignore */ }
  }, []);

  return { recording, transcribing, toggle, start, stop, cancel, supported };
}
