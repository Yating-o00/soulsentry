import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowRightLeft, FileText, Globe2, Loader2, Mic, MicOff, Send, Sparkles, Trash2, Upload, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import BuddyModuleIcon from "@/components/buddy/BuddyModuleIcon";
import BuddyHandoffDialog from "@/components/buddy/BuddyHandoffDialog";
import FeatureArtifact from "./FeatureArtifact";
import { useBuddyAgent, useBuddyState } from "./shared";
import { listHandoffTargets } from "@/lib/buddyHandoff";
import { detectVoiceLanguage, serverAsrSupports, voiceLanguageLabel } from "@/lib/voiceLanguages";
import { isTraceableSourceUrl } from "@/lib/buddyLayouts";
import { useSpeechRecorder } from "@/hooks/useSpeechRecorder";
import { calibrateVoiceTranscript } from "@/lib/voiceCalibration";

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ACCEPT = ".pdf,.doc,.docx,.wps,.wpt,.rtf,.odt,.pptx,.txt,.md,.csv,.json,.html,.htm,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.caj";

const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

function artifactHandoffText(artifact, content = "") {
  if (!artifact || typeof artifact !== "object") return String(content || "").slice(0, 8000);
  const pieces = [artifact.title, artifact.subtitle, content];
  for (const card of Array.isArray(artifact.cards) ? artifact.cards : []) {
    if (card?.title) pieces.push(`${card.title}：${card.detail || card.body || ""}`);
  }
  for (const step of Array.isArray(artifact.steps) ? artifact.steps : []) {
    if (step?.title) pieces.push(`${step.title}：${step.detail || ""}`);
  }
  return pieces.filter(Boolean).join("\n\n").slice(0, 8000);
}

const COMPLETION_RE = /(完成了|做完了|搞定了|弄好了|勾上了|打勾了|已做完|已完成|都做完|全部完成)/;

function mentionsStep(text, title) {
  const compactText = String(text || "").replace(/\s+/g, "");
  const compactTitle = String(title || "").replace(/\s+/g, "");
  if (!compactText || compactTitle.length < 2) return false;
  if (compactText.includes(compactTitle)) return true;
  if (compactTitle.length <= 3) return false;
  for (let index = 0; index + 2 <= compactTitle.length; index += 1) {
    if (compactText.includes(compactTitle.slice(index, index + 2))) return true;
  }
  return false;
}

/** 用户明确说「第X步做完了」时，先把最近一版结果里的步骤勾上，再让模型接着给建议。 */
function markCompletedStepsFromText(messages, text) {
  const content = String(text || "");
  if (!COMPLETION_RE.test(content)) return messages;
  let targetIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === "assistant" && Array.isArray(messages[index]?.artifact?.steps) && messages[index].artifact.steps.length > 0) {
      targetIndex = index;
      break;
    }
  }
  if (targetIndex < 0) return messages;
  const artifact = messages[targetIndex].artifact;
  const ordinalMatch = content.match(/第\s*([一二三四五六七八九十\d]+)\s*步/);
  const ordinalMap = { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 七: 6, 八: 7, 九: 8, 十: 9 };
  const ordinal = ordinalMatch
    ? (/^\d+$/.test(ordinalMatch[1]) ? Number(ordinalMatch[1]) - 1 : ordinalMap[ordinalMatch[1]])
    : null;
  const steps = artifact.steps.map((step, index) => {
    if (step?.done) return step;
    const matched = ordinal === index || mentionsStep(content, step?.title);
    return matched ? { ...step, done: true } : step;
  });
  if (steps.every((step, index) => step?.done === artifact.steps[index]?.done)) return messages;
  return messages.map((message, index) =>
    index === targetIndex ? { ...message, artifact: { ...artifact, steps } } : message
  );
}

function materialDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

/**
 * 把一版结果压缩成模型可用的上下文：保留案号、状态、原文详情页和要点。
 * 用户点击推荐问题或操作按钮时，模型不用再追问或再检索一次就能接着答。
 */
function describeArtifactForContext(item, label) {
  if (!item || typeof item !== "object") return "";
  const cards = (Array.isArray(item.cards) ? item.cards : [])
    .slice(0, 5)
    .map((card, index) => {
      const meta = [card?.kind, card?.title, card?.subtitle, card?.status].filter(Boolean).join("｜");
      const link = card?.source_url
        ? `｜原文:${String(card.source_url).slice(0, 300)}`
        : card?.source
          ? `｜来源:${card.source}`
          : "";
      const text = String(card?.detail || card?.body || "").replace(/\s+/g, " ").slice(0, 220);
      return `${index + 1}. ${meta}${link}${text ? `｜要点:${text}` : ""}`;
    })
    .join("\n");
  const steps = (Array.isArray(item.steps) ? item.steps : [])
    .slice(0, 6)
    .map((step, index) => (step?.title ? `${index + 1}.${step.title}${step.done ? "(已完成)" : ""}` : ""))
    .filter(Boolean)
    .join("；");
  const refs = (Array.isArray(item.references) ? item.references : [])
    .filter((ref) => ref?.url && isTraceableSourceUrl(ref.url))
    .slice(0, 5)
    .map((ref) => `${ref.title || "来源"}:${String(ref.url).slice(0, 200)}`)
    .join("；");
  return [
    `${label}《${item.title || "结果"}》`,
    cards,
    steps ? `步骤：${steps}` : "",
    refs ? `参考来源：${refs}` : "",
  ].filter(Boolean).join("\n");
}

/**
 * 自定义搭子的智能功能入口：
 * 功能说明来自用户（或 AI 帮忙生成），执行时带上该功能专属的参考资料。
 * 对话记录落在这个搭子的领域状态里，不与其他搭子混在一起。
 */
export default function BuddyFeaturePanel({ module, buddy, mine, tint }) {
  const queryClient = useQueryClient();
  const { call, calling } = useBuddyAgent(buddy.id);
  const { state, patchAsync } = useBuddyState(buddy.id);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [listening, setListening] = useState(false);
  const [voiceCalibrating, setVoiceCalibrating] = useState(false);
  const [voiceNote, setVoiceNote] = useState(null);
  const [voiceFallback, setVoiceFallback] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [handoffText, setHandoffText] = useState("");
  const handoffTargets = React.useMemo(() => listHandoffTargets(mine, buddy.id), [mine, buddy.id]);
  const kitchenTarget = React.useMemo(
    () => handoffTargets.find((target) => /(厨房|厨|饮食|菜谱|菜单|做饭|烹饪|meal|kitchen|recipe|chef)/i.test(`${target.name} ${target.hint}`)) || null,
    [handoffTargets]
  );
  const fileRef = useRef(null);
  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceFallbackStartedRef = useRef(false);
  const accent = tint?.[2] || "#384877";
  const isLanguage = module.mode === "language";
  const speechLang = detectVoiceLanguage(
    `${module.label} ${module.instructions}`,
    isLanguage ? "en-US" : "zh-CN"
  );
  const speechSupported = typeof window !== "undefined"
    && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  // 录音识别到的原句先立即填入；语言功能再交给 AI 做 ASR 校准，只修识别误差。
  const handleVoiceText = async (raw) => {
    const text = String(raw || "").trim().slice(0, 2000);
    if (!text) return;
    setVoiceNote(null);
    setInput(text);
    if (!isLanguage) return;
    setVoiceCalibrating(true);
    try {
      const calibration = await calibrateVoiceTranscript({
        buddyId: buddy.id,
        transcript: text,
        language: speechLang,
        context: `${module.label} ${module.instructions || ""}`.slice(0, 600),
      });
      if (calibration?.text) {
        // 用户如果已经手动改过输入框，就不要覆盖 ta 的修改。
        setInput((current) => (current.trim() === text ? calibration.text.slice(0, 2000) : current));
        if (calibration.changed) setVoiceNote(calibration);
      }
    } catch (_error) {
      // 校准失败保留原始识别，不打断口语练习
    } finally {
      setVoiceCalibrating(false);
    }
  };

  const voiceRecorder = useSpeechRecorder({ onText: handleVoiceText });
  // 口语功能的英文/中文走录音转写，保证国内网络下也能识别；小语种仍走浏览器识别。
  const serverAsr = serverAsrSupports(speechLang);
  const recorderUsable = voiceRecorder.supported && (!isLanguage || serverAsr);
  const voiceWorking = voiceCalibrating || voiceRecorder.transcribing;
  const voiceActive = listening || voiceRecorder.recording;
  const preferRecorder = recorderUsable && (isLanguage || voiceFallback || !speechSupported);

  const thread = Array.isArray(state?.feature_threads?.[module.id]) ? state.feature_threads[module.id] : [];
  // 旧数据只有一个「最新结果」；新数据把每一版结果都存在对应的助手消息里，历史版本不会被覆盖。
  const legacyArtifact = state?.feature_artifacts?.[module.id] && typeof state.feature_artifacts[module.id] === "object"
    ? state.feature_artifacts[module.id]
    : null;
  const hasThreadArtifacts = thread.some((message) => message?.role === "assistant" && message.artifact);

  // 切换到别的功能时停止正在进行的录音/识别，避免把上一页的话填进新功能。
  useEffect(() => {
    voiceRecorder.cancel();
    try { recognitionRef.current?.abort?.(); } catch (_error) { /* ignore */ }
    setListening(false);
    setVoiceCalibrating(false);
    setVoiceNote(null);
    setVoiceFallback(false);
    voiceFallbackStartedRef.current = false;
  }, [module.id, buddy.id]);

  const { data, isLoading } = useQuery({
    queryKey: ["buddy", buddy.id, "feature-materials", module.id],
    queryFn: () => httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials`),
    enabled: !!buddy?.id && !!module?.id,
  });
  const materials = data?.materials || [];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 99999, behavior: "smooth" });
  }, [thread.length, sending]);

  useEffect(() => () => {
    try {
      recognitionRef.current?.abort?.();
    } catch {
      // 浏览器退出时忽略语音识别清理错误
    }
    if (typeof window !== "undefined") window.speechSynthesis?.cancel?.();
  }, []);

  const saveThread = async (messages) => {
    // 功能回答可能很长，控制落库体积；保留最近 12 条，足够接着聊。
    // artifact 跟着每条助手消息保存，因此用户连续追问时会保留每一版结果。
    const compact = messages.slice(-12).map((message) => ({
      ...message,
      content: String(message.content || "").slice(0, 2500),
    }));
    await patchAsync({ feature_threads: { [module.id]: compact } });
  };

  const updateArtifactStep = (threadIndex, stepIndex, done) => {
    const next = thread.map((message, index) => {
      if (index !== threadIndex || !message?.artifact || !Array.isArray(message.artifact.steps)) return message;
      return {
        ...message,
        artifact: {
          ...message.artifact,
          steps: message.artifact.steps.map((step, stepAt) =>
            stepAt === stepIndex ? { ...step, done } : step
          ),
        },
      };
    });
    patchAsync({ feature_threads: { [module.id]: next } }).catch(() => {});
  };

  const speak = (text, lang = speechLang) => {
    const clean = String(text || "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*_#`>]/g, "")
      .trim();
    if (!clean) return;
    if (typeof window === "undefined" || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      toast.info("当前浏览器不支持语音朗读，可以先用文字练习");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = lang;
    utterance.rate = 0.92;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const toggleListening = () => {
    if (typeof window === "undefined") return;
    // 口语功能优先走录音识别：国内网络下浏览器自带语音服务经常不可用。
    if (preferRecorder) {
      if (!voiceRecorder.supported) {
        toast.info("当前浏览器不支持录音，先用键盘输入也可以");
        return;
      }
      if (voiceWorking) return;
      voiceRecorder.toggle();
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      if (recorderUsable) {
        voiceRecorder.toggle();
        return;
      }
      toast.info(
        isLanguage && !serverAsr
          ? `当前浏览器暂不支持${voiceLanguageLabel(speechLang)}语音识别，先用键盘输入也可以`
          : "当前浏览器不支持语音识别，先用键盘输入也可以"
      );
      return;
    }
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }
    try {
      const recognition = new Recognition();
      recognition.lang = speechLang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.onresult = (event) => {
        let finalText = "";
        let interimText = "";
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const text = result?.[0]?.transcript || "";
          if (result?.isFinal) finalText += text;
          else interimText += text;
        }
        if (finalText.trim()) {
          handleVoiceText(finalText.trim().slice(0, 2000));
        } else if (interimText.trim()) {
          // 实时字幕先填进去，最终结果到达后再统一校准。
          setInput(interimText.trim().slice(0, 2000));
        }
      };
      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === "network" || event.error === "service-not-allowed") {
          if (recorderUsable && !voiceFallbackStartedRef.current) {
            voiceFallbackStartedRef.current = true;
            setVoiceFallback(true);
            toast.info("浏览器语音服务不可用，已切换为录音识别；请直接说话，停顿一下会自动识别");
            voiceRecorder.toggle();
          } else if (!recorderUsable) {
            toast.info(`当前网络下${voiceLanguageLabel(speechLang)}语音识别不可用，先用键盘输入也可以`);
          }
        } else if (event.error === "not-allowed") {
          toast.error("需要麦克风权限才能语音输入");
        } else if (event.error !== "aborted" && event.error !== "no-speech") {
          toast.error("没有听清，再说一次试试");
        }
      };
      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = recognition;
      voiceFallbackStartedRef.current = false;
      recognition.start();
      setListening(true);
    } catch (_error) {
      setListening(false);
      toast.error("语音识别启动失败，先用键盘输入也可以");
    }
  };

  const send = async (override, sourceArtifact = null) => {
    const text = String(typeof override === "string" ? override : input).trim();
    if (!text || sending || calling) return;
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
    }
    if (voiceRecorder.recording) {
      voiceRecorder.stop();
      return;
    }
    if (voiceWorking) return;
    setVoiceNote(null);
    const withAutoSteps = markCompletedStepsFromText(thread, text);
    const history = withAutoSteps
      .filter((message) => message && (message.role === "user" || message.role === "assistant"))
      .slice(-8)
      .map((message) => ({
        role: message.role,
        content: String(message.content || "").slice(0, 800),
      }));
    // 把最近几版结果带上，优先放用户这次点击的那一版。
    // 案号、效力状态和原文详情页都在上下文里，模型一次就能接着答，不必再让用户点「继续展开」。
    const focusArtifact = sourceArtifact && typeof sourceArtifact === "object" ? sourceArtifact : null;
    const recentArtifacts = [
      ...(legacyArtifact && !hasThreadArtifacts ? [legacyArtifact] : []),
      ...withAutoSteps
        .filter((message) => message?.role === "assistant" && message.artifact)
        .map((message) => message.artifact),
    ].slice(-3);
    const orderedArtifacts = focusArtifact
      ? [focusArtifact, ...recentArtifacts.filter((item) => item !== focusArtifact)]
      : recentArtifacts;
    const artifactContext = orderedArtifacts
      .map((item, index) => describeArtifactForContext(
        item,
        focusArtifact && item === focusArtifact ? "【当前结果·用户这次点击的对象】" : `近期结果 ${index + 1}`
      ))
      .join("\n\n")
      .slice(0, 4200);
    // 追问时保留上一版已经核验过的原文详情页，避免模型复用同一个案例时链接被后端当成「自造」清掉。
    const focusReferences = focusArtifact
      ? [
          ...(Array.isArray(focusArtifact.references) ? focusArtifact.references : []),
          ...(Array.isArray(focusArtifact.cards)
            ? focusArtifact.cards.map((card) => ({ title: card?.title, url: card?.source_url }))
            : []),
          ...(Array.isArray(focusArtifact.steps)
            ? focusArtifact.steps.map((step) => ({ title: step?.title, url: step?.action?.url }))
            : []),
        ]
          .filter((ref) => ref?.url && isTraceableSourceUrl(ref.url))
          .slice(0, 10)
      : [];
    const userMessage = { role: "user", content: text.slice(0, 2000), at: new Date().toISOString() };
    const next = [...withAutoSteps, userMessage].slice(-40);
    setInput("");
    setSending(true);
    try {
      await saveThread(next);
      const result = await call({
        mode: "feature",
        payload: {
          feature_id: module.id,
          message: text.slice(0, 2000),
          history,
          ...(artifactContext ? { artifact_context: artifactContext } : {}),
          ...(focusReferences.length > 0 ? { focus_references: focusReferences } : {}),
        },
      });
      const nextArtifact = result?.artifact && typeof result.artifact === "object"
        ? {
            ...result.artifact,
            references: Array.isArray(result.references) ? result.references.slice(0, 5) : [],
          }
        : null;
      const reply = String(
        result?.reply || result?.text || nextArtifact?.subtitle || nextArtifact?.title || ""
      ).trim();
      if (!reply && !nextArtifact) throw new Error("empty feature reply");
      const translation = isLanguage ? String(result?.translation || "").trim().slice(0, 1000) : "";
      await saveThread([
        ...next,
        {
          role: "assistant",
          content: reply || "已经按你的资料整理好了。",
          translation,
          at: new Date().toISOString(),
          ...(nextArtifact ? { artifact: nextArtifact } : {}),
        },
      ]);
    } catch (error) {
      setInput(text);
      toast.error(error?.data?.message || error?.message || "这个功能暂时没答上来，再试一次");
    } finally {
      setSending(false);
    }
  };

  const upload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setUploading(true);
    let added = 0;
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`「${file.name}」超过 20MB，换个小一点的文件`);
        continue;
      }
      try {
        const formData = new FormData();
        formData.append("file", file);
        const uploaded = await httpRequest("/api/uploads", { method: "POST", body: formData });
        await httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials`, {
          method: "POST",
          body: {
            file_url: uploaded.file_url,
            name: uploaded.file_name || file.name,
            type: uploaded.file_type || file.type,
          },
        });
        added += 1;
      } catch (error) {
        toast.error(error?.data?.message || error?.message || `「${file.name}」没能加进参考资料`);
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (added > 0) {
      await queryClient.invalidateQueries({ queryKey: ["buddy", buddy.id, "feature-materials", module.id] });
      toast.success(`已收下 ${added} 份参考资料，会并入这颗搭子的资料库；之后今日聊天和这个功能都会参考`);
    }
  };

  const removeMaterial = async (id) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials/${id}`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["buddy", buddy.id, "feature-materials", module.id] });
      toast.success("参考资料已移除");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "移除失败，再试一次");
    } finally {
      setDeletingId(null);
    }
  };

  const busy = sending || calling;

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${accent}12`, color: accent }}
          >
            <BuddyModuleIcon module={module} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-stone-900">{module.label}</h2>
              <span className={cn(
                "shrink-0 rounded-full px-1.5 py-0.5 text-[8px]",
                isLanguage ? "bg-[#eaf3ec] text-[#456852]" : "bg-[#eef2ff] text-[#384877]"
              )}>
                {isLanguage ? "双语口语" : "智能功能"}
              </span>
              {module.web_research !== false && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#fbf7ee] px-1.5 py-0.5 text-[8px] text-[#8a6f48]">
                  <Globe2 className="h-2.5 w-2.5" /> 联网
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-stone-400">
              {module.hint || "按你的需要，给出可以直接执行的结果。"}
            </p>
          </div>
        </div>

        {legacyArtifact && !hasThreadArtifacts && (
          <div className="mt-3">
            <FeatureArtifact
              artifact={legacyArtifact}
              tint={tint}
              featureMode={module.mode}
              onFollowup={(prompt, sourceArtifact) => send(prompt, sourceArtifact)}
              onSpeak={speak}
              buddyId={buddy.id}
              featureId={module.id}
            />
          </div>
        )}

        <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-stone-600">
              <FileText className="h-3 w-3" /> 参考资料
              <span className="font-normal text-stone-400">{materials.length} 份</span>
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex min-h-[26px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[9px] text-stone-500 disabled:opacity-40"
            >
              {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
              {uploading ? "上传中" : "上传"}
            </button>
          </div>
          {isLoading ? (
            <p className="mt-2 flex items-center gap-1 text-[10px] text-stone-400">
              <Loader2 className="h-3 w-3 animate-spin" /> 正在读资料…
            </p>
          ) : materials.length === 0 ? (
            <p className="mt-1.5 text-[10px] leading-relaxed text-stone-400">
              上传你的方案、菜单或训练资料；没有专属资料时，会参考「资料」里的内容。
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {materials.map((material) => (
                <li key={material.id} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5">
                  <FileText className="h-3 w-3 shrink-0 text-stone-400" />
                  <span className="min-w-0 flex-1 truncate text-[10px] text-stone-600">{material.name}</span>
                  <span className="shrink-0 text-[8px] text-stone-400">{materialDate(material.created_at)}</span>
                  <button
                    type="button"
                    onClick={() => removeMaterial(material.id)}
                    disabled={deletingId === material.id}
                    aria-label={`移除 ${material.name}`}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-stone-300 hover:bg-stone-50 hover:text-rose-500 disabled:opacity-40"
                  >
                    {deletingId === material.id
                      ? <Loader2 className="h-3 w-3 animate-spin" />
                      : <Trash2 className="h-3 w-3" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            multiple
            className="hidden"
            onChange={(event) => upload(event.target.files)}
          />
        </div>

        <div
          ref={scrollRef}
          className="mt-3 max-h-[min(540px,54dvh)] min-h-[120px] space-y-2.5 overflow-y-auto pr-0.5"
        >
          {thread.length === 0 ? (
            <div className="rounded-xl bg-[#FAF9F7] px-3 py-4 text-center">
              <p className="text-[11px] leading-relaxed text-stone-500">
                {isLanguage
                  ? "点麦克风说英语，或直接输入一句；我会用英语回应，并给中文翻译和表达建议。"
                  : `说说你的需求，我会按「${module.label}」的方式给出结果。`}
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {isLanguage && (
                  <button
                    type="button"
                    onClick={() => send("开始练习")}
                    className="rounded-full px-2.5 py-1 text-[9px] font-medium text-white"
                    style={{ background: accent }}
                  >
                    开始对话
                  </button>
                )}
                {(Array.isArray(module.examples) && module.examples.length > 0
                  ? module.examples
                  : isLanguage
                    ? ["开始一段点餐对话", "模拟一次面试开场", "帮我纠正这句话的说法"]
                    : []
                ).slice(0, 4).map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setInput(example)}
                    className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-500 hover:border-stone-300 hover:text-stone-700"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            thread.map((message, index) => (
              <div
                key={`${message.at || index}-${index}`}
                className={message.role === "user" ? "flex justify-end" : "w-full"}
              >
                {message.role === "user" ? (
                  <div
                    className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md px-3 py-2 text-[12px] leading-relaxed text-white"
                    style={{ background: accent }}
                  >
                    {message.content}
                  </div>
                ) : (
                  <div className="flex w-full flex-col gap-2">
                    <div className="max-w-[94%] rounded-2xl rounded-bl-md border border-stone-100 bg-[#FAF9F7] px-3 py-2">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1 prose prose-sm max-w-none break-words overflow-x-auto text-[12px] leading-relaxed text-stone-700 prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 prose-headings:mb-1 prose-headings:mt-2 prose-headings:text-[13px] prose-strong:text-stone-800">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{String(message.content || "")}</ReactMarkdown>
                        </div>
                        {isLanguage && (
                          <button
                            type="button"
                            onClick={() => speak(message.content)}
                            aria-label="朗读英文"
                            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-white hover:text-stone-600"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {isLanguage && message.translation && (
                        <p className="mt-1.5 border-t border-stone-200/70 pt-1.5 text-[10px] leading-relaxed text-stone-500">
                          {message.translation}
                        </p>
                      )}
                    </div>
                    {message.artifact && (
                      <>
                        <FeatureArtifact
                          artifact={message.artifact}
                          tint={tint}
                          featureMode={module.mode}
                          onFollowup={(prompt, sourceArtifact) => send(prompt, sourceArtifact)}
                          onSpeak={speak}
                          onStepToggle={(stepIndex, done) => updateArtifactStep(index, stepIndex, done)}
                          buddyId={buddy.id}
                          featureId={module.id}
                        />
                        {handoffTargets.length > 0 && (
                          <div className="mt-1.5 flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setHandoffText(artifactHandoffText(message.artifact, message.content));
                                setHandoffOpen(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-500 hover:border-stone-300 hover:text-stone-700"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              {kitchenTarget ? `交给${kitchenTarget.name}排成餐食` : "交给别的搭子继续执行"}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          {busy && (
            <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
              <Loader2 className="h-3 w-3 animate-spin" /> 正在查资料并整理结果…
            </div>
          )}
        </div>

        {voiceNote?.changed && (
          <div className="mx-1 mb-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#c9d5ef] bg-[#EEF2FF] px-2 py-1 text-[9px] leading-relaxed text-[#384877]">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="font-medium">语音已校准</span>
            {voiceNote.changes?.length > 0 ? (
              <span className="min-w-0 truncate text-[#384877]/80">
                {voiceNote.changes.slice(0, 2).map((change) => `${change.from || "…"}→${change.to || "…"}`).join(" · ")}
              </span>
            ) : (
              <span className="text-[#384877]/80">已修正识别误差</span>
            )}
            <button
              type="button"
              onClick={() => speak(voiceNote.text)}
              className="ml-auto shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[8px]"
            >
              朗读
            </button>
            <button
              type="button"
              onClick={() => {
                setInput(voiceNote.original);
                setVoiceNote(null);
              }}
              className="shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[8px]"
            >
              用原句
            </button>
          </div>
        )}

        <div className="mt-2.5 rounded-xl border border-stone-200 bg-white p-1.5">
          <textarea
            value={input}
            onChange={(event) => {
              setInput(event.target.value.slice(0, 2000));
              if (voiceNote) setVoiceNote(null);
            }}
            onKeyDown={(event) => {
              // 回车直接发送；Shift+Enter 换行。中文输入法组词中的回车不发送。
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send();
              }
            }}
            rows={2}
            placeholder={voiceRecorder.recording
              ? "正在录音，说完停顿一下会自动识别…"
              : voiceCalibrating
                ? "正在校准识别结果…"
                : voiceRecorder.transcribing
                  ? "正在识别语音…"
                  : listening
                    ? "正在听，说完再点一下麦克风…"
                    : (module.placeholder || (isLanguage ? "用英语回答，或点麦克风说…" : "说说你的需求，或点麦克风…"))}
            className="w-full resize-none bg-transparent px-2 py-1 text-[16px] leading-relaxed text-stone-700 placeholder:text-stone-400 focus:outline-none sm:text-[12px]"
          />
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="truncate text-[9px] text-stone-400">
              {voiceRecorder.recording
                ? "正在录音，说完停顿一下会自动识别，也可以点麦克风立即结束"
                : voiceCalibrating
                  ? "正在校准语音，只修正识别误差…"
                  : voiceRecorder.transcribing
                    ? "正在识别语音，马上填入输入框…"
                    : listening
                      ? "正在听，说完点一下麦克风停止"
                      : isLanguage
                        ? "Enter 发送 · Shift+Enter 换行；可朗读英文，也可点麦克风"
                        : (module.web_research !== false
                          ? "Enter 发送 · Shift+Enter 换行；联网核对来源"
                          : "Enter 发送 · Shift+Enter 换行；优先参考资料")}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleListening}
                disabled={busy || voiceWorking}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full border transition-colors disabled:opacity-40",
                  voiceActive
                    ? "border-rose-200 bg-rose-50 text-rose-500"
                    : "border-stone-200 text-stone-500 hover:border-stone-300 hover:text-stone-700"
                )}
                aria-label={voiceActive ? "停止语音输入" : "语音输入"}
                title={voiceWorking
                  ? "正在识别语音…"
                  : voiceActive
                    ? (voiceRecorder.recording ? "停止录音并识别" : "停止语音输入")
                    : `语音输入（${voiceLanguageLabel(speechLang)}）`}
              >
                {voiceWorking
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  : voiceActive
                    ? <MicOff className="h-3.5 w-3.5" />
                    : <Mic className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => send()}
                disabled={!input.trim() || busy || voiceActive}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40"
                style={{ background: accent }}
                aria-label={`发送给${module.label}`}
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </section>

      <BuddyHandoffDialog
        open={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        fromBuddy={buddy}
        mine={mine}
        sourceText={handoffText}
        initialTargetId={kitchenTarget?.id || ""}
      />
    </div>
  );
}
