import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Download, ExternalLink, Monitor, ShieldCheck, X } from "lucide-react";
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
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-navy-deep/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-download-title"
      onClick={onClose}
    >
      <div
        className="relative my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate/15 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-navy-deep px-6 py-5 text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại tải ứng dụng"
            className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/10 text-brass ring-1 ring-white/15">
              <Monitor size={22} />
            </span>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brass/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brass">
                Phiên bản v{DESKTOP_APP_VERSION} · Windows 64-bit
              </span>
              <h3
                id="desktop-download-title"
                className="mt-1 font-display text-xl font-extrabold tracking-tight text-white"
              >
                Tải ứng dụng BA-VES Desktop
              </h3>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-mist/85">
            Trải nghiệm không gian mô phỏng BA độc lập trên máy tính Windows — mở nhanh, giao diện tập trung và kết nối trực tiếp tới hệ thống BA-VES.
          </p>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-slate/15 bg-offwhite/70 p-3 text-center">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate">Hệ điều hành</p>
              <p className="mt-0.5 text-xs font-bold text-navy">Windows 10 / 11</p>
            </div>
            <div className="border-x border-slate/15">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate">Kiến trúc</p>
              <p className="mt-0.5 text-xs font-bold text-navy">64-bit (x64)</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate">Định dạng</p>
              <p className="mt-0.5 text-xs font-bold text-navy">Bộ cài .exe</p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <a
              href={DESKTOP_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-navy-deep"
            >
              <Download size={17} className="text-brass" />
              <span>Tải xuống {DESKTOP_INSTALLER_FILENAME}</span>
            </a>

            <a
              href={DESKTOP_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate/20 bg-white px-4 py-2.5 text-xs font-bold text-navy transition hover:bg-offwhite"
            >
              <ExternalLink size={14} className="text-slate" />
              <span>Xem tất cả bản phát hành trên GitHub Releases</span>
            </a>
          </div>

          <div className="space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-navy">
            <p className="flex items-center gap-1.5 font-bold text-amber-900">
              <ShieldCheck size={15} className="shrink-0 text-amber-700" />
              Hướng dẫn cài đặt nhanh
            </p>
            <ul className="space-y-1.5 text-[11.5px] leading-relaxed text-slate-700">
              <li className="flex items-start gap-2">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>
                  Mở file <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">{DESKTOP_INSTALLER_FILENAME}</code> vừa tải và làm theo trình cài đặt.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>
                  Nếu Windows Defender SmartScreen hiện cảnh báo (ứng dụng đồ án chưa ký chứng chỉ thương mại), chọn <strong>More info</strong> → <strong>Run anyway</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>Mở shortcut <strong>BA-VES Desktop</strong> ngoài màn hình Desktop và đăng nhập bằng tài khoản của bạn.</span>
              </li>
            </ul>
          </div>

          <div className="flex items-center justify-between border-t border-slate/10 pt-3">
            <span className="text-xs text-slate">Không dùng Windows hoặc muốn thử nhanh?</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate("login");
              }}
              className="text-xs font-bold text-navy hover:text-brass transition-colors cursor-pointer"
            >
              Dùng ngay trên trình duyệt →
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
