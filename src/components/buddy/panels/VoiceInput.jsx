import { Loader2, Mic } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSpeechRecorder } from "@/hooks/useSpeechRecorder";
import { useLongPressVoice } from "@/hooks/useLongPressVoice";

const SIZE_CLASSES = {
  xs: { btn: "min-h-[22px] px-1.5 text-[8px] gap-0.5", icon: "h-2.5 w-2.5" },
  sm: { btn: "min-h-[26px] px-2 text-[9px] gap-1", icon: "h-3 w-3" },
  md: { btn: "min-h-[34px] px-2.5 text-[10px] gap-1", icon: "h-3.5 w-3.5" },
};

function appendText(current, addition, maxLength) {
  const prefix = String(current || "");
  const value = String(addition || "").trim();
  if (!value) return prefix;
  const next = `${prefix}${prefix ? " " : ""}${value}`;
  return maxLength ? next.slice(0, maxLength) : next;
}

/**
 * 语音输入按钮。
 * onText: 识别到文本后的回调（追加模式由调用方决定）。
 */
export function VoiceInputButton({ onText, size = "sm", className, disabled = false }) {
  const voice = useSpeechRecorder({
    onText: (spoken) => {
      const value = String(spoken || "").trim();
      if (value) onText(value);
    },
  });

  const s = SIZE_CLASSES[size] || SIZE_CLASSES.sm;

  return (
    <button
      type="button"
      onClick={voice.toggle}
      disabled={disabled || voice.transcribing || !voice.supported}
      title={voice.recording ? "点击停止" : "语音输入"}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border transition-colors disabled:opacity-40",
        voice.recording
          ? "border-rose-300 bg-rose-50 text-rose-600"
          : "border-stone-200 text-stone-500 hover:border-[#cbbfd6] hover:text-[#6b5a77]",
        s.btn,
        className
      )}
    >
      {voice.transcribing ? (
        <Loader2 className={cn(s.icon, "animate-spin")} />
      ) : (
        <Mic className={cn(s.icon, voice.recording && "animate-pulse")} />
      )}
      {voice.transcribing ? "识别中" : voice.recording ? "停止" : "语音"}
    </button>
  );
}

/**
 * 带语音按钮的多行文本框。
 * 用法：<VoiceTextarea value={text} onChange={setText} rows={3} maxLength={300} />
 * 移动端：长按输入框区域直接语音输入；PC 端：右下角麦克风图标。
 */
export function VoiceTextarea({
  value,
  onChange,
  rows = 3,
  maxLength,
  placeholder,
  className,
  inputClassName,
  disabled = false,
}) {
  const append = (text) => {
    onChange(appendText(value, text, maxLength));
  };

  const { isMobile, recording, transcribing, supported, voiceProps, micProps, ripple } =
    useLongPressVoice({ onText: append });

  return (
    <div className={cn("relative", className)}>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          "w-full resize-none rounded-xl border border-stone-200 px-3 py-2 pr-10 pb-8 text-[11px] leading-6 outline-none focus:border-[#7b6488] disabled:opacity-50",
          recording && "border-rose-300 bg-rose-50/30",
          inputClassName
        )}
        {...voiceProps}
      />
      {ripple && <span className="buddy-voice-ripple" />}
      {!isMobile && supported && (
        <div className="absolute right-2 bottom-2">
          <button
            type="button"
            onClick={micProps.onClick}
            disabled={disabled || micProps.disabled}
            title={micProps.recording ? "停止语音输入" : "语音输入"}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors",
              micProps.recording
                ? "border-rose-300 bg-rose-50 text-rose-600"
                : "border-stone-200 text-stone-500 hover:border-[#cbbfd6] hover:text-[#6b5a77]"
            )}
          >
            {transcribing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Mic className={cn("h-3 w-3", micProps.recording && "animate-pulse")} />}
          </button>
        </div>
      )}
      {recording && (
        <span className="buddy-voice-hint active">正在听，松手结束</span>
      )}
    </div>
  );
}

/**
 * 带语音按钮的单行输入框。
 * 移动端：长按输入框直接语音输入；PC 端：右侧麦克风图标。
 */
export function VoiceInput({
  value,
  onChange,
  type = "text",
  maxLength,
  placeholder,
  className,
  inputClassName,
  disabled = false,
  onKeyDown,
}) {
  const append = (text) => {
    onChange(appendText(value, text, maxLength));
  };

  const { isMobile, recording, transcribing, supported, voiceProps, micProps, ripple } =
    useLongPressVoice({ onText: append });

  return (
    <div className={cn("relative flex items-center", className)}>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          "min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2 pr-10 text-[11px] outline-none focus:border-[#7b6488] disabled:opacity-50",
          recording && "border-rose-300 bg-rose-50/30",
          inputClassName
        )}
        {...voiceProps}
      />
      {ripple && <span className="buddy-voice-ripple" />}
      {!isMobile && supported && (
        <button
          type="button"
          onClick={micProps.onClick}
          disabled={disabled || micProps.disabled}
          title={micProps.recording ? "停止语音输入" : "语音输入"}
          className={cn(
            "buddy-input-voice-btn",
            micProps.recording && "buddy-input-voice-recording"
          )}
        >
          {transcribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className={cn("h-3.5 w-3.5", micProps.recording && "animate-pulse")} />}
        </button>
      )}
      {recording && (
        <span className="buddy-voice-hint active">正在听，松手结束</span>
      )}
    </div>
  );
}
