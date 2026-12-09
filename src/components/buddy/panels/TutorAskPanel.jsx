// 教陪搭子「答疑」：文字/语音/拍照/粘贴文件 → 思路 + 答案 + 生活案例。
import React, { useRef, useState } from "react";
import { BookOpen, FileText, Lightbulb, Loader2, Paperclip, Send, Sparkles, X } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { VoiceTextarea } from "./VoiceInput";
import { addPoints, bumpCompetency, useTutorState, TUTOR_SUBJECTS, POINT_RULES } from "./useTutorState";

const ACCEPT = "image/*,.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.xls,.ppt,.pptx";

function isImageFile(file) {
  return file?.type?.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp)$/i.test(file?.name || "");
}

export default function TutorAskPanel({ buddy, profile, tint }) {
  const { tutor, update } = useTutorState(buddy.id);
  const grade = tutor.grade || profile?.answers?.grade || "三年级";
  const accent = tint?.[2] || "#356456";
  const [subject, setSubject] = useState("数学");
  const [question, setQuestion] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const cost = attachment?.isImage ? POINT_RULES.askPhotoCost : POINT_RULES.askTextCost;

  const upload = async (fileList) => {
    const file = fileList?.[0];
    if (!file || uploading) return;
    if (file.size > 50 * 1024 * 1024) {
      toast.info("文件超过 50MB，请压缩后再上传");
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const data = await httpRequest("/api/uploads", { method: "POST", body: formData });
      setAttachment({
        url: data.file_url,
        name: data.file_name || file.name,
        type: data.file_type || file.type,
        isImage: isImageFile(file),
      });
      toast.success(isImageFile(file) ? "图片已就绪" : "材料已上传，会先读取内容再回答");
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "上传失败");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handlePaste = (event) => {
    const files = Array.from(event.clipboardData?.files || []);
    if (files.length > 0) {
      event.preventDefault();
      upload(files);
    }
  };

  const ask = async () => {
    if (asking) return;
    if (!question.trim() && !attachment) {
      toast.info("先写下问题，或拍一张题、粘贴一份材料");
      return;
    }
    if (tutor.parent?.allow_ask === false) {
      toast.info("家长暂时关闭了自主答疑，可以请家长一起看这道题");
      return;
    }
    if (Number(tutor.points) < cost) {
      toast.info(`这次需要 ${cost} 积分，先完成作业或互动积累积分`);
      return;
    }
    setAsking(true);
    setAnswer(null);
    setError("");
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/tutor/ask`, {
        method: "POST",
        body: {
          grade,
          subject,
          question: question.trim(),
          image_url: attachment?.isImage ? attachment.url : "",
          file_url: attachment && !attachment.isImage ? attachment.url : "",
          file_name: attachment?.name || "",
          file_type: attachment?.type || "",
        },
      });
      setAnswer(data.answer);
      let next = addPoints(tutor, -cost, attachment ? "拍照/文件答疑" : "文字答疑");
      next = bumpCompetency(next, "issue");
      update({
        ...next,
        interactions: [{
          id: `ask_${Date.now().toString(36)}`,
          at: new Date().toISOString(),
          kind: "ask",
          category: "答疑",
          subject,
          title: question.trim().slice(0, 40) || attachment?.name || "题目答疑",
          question: question.trim().slice(0, 120),
          attachment: attachment?.name || "",
        }, ...(next.interactions || [])].slice(0, 30),
      });
      setQuestion("");
      setAttachment(null);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "答疑暂时没有完成");
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-2.5" onPaste={handlePaste}>
      <PanelCard>
        <SectionTitle icon={Lightbulb} extra={<Badge tone="amber">先思路 · 后答案</Badge>}>答疑解惑</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-4 text-stone-400">打字、说话、拍题，或直接粘贴截图/文件。材料会自动读取，再给思路和答案。</p>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {TUTOR_SUBJECTS.map((item) => (
            <button key={item} type="button" onClick={() => setSubject(item)} className={`rounded-xl px-2 py-1.5 text-[10px] font-medium ${subject === item ? "bg-[#356456] text-white" : "bg-[#faf9f7] text-stone-600"}`}>{item}</button>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1.5 text-[9px] text-stone-500">
            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Paperclip className="h-3 w-3" />}
            {uploading ? "上传中" : attachment ? "换一份" : "拍照 / 文件"}
            <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(event) => upload(event.target.files)} />
          </label>
          <span className="text-[8px] text-stone-400">可直接粘贴截图或文件 · 本次 {cost} 积分</span>
        </div>

        {attachment && (
          <div className="mt-2 flex items-center gap-2 rounded-xl bg-[#faf9f7] px-2.5 py-1.5">
            {attachment.isImage ? (
              <img src={attachment.url} alt={attachment.name} className="h-10 w-10 rounded-lg object-cover" />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-stone-400"><FileText className="h-4 w-4" /></span>
            )}
            <span className="min-w-0 flex-1 truncate text-[9px] text-stone-500">{attachment.name}</span>
            <button type="button" onClick={() => setAttachment(null)} className="rounded-full p-1 text-stone-400"><X className="h-3 w-3" /></button>
          </div>
        )}

        <div className="mt-2">
          <VoiceTextarea
            value={question}
            onChange={(value) => setQuestion(value.slice(0, 1000))}
            rows={3}
            maxLength={1000}
            placeholder="例如：鸡兔同笼，头有 8 个、脚有 26 只，怎么讲？"
            inputClassName="text-[11px] leading-6"
            voiceSize="sm"
          />
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[8px] text-stone-400">只拍题目，避开孩子正脸、姓名和学校。</span>
          <button type="button" onClick={ask} disabled={asking || uploading || tutor.parent?.allow_ask === false} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
            {asking ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            {asking ? "正在想思路…" : "问教陪搭子"}
          </button>
        </div>
        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
        {tutor.parent?.allow_ask === false && <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[9px] leading-4 text-amber-700">家长暂时关闭了自主答疑；可以先自己读题、圈条件，或请家长一起看。</p>}
      </PanelCard>

      {answer && (
        <div className="space-y-2">
          <PanelCard>
            <div className="flex flex-wrap items-center gap-1.5"><Badge tone="indigo">答疑</Badge><Badge>{grade} · {subject}</Badge></div>
            <div className="mt-1 text-[13px] font-semibold text-stone-900">{answer.title}</div>
            <p className="mt-1 whitespace-pre-wrap text-[11px] leading-6 text-stone-700">{answer.answer}</p>
            {answer.steps?.length > 0 && (
              <div className="mt-2 rounded-xl bg-[#f7f9fd] px-2.5 py-2">
                <div className="text-[8px] tracking-widest text-[#4d6180]">思路步骤</div>
                <ol className="mt-1 space-y-0.5">{answer.steps.map((item, index) => <li key={index} className="text-[10px] leading-5 text-stone-600">{index + 1}. {item}</li>)}</ol>
              </div>
            )}
            {answer.visual && answer.visual.type !== "none" && (
              <div className="mt-2 rounded-xl border border-[#dbe4f3] bg-white px-2.5 py-2">
                <div className="text-[9px] font-medium text-stone-700">{answer.visual.title || "看图理解"}</div>
                {answer.visual.type === "steps" && (
                  <div className="mt-1.5 flex items-stretch gap-1 overflow-x-auto">
                    {(answer.visual.items || []).map((item, index) => (
                      <motion.div
                        key={`${item.label}-${index}`}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.08, duration: 0.25 }}
                        className="min-w-[86px] flex-1 rounded-lg bg-[#f7f9fd] px-2 py-1.5 text-center"
                      >
                        <div className="text-[8px] text-[#4d6180]">第 {index + 1} 步</div>
                        <div className="mt-0.5 text-[10px] font-medium text-stone-700">{item.label}</div>
                        <div className="text-[8px] text-stone-400">{item.value}</div>
                      </motion.div>
                    ))}
                  </div>
                )}
                {answer.visual.type === "bar" && (
                  <div className="mt-1.5 space-y-1">
                    {(answer.visual.items || []).map((item, index) => {
                      const value = Number(item.value) || (index + 1) * 20;
                      return (
                        <div key={`${item.label}-${index}`} className="flex items-center gap-2">
                          <span className="w-16 shrink-0 text-[8px] text-stone-500">{item.label}</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
                            <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, Math.max(8, value))}%` }} transition={{ delay: index * 0.08, duration: 0.45 }} className="h-full rounded-full" style={{ backgroundColor: accent }} />
                          </div>
                          <span className="w-10 text-right text-[8px] text-stone-400">{item.value}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {answer.visual.type === "number_line" && (
                  <div className="mt-2 flex items-center gap-1 overflow-x-auto">
                    {(answer.visual.items || []).map((item, index) => (
                      <motion.div key={`${item.label}-${index}`} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: index * 0.08, duration: 0.25 }} className="flex items-center gap-1">
                        <div className="rounded-full border border-[#c9d5ef] bg-[#f6f8fd] px-2 py-1 text-center">
                          <div className="text-[9px] font-medium text-[#384877]">{item.label}</div>
                          <div className="text-[8px] text-stone-400">{item.value}</div>
                        </div>
                        {index < (answer.visual.items || []).length - 1 && <span className="text-stone-300">→</span>}
                      </motion.div>
                    ))}
                  </div>
                )}
                {answer.visual.caption && <p className="mt-1 text-[8px] leading-4 text-stone-400">{answer.visual.caption}</p>}
              </div>
            )}
          </PanelCard>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
              <div className="flex items-center gap-1 text-[8px] tracking-widest text-[#4d6180]"><Sparkles className="h-3 w-3" /> 生活案例</div>
              <p className="mt-1 text-[10px] leading-5 text-stone-600">{answer.life_example}</p>
            </div>
            <div className="rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-3 py-2">
              <div className="flex items-center gap-1 text-[8px] tracking-widest text-[#6b5a77]"><BookOpen className="h-3 w-3" /> 世界运行规则</div>
              <p className="mt-1 text-[10px] leading-5 text-stone-600">{answer.world_rule}</p>
            </div>
          </div>
          {answer.extension && <p className="rounded-xl bg-[#faf9f7] px-3 py-2 text-[9px] leading-5 text-stone-600">拓展：{answer.extension}</p>}
          {answer.parent_prompt && <p className="rounded-xl bg-[#eef5f1] px-3 py-2 text-[9px] leading-5 text-[#356456]">给家长：{answer.parent_prompt}</p>}
          <p className="rounded-xl bg-stone-50 px-3 py-2 text-[8px] leading-relaxed text-stone-400">{answer.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
