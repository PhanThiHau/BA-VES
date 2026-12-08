import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Cpu,
  FileText,
  HardDrive,
  Layers3,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
} from "lucide-react";
import type { RouteKey } from "../../types/models";
import {
  DESKTOP_APP_VERSION,
  DESKTOP_DOWNLOAD_URL,
  DESKTOP_INSTALLER_FILENAME,
  DESKTOP_LATEST_RELEASE_API_URL,
  isRunningInElectron,
} from "../../constants/desktopRelease";
import { FooterSection } from "./FooterSection";
import { scrollToSection } from "./primitives";
import { useScrolledPast } from "./hooks";

interface DownloadPageProps {
  navigate: (route: RouteKey) => void;
}

interface LiveReleaseInfo {
  version: string;
  fileName: string;
  downloadUrl: string;
  sizeMb: number;
}

const DESKTOP_HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "Bảo mật API Key cục bộ",
    description:
      "API Key Gemini (BYOK) của Sinh viên được lưu riêng ngay trên ứng dụng Windows, an toàn và tách biệt khỏi trình duyệt dùng chung.",
  },
  {
    icon: RefreshCw,
    title: "Tự động đồng bộ Live-Sync",
    description:
      "Ứng dụng tự động xóa cache và nạp giao diện, kịch bản mới nhất mỗi khi mở lại — không cần tải lại bộ cài sau các bản cập nhật giao diện.",
  },
  {
    icon: Layers3,
    title: "Mô phỏng & Soạn hồ sơ tập trung",
    description:
      "Cửa sổ độc lập giúp toàn tâm phỏng vấn AI Stakeholder, soạn thảo gói hồ sơ BA khổ A4 (bảng & callout chuẩn) và hoàn thành Review Sprint mượt mà.",
  },
  {
    icon: FileText,
    title: "Báo cáo BABOK® & Xuất PDF A4",
    description:
      "Theo dõi biểu đồ Radar 6 vùng tri thức BABOK® v3, Ma trận hiệu chuẩn AI vs Chuyên gia và xuất báo cáo PDF A4 không bị chặn popup.",
  },
];

const INSTALL_STEPS_BASE = [
  {
    step: "01",
    title: "Tải bộ cài đặt Windows (.exe)",
    description: "",
  },
  {
    step: "02",
    title: "Chạy tệp cài đặt 1-Click trên Windows",
    description:
      "Mở tệp vừa tải để cài tự động trong vài giây (nếu đã cài bản cũ, hệ thống tự cài đè nâng cấp và giữ nguyên phiên đăng nhập, API Key). Nếu Windows SmartScreen hiện cảnh báo, chọn «More info» → «Run anyway».",
  },
  {
    step: "03",
    title: "Đăng nhập hoặc tạo tài khoản Sinh viên",
    description:
      "Mở biểu tượng BA-VES Desktop trên màn hình chính — đăng nhập bằng Tên tài khoản, tài khoản Gmail hoặc đăng ký tài khoản Sinh viên mới để bắt đầu thực hành ngay.",
  },
];

const SYSTEM_REQUIREMENTS_BASE = [
  {
    icon: Monitor,
    label: "Hệ điều hành",
    value: "Windows 10 hoặc Windows 11 (64-bit)",
  },
  {
    icon: Cpu,
    label: "Bộ nhớ & CPU",
    value: "CPU 64-bit đa nhân · RAM tối thiểu 4 GB (khuyến nghị 8 GB)",
  },
  {
    icon: HardDrive,
    label: "Dung lượng trống",
    value: "Tối thiểu 500 MB ổ cứng trống (tệp bộ cài ~128 MB)",
  },
  {
    icon: Wifi,
    label: "Kết nối mạng",
    value: "Kết nối Internet ổn định để phỏng vấn AI & đồng bộ hồ sơ",
  },
];

const FAQ_ITEMS = [
  {
    q: "Vì sao Sinh viên cần tải và sử dụng BA-VES Desktop trên Windows?",
    a: "BA-VES Desktop chạy trong cửa sổ ứng dụng độc lập giúp bảo mật API Key (BYOK) cục bộ trên máy cá nhân, vào thẳng màn hình đăng nhập/làm việc và xuất báo cáo PDF A4 mượt mà. Mọi bài nộp, điểm chấm AI & Chuyên gia đều đồng bộ thời gian thực với hệ thống.",
  },
  {
    q: "Khi cài trên Windows, gặp thông báo xanh «Windows protected your PC» thì xử lý thế nào?",
    a: "Đây là cảnh báo SmartScreen mặc định của Windows với các ứng dụng mới phát hành chưa gắn chứng chỉ EV Code Signing. Bạn chỉ cần bấm «More info» (Thông tin thêm) rồi chọn «Run anyway» (Vẫn chạy) để cài đặt bình thường.",
  },
  {
    q: "Khi hệ thống có cập nhật mới, tôi có cần tải lại file .exe không?",
    a: "Không cần tải lại đối với các bản cập nhật giao diện và tính năng web — BA-VES Desktop tự động đồng bộ qua Live-Sync mỗi lần bạn mở lại ứng dụng. Bạn chỉ cần tải lại bộ cài .exe mới khi có nâng cấp phần vỏ Desktop (như đăng nhập Gmail, cấu hình cửa sổ) hoặc khi muốn cập nhật bản dự phòng offline trên máy.",
  },
  {
    q: "Tôi có thể đăng ký tài khoản Sinh viên hoặc đăng nhập bằng Gmail trong ứng dụng không?",
    a: "Có. Cổng Sinh viên (bao gồm đăng ký tài khoản mới và đăng nhập nhanh bằng Tên tài khoản hoặc Gmail) được mở chuyên biệt ngay trong BA-VES Desktop; còn Giảng viên và Chuyên gia BA đăng nhập trực tiếp trên Cổng Web.",
  },
];

export function DownloadPage({ navigate }: DownloadPageProps) {
  const scrolled = useScrolledPast(24);
  const inElectron = isRunningInElectron();
  const [downloadStarted, setDownloadStarted] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [releaseInfo, setReleaseInfo] = useState<LiveReleaseInfo>({
    version: DESKTOP_APP_VERSION,
    fileName: DESKTOP_INSTALLER_FILENAME,
    downloadUrl: DESKTOP_DOWNLOAD_URL,
    sizeMb: 128,
  });

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(DESKTOP_LATEST_RELEASE_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            tag_name?: string;
            assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
          } | null
        ) => {
          if (cancelled || !data) return;
          const assets = Array.isArray(data.assets) ? data.assets : [];
          const exeAsset =
            assets.find((a) => /^BA-VES-Desktop-Setup-\d+.*\.exe$/i.test(a.name || "")) ||
            assets.find((a) => /\.exe$/i.test(a.name || ""));
          if (!exeAsset?.browser_download_url) return;
          const cleanVersion = String(data.tag_name || DESKTOP_APP_VERSION).replace(/^v/i, "");
          const sizeMb =
            typeof exeAsset.size === "number" && exeAsset.size > 0
              ? Math.max(1, Math.round(exeAsset.size / (1024 * 1024)))
              : 128;
          setReleaseInfo({
            version: cleanVersion || DESKTOP_APP_VERSION,
            fileName: exeAsset.name || DESKTOP_INSTALLER_FILENAME,
            downloadUrl: exeAsset.browser_download_url,
            sizeMb,
          });
        }
      )
      .catch(() => {
        /* giữ fallback bộ cài ổn định nếu không gọi được API */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleStartDownload = () => {
    setDownloadStarted(true);
  };

  const scrollToInstallGuide = () => {
    const el = document.getElementById("install-guide");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const installSteps = useMemo(
    () => [
      {
        ...INSTALL_STEPS_BASE[0],
        description: `Nhấn nút tải để nhận tệp ${releaseInfo.fileName} (~${releaseInfo.sizeMb} MB) chính thức dành cho Windows 10 / 11 (64-bit).`,
      },
      INSTALL_STEPS_BASE[1],
      INSTALL_STEPS_BASE[2],
    ],
    [releaseInfo.fileName, releaseInfo.sizeMb]
  );

  const systemRequirements = useMemo(
    () =>
      SYSTEM_REQUIREMENTS_BASE.map((req) =>
        req.label === "Dung lượng trống"
          ? {
              ...req,
              value: `Tối thiểu 500 MB ổ cứng trống (tệp bộ cài ~${releaseInfo.sizeMb} MB)`,
            }
          : req
      ),
    [releaseInfo.sizeMb]
  );

  return (
    <div className="relative min-h-[100dvh] overflow-x-clip bg-white font-sans text-navy">
      {/* Top Navigation Bar */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          scrolled
            ? "border-b border-slate/10 bg-white/95 backdrop-blur-md shadow-xs"
            : "border-b border-white/10 bg-navy-deep/75 backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex h-18 max-w-[1360px] items-center justify-between px-6 py-4 lg:px-10">
          <button
            type="button"
            onClick={() => navigate("landing")}
            className="group flex items-center gap-3 text-left cursor-pointer"
            aria-label="Về trang chủ BA-VES"
          >
            <span
              className={`grid h-10 w-10 place-items-center rounded-xl text-center font-display text-lg font-extrabold leading-none transition-colors ${
                scrolled ? "bg-navy text-white" : "bg-white text-navy"
              }`}
              aria-hidden="true"
            >
              B
            </span>
            <span className="hidden sm:block">
              <span
                className={`block font-display text-lg font-extrabold tracking-tight ${
                  scrolled ? "text-navy" : "text-white"
                }`}
              >
                BA-VES
              </span>
              <span
                className={`block text-[10px] font-semibold uppercase tracking-[0.16em] ${
                  scrolled ? "text-slate" : "text-mist/80"
                }`}
              >
                Mô phỏng BA Đa tác tử AI
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate("landing")}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              scrolled
                ? "border-slate/20 text-navy hover:bg-slate-100"
                : "border-white/25 bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <ArrowLeft size={14} />
            Về trang chủ
          </button>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-br from-[#091a2c] via-navy-deep to-[#163656] pb-20 pt-32 text-white lg:pb-24 lg:pt-36">
          <div
            className="pointer-events-none absolute left-1/2 -top-24 h-[460px] w-[620px] -translate-x-1/2 rounded-full bg-brass/15 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-32 left-1/4 h-[340px] w-[340px] rounded-full bg-sky-400/10 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 mx-auto max-w-[1280px] px-6 lg:px-10">
            <div className="mx-auto max-w-3xl text-center">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-mist">
                <Sparkles size={13} className="text-brass" />
                <span>BA-VES Desktop cho Windows · Phiên bản v{releaseInfo.version}</span>
              </div>

              <h1 className="mt-6 font-display text-[clamp(2.2rem,4.6vw,3.5rem)] font-extrabold leading-[1.1] tracking-[-0.03em]">
                Tải <span className="text-brass">BA-VES Desktop</span> cho Windows để bắt đầu thực
                hành BA thực chiến.
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-mist/90 sm:text-lg">
                Ứng dụng Windows dành cho Sinh viên thực hành mô phỏng doanh nghiệp ảo, bảo mật API
                Key cục bộ, soạn thảo hồ sơ chuẩn BABOK® và đăng nhập nhanh bằng Gmail.
              </p>

              {inElectron && (
                <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs text-emerald-100">
                  <CheckCircle2 size={14} className="shrink-0 text-emerald-300" />
                  <span>
                    Bạn đang sử dụng trực tiếp ứng dụng{" "}
                    <strong>BA-VES Desktop v{releaseInfo.version}</strong>.
                  </span>
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                <a
                  href={releaseInfo.downloadUrl}
                  download={releaseInfo.fileName}
                  onClick={handleStartDownload}
                  className="group inline-flex items-center gap-2.5 rounded-full bg-white px-7 py-3.5 text-sm font-extrabold text-navy shadow-xl shadow-black/25 transition-all hover:-translate-y-0.5 hover:bg-offwhite"
                >
                  <ArrowDownToLine
                    size={18}
                    className="text-navy transition-transform group-hover:translate-y-0.5"
                  />
                  <span>Tải cho Windows (64-bit · .exe)</span>
                </a>

                <button
                  type="button"
                  onClick={scrollToInstallGuide}
                  className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition-colors hover:border-white hover:bg-white/12 cursor-pointer"
                >
                  <span>Hướng dẫn cài đặt</span>
                  <ChevronDown size={15} />
                </button>
              </div>

              {downloadStarted && (
                <div className="mx-auto mt-5 flex max-w-xl flex-wrap items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100">
                  <CheckCircle2 size={16} className="shrink-0 text-emerald-300" />
                  <span>
                    Đang tải xuống{" "}
                    <strong className="font-mono text-white">{releaseInfo.fileName}</strong> (~
                    {releaseInfo.sizeMb} MB). Nếu trình duyệt chưa tự tải,{" "}
                    <a
                      href={releaseInfo.downloadUrl}
                      download={releaseInfo.fileName}
                      className="font-bold underline underline-offset-2 hover:text-white"
                    >
                      bấm tải lại tại đây
                    </a>
                    .
                  </span>
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-mist/80">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-brass" />
                  Windows 10 / 11 (x64)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-brass" />
                  Cài đặt 1-Click (.exe)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-brass" />
                  Dung lượng ~{releaseInfo.sizeMb} MB
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-brass" />
                  Hỗ trợ đăng nhập Gmail
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Official Windows Package Card */}
        <section className="mx-auto max-w-[1240px] px-6 py-20 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
              Phiên bản phát hành chính thức
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
              Bộ cài BA-VES Desktop cho Windows
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate">
              Dành cho Sinh viên / Học viên thực hành mô phỏng doanh nghiệp, quản lý API Key an toàn
              và đồng bộ kết quả đánh giá BABOK® v3 thời gian thực.
            </p>
          </div>

          <div className="mx-auto mt-10 max-w-4xl">
            <div className="grid overflow-hidden rounded-2xl border-2 border-navy bg-white shadow-lg shadow-navy/8 md:grid-cols-[1.35fr_0.95fr]">
              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between gap-2">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy text-white">
                    <Monitor size={20} />
                  </span>
                  <span className="rounded-full bg-brass/15 px-3 py-1 text-[11px] font-bold text-brass">
                    Phiên bản mới nhất · v{releaseInfo.version}
                  </span>
                </div>

                <h3 className="mt-5 font-display text-xl font-extrabold text-navy">
                  BA-VES Desktop cho Windows
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate">
                  Bộ cài đặt 1-Click chính thức (<span className="font-mono text-xs text-navy">.exe</span>
                  ), mở thẳng vào màn hình đăng nhập, hỗ trợ đăng nhập bằng Gmail hoặc Tên tài
                  khoản, kèm bản dự phòng offline và cơ chế Live-Sync tự cập nhật từ máy chủ.
                </p>

                <ul className="mt-5 grid gap-2.5 text-xs text-navy/90 sm:grid-cols-2">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Tự tạo lối tắt Desktop &amp; Start Menu
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Đăng nhập nhanh bằng Gmail hoặc Tên tài khoản
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Bảo mật API Key cục bộ trên máy cá nhân
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Xuất báo cáo PDF A4 mượt, không chặn popup
                  </li>
                </ul>
              </div>

              <div className="flex flex-col justify-between border-t border-slate/15 bg-[#f8fafc] p-6 sm:p-8 md:border-l md:border-t-0">
                <div className="space-y-3 text-xs">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate">
                    Thông tin gói cài đặt
                  </p>
                  <div className="flex items-center justify-between gap-2 border-b border-slate/10 pb-2.5">
                    <span className="text-slate">Hệ điều hành</span>
                    <strong className="text-navy">Windows 10 / 11 (x64)</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-slate/10 pb-2.5">
                    <span className="text-slate">Phiên bản</span>
                    <strong className="font-mono text-emerald-700">v{releaseInfo.version}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-slate/10 pb-2.5">
                    <span className="text-slate">Dung lượng</span>
                    <strong className="font-mono text-navy">~{releaseInfo.sizeMb} MB</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate">Định dạng</span>
                    <strong className="font-mono text-navy">.exe (1-Click)</strong>
                  </div>
                </div>

                <a
                  href={releaseInfo.downloadUrl}
                  download={releaseInfo.fileName}
                  onClick={handleStartDownload}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-navy-deep"
                >
                  <ArrowDownToLine size={16} />
                  <span>Tải cho Windows (.exe)</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Why Desktop Highlights */}
        <section className="border-y border-slate/10 bg-[#f6f9fc] py-20">
          <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
                Tại sao dùng BA-VES Desktop?
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
                Thiết kế cho các phiên phân tích nghiệp vụ chuyên sâu
              </h2>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {DESKTOP_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-slate/15 bg-white p-6 shadow-2xs"
                  >
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy/8 text-navy">
                      <Icon size={19} />
                    </span>
                    <h3 className="mt-4 font-display text-base font-bold text-navy">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3-Step Installation Guide + System Requirements */}
        <section id="install-guide" className="mx-auto max-w-[1240px] scroll-mt-24 px-6 py-20 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
                Hướng dẫn nhanh
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
                Cài đặt trên Windows trong chưa đầy 1 phút
              </h2>

              <div className="mt-8 space-y-4">
                {installSteps.map((item) => (
                  <div
                    key={item.step}
                    className="flex gap-4 rounded-2xl border border-slate/15 bg-white p-5 shadow-2xs"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy font-mono text-sm font-extrabold text-brass">
                      {item.step}
                    </span>
                    <div>
                      <h3 className="font-display text-base font-bold text-navy">{item.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
                Cấu hình &amp; Thông tin ứng dụng
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
                Yêu cầu hệ thống Windows
              </h2>

              <div className="mt-8 rounded-2xl border border-slate/15 bg-[#f8fafc] p-6">
                <div className="space-y-4">
                  {systemRequirements.map((req) => {
                    const Icon = req.icon;
                    return (
                      <div
                        key={req.label}
                        className="flex items-start gap-3 border-b border-slate/10 pb-4 last:border-b-0 last:pb-0"
                      >
                        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-navy border border-slate/15">
                          <Icon size={16} />
                        </span>
                        <div>
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate">
                            {req.label}
                          </span>
                          <span className="mt-0.5 block text-sm font-semibold text-navy">
                            {req.value}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-6 rounded-xl border border-navy/15 bg-white p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate">Tệp cài đặt:</span>
                    <span className="font-mono font-bold text-navy break-all text-right">
                      {releaseInfo.fileName}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-slate">Phiên bản hiện tại:</span>
                    <span className="font-mono font-bold text-emerald-700">
                      v{releaseInfo.version} (Stable)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section className="border-t border-slate/10 bg-[#f6f9fc] py-20">
          <div className="mx-auto max-w-[920px] px-6 lg:px-10">
            <div className="text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
                Giải đáp nhanh
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
                Câu hỏi thường gặp khi tải &amp; cài đặt
              </h2>
            </div>

            <div className="mt-10 space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="overflow-hidden rounded-2xl border border-slate/15 bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-navy transition-colors hover:bg-slate-50 cursor-pointer"
                      aria-expanded={isOpen}
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        size={17}
                        className={`shrink-0 text-slate transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-navy" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-slate/10 px-5 py-4 text-xs leading-relaxed text-slate sm:text-sm">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className="bg-navy-deep py-16 text-white">
          <div className="mx-auto flex max-w-[1160px] flex-col items-start justify-between gap-6 px-6 sm:flex-row sm:items-center lg:px-10">
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight">
                Sẵn sàng thực hành BA trên BA-VES Desktop?
              </h2>
              <p className="mt-1.5 text-sm text-mist/80">
                Tải bộ cài đặt Windows (.exe) để đăng ký tài khoản Sinh viên, đăng nhập bằng Gmail
                và bảo mật API Key cục bộ.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={releaseInfo.downloadUrl}
                download={releaseInfo.fileName}
                onClick={handleStartDownload}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-extrabold text-navy transition-colors hover:bg-offwhite"
              >
                <ArrowDownToLine size={16} />
                Tải cho Windows (.exe)
              </a>
            </div>
          </div>
        </section>
      </main>

      <FooterSection
        navigate={navigate}
        onExploreSection={(section) => {
          navigate("landing");
          window.setTimeout(() => scrollToSection(section), 140);
        }}
      />
    </div>
  );
}
