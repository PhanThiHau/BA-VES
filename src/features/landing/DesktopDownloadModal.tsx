import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ArrowDownToLine, Monitor, X } from "lucide-react";
import {
  DESKTOP_APP_VERSION,
  DESKTOP_DOWNLOAD_URL,
  DESKTOP_INSTALLER_FILENAME,
} from "../../constants/desktopRelease";

interface DesktopDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

export function DesktopDownloadModal({ open, onClose }: DesktopDownloadModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-download-title"
      onClick={onClose}
    >
      <div
        className="relative my-auto w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy text-white shadow-sm">
              <Monitor size={18} />
            </span>
            <div>
              <h3
                id="desktop-download-title"
                className="font-display text-base font-extrabold tracking-tight text-navy"
              >
                BA-VES Desktop
              </h3>
              <p className="text-xs text-slate">
                Windows 64-bit · v{DESKTOP_APP_VERSION}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate transition hover:bg-slate-100 hover:text-navy cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <a
          href={DESKTOP_DOWNLOAD_URL}
          download={DESKTOP_INSTALLER_FILENAME}
          onClick={onClose}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-navy-deep"
        >
          <ArrowDownToLine size={17} />
          <span>Tải xuống cho Windows (.exe)</span>
        </a>
      </div>
    </div>,
    document.body
  );
}
