import { useEffect, type ReactNode } from "react";
import { Download, LogOut, Monitor } from "lucide-react";
import { MainLayout } from "../components/layout/MainLayout";
import { PageTransition } from "../components/PageTransition";
import { AssessmentPage } from "../features/assessment/AssessmentPage";
import { ProgressPage } from "../features/assessment/ProgressPage";
import { SimulationHistoryPage } from "../features/assessment/SimulationHistoryPage";
import { SessionArtifactsReviewPage } from "../features/assessment/SessionArtifactsReviewPage";
import { ArtifactsPage } from "../features/artifacts/ArtifactsPage";
import { DocsWorkspacePage } from "../features/docs/DocsWorkspacePage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { ApplicationsPage } from "../features/applications/ApplicationsPage";
import { InstructorPage } from "../features/instructor/InstructorPage";
import { AdminPage } from "../features/admin/AdminPage";
import { ExpertPage } from "../features/expert/ExpertPage";
import { ScenarioDetailPage } from "../features/scenarios/ScenarioDetailPage";
import { LearnerCohortsPage } from "../features/cohorts/LearnerCohortsPage";
import { SimulationPage } from "../features/simulation/SimulationPage";
import { AnalysisHubPage } from "../features/analysis/AnalysisHubPage";
import { LoginPage } from "../features/auth/LoginPage";
import { RegisterPage } from "../features/auth/RegisterPage";
import { LandingPage } from "../features/landing/LandingPage";
import { DownloadPage } from "../features/landing/DownloadPage";
import { PaymentPage } from "../features/commerce/PaymentPage";
import { CartPage } from "../features/commerce/CartPage";
import { BookingPage } from "../features/booking/BookingPage";
import { useHashRoute } from "../hooks/useHashRoute";
import { useApp } from "../contexts/AppContext";
import { getStoredTokens } from "../services/apiClient";
import { isRunningInElectron } from "../constants/desktopRelease";
import {
  homeRouteForRoles,
  isAdminRole,
  isExpertRole,
  isInstructorRole,
  resolveAppRole,
} from "../utils/roles";
import type { RouteKey } from "../types/models";
import { toast } from "../utils/systemToast";

const PUBLIC_ROUTES = new Set<RouteKey>(["landing", "download", "login", "register"]);
const WEB_ONLY_ROUTES = new Set<RouteKey>(["landing", "download"]);

function isRoleAllowedForRoute(route: RouteKey, roles: string[] | null | undefined): boolean {
  if (route === "admin") return isAdminRole(roles);
  if (route === "instructor") return isInstructorRole(roles) || isAdminRole(roles);
  if (route === "expert") return isExpertRole(roles) || isAdminRole(roles);
  return true;
}

export function AppRoutes() {
  const { route, navigate } = useHashRoute();
  const { user, isLoadingUser, setRole, setActiveDocTarget, logout } = useApp();
  const inElectron = isRunningInElectron();

  // Keep shell role aligned with account roles — never force "learner" just because
  // the hash is a learner route (that was sending Expert accounts into learner UI).
  useEffect(() => {
    if (!user?.roles?.length) return;
    setRole(resolveAppRole(user.roles));
  }, [user, setRole]);

  const isWebOnlyInDesktop = inElectron && WEB_ONLY_ROUTES.has(route);
  const isPublic = PUBLIC_ROUTES.has(route);
  const hasStoredToken = Boolean(getStoredTokens().accessToken);
  const isWaitingAuth = (inElectron || !isPublic) && isLoadingUser && hasStoredToken && !user;
  const isUnauthenticated = !isPublic && !isWaitingAuth && !user;
  const isWebLearnerBlocked = Boolean(
    !inElectron && !isPublic && user && resolveAppRole(user.roles) === "learner"
  );
  const isForbiddenRole = Boolean(
    !isPublic && !isWebLearnerBlocked && user && !isRoleAllowedForRoute(route, user.roles)
  );

  // Desktop App (Electron): bỏ qua Trang chủ / Tải app, vào thẳng Đăng nhập hoặc Dashboard nếu đã đăng nhập
  useEffect(() => {
    if (!inElectron || isWaitingAuth) return;
    if (isWebOnlyInDesktop) {
      navigate(user ? homeRouteForRoles(user.roles) : "login");
      return;
    }
    if ((route === "login" || route === "register") && user) {
      navigate(homeRouteForRoles(user.roles));
    }
  }, [inElectron, isWaitingAuth, isWebOnlyInDesktop, route, user, navigate]);

  // RBAC + Auth Route Guard (BUG-01): chặn truy cập trái phép vào /admin, /instructor, /expert
  useEffect(() => {
    if (isUnauthenticated) {
      navigate("login");
      return;
    }
    if (isForbiddenRole && user) {
      toast.error("Bạn không có quyền truy cập trang này.");
      navigate(homeRouteForRoles(user.roles));
    }
  }, [isUnauthenticated, isForbiddenRole, user, navigate]);

  useEffect(() => {
    if (route === "planning" && !isUnauthenticated && !isWaitingAuth) {
      setActiveDocTarget({ templateId: "bap" });
      navigate("docs");
    }
  }, [route, isUnauthenticated, isWaitingAuth, setActiveDocTarget, navigate]);

  if (isWaitingAuth) {
    return (
      <div className="grid h-[100dvh] place-items-center bg-[#f2f6fa] text-sm font-medium text-slate">
        Đang xác thực phiên làm việc…
      </div>
    );
  }

  if (isWebOnlyInDesktop || (inElectron && (route === "login" || route === "register") && user)) {
    return null;
  }

  if (route === "landing") return <PageTransition route={route}><LandingPage navigate={navigate} /></PageTransition>;
  if (route === "download") return <PageTransition route={route}><DownloadPage navigate={navigate} /></PageTransition>;
  if (route === "login") return <PageTransition route={route}><LoginPage navigate={navigate} /></PageTransition>;
  if (route === "register") return <PageTransition route={route}><RegisterPage navigate={navigate} /></PageTransition>;

  if (isWebLearnerBlocked) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-[#f2f6fa] p-6 font-sans">
        <div className="w-full max-w-md rounded-2xl border border-slate/15 bg-white p-7 text-center shadow-lg">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-navy/10 text-navy">
            <Monitor size={28} />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold text-navy">
            Không gian Sinh viên chỉ mở trên BA-VES Desktop
          </h1>
          <p className="mt-2 text-xs leading-6 text-slate">
            Để bảo mật API Key và môi trường làm bài, tài khoản Sinh viên / Học viên chỉ hoạt động trên ứng dụng <strong>BA-VES Desktop</strong>. Phiên bản Web chỉ dành cho Giảng viên, Chuyên gia BA và Quản trị viên.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => navigate("download")}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white shadow-sm transition hover:bg-navy-deep cursor-pointer"
            >
              <Download size={16} />
              Tải ứng dụng BA-VES Desktop
            </button>
            <button
              type="button"
              onClick={() => {
                void logout();
              }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate/20 bg-white px-4 text-sm font-bold text-navy transition hover:bg-mist/40 cursor-pointer"
            >
              <LogOut size={15} />
              Đăng xuất để đăng nhập tài khoản khác
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isUnauthenticated || isForbiddenRole || route === "planning") {
    return null;
  }

  if (route === "docs") return <DocsWorkspacePage navigate={navigate} />;
  const screens: Record<string, ReactNode> = {
    landing: null,
    login: null,
    register: null,
    dashboard: <DashboardPage navigate={navigate} />,
    applications: <ApplicationsPage navigate={navigate} initialTab="apps" />,
    scenarios: <ApplicationsPage navigate={navigate} initialTab="scenarios" />,
    "scenario-detail": <ScenarioDetailPage navigate={navigate} />,
    cohorts: <LearnerCohortsPage navigate={navigate} />,
    planning: null,
    simulation: <SimulationPage navigate={navigate} />,
    "simulation-review": <SimulationPage navigate={navigate} reviewFromHistory />,
    "session-artifacts-review": <SessionArtifactsReviewPage navigate={navigate} />,
    analysis: <AnalysisHubPage navigate={navigate} />,
    artifacts: <ArtifactsPage navigate={navigate} />,
    docs: <DocsWorkspacePage navigate={navigate} />,
    assessment: <AssessmentPage navigate={navigate} />,
    progress: <ProgressPage navigate={navigate} />,
    "simulation-history": <SimulationHistoryPage navigate={navigate} />,
    payment: <PaymentPage navigate={navigate} />,
    // Deep-link cũ #/cart → vẫn mở giỏ (nhúng cùng CartPage)
    cart: <CartPage navigate={navigate} />,
    booking: <BookingPage navigate={navigate} />,
    instructor: <InstructorPage />,
    admin: <AdminPage />,
    expert: <ExpertPage />,
  };
  return (
    <PageTransition route={route}>
      <MainLayout route={route} navigate={navigate}>{screens[route]}</MainLayout>
    </PageTransition>
  );
}
