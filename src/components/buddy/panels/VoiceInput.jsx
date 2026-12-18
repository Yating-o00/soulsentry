import { Loader2, Mic } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSpeechRecorder } from "@/hooks/useSpeechRecorder";
import { useLongPressVoice } from "@/hooks/useLongPressVoice";

const SIZE_CLASSES = {
  xs: { btn: "min-h-[22px] px-1.5 text-[8px] gap-0.5", icon: "h-2.5 w-2.5" },
  sm: { btn: "min-h-[26px] px-2 text-[9px] gap-1", icon: "h-3 w-3" },
  md: { btn: "min-h-[34px] px-2.5 text-[10px] gap-1", icon: "h-3.5 w-3.5" },
};

const ICON_ONLY_CLASSES = {
  xs: "h-6 w-6 p-0",
  sm: "h-7 w-7 p-0",
  md: "h-8 w-8 p-0",
};

function appendText(current, addition, maxLength) {
  const prefix = String(current || "");
  const value = String(addition || "").trim();
  if (!value) return prefix;
  const next = `${prefix}${prefix ? " " : ""}${value}`;
  return maxLength ? next.slice(0, maxLength) : next;
}

/** 语音识别结果追加到已有文本后：中文标点结尾不额外加空格，英文按词隔开。 */
export function appendVoiceText(current, spoken, maxLength) {
  const prefix = String(current || "").trimEnd();
  const addition = String(spoken || "").trim();
  if (!addition) return prefix;
  const next = `${prefix}${prefix ? (/[，。！？；：,.!?;:]$/.test(prefix) ? "" : " ") : ""}${addition}`;
  return maxLength ? next.slice(0, maxLength) : next;
}

/**
 * 语音输入按钮。
 * onText: 识别到文本后的回调（追加模式由调用方决定）。
 * iconOnly: 只显示麦克风图标，适合嵌在输入框右侧。
 */
export function VoiceInputButton({ onText, size = "sm", className, disabled = false, labels = null, iconOnly = false }) {
  const voice = useSpeechRecorder({
    onText: (spoken) => {
      const value = String(spoken || "").trim();
      if (value) onText(value);
    },
  });

  const s = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const iconOnlyClass = ICON_ONLY_CLASSES[size] || ICON_ONLY_CLASSES.sm;
  const title = voice.recording
    ? (labels?.recording || "点击停止")
    : (voice.transcribing ? (labels?.transcribing || "识别中") : (labels?.idle || "语音输入"));

  return (
    <button
      type="button"
      onClick={voice.toggle}
      disabled={disabled || voice.transcribing || !voice.supported}
      title={title}
      aria-label={iconOnly ? title : undefined}
      aria-pressed={iconOnly ? voice.recording : undefined}
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border transition-colors disabled:opacity-40",
        iconOnly && "justify-center",
        voice.recording
          ? "border-rose-300 bg-rose-50 text-rose-600"
          : "border-stone-200 text-stone-500 hover:border-[#cbbfd6] hover:text-[#6b5a77]",
        iconOnly ? iconOnlyClass : s.btn,
        className
      )}
    >
      {voice.transcribing ? (
        <Loader2 className={cn(s.icon, "animate-spin")} />
      ) : (
        <Mic className={s.icon} />
      )}
      {!iconOnly && (
        voice.transcribing
          ? (labels?.transcribing || "识别中")
          : voice.recording
            ? (labels?.recording || "停止")
            : (labels?.idle || "语音")
      )}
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

  const { isMobile, recording, transcribing, supported, voiceProps, micProps } =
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
            {transcribing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Mic className="h-3 w-3" />}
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

  const { isMobile, recording, transcribing, supported, voiceProps, micProps } =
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
          {transcribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />}
        </button>
      )}
      {recording && (
        <span className="buddy-voice-hint active">正在听，松手结束</span>
      )}
    </div>
  );
}
