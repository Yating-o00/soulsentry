import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3, Sparkles, PenLine, Radar, Compass, Megaphone, MessagesSquare, Inbox,
  RefreshCw, ShieldAlert, Rocket, ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { createPageUrl } from "@/utils";
import { useAuth } from "@/lib/AuthContext";
import OpsOverview from "@/components/admin/ops/OpsOverview";
import OpsBuddies from "@/components/admin/ops/OpsBuddies";
import OpsCopy from "@/components/admin/ops/OpsCopy";
import OpsIntel from "@/components/admin/ops/OpsIntel";
import OpsPlan from "@/components/admin/ops/OpsPlan";
import OpsCampaigns from "@/components/admin/ops/OpsCampaigns";
import OpsLeads from "@/components/admin/ops/OpsLeads";
import OpsFeedback from "@/components/admin/ops/OpsFeedback";

const TABS = [
  { key: "overview", label: "效果总览", icon: BarChart3 },
  { key: "buddies", label: "搭子洞察", icon: Sparkles },
  { key: "copy", label: "文案工坊", icon: PenLine },
  { key: "intel", label: "市场情报", icon: Radar },
  { key: "plan", label: "投放方案", icon: Compass },
  { key: "campaigns", label: "投放执行", icon: Megaphone },
  { key: "leads", label: "用户触达", icon: MessagesSquare },
  { key: "feedback", label: "反馈中心", icon: Inbox },
];

export default function AdminOps() {
  const { user, isLoadingAuth } = useAuth();
  const isAdmin = user?.role === "admin";
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("overview");
  const [buddyId, setBuddyId] = useState("study");
  const [campaignSeed, setCampaignSeed] = useState(null);
  const [busy, setBusy] = useState({});

  const snapshotQuery = useQuery({
    queryKey: ["admin-ops"],
    queryFn: () => httpRequest("/api/admin/ops"),
    enabled: isAdmin,
    retry: 1,
    refetchInterval: (query) => {
      const data = query.state.data;
      const running = data?.autopilot?.status === "running" || data?.workspace?.autopilot?.status === "running";
      return running ? 3000 : 30000;
    },
  });

  const snapshot = snapshotQuery.data;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-ops"] });

  const runAction = async (key, fn, { success } = {}) => {
    setBusy((prev) => ({ ...prev, [key]: true }));
    try {
      const result = await fn();
      await refresh();
      if (success) {
        const message = typeof success === "function" ? success(result) : success;
        if (message) toast.success(message);
      }
      return result;
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "运营操作暂时没有完成");
      return null;
    } finally {
      setBusy((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const onUseBuddy = (nextTab, id) => {
    if (id) setBuddyId(id);
    setTab(nextTab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onUseCopy = (seed) => {
    if (seed?.buddyId) setBuddyId(seed.buddyId);
    setCampaignSeed({ ...seed, stamp: seed?.stamp || Date.now() });
    setTab("campaigns");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onGoCampaigns = (id, platform) => {
    if (id) setBuddyId(id);
    setCampaignSeed({ buddyId: id, platform, stamp: Date.now() });
    setTab("campaigns");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (isLoadingAuth) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-[#384877]" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <ShieldAlert className="h-10 w-10 text-[#384877]/40" />
        <div className="text-lg font-semibold text-[#384877]">需要管理员权限</div>
        <div className="text-sm text-[#384877]/60">运营 Agent 团队仅对管理员开放，请使用管理员账号登录。</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FB] px-3 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#384877] sm:text-2xl">运营 Agent 团队</h1>
            <p className="mt-1 text-xs leading-5 text-[#384877]/55 sm:text-sm">
              从搭子洞察、内容生产、公开情报、投放执行、用户沟通到反馈回流，让每一次运营动作都有数据和记录。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => { refresh(); snapshotQuery.refetch(); }}
              disabled={snapshotQuery.isFetching}
              className="inline-flex items-center gap-1 rounded-full border border-[#c9d5ef] bg-white px-3 py-1.5 text-xs font-medium text-[#384877] hover:bg-[#F4F6FB] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${snapshotQuery.isFetching ? "animate-spin" : ""}`} />
              刷新
            </button>
            <Link
              to={createPageUrl("AdminStats")}
              className="inline-flex items-center gap-1 rounded-full border border-[#c9d5ef] bg-white px-3 py-1.5 text-xs font-medium text-[#384877] hover:bg-[#F4F6FB]"
            >
              <BarChart3 className="h-3.5 w-3.5" /> 数据看板
            </Link>
            <Link
              to={createPageUrl("AdminDeployments")}
              className="inline-flex items-center gap-1 rounded-full border border-[#c9d5ef] bg-white px-3 py-1.5 text-xs font-medium text-[#384877] hover:bg-[#F4F6FB]"
            >
              <Rocket className="h-3.5 w-3.5" /> 上线日志
            </Link>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  active ? "bg-[#384877] text-white" : "border border-[#c9d5ef] bg-white text-[#384877]/70 hover:bg-[#F4F6FB]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {item.label}
              </button>
            );
          })}
        </div>

        {snapshotQuery.isError && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <span>{snapshotQuery.error?.data?.message || snapshotQuery.error?.message || "运营数据加载失败"}</span>
            <button type="button" onClick={() => snapshotQuery.refetch()} className="rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700">
              重试
            </button>
          </div>
        )}

        {snapshotQuery.isLoading || !snapshot ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <RefreshCw className="h-5 w-5 animate-spin text-[#384877]/50" />
          </div>
        ) : (
          <>
            {tab === "overview" && (
              <OpsOverview
                snapshot={snapshot}
                busy={busy}
                runAction={runAction}
                onTab={(next) => setTab(next)}
                onSelectBuddy={setBuddyId}
                refresh={refresh}
              />
            )}
            {tab === "buddies" && (
              <OpsBuddies
                snapshot={snapshot}
                busy={busy}
                runAction={runAction}
                onUseBuddy={onUseBuddy}
              />
            )}
            {tab === "copy" && (
              <OpsCopy
                snapshot={snapshot}
                busy={busy}
                runAction={runAction}
                buddyId={buddyId}
                onBuddyChange={setBuddyId}
                onUseCopy={onUseCopy}
              />
            )}
            {tab === "intel" && (
              <OpsIntel
                snapshot={snapshot}
                busy={busy}
                runAction={runAction}
                buddyId={buddyId}
                onBuddyChange={setBuddyId}
              />
            )}
            {tab === "plan" && (
              <OpsPlan
                snapshot={snapshot}
                busy={busy}
                runAction={runAction}
                buddyId={buddyId}
                onBuddyChange={setBuddyId}
                onGoCampaigns={onGoCampaigns}
              />
            )}
            {tab === "campaigns" && (
              <OpsCampaigns
                snapshot={snapshot}
                busy={busy}
                runAction={runAction}
                buddyId={buddyId}
                onBuddyChange={setBuddyId}
                seed={campaignSeed}
              />
            )}
            {tab === "leads" && (
              <OpsLeads
                snapshot={snapshot}
                busy={busy}
                runAction={runAction}
                buddyId={buddyId}
                onBuddyChange={setBuddyId}
              />
            )}
            {tab === "feedback" && (
              <OpsFeedback
                snapshot={snapshot}
                busy={busy}
                runAction={runAction}
                onSelectBuddy={(id) => {
                  setBuddyId(id);
                  setTab("buddies");
                }}
              />
            )}
          </>
        )}

        <div className="flex items-center justify-center gap-1 pt-2 text-[11px] text-[#384877]/35">
          <span>运营工作区仅管理员可见</span>
          <ChevronRight className="h-3 w-3" />
          <Link to={createPageUrl("AdminStats")} className="hover:text-[#384877]">查看产品数据看板</Link>
        </div>
      </div>
    </div>
  );
}
