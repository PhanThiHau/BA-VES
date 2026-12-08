import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Download,
  GraduationCap,
  KeyRound,
  Presentation,
  ShieldCheck,
} from "lucide-react";
import { navigateToPath } from "../../constants/routes";
import type { RouteKey } from "../../types/models";

export type EntryRoleKey = "student" | "instructor" | "expert" | "admin";

export interface RoleEntryOption {
  key: EntryRoleKey;
  label: string;
  description: string;
  badge: string;
  tone: "student" | "staff";
}

export const ROLE_ENTRY_OPTIONS: RoleEntryOption[] = [
  {
    key: "student",
    label: "Sinh viên / Học viên",
    description: "Tải BA-VES Desktop để đăng ký & thực hành (bảo mật API Key)",
    badge: "Desktop App",
    tone: "student",
  },
  {
    key: "instructor",
    label: "Giảng viên",
    description: "Soạn kịch bản, quản lý lớp học · Tài khoản do Admin cấp",
    badge: "Web Portal",
    tone: "staff",
  },
  {
    key: "expert",
    label: "Chuyên gia BA",
    description: "Thẩm định kịch bản, chấm bài & cố vấn 1-on-1",
    badge: "Web Portal",
    tone: "staff",
  },
  {
    key: "admin",
    label: "Quản trị viên (Admin)",
    description: "Quản trị hệ thống, cấu hình & cấp tài khoản",
    badge: "Web Portal",
    tone: "staff",
  },
];

export function handleRoleEntrySelection(
  roleKey: EntryRoleKey,
  navigate: (route: RouteKey) => void,
  onAfterSelect?: () => void
) {
  onAfterSelect?.();
  if (roleKey === "student") {
    navigate("download");
    return;
  }
  // navigateToPath tự phát sự kiện NAVIGATE_EVENT để useHashRoute chuyển sang route "login" mà vẫn giữ nguyên ?role=
  navigateToPath(`/login?role=${roleKey}`);
}

function RoleIcon({ roleKey }: { roleKey: EntryRoleKey }) {
  if (roleKey === "student") return <GraduationCap size={17} />;
  if (roleKey === "instructor") return <Presentation size={17} />;
  if (roleKey === "expert") return <ShieldCheck size={17} />;
  return <KeyRound size={16} />;
}

interface RoleEntryDropdownProps {
  navigate: (route: RouteKey) => void;
  scrolled: boolean;
  label?: string;
}

export function RoleEntryDropdown({
  navigate,
  scrolled,
  label = "Đăng nhập",
}: RoleEntryDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
          scrolled
            ? "bg-navy text-white shadow-sm hover:bg-navy-deep"
            : "bg-white text-navy shadow-sm hover:bg-offwhite"
        }`}
      >
        <span>{label}</span>
        <ChevronDown
          size={15}
          className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      <div
        role="menu"
        aria-label="Chọn vai trò truy cập"
        aria-hidden={!open}
        className={`absolute right-0 top-full z-50 mt-2.5 w-[330px] origin-top overflow-hidden rounded-2xl border border-slate/15 bg-white text-left text-navy shadow-[0_22px_50px_-14px_rgba(16,42,67,0.32)] ring-1 ring-navy/5 transition-all duration-200 ease-out ${
          open
            ? "pointer-events-auto max-h-[420px] translate-y-0 scale-y-100 opacity-100"
            : "pointer-events-none max-h-0 -translate-y-1 scale-y-95 opacity-0 border-transparent shadow-none ring-0"
        }`}
      >
        <div className="max-h-[400px] overflow-y-auto p-2">
          <div className="px-3 pb-2 pt-1.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate">
              Chọn vai trò truy cập
            </p>
          </div>

          <div className="space-y-1">
            {ROLE_ENTRY_OPTIONS.map((option) => {
              const isStudent = option.tone === "student";
              return (
                <button
                  key={option.key}
                  type="button"
                  role="menuitem"
                  tabIndex={open ? 0 : -1}
                  onClick={() =>
                    handleRoleEntrySelection(option.key, navigate, () => setOpen(false))
                  }
                  className={`group flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    isStudent
                      ? "border border-amber-200/80 bg-amber-50/70 hover:bg-amber-100/70"
                      : "hover:bg-mist/50"
                  }`}
                >
                  <span
                    className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors ${
                      isStudent
                        ? "bg-amber-500/15 text-amber-800 group-hover:bg-amber-500/25"
                        : "bg-navy/10 text-navy group-hover:bg-navy group-hover:text-white"
                    }`}
                  >
                    <RoleIcon roleKey={option.key} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-navy">{option.label}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isStudent
                            ? "bg-navy text-white"
                            : "bg-slate/10 text-slate group-hover:bg-navy/10 group-hover:text-navy"
                        }`}
                      >
                        {isStudent ? (
                          <>
                            <Download size={10} />
                            Tải app
                          </>
                        ) : (
                          <>
                            Đăng nhập
                            <ArrowRight size={10} />
                          </>
                        )}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-4 text-slate">{option.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
