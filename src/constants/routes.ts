import type { RouteKey } from "../types/models";

export const NAVIGATE_EVENT = "baves:navigate";

export const ROUTES: Record<RouteKey, string> = {
  landing: "/",
  download: "/download",
  login: "/login",
  register: "/register",
  dashboard: "/learner",
  applications: "/learner/applications",
  scenarios: "/learner/scenarios",
  "scenario-detail": "/learner/scenario-detail",
  cohorts: "/learner/cohorts",
  planning: "/learner/planning",
  simulation: "/learner/simulation",
  "simulation-review": "/learner/simulation-review",
  "session-artifacts-review": "/learner/session-artifacts-review",
  analysis: "/learner/analysis",
  artifacts: "/learner/artifacts",
  docs: "/learner/docs",
  assessment: "/learner/assessment",
  progress: "/learner/progress",
  "simulation-history": "/learner/simulation-history",
  payment: "/learner/payment",
  cart: "/learner/cart",
  booking: "/learner/booking",
  instructor: "/instructor",
  admin: "/admin",
  expert: "/expert",
};

/** Chỉ dùng hash routing (#/) khi chạy bản Desktop Electron (file://). */
export function isHashRoutingMode(): boolean {
  return typeof window !== "undefined" && window.location.protocol === "file:";
}

export function normalizeCleanPath(input: string): string {
  const trimmed = (input || "").trim().replace(/^#/, "");
  if (!trimmed || trimmed === "/") return "/";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

export function routeFromHash(input: string): RouteKey {
  if (!input || input === "#" || input === "#/" || input === "/") return "landing";
  // Hỗ trợ cả /learner/payment?tab=cart, /payment?tab=cart (legacy) và #/learner/...
  const raw = input.replace(/^#?\/?/, "").split("?")[0].trim().replace(/\/+$/, "").toLowerCase();
  if (!raw || raw === "undefined") return "landing";
  if (raw === "learner" || raw === "learner/dashboard" || raw === "dashboard") return "dashboard";

  const withoutLearner = raw.startsWith("learner/") ? raw.slice("learner/".length) : raw;
  const normalized = withoutLearner.split("/")[0].trim();
  if (!normalized) return "dashboard";

  const known = Object.keys(ROUTES) as RouteKey[];
  const byKey = known.find((k) => k.toLowerCase() === normalized);
  if (byKey) return byKey;

  const match = (Object.entries(ROUTES) as [RouteKey, string][]).find(([key, value]) => {
    const valClean = value.replace(/^#?\/?/, "").toLowerCase();
    const valTail = valClean.startsWith("learner/") ? valClean.slice("learner/".length) : valClean;
    return valClean === raw || valTail === normalized || key.toLowerCase() === normalized;
  });
  return match?.[0] ?? "landing";
}

export function getCurrentRoute(): RouteKey {
  if (typeof window === "undefined") return "landing";
  if (isHashRoutingMode()) {
    return routeFromHash(window.location.hash);
  }
  if (window.location.hash.startsWith("#/")) {
    return routeFromHash(window.location.hash);
  }
  return routeFromHash(window.location.pathname);
}

/** Điều hướng dùng chung (History API trên web, fallback #/ trên Electron file://). */
export function navigateToPath(path: string, options?: { replace?: boolean }): void {
  if (typeof window === "undefined") return;
  const cleanPath = normalizeCleanPath(path);

  if (isHashRoutingMode()) {
    const targetHash = `#${cleanPath}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    return;
  }

  const currentUrl = `${window.location.pathname}${window.location.search}`;
  if (currentUrl !== cleanPath || window.location.hash) {
    if (options?.replace) {
      window.history.replaceState(null, "", cleanPath);
    } else {
      window.history.pushState(null, "", cleanPath);
    }
  }
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

export type PortalRole = "admin" | "expert" | "instructor";

const PORTAL_TAB_SLUGS: Record<PortalRole, Record<string, string>> = {
  admin: {
    overview: "",
    authoring: "scenarios",
    templates: "templates",
    users: "users",
    domains: "domains",
    babok: "babok",
    payments: "payments",
  },
  expert: {
    overview: "",
    approvals: "approvals",
    reviews: "reviews",
    bookings: "bookings",
    rubrics: "rubrics",
  },
  instructor: {
    overview: "",
    authoring: "scenarios",
    templates: "templates",
    cohorts: "cohorts",
    analytics: "analytics",
  },
};

const PORTAL_SLUG_TO_TAB: Record<PortalRole, Record<string, string>> = {
  admin: {
    overview: "overview",
    scenarios: "authoring",
    authoring: "authoring",
    templates: "templates",
    users: "users",
    domains: "domains",
    babok: "babok",
    payments: "payments",
    audit: "payments",
  },
  expert: {
    overview: "overview",
    approvals: "approvals",
    reviews: "reviews",
    bookings: "bookings",
    rubrics: "rubrics",
  },
  instructor: {
    overview: "overview",
    scenarios: "authoring",
    authoring: "authoring",
    templates: "templates",
    cohorts: "cohorts",
    review: "cohorts",
    analytics: "analytics",
  },
};

/** Chuyển tab nội bộ của từng portal thành đường dẫn sạch dạng /admin/scenarios, /expert/bookings, ... */
export function portalTabPath(portal: PortalRole, tab?: string | null): string {
  const mappedTab = tab ? PORTAL_SLUG_TO_TAB[portal][tab.toLowerCase()] ?? "overview" : "overview";
  const slug = PORTAL_TAB_SLUGS[portal][mappedTab] ?? "";
  return slug ? `/${portal}/${slug}` : `/${portal}`;
}

/** Đọc tab hiện tại của Admin / Expert / Instructor từ path (/admin/scenarios) hoặc query cũ (?tab=authoring). */
export function getPortalTabFromLocation(portal: PortalRole): string {
  if (typeof window === "undefined") return "overview";

  const rawPath = isHashRoutingMode()
    ? (window.location.hash || "").replace(/^#/, "").split("?")[0]
    : window.location.hash.startsWith("#/")
      ? window.location.hash.replace(/^#/, "").split("?")[0]
      : window.location.pathname;

  const segments = rawPath.replace(/^\/+|\/+$/g, "").toLowerCase().split("/").filter(Boolean);
  if (segments[0] === portal && segments[1]) {
    const bySlug = PORTAL_SLUG_TO_TAB[portal][segments[1]];
    if (bySlug) return bySlug;
  }

  const qTab = hashQueryParam("tab")?.trim().toLowerCase();
  if (qTab) {
    const byQuery = PORTAL_SLUG_TO_TAB[portal][qTab];
    if (byQuery) return byQuery;
  }

  return "overview";
}

/** Chuẩn hóa URL hiện tại (giữ nguyên sub-path hợp lệ của portal và nâng cấp URL cũ như /dashboard, /admin?tab=...). */
export function getCanonicalUrlForCurrentLocation(route: RouteKey): string | null {
  if (typeof window === "undefined") return null;

  if (route === "admin" || route === "expert" || route === "instructor") {
    const tab = getPortalTabFromLocation(route);
    const canonicalPath = portalTabPath(route, tab);
    const params = new URLSearchParams(window.location.search);
    params.delete("tab");
    const qs = params.toString();
    return qs ? `${canonicalPath}?${qs}` : canonicalPath;
  }

  const canonicalPath = ROUTES[route];
  if (!canonicalPath) return null;
  return `${canonicalPath}${window.location.search}`;
}

/** Đọc query param, ví dụ /learner/payment?tab=cart hoặc fallback #/learner/payment?tab=cart */
export function hashQueryParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  if (window.location.search) {
    const fromSearch = new URLSearchParams(window.location.search).get(name);
    if (fromSearch !== null) return fromSearch;
  }
  const hash = window.location.hash || "";
  const qIndex = hash.indexOf("?");
  if (qIndex < 0) return null;
  return new URLSearchParams(hash.slice(qIndex + 1)).get(name);
}
