import { useCallback, useEffect, useRef, useState } from "react";
import { useSpeechRecorder } from "./useSpeechRecorder";
import { useIsMobile } from "./use-mobile";

const LONG_PRESS_MS = 500;

/**
 * 移动端长按输入框即语音输入，PC 端显示麦克风图标。
 * @param {(text: string) => void} onText - 识别到文本后的回调
 * @returns {{
 *   isMobile: boolean,
 *   recording: boolean,
 *   transcribing: boolean,
 *   supported: boolean,
 *   voiceProps: object,
 *   micProps: object,
 *   ripple: boolean,
 * }}
 */
export function useLongPressVoice({ onText, maxSeconds = 45 } = {}) {
  const isMobile = useIsMobile();
  const [ripple, setRipple] = useState(false);
  const timerRef = useRef(null);
  const touchStartedRef = useRef(false);

  const voice = useSpeechRecorder({
    onText: (text) => {
      const value = String(text || "").trim();
      if (value) onText(value);
      setRipple(false);
    },
    maxSeconds,
  });

  const start = useCallback(() => {
    if (!voice.supported || voice.recording || voice.transcribing) return;
    setRipple(true);
    voice.start();
  }, [voice]);

  const stop = useCallback(() => {
    setRipple(false);
    if (voice.recording) voice.stop();
  }, [voice]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const onTouchStart = useCallback((e) => {
    if (!isMobile || !voice.supported) return;
    touchStartedRef.current = true;
    timerRef.current = setTimeout(() => {
      if (touchStartedRef.current) start();
    }, LONG_PRESS_MS);
  }, [isMobile, voice.supported, start]);

  const onTouchEnd = useCallback(() => {
    touchStartedRef.current = false;
    clearTimer();
    stop();
  }, [clearTimer, stop]);

  const onTouchMove = useCallback(() => {
    // 手指滑动即取消长按语音，避免和滚动冲突
    touchStartedRef.current = false;
    clearTimer();
    stop();
  }, [clearTimer, stop]);

  useEffect(() => () => {
    clearTimer();
    voice.cancel();
  }, [clearTimer, voice]);

  const voiceProps = isMobile
    ? {
        onTouchStart,
        onTouchEnd,
        onTouchMove,
        onContextMenu: (e) => e.preventDefault(),
      }
    : {};

  const micProps = {
    onClick: () => {
      if (voice.recording) stop();
      else start();
    },
    disabled: voice.transcribing || !voice.supported,
    recording: voice.recording,
    transcribing: voice.transcribing,
  };

  return {
    isMobile,
    recording: voice.recording,
    transcribing: voice.transcribing,
    supported: voice.supported,
    voiceProps,
    micProps,
    ripple,
  };
}
