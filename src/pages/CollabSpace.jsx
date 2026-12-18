// 共创空间：人 + 人 + Agent 协同 Group 的统一双栏工作区
// 左栏内容区（Agreement 头卡 → 子约定 → 执行节点 → 沉淀），右栏会话窗（讨论/动态）
// 桌面 ≥900px 双栏等高；移动端单栏 + 底部四格导航。数据：GET /api/collab/:taskId/summary 聚合，15s 轮询
import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { httpRequest } from "@/api/httpClient";
import { createPageUrl } from "@/utils";
import { Button } from "@/components/ui/button";
import { Baby, Loader2 } from "lucide-react";
import { toast } from "sonner";

import AgreementHead from "@/components/collab/AgreementHead";
import ChildrenPanel from "@/components/collab/ChildrenPanel";
import MilestonesPanel from "@/components/collab/MilestonesPanel";
import DocsPanel from "@/components/collab/DocsPanel";
import DigestCard from "@/components/collab/DigestCard";
import ConversationPane from "@/components/collab/ConversationPane";
import AgentDrawer from "@/components/collab/AgentDrawer";
import AgentStoreDialog from "@/components/collab/AgentStoreDialog";
import CollabAutomationSettings from "@/components/collab/CollabAutomationSettings";
import MobileNav from "@/components/collab/MobileNav";
import CollabInviteDialog from "@/components/tasks/CollabInviteDialog";
import CollabCreateDialog from "@/components/tasks/CollabCreateDialog";

const smooth = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

export default function CollabSpace({ taskId: taskIdProp, embedded = false, minimal = false }) {
  const [searchParams] = useSearchParams();
  const taskId = taskIdProp || searchParams.get("taskId");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [agentDrawerOpen, setAgentDrawerOpen] = useState(false);
  const [agentStoreOpen, setAgentStoreOpen] = useState(false);
  const [automationOpen, setAutomationOpen] = useState(false);
  const enterChatDirectly = Boolean(searchParams.get("view"));
  const initialView = ["discussion", "activity"].includes(searchParams.get("view"))
    ? searchParams.get("view")
    : "discussion";
  const [conversationView, setConversationView] = useState(initialView);
  const [highlightCommentId, setHighlightCommentId] = useState(null);
  const [mobileNavActive, setMobileNavActive] = useState(
    searchParams.get("view") ? initialView : "content"
  );
  const autoOpenedChatRef = useRef(false);
  const [togglingAgent, setTogglingAgent] = useState(false);
  const [togglingDrive, setTogglingDrive] = useState(false);
  const [nextPactOpen, setNextPactOpen] = useState(false);
  const [reusing, setReusing] = useState(false);

  const handleReuse = async () => {
    if (!taskId || reusing) return;
    setReusing(true);
    try {
      const res = await httpRequest(`/api/collab/${taskId}/reuse`, { method: "POST" });
      toast.success(`已创建「${res.title}」，结构已复用、状态已重置`);
      invalidateAll();
      navigate(`/collabspace?taskId=${res.task_id}`);
    } catch (e) {
      toast.error(e?.message || "复用失败，请稍后再试");
    } finally {
      setReusing(false);
    }
  };

  // 由此发起下一场约定：创建后把原成员（除自己）静默带入
  const handleNextPactCreated = async (newTaskId) => {
    const others = (members || []).filter((m) => m.user_id && m.user_id !== currentUser?.id && m.role !== "owner");
    await Promise.allSettled(
      others.map((m) =>
        httpRequest(`/api/collab/${newTaskId}/members`, { method: "POST", body: { user_id: m.user_id } })
      )
    );
    invalidateAll();
    navigate(`/collabspace?taskId=${newTaskId}`);
  };

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const {
    data: summary,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['collab', taskId],
    queryFn: () => httpRequest(`/api/collab/${taskId}/summary`),
    enabled: !!taskId,
    refetchInterval: 15000,
    retry: false,
  });

  // 与会话窗共享同一条 messages 缓存，仅取计数用于 tab 标签
  const { data: messageCount = 0 } = useQuery({
    queryKey: ['collab', taskId, 'messages'],
    queryFn: () => httpRequest(`/api/comments?task_id=${taskId}&limit=300`),
    enabled: !!taskId,
    select: (data) => (Array.isArray(data) ? data.length : 0),
  });

  const task = summary?.task;
  const collab = task?.metadata?.collab;
  const members = summary?.members || [];
  const ownerMember = members.find((member) => member.role === "owner");
  const canEditAutomation = Boolean(ownerMember?.user_id && ownerMember.user_id === currentUser?.id);
  const welcomeSentRef = useRef(null);

  // 成员首次进入空间时触发后端欢迎语；后端按成员幂等，重复进入不会刷屏
  useEffect(() => {
    if (!taskId || !task || welcomeSentRef.current === taskId) return;
    welcomeSentRef.current = taskId;
    httpRequest(`/api/collab/${taskId}/welcome`, { method: "POST" }).catch(() => {});
  }, [taskId, task]);

  // 邀请接受后带 view=discussion：手机端直接滚到聊天，立刻能发言
  useEffect(() => {
    if (!enterChatDirectly || !summary || autoOpenedChatRef.current) return;
    autoOpenedChatRef.current = true;
    if (window.matchMedia("(min-width: 900px)").matches) return;
    window.requestAnimationFrame(() => {
      document.getElementById("conversation-pane")?.scrollIntoView({ behavior: "auto", block: "start" });
    });
  }, [enterChatDirectly, summary]);

  // 退出协同：搭子空间创建的协同约定回到对应搭子空间；
  // 从邀请链接进来的人通常还没认领搭子，回到约定列表，避免落到“未认领”页。
  const fromInvite = searchParams.get("from") === "invite";
  const guestMode = searchParams.get("guest") === "1";
  const queryBuddyId = searchParams.get("from") === "buddy" ? searchParams.get("buddy") : "";
  const taskBuddyId = task?.metadata?._extraFields?.buddy_id || "";
  const buddyReturnId = queryBuddyId || taskBuddyId;
  const returnCollabId = searchParams.get("collab") || taskId;
  const backTarget = fromInvite
    ? createPageUrl("Tasks")
    : buddyReturnId
      ? `${createPageUrl("BuddySpace")}?buddy=${encodeURIComponent(buddyReturnId)}&tab=${encodeURIComponent("协同")}${
          returnCollabId ? `&collab=${encodeURIComponent(returnCollabId)}` : ""
        }${guestMode ? "&guest=1" : ""}`
      : createPageUrl("Tasks");

  // 「完成与延续」：全部子约定（含从属）都完成时出现
  const allSubtasksDone = (() => {
    const tree = summary?.subtasks;
    if (!tree || tree.length === 0) return false;
    const walk = (list) => list.every((n) => {
      const done = n.status === "DONE" || n.status === "completed";
      return done && walk(n.children || []);
    });
    return walk(tree);
  })();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['collab', taskId] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  // Agent 暂停/恢复（PATCH metadata.collab.agent.paused）
  const handleToggleAgent = async () => {
    if (!task || togglingAgent) return;
    const meta = task.metadata || {};
    const nextCollab = {
      ...collab,
      agent: { ...(collab?.agent || { enabled: true }), paused: !collab?.agent?.paused },
    };
    setTogglingAgent(true);
    try {
      await httpRequest(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: { metadata: { ...meta, collab: nextCollab } },
      });
      invalidateAll();
      toast.success(nextCollab.agent.paused ? "心栈 Agent 已暂停" : "心栈 Agent 已恢复");
    } catch (e) {
      toast.error(e?.message || "操作失败");
    } finally {
      setTogglingAgent(false);
    }
  };

  // 自动执行驱动开关（PATCH metadata.collab.agent.drive，默认开启）
  const handleToggleDrive = async () => {
    if (!task || togglingDrive) return;
    const meta = task.metadata || {};
    const nextDrive = collab?.agent?.drive === false ? true : false;
    const nextCollab = {
      ...collab,
      agent: { ...(collab?.agent || { enabled: true }), drive: nextDrive },
    };
    setTogglingDrive(true);
    try {
      await httpRequest(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: { metadata: { ...meta, collab: nextCollab } },
      });
      invalidateAll();
      toast.success(nextDrive ? "自动执行驱动已开启：每轮讨论后 Agent 自动整理空间" : "自动执行驱动已关闭：仅 @Agent 时响应");
    } catch (e) {
      toast.error(e?.message || "操作失败");
    } finally {
      setTogglingDrive(false);
    }
  };

  // 来源讨论跳转：切到讨论 tab + 滚动 + 高亮（移动端先把会话窗滚入视口）
  const jumpToDiscussion = (commentId) => {
    setConversationView("discussion");
    setMobileNavActive("discussion");
    setHighlightCommentId(commentId);
    if (window.matchMedia("(max-width: 899px)").matches) {
      window.requestAnimationFrame(() => {
        document.getElementById("conversation-pane")?.scrollIntoView({ behavior: smooth(), block: "start" });
      });
    }
  };

  // 通知深链：/collabspace?taskId=...&messageId=... 直接定位到被 @ 的那条讨论
  const messageIdParam = searchParams.get("messageId");
  useEffect(() => {
    if (!messageIdParam) return;
    jumpToDiscussion(messageIdParam);
  }, [messageIdParam]);

  const showContent = () => {
    setMobileNavActive("content");
    const pane = document.getElementById("content-pane");
    pane?.scrollTo({ top: 0, behavior: smooth() });
    pane?.scrollIntoView({ behavior: smooth(), block: "start" });
  };

  const showConversation = (view) => {
    setConversationView(view);
    setMobileNavActive(view);
    window.requestAnimationFrame(() => {
      document.getElementById("conversation-pane")?.scrollIntoView({ behavior: smooth(), block: "start" });
    });
  };

  const openAgent = () => {
    setMobileNavActive("agent");
    setAgentDrawerOpen(true);
  };

  if (!taskId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ backgroundColor: "#f1f0ec" }}>
        <p className="text-sm" style={{ color: "#77736c" }}>缺少 taskId 参数</p>
        <Button variant="outline" onClick={() => navigate(backTarget)}>返回</Button>
      </div>
    );
  }

  return (
    <div
      className={
        minimal
          ? "rounded-2xl border overflow-hidden"
          : embedded
            ? "rounded-2xl border overflow-hidden min-[900px]:grid min-[900px]:h-[720px] min-[900px]:grid-cols-2 min-[900px]:grid-rows-[minmax(0,1fr)]"
            : "min-h-dvh pb-[calc(64px_+_env(safe-area-inset-bottom))] min-[900px]:grid min-[900px]:h-screen min-[900px]:grid-cols-2 min-[900px]:grid-rows-[minmax(0,1fr)] min-[900px]:overflow-hidden min-[900px]:pb-0"
      }
      style={{ backgroundColor: "#f1f0ec", color: "#231f20", ...(embedded ? { borderColor: "#d5d3cc" } : {}) }}
    >
      <style>{`
        .collab-msg-flash { animation: collabFlash 2s ease-out; }
        @keyframes collabFlash {
          0%, 40% { background-color: #eef2ff; box-shadow: 0 0 0 3px rgba(56,72,119,0.18); }
          100% { background-color: transparent; box-shadow: none; }
        }
        .collab-agent-breathe { animation: collabBreathe 1.6s ease-in-out infinite; }
        @keyframes collabBreathe {
          0%, 100% { box-shadow: 0 0 0 0 rgba(56,72,119,0.28); }
          50% { box-shadow: 0 0 0 7px rgba(56,72,119,0); }
        }
        .collab-typing-dot { animation: collabTyping 1.2s ease-in-out infinite; }
        .collab-typing-dot:nth-child(2) { animation-delay: 0.18s; }
        .collab-typing-dot:nth-child(3) { animation-delay: 0.36s; }
        @keyframes collabTyping {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
          30% { transform: translateY(-3px); opacity: 1; }
        }
      `}</style>

      {/* 左栏：内容区 */}
      <main id="content-pane" className="min-w-0 min-[900px]:h-full min-[900px]:min-h-0 min-[900px]:overflow-y-auto">
        <AgreementHead
          task={task}
          summary={summary}
          isLoading={isLoading}
          onBack={embedded ? null : () => navigate(backTarget)}
          onOpenInvite={() => setInviteOpen(true)}
        />

        {error && (
          <div className="mx-4 my-6 rounded-2xl border border-rose-200 bg-rose-50/60 p-8 text-center sm:mx-6">
            <p className="text-sm text-rose-700">{error?.data?.message || error?.message || "无法打开共创空间"}</p>
            <Button variant="outline" className="mt-4" onClick={() => navigate(backTarget)}>返回</Button>
          </div>
        )}

        {isLoading && !summary && (
          <div className="flex items-center justify-center py-16 text-sm" style={{ color: "#99958d" }}>
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> 加载共创空间…
          </div>
        )}

        {summary && (
          <>
            {allSubtasksDone && (
              <section className="px-4 pt-5 sm:px-6" aria-label="完成与延续">
                <div className="rounded-2xl border p-4 sm:p-5" style={{ borderColor: "#38487733", backgroundColor: "#eef2ff40" }}>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ backgroundColor: "#4b7256" }}>✓</span>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[15px] font-semibold tracking-[-0.01em]" style={{ color: "#302c2a" }}>全部子约定已完成</h2>
                      <p className="text-[10px]" style={{ color: "#77736c" }}>完成与延续：把这场约定的成果带到下一场</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleReuse}
                      disabled={reusing}
                      className="flex-1 rounded-full py-2.5 text-[13px] font-medium text-white transition-opacity disabled:opacity-50 min-h-9"
                      style={{ backgroundColor: "#384877" }}
                    >
                      {reusing ? "创建中…" : "一键复用模板（结构继承·状态重置）"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNextPactOpen(true)}
                      className="flex-1 rounded-full border py-2.5 text-[13px] font-medium min-h-9"
                      style={{ borderColor: "#38487755", color: "#384877" }}
                    >
                      由此发起下一场约定
                    </button>
                  </div>
                  <p className="mt-2 text-[10px] leading-4" style={{ color: "#8a867e" }}>
                    复用：继承子约定结构与执行节点、保留成员，重置确认与完成状态，不复制历史讨论/文件/邀请记录。
                  </p>
                </div>
              </section>
            )}
            {summary.parenting_archive?.visible && summary.task?.metadata?._extraFields?.buddy_id && (
              <section className="px-4 pt-5 sm:px-6" aria-label="育儿成长档案">
                <button
                  type="button"
                  onClick={() => {
                    const buddyId = summary.task.metadata._extraFields.buddy_id;
                    navigate(`/buddyspace?buddy=${encodeURIComponent(buddyId)}&tab=${encodeURIComponent("协同")}&collab=${encodeURIComponent(summary.task.id)}&archive=1`);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#c9d5ef] bg-[#f6f8fd] px-4 py-3 text-left transition-colors hover:border-[#384877]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#384877] shadow-sm">
                    <Baby className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-stone-900">育儿成长档案</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-stone-500">
                      查看家长分享的照片、成长记录，点赞或留言
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-[#384877]">查看 →</span>
                </button>
              </section>
            )}
            <DigestCard doc={summary.docs?.find((d) => d.doc_type === "digest")} />
            <ChildrenPanel
              summary={summary}
              taskId={taskId}
              currentUserId={currentUser?.id}
              onJumpToDiscussion={minimal ? undefined : jumpToDiscussion}
            />
            {!minimal && <MilestonesPanel summary={summary} taskId={taskId} />}
            <DocsPanel
              docs={(summary.docs || []).filter((d) => d.doc_type !== "digest")}
              taskId={taskId}
              onJumpToSource={minimal ? undefined : jumpToDiscussion}
            />
          </>
        )}
      </main>

      {/* 右栏：会话窗（独立裁剪，任何情况下不撑破版面）；极简模式（搭子空间内嵌）不显示 */}
      {!minimal && (
      <aside className="min-w-0 border-t min-[900px]:h-full min-[900px]:min-h-0 min-[900px]:overflow-hidden min-[900px]:border-l min-[900px]:border-t-0" style={{ borderColor: "#d5d3cc" }}>
        <ConversationPane
          taskId={taskId}
          view={conversationView}
          onViewChange={setConversationView}
          highlightId={highlightCommentId}
          onClearHighlight={() => setHighlightCommentId(null)}
          onOpenAgent={openAgent}
          messageCount={messageCount}
          currentUserId={currentUser?.id}
          savedTopics={collab?.topics || []}
          members={members}
        />
      </aside>
      )}

      {!embedded && (
        <MobileNav
          active={mobileNavActive}
          onNavigate={(id) => (id === "content" ? showContent() : showConversation(id))}
          onOpenAgent={openAgent}
        />
      )}

      <AgentDrawer
        open={agentDrawerOpen}
        onOpenChange={setAgentDrawerOpen}
        agentEnabled={!!collab?.agent?.enabled}
        agentPaused={!!collab?.agent?.paused}
        agentMeta={collab?.agent}
        toggling={togglingAgent}
        onToggleAgent={handleToggleAgent}
        driveEnabled={collab?.agent?.drive !== false}
        togglingDrive={togglingDrive}
        onToggleDrive={handleToggleDrive}
        onOpenStore={() => setAgentStoreOpen(true)}
        onOpenAutomation={() => {
          setAgentDrawerOpen(false);
          setAutomationOpen(true);
        }}
      />

      <CollabAutomationSettings
        open={automationOpen}
        onOpenChange={setAutomationOpen}
        taskId={taskId}
        agentMeta={collab?.agent}
        canEdit={canEditAutomation}
        onSaved={invalidateAll}
      />

      <AgentStoreDialog
        open={agentStoreOpen}
        onOpenChange={setAgentStoreOpen}
        taskId={taskId}
        currentAgent={collab?.agent}
      />

      <CollabInviteDialog
        task={task}
        members={members}
        subtasks={summary?.subtasks || []}
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onChanged={invalidateAll}
      />

      <CollabCreateDialog
        open={nextPactOpen}
        onClose={() => setNextPactOpen(false)}
        prefill={task ? {
          title: `${task.title} · 下一场`,
          scenario: collab?.scenario,
          goal: collab?.goal || "",
        } : null}
        onCreated={handleNextPactCreated}
      />
    </div>
  );
}
