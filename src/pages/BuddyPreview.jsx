// 搭子分享的公开预览页：先看搭子空间，再决定认领。
// 访客可浏览搭子的介绍、首页内容、协同进展和功能项；任何写入/使用动作
// 都会提示先注册/登录，登录后回到这里再进入认领对话。
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import {
  ArrowRight, CheckCircle2, ChevronLeft, Circle, Loader2, LockKeyhole,
  ShieldCheck, Sparkles, UserPlus, Users,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { BUDDY_TINTS, getBuddy } from "@/lib/buddies";
import { resolveBuddyModules } from "@/lib/buddyModules";
import Orb from "@/components/buddy/Orb";

const BG = "#f1f0ec";
const CARD = "#fdfcf9";
const INK = "#302c2a";
const MUTED = "#77736c";
const BORDER = "#dcdad3";

function lockMessage() {
  toast.info("认领搭子请先注册 / 登录");
}

const MODULE_PREVIEW_HINTS = {
  solve: "拍照上传题目，搭子会分层提示思路，直到你自己做出来。",
  weekly: "每周汇总学习进度、卡点和下周重点，不用自己回忆。",
  checklist: "把证件、装备、待办逐项核对，出发前不再翻包。",
  inspiration: "把目的地灵感、好吃好玩的地方先收进来，排行程时直接取用。",
  shelf: "正在读和想读的书会收在这里，一本一本往前推。",
  reading_notes: "摘抄、想法和讲书回应会沉淀成读书笔记。",
  running_log: "每次跑步的距离、配速和身体感受。",
  running_body: "睡眠、疼痛和恢复情况，帮你看见身体信号。",
  running_gear: "跑鞋里程和装备记录，及时换鞋不硬撑。",
  habit_chain: "每天完成一个小动作，把打卡连成习惯链。",
  custom_materials: "搭子会用到的参考资料和专属资料，认领后保存在你的空间里。",
  family_doctor: "家庭健康档案、轻护理、轻问诊、用药管理与报告解读。",
  parenting_growth: "记录身高体重，按趋势生成食谱、健康指导与急救要点。",
  parenting_archive: "用照片和时间线记录成长，可分享给协同家长。",
};

function Card({ children, className = "" }) {
  return (
    <section className={`rounded-2xl border p-5 ${className}`} style={{ borderColor: BORDER, backgroundColor: CARD }}>
      {children}
    </section>
  );
}

function HomePreview({ buddy }) {
  const tint = buddy.tint || BUDDY_TINTS[buddy.id] || ["#e8eef2", "#52717f", "#365562"];
  const home = buddy.home && typeof buddy.home === "object" ? buddy.home : null;
  const scenarios = Array.isArray(home?.scenarios) ? home.scenarios : [];
  const quickActions = Array.isArray(home?.quick_actions) ? home.quick_actions : [];
  const checklist = Array.isArray(home?.checklist) && home.checklist.length > 0
    ? home.checklist
    : (Array.isArray(buddy.extras?.checklist) ? buddy.extras.checklist : []);
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-start gap-3">
          <Orb size={44} tint={tint} />
          <div className="min-w-0">
            <div className="text-[11px]" style={{ color: MUTED }}>今天</div>
            <h2 className="mt-0.5 text-lg font-semibold" style={{ color: INK }}>{home?.title || `${buddy.name}的空间`}</h2>
            <p className="mt-1 text-[13px] leading-6" style={{ color: MUTED }}>
              {home?.subtitle || buddy.slogan || "先看看这颗搭子平时怎么陪你，再决定要不要认领。"}
            </p>
          </div>
        </div>
        {home?.focus && (
          <div className="mt-3 rounded-xl px-3 py-2.5 text-[12px] leading-5" style={{ backgroundColor: "#eef2ff", color: "#384877" }}>
            今天的重点：{home.focus}
          </div>
        )}
      </Card>

      {scenarios.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold" style={{ color: INK }}>它平时会陪你做这些</h3>
          <div className="mt-2.5 space-y-2">
            {scenarios.map((scenario) => (
              <button
                key={scenario.title}
                type="button"
                onClick={lockMessage}
                className="w-full rounded-xl border px-3 py-2.5 text-left transition-colors hover:border-[#b9c7e4]"
                style={{ borderColor: "#e3e1da", backgroundColor: "#faf9f5" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium" style={{ color: INK }}>{scenario.title}</span>
                  <LockKeyhole className="h-3 w-3 shrink-0" style={{ color: "#a8a39a" }} />
                </div>
                {scenario.goal && <p className="mt-0.5 text-[11px] leading-5" style={{ color: MUTED }}>{scenario.goal}</p>}
              </button>
            ))}
          </div>
        </Card>
      )}

      {quickActions.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold" style={{ color: INK }}>可以这样开始</h3>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {quickActions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={lockMessage}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px]"
                style={{ borderColor: "#d5d3cc", color: "#57534d", backgroundColor: "#fff" }}
              >
                <Sparkles className="h-3 w-3" style={{ color: "#8a6f48" }} />
                {action.label}
              </button>
            ))}
          </div>
        </Card>
      )}

      {checklist.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold" style={{ color: INK }}>它的第一份清单</h3>
          <div className="mt-2.5 space-y-1.5">
            {checklist.slice(0, 6).map((item) => (
              <div key={item} className="flex items-center gap-2 text-[12px]" style={{ color: "#57534d" }}>
                <Circle className="h-3 w-3 shrink-0" style={{ color: "#b8b4ab" }} />
                {item}
              </div>
            ))}
          </div>
        </Card>
      )}

      {!home && (
        <Card>
          <h3 className="text-sm font-semibold" style={{ color: INK }}>它怎么陪你</h3>
          <div className="mt-2 space-y-1.5">
            {(buddy.actions || []).map((action) => (
              <div key={action} className="flex items-start gap-2 text-[12px] leading-5" style={{ color: "#57534d" }}>
                <Sparkles className="mt-1 h-3 w-3 shrink-0" style={{ color: "#8a6f48" }} />
                {action}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function CollabPreview({ buddy, inviteData }) {
  const pact = inviteData?.pact;
  const pacts = Array.isArray(inviteData?.pacts) ? inviteData.pacts : [];
  const discussion = Array.isArray(inviteData?.discussion) ? inviteData.discussion : [];
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ backgroundColor: "#384877" }}>
            <Users className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold" style={{ color: INK }}>协同空间</h2>
            <p className="text-[10px]" style={{ color: MUTED }}>和朋友一起推进约定，进展会沉淀在这里</p>
          </div>
        </div>
        {pact ? (
          <div className="mt-3 rounded-xl px-3 py-2.5" style={{ backgroundColor: "#eef2ff" }}>
            <div className="text-[11px]" style={{ color: "#6d7fa5" }}>当前协同</div>
            <div className="mt-0.5 text-[13px] font-medium" style={{ color: INK }}>{pact.title}</div>
            {pact.goal && <p className="mt-0.5 text-[11px] leading-5" style={{ color: "#57534d" }}>{pact.goal}</p>}
            <div className="mt-1 text-[10px]" style={{ color: "#6d7fa5" }}>{pact.member_count} 人参与</div>
          </div>
        ) : (
          <p className="mt-3 text-[12px] leading-5" style={{ color: MUTED }}>
            认领后，你可以和搭子一起创建协同约定、邀请朋友，并把每次进展沉淀下来。
          </p>
        )}
      </Card>

      {pacts.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold" style={{ color: INK }}>当前约定</h3>
          <div className="mt-2.5 space-y-1.5">
            {pacts.slice(0, 6).map((item) => (
              <div key={item.id} className="flex items-start gap-2 text-[12px] leading-5" style={{ color: "#57534d" }}>
                {item.done
                  ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "#4b7256" }} />
                  : <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "#b8b4ab" }} />}
                <span className={item.done ? "line-through" : ""} style={{ color: item.done ? "#8a867e" : "#35312f" }}>{item.title}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {discussion.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold" style={{ color: INK }}>最近讨论</h3>
          <div className="mt-2.5 space-y-2">
            {discussion.slice(-4).map((comment) => (
              <div key={comment.id} className="rounded-xl px-3 py-2" style={{ backgroundColor: "#f4f2ec" }}>
                <div className="text-[10px]" style={{ color: "#8a867e" }}>{comment.author}</div>
                <p className="mt-0.5 text-[11px] leading-5" style={{ color: "#57534d" }}>{comment.content}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function ProfilePreview({ buddy }) {
  return (
    <div className="space-y-3">
      <Card>
        <h2 className="text-sm font-semibold" style={{ color: INK }}>关于这颗搭子</h2>
        <p className="mt-2 text-[12px] leading-6" style={{ color: "#57534d" }}>{buddy.forWhom || buddy.slogan}</p>
        <div className="mt-3 space-y-2 text-[11px] leading-5" style={{ color: MUTED }}>
          <div><span style={{ color: INK }}>它会记住：</span>{buddy.memory}</div>
          <div><span style={{ color: INK }}>陪伴周期：</span>{buddy.duration}</div>
          {buddy.story && <div><span style={{ color: INK }}>它说过：</span>{buddy.story}</div>}
        </div>
      </Card>
    </div>
  );
}

function GenericModulePreview({ module, buddy }) {
  const items = Array.isArray(module.items) && module.items.length > 0 ? module.items : [];
  const extras = module.type === "checklist" && Array.isArray(buddy.extras?.checklist) ? buddy.extras.checklist : [];
  const list = items.length > 0 ? items : extras;
  const hint = module.hint || module.instructions || MODULE_PREVIEW_HINTS[module.type] || "";
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ backgroundColor: "#384877" }}>
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold" style={{ color: INK }}>{module.label}</h2>
            <p className="text-[10px]" style={{ color: MUTED }}>认领后，这里会保存属于你的记录</p>
          </div>
        </div>
        <p className="mt-3 text-[12px] leading-6" style={{ color: "#57534d" }}>
          {hint || `${module.label}会跟着你的真实使用慢慢长出来，不会预先填满。`}
        </p>
        {list.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {list.slice(0, 8).map((item) => (
              <div key={item} className="flex items-center gap-2 text-[12px]" style={{ color: "#57534d" }}>
                <Circle className="h-3 w-3 shrink-0" style={{ color: "#b8b4ab" }} />
                {item}
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10px]" style={{ backgroundColor: "#f4f2ec", color: MUTED }}>
          <LockKeyhole className="h-3 w-3" /> 访客只能浏览，认领后才可编辑
        </div>
      </Card>
    </div>
  );
}

function DestinyPreview({ module }) {
  const views = {
    chart: "命盘：出生信息建档、简化四柱、紫微/八字/奇门排盘、流年与合盘。",
    ask: "问事：把具体问题交给情境/解读 Agent，或摇六爻金钱卦，得到详细、通俗、有出处的解读。",
    auspicious: "择日：搬家、结婚、开业等事项的吉日测算，可把候选日直接建成约定。",
    knowledge: "知识库：紫微、八字、奇门、六爻的概念与经典出处。",
    history: "记录：回看问事、排盘与解读记录。",
  };
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ backgroundColor: "#384877" }}>
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold" style={{ color: INK }}>{module.label || "命理排盘"}</h2>
            <p className="text-[10px]" style={{ color: MUTED }}>传统文化参考 · 不预测具体事件</p>
          </div>
        </div>
        <p className="mt-3 text-[12px] leading-6" style={{ color: "#57534d" }}>
          {views[module.view] || module.hint || "命盘、问事、择日、知识库与记录会在这里展开。"}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {Object.entries(views).map(([key, text]) => (
            <div key={key} className="rounded-xl px-2.5 py-2 text-[10px] leading-4" style={{ backgroundColor: key === module.view ? "#eef2ff" : "#f4f2ec", color: key === module.view ? "#384877" : MUTED }}>
              {text}
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10px]" style={{ backgroundColor: "#f4f2ec", color: MUTED }}>
          <LockKeyhole className="h-3 w-3" /> 认领后可以开始排盘、问事和保存记录
        </div>
      </Card>
    </div>
  );
}

function ModuleContent({ module, buddy, inviteData }) {
  if (!module) return null;
  if (module.type === "chat" || module.label === "今天" || module.label === "今日") return <HomePreview buddy={buddy} />;
  if (module.type === "collab") return <CollabPreview buddy={buddy} inviteData={inviteData} />;
  if (module.type === "profile" || module.label === "画像") return <ProfilePreview buddy={buddy} />;
  if (module.type === "destiny") return <DestinyPreview module={module} />;
  return <GenericModulePreview module={module} buddy={buddy} />;
}

export default function BuddyPreview({ mode = "builtin" }) {
  const params = useParams();
  const location = useLocation();
  const code = mode === "invite" ? params.code || "" : "";
  const buddyId = mode === "builtin" ? params.buddyId || "" : "";
  const [inviteData, setInviteData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [accountLabel, setAccountLabel] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [activeId, setActiveId] = useState("");
  const autoClaimRef = useRef(false);
  const claimRef = useRef(null);

  const buddy = useMemo(() => {
    if (mode === "builtin") return getBuddy(buddyId);
    const preview = inviteData?.shared_buddy?.preview;
    if (!preview) return null;
    return {
      ...preview,
      id: preview.id || `preview_${inviteData.shared_buddy.buddy_id}`,
      tint: preview.tint || ["#e8eef2", "#52717f", "#365562"],
    };
  }, [mode, buddyId, inviteData]);

  const modules = useMemo(() => (buddy ? resolveBuddyModules(buddy, null) : []), [buddy]);
  const tint = buddy?.tint || BUDDY_TINTS[buddy?.id] || ["#e8eef2", "#52717f", "#365562"];
  const activeModule = modules.find((module) => module.id === activeId) || modules[0];

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        if (mode === "invite") {
          if (!code) throw new Error("邀请链接不完整");
          const data = await httpRequest(`/api/invite/${encodeURIComponent(code)}`);
          if (!alive) return;
          if (!data?.shared_buddy?.preview) {
            throw new Error("这个邀请不是搭子分享，请回到邀请页查看协同内容");
          }
          setInviteData(data);
        } else {
          if (!getBuddy(buddyId)) throw new Error("这颗搭子还没有来到货架");
        }
      } catch (requestError) {
        if (alive) setError(requestError?.data?.message || requestError?.message || "搭子预览暂时打不开");
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => { alive = false; };
  }, [mode, code, buddyId]);

  useEffect(() => {
    // 公开页不会被 AuthProvider 自动登录，单独探测一次 token。
    const token = (() => {
      try { return localStorage.getItem("soulsentry_access_token") || ""; } catch { return ""; }
    })();
    if (!token) {
      setLoggedIn(false);
      return;
    }
    fetch("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error("unauthorized");
        const data = await response.json().catch(() => null);
        const user = data?.user || data;
        setLoggedIn(true);
        setAccountLabel(user?.display_name || user?.email || user?.phone || "");
      })
      .catch(() => setLoggedIn(false));
  }, []);

  useEffect(() => {
    if (activeId && modules.some((module) => module.id === activeId)) return;
    if (modules[0]?.id) setActiveId(modules[0].id);
  }, [modules, activeId]);

  const loginUrl = useMemo(() => {
    const paramsNext = new URLSearchParams(location.search);
    paramsNext.set("claim", "1");
    paramsNext.delete("accept");
    return `/login?redirect=${encodeURIComponent(`${location.pathname}?${paramsNext.toString()}`)}`;
  }, [location.pathname, location.search]);

  const goClaim = async () => {
    if (claiming) return;
    if (!loggedIn) {
      window.location.href = loginUrl;
      return;
    }
    if (mode === "builtin") {
      const builtin = getBuddy(buddyId);
      if (!builtin) return;
      window.location.href = `/buddyclaim?buddy=${encodeURIComponent(builtin.id)}&from=preview`;
      return;
    }
    setClaiming(true);
    try {
      const response = await httpRequest(`/api/invite/${encodeURIComponent(code)}/respond`, {
        method: "POST",
        body: { action: "accept" },
      });
      const shared = response?.shared_buddy;
      if (shared && ["shared", "already_shared"].includes(shared.status) && shared.buddy_id) {
        window.location.href = `/buddyclaim?buddy=${encodeURIComponent(shared.buddy_id)}&from=preview&invite=${encodeURIComponent(code)}`;
        return;
      }
      if (shared?.status === "limit") {
        toast.warning("你的搭子 Store 已有 20 颗，整理后再试");
        return;
      }
      // 所有者自己打开分享链接：直接回自己的搭子空间。
      const ownBuddyId = response?.buddy_id || inviteData?.buddy_id;
      if (ownBuddyId && response?.invite?.status === "accepted" && !shared) {
        window.location.href = `/buddyspace?buddy=${encodeURIComponent(ownBuddyId)}`;
        return;
      }
      toast.error("这次没有拿到共享副本，请回到邀请页重试");
    } catch (requestError) {
      if (requestError?.status === 401) {
        window.location.href = loginUrl;
        return;
      }
      toast.error(requestError?.data?.message || requestError?.message || "认领暂时没有完成");
    } finally {
      setClaiming(false);
    }
  };
  claimRef.current = goClaim;

  useEffect(() => {
    if (autoClaimRef.current || !loggedIn || loading || !buddy) return;
    if (new URLSearchParams(location.search).get("claim") !== "1") return;
    autoClaimRef.current = true;
    claimRef.current?.();
  }, [loggedIn, loading, buddy, location.search]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center" style={{ backgroundColor: BG }}>
        <Loader2 className="mr-2 h-5 w-5 animate-spin" style={{ color: MUTED }} />
        <span className="text-sm" style={{ color: MUTED }}>正在打开搭子空间预览…</span>
      </div>
    );
  }

  if (error || !buddy) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center" style={{ backgroundColor: BG }}>
        <p className="text-sm" style={{ color: MUTED }}>{error || "这颗搭子暂时没有分享预览"}</p>
        <a href="/" className="text-sm font-medium" style={{ color: "#384877" }}>回到心栈</a>
      </div>
    );
  }

  const acceptedIntent = new URLSearchParams(location.search).get("accept") === "1";
  const ownerName = inviteData?.shared_buddy?.owner_name;
  const moduleList = modules.slice(0, 8);

  return (
    <div className="min-h-dvh pb-28" style={{ backgroundColor: BG, color: "#231f20" }}>
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b px-4 py-3" style={{ backgroundColor: "#f7f6f2", borderColor: BORDER }}>
        <a
          href={mode === "invite" ? `/invite/${encodeURIComponent(code)}` : "/"}
          aria-label={mode === "invite" ? "回到邀请页" : "回到心栈"}
          className="flex h-8 w-8 items-center justify-center rounded-full"
          style={{ color: MUTED }}
        >
          <ChevronLeft className="h-4 w-4" />
        </a>
        <Orb size={28} tint={tint} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold" style={{ color: INK }}>{buddy.name}</div>
          <div className="truncate text-[10px]" style={{ color: MUTED }}>{mode === "invite" ? "搭子空间 · 共享预览" : "搭子空间 · 预览"}</div>
        </div>
        <span className="shrink-0 rounded-full px-2 py-1 text-[10px]" style={{ backgroundColor: "#eef2ff", color: "#384877" }}>
          {acceptedIntent ? "已选择接受" : "可浏览"}
        </span>
      </header>

      <main className="mx-auto max-w-2xl space-y-3 px-4 pt-4">
        <Card>
          <div className="flex items-start gap-3">
            <Orb size={48} tint={tint} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-xl font-semibold tracking-[-0.02em]" style={{ color: INK }}>{buddy.name}</h1>
                <span className="rounded-full px-2 py-0.5 text-[9px]" style={{ backgroundColor: "#eef2ff", color: "#384877" }}>共享预览</span>
              </div>
              <p className="mt-1 text-[13px] leading-6" style={{ color: MUTED }}>{buddy.slogan}</p>
              {ownerName && <p className="mt-1 text-[10px]" style={{ color: "#8a867e" }}>来自 {ownerName} 的分享</p>}
            </div>
          </div>
          {buddy.forWhom && <p className="mt-3 text-[12px] leading-5" style={{ color: "#57534d" }}>{buddy.forWhom}</p>}
          {Array.isArray(buddy.abilities) && buddy.abilities.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {buddy.abilities.slice(0, 5).map((ability) => (
                <span key={ability} className="rounded-full px-2 py-1 text-[10px]" style={{ backgroundColor: "#f4f2ec", color: "#6b665e" }}>{ability}</span>
              ))}
            </div>
          )}
          <div className="mt-3 flex items-start gap-1.5 rounded-xl px-3 py-2 text-[10px] leading-5" style={{ backgroundColor: "#fbf7ee", color: "#8a6f48" }}>
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
            <span>你可以自由浏览预览；认领后才会保存你的对话、档案和记录，不会看到分享者的私人数据。</span>
          </div>
        </Card>

        {moduleList.length > 1 && (
          <div className="flex gap-1 overflow-x-auto rounded-2xl border p-1" style={{ borderColor: BORDER, backgroundColor: "#fff" }}>
            {moduleList.map((module) => {
              const active = module.id === activeModule?.id;
              return (
                <button
                  key={module.id}
                  type="button"
                  onClick={() => setActiveId(module.id)}
                  className="shrink-0 rounded-xl px-2.5 py-1.5 text-[10px] font-medium transition-colors"
                  style={active ? { backgroundColor: "#384877", color: "#fff" } : { color: "#77736c" }}
                >
                  {module.label}
                </button>
              );
            })}
          </div>
        )}

        <ModuleContent module={activeModule} buddy={buddy} inviteData={inviteData} />

        <p className="px-2 text-center text-[9px] tracking-[0.14em]" style={{ color: "#8a867e" }}>心栈 · 从容记录每一声心动</p>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]" style={{ borderColor: BORDER, backgroundColor: "#f7f6f2" }}>
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div className="min-w-0 flex-1">
            {loggedIn ? (
              <>
                <div className="text-[11px] font-medium" style={{ color: INK }}>准备好把「{buddy.name}」带回家了吗？</div>
                <div className="truncate text-[9px]" style={{ color: MUTED }}>{accountLabel ? `当前账号：${accountLabel}` : "认领后会先聊几句，再进入你的搭子空间"}</div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1 text-[11px] font-medium" style={{ color: INK }}><LockKeyhole className="h-3 w-3" /> 认领搭子请先注册 / 登录</div>
                <div className="text-[9px]" style={{ color: MUTED }}>可以继续浏览，登录后会回到认领对话</div>
              </>
            )}
          </div>
          {loggedIn ? (
            <button
              type="button"
              onClick={goClaim}
              disabled={claiming}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[12px] font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: "#384877" }}
            >
              {claiming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
              {claiming ? "准备认领…" : "认领这颗搭子"}
            </button>
          ) : (
            <a
              href={loginUrl}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[12px] font-medium text-white"
              style={{ backgroundColor: "#384877" }}
            >
              <UserPlus className="h-3.5 w-3.5" /> 登录 / 注册
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
