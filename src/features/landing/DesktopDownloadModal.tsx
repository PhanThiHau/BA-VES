import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Download, ExternalLink, Monitor, X } from "lucide-react";
import {
  DESKTOP_APP_VERSION,
  DESKTOP_DOWNLOAD_URL,
  DESKTOP_INSTALLER_FILENAME,
  DESKTOP_RELEASES_URL,
} from "../../constants/desktopRelease";
import type { RouteKey } from "../../types/models";

interface DesktopDownloadModalProps {
  open: boolean;
  onClose: () => void;
  navigate: (route: RouteKey) => void;
}

export function DesktopDownloadModal({ open, onClose, navigate }: DesktopDownloadModalProps) {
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
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-download-title"
      onClick={onClose}
    >
      <div
        className="relative my-auto w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div className="flex items-center gap-3.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy text-white shadow-sm">
              <Monitor size={20} />
            </span>
            <div>
              <h3
                id="desktop-download-title"
                className="font-display text-lg font-extrabold tracking-tight text-navy"
              >
                BA-VES Desktop
              </h3>
              <p className="mt-0.5 text-xs text-slate">
                Phiên bản v{DESKTOP_APP_VERSION} · Windows 10 / 11 (64-bit)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại tải ứng dụng"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate transition hover:bg-slate-100 hover:text-navy cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <p className="text-sm leading-relaxed text-slate">
            Tải bộ cài dành cho máy tính Windows để thực hành mô phỏng BA trong cửa sổ ứng dụng độc lập, đồng bộ trực tiếp với tài khoản BA-VES của bạn.
          </p>

          <div className="flex flex-col gap-2.5">
            <a
              href={DESKTOP_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-navy-deep"
            >
              <Download size={16} />
              <span>Tải xuống cho Windows (.exe)</span>
            </a>

            <a
              href={DESKTOP_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-navy transition hover:bg-slate-50"
            >
              <ExternalLink size={14} className="text-slate" />
              <span>Xem trang phát hành GitHub Releases</span>
            </a>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs text-slate-700">
            <p className="font-bold text-navy">Hướng dẫn cài đặt nhanh</p>
            <ul className="space-y-1.5 text-[11.5px] leading-relaxed">
              <li className="flex items-start gap-2">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-navy/70" />
                <span>
                  Mở file <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-navy border border-slate-200">{DESKTOP_INSTALLER_FILENAME}</code> vừa tải về.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-navy/70" />
                <span>
                  Nếu Windows SmartScreen hỏi xác nhận, chọn <strong>More info</strong> → <strong>Run anyway</strong> để tiếp tục cài đặt.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-navy/70" />
                <span>Mở biểu tượng <strong>BA-VES Desktop</strong> ngoài màn hình Desktop và đăng nhập.</span>
              </li>
            </ul>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-xs text-slate">Muốn trải nghiệm nhanh trên web?</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate("login");
              }}
              className="text-xs font-bold text-navy transition-colors hover:underline cursor-pointer"
            >
              Đăng nhập trình duyệt →
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
