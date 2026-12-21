// 今日 · 一起成长：搭子与用户逐项对应——今天做了什么 / 各自学到什么 / 明天再做什么。
// 用户输入支持语音、图片与文件；可保存对照，也可一键完成今日打卡。
import React, { useEffect, useState } from "react";
import { CalendarCheck, Check, FileText, ImagePlus, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { VoiceInputButton, appendVoiceText } from "@/components/buddy/panels/VoiceInput";
import { uploadTutorAttachment } from "@/components/buddy/panels/tutorAttachments";

const MAX_ATTACHMENTS = 6;
const FIELD_LIMITS = { activity: 300, learned: 300, tomorrow: 200 };

function isImageAttachment(file) {
  return Boolean(
    file?.isImage
    || String(file?.type || "").startsWith("image/")
    || /\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(String(file?.name || ""))
  );
}

export default function StudyGrowthComparison({
  buddy,
  rows,
  feedback,
  onSave,
  onCheckin = null,
  checkedIn = false,
  checkinPending = false,
  checkinDisabled = false,
  dateLabel = "今日",
  tint,
}) {
  const defaultActivity = rows.find((row) => row.key === "activity")?.defaultUser || "";
  const [values, setValues] = useState(() => ({
    activity: feedback?.activity || defaultActivity,
    learned: feedback?.learned || "",
    tomorrow: feedback?.tomorrow || "",
  }));
  const [attachments, setAttachments] = useState(() => (
    Array.isArray(feedback?.attachments) ? feedback.attachments.slice(0, MAX_ATTACHMENTS) : []
  ));
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setValues({
      activity: feedback?.activity || defaultActivity,
      learned: feedback?.learned || "",
      tomorrow: feedback?.tomorrow || "",
    });
    setAttachments(Array.isArray(feedback?.attachments) ? feedback.attachments.slice(0, MAX_ATTACHMENTS) : []);
  }, [feedback?.activity, feedback?.learned, feedback?.tomorrow, feedback?.at, defaultActivity]);

  const setters = {
    activity: (value) => setValues((current) => ({ ...current, activity: value })),
    learned: (value) => setValues((current) => ({ ...current, learned: value })),
    tomorrow: (value) => setValues((current) => ({ ...current, tomorrow: value })),
  };

  const appendToField = (key, spoken) => {
    const max = FIELD_LIMITS[key] || 300;
    setValues((current) => ({
      ...current,
      [key]: appendVoiceText(current[key] || "", spoken, max),
    }));
  };

  const buildDraft = () => ({
    activity: values.activity.trim().slice(0, 300),
    learned: values.learned.trim().slice(0, 300),
    tomorrow: values.tomorrow.trim().slice(0, 200),
    attachments: attachments.slice(0, MAX_ATTACHMENTS).map((file) => ({
      url: file.url,
      name: file.name || "附件",
      type: file.type || "",
      isImage: isImageAttachment(file),
    })),
  });

  const hasDraftContent = (draft) => Boolean(
    draft.activity || draft.learned || draft.tomorrow || draft.attachments.length > 0
  );

  const uploadFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    const remaining = MAX_ATTACHMENTS - attachments.length;
    if (remaining <= 0) {
      toast.info(`最多附带 ${MAX_ATTACHMENTS} 个图片或文件`);
      return;
    }
    const picked = files.slice(0, remaining);
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of picked) {
        try {
          const item = await uploadTutorAttachment(file);
          uploaded.push({ ...item, isImage: isImageAttachment(item) });
        } catch (error) {
          toast.error(`${file.name || "文件"}：${error?.message || "上传失败"}`);
        }
      }
      if (uploaded.length > 0) {
        setAttachments((current) => [...current, ...uploaded].slice(0, MAX_ATTACHMENTS));
      }
    } finally {
      setUploading(false);
    }
  };

  const removeAttachment = (index) => {
    setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleCheckin = () => {
    if (checkinDisabled || checkedIn || checkinPending) return;
    const draft = buildDraft();
    if (!onCheckin) {
      if (!hasDraftContent(draft)) {
        toast.info("在对照里写下你的记录、收获或方向，就可以保存");
        return;
      }
      onSave(draft);
      return;
    }
    onCheckin(draft);
  };

  const checkinLabel = checkinPending
    ? "打卡中…"
    : checkedIn
      ? "今日已打卡"
      : checkinDisabled
        ? "仅今日可打卡"
        : "一键打卡";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const draft = buildDraft();
        if (!hasDraftContent(draft)) {
          toast.info("在对照里写下你的记录、收获或方向，就可以保存");
          return;
        }
        onSave(draft);
      }}
      className="rounded-2xl border border-stone-200 bg-white p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-medium tracking-widest text-stone-500">{dateLabel} · 一起成长</div>
          <div className="mt-0.5 text-[9px] text-stone-400">{buddy.name}和你逐项对应，写下属于你的那一份</div>
        </div>
        {feedback?.at && <span className="shrink-0 text-[8px] text-stone-400">已保存</span>}
      </div>

      <div className="mt-2 space-y-2">
        {rows.map((row) => {
          const maxLength = FIELD_LIMITS[row.key] || 300;
          return (
            <div key={row.key} className="rounded-xl border border-stone-100 bg-[#FAF9F7]/60 p-2">
              <div className="text-[9px] font-medium text-stone-500">{row.label}</div>
              <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                <div className="rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-2.5 py-2">
                  <div className="text-[8px] font-medium text-[#4d6180]">{buddy.name}</div>
                  <p className="mt-1 whitespace-pre-wrap text-[9.5px] leading-relaxed text-stone-700">{row.buddy}</p>
                </div>
                <div className="rounded-xl border border-stone-200 bg-white px-2.5 py-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[8px] font-medium text-stone-400">你</span>
                    <VoiceInputButton
                      iconOnly
                      size="xs"
                      onText={(spoken) => appendToField(row.key, spoken)}
                      labels={{ idle: "语音填写", recording: "停止录音", transcribing: "识别中" }}
                    />
                  </div>
                  <textarea
                    rows={row.key === "activity" ? 3 : 2}
                    maxLength={maxLength}
                    value={values[row.key] || ""}
                    onChange={(event) => setters[row.key]?.(event.target.value)}
                    placeholder={row.placeholder}
                    className="mt-0.5 w-full resize-none border-0 bg-transparent p-0 text-[9.5px] leading-relaxed text-stone-700 outline-none placeholder:text-stone-400"
                  />
                  {row.key === "activity" && row.defaultUser && !feedback?.activity && (
                    <p className="mt-1 text-[8px] text-stone-400">已按你今天的记录自动带入，可以直接修改</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-2 rounded-xl border border-stone-100 bg-[#FAF9F7]/60 p-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[9px] font-medium text-stone-500">附带图片或文件</span>
          <div className="flex items-center gap-1.5">
            <label className={cn(
              "inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[8.5px] text-stone-500 transition-colors hover:border-[#384877] hover:text-[#384877]",
              (uploading || attachments.length >= MAX_ATTACHMENTS) && "pointer-events-none opacity-50"
            )}>
              {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImagePlus className="h-3 w-3" />}
              图片
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => {
                  uploadFiles(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
            <label className={cn(
              "inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[8.5px] text-stone-500 transition-colors hover:border-[#384877] hover:text-[#384877]",
              (uploading || attachments.length >= MAX_ATTACHMENTS) && "pointer-events-none opacity-50"
            )}>
              <Paperclip className="h-3 w-3" /> 文件
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(event) => {
                  uploadFiles(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
          </div>
        </div>
        {attachments.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {attachments.map((file, index) => (
              isImageAttachment(file) ? (
                <div key={`${file.url || "img"}_${index}`} className="relative h-14 w-14 overflow-hidden rounded-lg border border-stone-200 bg-white">
                  <a href={file.url} target="_blank" rel="noreferrer" className="block h-full w-full">
                    <img src={file.url} alt={file.name || "图片附件"} className="h-full w-full object-cover" />
                  </a>
                  <button
                    type="button"
                    onClick={() => removeAttachment(index)}
                    aria-label={`移除 ${file.name || "图片"}`}
                    className="absolute right-0.5 top-0.5 rounded-full bg-white/90 p-0.5 text-stone-500 shadow-sm hover:text-rose-500"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ) : (
                <span key={`${file.url || "file"}_${index}`} className="inline-flex max-w-[190px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-1 text-[8.5px] text-stone-600">
                  <FileText className="h-3 w-3 shrink-0 text-[#384877]" />
                  <a href={file.url} target="_blank" rel="noreferrer" className="min-w-0 truncate hover:underline">
                    {file.name || "附件"}
                  </a>
                  <button
                    type="button"
                    onClick={() => removeAttachment(index)}
                    aria-label={`移除 ${file.name || "文件"}`}
                    className="shrink-0 rounded-full p-0.5 text-stone-400 hover:text-rose-500"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )
            ))}
          </div>
        )}
      </div>

      <div className="mt-2.5 flex gap-2">
        <button
          type="submit"
          className="flex-1 rounded-full border border-stone-200 bg-white py-2 text-[10.5px] font-medium text-stone-600 transition-colors hover:border-stone-300 active:opacity-80"
        >
          保存我的对照
        </button>
        {onCheckin && (
          <button
            type="button"
            onClick={handleCheckin}
            disabled={checkedIn || checkinPending || checkinDisabled || uploading}
            title={checkinDisabled ? "只能为今天打卡" : undefined}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-1 rounded-full py-2 text-[10.5px] font-medium transition-opacity active:opacity-80 disabled:opacity-50",
              checkedIn
                ? "border border-[#cfe0d5] bg-[#eef6f1] text-[#3f6a5b]"
                : "text-white"
            )}
            style={!checkedIn ? { backgroundColor: tint?.[2] || "#384877" } : undefined}
          >
            {checkinPending ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : checkedIn ? (
              <Check className="h-3 w-3" />
            ) : (
              <CalendarCheck className="h-3 w-3" />
            )}
            {checkinLabel}
          </button>
        )}
      </div>

      {(feedback?.learned || feedback?.tomorrow) && (
        <div className="mt-2 rounded-xl border border-[#e3e9f4] bg-[#f7f9fd] px-2.5 py-2">
          <div className="text-[8px] text-[#4d6180]">{buddy.name}</div>
          <p className="mt-0.5 text-[9px] leading-4 text-stone-600">
            {feedback.learned ? `“${feedback.learned.slice(0, 30)}”我记住了。` : ""}
            {feedback.tomorrow ? `明天先试「${feedback.tomorrow.slice(0, 30)}」，需要时我帮你拆小。` : ""}
          </p>
        </div>
      )}
    </form>
  );
}
