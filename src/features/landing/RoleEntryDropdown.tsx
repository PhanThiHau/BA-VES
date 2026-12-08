import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { RouteKey } from "../../types/models";

export type EntryRoleKey = "student" | "staff";

export interface RoleEntryOption {
  key: EntryRoleKey;
  label: string;
  tone: "student" | "staff";
}

export const ROLE_ENTRY_OPTIONS: RoleEntryOption[] = [
  {
    key: "student",
    label: "Sinh viên",
    tone: "student",
  },
  {
    key: "staff",
    label: "Giảng viên · Chuyên gia · Admin",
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
  navigate("login");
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
        aria-label="Chọn vai trò"
        aria-hidden={!open}
        className={`absolute right-0 top-full z-50 mt-2 w-[264px] origin-top overflow-hidden rounded-2xl border border-slate/15 bg-white text-left text-navy shadow-[0_20px_44px_-14px_rgba(16,42,67,0.28)] ring-1 ring-navy/5 transition-all duration-200 ease-out ${
          open
            ? "pointer-events-auto max-h-48 translate-y-0 scale-y-100 opacity-100"
            : "pointer-events-none max-h-0 -translate-y-1 scale-y-95 opacity-0 border-transparent shadow-none ring-0"
        }`}
      >
        <div className="p-1.5">
          <p className="px-3 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate">
            Chọn vai trò
          </p>

          <div className="space-y-0.5">
            {ROLE_ENTRY_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                role="menuitem"
                tabIndex={open ? 0 : -1}
                onClick={() =>
                  handleRoleEntrySelection(option.key, navigate, () => setOpen(false))
                }
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-navy transition-colors hover:bg-mist/60 cursor-pointer"
              >
                <span>{option.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
