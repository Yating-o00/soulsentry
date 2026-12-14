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
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; }, [onText]);

  const onFinalText = useCallback((text) => {
    const value = String(text || "").trim();
    if (value) onTextRef.current(value);
    setRipple(false);
  }, []);

  const voice = useSpeechRecorder({ onText: onFinalText, maxSeconds });

  const start = useCallback(() => {
    if (!voice.supported || voice.recording || voice.transcribing) return;
    setRipple(true);
    voice.start();
  }, [voice.supported, voice.recording, voice.transcribing, voice.start]);

  const stop = useCallback(() => {
    setRipple(false);
    if (voice.recording) voice.stop();
  }, [voice.recording, voice.stop]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const onTouchStart = useCallback(() => {
    if (!isMobile || !voice.supported || voice.recording || voice.transcribing) return;
    touchStartedRef.current = true;
    timerRef.current = setTimeout(() => {
      if (touchStartedRef.current) start();
    }, LONG_PRESS_MS);
  }, [isMobile, voice.supported, voice.recording, voice.transcribing, start]);

  const onTouchEnd = useCallback(() => {
    touchStartedRef.current = false;
    clearTimer();
    stop();
  }, [clearTimer, stop]);

  const onTouchMove = useCallback(() => {
    touchStartedRef.current = false;
    clearTimer();
    stop();
  }, [clearTimer, stop]);

  useEffect(() => () => {
    clearTimer();
    voice.cancel();
  }, [clearTimer, voice.cancel]);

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
