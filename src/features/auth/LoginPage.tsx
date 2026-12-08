import { ArrowRight, Download, Eye, EyeOff, LockKeyhole, Monitor, ShieldCheck, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { isRunningInElectron } from "../../constants/desktopRelease";
import { hashQueryParam } from "../../constants/routes";
import { useApp } from "../../contexts/AppContext";
import { authService } from "../../services/authService";
import type { RouteKey } from "../../types/models";
import { classNames } from "../../utils/format";
import { homeRouteForRoles, resolveAppRole } from "../../utils/roles";
import { AuthLayout } from "./AuthLayout";
import { GoogleSignInButton } from "./GoogleSignInButton";

type WebPortalRoleKey = "instructor" | "expert" | "admin";

const WEB_PORTAL_ROLES: { key: WebPortalRoleKey; label: string; subtitle: string }[] = [
  {
    key: "instructor",
    label: "Giảng viên",
    subtitle: "Cổng Giảng viên — soạn kịch bản, quản lý lớp & theo dõi năng lực",
  },
  {
    key: "expert",
    label: "Chuyên gia BA",
    subtitle: "Cổng Chuyên gia BA — thẩm định kịch bản, chấm bài & cố vấn 1-on-1",
  },
  {
    key: "admin",
    label: "Quản trị viên",
    subtitle: "Cổng Quản trị viên — quản lý hệ thống & cấp tài khoản",
  },
];

function readInitialWebRole(): WebPortalRoleKey | null {
  const raw = hashQueryParam("role")?.trim().toLowerCase();
  if (raw === "instructor" || raw === "expert" || raw === "admin") return raw;
  return null;
}

export function LoginPage({ navigate }: { navigate: (route: RouteKey) => void }) {
  const inElectron = isRunningInElectron();
  const { setRole, setSelectedDomainId, setUser } = useApp();
  const [selectedWebRole, setSelectedWebRole] = useState<WebPortalRoleKey | null>(() =>
    readInitialWebRole()
  );
  const [accountName, setAccountName] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ accountName?: string; password?: string }>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [desktopRequiredNotice, setDesktopRequiredNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setApiError(null);
    setDesktopRequiredNotice(false);
    const nextErrors: typeof errors = {};
    if (accountName.trim().length < 3) {
      nextErrors.accountName = "Vui lòng nhập tên tài khoản.";
    }
    if (password.length < 6) {
      nextErrors.password = "Mật khẩu phải chứa ít nhất 6 ký tự.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSubmitting(true);
    try {
      const res = await authService.login({
        userName: accountName.trim(),
        password,
      });

      // Role.Name từ API có thể là BAExpert / EXPERT / BAEXPERT — so khớp không phân biệt hoa thường
      const appRole = resolveAppRole(res.user.roles);

      // Trên Web chỉ cho phép 3 role: Instructor, Expert, Admin.
      // Sinh viên / Học viên bắt buộc dùng BA-VES Desktop App để bảo mật API Key.
      if (!inElectron && appRole === "learner") {
        await authService.logout();
        setUser(null);
        setDesktopRequiredNotice(true);
        setApiError(
          "Tài khoản Sinh viên / Học viên chỉ được phép đăng nhập trên ứng dụng BA-VES Desktop để bảo mật API Key. Cổng Web chỉ dành cho Giảng viên, Chuyên gia BA và Quản trị viên."
        );
        return;
      }

      setUser(res.user);
      setRole(appRole);
      if (appRole === "learner") setSelectedDomainId("all");
      navigate(homeRouteForRoles(res.user.roles));
    } catch (err: any) {
      setApiError(err.message || "Tên tài khoản hoặc mật khẩu không đúng.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout navigate={navigate} mode="login">
      {/* Concise Header */}
      <div>
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
          Đăng nhập
        </h2>
        <p className="mt-1 text-xs text-slate">
          {inElectron
            ? "Truy cập không gian thực hành mô phỏng doanh nghiệp trên BA-VES Desktop"
            : WEB_PORTAL_ROLES.find((r) => r.key === selectedWebRole)?.subtitle ||
              "Cổng Web dành cho Giảng viên, Chuyên gia BA & Quản trị viên"}
        </p>
        {!inElectron && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {WEB_PORTAL_ROLES.map((item) => {
              const active = selectedWebRole === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedWebRole(active ? null : item.key)}
                  className={classNames(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition-colors cursor-pointer",
                    active
                      ? "border-navy bg-navy text-white shadow-xs"
                      : "border-navy/15 bg-mist/40 text-navy hover:border-navy/40"
                  )}
                >
                  <ShieldCheck size={11} className={active ? "text-brass" : "text-brass"} />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {apiError && (
        <div
          className={classNames(
            "mt-4 rounded-xl border p-3 text-xs leading-5",
            desktopRequiredNotice
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-rose-200 bg-rose-50 text-rose-700"
          )}
        >
          <p>{apiError}</p>
          {desktopRequiredNotice && (
            <button
              type="button"
              onClick={() => navigate("download")}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-navy-deep cursor-pointer"
            >
              <Download size={13} />
              Tải ứng dụng BA-VES Desktop
            </button>
          )}
        </div>
      )}

      <form onSubmit={submit} className="mt-4 space-y-3.5" noValidate>
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-navy">
            Tên tài khoản
          </label>
          <div
            className={classNames(
              "group mt-1 flex min-h-11 items-center gap-2.5 rounded-xl border bg-white px-3 transition-all duration-200",
              errors.accountName
                ? "border-rose-400 ring-2 ring-rose-100"
                : "border-slate/20 hover:border-slate/40 focus-within:border-brass focus-within:ring-2 focus-within:ring-brass/20"
            )}
          >
            <UserRound size={16} className="shrink-0 text-slate group-focus-within:text-navy" />
            <input
              value={accountName}
              onChange={(event) => {
                setAccountName(event.target.value);
                setErrors((current) => ({ ...current, accountName: undefined }));
              }}
              className="w-full bg-transparent text-sm text-navy outline-none placeholder:text-slate/40"
              placeholder={inElectron ? "sv.nguyen" : "gv.nguyen"}
              autoComplete="username"
            />
          </div>
          {errors.accountName && (
            <span className="mt-1 block text-xs text-rose-600">{errors.accountName}</span>
          )}
          <p className="mt-1 text-[11px] text-slate">
            {inElectron
              ? "Dùng tên tài khoản đã đăng ký, hoặc đăng nhập bằng Gmail bên dưới."
              : "Dùng tên tài khoản do quản trị viên cấp."}
          </p>
        </div>

        {/* Password Field */}
        <div>
          <div className="flex items-center justify-between">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-navy">
              Mật khẩu
            </label>
            <button
              type="button"
              className="text-[11px] font-semibold text-brass hover:underline"
            >
              Quên mật khẩu?
            </button>
          </div>
          <div
            className={classNames(
              "group mt-1 flex min-h-11 items-center gap-2.5 rounded-xl border bg-white px-3 transition-all duration-200",
              errors.password
                ? "border-rose-400 ring-2 ring-rose-100"
                : "border-slate/20 hover:border-slate/40 focus-within:border-brass focus-within:ring-2 focus-within:ring-brass/20"
            )}
          >
            <LockKeyhole size={16} className="shrink-0 text-slate group-focus-within:text-navy" />
            <input
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
              }}
              type={showPassword ? "text" : "password"}
              className="w-full bg-transparent text-sm text-navy outline-none placeholder:text-slate/40"
              placeholder="Nhập mật khẩu"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-slate hover:text-navy"
              aria-label={showPassword ? "Ẩn" : "Hiện"}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password && (
            <span className="mt-1 block text-xs text-rose-600">{errors.password}</span>
          )}
        </div>

        {/* Helpers: Remember */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label className="flex items-center gap-2 text-xs text-slate cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate/30 accent-navy"
            />
            Ghi nhớ đăng nhập
          </label>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={submitting}
          className="group relative mt-2 flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-navy px-4 text-sm font-bold text-white shadow-md transition-all duration-300 hover:bg-navy-deep hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-75"
        >
          <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
          {submitting ? (
            "Đang đăng nhập..."
          ) : (
            <>
              Đăng nhập
              <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
            </>
          )}
        </button>
      </form>

      {inElectron && (
        <GoogleSignInButton
          navigate={navigate}
          onError={(message, desktopRequired) => {
            setDesktopRequiredNotice(Boolean(desktopRequired));
            setApiError(message);
          }}
        />
      )}

      {/* Footer: Desktop cho phép Sinh viên tự đăng ký; Web chỉ dành cho tài khoản do Admin cấp */}
      {inElectron ? (
        <div className="mt-5 text-center text-xs text-slate">
          Chưa có tài khoản Sinh viên?{" "}
          <button
            type="button"
            onClick={() => navigate("register")}
            className="font-bold text-navy hover:text-brass transition-colors cursor-pointer"
          >
            Đăng ký ngay
          </button>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-slate/15 bg-[#f8fafc] p-3.5 text-[11px] leading-5 text-slate space-y-2">
          <p>
            <strong className="text-navy">Giảng viên / Chuyên gia / Admin:</strong> Tài khoản và mật khẩu do Quản trị viên cấp, không hỗ trợ tự đăng ký.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate/10 pt-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-navy">
              <Monitor size={13} className="text-brass" />
              Sinh viên sử dụng BA-VES Desktop (bảo mật API Key)
            </span>
            <button
              type="button"
              onClick={() => navigate("download")}
              className="inline-flex items-center gap-1 font-bold text-navy hover:text-brass transition-colors cursor-pointer"
            >
              Tải ứng dụng <ArrowRight size={12} />
            </button>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
