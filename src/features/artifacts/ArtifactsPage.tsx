import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck, Clock3, Edit3, Eye, FileCheck2, FileText, History, Link2, MessageSquareText, Sparkles, UploadCloud, Wand2, Loader2, Send, Save } from "lucide-react";
import { useState, useEffect } from "react";
import { PageHeader } from "../../components/common/PageHeader";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ProgressBar } from "../../components/ui/ProgressBar";
import type { RouteKey } from "../../types/models";
import { classNames } from "../../utils/format";
import { toast } from "../../utils/systemToast";
import { useApp } from "../../contexts/AppContext";
import {
  artifactService,
  type ArtifactDto,
  type ArtifactTemplateDto,
  type ArtifactVersionDto,
} from "../../services/artifactService";
import { simulationService, type SprintBoardDto } from "../../services/simulationService";
import { assessmentService, type FinalSubmissionReportDto } from "../../services/assessmentService";
import { getAiGradeReadiness, type AiGradeReadiness } from "../../utils/aiGradeReadiness";

const tabs = [
  "Gói tài liệu bàn giao",
  "Tải lên & Quản lý phiên bản",
  "AI & Chuyên gia phản biện",
  "Nghiệm thu phiên học",
] as const;
type Tab = typeof tabs[number];

type DeliverableStatus = "approved" | "submitted" | "needs-revision" | "ai-reviewed" | "missing";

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

function escapePlainToHtml(text: string): string {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const blocks = escaped.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  if (blocks.length === 0) return "<p></p>";
  return blocks.map((b) => `<p>${b.replace(/\n/g, "<br/>")}</p>`).join("");
}

function buildStructuredPayload(
  plainText: string,
  changeNote: string,
  existingStructuredJson?: string | null,
  existingPlainText?: string | null
): string {
  const trimmedNext = plainText.trim();
  const trimmedPrev = (existingPlainText || "").trim();
  if (trimmedNext === trimmedPrev && existingStructuredJson?.trim()) {
    try {
      const parsed = JSON.parse(existingStructuredJson) as Record<string, unknown>;
      if (
        (typeof parsed.html === "string" && parsed.html.trim().length > 0) ||
        parsed.type === "doc" ||
        parsed.json
      ) {
        return JSON.stringify({
          ...parsed,
          changeNote: changeNote || (parsed.changeNote as string | undefined) || "Nộp tài liệu bàn giao",
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      /* fall through to plain-to-html pack */
    }
  }
  return JSON.stringify({
    format: "tiptap-html-v1",
    html: escapePlainToHtml(plainText),
    changeNote: changeNote || "Cập nhật tài liệu bàn giao",
    content: plainText,
    timestamp: new Date().toISOString(),
  });
}

function formatSubmittedDate(iso?: string | null): string {
  if (!iso) return "Đã nộp bài";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Đã nộp bài";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `Nộp ngày ${dd}/${mm}/${yyyy}`;
}

interface Deliverable {
  id: string;
  title: string;
  purpose: string;
  files: string;
  formats: string;
  version: string;
  status: DeliverableStatus;
  evidence: string;
  reviewer: string;
  required: boolean;
  sprintNumbers?: number[];
  artifactTemplateId?: number;
  backendArtifactId?: number;
}

const statusBadge = (status: DeliverableStatus) => {
  if (status === "approved") return <Badge tone="green">Đã phê duyệt</Badge>;
  if (status === "submitted") return <Badge tone="green">Đã nộp bài</Badge>;
  if (status === "needs-revision") return <Badge tone="amber">Bản nháp</Badge>;
  if (status === "ai-reviewed") return <Badge tone="navy">AI đã phản biện</Badge>;
  return <Badge tone="red">Chưa nộp</Badge>;
};

export function ArtifactsPage({ navigate }: { navigate: (route: RouteKey) => void }) {
  const { currentSessionId, setActiveDocTarget, isWorkspaceReadOnly } = useApp();
  const [tab, setTab] = useState<Tab>("Gói tài liệu bàn giao");
  const [selectedId, setSelectedId] = useState("");
  const [singleDelMode, setSingleDelMode] = useState(false);
  const [deliverablesList, setDeliverablesList] = useState<Deliverable[]>([]);
  const [backendArtifacts, setBackendArtifacts] = useState<ArtifactDto[]>([]);
  const [templates, setTemplates] = useState<ArtifactTemplateDto[]>([]);
  const [sprintBoard, setSprintBoard] = useState<SprintBoardDto | null>(null);
  const [finalReport, setFinalReport] = useState<FinalSubmissionReportDto | null>(null);
  const [submittedAtByVersionId, setSubmittedAtByVersionId] = useState<Record<number, string>>({});
  const [reviewingSprintNo, setReviewingSprintNo] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // Tải danh sách templates, artifacts, sprint board và đối chiếu bài nộp thực tế từ backend
  const loadArtifactsData = async (extraSubmittedArtifactId?: number) => {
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

      const tmpls = tmplsRes.status === "fulfilled" && Array.isArray(tmplsRes.value) ? tmplsRes.value : [];
      const arts = artsRes.status === "fulfilled" && Array.isArray(artsRes.value) ? artsRes.value : [];
      const subs = subsRes.status === "fulfilled" && Array.isArray(subsRes.value) ? subsRes.value : [];
      const board = sprintRes.status === "fulfilled" ? sprintRes.value : null;

      setTemplates(tmpls);
      setBackendArtifacts(arts);
      setSprintBoard(board);

      // Đối chiếu các artifact đã có submission thực tế và lấy ngày nộp mới nhất
      const submittedArtifactIds = readSubmittedArtifactIds(currentSessionId);
      const versionSubMap = new Map<number, string>();
      for (const s of subs) {
        if (!s.artifactVersionId) continue;
        const prev = versionSubMap.get(s.artifactVersionId);
        if (!prev || (s.submittedAt && new Date(s.submittedAt).getTime() > new Date(prev).getTime())) {
          versionSubMap.set(s.artifactVersionId, s.submittedAt);
        }
      }
      setSubmittedAtByVersionId(Object.fromEntries(versionSubMap.entries()));

      // Kiểm tra trạng thái báo cáo đánh giá tổng thể (AI BABOK / Chuyên gia) nếu đã có submission
      if (subs.length > 0) {
        const latestSub = [...subs].sort(
          (a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
        )[0];
        if (latestSub?.id) {
          assessmentService
            .getFinalReport(latestSub.id)
            .then((rep) => setFinalReport(rep))
            .catch(() => setFinalReport(null));
        } else {
          setFinalReport(null);
        }
      } else {
        setFinalReport(null);
      }

      // Bản đồ DEL -> các Sprint yêu cầu DEL đó
      const sprintMapByDelCode = new Map<string, number[]>();
      if (board?.sprints) {
        for (const sp of board.sprints) {
          for (const rawCode of sp.requiredTemplateCodes ?? []) {
            const code = String(rawCode || "").trim().toUpperCase();
            if (!code) continue;
            const list = sprintMapByDelCode.get(code) ?? [];
            if (!list.includes(sp.sprintNo)) list.push(sp.sprintNo);
            sprintMapByDelCode.set(code, list);
          }
        }
      }
      const hasSprintRequirements = sprintMapByDelCode.size > 0;

      const submittedAtByArtifactId = new Map<number, string>();
      if (versionSubMap.size > 0 && arts.length > 0) {
        const versionLists = await Promise.allSettled(
          arts.map((a) => artifactService.getArtifactVersions(a.id))
        );
        versionLists.forEach((res, idx) => {
          if (res.status === "fulfilled" && Array.isArray(res.value)) {
            let latestMs = -1;
            let latestIso = "";
            for (const v of res.value) {
              const subIso = versionSubMap.get(v.id);
              if (subIso) {
                submittedArtifactIds.add(arts[idx].id);
                const ms = new Date(subIso).getTime();
                if (!Number.isNaN(ms) && ms >= latestMs) {
                  latestMs = ms;
                  latestIso = subIso;
                }
              }
            }
            if (latestIso) {
              submittedAtByArtifactId.set(arts[idx].id, latestIso);
            }
          }
        });
      }

      // Map real artifacts + uninstantiated templates into Deliverables list
      const mapped: Deliverable[] = [];
      const matchedArtIds = new Set<number>();

      for (const tmpl of tmpls) {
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
        const sprintNumbers = sprintMapByDelCode.get(delCode) ?? sprintMapByDelCode.get(canonicalCode) ?? [];
        const isRequired = hasSprintRequirements ? sprintNumbers.length > 0 : true;

        if (found) {
          matchedArtIds.add(found.id);
          const statusLower = String(found.status || "").toLowerCase();
          const isSubmitted =
            statusLower === "submitted" ||
            statusLower === "reviewed" ||
            statusLower === "finalized" ||
            submittedArtifactIds.has(found.id);
          const submittedIso =
            submittedAtByArtifactId.get(found.id) ||
            (extraSubmittedArtifactId === found.id ? new Date().toISOString() : null) ||
            found.updatedAt ||
            found.createdAt;
          mapped.push({
            id: delCode,
            title: found.title || tmpl.name,
            purpose: tmpl.description || "Tài liệu bàn giao BA chuẩn BABOK® v3.",
            files: `${delCode}_v${found.currentVersionNo ?? 0}.0.json`,
            formats: "JSON · DOCX · PDF",
            version: `v${found.currentVersionNo ?? 0}.0`,
            status: isSubmitted ? "submitted" : "needs-revision",
            evidence: isSubmitted ? formatSubmittedDate(submittedIso) : "Bản nháp trên hệ thống",
            reviewer: "AI Assessor + Chuyên gia",
            required: isRequired,
            sprintNumbers,
            artifactTemplateId: tmpl.id,
            backendArtifactId: found.id,
          });
        } else {
          mapped.push({
            id: canonicalCode,
            title: tmpl.name,
            purpose: tmpl.description || "Mẫu tài liệu bàn giao chuẩn hệ thống.",
            files: "Chưa khởi tạo",
            formats: "JSON · DOCX · PDF",
            version: "—",
            status: "missing",
            evidence: "Chưa tạo bản nháp",
            reviewer: "Chờ học viên tạo",
            required: isRequired,
            sprintNumbers,
            artifactTemplateId: tmpl.id,
          });
        }
      }

      // Include any extra artifacts not tied to listed templates
      for (const art of arts) {
        if (!matchedArtIds.has(art.id)) {
          const delCode = (art.templateCode || `ART-${art.id}`).toUpperCase();
          const sprintNumbers = sprintMapByDelCode.get(delCode) ?? [];
          const isRequired = hasSprintRequirements ? sprintNumbers.length > 0 : true;
          const statusLower = String(art.status || "").toLowerCase();
          const isSubmitted =
            statusLower === "submitted" ||
            statusLower === "reviewed" ||
            statusLower === "finalized" ||
            submittedArtifactIds.has(art.id);
          const submittedIso =
            submittedAtByArtifactId.get(art.id) ||
            (extraSubmittedArtifactId === art.id ? new Date().toISOString() : null) ||
            art.updatedAt ||
            art.createdAt;
          mapped.push({
            id: delCode,
            title: art.title,
            purpose: "Tài liệu bàn giao của phiên thực hành.",
            files: `${(art.templateCode || "ART").toUpperCase()}_v${art.currentVersionNo ?? 0}.0.json`,
            version: `v${art.currentVersionNo ?? 0}.0`,
            formats: "JSON · DOCX · PDF",
            status: isSubmitted ? "submitted" : "needs-revision",
            evidence: isSubmitted ? formatSubmittedDate(submittedIso) : "Bản nháp",
            reviewer: "AI Assessor + Chuyên gia",
            required: isRequired,
            sprintNumbers,
            artifactTemplateId: art.artifactTemplateId,
            backendArtifactId: art.id,
          });
        }
      }

      setDeliverablesList(mapped);
      setSelectedId((prev) =>
        mapped.length > 0 && !mapped.some((m) => m.id === prev) ? mapped[0].id : prev
      );
    } catch (e) {
      console.warn("Could not load artifacts data:", e);
    }
  };

  const readiness = getAiGradeReadiness(sprintBoard);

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
    } catch (err: any) {
      toast.error(err instanceof Error ? err.message : "Không thể chạy Review Sprint.");
    } finally {
      setReviewingSprintNo(null);
    }
  };

  useEffect(() => {
    setSingleDelMode(false);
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

  const selected = deliverablesList.find((item) => item.id === selectedId) ?? deliverablesList[0];
  const selectedBackendArtifact = backendArtifacts.find(
    (a) =>
      (selected?.backendArtifactId != null && a.id === selected.backendArtifactId) ||
      (selected?.artifactTemplateId != null && a.artifactTemplateId === selected.artifactTemplateId) ||
      (a.templateCode || `ART-${a.id}`).toUpperCase() === (selected?.id || "").toUpperCase() ||
      a.title === selected?.title
  );

  const openInDocEditor = (item: Deliverable) => {
    setSelectedId(item.id);
    setActiveDocTarget({
      templateId: item.id,
      artifactId: item.backendArtifactId,
    });
    navigate("docs");
  };

  const openSingleDeliverable = (item: Deliverable) => {
    setSelectedId(item.id);
    setSingleDelMode(true);
    setTab("Tải lên & Quản lý phiên bản");
    document.getElementById("app-main-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleGenerateSampleDraft = async () => {
    if (!currentSessionId) {
      toast.info("Vui lòng bắt đầu phiên thực hành từ Thư viện kịch bản trước khi tạo hồ sơ.");
      return;
    }
    if (templates.length === 0) {
      toast.info("Chưa có mẫu tài liệu (Artifact Templates) nào trên hệ thống.");
      return;
    }
    setIsGenerating(true);
    try {
      for (const tmpl of templates) {
        const exists = backendArtifacts.some((a) => a.artifactTemplateId === tmpl.id);
        if (!exists) {
          await artifactService.createSessionArtifact(currentSessionId, {
            artifactTemplateId: tmpl.id,
            title: tmpl.name,
          });
        }
      }
      await loadArtifactsData();
      toast.success("Đã khởi tạo hồ sơ bàn giao thành công!");
    } catch (err: any) {
      toast.error(`Lỗi khi khởi tạo hồ sơ: ${err?.message || "Không xác định"}`);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="w-full pb-6">
      <PageHeader
        eyebrow="Bước 4/5 · Sản phẩm bàn giao BA (Artifacts & Deliverables)"
        title="Bộ tài liệu bàn giao (BA Artifacts)"
        description="Nộp, quản lý phiên bản và nhận phản biện đa chiều từ AI và chuyên gia dựa trên bằng chứng thu thập thực tế."
        actions={
          <>
            {!isWorkspaceReadOnly && (
              <button
                onClick={handleGenerateSampleDraft}
                disabled={isGenerating}
                className="flex items-center gap-1.5 rounded-xl border border-brass/40 bg-brass/10 px-3 py-2 text-xs font-bold text-navy hover:bg-brass/25 transition shadow-xs disabled:opacity-50"
              >
                <Wand2 size={15} className="text-brass" />
                {isGenerating ? "AI đang tạo bản nháp mẫu..." : "⚡ Nạp nhanh tài liệu mẫu (1-Click)"}
              </button>
            )}
            <Button variant="secondary" onClick={() => navigate("analysis")} className="border-slate/20 text-xs">
              <Eye size={16} /> Trung tâm Phân tích
            </Button>
            <Button
              onClick={() => {
                setSingleDelMode(false);
                setTab("Tải lên & Quản lý phiên bản");
              }}
              className="bg-navy text-xs font-semibold hover:bg-navy-light"
            >
              <UploadCloud size={16} /> Tải lên bản mới
            </Button>
            <Button onClick={() => navigate("assessment")} className="bg-brass text-navy-deep text-xs font-bold hover:bg-brass-light gap-1.5 shadow-sm">
              <ClipboardCheck size={16} /> Đánh giá năng lực →
            </Button>
          </>
        }
      />

      {/* Tabs navigation */}
      <div className="mb-5 flex shrink-0 flex-wrap items-center gap-1.5 rounded-2xl border border-slate/15 bg-white p-1.5 shadow-xs">
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => {
              setSingleDelMode(false);
              setTab(item);
            }}
            className={classNames(
              "shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer",
              tab === item
                ? "bg-navy text-white shadow-xs"
                : "text-slate hover:bg-mist/30 hover:text-navy"
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === "Gói tài liệu bàn giao" && (
        <DeliverableList
          items={deliverablesList}
          selectedId={selectedId}
          readiness={readiness}
          onEdit={openSingleDeliverable}
          onOpenReviewTab={() => {
            setSingleDelMode(false);
            setTab("AI & Chuyên gia phản biện");
          }}
        />
      )}
      {tab === "Tải lên & Quản lý phiên bản" && (
        <UploadWorkspace
          items={deliverablesList}
          selected={selected}
          singleDelMode={singleDelMode}
          submittedAtByVersionId={submittedAtByVersionId}
          onSelect={setSelectedId}
          onEditA4={openInDocEditor}
          onBackToList={() => {
            setSingleDelMode(false);
            setTab("Gói tài liệu bàn giao");
            document.getElementById("app-main-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onSubmittedDone={() => {
            setSingleDelMode(false);
            setTab("Gói tài liệu bàn giao");
            document.getElementById("app-main-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
          }}
          backendArtifact={selectedBackendArtifact}
          currentSessionId={currentSessionId}
          onRefresh={(submittedArtifactId?: number) => loadArtifactsData(submittedArtifactId)}
        />
      )}
      {tab === "AI & Chuyên gia phản biện" && (
        <ReviewWorkspace
          navigate={navigate}
          items={deliverablesList}
          sprintBoard={sprintBoard}
          readiness={readiness}
          finalReport={finalReport}
          reviewingSprintNo={reviewingSprintNo}
          isWorkspaceReadOnly={isWorkspaceReadOnly}
          onReviewSprint={handleReviewSprint}
          onOpenDelByCode={(code) => {
            const matched = deliverablesList.find(
              (d) => d.id.toUpperCase() === code.trim().toUpperCase()
            );
            if (matched) openSingleDeliverable(matched);
            else {
              setSingleDelMode(false);
              setTab("Gói tài liệu bàn giao");
            }
          }}
        />
      )}
      {tab === "Nghiệm thu phiên học" && (
        <CompletionGate
          navigate={navigate}
          items={deliverablesList}
          sprintBoard={sprintBoard}
          readiness={readiness}
          onGoToReviewSprint={() => {
            setSingleDelMode(false);
            setTab("AI & Chuyên gia phản biện");
          }}
          onGoToDeliverables={() => {
            setSingleDelMode(false);
            setTab("Gói tài liệu bàn giao");
          }}
        />
      )}
    </div>
  );
}

function DeliverableList({
  items,
  selectedId,
  readiness,
  onEdit,
  onOpenReviewTab,
}: {
  items: Deliverable[];
  selectedId: string;
  readiness: AiGradeReadiness;
  onEdit: (item: Deliverable) => void;
  onOpenReviewTab: () => void;
}) {
  const approvedCount = items.filter((i) => i.status === "approved" || i.status === "submitted" || i.status === "ai-reviewed").length;
  const reviewingCount = items.filter((i) => i.status === "needs-revision").length;
  const missingCount = items.filter((i) => i.status === "missing").length;
  const pct = items.length > 0 ? Math.round((approvedCount / items.length) * 100) : 0;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="overflow-hidden border-slate/15">
        <div className="flex flex-col gap-3 border-b border-slate/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-navy">Danh mục tài liệu bàn giao BA</h2>
            <p className="text-xs text-slate">Bấm trực tiếp vào từng tài liệu để mở trang chỉnh sửa và nộp riêng tài liệu đó ({items.length} mục)</p>
          </div>
          <Badge tone={approvedCount === items.length && items.length > 0 ? "green" : "amber"}>
            {approvedCount}/{items.length} tài liệu đã nộp/duyệt
          </Badge>
        </div>

        <div className="divide-y divide-slate/10">
          {items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate">
              Chưa có tài liệu bàn giao nào được cấu hình hoặc khởi tạo. Hãy bấm <strong>&quot;⚡ Nạp nhanh tài liệu mẫu (1-Click)&quot;</strong> sau khi bắt đầu phiên học.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => onEdit(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onEdit(item);
                  }
                }}
                className={classNames(
                  "grid w-full cursor-pointer gap-4 p-5 text-left transition-colors md:grid-cols-[1fr_160px_170px] md:items-center",
                  selectedId === item.id ? "bg-mist/30" : "bg-white hover:bg-mist/15"
                )}
              >
                <div className="flex gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy/10 text-navy">
                    <FileText size={20} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate">{item.id}</span>
                      {item.required ? (
                        <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
                          Bắt buộc
                        </span>
                      ) : (
                        <span className="rounded-md bg-slate/10 px-2 py-0.5 text-[10px] font-bold text-slate uppercase">
                          Tùy chọn
                        </span>
                      )}
                      {item.sprintNumbers && item.sprintNumbers.length > 0 && (
                        <span className="rounded-md bg-navy/10 px-2 py-0.5 text-[10px] font-bold text-navy">
                          {item.sprintNumbers.map((n) => `Sprint ${n}`).join(" · ")}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-navy">{item.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate line-clamp-2">{item.purpose}</p>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-medium text-slate">Tệp hiện tại</p>
                  <p className="mt-1 break-words font-mono text-xs font-semibold text-navy">{item.files}</p>
                </div>

                <div className="flex flex-col gap-1.5 md:items-end">
                  <div className="flex items-center gap-2 md:justify-end">
                    {statusBadge(item.status)}
                  </div>
                  <p className="text-[11px] text-slate">{item.evidence}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      <aside className="space-y-5">
        <Card className="p-5 border-slate/15">
          <p className="text-xs font-bold uppercase tracking-wider text-slate">Tiến độ hoàn thiện hồ sơ</p>
          <div className="mt-3 flex items-end justify-between">
            <strong className="text-4xl font-bold text-navy">{pct}%</strong>
            <span className="text-xs font-semibold text-slate">{approvedCount}/{items.length} tài liệu đã nộp</span>
          </div>
          <div className="mt-4">
            <ProgressBar value={pct} />
          </div>

          <div className="mt-5 space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-slate">Đã nộp / AI đã phản biện</span>
              <strong className="font-bold text-emerald-700">{approvedCount}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate">Đang soạn / Bản nháp</span>
              <strong className="font-bold text-amber-700">{reviewingCount}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate">Chưa khởi tạo</span>
              <strong className="font-bold text-rose-700">{missingCount}</strong>
            </div>
            {readiness.totalSprints > 0 && (
              <div className="flex justify-between border-t border-slate/10 pt-2.5">
                <span className="text-slate">Review Sprint đã chốt</span>
                <strong className="font-bold text-navy">
                  {readiness.finalizedSprints}/{readiness.totalSprints} Sprint
                </strong>
              </div>
            )}
          </div>

          <Button onClick={onOpenReviewTab} className="mt-6 w-full justify-center gap-2 bg-navy text-xs font-semibold hover:bg-navy-light">
            <Sparkles size={15} /> Chấm &amp; Review Sprint →
          </Button>
        </Card>

        <Card className="p-5 border-slate/15">
          <h2 className="text-sm font-bold text-navy">Quy trình nộp &amp; chấm hồ sơ</h2>
          <ul className="mt-3 space-y-2.5 text-xs leading-5 text-slate">
            <li>• Bấm trực tiếp vào từng tài liệu để chỉnh sửa nhanh hoặc mở Trình soạn thảo A4.</li>
            <li>• Nộp bài chỉ lưu phiên bản mới nhất vào Hồ sơ — <strong>có thể sửa &amp; nộp lại nhiều lần tự do</strong>.</li>
            <li>• Hệ thống không tự chấm lúc nộp; khi muốn được chấm hãy bấm <strong>Review Sprint</strong>.</li>
            <li>• Sau khi chốt Review Sprint cho toàn bộ Sprint, chuyển sang <strong>Đánh giá năng lực</strong> để chấm BABOK &amp; gửi Chuyên gia.</li>
          </ul>
        </Card>
      </aside>
    </div>
  );
}

function UploadWorkspace({
  items,
  selected,
  singleDelMode = false,
  submittedAtByVersionId,
  onSelect,
  onEditA4,
  onBackToList,
  onSubmittedDone,
  backendArtifact,
  currentSessionId,
  onRefresh,
}: {
  items: Deliverable[];
  selected?: Deliverable;
  singleDelMode?: boolean;
  submittedAtByVersionId: Record<number, string>;
  onSelect: (id: string) => void;
  onEditA4: (item: Deliverable) => void;
  onBackToList?: () => void;
  onSubmittedDone?: () => void;
  backendArtifact?: ArtifactDto;
  currentSessionId: number | null;
  onRefresh: (submittedArtifactId?: number) => Promise<void> | void;
}) {
  const { setCurrentSubmissionId, isWorkspaceReadOnly } = useApp();
  const [changeNote, setChangeNote] = useState("");
  const [draftContent, setDraftContent] = useState(backendArtifact?.draftPlainTextContent || "");
  const [versions, setVersions] = useState<ArtifactVersionDto[]>([]);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isFreezing, setIsFreezing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setDraftContent(backendArtifact?.draftPlainTextContent || "");
    setChangeNote("");
    if (backendArtifact?.id) {
      artifactService
        .getArtifactVersions(backendArtifact.id)
        .then((vList) => setVersions(vList))
        .catch(() => setVersions([]));
    } else {
      setVersions([]);
    }
  }, [backendArtifact?.id, backendArtifact?.draftPlainTextContent, selected?.id]);

  const ensureBackendArtifactId = async (): Promise<number | null> => {
    if (backendArtifact?.id) return backendArtifact.id;
    if (!currentSessionId || !selected?.artifactTemplateId) return null;
    const created = await artifactService.createSessionArtifact(currentSessionId, {
      artifactTemplateId: selected.artifactTemplateId,
      title: selected.title,
    });
    return created.id;
  };

  const handleSaveDraft = async () => {
    if (isWorkspaceReadOnly) return;
    setIsSavingDraft(true);
    try {
      const artId = await ensureBackendArtifactId();
      if (!artId) {
        toast.info("Vui lòng bắt đầu phiên thực hành trước khi lưu bản nháp.");
        return;
      }
      const structuredJson = buildStructuredPayload(
        draftContent,
        changeNote,
        backendArtifact?.draftStructuredContentJson,
        backendArtifact?.draftPlainTextContent
      );
      await artifactService.updateDraft(artId, {
        draftPlainTextContent: draftContent,
        draftStructuredContentJson: structuredJson,
      });
      toast.success(`Đã lưu bản nháp cho ${selected?.title || "tài liệu"}!`);
      await onRefresh();
    } catch (e: any) {
      toast.error(`Lỗi lưu nháp: ${e.message}`);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleFreezeVersion = async () => {
    if (isWorkspaceReadOnly) return;
    setIsFreezing(true);
    try {
      const artId = await ensureBackendArtifactId();
      if (!artId) {
        toast.info("Vui lòng bắt đầu phiên thực hành trước khi đóng băng phiên bản.");
        return;
      }
      const plainText = draftContent.trim() || `Tài liệu ${selected?.title || ""} - ${selected?.id || ""}`;
      const structuredJson = buildStructuredPayload(
        plainText,
        changeNote || "Cập nhật tài liệu bàn giao mới",
        backendArtifact?.draftStructuredContentJson,
        backendArtifact?.draftPlainTextContent
      );
      const v = await artifactService.freezeVersion(artId, {
        plainTextContent: plainText,
        structuredContentJson: structuredJson,
      });
      toast.success(`Đã đóng băng phiên bản v${v.versionNo ?? v.versionNumber}.0 thành công!`);
      const vList = await artifactService.getArtifactVersions(artId);
      setVersions(vList);
      await onRefresh();
    } catch (e: any) {
      toast.error(`Lỗi đóng băng: ${e.message}`);
    } finally {
      setIsFreezing(false);
    }
  };

  const handleSubmitArtifact = async () => {
    if (isWorkspaceReadOnly) return;
    if (!currentSessionId) {
      toast.info("Vui lòng bắt đầu phiên thực hành trước khi nộp bài.");
      return;
    }
    setIsSubmitting(true);
    try {
      const artId = await ensureBackendArtifactId();
      if (!artId) {
        toast.info("Không xác định được hồ sơ tài liệu để nộp.");
        return;
      }

      const plainText = draftContent.trim() || `Tài liệu ${selected?.title || ""} - ${selected?.id || ""}`;
      const structuredJson = buildStructuredPayload(
        plainText,
        changeNote || "Nộp tài liệu bàn giao",
        backendArtifact?.draftStructuredContentJson,
        backendArtifact?.draftPlainTextContent
      );

      await artifactService.updateDraft(artId, {
        draftPlainTextContent: plainText,
        draftStructuredContentJson: structuredJson,
      });

      const frozen = await artifactService.freezeVersion(artId, {
        plainTextContent: plainText,
        structuredContentJson: structuredJson,
      });

      const subRes = await artifactService.submitArtifactVersion(currentSessionId, frozen.id);
      if (subRes?.id) {
        setCurrentSubmissionId(subRes.id);
      }

      window.dispatchEvent(
        new CustomEvent("baves:artifact-submitted", {
          detail: { sessionId: currentSessionId, artifactId: artId },
        })
      );

      toast.success(
        `Đã nộp "${selected?.title || "tài liệu"}" thành công! Bạn có thể sửa & nộp lại nhiều lần; khi muốn chấm hãy bấm Review Sprint.`
      );
      setChangeNote("");
      await onRefresh(artId);
      onSubmittedDone?.();
    } catch (e: any) {
      toast.error(`Lỗi nộp bài: ${e.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!selected) {
    return (
      <Card className="p-8 text-center border-dashed border-slate/20 text-xs text-slate">
        Chưa có tài liệu nào được khởi tạo. Vui lòng chuyển sang tab &quot;Gói tài liệu bàn giao&quot; để khởi tạo từ mẫu hệ thống.
      </Card>
    );
  }

  return (
    <div
      className={classNames(
        singleDelMode ? "space-y-5" : "grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]"
      )}
    >
      {singleDelMode ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate/15 bg-white px-4 py-3 shadow-2xs">
          <Button
            type="button"
            variant="secondary"
            onClick={onBackToList}
            className="gap-1.5 border-slate/20 text-xs font-semibold text-navy hover:bg-mist/30"
          >
            <ArrowLeft size={14} /> Quay lại danh mục tài liệu
          </Button>
          <span className="text-xs text-slate">
            Đang mở riêng: <strong className="font-mono text-navy">{selected.id}</strong> · {selected.title}
          </span>
        </div>
      ) : (
        <Card className="h-fit overflow-hidden border-slate/15">
          <div className="border-b border-slate/10 p-5">
            <h2 className="text-sm font-bold text-navy">Chọn tài liệu cần tải lên</h2>
          </div>
          <div className="p-2 space-y-1">
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={classNames(
                  "flex w-full items-center justify-between rounded-xl p-3 text-left transition-colors cursor-pointer",
                  selected.id === item.id ? "bg-mist/40 font-semibold" : "hover:bg-mist/10"
                )}
              >
                <div>
                  <span className="font-mono text-xs font-bold text-slate">{item.id}</span>
                  <p className="mt-0.5 text-xs font-medium text-navy">{item.title}</p>
                </div>
                {statusBadge(item.status)}
              </button>
            ))}
          </div>
        </Card>
      )}

      <div className="space-y-6">
        <Card className="p-6 border-slate/15">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-bold text-slate">
                {selected.id} · {selected.required ? "Bắt buộc" : "Tùy chọn"}
              </p>
              <h2 className="mt-1 text-lg font-bold text-navy">{selected.title}</h2>
              <p className="mt-1.5 text-xs leading-5 text-slate">{selected.purpose}</p>
            </div>
            {statusBadge(selected.status)}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-mist/30 p-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate">Định dạng hỗ trợ</span>
              <strong className="mt-1 block font-mono text-xs text-navy">{selected.formats}</strong>
            </div>
            <div className="rounded-xl bg-mist/30 p-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate">Người phản biện</span>
              <strong className="mt-1 block text-xs text-navy">{selected.reviewer}</strong>
            </div>
            <div className="rounded-xl bg-mist/30 p-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate">Phiên bản hiện tại</span>
              <strong className="mt-1 block font-mono text-xs text-navy">{selected.version}</strong>
            </div>
          </div>

          {isWorkspaceReadOnly && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
              Phiên đã nghiệm thu — chỉ xem nội dung tài liệu, không thể chỉnh sửa hoặc nộp thêm.
            </div>
          )}

          {/* Draft editor */}
          <div className="mt-6">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-navy">Nội dung bản thảo (Draft Content):</label>
              {backendArtifact && (
                <span className="text-[11px] font-mono text-slate">ID: #{backendArtifact.id} · {backendArtifact.templateCode}</span>
              )}
            </div>
            <textarea
              value={draftContent}
              disabled={isWorkspaceReadOnly}
              onChange={(e) => setDraftContent(e.target.value)}
              className="min-h-32 w-full rounded-xl border border-slate/20 bg-white p-3 text-xs text-navy outline-none focus:border-navy font-sans leading-5 disabled:bg-offwhite disabled:text-slate"
              placeholder="Nhập nội dung đặc tả yêu cầu, tóm tắt giải pháp, quy tắc nghiệp vụ..."
            />
          </div>

          <label className="mt-4 block">
            <span className="text-xs font-bold text-navy">Mô tả những điểm thay đổi trong phiên bản này:</span>
            <textarea
              value={changeNote}
              disabled={isWorkspaceReadOnly}
              onChange={(e) => setChangeNote(e.target.value)}
              className="mt-2 min-h-20 w-full rounded-xl border border-slate/20 bg-white p-3 text-xs text-navy outline-none focus:border-navy disabled:bg-offwhite disabled:text-slate"
              placeholder="Ví dụ: Đã bổ sung ngoại lệ khi khóa sổ kế toán và cập nhật tiêu chí nghiệm thu định lượng cho FR-08..."
            />
          </label>

          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              type="button"
              onClick={() => onEditA4(selected)}
              variant="secondary"
              className="gap-2 border-navy/25 text-xs font-semibold text-navy hover:bg-mist/30"
            >
              <Edit3 size={15} />
              Mở trình soạn thảo A4
            </Button>
            {!isWorkspaceReadOnly && (
              <>
                <Button
                  onClick={handleSaveDraft}
                  disabled={isSavingDraft}
                  variant="secondary"
                  className="gap-2 border-slate/20 text-xs font-semibold text-navy hover:bg-mist/30"
                >
                  {isSavingDraft ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  {isSavingDraft ? "Đang lưu nháp..." : "Lưu bản nháp"}
                </Button>
                <Button
                  onClick={handleFreezeVersion}
                  disabled={isFreezing}
                  className="gap-2 bg-navy text-xs font-semibold hover:bg-navy-light text-white"
                >
                  {isFreezing ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
                  {isFreezing ? "Đang xử lý..." : "Đóng băng phiên bản mới"}
                </Button>
                <Button
                  onClick={handleSubmitArtifact}
                  disabled={isSubmitting}
                  className="gap-2 bg-emerald-700 text-xs font-semibold hover:bg-emerald-800 text-white shadow-xs"
                >
                  {isSubmitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  {isSubmitting ? "Đang nộp..." : "Nộp bài chính thức"}
                </Button>
              </>
            )}
          </div>
          <p className="mt-3 text-[11px] leading-5 text-slate">
            Bạn có thể chỉnh sửa và nộp lại bao nhiêu lần tùy thích. Khi đã sẵn sàng được chấm điểm, bấm <strong>Review Sprint</strong> — hệ thống sẽ chấm bản nộp mới nhất.
          </p>
        </Card>

        {/* Version History */}
        <Card className="overflow-hidden border-slate/15">
          <div className="flex items-center gap-3 border-b border-slate/10 p-5">
            <History className="text-navy" size={20} />
            <h2 className="text-base font-bold text-navy">Lịch sử các phiên bản đã đóng băng</h2>
          </div>
          <div className="divide-y divide-slate/10">
            {versions.length > 0 ? (
              versions.map((ver) => {
                const submittedIso = submittedAtByVersionId[ver.id];
                return (
                  <div key={ver.id} className="grid gap-3 p-5 sm:grid-cols-[90px_1fr_160px] sm:items-center">
                    <strong className="font-mono text-sm font-bold text-navy">v{ver.versionNo ?? ver.versionNumber}.0</strong>
                    <div>
                      <p className="text-xs font-semibold text-navy">
                        {(() => {
                          const txt = ver.plainTextContent || "(Không có nội dung)";
                          return txt.length > 70 ? `${txt.slice(0, 70)}...` : txt;
                        })()}
                      </p>
                      <span className="text-[11px] text-slate">
                        {new Date(ver.createdAt).toLocaleString("vi-VN")} · Đã đóng băng
                      </span>
                    </div>
                    {submittedIso ? (
                      <span className="text-xs font-semibold text-emerald-700 sm:text-right">
                        {formatSubmittedDate(submittedIso)}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-slate sm:text-right">Bản đóng băng</span>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-slate">
                Chưa có phiên bản nào được đóng băng. Bạn có thể bấm &quot;Nộp bài chính thức&quot; để tự động lưu, đóng băng và nộp ngay.
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function ReviewWorkspace({
  navigate,
  items,
  sprintBoard,
  readiness,
  finalReport,
  reviewingSprintNo,
  isWorkspaceReadOnly,
  onReviewSprint,
  onOpenDelByCode,
}: {
  navigate: (route: RouteKey) => void;
  items: Deliverable[];
  sprintBoard: SprintBoardDto | null;
  readiness: AiGradeReadiness;
  finalReport: FinalSubmissionReportDto | null;
  reviewingSprintNo: number | null;
  isWorkspaceReadOnly: boolean;
  onReviewSprint: (sprintNo: number) => void;
  onOpenDelByCode: (code: string) => void;
}) {
  const createdItems = items.filter((i) => i.status !== "missing");
  const submittedItems = items.filter(
    (i) => i.status === "submitted" || i.status === "approved" || i.status === "ai-reviewed"
  );
  const sprints = sprintBoard?.sprints ?? [];
  const hasFinalGrading = Boolean(finalReport?.aiFeedback || finalReport?.expertReview);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Card className="p-6 border-slate/15">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-bold text-slate">
                Chấm điểm theo từng Sprint · Chỉ chấm khi bạn bấm Review Sprint
              </p>
              <h2 className="mt-1 text-base font-bold text-navy">
                Phản biện AI theo Sprint (Review Sprint)
              </h2>
            </div>
            <Badge tone={readiness.allSprintsFinalized ? "green" : "amber"}>
              {readiness.finalizedSprints}/{readiness.totalSprints || sprints.length} Sprint đã chấm
            </Badge>
          </div>

          <p className="mt-2 text-xs leading-5 text-slate">
            Trước khi bấm <strong>Review Sprint</strong>, bạn có thể chỉnh sửa và nộp lại tài liệu bao nhiêu lần tùy thích. Khi bấm <strong>Review Sprint</strong>, AI sẽ chấm dựa trên bản nộp mới nhất của các tài liệu bắt buộc trong Sprint đó.
          </p>

          {sprints.length === 0 ? (
            <div className="mt-5 rounded-xl border border-slate/15 bg-offwhite/60 p-5 text-xs leading-relaxed text-slate">
              Chưa có lộ trình Sprint cho phiên hiện tại. Hãy vào mục <strong>Phỏng vấn</strong> hoặc bắt đầu một phiên thực hành để đồng bộ các Sprint.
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
                        ? "border-emerald-200 bg-emerald-50/30"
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
                        {sp.focus && (
                          <p className="mt-1 text-xs leading-5 text-slate">{sp.focus}</p>
                        )}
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
                        <span className="text-[11px] font-semibold text-slate mr-1">
                          Tài liệu yêu cầu:
                        </span>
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
                                  ? `Bấm để mở và nộp ${code}`
                                  : `Bấm để xem hoặc nộp lại bản mới cho ${code}`
                              }
                              className={classNames(
                                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[11px] font-bold transition cursor-pointer",
                                isMissing
                                  ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                  : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                              )}
                            >
                              {isMissing ? "!" : "✓"} {code}
                              <span className="font-sans font-semibold text-[10px]">
                                {isMissing ? "· Chưa nộp" : "· Đã nộp"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {isFinalized && (sp.chairReply || (sp.improvementNotes?.length ?? 0) > 0) && (
                      <div className="mt-3.5 rounded-xl border border-emerald-200/80 bg-white p-3.5 space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                          Nhận xét AI{sp.chairSpeakerName ? ` · ${sp.chairSpeakerName}` : ""}
                        </p>
                        {sp.chairReply && (
                          <p className="whitespace-pre-wrap text-xs leading-6 text-navy">
                            {sprintBoard?.projectFinalized
                              ? sp.chairReply
                              : sp.chairReply
                                  .replace(/\(?\s*\d{1,3}(?:[.,]\d+)?\s*\/\s*100\s*(điểm)?\s*\)?/gi, "")
                                  .replace(/\d{1,3}(?:[.,]\d+)?\s*điểm/gi, "các điểm cần cải thiện")
                                  .trim()}
                          </p>
                        )}
                        {(sp.improvementNotes?.length ?? 0) > 0 && (
                          <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-slate">
                            {sp.improvementNotes!.map((note, noteIdx) => (
                              <li key={`${sp.sprintNo}-${noteIdx}`}>{note}</li>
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

        <Card className="p-6 border-slate/15">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <MessageSquareText className="text-navy" size={20} />
              <div>
                <h2 className="text-base font-bold text-navy">Đánh giá tổng kết cuối phiên (AI BABOK &amp; Chuyên gia)</h2>
                <p className="text-xs text-slate">Mở sau khi đã hoàn tất Review Sprint tất cả các Sprint</p>
              </div>
            </div>
            <Badge tone={readiness.ready ? "green" : "amber"}>
              {readiness.ready ? "Đã mở khóa" : "Chưa đủ điều kiện"}
            </Badge>
          </div>

          {!readiness.ready ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-900">
              {readiness.reason}
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate/15 bg-offwhite/60 p-3.5">
                <p className="text-[11px] font-semibold text-slate">Điểm AI BABOK đề xuất</p>
                <p className="mt-1 font-mono text-lg font-extrabold text-navy">
                  {finalReport?.aiFeedback?.suggestedScore != null
                    ? `${Math.round(Number(finalReport.aiFeedback.suggestedScore))}/100`
                    : "Chưa chấm — bấm mở trang Đánh giá"}
                </p>
              </div>
              <div className="rounded-xl border border-slate/15 bg-offwhite/60 p-3.5">
                <p className="text-[11px] font-semibold text-slate">Thẩm định Chuyên gia BA</p>
                <p className="mt-1 font-mono text-lg font-extrabold text-navy">
                  {finalReport?.expertReview?.finalScore != null
                    ? `${Math.round(Number(finalReport.expertReview.finalScore))}/100`
                    : "Có thể gửi yêu cầu tại Đánh giá năng lực"}
                </p>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button
              onClick={() => navigate("assessment")}
              className="gap-2 bg-navy text-xs font-bold text-white hover:bg-navy-light"
            >
              <ClipboardCheck size={15} /> Mở trang Chấm điểm AI &amp; Chuyên gia →
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate("simulation")}
              className="gap-2 border-slate/20 text-xs font-semibold text-navy"
            >
              <FileText size={15} /> Quay lại Phỏng vấn
            </Button>
          </div>
        </Card>
      </div>

      <aside className="space-y-5">
        <Card className="p-5 border-slate/15">
          <h2 className="text-sm font-bold text-navy">Quy trình thẩm định hồ sơ</h2>
          <div className="mt-4 space-y-3.5">
            {(
              [
                ["Khởi tạo & soạn thảo tài liệu BA", createdItems.length > 0, `${createdItems.length}/${items.length} mục đã có nội dung`],
                ["Nộp tài liệu (nộp lại nhiều lần tự do)", submittedItems.length > 0, `${submittedItems.length}/${items.length} mục đã nộp`],
                [
                  "Bấm Review Sprint cho toàn bộ Sprint",
                  readiness.allSprintsFinalized,
                  `${readiness.finalizedSprints}/${readiness.totalSprints} Sprint đã chốt`,
                ],
                [
                  "Chấm tổng kết AI BABOK & Chuyên gia",
                  hasFinalGrading,
                  hasFinalGrading ? "Đã có báo cáo đánh giá" : "Mở sau khi chốt hết Sprint",
                ],
              ] as const
            ).map(([label, done, sub], index) => (
              <div key={label} className="flex items-start gap-3">
                <span
                  className={classNames(
                    "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold",
                    done ? "bg-emerald-100 text-emerald-700" : "bg-mist text-slate"
                  )}
                >
                  {done ? <CheckCircle2 size={14} /> : index + 1}
                </span>
                <div>
                  <span className="block text-xs font-semibold text-navy">{label}</span>
                  <span className="text-[11px] text-slate">{sub}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 border-slate/15">
          <div className="flex items-center gap-2 text-brass">
            <Sparkles size={16} />
            <h2 className="text-sm font-bold text-navy">Nguyên lý đánh giá</h2>
          </div>
          <p className="mt-2 text-xs leading-5 text-slate">
            Nộp tài liệu chỉ cập nhật phiên bản trong hồ sơ (không trừ lượt hay chấm sớm). Khi bấm <strong>Review Sprint</strong>, AI đối soát bản nộp mới nhất với nhật ký phỏng vấn và bằng chứng tại Trung tâm Phân tích.
          </p>
          <Button
            variant="secondary"
            onClick={() => navigate("analysis")}
            className="mt-4 w-full justify-center gap-2 border-slate/20 text-xs font-semibold text-navy"
          >
            <Link2 size={15} /> Đối soát lại bằng chứng
          </Button>
        </Card>
      </aside>
    </div>
  );
}

function CompletionGate({
  navigate,
  items,
  sprintBoard,
  readiness,
  onGoToReviewSprint,
  onGoToDeliverables,
}: {
  navigate: (route: RouteKey) => void;
  items: Deliverable[];
  sprintBoard: SprintBoardDto | null;
  readiness: AiGradeReadiness;
  onGoToReviewSprint: () => void;
  onGoToDeliverables: () => void;
}) {
  const totalCount = items.length;
  const createdCount = items.filter((i) => i.status !== "missing").length;
  const submittedCount = items.filter(
    (i) => i.status === "submitted" || i.status === "approved" || i.status === "ai-reviewed"
  ).length;

  const submittedPct = totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0;
  const sprintPct =
    readiness.totalSprints > 0
      ? Math.round((readiness.finalizedSprints / readiness.totalSprints) * 100)
      : 0;
  const currentSprint = sprintBoard?.sprints.find(
    (s) => s.sprintNo === sprintBoard.currentSprintNo
  );
  const currentSprintDocsReady =
    Boolean(currentSprint) &&
    String(currentSprint?.status || "").toLowerCase() !== "finalized" &&
    (currentSprint?.missingTemplateCodes?.length ?? 0) === 0;

  const progressChecks: Array<[string, boolean, string]> = [
    [
      "Đã khởi tạo & soạn thảo tài liệu trong phiên",
      createdCount > 0,
      `${createdCount}/${totalCount} hạng mục đã có nội dung`,
    ],
    [
      "Đã nộp đủ tài liệu bắt buộc của các Sprint",
      readiness.allRequiredDocsSubmitted,
      readiness.allRequiredDocsSubmitted
        ? "Đã nộp đủ toàn bộ tài liệu bắt buộc (vẫn có thể sửa & nộp lại trước khi Review Sprint)"
        : `Còn thiếu: ${readiness.missingDocCodes.join(", ")}`,
    ],
    [
      "Đã bấm «Review Sprint» cho toàn bộ các Sprint",
      readiness.allSprintsFinalized,
      readiness.totalSprints > 0
        ? `${readiness.finalizedSprints}/${readiness.totalSprints} Sprint đã chốt Review AI`
        : "Chưa đồng bộ danh sách Sprint của phiên",
    ],
    [
      "Đủ điều kiện Nghiệm thu & Chấm tổng kết AI / Chuyên gia",
      readiness.ready,
      readiness.ready
        ? "Tất cả điều kiện đã đạt — có thể mở trang Đánh giá năng lực"
        : readiness.reason || "Hoàn tất nộp tài liệu và Review Sprint để mở khóa",
    ],
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <GateCard
          title="Điều kiện nghiệm thu phiên thực hành"
          description="Đồng bộ trực tiếp với tiến độ nộp tài liệu và Review Sprint từ hệ thống"
          items={progressChecks}
        />
      </div>

      <aside className="space-y-5">
        <Card className="p-6 border-slate/15">
          <FileCheck2 className="text-navy" size={24} />
          <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-slate">Nghiệm thu phiên thực hành</p>
          <h2 className="mt-1 text-lg font-bold text-navy">
            {readiness.ready ? "Sẵn sàng đánh giá năng lực" : "Chưa đủ điều kiện nghiệm thu"}
          </h2>
          <p className="mt-2 text-xs leading-5 text-slate">
            {readiness.ready
              ? "Bạn đã nộp đủ tài liệu bắt buộc và hoàn tất Review Sprint. Hãy chuyển sang Đánh giá năng lực để chấm tổng kết BABOK® và gửi Chuyên gia."
              : readiness.reason || "Hãy nộp đủ tài liệu và bấm Review Sprint cho từng Sprint trước khi nghiệm thu."}
          </p>

          <div className="mt-5 space-y-3.5">
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-semibold">
                <span className="text-slate">Tài liệu đã nộp</span>
                <strong className="text-navy">{submittedPct}% ({submittedCount}/{totalCount})</strong>
              </div>
              <ProgressBar value={submittedPct} />
            </div>
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-semibold">
                <span className="text-slate">Tiến độ Review Sprint</span>
                <strong className="text-amber-700">
                  {sprintPct}% ({readiness.finalizedSprints}/{readiness.totalSprints})
                </strong>
              </div>
              <ProgressBar value={sprintPct} color="#c58b52" />
            </div>
          </div>

          {readiness.ready ? (
            <Button
              onClick={() => navigate("assessment")}
              className="mt-6 w-full justify-center gap-2 bg-navy py-3 text-xs font-bold text-white shadow-md hover:bg-navy-light transition-all"
            >
              Nghiệm thu &amp; Xem bảng đánh giá năng lực <ArrowRight size={15} />
            </Button>
          ) : (
            <div className="mt-6 space-y-2.5">
              {currentSprintDocsReady ? (
                <Button
                  onClick={onGoToReviewSprint}
                  className="w-full justify-center gap-2 bg-navy py-3 text-xs font-bold text-white shadow-md hover:bg-navy-light transition-all"
                >
                  <Sparkles size={15} /> Đi tới bấm Review Sprint {currentSprint?.sprintNo} →
                </Button>
              ) : (
                <Button
                  onClick={onGoToDeliverables}
                  className="w-full justify-center gap-2 bg-navy py-3 text-xs font-bold text-white shadow-md hover:bg-navy-light transition-all"
                >
                  Quay lại danh mục nộp tài liệu →
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => navigate("assessment")}
                className="w-full justify-center gap-2 border-slate/20 text-xs font-semibold text-navy"
              >
                Xem trang Đánh giá năng lực
              </Button>
            </div>
          )}
        </Card>

        {!readiness.ready && (
          <Card className="border-amber-400/20 bg-amber-500/5 p-5">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 shrink-0 text-amber-700" size={18} />
              <div>
                <h3 className="text-xs font-bold text-amber-900 uppercase">Bước tiếp theo cần làm:</h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-5 text-amber-900/80">
                  {readiness.missingDocCodes.length > 0 && (
                    <li>• Nộp đủ tài liệu bắt buộc còn thiếu: <strong>{readiness.missingDocCodes.join(", ")}</strong>.</li>
                  )}
                  {!readiness.allSprintsFinalized && (
                    <li>
                      • Vào tab <strong>AI &amp; Chuyên gia phản biện</strong> (hoặc Phỏng vấn) và bấm <strong>Review Sprint</strong> để AI chấm từng Sprint ({readiness.finalizedSprints}/{readiness.totalSprints}).
                    </li>
                  )}
                </ul>
              </div>
            </div>
          </Card>
        )}

        <button
          onClick={() => navigate("analysis")}
          className="w-full text-center text-xs font-bold text-navy hover:underline"
        >
          ← Quay lại Trung tâm Phân tích &amp; Thẩm định
        </button>
      </aside>
    </div>
  );
}

function GateCard({
  title,
  description,
  items,
}: {
  title: string;
  description: string;
  items: Array<(string | boolean)[]>;
}) {
  return (
    <Card className="p-6 border-slate/15">
      <h2 className="text-base font-bold text-navy">{title}</h2>
      <p className="mt-1 text-xs text-slate">{description}</p>
      <div className="mt-4 space-y-3">
        {items.map(([label, done, note]) => (
          <div key={String(label)} className="rounded-xl border border-slate/10 p-3.5">
            <div className="flex items-start gap-3">
              {done ? (
                <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-700" size={18} />
              ) : (
                <Clock3 className="mt-0.5 shrink-0 text-amber-700" size={18} />
              )}
              <div>
                <strong className="text-xs font-bold text-navy">{String(label)}</strong>
                <p className="mt-0.5 text-[11px] text-slate">{String(note)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
