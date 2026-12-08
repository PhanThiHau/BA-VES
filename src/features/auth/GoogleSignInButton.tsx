import { useEffect, useRef, useState } from "react";
import { useApp } from "../../contexts/AppContext";
import { API_BASE_URL } from "../../services/apiClient";
import { authService } from "../../services/authService";
import type { RouteKey } from "../../types/models";
import { homeRouteForRoles, resolveAppRole } from "../../utils/roles";

type GoogleCredentialResponse = { credential?: string };

type GoogleAccountsId = {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleAccountsId } };
    electronAPI?: {
      isElectron?: boolean;
      signInWithGoogle?: (clientId: string, clientSecret?: string) => Promise<string>;
    };
  }
}

let gisPromise: Promise<void> | null = null;

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisPromise) return gisPromise;
  gisPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-baves-gsi="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Không tải được Google.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.bavesGsi = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Không tải được Google."));
    document.head.appendChild(script);
  });
  return gisPromise;
}

export function GoogleSignInButton({
  navigate,
  onError,
}: {
  navigate: (route: RouteKey) => void;
  onError: (message: string, desktopRequired?: boolean) => void;
}) {
  const { setRole, setSelectedDomainId, setUser } = useApp();
  const hostRef = useRef<HTMLDivElement>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const isElectron = Boolean(window.electronAPI?.isElectron);
  const [clientId, setClientId] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState("");
  const [busy, setBusy] = useState(false);

  const showError = (message?: string) => {
    const text = (message || "Không đăng nhập được bằng Gmail.").replace(
      /^Error invoking remote method 'auth:google': Error:\s*/i,
      ""
    );
    onErrorRef.current(text);
  };

  useEffect(() => {
    let cancelled = false;
    const envWeb = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || "";
    const envDesktop = (import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_ID as string | undefined)?.trim() || "";
    fetch(`${API_BASE_URL}/api/auth/google`)
      .then((response) => (response.ok ? response.json() : {}))
      .then((data: { clientId?: string; desktopClientId?: string; desktopClientSecret?: string }) => {
        if (cancelled) return;
        const webId = envWeb || (data.clientId || "").trim();
        const desktopId = envDesktop || (data.desktopClientId || "").trim();
        setClientSecret((data.desktopClientSecret || "").trim());
        setClientId(isElectron ? desktopId || webId : webId);
      })
      .catch(() => {
        if (!cancelled) setClientId(isElectron ? envDesktop || envWeb : envWeb);
      });
    return () => {
      cancelled = true;
    };
  }, [isElectron]);

  const finishWithToken = (idToken: string) => {
    setBusy(true);
    authService
      .loginWithGoogle(idToken)
      .then(async (res) => {
        const appRole = resolveAppRole(res.user.roles);
        if (!isElectron && appRole === "learner") {
          await authService.logout();
          setUser(null);
          onErrorRef.current(
            "Tài khoản Sinh viên / Học viên chỉ được phép đăng nhập trên ứng dụng BA-VES Desktop để bảo mật API Key. Cổng Web chỉ dành cho Giảng viên, Chuyên gia BA và Quản trị viên.",
            true
          );
          return;
        }
        setUser(res.user);
        setRole(appRole);
        if (appRole === "learner") setSelectedDomainId("all");
        navigate(homeRouteForRoles(res.user.roles));
      })
      .catch((err: { message?: string }) => {
        showError(err.message);
      })
      .finally(() => setBusy(false));
  };

  const signInFromDesktop = () => {
    const signIn = window.electronAPI?.signInWithGoogle;
    if (!clientId || !signIn) {
      onErrorRef.current("Chưa cấu hình Google Client ID cho ứng dụng desktop.");
      return;
    }
    setBusy(true);
    signIn(clientId, clientSecret)
      .then((idToken) => {
        setBusy(false);
        if (!idToken) {
          onErrorRef.current("Google không trả về phiên đăng nhập.");
          return;
        }
        finishWithToken(idToken);
      })
      .catch((err: { message?: string }) => {
        setBusy(false);
        showError(err.message);
      });
  };

  useEffect(() => {
    if (isElectron || !clientId || !hostRef.current) return;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        const googleId = window.google?.accounts?.id;
        const host = hostRef.current;
        if (cancelled || !googleId || !host) return;
        host.replaceChildren();
        googleId.initialize({
          client_id: clientId,
          callback: (response) => {
            const idToken = response.credential;
            if (!idToken) {
              onErrorRef.current("Google không trả về phiên đăng nhập.");
              return;
            }
            finishWithToken(idToken);
          },
        });
        googleId.renderButton(host, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "signin_with",
          shape: "pill",
          logo_alignment: "left",
          width: Math.max(280, Math.floor(host.clientWidth || 320)),
          locale: "vi",
        });
      })
      .catch((err: { message?: string }) => onErrorRef.current(err.message || "Không tải được Google."));
    return () => {
      cancelled = true;
    };
  }, [clientId, isElectron, navigate, setRole, setSelectedDomainId, setUser]);

  if (!clientId) return null;

  return (
    <div className="mt-4">
      <div className="mb-3 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate">
        <span className="h-px flex-1 bg-slate/20" />
        hoặc
        <span className="h-px flex-1 bg-slate/20" />
      </div>
      {isElectron ? (
        <button
          type="button"
          disabled={busy}
          onClick={signInFromDesktop}
          className="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate/30 bg-white px-4 text-sm font-bold text-navy shadow-sm transition hover:border-navy/40 disabled:opacity-60"
        >
          {busy ? "Đang mở trình duyệt..." : "Đăng nhập bằng Gmail"}
        </button>
      ) : (
        <div ref={hostRef} className={`flex min-h-11 justify-center ${busy ? "pointer-events-none opacity-60" : ""}`} />
      )}
    </div>
  );
}
