import { useEffect, type ReactNode } from "react";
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
  const { user, isLoadingUser, setRole, setActiveDocTarget } = useApp();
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
  const isForbiddenRole = Boolean(!isPublic && user && !isRoleAllowedForRoute(route, user.roles));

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
