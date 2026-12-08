import { useEffect } from "react";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { AppProvider } from "./contexts/AppContext";
import { AppRoutes } from "./routes/AppRoutes";
import { SystemToastHost } from "./components/ui/SystemToastHost";
import { SystemConfirmHost } from "./components/ui/SystemConfirmHost";
import { PrintPreviewHost } from "./components/ui/PrintPreviewHost";
import { RealtimeBridge } from "./components/RealtimeBridge";
import { AppErrorBoundary } from "./components/common/AppErrorBoundary";

export default function App() {
  useEffect(() => {
    // Chặn một số phím tắt trên production (tránh reload/in/lưu nhầm khi làm bài).
    // Không chặn chuột phải — giữ menu ngữ cảnh mặc định của trình duyệt.
    const handleKeyDown = (e: KeyboardEvent) => {
      if (import.meta.env.DEV) return;

      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (e.key === "F5") {
        e.preventDefault();
      }
      if (cmdOrCtrl && (e.key === "r" || e.key === "R")) {
        e.preventDefault();
      }
      if (cmdOrCtrl && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
      }
      if (cmdOrCtrl && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <Theme theme={neutralTheme} mode="light">
      <AppProvider>
        <RealtimeBridge />
        <AppErrorBoundary>
          <AppRoutes />
          <PrintPreviewHost />
        </AppErrorBoundary>
        <SystemToastHost />
        <SystemConfirmHost />
      </AppProvider>
    </Theme>
  );
}

