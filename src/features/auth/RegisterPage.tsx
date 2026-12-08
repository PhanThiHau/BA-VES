import { ArrowRight, Check, CheckCircle2, Download, Eye, EyeOff, GraduationCap, LockKeyhole, Mail, Monitor, ShieldCheck, UserRound } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { isRunningInElectron } from "../../constants/desktopRelease";
import { useApp } from "../../contexts/AppContext";
import { authService, type UserProfile } from "../../services/authService";
import type { RouteKey } from "../../types/models";
import { classNames } from "../../utils/format";
import { AuthLayout } from "./AuthLayout";

type RegisterErrors = Partial<Record<"name" | "userName" | "email" | "password" | "confirm" | "terms", string>>;

const ACCOUNT_NAME = /^[A-Za-z][A-Za-z0-9._-]{2,31}$/;

export function RegisterPage({ navigate }: { navigate: (route: RouteKey) => void }) {
  const inElectron = isRunningInElectron();
  const [name, setName] = useState("");
  const [userName, setUserName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [createdUser, setCreatedUser] = useState<UserProfile | null>(null);

  // Password validation criteria
  const passwordCriteria = useMemo(() => [
    { label: "Tối thiểu 8 ký tự", valid: password.length >= 8 },
    { label: "Chữ in hoa (A-Z)", valid: /[A-Z]/.test(password) },
    { label: "Chữ số (0-9)", valid: /[0-9]/.test(password) },
    { label: "Ký tự đặc biệt", valid: /[^A-Za-z0-9]/.test(password) },
  ], [password]);

  const validCount = passwordCriteria.filter((c) => c.valid).length;
  const strengthLabels = ["", "Yếu", "Trung bình", "Khá", "Rất mạnh"];

  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { setUser, setRole: setAppRole } = useApp();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setApiError(null);
    const next: RegisterErrors = {};

    if (name.trim().length < 2) {
      next.name = "Vui lòng nhập họ và tên của bạn.";
    }

    if (!ACCOUNT_NAME.test(userName.trim())) {
      next.userName =
        "Tên tài khoản phải từ 3 đến 32 ký tự, bắt đầu bằng chữ cái và chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.";
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      next.email = "Vui lòng nhập địa chỉ email hợp lệ.";
    }

    // Explicit password validation rules
    if (password.length < 8) {
      next.password = "Mật khẩu phải có ít nhất 8 ký tự.";
    } else if (!/[A-Z]/.test(password)) {
      next.password = "Mật khẩu phải chứa ít nhất 1 chữ in hoa (A-Z).";
    } else if (!/[0-9]/.test(password)) {
      next.password = "Mật khẩu phải chứa ít nhất 1 chữ số (0-9).";
    }

    if (confirm !== password) {
      next.confirm = "Mật khẩu xác nhận không trùng khớp.";
    }

    if (!terms) {
      next.terms = "Bạn cần đồng ý với Điều khoản dịch vụ để tiếp tục.";
    }

    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      const res = await authService.register({
        fullName: name.trim(),
        userName: userName.trim(),
        email: email.trim(),
        password,
      });
      setCreatedUser(res.user);
    } catch (err: any) {
      setApiError(err.message || "Đăng ký không thành công. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  // Trên Web không cho tự đăng ký (Giảng viên/Chuyên gia/Admin do Admin cấp; Sinh viên dùng Desktop App)
  if (!inElectron) {
    return (
      <AuthLayout navigate={navigate} mode="register">
        <div className="reveal-up py-2">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-navy/10 text-navy">
            <Monitor size={28} />
          </div>

          <h2 className="mt-4 text-center font-display text-2xl font-extrabold tracking-tight text-navy">
            Đăng ký trên BA-VES Desktop
          </h2>
          <p className="mt-2 text-center text-xs leading-relaxed text-slate">
            Để bảo mật API Key và môi trường làm bài, việc đăng ký và thực hành của Sinh viên chỉ thực hiện trực tiếp trên ứng dụng Desktop.
          </p>

          <div className="mt-5 space-y-2.5 rounded-xl border border-slate/15 bg-[#f8fafc] p-4 text-xs leading-5 text-slate">
            <p className="flex items-start gap-2">
              <GraduationCap size={16} className="mt-0.5 shrink-0 text-brass" />
              <span>
                <strong className="text-navy">Sinh viên / Học viên:</strong> Tải ứng dụng BA-VES Desktop để tạo tài khoản và bắt đầu mô phỏng.
              </span>
            </p>
            <p className="flex items-start gap-2">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-navy" />
              <span>
                <strong className="text-navy">Giảng viên / Chuyên gia:</strong> Không tự đăng ký — sử dụng tài khoản &amp; mật khẩu được hệ thống cấp sẵn.
              </span>
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => navigate("download")}
              className="group flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white shadow-md transition-all hover:bg-navy-deep hover:-translate-y-0.5 cursor-pointer"
            >
              <Download size={16} />
              Tải ứng dụng BA-VES Desktop
            </button>
            <button
              type="button"
              onClick={() => navigate("login")}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate/20 bg-white px-4 text-sm font-bold text-navy transition hover:bg-mist/40 cursor-pointer"
            >
              Đăng nhập cổng Web (Giảng viên / Chuyên gia)
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </AuthLayout>
    );
  }

  if (createdUser) {
    return (
      <AuthLayout navigate={navigate} mode="register">
        <div className="reveal-up text-center py-4">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-emerald-100 text-emerald-600 shadow-sm border border-emerald-200">
            <CheckCircle2 size={34} />
          </div>

          <h2 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-navy">
            Đăng ký thành công!
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate">
            Chào mừng <strong className="text-navy">{name}</strong>. Bạn có thể đăng nhập bằng tên tài khoản <strong className="text-navy">{userName.trim()}</strong> hoặc bằng Gmail.
          </p>

          <button
            type="button"
            onClick={() => {
              setUser(createdUser);
              setAppRole("learner");
              navigate("dashboard");
            }}
            className="group relative mt-6 flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-navy px-4 text-sm font-bold text-white shadow-md transition-all hover:bg-navy-deep hover:-translate-y-0.5 cursor-pointer"
          >
            Vào không gian thực hành ngay
            <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </AuthLayout>
    );
  }

  const inputFrame = (error?: string) =>
    classNames(
      "group mt-1 flex min-h-11 items-center gap-2.5 rounded-xl border bg-white px-3 transition-all duration-200",
      error
        ? "border-rose-400 ring-2 ring-rose-100"
        : "border-slate/20 hover:border-slate/40 focus-within:border-brass focus-within:ring-2 focus-within:ring-brass/20"
    );

  return (
    <AuthLayout navigate={navigate} mode="register">
      {/* Header */}
      <div>
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
          Tạo tài khoản Sinh viên
        </h2>
        <p className="mt-1 text-xs text-slate">
          Bắt đầu hành trình thực hành phân tích nghiệp vụ thực chiến trên BA-VES Desktop
        </p>
      </div>

      {/* Role notice: chỉ Sinh viên tự đăng ký; Giảng viên / Chuyên gia do Admin cấp */}
      <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-navy/15 bg-[#f4f7fa] px-3.5 py-2.5 text-xs">
        <span className="inline-flex items-center gap-2 font-bold text-navy">
          <GraduationCap size={16} className="text-brass" />
          Vai trò: Sinh viên / Học viên
        </span>
        <span className="text-[10px] font-medium text-slate">
          GV / Chuyên gia do hệ thống cấp
        </span>
      </div>

      {apiError && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {apiError}
        </div>
      )}

      <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
        {/* Full Name */}
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-navy">
            Họ và tên
          </label>
          <div className={inputFrame(errors.name)}>
            <UserRound size={16} className="shrink-0 text-slate group-focus-within:text-navy" />
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((c) => ({ ...c, name: undefined }));
              }}
              className="w-full bg-transparent text-sm text-navy outline-none placeholder:text-slate/40"
              placeholder="Nguyễn Văn A"
              autoComplete="name"
            />
          </div>
          {errors.name && <span className="mt-1 block text-xs text-rose-600">{errors.name}</span>}
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-navy">
            Tên tài khoản
          </label>
          <div className={inputFrame(errors.userName)}>
            <UserRound size={16} className="shrink-0 text-slate group-focus-within:text-navy" />
            <input
              value={userName}
              onChange={(e) => {
                setUserName(e.target.value);
                setErrors((c) => ({ ...c, userName: undefined }));
              }}
              className="w-full bg-transparent text-sm text-navy outline-none placeholder:text-slate/40"
              placeholder="sv.nguyen"
              autoComplete="username"
            />
          </div>
          {errors.userName && <span className="mt-1 block text-xs text-rose-600">{errors.userName}</span>}
        </div>

        {/* Email */}
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-navy">
            Email
          </label>
          <div className={inputFrame(errors.email)}>
            <Mail size={16} className="shrink-0 text-slate group-focus-within:text-navy" />
            <input
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((c) => ({ ...c, email: undefined }));
              }}
              className="w-full bg-transparent text-sm text-navy outline-none placeholder:text-slate/40"
              placeholder="name@example.com"
              autoComplete="email"
            />
          </div>
          {errors.email && <span className="mt-1 block text-xs text-rose-600">{errors.email}</span>}
        </div>

        {/* Password & Confirm Password Grid */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          {/* Password */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-navy">
              Mật khẩu
            </label>
            <div className={inputFrame(errors.password)}>
              <LockKeyhole size={16} className="shrink-0 text-slate group-focus-within:text-navy" />
              <input
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrors((c) => ({ ...c, password: undefined }));
                }}
                type={showPassword ? "text" : "password"}
                className="w-full bg-transparent text-sm text-navy outline-none placeholder:text-slate/40"
                placeholder="Tối thiểu 8 ký tự"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-slate hover:text-navy"
                aria-label={showPassword ? "Ẩn" : "Hiện"}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {errors.password && (
              <span className="mt-1 block text-xs text-rose-600">{errors.password}</span>
            )}
          </div>

          {/* Confirm Password */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-navy">
              Xác nhận mật khẩu
            </label>
            <div className={inputFrame(errors.confirm)}>
              <LockKeyhole size={16} className="shrink-0 text-slate group-focus-within:text-navy" />
              <input
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setErrors((c) => ({ ...c, confirm: undefined }));
                }}
                type={showConfirmPassword ? "text" : "password"}
                className="w-full bg-transparent text-sm text-navy outline-none placeholder:text-slate/40"
                placeholder="Nhập lại mật khẩu"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="text-slate hover:text-navy"
                aria-label={showConfirmPassword ? "Ẩn" : "Hiện"}
              >
                {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {errors.confirm && (
              <span className="mt-1 block text-xs text-rose-600">{errors.confirm}</span>
            )}
          </div>
        </div>

        {/* Live Password Requirements & Micro Strength Indicator */}
        <div className="rounded-xl border border-slate/15 bg-[#f8fafc] p-2.5 space-y-2">
          {/* Strength Bar */}
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate/80">Yêu cầu bảo mật mật khẩu:</span>
            {password.length > 0 && (
              <span className={classNames(
                "font-bold text-[10px]",
                validCount <= 1 ? "text-rose-500" : validCount <= 2 ? "text-amber-500" : "text-emerald-600"
              )}>
                {strengthLabels[validCount]}
              </span>
            )}
          </div>

          {password.length > 0 && (
            <div className="flex h-1 gap-1">
              {[1, 2, 3, 4].map((lvl) => (
                <span
                  key={lvl}
                  className={classNames(
                    "h-full flex-1 rounded-full transition-all duration-300",
                    lvl <= validCount
                      ? validCount <= 1
                        ? "bg-rose-500"
                        : validCount <= 2
                        ? "bg-amber-400"
                        : "bg-emerald-500"
                      : "bg-slate/20"
                  )}
                />
              ))}
            </div>
          )}

          {/* Interactive Checklist Pills */}
          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
            {passwordCriteria.map((c) => (
              <div
                key={c.label}
                className={classNames(
                  "flex items-center gap-1.5 transition-colors duration-200",
                  c.valid ? "text-emerald-700 font-semibold" : "text-slate/70"
                )}
              >
                <span
                  className={classNames(
                    "grid h-3.5 w-3.5 place-items-center rounded-full border transition-all duration-200",
                    c.valid
                      ? "border-emerald-600 bg-emerald-100 text-emerald-700 scale-105"
                      : "border-slate/30 bg-white"
                  )}
                >
                  {c.valid ? <Check size={9} /> : <span className="h-1 w-1 rounded-full bg-slate/40" />}
                </span>
                <span>{c.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Terms */}
        <div className="pt-0.5">
          <label className="flex items-center gap-2 text-xs text-slate cursor-pointer select-none">
            <input
              type="checkbox"
              checked={terms}
              onChange={(e) => {
                setTerms(e.target.checked);
                setErrors((c) => ({ ...c, terms: undefined }));
              }}
              className="h-3.5 w-3.5 rounded border-slate/30 accent-navy"
            />
            <span>
              Tôi đồng ý với{" "}
              <a
                href={inElectron ? "https://www.baves.id.vn/terms.html" : "/terms.html"}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-navy hover:text-brass underline"
              >
                Điều khoản dịch vụ
              </a>
            </span>
          </label>
          {errors.terms && <p className="mt-1 text-xs text-rose-600">{errors.terms}</p>}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={submitting}
          className="group relative mt-2 flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-navy px-4 text-sm font-bold text-white shadow-md transition-all duration-300 hover:bg-navy-deep hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-75"
        >
          <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
          {submitting ? "Đang tạo tài khoản..." : "Đăng ký tài khoản Sinh viên"}
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
        </button>
      </form>

      {/* Switch to Login */}
      <div className="mt-4 text-center text-xs text-slate">
        Đã có tài khoản?{" "}
        <button
          type="button"
          onClick={() => navigate("login")}
          className="font-bold text-navy hover:text-brass transition-colors"
        >
          Đăng nhập ngay
        </button>
      </div>
    </AuthLayout>
  );
}
