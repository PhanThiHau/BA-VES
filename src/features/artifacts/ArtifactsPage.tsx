import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileEdit,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeader } from "../../components/common/PageHeader";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { useApp } from "../../contexts/AppContext";
import { ApiError } from "../../services/apiClient";
import {
  artifactService,
  type ArtifactDto,
  type ArtifactTemplateDto,
} from "../../services/artifactService";
import { simulationService, type SprintBoardDto } from "../../services/simulationService";
import type { RouteKey } from "../../types/models";
import { getAiGradeReadiness, type AiGradeReadiness } from "../../utils/aiGradeReadiness";
import { classNames } from "../../utils/format";
import { systemConfirm } from "../../utils/systemConfirm";
import { toast } from "../../utils/systemToast";

const tabs = ["Gói tài liệu bàn giao", "Kết quả Review Sprint"] as const;
type Tab = (typeof tabs)[number];

type DeliverableStatus = "submitted" | "draft" | "missing";

const SUBMITTED_ARTIFACTS_STORAGE_PREFIX = "baves_submitted_artifacts::s";

function readSubmittedArtifactIds(sessionId: number | null): Set<number> {
  if (!sessionId) return new Set();
  try {
    const raw = sessionStorage.getItem(`${SUBMITTED_ARTIFACTS_STORAGE_PREFIX}${sessionId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : []);
  } catch {
    return new Set();
  }
}

function recordSubmittedArtifactId(sessionId: number | null, artifactId: number) {
  if (!sessionId || !artifactId) return;
  try {
    const set = readSubmittedArtifactIds(sessionId);
    set.add(artifactId);
    sessionStorage.setItem(
      `${SUBMITTED_ARTIFACTS_STORAGE_PREFIX}${sessionId}`,
      JSON.stringify(Array.from(set))
    );
  } catch {
    /* ignore storage errors */
  }
}

function formatSubmittedDate(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function sanitizeMidSprintReply(reply: string, projectFinalized: boolean): string {
  if (projectFinalized) return reply;
  return reply
    .replace(/\(?\s*\d{1,3}(?:[.,]\d+)?\s*\/\s*100\s*(điểm)?\s*\)?/gi, "")
    .replace(/\d{1,3}(?:[.,]\d+)?\s*điểm/gi, "các điểm cần cải thiện")
    .trim();
}

interface Deliverable {
  id: string;
  title: string;
  purpose: string;
  versionNo: number;
  status: DeliverableStatus;
  submittedDateLabel: string | null;
  required: boolean;
  sprintNumbers: number[];
  artifactTemplateId?: number;
  backendArtifactId?: number;
}

export function ArtifactsPage({ navigate }: { navigate: (route: RouteKey) => void }) {
  const {
    currentSessionId,
    currentScenarioTitle,
    setActiveDocTarget,
    setCurrentSubmissionId,
    setCurrentSessionStatus,
    bumpWorkspaceEpoch,
    isWorkspaceReadOnly,
  } = useApp();

  const [tab, setTab] = useState<Tab>("Gói tài liệu bàn giao");
  const [loading, setLoading] = useState(true);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [sprintBoard, setSprintBoard] = useState<SprintBoardDto | null>(null);
  const [latestSubmissionId, setLatestSubmissionId] = useState<number | null>(null);
  const [reviewingSprintNo, setReviewingSprintNo] = useState<number | null>(null);
  const [isFinalSubmitting, setIsFinalSubmitting] = useState(false);

  const loadArtifactsData = async (extraSubmittedArtifactId?: number) => {
    setLoading(true);
    try {
      if (extraSubmittedArtifactId) {
        recordSubmittedArtifactId(currentSessionId, extraSubmittedArtifactId);
      }

      const [tmplsRes, artsRes, subsRes, sprintRes] = await Promise.allSettled([
        artifactService.getTemplates(),
        currentSessionId ? artifactService.getSessionArtifacts(currentSessionId) : Promise.resolve([]),
        currentSessionId ? artifactService.getSessionSubmissions(currentSessionId) : Promise.resolve([]),
        currentSessionId ? simulationService.getSprintBoard(currentSessionId) : Promise.resolve(null),
      ]);

      const tmpls: ArtifactTemplateDto[] =
        tmplsRes.status === "fulfilled" && Array.isArray(tmplsRes.value) ? tmplsRes.value : [];
      const arts: ArtifactDto[] =
        artsRes.status === "fulfilled" && Array.isArray(artsRes.value) ? artsRes.value : [];
      const subs = subsRes.status === "fulfilled" && Array.isArray(subsRes.value) ? subsRes.value : [];
      const board = sprintRes.status === "fulfilled" ? sprintRes.value : null;

      setSprintBoard(board);

      const submittedArtifactIds = readSubmittedArtifactIds(currentSessionId);
      const versionSubMap = new Map<number, string>();
      for (const s of subs) {
        if (!s.artifactVersionId) continue;
        const prev = versionSubMap.get(s.artifactVersionId);
        if (!prev || (s.submittedAt && new Date(s.submittedAt).getTime() > new Date(prev).getTime())) {
          versionSubMap.set(s.artifactVersionId, s.submittedAt);
        }
      }

      if (subs.length > 0) {
        const latestSub = [...subs].sort(
          (a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
        )[0];
        setLatestSubmissionId(latestSub?.id ?? null);
      } else {
        setLatestSubmissionId(null);
      }

      // Bản đồ DEL -> các Sprint yêu cầu (nguồn thật từ lộ trình sprint của kịch bản)
      const sprintMapByDelCode = new Map<string, number[]>();
      const sprintSubmittedCodes = new Set<string>();
      if (board?.sprints) {
        for (const sp of board.sprints) {
          for (const rawCode of sp.requiredTemplateCodes ?? []) {
            const code = String(rawCode || "").trim().toUpperCase();
            if (!code) continue;
            const list = sprintMapByDelCode.get(code) ?? [];
            if (!list.includes(sp.sprintNo)) list.push(sp.sprintNo);
            sprintMapByDelCode.set(code, list);
          }
          for (const rawSub of sp.submittedTemplateCodes ?? []) {
            const code = String(rawSub || "").trim().toUpperCase();
            if (code) sprintSubmittedCodes.add(code);
          }
        }
      }
      const hasSprintRequirements = sprintMapByDelCode.size > 0;

      // Đối chiếu phiên bản đã nộp & ngày nộp mới nhất cho từng artifact
      const submittedAtByArtifactId = new Map<number, string>();
      const submittedVersionNoByArtifactId = new Map<number, number>();
      if (versionSubMap.size > 0 && arts.length > 0) {
        const versionLists = await Promise.allSettled(
          arts.map((a) => artifactService.getArtifactVersions(a.id))
        );
        versionLists.forEach((res, idx) => {
          if (res.status === "fulfilled" && Array.isArray(res.value)) {
            let latestMs = -1;
            let latestIso = "";
            let latestVerNo = 0;
            for (const v of res.value) {
              const subIso = versionSubMap.get(v.id);
              if (subIso) {
                submittedArtifactIds.add(arts[idx].id);
                const ms = new Date(subIso).getTime();
                const verNo = v.versionNo ?? v.versionNumber ?? 0;
                if (!Number.isNaN(ms) && ms >= latestMs) {
                  latestMs = ms;
                  latestIso = subIso;
                  latestVerNo = Math.max(latestVerNo, verNo);
                }
              }
            }
            if (latestIso) {
              submittedAtByArtifactId.set(arts[idx].id, latestIso);
              if (latestVerNo > 0) submittedVersionNoByArtifactId.set(arts[idx].id, latestVerNo);
            }
          }
        });
      }

      const sortedTemplates = [...tmpls].sort((a, b) => {
        const ca = (a.deliverableCode || a.code || `TPL-${a.id}`).toUpperCase();
        const cb = (b.deliverableCode || b.code || `TPL-${b.id}`).toUpperCase();
        return ca.localeCompare(cb, "en");
      });

      const mapped: Deliverable[] = [];
      const matchedArtIds = new Set<number>();

      for (const tmpl of sortedTemplates) {
        const canonicalCode = (
          tmpl.deliverableCode ||
          tmpl.code ||
          String(tmpl.artifactType || `TPL-${tmpl.id}`)
        ).toUpperCase();
        const found = arts.find(
          (a) =>
            a.artifactTemplateId === tmpl.id ||
            (a.templateCode && a.templateCode.toUpperCase() === canonicalCode) ||
            a.templateCode === tmpl.artifactType
        );
        const delCode = (found?.templateCode || canonicalCode).toUpperCase();
        const sprintNumbers =
          sprintMapByDelCode.get(delCode) ?? sprintMapByDelCode.get(canonicalCode) ?? [];
        const isRequired = hasSprintRequirements ? sprintNumbers.length > 0 : true;

        if (found) {
          matchedArtIds.add(found.id);
          const statusLower = String(found.status || "").toLowerCase();
          const isSubmitted =
            statusLower === "submitted" ||
            statusLower === "reviewed" ||
            statusLower === "finalized" ||
            submittedArtifactIds.has(found.id) ||
            sprintSubmittedCodes.has(delCode);
          const versionNo =
            submittedVersionNoByArtifactId.get(found.id) || found.currentVersionNo || (isSubmitted ? 1 : 0);
          const submittedIso =
            submittedAtByArtifactId.get(found.id) ||
            (extraSubmittedArtifactId === found.id ? new Date().toISOString() : null) ||
            (isSubmitted ? found.updatedAt || found.createdAt : null);

          mapped.push({
            id: delCode,
            title: found.title || tmpl.name,
            purpose: tmpl.description || "Tài liệu bàn giao BA chuẩn BABOK® v3.",
            versionNo,
            status: isSubmitted ? "submitted" : "draft",
            submittedDateLabel: isSubmitted ? formatSubmittedDate(submittedIso) : null,
            required: isRequired,
            sprintNumbers,
            artifactTemplateId: tmpl.id,
            backendArtifactId: found.id,
          });
        } else {
          const isSubmittedByBoard = sprintSubmittedCodes.has(canonicalCode);
          mapped.push({
            id: canonicalCode,
            title: tmpl.name,
            purpose: tmpl.description || "Mẫu tài liệu bàn giao chuẩn hệ thống.",
            versionNo: isSubmittedByBoard ? 1 : 0,
            status: isSubmittedByBoard ? "submitted" : "missing",
            submittedDateLabel: null,
            required: isRequired,
            sprintNumbers,
            artifactTemplateId: tmpl.id,
          });
        }
      }

      for (const art of arts) {
        if (matchedArtIds.has(art.id)) continue;
        const delCode = (art.templateCode || `ART-${art.id}`).toUpperCase();
        const sprintNumbers = sprintMapByDelCode.get(delCode) ?? [];
        const isRequired = hasSprintRequirements ? sprintNumbers.length > 0 : true;
        const statusLower = String(art.status || "").toLowerCase();
        const isSubmitted =
          statusLower === "submitted" ||
          statusLower === "reviewed" ||
          statusLower === "finalized" ||
          submittedArtifactIds.has(art.id) ||
          sprintSubmittedCodes.has(delCode);
        const versionNo =
          submittedVersionNoByArtifactId.get(art.id) || art.currentVersionNo || (isSubmitted ? 1 : 0);
        const submittedIso =
          submittedAtByArtifactId.get(art.id) ||
          (extraSubmittedArtifactId === art.id ? new Date().toISOString() : null) ||
          (isSubmitted ? art.updatedAt || art.createdAt : null);

        mapped.push({
          id: delCode,
          title: art.title,
          purpose: "Tài liệu bàn giao của phiên thực hành.",
          versionNo,
          status: isSubmitted ? "submitted" : "draft",
          submittedDateLabel: isSubmitted ? formatSubmittedDate(submittedIso) : null,
          required: isRequired,
          sprintNumbers,
          artifactTemplateId: art.artifactTemplateId,
          backendArtifactId: art.id,
        });
      }

      setDeliverables(mapped);
    } catch (e) {
      console.warn("Could not load artifacts data:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadArtifactsData();
    const onSubmitted = (ev: Event) => {
      const detail = (ev as CustomEvent<{ sessionId?: number; artifactId?: number }>).detail;
      if (!detail?.sessionId || detail.sessionId === currentSessionId) {
        void loadArtifactsData(detail?.artifactId);
      }
    };
    window.addEventListener("baves:artifact-submitted", onSubmitted);
    return () => window.removeEventListener("baves:artifact-submitted", onSubmitted);
  }, [currentSessionId]);

  const readiness = getAiGradeReadiness(sprintBoard);

  const openInDocEditor = (item: Deliverable) => {
    setActiveDocTarget({
      templateId: item.id,
      artifactId: item.backendArtifactId,
    });
    navigate("docs");
  };

  const openDelByCode = (code: string) => {
    const normalized = code.trim().toUpperCase();
    const matched = deliverables.find((d) => d.id.toUpperCase() === normalized);
    if (matched) {
      openInDocEditor(matched);
      return;
    }
    setActiveDocTarget({ templateId: normalized });
    navigate("docs");
  };

  const handleReviewSprint = async (sprintNo: number) => {
    if (!currentSessionId || reviewingSprintNo != null) return;
    setReviewingSprintNo(sprintNo);
    try {
      const result = await simulationService.reviewSprint(currentSessionId, sprintNo, "", true);
      await loadArtifactsData();
      if (result.chairReply || String(result.status || "").toLowerCase() === "finalized") {
        toast.success(`AI đã chấm xong Review Sprint ${sprintNo}! Xem nhận xét ngay bên dưới.`);
      } else {
        toast.info(`Đã gửi Review Sprint ${sprintNo}. Kiểm tra lại kết quả sau ít giây.`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Không thể chạy Review Sprint.");
    } finally {
      setReviewingSprintNo(null);
    }
  };

  const handleFinalSubmit = async () => {
    if (isWorkspaceReadOnly) {
      navigate("assessment");
      return;
    }
    if (!currentSessionId) {
      toast.warning("Vui lòng mở một phiên thực hành từ Thư viện kịch bản trước khi nộp bài nghiệm thu.");
      return;
    }
    if (!readiness.ready) {
      toast.warning(
        readiness.reason ||
          "Cần nộp đủ tài liệu bắt buộc và hoàn tất bấm Review Sprint cho tất cả các Sprint trước khi nộp bài nghiệm thu."
      );
      if (!readiness.allSprintsFinalized) {
        setTab("Kết quả Review Sprint");
      }
      return;
    }

    const ok = await systemConfirm(
      "Xác nhận nộp bài nghiệm thu (Final Submit)? Hệ thống sẽ chốt hoàn tất phiên thực hành và chuyển sang trang Nghiệm thu để AI BABOK & Chuyên gia chấm điểm.",
      {
        title: "Nộp bài nghiệm thu (Final Submit)",
        confirmLabel: "Nộp bài nghiệm thu",
        tone: "info",
      }
    );
    if (!ok) return;

    setIsFinalSubmitting(true);
    try {
      try {
        await simulationService.completeSession(currentSessionId);
      } catch (err) {
        if (!(err instanceof ApiError && (err.status === 409 || err.status === 400))) {
          throw err;
        }
      }
      if (latestSubmissionId) {
        setCurrentSubmissionId(latestSubmissionId);
      }
      setCurrentSessionStatus("Completed");
      bumpWorkspaceEpoch();
      toast.success("Đã nộp bài nghiệm thu thành công! Đang chuyển sang trang Nghiệm thu...");
      navigate("assessment");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Không thể chốt nộp bài nghiệm thu.");
    } finally {
      setIsFinalSubmitting(false);
    }
  };

  const headerDesc = currentSessionId
    ? `Hồ sơ gắn với kịch bản «${currentScenarioTitle || "Đang thực hành"}» · Phiên #${currentSessionId}. Không dùng chung dữ liệu với kịch bản khác.`
    : "Chưa chọn phiên thực hành. Hãy mở một kịch bản trong Thư viện để đồng bộ gói tài liệu bàn giao.";

  return (
    <div className="w-full pb-6">
      <PageHeader
        eyebrow="Bước 4/5 · Sản phẩm bàn giao BA (Artifacts & Deliverables)"
        title="Bộ tài liệu bàn giao (Hồ sơ bàn giao BA)"
        description={headerDesc}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => void handleFinalSubmit()}
              disabled={isFinalSubmitting || !currentSessionId}
              title={
                isWorkspaceReadOnly
                  ? "Phiên đã nghiệm thu — mở báo cáo Nghiệm thu"
                  : readiness.ready
                    ? "Chốt hoàn tất phiên và chuyển sang Nghiệm thu AI BABOK & Chuyên gia"
                    : readiness.reason || "Cần nộp đủ tài liệu bắt buộc và hoàn tất Review Sprint"
              }
              className={classNames(
                "gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-60",
                isWorkspaceReadOnly
                  ? "bg-navy hover:bg-navy-light"
                  : "bg-emerald-600 hover:bg-emerald-700"
              )}
            >
              {isFinalSubmitting ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <ClipboardCheck size={15} />
              )}
              {isWorkspaceReadOnly
                ? "Xem báo cáo Nghiệm thu →"
                : isFinalSubmitting
                  ? "Đang chốt nghiệm thu..."
                  : "Nộp bài nghiệm thu (Final Submit)"}
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate("docs")}
              className="gap-1.5 rounded-xl border-slate/20 bg-white px-4 py-2 text-xs font-semibold text-navy hover:bg-mist/30"
            >
              <FileEdit size={15} /> Soạn Docs
            </Button>
          </div>
        }
      />

      {/* Clean 2-tab bar */}
      <div className="mt-3 mb-5 flex shrink-0 flex-wrap items-center gap-1.5 rounded-2xl border border-slate/15 bg-white p-1.5 shadow-2xs">
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={classNames(
              "shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs transition-all cursor-pointer",
              tab === item
                ? "bg-navy font-bold text-white shadow-xs"
                : "font-semibold text-slate hover:bg-mist/30 hover:text-navy"
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === "Gói tài liệu bàn giao" && (
        <DeliverablesListCard
          items={deliverables}
          loading={loading}
          isReadOnly={isWorkspaceReadOnly}
          onOpenDoc={openInDocEditor}
        />
      )}

      {tab === "Kết quả Review Sprint" && (
        <SprintReviewResultsCard
          sprintBoard={sprintBoard}
          readiness={readiness}
          reviewingSprintNo={reviewingSprintNo}
          isWorkspaceReadOnly={isWorkspaceReadOnly}
          onReviewSprint={handleReviewSprint}
          onOpenDelByCode={openDelByCode}
          onFinalSubmit={() => void handleFinalSubmit()}
          navigate={navigate}
        />
      )}
    </div>
  );
}

function DeliverablesListCard({
  items,
  loading,
  isReadOnly,
  onOpenDoc,
}: {
  items: Deliverable[];
  loading: boolean;
  isReadOnly: boolean;
  onOpenDoc: (item: Deliverable) => void;
}) {
  const requiredItems = items.filter((i) => i.required);
  const targetItems = requiredItems.length > 0 ? requiredItems : items;
  const submittedTargetCount = targetItems.filter((i) => i.status === "submitted").length;
  const targetPct =
    targetItems.length > 0 ? Math.round((submittedTargetCount / targetItems.length) * 100) : 0;

  return (
    <Card className="overflow-hidden border-slate/15 bg-white">
      <div className="flex flex-col gap-3 border-b border-slate/10 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-navy">Gói tài liệu bàn giao trong phiên thực hành</h2>
          <p className="mt-1 text-xs leading-5 text-slate">
            Nhãn «Bắt buộc» lấy từ template gắn lộ trình sprint của kịch bản (không gắn cứng DEL-01..07). Chỉ tài liệu đã nộp trong Workspace mới có tệp và phiên bản hợp lệ.
          </p>
        </div>
        <span
          className={classNames(
            "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-bold",
            targetItems.length > 0 && submittedTargetCount === targetItems.length
              ? "bg-emerald-50 text-emerald-700"
              : "bg-amber-50 text-amber-800"
          )}
        >
          {submittedTargetCount}/{targetItems.length}{" "}
          {requiredItems.length > 0 ? "tài liệu bắt buộc đã nộp" : "tài liệu đã nộp"} ({targetPct}%)
        </span>
      </div>

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 p-10 text-xs text-slate">
          <Loader2 size={16} className="animate-spin text-navy" />
          Đang tải danh mục tài liệu bàn giao...
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate">
          Chưa có biểu mẫu tài liệu bàn giao nào trên hệ thống. Hãy kiểm tra lại kết nối hoặc chọn một kịch bản thực hành.
        </div>
      ) : (
        <div className="divide-y divide-slate/10">
          {items.map((item) => {
            const isSubmitted = item.status === "submitted";
            const isDraft = item.status === "draft";

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpenDoc(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenDoc(item);
                  }
                }}
                className={classNames(
                  "flex flex-col gap-4 px-6 py-5 transition-colors sm:flex-row sm:items-center sm:justify-between cursor-pointer",
                  isSubmitted ? "bg-emerald-50/15 hover:bg-emerald-50/35" : "bg-white hover:bg-mist/15"
                )}
              >
                <div className="flex items-start gap-4 min-w-0">
                  <span
                    className={classNames(
                      "mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-2xl",
                      isSubmitted
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500"
                    )}
                  >
                    <FileText size={18} />
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-slate">{item.id}</span>
                      {item.required ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                          Bắt buộc
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                          Tùy chọn
                        </span>
                      )}
                      {isSubmitted ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          Đã nộp
                        </span>
                      ) : isDraft ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                          Bản nháp
                        </span>
                      ) : (
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold text-rose-600">
                          Chưa nộp
                        </span>
                      )}
                    </div>

                    <h3 className="mt-1.5 text-sm font-bold text-navy">{item.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate line-clamp-2">{item.purpose}</p>

                    <div className="mt-1.5 text-[11px]">
                      {isSubmitted ? (
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <strong className="font-semibold text-emerald-700">
                            Đã nộp (v{item.versionNo || 1})
                          </strong>
                          <span className="text-slate/50">·</span>
                          <span className="font-mono text-slate">
                            Phiên bản v{item.versionNo || 1}.0
                          </span>
                          {item.submittedDateLabel && (
                            <>
                              <span className="text-slate/50">·</span>
                              <span className="text-slate">
                                Nộp ngày {item.submittedDateLabel}
                              </span>
                            </>
                          )}
                        </span>
                      ) : isDraft ? (
                        <span className="italic text-amber-800">Đã lưu bản nháp · Chưa nộp bài</span>
                      ) : (
                        <span className="italic text-slate/80">Chưa nộp bài</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 sm:pl-4">
                  {isReadOnly ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDoc(item);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-navy transition hover:bg-slate-50 cursor-pointer"
                    >
                      <FileText size={13} /> Xem tài liệu
                    </button>
                  ) : isSubmitted || isDraft ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDoc(item);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50/50 px-4 py-1.5 text-xs font-semibold text-[#1d4ed8] transition hover:bg-sky-100/70 cursor-pointer"
                    >
                      <FileEdit size={13} /> Chỉnh sửa
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDoc(item);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50/70 px-4 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100 cursor-pointer"
                    >
                      <ArrowRight size={13} /> Soạn bài
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function SprintReviewResultsCard({
  sprintBoard,
  readiness,
  reviewingSprintNo,
  isWorkspaceReadOnly,
  onReviewSprint,
  onOpenDelByCode,
  onFinalSubmit,
  navigate,
}: {
  sprintBoard: SprintBoardDto | null;
  readiness: AiGradeReadiness;
  reviewingSprintNo: number | null;
  isWorkspaceReadOnly: boolean;
  onReviewSprint: (sprintNo: number) => void;
  onOpenDelByCode: (code: string) => void;
  onFinalSubmit: () => void;
  navigate: (route: RouteKey) => void;
}) {
  const sprints = sprintBoard?.sprints ?? [];

  return (
    <div className="space-y-5">
      <Card className="p-6 border-slate/15 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-navy">Kết quả Review Sprint (Phản biện AI theo lộ trình)</h2>
            <p className="mt-1 text-xs leading-5 text-slate">
              Trước khi bấm <strong>Review Sprint</strong>, bạn có thể sửa và nộp lại tài liệu bao nhiêu lần tùy thích. Khi bấm <strong>Review Sprint</strong>, AI sẽ chấm dựa trên bản nộp mới nhất của các tài liệu bắt buộc.
            </p>
          </div>
          <Badge tone={readiness.allSprintsFinalized ? "green" : "amber"}>
            {readiness.finalizedSprints}/{readiness.totalSprints || sprints.length} Sprint đã chốt
          </Badge>
        </div>

        {sprints.length === 0 ? (
          <div className="mt-5 rounded-xl border border-slate/15 bg-offwhite/60 p-6 text-center text-xs text-slate">
            Chưa có lộ trình Sprint cho phiên hiện tại. Hãy vào mục <strong>Phỏng vấn</strong> để đồng bộ phiên thực hành.
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {sprints.map((sp) => {
              const isFinalized = String(sp.status || "").trim().toLowerCase() === "finalized";
              const isCurrent = sprintBoard?.currentSprintNo === sp.sprintNo;
              const requiredCodes = sp.requiredTemplateCodes ?? [];
              const missingCodes = new Set(
                (sp.missingTemplateCodes ?? [])
                  .map((c) => String(c || "").trim().toUpperCase())
                  .filter(Boolean)
              );
              const docsReady = missingCodes.size === 0;
              const isBusyThis = reviewingSprintNo === sp.sprintNo;

              return (
                <div
                  key={sp.sprintNo}
                  className={classNames(
                    "rounded-2xl border p-4 transition",
                    isFinalized
                      ? "border-emerald-200 bg-emerald-50/25"
                      : isCurrent
                        ? "border-navy/25 bg-white shadow-2xs"
                        : "border-slate/15 bg-offwhite/40"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-navy px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          SPRINT {sp.sprintNo}
                        </span>
                        <h3 className="text-sm font-bold text-navy">{sp.name}</h3>
                      </div>
                      {sp.focus && <p className="mt-1 text-xs leading-5 text-slate">{sp.focus}</p>}
                    </div>
                    <Badge
                      tone={
                        isFinalized
                          ? "green"
                          : isCurrent && docsReady
                            ? "navy"
                            : isCurrent
                              ? "amber"
                              : "gray"
                      }
                    >
                      {isFinalized
                        ? "Đã Review AI"
                        : isCurrent
                          ? docsReady
                            ? "Sẵn sàng Review"
                            : "Thiếu tài liệu"
                          : "Chờ Sprint trước"}
                    </Badge>
                  </div>

                  {requiredCodes.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-semibold text-slate">Tài liệu yêu cầu:</span>
                      {requiredCodes.map((rawCode) => {
                        const code = String(rawCode || "").trim().toUpperCase();
                        if (!code) return null;
                        const isMissing = missingCodes.has(code);
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => onOpenDelByCode(code)}
                            title={
                              isMissing
                                ? `Bấm để mở Docs và nộp ${code}`
                                : `Bấm để mở Docs sửa hoặc nộp lại ${code}`
                            }
                            className={classNames(
                              "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition cursor-pointer",
                              isMissing
                                ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            )}
                          >
                            {isMissing ? "!" : "✓"} {code}
                            <span className="font-sans text-[10px] font-semibold">
                              {isMissing ? "· Chưa nộp" : "· Đã nộp"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {isFinalized && (sp.chairReply || (sp.improvementNotes?.length ?? 0) > 0) && (
                    <div className="mt-3.5 space-y-2 rounded-xl border border-emerald-200/80 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                          Nhận xét AI{sp.chairSpeakerName ? ` · ${sp.chairSpeakerName}` : ""}
                        </p>
                        {sprintBoard?.projectFinalized && sp.score != null && (
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800">
                            {Math.round(Number(sp.score))}/100
                          </span>
                        )}
                      </div>
                      {sp.chairReply && (
                        <p className="whitespace-pre-wrap text-xs leading-6 text-navy">
                          {sanitizeMidSprintReply(sp.chairReply, Boolean(sprintBoard?.projectFinalized))}
                        </p>
                      )}
                      {(sp.improvementNotes?.length ?? 0) > 0 && (
                        <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-slate">
                          {sp.improvementNotes!.map((note, idx) => (
                            <li key={`${sp.sprintNo}-${idx}`}>{note}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {!isFinalized && isCurrent && !sprintBoard?.projectFinalized && !isWorkspaceReadOnly && (
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate/10 pt-3">
                      <p className="text-[11px] text-slate">
                        {docsReady
                          ? "Đã nộp đủ tài liệu cho Sprint này. Bấm Review Sprint khi bạn muốn AI chấm."
                          : `Cần nộp đủ: ${Array.from(missingCodes).join(", ")} trước khi bấm Review Sprint.`}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!docsReady || reviewingSprintNo != null}
                        onClick={() => onReviewSprint(sp.sprintNo)}
                        className="gap-1.5 bg-navy text-xs font-bold text-white hover:bg-navy-light disabled:opacity-50"
                      >
                        {isBusyThis ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Sparkles size={14} />
                        )}
                        {isBusyThis ? "AI đang chấm Sprint..." : `Review Sprint ${sp.sprintNo}`}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {readiness.ready && (
        <Card className="border-emerald-200 bg-emerald-50/50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 size={18} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-navy">
                  Đã hoàn tất tất cả các Sprint — Sẵn sàng nộp bài nghiệm thu
                </h3>
                <p className="mt-0.5 text-xs text-slate">
                  {sprintBoard?.finalEvaluation?.summary ||
                    "Bấm «Nộp bài nghiệm thu (Final Submit)» để chốt phiên và mở bảng chấm điểm AI BABOK & Chuyên gia."}
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={isWorkspaceReadOnly ? () => navigate("assessment") : onFinalSubmit}
              className="gap-2 bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <ClipboardCheck size={15} />
              {isWorkspaceReadOnly ? "Xem báo cáo Nghiệm thu →" : "Nộp bài nghiệm thu (Final Submit)"}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
