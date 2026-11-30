import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/**
 * 通用语音输入 hook（Web Speech API）。
 * @param {(transcript: string) => void} onTranscript - 每段最终识别结果回调（增量文本）
 * @param {{ lang?: string, onInterim?: (text: string) => void }} options - 识别语言与实时字幕
 * @returns {{ isListening: boolean, toggle: () => void, stop: () => void, supported: boolean }}
 */
export function useVoiceInput(onTranscript, { lang = "zh-CN", onInterim, onError } = {}) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const SpeechRecognitionAPI =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;
  const supported = !!SpeechRecognitionAPI;

  const stop = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setIsListening(false);
  };

  const start = () => {
    if (!SpeechRecognitionAPI) {
      toast.error("您的浏览器不支持语音输入");
      return;
    }
    const recognition = new SpeechRecognitionAPI();
    recognition.lang = lang || "zh-CN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => {
      setIsListening(false);
      onInterim?.("");
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      onInterim?.("");
      onError?.(event?.error);
    };
    recognition.onresult = (e) => {
      let finalText = "";
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const transcript = e.results[i]?.[0]?.transcript || "";
        if (e.results[i]?.isFinal) finalText += transcript;
        else interimText += transcript;
      }
      if (interimText) onInterim?.(interimText);
      if (finalText) {
        onInterim?.("");
        if (onTranscript) onTranscript(finalText);
      }
    };

    try {
      recognition.start();
    } catch (_) {
      toast.error("语音输入初始化失败");
    }
  };

  const toggle = () => {
    if (isListening) stop();
    else start();
  };

  useEffect(() => () => {
    try {
      recognitionRef.current?.abort?.();
    } catch {
      // 页面卸载时忽略识别器清理错误
    }
  }, []);

  return { isListening, toggle, stop, supported };
}