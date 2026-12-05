"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getCurrentRoute,
  isHashRoutingMode,
  NAVIGATE_EVENT,
  navigateToPath,
  normalizeCleanPath,
  ROUTES,
} from "../constants/routes";
import type { RouteKey } from "../types/models";

export function useHashRoute() {
  const [route, setRoute] = useState<RouteKey>(() => getCurrentRoute());

  useEffect(() => {
    const sync = () => setRoute(getCurrentRoute());

    if (isHashRoutingMode()) {
      if (!window.location.hash) {
        window.location.hash = "#/";
      } else {
        sync();
      }
    } else {
      // Nếu mở link cũ có dạng /#/login hoặc /#/ → tự chuyển gọn về /login hoặc /
      if (window.location.hash.startsWith("#/")) {
        const cleanPath = normalizeCleanPath(window.location.hash);
        window.history.replaceState(null, "", cleanPath);
      }
      sync();
    }

    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    window.addEventListener(NAVIGATE_EVENT, sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener(NAVIGATE_EVENT, sync);
    };
  }, []);

  const navigate = useCallback((next: RouteKey) => {
    const targetPath = ROUTES[next] ?? `/${next}`;
    navigateToPath(targetPath);
    setRoute(next);
  }, []);

  return { route, navigate };
}
