import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  Eye,
  EyeOff,
  Lightbulb,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import { useSpeechRecorder } from "@/hooks/useSpeechRecorder";
import { calibrateVoiceTranscript } from "@/lib/voiceCalibration";
import { serverAsrSupports, voiceLanguageLabel } from "@/lib/voiceLanguages";
import {
  localEvaluateTheaterAnswer,
  normalizeTheaterVerdict,
  theaterBeatContext,
  theaterBeatLines,
  theaterBeatList,
  theaterLanguageMeta,
  theaterLevelMeta,
  theaterSceneContext,
  theaterUserBeatOrdinal,
  theaterUserBeats,
} from "@/lib/languageTheater";
import TheaterStage3D from "../theater/TheaterStage3D";

const TONE_LABELS = {
  warm: "亲切",
  happy: "愉快",
  curious: "好奇",
  surprised: "惊讶",
  thinking: "思考",
  neutral: "平静",
  playful: "俏皮",
  polite: "礼貌",
  serious: "认真",
  laugh: "笑",
  apologetic: "抱歉",
  loud: "大声",
};

function speechRateForLevel(level) {
  if (level === "beginner") return 0.82;
  if (level === "advanced") return 0.98;
  return 0.9;
}

function sameExpression(a, b) {
  const clean = (value) => String(value || "").toLowerCase().replace(/[.,!?;:'"，。！？；：、\s]/g, "");
  return clean(a) === clean(b) && clean(a) !== "";
}

function formatDuration(seconds) {
  const safe = Math.max(0, Math.round(Number(seconds) || 0));
  if (safe < 60) return `${safe} 秒`;
  return `${Math.floor(safe / 60)} 分 ${safe % 60} 秒`;
}

function characterForSpeaker(scene, speakerId) {
  const list = Array.isArray(scene?.characters) ? scene.characters : [];
  return list.find((item) => item.id === speakerId) || list[0] || { id: "a", name: "角色", role: "" };
}

function speakerSide(scene, speakerId) {
  const list = Array.isArray(scene?.characters) ? scene.characters : [];
  const index = list.findIndex((item) => item.id === speakerId);
  return index === 1 ? "right" : "left";
}

function initialPhaseFor(session) {
  const beats = theaterBeatList(session?.scene);
  const beat = beats[session?.beatIndex ?? 0];
  if (!beat) return "complete";
  return beat.type === "user" ? "waiting" : "acting";
}

export default function TheaterSession({
  buddy,
  tint,
  initialSession,
  onPersist,
  onExit,
  onComplete,
}) {
  const scene = initialSession.scene;
  const languageMeta = useMemo(() => theaterLanguageMeta(scene?.language || initialSession.language), [scene?.language, initialSession.language]);
  const levelMeta = useMemo(() => theaterLevelMeta(initialSession.level), [initialSession.level]);
  const speechLang = scene?.language || initialSession.language || "en-US";
  const beats = useMemo(() => theaterBeatList(scene), [scene]);
  const userBeats = useMemo(() => theaterUserBeats(scene), [scene]);
  const characters = useMemo(() => (Array.isArray(scene?.characters) ? scene.characters.slice(0, 2) : []), [scene]);

  const sessionRef = useRef(initialSession);
  const [session, setSession] = useState(initialSession);
  const [phase, setPhase] = useState(() => initialPhaseFor(initialSession));
  const [lineIndex, setLineIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [showHint, setShowHint] = useState(false);
  const [showTranslation, setShowTranslation] = useState(true);
  const [showTranscript, setShowTranscript] = useState(false);
  const [autoRead, setAutoRead] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceCalibrating, setVoiceCalibrating] = useState(false);
  const [voiceNote, setVoiceNote] = useState(null);
  const [voiceFallback, setVoiceFallback] = useState(false);
  const [completedSummary, setCompletedSummary] = useState(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const aliveRef = useRef(true);
  const autoReadRef = useRef(true);
  const onPersistRef = useRef(onPersist);
  const onCompleteRef = useRef(onComplete);
  const onExitRef = useRef(onExit);
  const correctTimerRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceFallbackStartedRef = useRef(false);
  const completedRef = useRef(false);
  const goNextBeatRef = useRef(null);
  const speakLineRef = useRef(null);
  const inputRef = useRef(null);
  const transcriptEndRef = useRef(null);

  useEffect(() => { onPersistRef.current = onPersist; }, [onPersist]);
  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);
  useEffect(() => { onExitRef.current = onExit; }, [onExit]);
  useEffect(() => { autoReadRef.current = autoRead; }, [autoRead]);

  const currentBeat = beats[session.beatIndex] || null;
  const isUserBeat = currentBeat?.type === "user";
  const exchangeLines = useMemo(
    () => (currentBeat && currentBeat.type === "exchange" ? theaterBeatLines(currentBeat) : []),
    [currentBeat]
  );
  const activeLine = useMemo(() => {
    if (!currentBeat) return null;
    if (isUserBeat) {
      return {
        speaker: currentBeat.speaker,
        text: currentBeat.prompt_text,
        translation: currentBeat.prompt_translation,
        tone: "curious",
      };
    }
    return exchangeLines[Math.min(lineIndex, Math.max(0, exchangeLines.length - 1))] || null;
  }, [currentBeat, isUserBeat, exchangeLines, lineIndex]);

  const activeSpeaker = activeLine ? characterForSpeaker(scene, activeLine.speaker) : null;
  const activeTone = phase === "correct" ? "happy" : phase === "wrong" ? "apologetic" : activeLine?.tone || "neutral";
  const stageSpeakingId = useMemo(() => {
    // 答错时虚拟人停下来等用户换个说法，不继续做说话动作，避免误以为剧情还在推进。
    if (phase === "acting" || phase === "correct") return activeLine?.speaker || null;
    return null;
  }, [phase, activeLine?.speaker]);
  const stageMood = useMemo(() => {
    if (phase === "evaluating") return "evaluating";
    if (phase === "feedback") return "feedback";
    return phase;
  }, [phase]);

  const attemptsForBeat = currentBeat ? Number(session.attempts?.[currentBeat.id] || 0) : 0;
  const userBeatOrdinal = currentBeat && isUserBeat ? theaterUserBeatOrdinal(scene, session.beatIndex) : 0;
  const totalUserBeats = Math.max(1, userBeats.length);
  const progressPct = Math.min(100, Math.round((Number(session.answered || 0) / totalUserBeats) * 100));
  const transcript = Array.isArray(session.transcript) ? session.transcript : [];
  const startedAtMs = new Date(session.startedAt || Date.now()).getTime() || Date.now();
  const elapsedSeconds = Math.max(0, Math.floor((nowTick - startedAtMs) / 1000));

  /* ---------- 保存与状态更新 ---------- */

  const commitSession = useCallback((updater, { persist = true } = {}) => {
    const prev = sessionRef.current;
    const next = typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
    sessionRef.current = next;
    setSession(next);
    if (persist) onPersistRef.current?.(next);
    return next;
  }, []);

  /* ---------- 朗读 ---------- */

  const stopSpeaking = useCallback(() => {
    try {
      if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (_error) {
      // ignore speech errors
    }
  }, []);

  const speakLine = useCallback((line, { force = false } = {}) => {
    if (!line?.text) return;
    if (!force && !autoReadRef.current) return;
    if (typeof window === "undefined" || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return;
    try {
      const utterance = new SpeechSynthesisUtterance(String(line.text).slice(0, 500));
      utterance.lang = speechLang;
      utterance.rate = speechRateForLevel(sessionRef.current.level);
      const speaker = characterForSpeaker(scene, line.speaker);
      utterance.pitch = speaker?.gender === "female" ? 1.12 : speaker?.gender === "male" ? 0.86 : 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (_error) {
      // 浏览器不支持时静默降级为文字
    }
  }, [speechLang, scene]);
  useEffect(() => { speakLineRef.current = speakLine; }, [speakLine]);

  /* ---------- 语音输入 ---------- */

  const handleVoiceText = useCallback(async (raw) => {
    const text = String(raw || "").trim().slice(0, 800);
    if (!text) return;
    setVoiceNote(null);
    setAnswer(text);
    if (!scene?.language) return;
    setVoiceCalibrating(true);
    try {
      const calibration = await calibrateVoiceTranscript({
        buddyId: buddy.id,
        transcript: text,
        language: speechLang,
        context: `${scene.title || ""} ${currentBeat?.prompt_text || ""} ${currentBeat?.meaning || ""}`.slice(0, 600),
      });
      if (calibration?.text) {
        setAnswer((current) => (current.trim() === text ? calibration.text.slice(0, 800) : current));
        if (calibration.changed) setVoiceNote(calibration);
      }
    } catch (_error) {
      // 校准失败时保留原始识别，不打断练习
    } finally {
      if (aliveRef.current) setVoiceCalibrating(false);
    }
  }, [buddy.id, scene?.title, scene?.language, speechLang, currentBeat?.prompt_text, currentBeat?.meaning]);

  const voiceRecorder = useSpeechRecorder({ onText: handleVoiceText, maxSeconds: 35 });
  const serverAsr = serverAsrSupports(speechLang);
  const recorderUsable = voiceRecorder.supported && serverAsr;
  const voiceWorking = voiceCalibrating || voiceRecorder.transcribing;
  const voiceActive = listening || voiceRecorder.recording;
  const preferRecorder = recorderUsable;

  const recognitionSupported = typeof window !== "undefined"
    && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const toggleListening = useCallback(() => {
    if (phase !== "waiting" && phase !== "wrong") {
      toast.info("等虚拟人把话说完，再开口回应");
      return;
    }
    if (typeof window === "undefined") return;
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
      toast.info(
        serverAsr
          ? "当前浏览器不支持语音输入，先用键盘输入也可以"
          : `当前浏览器暂不支持${voiceLanguageLabel(speechLang)}语音识别，先用键盘输入也可以`
      );
      return;
    }
    if (listening) {
      try { recognitionRef.current?.stop?.(); } catch (_error) { /* ignore */ }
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
          const chunk = result?.[0]?.transcript || "";
          if (result?.isFinal) finalText += chunk;
          else interimText += chunk;
        }
        if (finalText.trim()) {
          handleVoiceText(finalText.trim().slice(0, 800));
        } else if (interimText.trim()) {
          setAnswer(interimText.trim().slice(0, 800));
        }
      };
      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === "network" || event.error === "service-not-allowed") {
          if (recorderUsable && !voiceFallbackStartedRef.current) {
            voiceFallbackStartedRef.current = true;
            setVoiceFallback(true);
            toast.info("浏览器语音服务不可用，已切换为录音识别");
            voiceRecorder.toggle();
          } else {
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
  }, [phase, preferRecorder, voiceRecorder, voiceWorking, serverAsr, speechLang, listening, recorderUsable, handleVoiceText]);

  useEffect(() => {
    // 切到下一句/离开舞台时停止上一句的录音与识别
    voiceRecorder.cancel();
    try { recognitionRef.current?.abort?.(); } catch (_error) { /* ignore */ }
    setListening(false);
    setVoiceCalibrating(false);
    setVoiceNote(null);
    setVoiceFallback(false);
    voiceFallbackStartedRef.current = false;
  }, [scene?.id, session.beatIndex]);

  /* ---------- 结束 / 推进 / 重来 ---------- */

  const finishScene = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    stopSpeaking();
    try { recognitionRef.current?.abort?.(); } catch (_error) { /* ignore */ }
    voiceRecorder.cancel();
    const current = sessionRef.current;
    const total = Math.max(1, userBeats.length);
    const answered = Math.max(Number(current.answered) || 0, total);
    const firstTry = Number(current.firstTry) || 0;
    const summary = {
      id: current.id,
      scene_id: scene?.id || "",
      title: scene?.title || "口语剧场",
      level: current.level,
      language: current.language,
      answered,
      first_try: firstTry,
      accuracy: Math.round((firstTry / total) * 100),
      duration_sec: Math.max(0, Math.round((Date.now() - startedAtMs) / 1000)),
      completed_at: new Date().toISOString(),
      custom: current.custom === true,
      background: scene?.background || "generic",
    };
    setCompletedSummary(summary);
    setPhase("complete");
    onCompleteRef.current?.(summary, current);
  }, [scene, userBeats.length, startedAtMs, stopSpeaking, voiceRecorder]);

  const goNextBeat = useCallback(() => {
    const current = sessionRef.current;
    const nextIndex = Number(current.beatIndex || 0) + 1;
    if (nextIndex >= beats.length) {
      finishScene();
      return;
    }
    stopSpeaking();
    setLineIndex(0);
    setFeedback(null);
    setAnswer("");
    setShowHint(false);
    setSubmitting(false);
    commitSession({ beatIndex: nextIndex });
    const nextBeat = beats[nextIndex];
    setPhase(nextBeat?.type === "user" ? "waiting" : "acting");
  }, [beats, commitSession, finishScene, stopSpeaking]);

  goNextBeatRef.current = goNextBeat;

  const restartScene = useCallback(() => {
    if (correctTimerRef.current) {
      clearTimeout(correctTimerRef.current);
      correctTimerRef.current = null;
    }
    stopSpeaking();
    voiceRecorder.cancel();
    try { recognitionRef.current?.abort?.(); } catch (_error) { /* ignore */ }
    completedRef.current = false;
    setCompletedSummary(null);
    setFeedback(null);
    setAnswer("");
    setShowHint(false);
    setLineIndex(0);
    setSubmitting(false);
    const fresh = {
      id: `${scene?.id || "scene"}-${Date.now().toString(36)}`,
      scene,
      level: initialSession.level || "beginner",
      language: scene?.language || initialSession.language || "en-US",
      beatIndex: 0,
      attempts: {},
      firstTry: 0,
      answered: 0,
      startedAt: new Date().toISOString(),
      transcript: [],
      custom: initialSession.custom === true || scene?.custom === true,
    };
    sessionRef.current = fresh;
    setSession(fresh);
    onPersistRef.current?.(fresh);
    setPhase(initialPhaseFor(fresh));
  }, [scene, initialSession.level, initialSession.language, initialSession.custom, stopSpeaking, voiceRecorder]);

  /* ---------- 播放虚拟人对话 ---------- */

  useEffect(() => {
    if (phase !== "acting" || !currentBeat || currentBeat.type !== "exchange") return undefined;
    const lines = theaterBeatLines(currentBeat);
    if (lines.length === 0) {
      const skip = setTimeout(() => goNextBeatRef.current?.(), 220);
      return () => clearTimeout(skip);
    }
    const line = lines[Math.min(lineIndex, lines.length - 1)];
    if (!line) return undefined;
    if (autoReadRef.current) speakLineRef.current?.(line);
    const charCount = String(line.text || "").length;
    const duration = Math.min(6800, Math.max(1900, charCount * 52 + 1000));
    const timer = setTimeout(() => {
      if (lineIndex + 1 < lines.length) {
        setLineIndex((current) => current + 1);
      } else {
        goNextBeatRef.current?.();
      }
    }, duration);
    return () => clearTimeout(timer);
  }, [phase, session.beatIndex, lineIndex, currentBeat]);

  // 进入用户回合时朗读虚拟人的提问
  useEffect(() => {
    if (phase !== "waiting" || !currentBeat || currentBeat.type !== "user") return;
    if (!autoReadRef.current) return;
    speakLineRef.current?.({
      text: currentBeat.prompt_text,
      speaker: currentBeat.speaker,
    });
    // 只在进入这一回合时读一次
  }, [phase, session.beatIndex]);

  // 计时显示
  useEffect(() => {
    if (phase === "complete") return undefined;
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (correctTimerRef.current) clearTimeout(correctTimerRef.current);
      stopSpeaking();
      voiceRecorder.cancel();
      try { recognitionRef.current?.abort?.(); } catch (_error) { /* ignore */ }
    };
  }, []);

  /* ---------- 提交回答与语义判分 ---------- */

  const submitAnswer = useCallback(async () => {
    if (!isUserBeat || !currentBeat) return;
    if (phase !== "waiting" && phase !== "wrong") return;
    if (submitting) return;
    if (voiceRecorder.recording) {
      voiceRecorder.stop();
      return;
    }
    if (voiceWorking) return;
    const text = String(answer || "").trim().slice(0, 800);
    if (!text) {
      toast.info("先输入或说一句你的回应，再说对意思虚拟人才会继续");
      inputRef.current?.focus();
      return;
    }
    if (listening) {
      try { recognitionRef.current?.stop?.(); } catch (_error) { /* ignore */ }
      setListening(false);
    }
    stopSpeaking();
    const attemptNumber = attemptsForBeat + 1;
    setSubmitting(true);
    setPhase("evaluating");
    setFeedback(null);
    const localFallback = localEvaluateTheaterAnswer({
      answer: text,
      beat: currentBeat,
      language: speechLang,
      attempts: attemptNumber,
    });
    let verdictRaw = null;
    try {
      const response = await httpRequest(`/api/buddies/${buddy.id}/theater/evaluate`, {
        method: "POST",
        body: {
          level: sessionRef.current.level,
          language: speechLang,
          scene: theaterSceneContext(scene),
          beat: theaterBeatContext(currentBeat),
          answer: text,
          attempts: attemptNumber,
          history: (sessionRef.current.transcript || [])
            .filter((entry) => entry?.role === "user" && entry.text)
            .slice(-4)
            .map((entry) => ({ role: "user", text: String(entry.text).slice(0, 180) })),
        },
      });
      verdictRaw = response?.verdict;
    } catch (error) {
      toast.info("判分网络有点慢，先用本地语义参考继续");
      verdictRaw = localFallback;
    }
    if (!aliveRef.current) return;
    const verdict = normalizeTheaterVerdict(verdictRaw, localFallback);
    const entry = {
      role: "user",
      speaker: "你",
      text,
      at: new Date().toISOString(),
      correct: verdict.correct,
      feedback: verdict.feedback_zh,
      correction: verdict.correction,
      translation: verdict.translation,
      meaning_gap: verdict.meaning_gap,
      wrong_language: verdict.wrong_language,
    };
    // 答对后 1.8 秒会自动进入下一拍：先更新本地会话，等真正推进时再一起落库，
    // 避免用户在过渡瞬间退出后重进、同一句被重复计分。
    const updated = commitSession((current) => ({
      ...current,
      attempts: { ...(current.attempts || {}), [currentBeat.id]: attemptNumber },
      answered: verdict.correct ? (Number(current.answered) || 0) + 1 : current.answered,
      firstTry: verdict.correct && attemptNumber === 1 ? (Number(current.firstTry) || 0) + 1 : current.firstTry,
      transcript: [...(Array.isArray(current.transcript) ? current.transcript : []), entry].slice(-40),
    }), { persist: !verdict.correct });
    setSubmitting(false);
    setFeedback({ ...verdict, answer: text, attempt: attemptNumber });
    if (verdict.correct) {
      setPhase("correct");
      setAnswer("");
      if (correctTimerRef.current) clearTimeout(correctTimerRef.current);
      correctTimerRef.current = setTimeout(() => {
        correctTimerRef.current = null;
        if (aliveRef.current) goNextBeatRef.current?.();
      }, 1800);
    } else {
      setPhase("wrong");
      if (verdict.wrong_language) setShowHint(true);
      // 保留输入，方便用户在原句基础上修改
      if (aliveRef.current) {
        window.setTimeout(() => inputRef.current?.focus(), 60);
      }
    }
    void updated;
  }, [isUserBeat, currentBeat, phase, submitting, voiceRecorder, voiceWorking, answer, listening, stopSpeaking, attemptsForBeat, speechLang, buddy.id, scene, commitSession]);

  /* ---------- 渲染 ---------- */

  if (phase === "complete" && completedSummary) {
    const accuracy = completedSummary.accuracy;
    return (
      <div className="theater-feedback-in space-y-3">
        <div className="relative overflow-hidden rounded-[28px] border border-[#c9d5f2]/30 bg-[linear-gradient(150deg,#222d49_0%,#384877_48%,#4f6296_100%)] p-5 text-white shadow-[0_24px_60px_-32px_rgba(30,45,78,0.55)] sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#dbe5fb]/15 blur-2xl" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#dbe5fb]/60 to-transparent" />
          <div className="relative">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#dbe5fb]/30 bg-white/10 px-2.5 py-1 text-[10px] text-[#dbe5fb]">
              <Clapperboard className="h-3 w-3" /> 口语剧场 · 演出完成
            </div>
            <h3 className="mt-3 text-xl font-semibold leading-snug sm:text-2xl">{completedSummary.title}</h3>
            <p className="mt-1 text-[12px] leading-relaxed text-white/70">
              {scene?.subtitle || scene?.goal}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-white/10 px-2.5 py-2.5 text-center">
                <div className="text-[10px] text-white/55">一次通过</div>
                <div className="mt-1 text-lg font-semibold text-[#dbe5fb]">
                  {completedSummary.first_try}/{totalUserBeats}
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 px-2.5 py-2.5 text-center">
                <div className="text-[10px] text-white/55">一次通过率</div>
                <div className="mt-1 text-lg font-semibold text-[#dbe5fb]">{accuracy}%</div>
              </div>
              <div className="rounded-2xl bg-white/10 px-2.5 py-2.5 text-center">
                <div className="text-[10px] text-white/55">用时</div>
                <div className="mt-1 text-lg font-semibold text-[#dbe5fb]">{formatDuration(completedSummary.duration_sec)}</div>
              </div>
            </div>
            {(Array.isArray(scene?.key_phrases) ? scene.key_phrases : []).length > 0 && (
              <div className="mt-4 rounded-2xl border border-white/10 bg-black/15 p-3">
                <div className="text-[10px] tracking-[0.16em] text-white/50">今天用上的表达</div>
                <div className="mt-2 space-y-1.5">
                  {scene.key_phrases.slice(0, 4).map((phrase, index) => (
                    <div key={`${phrase.text}-${index}`} className="flex items-start justify-between gap-2 text-[12px]">
                      <div className="min-w-0">
                        <span className="font-medium text-white/95">{phrase.text}</span>
                        <span className="mt-0.5 block text-[10px] text-white/55">{phrase.translation}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakLine({ text: phrase.text }, { force: true })}
                        className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/70 hover:bg-white/20"
                        aria-label="朗读这个表达"
                      >
                        <Volume2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={restartScene}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#2f3d66] transition-colors hover:bg-[#eef2fb] active:scale-[0.98]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> 再演一遍
              </button>
              <button
                type="button"
                onClick={() => onExitRef.current?.({ completed: true })}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 text-[13px] font-medium text-white transition-colors hover:bg-white/15"
              >
                换个场景 <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
        {transcript.length > 0 && (
          <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-stone-500">这一场的表达回看</div>
            <div className="mt-2 space-y-2">
              {transcript.map((entry, index) => (
                <div key={`${entry.at || index}-${index}`} className="rounded-xl bg-[#FAF9F7] px-3 py-2">
                  <div className="flex items-start gap-2">
                    {entry.correct ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] leading-relaxed text-stone-700">{entry.text}</p>
                      {entry.correction && !sameExpression(entry.correction, entry.text) && (
                        <p className="mt-1 text-[10px] leading-relaxed text-stone-500">
                          参考：{entry.correction}
                          {entry.translation ? ` · ${entry.translation}` : ""}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const activeSpeakerMeta = activeSpeaker || { name: "旁白", role: "", id: "a" };
  const bubbleSide = activeLine ? speakerSide(scene, activeLine.speaker) : "left";
  const showReference = Boolean(
    feedback
    && !feedback.correct
    && (feedback.attempt >= 2 || feedback.wrong_language || (feedback.meaning_ok && feedback.attempt >= 1))
  );
  const correctionDiffers = Boolean(feedback?.correction && !sameExpression(feedback.correction, feedback.answer));
  const inputDisabled = !(phase === "waiting" || phase === "wrong") || submitting || voiceWorking;
  const inputPlaceholder = phase === "acting"
    ? "先听虚拟人把话说完…"
    : phase === "evaluating"
      ? "正在理解你的意思…"
      : phase === "correct"
        ? "意思到位，虚拟人正在继续互动…"
        : phase === "wrong"
          ? `换个说法再试一次（用${languageMeta.label}回应）…`
          : `用${languageMeta.label}回应${activeSpeakerMeta.name}…`;
  const stepDots = beats.map((beat, index) => ({
    id: beat.id || index,
    user: beat.type === "user",
    done: index < session.beatIndex || (index === session.beatIndex && (phase === "correct" || phase === "complete")),
    current: index === session.beatIndex,
  }));

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-[28px] border border-[#c9d5f2]/45 bg-[#1d2740] shadow-[0_26px_64px_-34px_rgba(30,45,78,0.55)]">
        <div className="relative h-[310px] sm:h-[360px] lg:h-[392px]">
          <TheaterStage3D
            scene={scene}
            speakingId={stageSpeakingId}
            mood={stageMood}
            tone={activeTone}
          />

          {/* 顶部玻璃信息栏 */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3">
            <div className="pointer-events-auto flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  onExitRef.current?.({ keepActive: true });
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/30 text-white/85 backdrop-blur-md transition-colors hover:bg-black/45"
                aria-label="返回场景列表"
                title="返回场景列表（进度会保留）"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0 rounded-2xl border border-white/10 bg-black/25 px-3 py-1.5 backdrop-blur-md">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold leading-tight text-white">
                  <span className="truncate">{scene.title}</span>
                  {scene.custom && <span className="shrink-0 rounded-full bg-[#dbe5fb]/20 px-1.5 py-0.5 text-[8px] text-[#dbe5fb]">自定义</span>}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[9px] text-white/55">
                  <span className="truncate">{scene.location}</span>
                  <span className="shrink-0">·</span>
                  <span className="shrink-0">{levelMeta.label} {levelMeta.cefr}</span>
                </div>
              </div>
            </div>
            <div className="pointer-events-auto flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setShowTranslation((value) => !value)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/30 text-white/80 backdrop-blur-md transition-colors hover:bg-black/45"
                aria-label={showTranslation ? "隐藏中文翻译" : "显示中文翻译"}
                title={showTranslation ? "隐藏中文翻译" : "显示中文翻译"}
              >
                {showTranslation ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !autoRead;
                  setAutoRead(next);
                  if (!next) stopSpeaking();
                }}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition-colors",
                  autoRead
                    ? "border-[#dbe5fb]/40 bg-[#dbe5fb]/20 text-[#dbe5fb]"
                    : "border-white/15 bg-black/30 text-white/55 hover:bg-black/45"
                )}
                aria-label={autoRead ? "关闭自动朗读" : "开启自动朗读"}
                title={autoRead ? "自动朗读已开启" : "自动朗读已关闭"}
              >
                {autoRead ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={restartScene}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/30 text-white/75 backdrop-blur-md transition-colors hover:bg-black/45"
                aria-label="重新开始这个场景"
                title="重新开始"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 角色小名牌 */}
          <div className="pointer-events-none absolute left-3 top-[74px] z-10 hidden flex-col gap-1.5 sm:flex">
            {characters.map((character, index) => {
              const speaking = stageSpeakingId === character.id;
              return (
                <div
                  key={character.id || index}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] backdrop-blur-md transition-colors",
                    speaking
                      ? "border-[#dbe5fb]/50 bg-black/45 text-white"
                      : "border-white/10 bg-black/20 text-white/60"
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", speaking ? "bg-[#dbe5fb]" : "bg-white/30")} />
                  <span className="font-medium">{character.name}</span>
                  {character.role && <span className="text-white/45">· {character.role}</span>}
                </div>
              );
            })}
          </div>

          {/* 顶部进度条（底部细线） */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[3px] bg-black/20">
            <div
              className="h-full bg-gradient-to-r from-[#e8c58a] to-[#f7e4be] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* 台词气泡 */}
          {activeLine && (
            <div
              key={`${session.beatIndex}-${lineIndex}-${phase === "waiting" || phase === "wrong" ? "prompt" : "line"}`}
              className={cn(
                "theater-bubble-in pointer-events-auto absolute inset-x-3 bottom-3 z-10 sm:inset-x-5 sm:bottom-4",
                bubbleSide === "right" ? "flex justify-end" : "flex justify-start"
              )}
            >
              <div className="max-w-[92%] rounded-2xl border border-white/15 bg-[#1d2740]/88 px-3.5 py-2.5 text-white shadow-[0_16px_38px_rgba(0,0,0,0.35)] backdrop-blur-md sm:max-w-[80%] sm:px-4 sm:py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-1.5 text-[10px] text-white/60">
                    <span className="truncate font-medium text-[#dbe5fb]">{activeSpeakerMeta.name}</span>
                    {activeSpeakerMeta.role && <span className="truncate">· {activeSpeakerMeta.role}</span>}
                    {activeLine.tone && TONE_LABELS[activeLine.tone] && (
                      <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[8px] text-white/55">
                        {TONE_LABELS[activeLine.tone]}
                      </span>
                    )}
                    {phase === "waiting" && (
                      <span className="shrink-0 rounded-full bg-[#dbe5fb]/20 px-1.5 py-0.5 text-[8px] font-medium text-[#dbe5fb]">
                        轮到你 · 第 {userBeatOrdinal}/{totalUserBeats} 句
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakLine({ text: activeLine.text, speaker: activeLine.speaker }, { force: true })}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/65 transition-colors hover:bg-white/20"
                    aria-label="再听一遍这句"
                    title="再听一遍"
                  >
                    <Volume2 className="h-3 w-3" />
                  </button>
                </div>
                <p className="mt-1.5 text-[14px] font-medium leading-relaxed tracking-[0.01em] text-white sm:text-[16px]">
                  {activeLine.text}
                </p>
                {showTranslation && activeLine.translation && (
                  <p className="mt-1 text-[11px] leading-relaxed text-white/60 sm:text-[12px]">
                    {activeLine.translation}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 判分中的轻提示 */}
          {phase === "evaluating" && (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center">
              <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/45 px-3.5 py-1.5 text-[11px] text-white/85 backdrop-blur-md">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#dbe5fb]" />
                正在理解你的意思…
              </div>
            </div>
          )}

          {/* 进度点 */}
          <div className="pointer-events-none absolute bottom-[68px] right-3 z-10 hidden items-center gap-1 sm:flex">
            {stepDots.map((dot) => (
              <span
                key={dot.id}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  dot.user ? "w-4" : "w-1.5",
                  dot.done ? "bg-[#dbe5fb]" : dot.current ? "bg-white/80" : "bg-white/25"
                )}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 反馈区 */}
      {feedback && phase === "correct" && (
        <div className="theater-feedback-in rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[12px] font-semibold text-emerald-800">意思到位，虚拟人继续互动</span>
                <span className="rounded-full bg-emerald-600/10 px-1.5 py-0.5 text-[9px] text-emerald-700">
                  第 {feedback.attempt} 次尝试通过
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-emerald-900/80">{feedback.feedback_zh}</p>
              {correctionDiffers && (
                <div className="mt-2 rounded-xl bg-white/80 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-stone-400">更自然的说法</span>
                    <button
                      type="button"
                      onClick={() => speakLine({ text: feedback.correction }, { force: true })}
                      className="inline-flex items-center gap-1 text-[10px] text-emerald-700"
                    >
                      <Volume2 className="h-3 w-3" /> 朗读
                    </button>
                  </div>
                  <p className="mt-0.5 text-[12px] font-medium text-stone-800">{feedback.correction}</p>
                  {feedback.translation && <p className="mt-0.5 text-[10px] text-stone-500">{feedback.translation}</p>}
                  {feedback.correction_note && <p className="mt-1 text-[10px] leading-relaxed text-stone-500">{feedback.correction_note}</p>}
                </div>
              )}
              {(feedback.matched_points || []).length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {feedback.matched_points.slice(0, 3).map((point) => (
                    <span key={point} className="rounded-full bg-white/80 px-2 py-0.5 text-[9px] text-emerald-700">
                      ✓ {point}
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-1.5 flex items-center gap-1 text-[10px] text-emerald-700/70">
                <Sparkles className="h-3 w-3" /> 剧情马上继续…
              </p>
            </div>
          </div>
        </div>
      )}

      {feedback && !feedback.correct && (phase === "wrong" || phase === "evaluating" || phase === "waiting") && (
        <div className="theater-feedback-in rounded-2xl border border-amber-200 bg-[#fffaf0] px-3.5 py-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[12px] font-semibold text-amber-900">
                  {feedback.wrong_language ? "意思接近了，换成目标语言再试一次" : "互动暂停：还差一点意思"}
                </span>
                <span className="rounded-full bg-amber-600/10 px-1.5 py-0.5 text-[9px] text-amber-700">
                  已尝试 {feedback.attempt} 次 · 说对意思才会继续
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-950/80">{feedback.feedback_zh}</p>
              {feedback.meaning_gap && (
                <p className="mt-1 rounded-lg bg-amber-100/60 px-2 py-1.5 text-[10px] leading-relaxed text-amber-900">
                  {feedback.meaning_gap}
                </p>
              )}
              {(feedback.missing_points || []).length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {feedback.missing_points.slice(0, 3).map((point) => (
                    <span key={point} className="rounded-full bg-white px-2 py-0.5 text-[9px] text-amber-800">
                      还缺：{point}
                    </span>
                  ))}
                </div>
              )}
              {(feedback.correction && (showReference || feedback.wrong_language)) && (
                <div className="mt-2 rounded-xl border border-amber-100 bg-white px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-stone-400">
                      {feedback.wrong_language ? "用目标语言这样说" : "参考表达"}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakLine({ text: feedback.correction }, { force: true })}
                      className="inline-flex items-center gap-1 text-[10px] text-amber-700"
                    >
                      <Volume2 className="h-3 w-3" /> 朗读
                    </button>
                  </div>
                  <p className="mt-0.5 text-[12px] font-medium text-stone-800">{feedback.correction}</p>
                  {feedback.translation && <p className="mt-0.5 text-[10px] text-stone-500">{feedback.translation}</p>}
                  {feedback.correction_note && <p className="mt-1 text-[10px] leading-relaxed text-stone-500">{feedback.correction_note}</p>}
                </div>
              )}
              {showReference && (Array.isArray(currentBeat?.reference_answers) ? currentBeat.reference_answers : []).length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="text-[10px] text-stone-400">这个意思还可以这样说</div>
                  {currentBeat.reference_answers.slice(0, 3).map((ref, index) => (
                    <div key={`${ref.text}-${index}`} className="flex items-start justify-between gap-2 rounded-lg bg-white px-2 py-1.5">
                      <div className="min-w-0">
                        <span className="text-[11px] text-stone-700">{ref.text}</span>
                        {ref.translation && <span className="mt-0.5 block text-[9px] text-stone-400">{ref.translation}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakLine({ text: ref.text }, { force: true })}
                        className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 hover:bg-stone-200"
                        aria-label="朗读参考表达"
                      >
                        <Volume2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className="mt-2 inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-white px-2.5 py-1 text-[10px] font-medium text-amber-800 transition-colors hover:bg-amber-50"
              >
                换个说法再试一次 <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 输入区 */}
      <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-[0_10px_30px_-24px_rgba(28,25,23,0.4)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-stone-500">
            {phase === "acting" ? (
              <>
                <Clapperboard className="h-3.5 w-3.5 text-stone-400" />
                虚拟人正在互动，听一听他们在聊什么…
              </>
            ) : phase === "correct" ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                意思对上了，虚拟人正在把剧情接下去…
              </>
            ) : phase === "evaluating" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-stone-400" />
                正在判断你的意思…
              </>
            ) : (
              <>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#384877] text-[9px] font-semibold text-[#ffffff]">
                  你
                </span>
                <span className="truncate">
                  轮到你回应 {activeSpeakerMeta.name} · 用{languageMeta.label}说出相对正确的意思
                </span>
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {currentBeat?.hint && isUserBeat && (
              <button
                type="button"
                onClick={() => setShowHint((value) => !value)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] transition-colors",
                  showHint
                    ? "border-[#c9d5f2]/50 bg-[#eef2fb] text-[#384877]"
                    : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"
                )}
              >
                <Lightbulb className="h-3 w-3" /> 提示
              </button>
            )}
            <span className="text-[10px] tabular-nums text-stone-400">{formatDuration(elapsedSeconds)}</span>
          </div>
        </div>

        {showHint && isUserBeat && currentBeat?.hint && (
          <div className="theater-feedback-in mt-2 rounded-xl border border-[#c9d5f2] bg-[#f2f6fd] px-2.5 py-2 text-[11px] leading-relaxed text-[#4b5f8c]">
            <div>{currentBeat.hint}</div>
            {currentBeat.hint_translation && (
              <div className="mt-1 text-[10px] text-[#6b7fa8]">{currentBeat.hint_translation}</div>
            )}
          </div>
        )}

        <div className="relative mt-2">
          <textarea
            ref={inputRef}
            value={answer}
            onChange={(event) => setAnswer(event.target.value.slice(0, 800))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (!inputDisabled) submitAnswer();
              }
            }}
            disabled={inputDisabled}
            rows={2}
            placeholder={inputPlaceholder}
            aria-label="你的口语回应"
            className="min-h-[64px] w-full resize-none rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2.5 pr-12 text-[13px] leading-relaxed text-stone-800 placeholder:text-stone-400 focus:border-[#7f96c9] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-65"
          />
          <button
            type="button"
            onClick={submitAnswer}
            disabled={inputDisabled || !answer.trim()}
            className="absolute bottom-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95 disabled:opacity-35"
            style={{ background: tint?.[2] || "#384877" }}
            aria-label="提交回应"
            title="提交回应（Enter）"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleListening}
              disabled={inputDisabled && !voiceRecorder.recording}
              className={cn(
                "inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors disabled:opacity-40",
                voiceActive
                  ? "border-rose-300 bg-rose-50 text-rose-600"
                  : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
              )}
              title="语音输入"
            >
              {voiceWorking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Mic className={cn("h-3.5 w-3.5", voiceActive && "animate-pulse")} />
              )}
              {voiceRecorder.recording
                ? "说完停顿自动识别"
                : voiceRecorder.transcribing
                  ? "正在识别…"
                  : voiceCalibrating
                    ? "校准语音…"
                    : listening
                      ? "正在听你说…"
                      : "语音回答"}
            </button>
            {voiceNote?.changed && (
              <span className="hidden max-w-[220px] truncate text-[10px] text-stone-400 sm:inline" title={voiceNote.text}>
                已按场景校准语音转写
              </span>
            )}
          </div>
          <span className="text-[10px] text-stone-400">
            不要求逐字标准，意思相对正确就会继续
          </span>
        </div>
      </div>

      {/* 表达记录 */}
      {transcript.length > 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white">
          <button
            type="button"
            onClick={() => {
              setShowTranscript((value) => !value);
              window.setTimeout(() => transcriptEndRef.current?.scrollIntoView({ block: "nearest" }), 40);
            }}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
          >
            <span className="text-[11px] font-medium text-stone-500">
              我的表达记录 · {transcript.length} 句
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 text-stone-400 transition-transform", showTranscript && "rotate-180")} />
          </button>
          {showTranscript && (
            <div className="theater-scrollbar-none max-h-56 space-y-2 overflow-y-auto border-t border-stone-100 px-3.5 py-2.5">
              {transcript.map((entry, index) => (
                <div key={`${entry.at || index}-${index}`} className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
                  <div className="flex items-start gap-2">
                    {entry.correct ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] leading-relaxed text-stone-700">{entry.text}</p>
                      {entry.feedback && (
                        <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{entry.feedback}</p>
                      )}
                      {entry.correction && !sameExpression(entry.correction, entry.text) && (
                        <p className="mt-0.5 text-[10px] leading-relaxed text-stone-400">
                          参考：{entry.correction}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
