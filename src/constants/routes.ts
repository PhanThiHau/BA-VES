import type { RouteKey } from "../types/models";

export const NAVIGATE_EVENT = "baves:navigate";

export const ROUTES: Record<RouteKey, string> = {
  landing: "/",
  login: "/login",
  register: "/register",
  "role-selection": "/select-role",
  dashboard: "/dashboard",
  applications: "/applications",
  scenarios: "/scenarios",
  "scenario-detail": "/scenario-detail",
  cohorts: "/cohorts",
  planning: "/planning",
  simulation: "/simulation",
  "simulation-review": "/simulation-review",
  "session-artifacts-review": "/session-artifacts-review",
  analysis: "/analysis",
  artifacts: "/artifacts",
  docs: "/docs",
  assessment: "/assessment",
  progress: "/progress",
  "simulation-history": "/simulation-history",
  payment: "/payment",
  cart: "/cart",
  booking: "/booking",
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
  // Hỗ trợ cả /payment?tab=cart và #/payment?tab=cart
  const raw = input.replace(/^#?\/?/, "").split("?")[0].trim();
  const normalized = raw.split("/")[0].toLowerCase().trim();
  if (!normalized || normalized === "undefined") return "landing";

  const known = Object.keys(ROUTES) as RouteKey[];
  const byKey = known.find((k) => k.toLowerCase() === normalized);
  if (byKey) return byKey;

  const match = (Object.entries(ROUTES) as [RouteKey, string][]).find(([key, value]) => {
    const valClean = value.replace(/^#?\/?/, "").toLowerCase();
    return valClean === normalized || key.toLowerCase() === normalized;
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

/** Đọc query param, ví dụ /payment?tab=cart hoặc fallback #/payment?tab=cart */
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
