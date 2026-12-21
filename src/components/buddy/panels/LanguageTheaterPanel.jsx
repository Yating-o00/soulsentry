import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BedDouble,
  Briefcase,
  Clapperboard,
  Clock3,
  Coffee,
  HeartPulse,
  Home,
  Loader2,
  MapPin,
  Plane,
  Plus,
  RefreshCw,
  School,
  ShoppingBag,
  Sparkles,
  Target,
  Theater,
  TrainFront,
  Trash2,
  Trees,
  Users,
  Utensils,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import { useBuddyState } from "./shared";
import {
  THEATER_LEVELS,
  compactTheaterSession,
  detectTheaterLanguage,
  isTheaterLevel,
  readTheaterCache,
  removeTheaterCache,
  resolveTheaterLevel,
  sanitizeCustomSceneBrief,
  theaterBeatList,
  theaterCatalogCacheKey,
  theaterCustomCacheKey,
  theaterLanguageMeta,
  theaterLevelMeta,
  theaterUserBeats,
  writeTheaterCache,
} from "@/lib/languageTheater";
import TheaterSession from "./TheaterSession";

// 与产品整体的冷调低饱和 / 品牌蓝 #384877 色系统一，场景仅做克制的冷暖区分。
const BACKGROUND_META = {
  cafe: { Icon: Coffee, label: "咖啡店", soft: "#eef1f7", ink: "#4f6080" },
  restaurant: { Icon: Utensils, label: "餐厅", soft: "#f0eef6", ink: "#5f5a7f" },
  hotel: { Icon: BedDouble, label: "酒店", soft: "#eaf0f7", ink: "#40608a" },
  airport: { Icon: Plane, label: "机场", soft: "#e8f2f8", ink: "#3d668a" },
  street: { Icon: MapPin, label: "街头", soft: "#edf0f4", ink: "#4d6078" },
  shop: { Icon: ShoppingBag, label: "商店", soft: "#f0eef6", ink: "#5a5682" },
  office: { Icon: Briefcase, label: "办公室", soft: "#eaf0f5", ink: "#45627a" },
  hospital: { Icon: HeartPulse, label: "医院 / 药房", soft: "#e9f2ef", ink: "#3d7368" },
  station: { Icon: TrainFront, label: "车站", soft: "#edf0f5", ink: "#4c5f7a" },
  park: { Icon: Trees, label: "公园", soft: "#ebf2ea", ink: "#4b7052" },
  school: { Icon: School, label: "学校", soft: "#eef1ea", ink: "#5c6b4b" },
  home: { Icon: Home, label: "家里", soft: "#f0eff3", ink: "#635a72" },
  generic: { Icon: Theater, label: "剧场", soft: "#edf0f8", ink: "#4f5f8c" },
};

const CUSTOM_EXAMPLES = [
  "在东京的药妆店帮朋友买感冒药，想问店员有没有不含酒精的，并确认价格。",
  "和房东沟通厨房水管漏水，希望对方今天安排人来修。",
  "在餐厅发现上错了菜，礼貌和店员说明并协商换一份。",
  "面试时介绍自己，并说明为什么想要这份工作。",
];

function isResumableSession(value) {
  if (!value || typeof value !== "object" || !value.scene || typeof value.scene !== "object") return false;
  const beats = theaterBeatList(value.scene);
  if (beats.length < 2) return false;
  if (!Array.isArray(value.scene.characters) || value.scene.characters.length < 2) return false;
  const beatIndex = Number(value.beatIndex);
  return Number.isFinite(beatIndex) && beatIndex >= 0 && beatIndex < beats.length;
}

function formatHistoryDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function customFormEmpty() {
  return { title: "", description: "", user_role: "", goal: "", custom_content: "", must_use: "" };
}

function SceneCard({ scene, onEnter, tint }) {
  const meta = BACKGROUND_META[scene.background] || BACKGROUND_META.generic;
  const Icon = meta.Icon;
  const levelMeta = theaterLevelMeta(scene.level);
  const userTurns = theaterUserBeats(scene).length;
  const characters = Array.isArray(scene.characters) ? scene.characters : [];
  const props = Array.isArray(scene.props) ? scene.props.filter(Boolean).slice(0, 3) : [];
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-[0_10px_30px_-26px_rgba(28,25,23,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-[0_18px_40px_-26px_rgba(28,25,23,0.5)]">
      <div
        className="relative px-4 pb-3 pt-3.5"
        style={{ background: `linear-gradient(135deg, ${meta.soft} 0%, #ffffff 88%)` }}
      >
        <div className="flex items-start justify-between gap-2">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-sm"
            style={{ color: meta.ink }}
          >
            <Icon className="h-4 w-4" strokeWidth={1.8} />
          </span>
          <div className="flex flex-wrap items-center justify-end gap-1">
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[8px] font-medium text-stone-500">
              3D 虚拟人
            </span>
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[8px] text-stone-500">
              {levelMeta.label} · {levelMeta.cefr}
            </span>
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[8px] text-stone-500">
              约 {scene.estimated_minutes || 4} 分钟
            </span>
          </div>
        </div>
        <h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-stone-900">{scene.title}</h3>
        {scene.subtitle && (
          <p className="mt-1 text-[10px] leading-relaxed text-stone-500">{scene.subtitle}</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-stone-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-2.5 w-2.5" /> {scene.location}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-2.5 w-2.5" /> {scene.time}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-4 pb-4 pt-2.5">
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-stone-700">
          <Target className="mt-0.5 h-3 w-3 shrink-0" style={{ color: tint?.[2] || "#384877" }} />
          <span>{scene.goal}</span>
        </p>
        <p className="text-[10px] leading-relaxed text-stone-500">
          <span className="text-stone-400">你的角色：</span>{scene.user_role}
        </p>
        {props.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {props.map((property) => (
              <span key={property} className="rounded-full bg-[#FAF9F7] px-2 py-0.5 text-[9px] text-stone-500">
                {property}
              </span>
            ))}
            {scene.custom_content && (
              <span className="rounded-full bg-[#eef2fb] px-2 py-0.5 text-[9px] text-[#4f6296]">
                自定义：{scene.custom_content.slice(0, 14)}{scene.custom_content.length > 14 ? "…" : ""}
              </span>
            )}
          </div>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <div className="flex -space-x-1.5">
              {characters.slice(0, 2).map((character, index) => (
                <span
                  key={character.id || index}
                  className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[9px] font-semibold text-white shadow-sm"
                  style={{ background: index === 0 ? "#384877" : "#6b7fa8" }}
                  title={`${character.name}${character.role ? ` · ${character.role}` : ""}`}
                >
                  {String(character.name || "?").slice(0, 1)}
                </span>
              ))}
            </div>
            <span className="truncate text-[9px] text-stone-400">
              {characters.map((character) => character.name).join(" × ")} · {userTurns} 轮互动
            </span>
          </div>
          <button
            type="button"
            onClick={() => onEnter(scene)}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full bg-[#384877] px-3 text-[11px] font-medium text-[#ffffff] transition-transform active:scale-95"
          >
            进入剧场 <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </article>
  );
}

function SceneSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <div className="relative h-[132px] bg-stone-100">
        <div className="theater-shimmer absolute inset-0" />
      </div>
      <div className="space-y-2 p-4">
        <div className="h-3 w-2/3 rounded-full bg-stone-100" />
        <div className="h-2.5 w-full rounded-full bg-stone-100" />
        <div className="h-2.5 w-4/5 rounded-full bg-stone-100" />
        <div className="h-8 w-full rounded-full bg-stone-100" />
      </div>
    </div>
  );
}

export default function LanguageTheaterPanel({ buddy, profile, tint }) {
  const { state, patchAsync, loaded } = useBuddyState(buddy.id);
  const theaterState = state?.language_theater && typeof state.language_theater === "object"
    ? state.language_theater
    : {};

  const language = useMemo(() => detectTheaterLanguage(buddy, profile), [buddy, profile]);
  const languageMeta = useMemo(() => theaterLanguageMeta(language), [language]);
  const derivedLevel = useMemo(() => resolveTheaterLevel(buddy, profile), [buddy, profile]);
  const [level, setLevel] = useState(() => (
    isTheaterLevel(theaterState.level) ? theaterState.level : derivedLevel
  ));
  const levelTouchedRef = useRef(false);

  const [scenes, setScenes] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [catalogNotice, setCatalogNotice] = useState("");
  const [catalogError, setCatalogError] = useState("");

  const [view, setView] = useState("catalog");
  const [sessionSeed, setSessionSeed] = useState(null);
  const [activeSession, setActiveSession] = useState(() => (
    isResumableSession(theaterState.active) ? theaterState.active : null
  ));
  const hydratedActiveRef = useRef(false);
  const [discardArmed, setDiscardArmed] = useState(false);
  const discardTimerRef = useRef(null);

  const [customOpen, setCustomOpen] = useState(false);
  const [customForm, setCustomForm] = useState(customFormEmpty);
  const [customError, setCustomError] = useState("");
  const [generatingCustom, setGeneratingCustom] = useState(false);
  const [loadingCustomId, setLoadingCustomId] = useState(null);

  const patchAsyncRef = useRef(patchAsync);
  const patchChainRef = useRef(Promise.resolve());
  const aliveRef = useRef(true);
  useEffect(() => { patchAsyncRef.current = patchAsync; }, [patchAsync]);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (discardTimerRef.current) clearTimeout(discardTimerRef.current);
    };
  }, []);

  const queuePatch = useCallback((patch) => {
    patchChainRef.current = patchChainRef.current
      .catch(() => {})
      .then(() => patchAsyncRef.current(patch))
      .catch((error) => {
        console.warn("[theater] 保存口语剧场进度失败:", error?.message || error);
      });
    return patchChainRef.current;
  }, []);

  useEffect(() => {
    if (!isTheaterLevel(theaterState.level) || levelTouchedRef.current) return;
    if (theaterState.level !== level) setLevel(theaterState.level);
  }, [theaterState.level, level]);

  useEffect(() => {
    if (hydratedActiveRef.current || !loaded) return;
    hydratedActiveRef.current = true;
    if (!activeSession && isResumableSession(theaterState.active)) {
      setActiveSession(theaterState.active);
    }
  }, [loaded, theaterState.active, activeSession]);

  const customBriefs = useMemo(() => (
    Array.isArray(theaterState.custom_scenes)
      ? theaterState.custom_scenes.filter((item) => item && typeof item === "object").slice(0, 8)
      : []
  ), [theaterState.custom_scenes]);

  const history = useMemo(() => (
    Array.isArray(theaterState.history)
      ? theaterState.history.filter((item) => item && typeof item === "object").slice(0, 20)
      : []
  ), [theaterState.history]);
  const completedCount = Math.max(history.length, Number(theaterState.stats?.completed) || 0);
  const avgAccuracy = history.length > 0
    ? Math.round(history.reduce((sum, item) => sum + (Number(item.accuracy) || 0), 0) / history.length)
    : null;
  const activeProgress = useMemo(() => {
    if (!isResumableSession(activeSession)) return null;
    const beats = theaterBeatList(activeSession.scene);
    const total = Math.max(1, theaterUserBeats(activeSession.scene).length);
    const answered = Math.min(total, Math.max(0, Number(activeSession.answered) || 0));
    return {
      title: activeSession.scene.title || "口语场景",
      location: activeSession.scene.location || "",
      level: theaterLevelMeta(activeSession.level).label,
      answered,
      total,
      beatIndex: Number(activeSession.beatIndex) || 0,
      totalBeats: beats.length,
      scene: activeSession.scene,
    };
  }, [activeSession]);

  /* ---------- 场景目录加载 ---------- */

  useEffect(() => {
    let cancelled = false;
    const key = theaterCatalogCacheKey(buddy.id, language, level);
    const cached = readTheaterCache(key);
    if (Array.isArray(cached?.scenes) && cached.scenes.length > 0) {
      setScenes(cached.scenes);
      setCatalogNotice(cached.notice || "");
      setCatalogError("");
      setCatalogLoading(false);
      return () => { cancelled = true; };
    }
    setScenes([]);
    setCatalogNotice("");
    setCatalogError("");
    setCatalogLoading(true);
    httpRequest(`/api/buddies/${buddy.id}/theater/scenes`, {
      method: "POST",
      body: { level, language, count: 3 },
    })
      .then((response) => {
        if (cancelled) return;
        const list = Array.isArray(response?.scenes) ? response.scenes : [];
        setScenes(list);
        setCatalogNotice(response?.notice || "");
        if (list.length > 0) {
          writeTheaterCache(key, { scenes: list, notice: response?.notice || "" });
        }
      })
      .catch((error) => {
        if (!cancelled) setCatalogError(error?.data?.message || error?.message || "场景暂时没编排出来，请稍后再试");
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => { cancelled = true; };
  }, [buddy.id, language, level]);

  const refreshCatalog = useCallback(async () => {
    if (catalogRefreshing) return;
    setCatalogRefreshing(true);
    setCatalogError("");
    try {
      const exclude = scenes.map((scene) => scene?.title).filter(Boolean).slice(0, 8);
      const response = await httpRequest(`/api/buddies/${buddy.id}/theater/scenes`, {
        method: "POST",
        body: { level, language, count: 3, exclude },
      });
      if (!aliveRef.current) return;
      const list = Array.isArray(response?.scenes) ? response.scenes : [];
      if (list.length > 0) {
        setScenes(list);
        setCatalogNotice(response?.notice || "");
        writeTheaterCache(theaterCatalogCacheKey(buddy.id, language, level), {
          scenes: list,
          notice: response?.notice || "",
        });
      } else {
        toast.info("这次没有编排到新场景，稍后再试");
      }
    } catch (error) {
      if (aliveRef.current) {
        const message = error?.data?.message || error?.message || "换一批失败，请稍后再试";
        toast.error(message);
        if (scenes.length === 0) setCatalogError(message);
      }
    } finally {
      if (aliveRef.current) setCatalogRefreshing(false);
    }
  }, [catalogRefreshing, scenes, buddy.id, language, level]);

  const changeLevel = (nextLevel) => {
    if (!isTheaterLevel(nextLevel) || nextLevel === level) return;
    levelTouchedRef.current = true;
    setLevel(nextLevel);
    queuePatch({ language_theater: { level: nextLevel } });
  };

  /* ---------- 开始 / 继续 / 退出会话 ---------- */

  const startSession = useCallback((scene, { custom = false } = {}) => {
    if (!scene || !Array.isArray(scene.beats) || scene.beats.length < 2) {
      toast.error("这个场景暂时无法开演，请换一个场景");
      return;
    }
    const session = {
      id: `${scene.id || "scene"}-${Date.now().toString(36)}`,
      scene,
      level: scene.level || level,
      language: scene.language || language,
      beatIndex: 0,
      attempts: {},
      firstTry: 0,
      answered: 0,
      startedAt: new Date().toISOString(),
      transcript: [],
      custom: custom === true || scene.custom === true,
    };
    const compact = compactTheaterSession(session);
    setActiveSession(compact);
    setSessionSeed(compact);
    queuePatch({ language_theater: { active: compact } });
    setView("session");
    setDiscardArmed(false);
    setTimeout(() => {
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    }, 30);
  }, [level, language, queuePatch]);

  const handlePersist = useCallback((nextSession) => {
    const compact = compactTheaterSession(nextSession);
    if (!compact) return;
    setActiveSession(compact);
    queuePatch({ language_theater: { active: compact } });
  }, [queuePatch]);

  const handleComplete = useCallback((summary) => {
    setActiveSession(null);
    const latestHistory = Array.isArray(theaterState.history)
      ? theaterState.history.filter((item) => item && typeof item === "object")
      : [];
    const nextHistory = [summary, ...latestHistory].slice(0, 20);
    queuePatch({
      language_theater: {
        active: null,
        history: nextHistory,
        stats: {
          completed: Math.max(nextHistory.length, (Number(theaterState.stats?.completed) || 0) + 1),
          last_completed_at: summary.completed_at,
        },
      },
    });
  }, [queuePatch, theaterState.history, theaterState.stats]);

  const handleExit = useCallback(({ keepActive = false } = {}) => {
    setView("catalog");
    if (!keepActive) setActiveSession((current) => {
      if (!current) return current;
      return current;
    });
  }, []);

  const resumeActive = () => {
    if (!isResumableSession(activeSession)) return;
    setSessionSeed(activeSession);
    setView("session");
    setTimeout(() => {
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    }, 30);
  };

  const discardActive = () => {
    if (!discardArmed) {
      setDiscardArmed(true);
      if (discardTimerRef.current) clearTimeout(discardTimerRef.current);
      discardTimerRef.current = setTimeout(() => setDiscardArmed(false), 3200);
      return;
    }
    if (discardTimerRef.current) clearTimeout(discardTimerRef.current);
    setDiscardArmed(false);
    setActiveSession(null);
    setSessionSeed(null);
    queuePatch({ language_theater: { active: null } });
    toast.success("已放弃上次的场景进度");
  };

  /* ---------- 自定义场景 ---------- */

  const openCustomForm = () => {
    setCustomForm(customFormEmpty());
    setCustomError("");
    setCustomOpen(true);
  };

  const submitCustomScene = async (event) => {
    event?.preventDefault?.();
    const description = customForm.description.trim();
    if (description.length < 4) {
      setCustomError("先写一点场景描述，至少 4 个字，说清你想在什么情况下和谁做什么。");
      return;
    }
    if (generatingCustom) return;
    setGeneratingCustom(true);
    setCustomError("");
    try {
      const response = await httpRequest(`/api/buddies/${buddy.id}/theater/custom`, {
        method: "POST",
        body: {
          level,
          language,
          title: customForm.title.trim(),
          description,
          user_role: customForm.user_role.trim(),
          goal: customForm.goal.trim(),
          custom_content: customForm.custom_content.trim(),
          must_use: customForm.must_use.trim(),
        },
      });
      if (!aliveRef.current) return;
      const scene = response?.scene;
      if (!scene || !Array.isArray(scene.beats)) throw new Error("场景没有编排成功，请再试一次");
      const brief = sanitizeCustomSceneBrief({
        id: `brief_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: customForm.title.trim() || scene.title,
        description,
        user_role: customForm.user_role.trim(),
        goal: customForm.goal.trim(),
        custom_content: customForm.custom_content.trim(),
        must_use: customForm.must_use.trim(),
        level,
        language,
        created_at: new Date().toISOString(),
      });
      writeTheaterCache(theaterCustomCacheKey(buddy.id, language, level, brief.id), scene);
      const latestBriefs = Array.isArray(theaterState.custom_scenes)
        ? theaterState.custom_scenes.filter((item) => item && typeof item === "object")
        : [];
      queuePatch({
        language_theater: {
          custom_scenes: [brief, ...latestBriefs.filter((item) => item.id !== brief.id)].slice(0, 8),
        },
      });
      setCustomOpen(false);
      setCustomForm(customFormEmpty());
      toast.success("自定义场景已编排完成，进入剧场");
      startSession({ ...scene, custom: true }, { custom: true });
    } catch (error) {
      if (aliveRef.current) {
        setCustomError(error?.data?.message || error?.message || "自定义场景暂时没编排出来，可以再试一次");
      }
    } finally {
      if (aliveRef.current) setGeneratingCustom(false);
    }
  };

  const enterSavedCustom = async (brief) => {
    if (!brief || loadingCustomId) return;
    const briefLanguage = brief.language || language;
    const briefLevel = isTheaterLevel(brief.level) ? brief.level : level;
    const cacheKey = theaterCustomCacheKey(buddy.id, briefLanguage, briefLevel, brief.id);
    const cached = readTheaterCache(cacheKey);
    if (cached && Array.isArray(cached.beats)) {
      startSession({ ...cached, custom: true }, { custom: true });
      return;
    }
    setLoadingCustomId(brief.id);
    try {
      const response = await httpRequest(`/api/buddies/${buddy.id}/theater/custom`, {
        method: "POST",
        body: {
          level: briefLevel,
          language: briefLanguage,
          title: brief.title || "",
          description: brief.description || "",
          user_role: brief.user_role || "",
          goal: brief.goal || "",
          custom_content: brief.custom_content || "",
          must_use: brief.must_use || "",
        },
      });
      if (!aliveRef.current) return;
      const scene = response?.scene;
      if (!scene || !Array.isArray(scene.beats)) throw new Error("场景没有编排成功，请再试一次");
      writeTheaterCache(cacheKey, scene);
      startSession({ ...scene, custom: true }, { custom: true });
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "自定义场景暂时没编排出来，可以再试一次");
    } finally {
      if (aliveRef.current) setLoadingCustomId(null);
    }
  };

  // 从「实时翻译」转为口语剧场时，会自动带着待开演的 brief 进来，直接开演。
  const pendingBriefHandledRef = useRef("");
  const enterSavedCustomRef = useRef(null);
  enterSavedCustomRef.current = enterSavedCustom;
  useEffect(() => {
    if (!loaded) return;
    const pendingId = String(theaterState.pending_brief_id || "");
    if (!pendingId || pendingBriefHandledRef.current === pendingId) return;
    const briefList = Array.isArray(theaterState.custom_scenes) ? theaterState.custom_scenes : [];
    const brief = briefList.find((item) => item && typeof item === "object" && item.id === pendingId);
    pendingBriefHandledRef.current = pendingId;
    queuePatch({ language_theater: { pending_brief_id: null } });
    if (!brief) return;
    enterSavedCustomRef.current?.(sanitizeCustomSceneBrief(brief));
  }, [loaded, theaterState.pending_brief_id, theaterState.custom_scenes, queuePatch]);

  const removeCustomBrief = (brief) => {
    const latestBriefs = Array.isArray(theaterState.custom_scenes)
      ? theaterState.custom_scenes.filter((item) => item && typeof item === "object")
      : [];
    const next = latestBriefs.filter((item) => item.id !== brief.id);
    queuePatch({ language_theater: { custom_scenes: next } });
    removeTheaterCache(theaterCustomCacheKey(buddy.id, brief.language || language, brief.level || level, brief.id));
    toast.success("已删除自定义场景");
  };

  /* ---------- 渲染：会话视图 ---------- */

  if (view === "session" && sessionSeed) {
    return (
      <TheaterSession
        buddy={buddy}
        tint={tint}
        initialSession={sessionSeed}
        onPersist={handlePersist}
        onExit={handleExit}
        onComplete={handleComplete}
      />
    );
  }

  /* ---------- 渲染：场景目录 ---------- */

  const levelMeta = theaterLevelMeta(level);

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[24px] border border-[#c9d5f2]/30 bg-[linear-gradient(145deg,#222d49_0%,#384877_48%,#56689a_100%)] p-3.5 text-white shadow-[0_26px_64px_-38px_rgba(30,45,78,0.55)] sm:rounded-[28px] sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#dbe5fb]/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-52 w-52 rounded-full bg-[#5b6c9e]/30 blur-3xl" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#dbe5fb]/60 to-transparent" />
        <div className="relative">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="w-full min-w-0 md:flex-1">
              <span className="inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border border-[#dbe5fb]/30 bg-white/10 px-2.5 py-1 text-[9.5px] tracking-[0.1em] text-[#dbe5fb] sm:text-[10px] sm:tracking-[0.14em]">
                <Clapperboard className="h-3 w-3 shrink-0" /> 口语剧场 · 3D 虚拟人
              </span>
              <h2 className="mt-2 text-[19px] font-semibold leading-snug sm:mt-2.5 sm:text-[22px]">
                选一个场景，把口语演进真实对话
              </h2>
              <p className="mt-1.5 text-[11px] leading-relaxed text-white/72 sm:max-w-xl sm:text-[12px]">
                两位 3D 虚拟人会先用{languageMeta.label}互相交流、把你带入情境；
                轮到你时，只要表达出相对正确的意思，他们的互动才会继续。
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-1.5 md:w-auto md:shrink-0 md:justify-end md:gap-2">
              <span className="whitespace-nowrap rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] text-white/80">
                {languageMeta.native} · {languageMeta.label}
              </span>
              {completedCount > 0 && (
                <span className="whitespace-nowrap rounded-full border border-[#dbe5fb]/25 bg-[#dbe5fb]/10 px-2.5 py-1 text-[10px] text-[#e4ecfb]">
                  已完成 {completedCount} 场{avgAccuracy != null ? ` · 一次通过 ${avgAccuracy}%` : ""}
                </span>
              )}
            </div>
          </div>

          <div className="mt-3.5 sm:mt-4">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="text-[9.5px] tracking-[0.1em] text-white/50 sm:text-[10px] sm:tracking-[0.14em]">按你的基础选择场景难度</span>
              <span className="hidden text-[10px] text-white/45 sm:inline">难度越合适，越容易开口</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5 sm:gap-2">
              {THEATER_LEVELS.map((item) => {
                const active = item.id === level;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => changeLevel(item.id)}
                    className={cn(
                      "min-w-0 rounded-xl border px-2 py-2 text-left transition-all sm:rounded-2xl sm:px-2.5 sm:py-2.5",
                      active
                        ? "border-white bg-white text-[#2f3d66] shadow-[0_8px_22px_-12px_rgba(219,229,251,0.8)]"
                        : "border-white/12 bg-white/[0.07] text-white/80 hover:bg-white/[0.12]"
                    )}
                  >
                    <span className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
                      <span className="text-[11.5px] font-semibold sm:text-[12px]">{item.label}</span>
                      <span className={cn("text-[8px] sm:text-[9px]", active ? "text-[#5b6c9e]" : "text-white/45")}>{item.cefr}</span>
                    </span>
                    <span className={cn("mt-0.5 block truncate text-[8.5px] sm:text-[9px]", active ? "text-[#5b6c9e]/85" : "text-white/50")}>
                      {item.tagline}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-white/55">
              {levelMeta.label}：{levelMeta.description}
            </p>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:mt-4 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={refreshCatalog}
              disabled={catalogRefreshing || catalogLoading}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 text-[10.5px] font-medium text-white/85 backdrop-blur-sm transition-colors hover:bg-white/15 disabled:opacity-50 sm:w-auto sm:px-3.5 sm:text-[11px]"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 shrink-0", catalogRefreshing && "animate-spin")} />
              <span className="truncate">{catalogRefreshing ? "正在换一批…" : "换一批场景"}</span>
            </button>
            <button
              type="button"
              onClick={openCustomForm}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-white px-2.5 text-[10.5px] font-semibold text-[#2f3d66] transition-colors hover:bg-[#eef2fb] active:scale-[0.98] sm:w-auto sm:px-3.5 sm:text-[11px]"
            >
              <Wand2 className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">自定义场景</span>
            </button>
          </div>
        </div>
      </section>

      {catalogNotice && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-[#fffaf0] px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-800">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          {catalogNotice}
        </div>
      )}

      {activeProgress && (
        <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#c9d5f2]/35 bg-[#f4f7fd] px-3.5 py-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#384877] text-[#ffffff]">
            <Clapperboard className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] font-semibold text-stone-800">继续上次的场景</span>
              <span className="rounded-full bg-white px-1.5 py-0.5 text-[9px] text-stone-500">{activeProgress.level}</span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-stone-600">
              {activeProgress.title} · {activeProgress.location} · 已通过 {activeProgress.answered}/{activeProgress.total} 轮
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={discardActive}
              className={cn(
                "rounded-full border px-2.5 py-1.5 text-[10px] transition-colors",
                discardArmed
                  ? "border-rose-300 bg-rose-50 text-rose-600"
                  : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"
              )}
            >
              {discardArmed ? "再点一次放弃" : "放弃进度"}
            </button>
            <button
              type="button"
              onClick={resumeActive}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[#384877] px-3.5 text-[11px] font-medium text-[#ffffff] transition-transform active:scale-95"
            >
              继续演出 <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </section>
      )}

      {customBriefs.length > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
              <Wand2 className="h-3.5 w-3.5 text-[#5b6c9e]" /> 我的自定义场景
            </div>
            <span className="text-[10px] text-stone-400">{customBriefs.length} 个</span>
          </div>
          <div className="mt-2 space-y-2">
            {customBriefs.map((brief) => (
              <div key={brief.id} className="flex items-start gap-2.5 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#5b6c9e] shadow-sm">
                  <Theater className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[12px] font-medium text-stone-800">
                      {brief.title || "我的自定义场景"}
                    </span>
                    <span className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-400">
                      {theaterLevelMeta(brief.level).label}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-stone-500">
                    {brief.description}
                  </p>
                  {brief.custom_content && (
                    <p className="mt-0.5 truncate text-[9px] text-[#5b6c9e]">自定义内容：{brief.custom_content}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => enterSavedCustom(brief)}
                    disabled={Boolean(loadingCustomId)}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-full bg-[#384877] px-2.5 text-[10px] font-medium text-[#ffffff] disabled:opacity-50"
                  >
                    {loadingCustomId === brief.id ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" /> 编排中
                      </>
                    ) : (
                      <>
                        开演 <ArrowRight className="h-2.5 w-2.5" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeCustomBrief(brief)}
                    aria-label="删除自定义场景"
                    title="删除自定义场景"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-stone-800">
              {levelMeta.label}场景 · 选一个进入
            </h3>
            <p className="mt-0.5 text-[10px] text-stone-400">
              场景里的地点、时间、道具和对白都按当前水平准确编排，虚拟人会根据你的意思推进剧情。
            </p>
          </div>
          <span className="shrink-0 text-[10px] text-stone-400">{scenes.length} 个场景</span>
        </div>

        {catalogLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2].map((index) => <SceneSkeleton key={index} />)}
          </div>
        ) : catalogError && scenes.length === 0 ? (
          <div className="rounded-2xl border border-rose-100 bg-rose-50/60 px-4 py-6 text-center">
            <p className="text-[12px] text-rose-700">{catalogError}</p>
            <button
              type="button"
              onClick={refreshCatalog}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#384877] px-4 py-2 text-[11px] font-medium text-[#ffffff]"
            >
              <RefreshCw className="h-3 w-3" /> 重新编排场景
            </button>
          </div>
        ) : scenes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-200 bg-white px-4 py-8 text-center">
            <p className="text-[12px] text-stone-500">这个难度暂时还没有场景，可以换一批或自定义一个场景。</p>
            <button
              type="button"
              onClick={openCustomForm}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#384877] px-4 py-2 text-[11px] font-medium text-[#ffffff]"
            >
              <Wand2 className="h-3 w-3" /> 自定义场景
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {scenes.map((scene) => (
              <SceneCard
                key={scene.id}
                scene={scene}
                tint={tint}
                onEnter={(item) => startSession(item)}
              />
            ))}
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-semibold text-stone-700">最近演出</div>
            <span className="text-[10px] text-stone-400">
              {completedCount} 场{avgAccuracy != null ? ` · 一次通过率 ${avgAccuracy}%` : ""}
            </span>
          </div>
          <div className="mt-2 space-y-1.5">
            {history.slice(0, 4).map((item, index) => (
              <div key={`${item.id || item.completed_at || index}-${index}`} className="flex items-center gap-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[10px] text-[#5b6c9e]">
                  <Clapperboard className="h-3 w-3" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[11px] font-medium text-stone-700">{item.title || "口语场景"}</span>
                    {item.custom && (
                      <span className="shrink-0 rounded-full bg-[#eef2fb] px-1.5 py-0.5 text-[8px] text-[#4f6296]">自定义</span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[9px] text-stone-400">
                    {theaterLevelMeta(item.level).label} · 一次通过 {Number(item.first_try) || 0}/{Number(item.answered) || 0} · {Number(item.accuracy) || 0}%
                  </div>
                </div>
                <span className="shrink-0 text-[9px] tabular-nums text-stone-400">{formatHistoryDate(item.completed_at)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 自定义场景弹窗 */}
      {customOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-end justify-center bg-[#1e2a48]/60 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => { if (!generatingCustom) setCustomOpen(false); }}
        >
          <div
            className="theater-feedback-in max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eef2fb] px-2 py-0.5 text-[9px] text-[#4f6296]">
                  <Wand2 className="h-3 w-3" /> 自定义场景 · {levelMeta.label} {levelMeta.cefr} · {languageMeta.label}
                </div>
                <h3 className="mt-1.5 text-[16px] font-semibold text-stone-900">描述你想演的场景</h3>
                <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">
                  写下地点、人物和想做的事，系统会按你的设定和目标语言生成完整的 3D 对话练习，包括虚拟人的来回互动与你需要回应的台词。
                </p>
              </div>
              <button
                type="button"
                onClick={() => { if (!generatingCustom) setCustomOpen(false); }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitCustomScene} className="mt-3 space-y-3">
              <div>
                <label className="text-[10px] font-medium text-stone-500">场景标题（可选）</label>
                <input
                  value={customForm.title}
                  onChange={(event) => setCustomForm((prev) => ({ ...prev, title: event.target.value.slice(0, 30) }))}
                  placeholder="例如：药妆店买感冒药"
                  disabled={generatingCustom}
                  className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2 text-[12px] text-stone-800 placeholder:text-stone-400 focus:border-[#7f96c9] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-medium text-stone-500">
                  场景描述 <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={customForm.description}
                  onChange={(event) => setCustomForm((prev) => ({ ...prev, description: event.target.value.slice(0, 400) }))}
                  placeholder="例如：我在东京的药妆店帮朋友买感冒药，想问店员有没有不含酒精的，并确认价格。"
                  rows={3}
                  disabled={generatingCustom}
                  className="mt-1 w-full resize-none rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2 text-[12px] leading-relaxed text-stone-800 placeholder:text-stone-400 focus:border-[#7f96c9] focus:bg-white focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {CUSTOM_EXAMPLES.map((example) => (
                    <button
                      key={example}
                      type="button"
                      disabled={generatingCustom}
                      onClick={() => setCustomForm((prev) => ({ ...prev, description: example }))}
                      className="max-w-full truncate rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[9px] text-stone-500 hover:border-stone-300 hover:text-stone-700"
                    >
                      {example.slice(0, 18)}…
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[10px] font-medium text-stone-500">你扮演的角色（可选）</label>
                  <input
                    value={customForm.user_role}
                    onChange={(event) => setCustomForm((prev) => ({ ...prev, user_role: event.target.value.slice(0, 120) }))}
                    placeholder="例如：不太懂日语的游客"
                    disabled={generatingCustom}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2 text-[12px] text-stone-800 placeholder:text-stone-400 focus:border-[#7f96c9] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-medium text-stone-500">场景目标（可选）</label>
                  <input
                    value={customForm.goal}
                    onChange={(event) => setCustomForm((prev) => ({ ...prev, goal: event.target.value.slice(0, 200) }))}
                    placeholder="例如：买到合适的药并问清用法"
                    disabled={generatingCustom}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2 text-[12px] text-stone-800 placeholder:text-stone-400 focus:border-[#7f96c9] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-medium text-stone-500">自定义内容 / 关键信息（可选）</label>
                <textarea
                  value={customForm.custom_content}
                  onChange={(event) => setCustomForm((prev) => ({ ...prev, custom_content: event.target.value.slice(0, 300) }))}
                  placeholder="会准确写进场景和参考答案，例如：指定要“无酒精”的儿童感冒药，预算 1500 日元，店员叫佐藤。"
                  rows={2}
                  disabled={generatingCustom}
                  className="mt-1 w-full resize-none rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2 text-[12px] leading-relaxed text-stone-800 placeholder:text-stone-400 focus:border-[#7f96c9] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-medium text-stone-500">想练到的表达（可选）</label>
                <input
                  value={customForm.must_use}
                  onChange={(event) => setCustomForm((prev) => ({ ...prev, must_use: event.target.value.slice(0, 200) }))}
                  placeholder="例如：Do you have... without alcohol? / How much is it?"
                  disabled={generatingCustom}
                  className="mt-1 w-full rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2 text-[12px] text-stone-800 placeholder:text-stone-400 focus:border-[#7f96c9] focus:bg-white focus:outline-none"
                />
              </div>

              {customError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-700">
                  {customError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => { if (!generatingCustom) setCustomOpen(false); }}
                  disabled={generatingCustom}
                  className="min-h-[40px] rounded-full border border-stone-200 px-4 text-[12px] text-stone-500 disabled:opacity-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={generatingCustom || customForm.description.trim().length < 4}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#384877] px-4 text-[12px] font-semibold text-[#ffffff] transition-transform active:scale-[0.98] disabled:opacity-50"
                >
                  {generatingCustom ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在编排场景与对白…
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-3.5 w-3.5" /> 生成场景并开演
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
