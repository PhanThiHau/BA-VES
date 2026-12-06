import type { RouteKey } from "../../types/models";
import { navItems } from "./data";
import { scrollToSection } from "./primitives";

interface FooterSectionProps {
  navigate: (route: RouteKey) => void;
  onOpenDownload?: () => void;
}

const accessLinks = [
  { label: "Đăng ký tài khoản", route: "register" as const },
  { label: "Đăng nhập", route: "login" as const },
  { label: "Tất cả kịch bản", route: "scenarios" as const },
  { label: "Gói cước & Bản quyền", route: "payment" as const },
  { label: "Lịch hẹn Chuyên gia", route: "booking" as const },
];

export function FooterSection({ navigate, onOpenDownload }: FooterSectionProps) {
  return (
    <footer className="border-t border-slate/10 bg-white">
      <div className="mx-auto max-w-[1240px] px-6 py-16 lg:px-10">
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <p className="font-display text-2xl font-extrabold tracking-tight text-navy">
              BA-VES
            </p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate">
              AI-Powered Multi-Domain BA Simulation
            </p>
            <p className="mt-4 max-w-sm text-xs leading-relaxed text-slate">
              Mô phỏng doanh nghiệp ảo đa tác tử cho đào tạo Business Analysis theo chuẩn BABOK®.
            </p>
          </div>

          <nav aria-label="Explore">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate">Khám phá</p>
            <ul className="mt-4 space-y-2.5">
              {navItems.map((item) => (
                <li key={item.section}>
                  <button
                    type="button"
                    onClick={() => scrollToSection(item.section)}
                    className="text-sm font-medium text-slate transition-colors hover:text-navy"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Access">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate">Truy cập</p>
            <ul className="mt-4 space-y-2.5">
              {accessLinks.map((link) => (
                <li key={link.label}>
                  <button
                    type="button"
                    onClick={() => navigate(link.route)}
                    className="text-sm font-medium text-slate transition-colors hover:text-navy cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
              {onOpenDownload && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenDownload}
                    className="text-sm font-semibold text-navy transition-colors hover:text-brass cursor-pointer"
                  >
                    Tải BA-VES Desktop (Windows)
                  </button>
                </li>
              )}
            </ul>
          </nav>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-slate/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate">
            © 2026 BA-VES. All rights reserved.
          </p>
          <p className="text-xs text-slate/70">
            Nền tảng đào tạo Business Analysis ứng dụng AI Đa tác tử & Chuẩn BABOK®.
          </p>
        </div>
      </div>
    </footer>
  );
}