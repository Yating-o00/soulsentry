import Login from "./pages/Login";
import React, { useEffect } from "react";
import { httpRequest } from "@/api/httpClient";
import './App.css'
import { Toaster } from "@/components/ui/toaster"
import { Toaster as SonnerToaster } from "sonner"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import VisualEditAgent from '@/lib/VisualEditAgent'
import NavigationTracker from '@/lib/NavigationTracker'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, matchRoutes, useLocation } from 'react-router-dom';
import { setupIframeMessaging } from './lib/iframe-messaging';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth, isPublicSharePage } from '@/lib/AuthContext';
import { isStandaloneMode } from '@/api/platformConfig';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import { createPageUrl } from '@/utils';

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;
const SharePage = Pages.Share;
const myFilesRoutes = [{ path: createPageUrl("MyFiles") }];
const OnboardingHost = React.lazy(() => import("@/components/onboarding/OnboardingHost"));
const AssistantWidget = React.lazy(() => import("@/components/assistant/AssistantWidget"));
const InviteLanding = React.lazy(() => import("./pages/InviteLanding"));
const BuddyPreview = React.lazy(() => import("./pages/BuddyPreview"));
const InviteCollabPreview = React.lazy(() => import("./pages/InviteCollabPreview"));

setupIframeMessaging();

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

const RouteFallback = () => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-[#384877]" />
  </div>
);

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, isAuthenticated, navigateToLogin } = useAuth();
  const location = useLocation();
  // 已经在页面内提供了对话入口的页面，不再重复出现右下角机器人：
  // 首页（内嵌 Agent）、搭子空间（搭子对话）、协同空间（Agent 抽屉）、通知页（捕获输入框）
  const normalizedPath = String(location.pathname || "/").toLowerCase();
  const hideFloatingAssistant =
    Boolean(matchRoutes(myFilesRoutes, location)) ||
    normalizedPath.startsWith("/share/") ||
    normalizedPath.startsWith("/invite/") ||
    normalizedPath.startsWith("/buddy-preview/") ||
    [
      "/",
      "/dashboard",
      "/buddyspace",
      "/collabspace",
      "/notifications",
      "/notificationsettings",
      "/knowledgebase",
      "/buddystore",
      "/trash",
      "/pricing",
    ].includes(normalizedPath);

  // 公开分享页依赖页面级纵向滚动。全局给 body 关掉了 overscroll，
  // 在移动端会和 html/body/#root 的 overflow-x: hidden 一起锁住页面滚动，
  // 所以只在公开落地页恢复纵向滚动，不影响应用内的滚动容器。
  useEffect(() => {
    const isPublic = isPublicSharePage();
    document.body.classList.toggle("public-share-page", isPublic);
    return () => document.body.classList.remove("public-share-page");
  }, [location.pathname]);

  // 行为埋点：每个浏览器会话上报一次应用打开（驱动 admin 看板的活跃口径）
  useEffect(() => {
    if (!isAuthenticated) return;
    if (sessionStorage.getItem("ss_app_open_sent")) return;
    sessionStorage.setItem("ss_app_open_sent", "1");
    httpRequest("/api/user-behaviors", { method: "POST", body: { event_type: "app_open" } }).catch(() => {});
  }, [isAuthenticated]);

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // 独立部署下直接渲染登录页，避免微信内置浏览器循环刷新
      if (!isStandaloneMode) navigateToLogin();
      return isStandaloneMode ? <Login /> : null;
    }
  }

  // 独立部署下鉴权检查已结束但未登录（token 丢失/过期且 demo 自动登录不可用）：
  // 直接渲染登录页兜底，避免挂着空应用壳不停重试；
  // 公开分享页（/share/:token）除外——扫码访客无需登录即可查看与协作
  if (!isAuthenticated && isStandaloneMode && !isPublicSharePage()) {
    return <Login />;
  }

  // Render the main app
  return (
    <LayoutWrapper currentPageName={mainPageKey}>
      <React.Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<MainPage />} />
        <Route path="/share/:token" element={<SharePage />} />
        <Route path="/invite/:code/collab" element={<React.Suspense fallback={null}><InviteCollabPreview /></React.Suspense>} />
        <Route path="/invite/:code/preview" element={<React.Suspense fallback={null}><BuddyPreview mode="invite" /></React.Suspense>} />
        <Route path="/buddy-preview/:buddyId" element={<React.Suspense fallback={null}><BuddyPreview mode="builtin" /></React.Suspense>} />
        <Route path="/invite/:code" element={<React.Suspense fallback={null}><InviteLanding /></React.Suspense>} />
        {Object.entries(Pages).flatMap(([path, Page]) => {
          const normalizedPath = createPageUrl(path);
          const legacyPath = `/${path}`;
          const routes = [
            <Route key={`normalized-${path}`} path={normalizedPath} element={<Page />} />
          ];

          // Keep legacy uppercase routes working while the app uses normalized URLs.
          if (legacyPath !== normalizedPath) {
            routes.push(
              <Route key={`legacy-${path}`} path={legacyPath} element={<Page />} />
            );
          }

          return routes;
        })}
        <Route path="*" element={<PageNotFound />} />
      </Routes>
      </React.Suspense>
      <React.Suspense fallback={null}><OnboardingHost /></React.Suspense>
      {/* 心栈小助手：右下角机器人入口（公开分享页不显示；已有页面内对话入口时不重复出现） */}
      {isAuthenticated && !isPublicSharePage() && !hideFloatingAssistant && (
        <React.Suspense fallback={null}><AssistantWidget /></React.Suspense>
      )}
    </LayoutWrapper>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <NavigationTracker />
          <AuthenticatedApp />
        </Router>
        <Toaster />
        <SonnerToaster
          position="top-center"
          closeButton
          offset={{ top: 64, bottom: 84 }}
          gap={10}
          duration={3500}
          toastOptions={{
            unstyled: false,
            classNames: {
              toast:
                "group !w-auto !max-w-[440px] !rounded-2xl !border !shadow-[0_8px_30px_-8px_rgba(15,23,42,0.18),0_2px_6px_-2px_rgba(15,23,42,0.08)] !backdrop-blur-xl !px-3.5 !py-3 !pr-10 !flex !items-center !gap-3 !font-sans",
              title: "!text-[13.5px] !font-semibold !leading-snug !tracking-tight",
              description: "!text-[12px] !opacity-75 !leading-relaxed !mt-0.5",
              icon: "!w-8 !h-8 !rounded-xl !flex !items-center !justify-center !shrink-0 !shadow-sm [&>svg]:!w-4 [&>svg]:!h-4",
              closeButton:
                "!left-auto !right-2.5 !top-1/2 !-translate-y-1/2 !w-6 !h-6 !rounded-full !bg-white/80 hover:!bg-white !border !border-black/[0.06] !text-slate-400 hover:!text-slate-700 !shadow-sm hover:!shadow !transition-all hover:!scale-105 active:!scale-95",
              default:
                "!bg-white/95 !border-slate-200/80 !text-slate-900 [&_[data-icon]]:!bg-slate-100 [&_[data-icon]]:!text-slate-600",
              success:
                "!bg-gradient-to-br !from-emerald-50/98 !to-white/95 !border-emerald-200/60 !text-emerald-950 [&_[data-icon]]:!bg-emerald-100 [&_[data-icon]]:!text-emerald-600",
              error:
                "!bg-gradient-to-br !from-rose-50/98 !to-white/95 !border-rose-200/60 !text-rose-950 [&_[data-icon]]:!bg-rose-100 [&_[data-icon]]:!text-rose-600",
              warning:
                "!bg-gradient-to-br !from-amber-50/98 !to-white/95 !border-amber-200/60 !text-amber-950 [&_[data-icon]]:!bg-amber-100 [&_[data-icon]]:!text-amber-600",
              info:
                "!bg-gradient-to-br !from-sky-50/98 !to-white/95 !border-sky-200/60 !text-sky-950 [&_[data-icon]]:!bg-sky-100 [&_[data-icon]]:!text-sky-600",
              loading:
                "!bg-white/95 !border-slate-200/80 !text-slate-900 [&_[data-icon]]:!bg-slate-100 [&_[data-icon]]:!text-slate-600",
              actionButton:
                "!bg-slate-900 !text-white !rounded-lg !px-3 !py-1.5 !text-xs !font-medium hover:!bg-slate-700 !transition-colors",
              cancelButton:
                "!bg-slate-100 !text-slate-600 !rounded-lg !px-3 !py-1.5 !text-xs !font-medium hover:!bg-slate-200 !transition-colors",
            },
          }}
        />
        {/* 可视化编辑器代理：只在被父窗口 iframe 嵌入时启用，独立部署不需要这些全局监听器 */}
        {typeof window !== 'undefined' && window.self !== window.top && <VisualEditAgent />}
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
