import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { User, FolderOpen, Shield, LogOut, Edit2, Check, X, Camera, Coins, History, ChevronRight, AlertCircle, Globe, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { SUBSCRIPTION_PLANS } from "@/components/credits/creditConfig";
import CreditHistoryDialog from "@/components/credits/CreditHistoryDialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { httpRequest } from "@/api/httpClient";
import Orb from "@/components/buddy/Orb";
import { PERSONAS, DEFAULT_PERSONA, BUDDY_TINTS } from "@/lib/buddies";
import { getAllBuddies } from "@/lib/customBuddies";
import ProductInsights from "@/components/memory/ProductInsights";
import PWAInstallGuide from "@/components/account/PWAInstallGuide";
import EnableBackgroundPush from "@/components/account/EnableBackgroundPush";
import DeleteAccountSection from "@/components/account/DeleteAccountSection";

export default function Account() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({
    full_name: "",
    assistant_name: "小雅",
    avatar_url: "",
  });
  const [historyOpen, setHistoryOpen] = useState(false);

  // 认知洞察所需数据
  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => base44.entities.Task.list("-created_date", 300),
  });
  const { data: notes = [] } = useQuery({
    queryKey: ["notes"],
    queryFn: () => base44.entities.Note.list("-created_date", 200),
  });
  const { data: behaviors = [] } = useQuery({
    queryKey: ["behaviors"],
    queryFn: () => base44.entities.UserBehavior.list("-created_date", 500),
  });
  const { data: executions = [] } = useQuery({
    queryKey: ["task-executions"],
    queryFn: () => base44.entities.TaskExecution.list("-created_date", 100),
    initialData: [],
  });
  const { data: relationships = [] } = useQuery({
    queryKey: ["relationships-account"],
    queryFn: () => base44.entities.Relationship.list("-created_date", 50),
    initialData: [],
  });

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const currentUser = await base44.auth.me();
      setUser(currentUser);
      setFormData({
        full_name: currentUser.full_name || "",
        assistant_name: currentUser.assistant_name || "小雅",
        avatar_url: currentUser.avatar_url || "",
      });

    } catch (error) {
      console.error("Load user error:", error);
      toast.error("加载用户信息失败");
    }
    setLoading(false);
  };

  const handleSave = async () => {
    try {
      await base44.auth.updateMe({
        ...formData
      });
      
      await loadUser();
      setEditing(false);
      toast.success("个人信息更新成功");
    } catch (error) {
      console.error("Update error:", error);
      toast.error("更新失败，请重试");
    }
  };

  // 压缩头像：等比缩到最长边 512px 的 JPEG（约 50-100KB，顺便避开网关 1MB 限制）
  const compressAvatar = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 512;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (blob) resolve(new File([blob], 'avatar.jpg', { type: 'image/jpeg' }));
          else reject(new Error('图片压缩失败'));
        }, 'image/jpeg', 0.85);
      };
      img.onerror = () => reject(new Error('图片读取失败'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type and size
    if (!file.type.startsWith('image/')) {
      toast.error('请上传图片文件');
      return;
    }

    if (file.size > 10 * 1024 * 1024) { // 压缩前原图上限 10MB
      toast.error('图片大小不能超过 10MB');
      return;
    }

    const toastId = toast.loading('正在上传头像...');

    try {
      // 1. 压缩后上传到后端存储
      const compressed = await compressAvatar(file).catch(() => file);
      const result = await base44.integrations.Core.UploadFile({
        file: compressed
      });
      
      const fileUrl = result.file_url;
      
      // 2. Update local state
      setFormData(prev => ({ ...prev, avatar_url: fileUrl }));
      
      // 3. If not in editing mode, save immediately
      if (!editing) {
        await base44.auth.updateMe({
          avatar_url: fileUrl
        });
        await loadUser();
        toast.success('头像更新成功');
      } else {
        toast.success('头像已上传，请点击保存');
      }
    } catch (error) {
      console.error('Upload failed:', error);
      toast.error(error?.status === 413 ? '图片太大被网关拒绝，请压缩到 5MB 以内再试' : '头像上传失败，请重试');
    } finally {
      toast.dismiss(toastId);
    }
  };

  const handleLogout = () => {
    base44.auth.logout();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen p-6">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <User className="w-16 h-16 mx-auto mb-4 text-slate-300" />
            <h2 className="text-xl font-semibold text-slate-800 mb-2">未登录</h2>
            <p className="text-slate-600 mb-6">请先登录以访问您的账户</p>
            <Button
              onClick={() => base44.auth.redirectToLogin()}
              className="bg-[#384877] hover:bg-[#2E3A60]"
            >
              前往登录
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const getInitials = (name) => {
    if (!name || typeof name !== 'string') return "U";
    const trimmed = name.trim();
    if (!trimmed) return "U";
    const parts = (trimmed.includes(' ') ? trimmed.split(" ") : [trimmed]).filter(Boolean);
    if (!parts || parts.length === 0) return "U";
    return parts
      .map((n) => (n && n.length > 0 ? n[0] : ""))
      .filter(Boolean)
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U";
  };

  const isDemo = user?.email === "demo@soulsentry.local" || String(user?.role || "").toLowerCase() === "demo";

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-4xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="hidden lg:block"
      >
        <h1 className="mb-2 text-2xl font-bold tracking-tight text-stone-900 md:text-4xl">
          我的账户
        </h1>
      </motion.div>

      <Link className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 hover:bg-slate-50" to={createPageUrl("MyFiles")}>
        <FolderOpen className="size-5 text-[#384877]" />
        <span className="flex-1 font-medium">我的文件</span>
        <ChevronRight className="size-4 text-stone-400" />
      </Link>
      {isDemo && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-amber-800">当前为 Demo 账户体验模式</p>
              <p className="text-xs text-amber-700 mt-1">
                你尚未登录/注册。Demo 中的数据不会保存到个人账户，退出后可能丢失。如需使用完整功能，请退出后重新登录或注册。
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                <Button
                  size="sm"
                  onClick={() => {
                    base44.auth.logout();
                    base44.auth.redirectToLogin();
                  }}
                  className="bg-amber-600 hover:bg-amber-700 text-white"
                >
                  退出并登录 / 注册
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleLogout}
                  className="border-amber-300 text-amber-700 hover:bg-amber-100"
                >
                  退出 Demo
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 个人信息 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card className="border-stone-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <CardContent className="p-4 md:p-5">
            <div className="flex items-center gap-3">
              <div className="relative group shrink-0">
                <Avatar className="h-16 w-16 border-2 border-white bg-[#384877] text-xl font-bold text-white shadow-sm">
                  {(editing ? formData.avatar_url : user.avatar_url) ? (
                    <img
                      src={editing ? formData.avatar_url : user.avatar_url}
                      alt="Avatar"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <AvatarFallback className="bg-transparent">
                      {getInitials(editing ? formData.full_name : user.full_name)}
                    </AvatarFallback>
                  )}
                </Avatar>
                <label
                  htmlFor="avatar-upload"
                  className={`absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-black/40 transition-opacity duration-200 ${editing ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                >
                  <Camera className="h-6 w-6 text-white drop-shadow-md" />
                  <input
                    id="avatar-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarUpload}
                  />
                </label>
              </div>

              <div className="min-w-0 flex-1">
                {editing ? (
                  <div className="space-y-2">
                    <Input
                      id="full_name"
                      value={formData.full_name}
                      onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                      placeholder="名字"
                      className="h-9 border-stone-200 text-sm"
                    />
                    <div className="flex items-center gap-1 text-[11px] text-stone-400">
                      <span className="shrink-0">SoulSentry-</span>
                      <Input
                        id="assistant_name"
                        value={formData.assistant_name}
                        onChange={(e) => setFormData({ ...formData, assistant_name: e.target.value })}
                        placeholder="助手昵称"
                        className="h-8 border-stone-200 text-xs"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="truncate text-base font-semibold text-stone-900">
                      {user.full_name || "未设置"}
                    </p>
                    <p className="truncate text-xs text-stone-400">{user.email}</p>
                    <p className="truncate text-[11px] text-stone-400">
                      SoulSentry-{user.assistant_name || "小雅"}
                    </p>
                  </>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {editing ? (
                  <>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleSave}
                      aria-label="保存个人信息"
                      className="h-8 w-8 text-[#384877] hover:bg-[#384877]/5"
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setEditing(false);
                        setFormData({
                          full_name: user.full_name || "",
                          assistant_name: user.assistant_name || "小雅",
                          avatar_url: user.avatar_url || "",
                        });
                      }}
                      aria-label="取消编辑"
                      className="h-8 w-8 text-stone-400"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(true)}
                    aria-label="编辑个人信息"
                    className="h-8 w-8 text-stone-400 hover:bg-stone-100"
                  >
                    <Edit2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* 人格引擎 · 记忆分层（L1 搭子底座） */}
      <PersonaMemorySection />

      {/* AI 点数与订阅 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
      >
        <Card className="border-stone-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <CardContent className="flex flex-wrap items-center gap-3 p-4 md:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50">
              <Coins className="h-4 w-4 text-amber-600" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-xl font-bold text-stone-900">{user?.ai_credits ?? 200}</span>
                <span className="text-xs text-stone-400">AI 点数</span>
                <Badge className={`${(user?.subscription_plan || "free") === "free" ? "bg-stone-100 text-stone-500" : "bg-[#384877] text-white"} border-0 text-[10px]`}>
                  {SUBSCRIPTION_PLANS[user?.subscription_plan || "free"]?.name || "免费版"}
                </Badge>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => setHistoryOpen(true)} className="h-8 px-2 text-xs text-stone-500">
                <History className="mr-1 h-3.5 w-3.5" />
                明细
              </Button>
              <Link to={createPageUrl("Pricing")} className="inline-flex h-8 items-center gap-0.5 rounded-md px-2 text-xs text-[#384877] transition-colors hover:bg-[#384877]/5">
                点数说明
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <CreditHistoryDialog open={historyOpen} onOpenChange={setHistoryOpen} />

      {/* PWA 安装引导 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.17 }}
      >
        <PWAInstallGuide />
      </motion.div>

      {/* 后台推送一键开启 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.175 }}
      >
        <EnableBackgroundPush />
      </motion.div>

      {/* 认知洞察 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.18 }}
      >
        <ProductInsights
          compact
          tasks={tasks}
          notes={notes}
          behaviors={behaviors}
          executions={executions}
          relationships={relationships}
        />
      </motion.div>

      {/* 产品入口 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.195 }}
      >
        <Card className="border-stone-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
          <CardHeader className="bg-stone-50">
            <CardTitle className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-sky-600" />
              产品入口
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 pb-2">
            {[
              { key: "oversea", label: "海外版", sub: "www.xinzhan-soulsentry.com", url: "https://www.xinzhan-soulsentry.com" },
              { key: "cn", label: "国内版", sub: "www.xinzhan-soulsentry.cn", url: "https://www.xinzhan-soulsentry.cn" },
              { key: "miniprogram", label: "小程序", sub: "微信搜索「心栈SoulSentry」", url: "" }
            ].map((p, idx) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  if (p.url) {
                    navigator.clipboard.writeText(p.url).then(
                      () => toast.success("链接已复制"),
                      () => toast.error("复制失败")
                    );
                  } else {
                    toast.info("微信搜索小程序「心栈SoulSentry」");
                  }
                }}
                className={`w-full flex items-center gap-3 px-2 py-3 text-left transition-colors hover:bg-slate-50 rounded-lg ${
                  idx > 0 ? "border-t border-slate-100" : ""
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-[#384877] flex items-center justify-center flex-shrink-0">
                  <span className="text-white text-sm font-medium">{p.label.slice(0, 1)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800">{p.label}</p>
                  <p className="text-xs text-slate-400 truncate">{p.sub}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
              </button>
            ))}
          </CardContent>
        </Card>
      </motion.div>

      {/* 全设备智能协同 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.198 }}
      >
        <Card className="border-stone-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
          <CardHeader className="bg-stone-50">
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#384877]" />
              全设备智能协同
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <p className="text-xs text-slate-500 mb-4">
              同一账户下，约定、心签、搭子与协同空间在 Web / 手机桌面 / 微信小程序之间实时同步，在哪都能接着推进。
            </p>
            <div className="space-y-2">
              {(() => {
                const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
                const isMobile = /Android|iPhone|iPad/i.test(ua);
                const isPWA = typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)")?.matches;
                const devices = [
                  {
                    label: "Web 网页端",
                    sub: "www.xinzhan-soulsentry.cn",
                    active: !isMobile && !isPWA,
                    hint: "",
                  },
                  {
                    label: "手机桌面（PWA）",
                    sub: isMobile
                      ? "当前浏览器打开 → 分享/菜单 →「添加到主屏幕」，像 App 一样使用"
                      : "手机浏览器打开网站 →「添加到主屏幕」",
                    active: isPWA || (isMobile && !isPWA),
                    hint: isMobile && !isPWA ? "去添加" : "",
                  },
                  {
                    label: "微信小程序",
                    sub: "微信搜索「心栈SoulSentry」",
                    active: false,
                    hint: "",
                  },
                ];
                return devices.map((d) => (
                  <div key={d.label} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white px-3.5 py-3">
                    <div className="w-9 h-9 rounded-xl bg-[#384877] flex items-center justify-center flex-shrink-0">
                      <Globe className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800">{d.label}</p>
                      <p className="text-xs text-slate-400 truncate">{d.sub}</p>
                    </div>
                    {d.active && (
                      <Badge className="bg-[#eef2ff] text-[#384877] border-0 text-[10px] flex-shrink-0">本设备</Badge>
                    )}
                  </div>
                ));
              })()}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* 账户操作 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card className="border-stone-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-slate-600" />
              账户操作
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <Button
                variant="outline"
                onClick={handleLogout}
                className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
              >
                <LogOut className="w-4 h-4 mr-2" />
                退出登录
              </Button>
              <p className="text-xs text-slate-500 px-2">
                退出后您将需要重新登录才能访问您的任务和数据
              </p>

              <Separator className="my-2" />

              <DeleteAccountSection user={user} />
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

// 人格引擎 · 记忆：人格决定「心栈与所有搭子怎么说话」，记忆分为共享主档案与各搭子的隔离领域档案。
function PersonaMemorySection() {
  const queryClient = useQueryClient();
  const [switching, setSwitching] = useState(null);

  const { data: mine } = useQuery({
    queryKey: ["buddies", "mine"],
    queryFn: () => httpRequest("/api/buddies/mine"),
  });
  const persona = mine?.persona || DEFAULT_PERSONA;
  const profiles = mine?.buddies || {};
  const claimedBuddies = getAllBuddies(mine).filter((b) => profiles[b.id]?.status === "active");
  const activePersona = PERSONAS.find((p) => p.key === persona) || PERSONAS[0];
  const profileBits = mine?.id_profile
    ? [mine.id_profile.age, ...(mine.id_profile.likes || [])].filter(Boolean).join(" · ")
    : "";

  const switchPersona = async (key) => {
    if (switching || key === persona) return;
    setSwitching(key);
    try {
      await httpRequest("/api/buddies/persona", { method: "POST", body: { persona: key } });
      queryClient.invalidateQueries({ queryKey: ["buddies"] });
      toast.success("已切换，心栈和所有搭子现在用新方式陪你");
    } catch (e) {
      toast.error(e?.message || "切换失败，请再试一次");
    } finally {
      setSwitching(null);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
      <Card className="border-stone-200/60 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <CardContent className="space-y-3 p-4 md:p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-800">
              <Sparkles className="h-4 w-4 text-[#384877]" />
              人格 · 记忆
            </div>
            <span className="text-[11px] text-stone-400">{activePersona?.name}</span>
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-hide">
            {PERSONAS.map((p) => {
              const active = persona === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => switchPersona(p.key)}
                  disabled={switching !== null}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs transition-colors disabled:opacity-60 ${
                    active
                      ? "border-[#384877] bg-[#384877] text-white"
                      : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"
                  }`}
                >
                  {switching === p.key ? "切换中…" : p.name}
                </button>
              );
            })}
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-hide">
            <div className="w-[190px] shrink-0 rounded-xl bg-[#f2efe9] px-3 py-2.5">
              <div className="text-[10px] tracking-widest text-stone-400">主档案</div>
              <p className="mt-1 truncate text-xs text-stone-600">
                {activePersona?.name}{profileBits ? ` · ${profileBits}` : ""}
              </p>
            </div>
            {claimedBuddies.map((b) => {
              const tint = b.tint || BUDDY_TINTS[b.id] || BUDDY_TINTS.study;
              return (
                <Link
                  key={b.id}
                  to={`${createPageUrl("BuddySpace")}?buddy=${b.id}`}
                  className="flex w-[190px] shrink-0 items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2.5 transition-colors hover:border-stone-300"
                >
                  <Orb size={24} tint={tint} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-stone-700">{b.name}</div>
                    <p className="mt-0.5 truncate text-[10px] text-stone-400">{b.memory || "领域档案"}</p>
                  </div>
                </Link>
              );
            })}
            {claimedBuddies.length === 0 && (
              <Link
                to={createPageUrl("BuddyStore")}
                className="flex w-[190px] shrink-0 items-center justify-center rounded-xl border border-dashed border-stone-200 px-3 py-2.5 text-xs text-stone-400 hover:border-stone-300"
              >
                去搭子 Store
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
