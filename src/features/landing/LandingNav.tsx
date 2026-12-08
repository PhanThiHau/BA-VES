import { useState } from "react";
import { ArrowRight, ChevronDown, Download } from "lucide-react";
import type { RouteKey } from "../../types/models";
import { navItems } from "./data";
import { scrollToSection } from "./primitives";
import { useScrolledPast } from "./hooks";
import {
  ROLE_ENTRY_OPTIONS,
  RoleEntryDropdown,
  handleRoleEntrySelection,
} from "./RoleEntryDropdown";

interface LandingNavProps {
  navigate: (route: RouteKey) => void;
  onOpenDownload?: () => void;
}

export function LandingNav({ navigate, onOpenDownload }: LandingNavProps) {
  const scrolled = useScrolledPast(24);
  const [open, setOpen] = useState(false);
  const [mobileRolesOpen, setMobileRolesOpen] = useState(false);

  const go = (route: RouteKey) => {
    setOpen(false);
    setMobileRolesOpen(false);
    navigate(route);
  };

  const linkClass = (muted: boolean) =>
    `text-sm font-semibold tracking-tight transition-colors ${muted ? "hover:text-white max-lg:text-navy" : "hover:text-navy max-lg:text-navy"} ${scrolled ? "text-slate max-lg:text-navy lg:hover:text-navy" : "text-white/80 lg:hover:text-white"
    }`;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled ? "border-b border-slate/10 bg-white/95 backdrop-blur-md" : "border-b border-transparent bg-transparent"
        }`}
    >
      <div className="mx-auto flex h-18 max-w-[1360px] items-center justify-between px-6 py-4 lg:px-10">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="group flex items-center gap-3 text-left"
          aria-label="BA-VES, back to top"
        >
          <span
            className={`grid h-10 w-10 place-items-center rounded-xl text-center font-display text-lg font-extrabold leading-none transition-colors ${scrolled ? "bg-navy text-white" : "bg-white text-navy"
              }`}
            aria-hidden="true"
          >
            B
          </span>
          <span className="hidden sm:block">
            <span className={`block font-display text-lg font-extrabold tracking-tight ${scrolled ? "text-navy" : "text-white"}`}>
              BA-VES
            </span>
            <span className={`block text-[10px] font-semibold uppercase tracking-[0.16em] ${scrolled ? "text-slate" : "text-mist/80"}`}>
              Mô phỏng BA Đa tác tử AI
            </span>
          </span>
        </button>

        <nav className="hidden items-center gap-5 xl:gap-7 lg:flex" aria-label="Landing page sections">
          {navItems.map((item) => (
            <button
              key={item.section}
              type="button"
              onClick={() => scrollToSection(item.section)}
              className={`${linkClass(true)} whitespace-nowrap cursor-pointer`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="hidden items-center gap-2 xl:gap-3 lg:flex">
          {onOpenDownload && (
            <button
              type="button"
              onClick={onOpenDownload}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${scrolled
                ? "text-navy hover:bg-slate-100"
                : "text-white/90 hover:bg-white/10 hover:text-white"
                }`}
            >
              <Download size={15} />
              Tải ứng dụng
            </button>
          )}
          <button
            type="button"
            onClick={() => go("payment")}
            className={`whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${scrolled
              ? "text-navy hover:text-brass"
              : "text-white/90 hover:text-white"
              }`}
          >
            Gói cước & Credits
          </button>
          <RoleEntryDropdown navigate={navigate} scrolled={scrolled} />
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Toggle menu"
          className={`flex h-10 w-10 items-center justify-center lg:hidden ${scrolled ? "text-navy" : "text-white"
            }`}
        >
          <span className="relative block h-3.5 w-6">
            <span className={`absolute left-0 top-0 h-0.5 w-6 bg-current transition-all duration-300 ${open ? "top-1.5 rotate-45" : ""}`} />
            <span className={`absolute left-0 top-1.5 h-0.5 w-6 bg-current transition-opacity duration-300 ${open ? "opacity-0" : ""}`} />
            <span className={`absolute left-0 top-3 h-0.5 w-6 bg-current transition-all duration-300 ${open ? "top-1.5 -rotate-45" : ""}`} />
          </span>
        </button>
      </div>

      <div
        className={`overflow-hidden bg-white transition-[max-height] duration-300 lg:hidden ${open ? "max-h-[36rem] border-b border-slate/10" : "max-h-0"
          }`}
      >
        <nav className="space-y-1 px-6 py-5" aria-label="Mobile navigation">
          {navItems.map((item) => (
            <button
              key={item.section}
              type="button"
              onClick={() => {
                setOpen(false);
                scrollToSection(item.section);
              }}
              className="block w-full rounded-lg px-3 py-2.5 text-left text-base font-semibold text-navy"
            >
              {item.label}
            </button>
          ))}
          <div className="mt-3 flex flex-col gap-2 border-t border-slate/10 pt-4">
            {onOpenDownload && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenDownload();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-navy/20 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-navy hover:bg-slate-100"
              >
                <Download size={15} />
                Tải ứng dụng
              </button>
            )}
            <button
              type="button"
              onClick={() => go("payment")}
              className="w-full rounded-full border border-brass/40 bg-brass/10 px-5 py-2.5 text-sm font-semibold text-navy"
            >
              Gói cước & Credits
            </button>
            <button
              type="button"
              onClick={() => setMobileRolesOpen((prev) => !prev)}
              aria-expanded={mobileRolesOpen}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white"
            >
              <span>Đăng nhập</span>
              <ChevronDown
                size={15}
                className={`transition-transform duration-200 ${mobileRolesOpen ? "rotate-180" : ""}`}
              />
            </button>
            <div
              className={`overflow-hidden transition-all duration-200 ${
                mobileRolesOpen ? "max-h-80 opacity-100" : "max-h-0 opacity-0"
              }`}
            >
              <div className="mt-1 rounded-xl border border-slate/15 bg-slate-50/70 p-2.5">
                <p className="px-1.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate">
                  Chọn vai trò truy cập
                </p>
                <div className="space-y-1.5">
                  {ROLE_ENTRY_OPTIONS.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      tabIndex={mobileRolesOpen ? 0 : -1}
                      onClick={() =>
                        handleRoleEntrySelection(option.key, navigate, () => {
                          setOpen(false);
                          setMobileRolesOpen(false);
                        })
                      }
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                        option.tone === "student"
                          ? "bg-amber-50 text-navy border border-amber-200"
                          : "bg-white text-navy border border-slate/15 hover:bg-mist/40"
                      }`}
                    >
                      <span>{option.label}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brass">
                        {option.tone === "student" ? "Tải Desktop" : "Đăng nhập"}
                        <ArrowRight size={12} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </nav>
      </div>
    </header>
  );
}