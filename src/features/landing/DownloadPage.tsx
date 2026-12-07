import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  Laptop,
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
  DESKTOP_RELEASES_PAGE_URL,
  isRunningInElectron,
} from "../../constants/desktopRelease";
import { useApp } from "../../contexts/AppContext";
import { homeRouteForRoles, resolveAppRole } from "../../utils/roles";
import { FooterSection } from "./FooterSection";
import { scrollToSection } from "./primitives";
import { useScrolledPast } from "./hooks";

interface DownloadPageProps {
  navigate: (route: RouteKey) => void;
}

type DetectedPlatform = "windows" | "macos" | "other";

function detectClientPlatform(): DetectedPlatform {
  if (typeof navigator === "undefined") return "windows";
  const ua = `${navigator.userAgent || ""} ${navigator.platform || ""}`.toLowerCase();
  if (ua.includes("mac")) return "macos";
  if (ua.includes("win")) return "windows";
  return "other";
}

const DESKTOP_HIGHLIGHTS = [
  {
    icon: RefreshCw,
    title: "Tự động đồng bộ Live-Sync",
    description:
      "Ứng dụng luôn nạp giao diện và tính năng mới nhất từ baves.id.vn mỗi khi mở — không cần gỡ cài đặt hay tải lại thủ công sau mỗi bản cập nhật.",
  },
  {
    icon: Layers3,
    title: "Không gian mô phỏng tập trung",
    description:
      "Chạy trong cửa sổ độc lập tách biệt khỏi hàng chục tab trình duyệt, giúp bạn toàn tâm phỏng vấn AI Stakeholder và phân tích yêu cầu.",
  },
  {
    icon: FileText,
    title: "Soạn thảo A4 & Xuất PDF mượt mà",
    description:
      "Tối ưu hiển thị trình soạn thảo tài liệu BRD/SRS khổ A4 và xuất báo cáo năng lực BABOK® v3 PDF trực tiếp, không bị trình duyệt chặn popup.",
  },
  {
    icon: ShieldCheck,
    title: "Ổn định & có lớp dự phòng sẵn",
    description:
      "Đóng gói sẵn giao diện dự phòng cục bộ và kết nối trực tiếp tới máy chủ BA-VES qua HTTPS bảo mật, đảm bảo xuyên suốt các buổi thực hành và bảo vệ.",
  },
];

const INSTALL_STEPS = [
  {
    step: "01",
    title: "Tải bộ cài đặt Windows (.exe)",
    description: `Nhấn nút tải để nhận tệp ${DESKTOP_INSTALLER_FILENAME} chính thức từ trang phát hành của BA-VES.`,
  },
  {
    step: "02",
    title: "Chạy tệp cài đặt 1-Click",
    description:
      "Mở tệp vừa tải để cài tự động trong vài giây. Nếu Windows SmartScreen hiện cảnh báo bảo vệ, chọn «More info» → «Run anyway» để tiếp tục.",
  },
  {
    step: "03",
    title: "Đăng nhập & đồng bộ dữ liệu",
    description:
      "Mở biểu tượng BA-VES Desktop trên màn hình chính, đăng nhập tài khoản hiện có — mọi lớp học, kịch bản và điểm BABOK đều đồng bộ 100% với bản Web.",
  },
];

const SYSTEM_REQUIREMENTS = [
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
    q: "Dữ liệu giữa bản Web (baves.id.vn) và BA-VES Desktop có đồng bộ với nhau không?",
    a: "Có. Cả hai phiên bản dùng chung một tài khoản và máy chủ dữ liệu thời gian thực. Bạn có thể bắt đầu phiên phỏng vấn trên Web ở trường rồi mở BA-VES Desktop tại nhà để tiếp tục viết BRD/SRS mà không mất bất kỳ dữ liệu nào.",
  },
  {
    q: "Khi cài trên Windows, gặp thông báo xanh «Windows protected your PC» thì xử lý thế nào?",
    a: "Đây là cảnh báo SmartScreen mặc định của Windows với các ứng dụng cài đặt mới phát hành chưa mua chứng chỉ EV Code Signing. Bạn chỉ cần bấm «More info» (Thông tin thêm) rồi chọn «Run anyway» (Vẫn chạy) để cài đặt bình thường.",
  },
  {
    q: "Khi BA-VES có tính năng mới, tôi có cần tải lại file .exe không?",
    a: "Không cần. BA-VES Desktop tích hợp cơ chế Live-Sync, tự động nạp phiên bản giao diện mới nhất từ baves.id.vn mỗi lần khởi động ứng dụng.",
  },
  {
    q: "Tôi dùng macOS hoặc Linux thì có sử dụng BA-VES được không?",
    a: "Hoàn toàn được. Bạn có thể sử dụng đầy đủ 100% tính năng ngay trên phiên bản Web tại baves.id.vn bằng Chrome, Safari, Edge hoặc Firefox mà không cần cài đặt.",
  },
];

interface LiveReleaseInfo {
  version: string;
  fileName: string;
  downloadUrl: string;
  releaseUrl: string;
  sizeMb: number | null;
}

export function DownloadPage({ navigate }: DownloadPageProps) {
  const { user } = useApp();
  const scrolled = useScrolledPast(24);
  const platform = useMemo(() => detectClientPlatform(), []);
  const inElectron = isRunningInElectron();
  const [downloadStarted, setDownloadStarted] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [releaseInfo, setReleaseInfo] = useState<LiveReleaseInfo>({
    version: DESKTOP_APP_VERSION,
    fileName: DESKTOP_INSTALLER_FILENAME,
    downloadUrl: DESKTOP_DOWNLOAD_URL,
    releaseUrl: DESKTOP_RELEASES_PAGE_URL,
    sizeMb: 128,
  });

  const webEntryRoute: RouteKey = user ? homeRouteForRoles(user.roles) : "login";
  const showPricingButton = !user || resolveAppRole(user.roles) === "learner";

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
            html_url?: string;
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
              : null;
          setReleaseInfo({
            version: cleanVersion || DESKTOP_APP_VERSION,
            fileName: exeAsset.name || DESKTOP_INSTALLER_FILENAME,
            downloadUrl: exeAsset.browser_download_url,
            releaseUrl: data.html_url || DESKTOP_RELEASES_PAGE_URL,
            sizeMb,
          });
        }
      )
      .catch(() => {
        /* giữ thông tin mặc định nếu mạng/GitHub API giới hạn tốc độ */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleStartDownload = () => {
    setDownloadStarted(true);
  };

  const installSteps = useMemo(
    () => [
      {
        ...INSTALL_STEPS[0],
        description: `Nhấn nút tải để nhận tệp ${releaseInfo.fileName}${releaseInfo.sizeMb ? ` (~${releaseInfo.sizeMb} MB)` : ""} chính thức từ trang phát hành của BA-VES.`,
      },
      INSTALL_STEPS[1],
      INSTALL_STEPS[2],
    ],
    [releaseInfo.fileName, releaseInfo.sizeMb]
  );

  const systemRequirements = useMemo(
    () =>
      SYSTEM_REQUIREMENTS.map((req) =>
        req.label === "Dung lượng trống"
          ? {
              ...req,
              value: `Tối thiểu 500 MB ổ cứng trống (tệp bộ cài ~${releaseInfo.sizeMb ?? 128} MB)`,
            }
          : req
      ),
    [releaseInfo.sizeMb]
  );

  return (
    <div className="relative min-h-[100dvh] overflow-x-clip bg-white font-sans text-navy">
      {/* Top Navigation Bar matching LandingNav */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          scrolled
            ? "border-b border-slate/10 bg-white/95 backdrop-blur-md shadow-xs"
            : "border-b border-white/10 bg-navy-deep/75 backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex h-18 max-w-[1360px] items-center justify-between px-6 py-4 lg:px-10">
          <div className="flex items-center gap-4">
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
              className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors md:inline-flex cursor-pointer ${
                scrolled
                  ? "text-slate hover:bg-slate-100 hover:text-navy"
                  : "text-white/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <ArrowLeft size={14} />
              Trang chủ
            </button>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span
              className={`hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold md:inline-flex ${
                scrolled
                  ? "bg-navy/8 text-navy"
                  : "bg-white/15 text-white border border-white/20"
              }`}
            >
              <Download size={14} className="text-brass" />
              Tải ứng dụng
            </span>
            {showPricingButton && (
              <button
                type="button"
                onClick={() => navigate("payment")}
                className={`hidden whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors lg:inline-flex cursor-pointer ${
                  scrolled ? "text-navy hover:text-brass" : "text-white/90 hover:text-white"
                }`}
              >
                Gói cước & Credits
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(webEntryRoute)}
              className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors sm:px-5 sm:text-sm cursor-pointer ${
                scrolled
                  ? "border-navy/20 text-navy hover:border-navy/50"
                  : "border-white/40 text-white hover:border-white/80"
              }`}
            >
              {user ? "Vào không gian" : "Đăng nhập"}
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => navigate("register")}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:px-5 sm:text-sm cursor-pointer ${
                  scrolled
                    ? "bg-navy text-white hover:bg-navy-deep"
                    : "bg-white text-navy hover:bg-offwhite"
                }`}
              >
                Đăng ký
              </button>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-br from-[#091a2c] via-navy-deep to-[#163656] pb-20 pt-32 text-white lg:pb-28 lg:pt-36">
          {/* Subtle atmospheric glow */}
          <div
            className="pointer-events-none absolute -right-32 -top-24 h-[460px] w-[460px] rounded-full bg-brass/15 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-32 -left-24 h-[380px] w-[380px] rounded-full bg-sky-400/10 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 mx-auto max-w-[1280px] px-6 lg:px-10">
            <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
              {/* Left Copy & Primary CTA */}
              <div>
                <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-mist">
                  <Sparkles size={13} className="text-brass" />
                  <span>BA-VES Desktop · Phiên bản v{releaseInfo.version} · Live-Sync</span>
                </div>

                <h1 className="mt-6 font-display text-[clamp(2.2rem,4.6vw,3.6rem)] font-extrabold leading-[1.08] tracking-[-0.03em]">
                  Tải ứng dụng <span className="text-brass">BA-VES Desktop</span> cho không gian
                  thực chiến trọn vẹn.
                </h1>

                <p className="mt-5 max-w-xl text-base leading-relaxed text-mist/90 sm:text-lg">
                  Làm việc trong cửa sổ ứng dụng độc lập, phỏng vấn các AI Stakeholder mượt mà, soạn
                  thảo hồ sơ BA chuẩn BABOK® khổ A4 và tự động đồng bộ mọi cập nhật mới nhất từ nền
                  tảng.
                </p>

                {inElectron && (
                  <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs text-emerald-100">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-300" />
                    <span>
                      Bạn đang sử dụng trực tiếp ứng dụng <strong>BA-VES Desktop v{releaseInfo.version}</strong> (đã bật Live-Sync).
                    </span>
                  </div>
                )}

                {!inElectron && platform === "macos" && (
                  <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3.5 py-2 text-xs text-amber-100">
                    <Laptop size={14} className="shrink-0 text-amber-300" />
                    <span>
                      Bạn đang dùng macOS — bộ cài Desktop hiện hỗ trợ Windows 64-bit (.exe). Trên
                      máy Mac, bạn có thể sử dụng đầy đủ tính năng ngay trên phiên bản Web.
                    </span>
                  </div>
                )}

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <a
                    href={releaseInfo.downloadUrl}
                    download={releaseInfo.fileName}
                    onClick={handleStartDownload}
                    className="group inline-flex items-center gap-2.5 rounded-full bg-white px-7 py-3.5 text-sm font-extrabold text-navy shadow-xl shadow-black/25 transition-all hover:-translate-y-0.5 hover:bg-offwhite"
                  >
                    <ArrowDownToLine size={18} className="text-navy transition-transform group-hover:translate-y-0.5" />
                    <span>Tải cho Windows (64-bit · .exe)</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => navigate(webEntryRoute)}
                    className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition-colors hover:border-white hover:bg-white/12 cursor-pointer"
                  >
                    <Globe size={16} />
                    <span>{user ? "Mở không gian làm việc" : "Dùng ngay trên Web"}</span>
                    <ArrowRight size={15} />
                  </button>
                </div>

                {downloadStarted && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100">
                    <CheckCircle2 size={16} className="shrink-0 text-emerald-300" />
                    <span>
                      Đang tải xuống <strong className="font-mono text-white">{releaseInfo.fileName}</strong>. Nếu trình duyệt chưa tự tải,{" "}
                      <a
                        href={releaseInfo.releaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold underline underline-offset-2 hover:text-white"
                      >
                        mở trực tiếp trang phát hành
                      </a>
                      .
                    </span>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-mist/75">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={13} className="text-brass" />
                    Windows 10 / 11 (x64)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={13} className="text-brass" />
                    Cài đặt 1-Click (NSIS)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={13} className="text-brass" />
                    Miễn phí tải xuống
                  </span>
                  <a
                    href={releaseInfo.releaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-white/90 underline decoration-white/35 underline-offset-4 hover:text-brass"
                  >
                    Ghi chú phát hành v{releaseInfo.version}
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>

              {/* Right Visual: Clean Desktop App Window Preview */}
              <div className="relative">
                <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0e2238]/95 shadow-2xl shadow-black/40 backdrop-blur-md">
                  {/* Mock Desktop Titlebar */}
                  <div className="flex items-center justify-between border-b border-white/10 bg-[#091829] px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="grid h-5 w-5 place-items-center rounded bg-white text-[10px] font-extrabold text-navy">
                        B
                      </span>
                      <span className="text-[11px] font-semibold text-mist/90">
                        BA-VES Desktop — v{releaseInfo.version}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                      <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                      <span className="h-2.5 w-2.5 rounded-full bg-brass/70" />
                    </div>
                  </div>

                  {/* App Preview Body */}
                  <div className="grid grid-cols-[96px_1fr] bg-[#f4f7fa] text-navy">
                    {/* Mini Sidebar */}
                    <div className="border-r border-slate/15 bg-white p-3">
                      <div className="space-y-1.5">
                        <div className="rounded-lg bg-navy px-2 py-1.5 text-[10px] font-bold text-white">
                          Mô phỏng
                        </div>
                        <div className="rounded-lg px-2 py-1.5 text-[10px] font-semibold text-slate">
                          Tài liệu A4
                        </div>
                        <div className="rounded-lg px-2 py-1.5 text-[10px] font-semibold text-slate">
                          BABOK Radar
                        </div>
                        <div className="rounded-lg px-2 py-1.5 text-[10px] font-semibold text-slate">
                          Lớp học
                        </div>
                      </div>
                      <div className="mt-8 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5">
                        <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Live-Sync
                        </span>
                        <span className="mt-0.5 block text-[9px] text-emerald-800/80">
                          baves.id.vn
                        </span>
                      </div>
                    </div>

                    {/* Mini Workspace Content */}
                    <div className="space-y-3 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-[9px] font-bold uppercase tracking-wider text-brass">
                            Phiên mô phỏng doanh nghiệp
                          </span>
                          <p className="text-xs font-extrabold text-navy">
                            OmniMart · Phỏng vấn AI Stakeholder
                          </p>
                        </div>
                        <span className="rounded-full bg-navy/10 px-2 py-0.5 font-mono text-[10px] font-bold text-navy">
                          Sprint 2/4
                        </span>
                      </div>

                      <div className="space-y-2 rounded-xl border border-slate/15 bg-white p-3 shadow-2xs">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy text-[9px] font-bold text-white">
                            OM
                          </span>
                          <div className="rounded-xl bg-slate-100 px-2.5 py-1.5 text-[11px] leading-snug text-navy">
                            “Tại các chi nhánh, POS đồng bộ tồn kho theo đợt 15–30 phút nên đơn
                            online hay bị lệch giờ cao điểm…”
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-slate/10 pt-2 text-[10px]">
                          <span className="font-semibold text-emerald-700">
                            ✓ Đã phát hiện 2 quy tắc ẩn
                          </span>
                          <span className="font-mono font-bold text-navy">BABOK EC-4.2</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-xl border border-slate/15 bg-white p-2.5 text-center">
                          <span className="block text-[9px] font-semibold text-slate">Báo cáo</span>
                          <strong className="font-mono text-xs font-extrabold text-navy">
                            PDF A4
                          </strong>
                        </div>
                        <div className="rounded-xl border border-slate/15 bg-white p-2.5 text-center">
                          <span className="block text-[9px] font-semibold text-slate">Hiệu chuẩn</span>
                          <strong className="font-mono text-xs font-extrabold text-navy">
                            AI + Expert
                          </strong>
                        </div>
                        <div className="rounded-xl border border-slate/15 bg-white p-2.5 text-center">
                          <span className="block text-[9px] font-semibold text-slate">Năng lực</span>
                          <strong className="font-mono text-xs font-extrabold text-brass">
                            6 Vùng KA
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Platform Selection Cards: Windows Desktop & Web App */}
        <section className="mx-auto max-w-[1240px] px-6 py-20 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
              Chọn nền tảng phù hợp
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
              Tải về máy tính hoặc truy cập tức thì trên trình duyệt
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate">
              Cả hai phiên bản đều đồng bộ chung tài khoản, kịch bản mô phỏng và hồ sơ năng lực
              BABOK® v3 của bạn.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {/* Windows Card (Primary Recommended) */}
            <div className="relative flex flex-col justify-between rounded-2xl border-2 border-navy bg-white p-6 shadow-lg shadow-navy/8">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy text-white">
                    <Monitor size={20} />
                  </span>
                  <span className="rounded-full bg-brass/15 px-3 py-1 text-[11px] font-bold text-brass">
                    Khuyên dùng · Sẵn sàng
                  </span>
                </div>

                <h3 className="mt-5 font-display text-xl font-extrabold text-navy">Windows</h3>
                <p className="mt-1 text-xs font-semibold text-slate">
                  Windows 10 / 11 (64-bit) · Phiên bản v{releaseInfo.version}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate">
                  Bộ cài đặt NSIS 1-click chính thức (<span className="font-mono text-xs text-navy">.exe</span>), tích hợp Live-Sync tự động cập nhật giao diện mới nhất từ máy chủ.
                </p>

                <ul className="mt-4 space-y-2 text-xs text-navy/90">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Tự tạo lối tắt Desktop & Start Menu
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Xuất báo cáo PDF A4 mượt, không bị chặn popup
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Có sẵn giao diện nền dự phòng ổn định
                  </li>
                </ul>
              </div>

              <div className="mt-6 space-y-2.5 border-t border-slate/10 pt-5">
                <a
                  href={releaseInfo.downloadUrl}
                  download={releaseInfo.fileName}
                  onClick={handleStartDownload}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-navy-deep"
                >
                  <ArrowDownToLine size={16} />
                  <span>Tải cho Windows (.exe)</span>
                </a>
                <a
                  href={releaseInfo.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate/20 px-4 py-2 text-xs font-semibold text-slate transition-colors hover:border-navy/40 hover:text-navy"
                >
                  <span>Xem trang phát hành GitHub</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>

            {/* Web App Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate/20 bg-white p-6 shadow-xs transition-shadow hover:shadow-md">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-sky-50 text-sky-800 border border-sky-200/80">
                    <Globe size={20} />
                  </span>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                    Mọi thiết bị
                  </span>
                </div>

                <h3 className="mt-5 font-display text-xl font-extrabold text-navy">
                  BA-VES trên Web
                </h3>
                <p className="mt-1 text-xs font-semibold text-slate">
                  Chrome · Edge · Safari · Firefox
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate">
                  Truy cập ngay lập tức tại <span className="font-mono text-xs text-navy">baves.id.vn</span> mà không cần cài đặt phần mềm, phù hợp khi dùng macOS, Linux, máy phòng lab hoặc chuyển thiết bị nhanh.
                </p>

                <ul className="mt-4 space-y-2 text-xs text-navy/90">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Không tốn dung lượng ổ cứng
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Hỗ trợ đầy đủ 4 vai trò (Học viên, Giảng viên, Chuyên gia, Quản trị)
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                    Đồng bộ thời gian thực với ứng dụng Desktop
                  </li>
                </ul>
              </div>

              <div className="mt-6 border-t border-slate/10 pt-5">
                <button
                  type="button"
                  onClick={() => navigate(webEntryRoute)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-navy/25 bg-white px-4 py-3 text-sm font-bold text-navy transition-colors hover:bg-offwhite cursor-pointer"
                >
                  <span>{user ? "Vào không gian Web" : "Mở ứng dụng Web"}</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Why Desktop Highlights */}
        <section className="border-y border-slate/10 bg-[#f6f9fc] py-20">
          <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
                Tại sao nên dùng BA-VES Desktop?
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
        <section className="mx-auto max-w-[1240px] px-6 py-20 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-[1.15fr_0.85fr]">
            {/* 3 Steps */}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
                Hướng dẫn nhanh
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
                Cài đặt xong trong chưa đầy 1 phút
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

            {/* System Requirements Card */}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brass">
                Cấu hình & Thông tin bản phát hành
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
                Yêu cầu hệ thống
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
                Câu hỏi thường gặp khi tải & cài đặt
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
                Sẵn sàng bước vào doanh nghiệp ảo BA-VES?
              </h2>
              <p className="mt-1.5 text-sm text-mist/80">
                Tải ứng dụng Desktop cho Windows hoặc đăng nhập trực tiếp trên trình duyệt ngay hôm
                nay.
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
                Tải bản Windows
              </a>
              <button
                type="button"
                onClick={() => navigate(user ? webEntryRoute : "register")}
                className="rounded-full border border-white/35 px-6 py-3 text-sm font-bold text-white transition-colors hover:border-white hover:bg-white/10 cursor-pointer"
              >
                {user ? "Vào không gian làm việc" : "Tạo tài khoản miễn phí"}
              </button>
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
