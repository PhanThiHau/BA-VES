import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, Clock3, Edit3, Eye, FileCheck2, FileText, History, Link2, MessageSquareText, Sparkles, UploadCloud, Wand2, Loader2, Send, Save } from "lucide-react";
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
  const { currentSessionId, setActiveDocTarget } = useApp();
  const [tab, setTab] = useState<Tab>("Gói tài liệu bàn giao");
  const [selectedId, setSelectedId] = useState("");
  const [deliverablesList, setDeliverablesList] = useState<Deliverable[]>([]);
  const [backendArtifacts, setBackendArtifacts] = useState<ArtifactDto[]>([]);
  const [templates, setTemplates] = useState<ArtifactTemplateDto[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  // Tải danh sách templates, artifacts và đối chiếu bài nộp thực tế từ backend
  const loadArtifactsData = async (extraSubmittedArtifactId?: number) => {
    try {
      if (extraSubmittedArtifactId) {
        recordSubmittedArtifactId(currentSessionId, extraSubmittedArtifactId);
      }

      const [tmplsRes, artsRes, subsRes] = await Promise.allSettled([
        artifactService.getTemplates(),
        currentSessionId ? artifactService.getSessionArtifacts(currentSessionId) : Promise.resolve([]),
        currentSessionId ? artifactService.getSessionSubmissions(currentSessionId) : Promise.resolve([]),
      ]);

      const tmpls = tmplsRes.status === "fulfilled" && Array.isArray(tmplsRes.value) ? tmplsRes.value : [];
      const arts = artsRes.status === "fulfilled" && Array.isArray(artsRes.value) ? artsRes.value : [];
      const subs = subsRes.status === "fulfilled" && Array.isArray(subsRes.value) ? subsRes.value : [];

      setTemplates(tmpls);
      setBackendArtifacts(arts);

      // Đối chiếu các artifact đã có submission thực tế (POST /submissions 201 có thể không đổi artifact.status)
      const submittedArtifactIds = readSubmittedArtifactIds(currentSessionId);
      const submittedVersionIds = new Set(subs.map((s) => s.artifactVersionId));
      if (submittedVersionIds.size > 0 && arts.length > 0) {
        const versionLists = await Promise.allSettled(
          arts.map((a) => artifactService.getArtifactVersions(a.id))
        );
        versionLists.forEach((res, idx) => {
          if (res.status === "fulfilled" && Array.isArray(res.value)) {
            if (res.value.some((v) => submittedVersionIds.has(v.id))) {
              submittedArtifactIds.add(arts[idx].id);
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
        if (found) {
          matchedArtIds.add(found.id);
          const statusLower = String(found.status || "").toLowerCase();
          const isSubmitted =
            statusLower === "submitted" ||
            statusLower === "reviewed" ||
            statusLower === "finalized" ||
            submittedArtifactIds.has(found.id);
          mapped.push({
            id: (found.templateCode || canonicalCode).toUpperCase(),
            title: found.title || tmpl.name,
            purpose: tmpl.description || "Tài liệu bàn giao BA chuẩn BABOK® v3.",
            files: `${(found.templateCode || canonicalCode).toUpperCase()}_v${found.currentVersionNo ?? 0}.0.json`,
            formats: "JSON · DOCX · PDF",
            version: `v${found.currentVersionNo ?? 0}.0`,
            status: isSubmitted ? "submitted" : "needs-revision",
            evidence: isSubmitted ? "Đã nộp bài" : "Bản nháp trên hệ thống",
            reviewer: "AI Assessor + Chuyên gia",
            required: true,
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
            required: true,
            artifactTemplateId: tmpl.id,
          });
        }
      }

      // Include any extra artifacts not tied to listed templates
      for (const art of arts) {
        if (!matchedArtIds.has(art.id)) {
          const statusLower = String(art.status || "").toLowerCase();
          const isSubmitted =
            statusLower === "submitted" ||
            statusLower === "reviewed" ||
            statusLower === "finalized" ||
            submittedArtifactIds.has(art.id);
          mapped.push({
            id: (art.templateCode || `ART-${art.id}`).toUpperCase(),
            title: art.title,
            purpose: "Tài liệu bàn giao của phiên thực hành.",
            files: `${(art.templateCode || "ART").toUpperCase()}_v${art.currentVersionNo ?? 0}.0.json`,
            version: `v${art.currentVersionNo ?? 0}.0`,
            formats: "JSON · DOCX · PDF",
            status: isSubmitted ? "submitted" : "needs-revision",
            evidence: isSubmitted ? "Đã nộp bài" : "Bản nháp",
            reviewer: "AI Assessor + Chuyên gia",
            required: true,
            artifactTemplateId: art.artifactTemplateId,
            backendArtifactId: art.id,
          });
        }
      }

      setDeliverablesList(mapped);
      if (mapped.length > 0 && !mapped.some((m) => m.id === selectedId)) {
        setSelectedId(mapped[0].id);
      }
    } catch (e) {
      console.warn("Could not load artifacts data:", e);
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

  const openInQuickEdit = (item: Deliverable) => {
    setSelectedId(item.id);
    setTab("Tải lên & Quản lý phiên bản");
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
            <button
              onClick={handleGenerateSampleDraft}
              disabled={isGenerating}
              className="flex items-center gap-1.5 rounded-xl border border-brass/40 bg-brass/10 px-3 py-2 text-xs font-bold text-navy hover:bg-brass/25 transition shadow-xs disabled:opacity-50"
            >
              <Wand2 size={15} className="text-brass" />
              {isGenerating ? "AI đang tạo bản nháp mẫu..." : "⚡ Nạp nhanh tài liệu mẫu (1-Click)"}
            </button>
            <Button variant="secondary" onClick={() => navigate("analysis")} className="border-slate/20 text-xs">
              <Eye size={16} /> Trung tâm Phân tích
            </Button>
            <Button onClick={() => setTab("Tải lên & Quản lý phiên bản")} className="bg-navy text-xs font-semibold hover:bg-navy-light">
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
            onClick={() => setTab(item)}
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
          onSelect={setSelectedId}
          onEditA4={openInDocEditor}
          onQuickEdit={openInQuickEdit}
          onUpload={() => setTab("Tải lên & Quản lý phiên bản")}
        />
      )}
      {tab === "Tải lên & Quản lý phiên bản" && (
        <UploadWorkspace
          items={deliverablesList}
          selected={selected}
          onSelect={setSelectedId}
          onEditA4={openInDocEditor}
          onSubmittedDone={() => {
            setTab("Gói tài liệu bàn giao");
            document.getElementById("app-main-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
          }}
          backendArtifact={selectedBackendArtifact}
          currentSessionId={currentSessionId}
          onRefresh={(submittedArtifactId?: number) => void loadArtifactsData(submittedArtifactId)}
        />
      )}
      {tab === "AI & Chuyên gia phản biện" && (
        <ReviewWorkspace navigate={navigate} items={deliverablesList} />
      )}
      {tab === "Nghiệm thu phiên học" && (
        <CompletionGate navigate={navigate} items={deliverablesList} />
      )}
    </div>
  );
}

function DeliverableList({
  items,
  selectedId,
  onSelect,
  onEditA4,
  onQuickEdit,
  onUpload,
}: {
  items: Deliverable[];
  selectedId: string;
  onSelect: (id: string) => void;
  onEditA4: (item: Deliverable) => void;
  onQuickEdit: (item: Deliverable) => void;
  onUpload: () => void;
}) {
  const approvedCount = items.filter((i) => i.status === "approved" || i.status === "submitted" || i.status === "ai-reviewed").length;
  const reviewingCount = items.filter((i) => i.status === "needs-revision").length;
  const missingCount = items.filter((i) => i.status === "missing").length;
  const pct = items.length > 0 ? Math.round(((approvedCount + reviewingCount) / items.length) * 100) : 0;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="overflow-hidden border-slate/15">
        <div className="flex flex-col gap-3 border-b border-slate/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-navy">Danh mục tài liệu bàn giao BA</h2>
            <p className="text-xs text-slate">Bấm vào từng mục hồ sơ mẫu để mở trình soạn thảo A4 hoặc sửa bản nháp ({items.length} mục)</p>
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
                onClick={() => {
                  onSelect(item.id);
                  onEditA4(item);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(item.id);
                    onEditA4(item);
                  }
                }}
                className={classNames(
                  "grid w-full cursor-pointer gap-4 p-5 text-left transition-colors md:grid-cols-[1fr_160px_190px] md:items-center",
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
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-navy">{item.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate line-clamp-2">{item.purpose}</p>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-medium text-slate">Tệp hiện tại</p>
                  <p className="mt-1 break-words font-mono text-xs font-semibold text-navy">{item.files}</p>
                </div>

                <div className="flex flex-col gap-2 md:items-end">
                  <div className="flex items-center gap-2 md:justify-end">
                    {statusBadge(item.status)}
                  </div>
                  <p className="text-[11px] text-slate">{item.evidence}</p>
                  <div className="mt-0.5 flex flex-wrap gap-1.5 md:justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditA4(item);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-navy px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-navy-light cursor-pointer"
                    >
                      <Edit3 size={12} /> Soạn A4
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickEdit(item);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate/25 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:bg-mist/30 cursor-pointer"
                    >
                      <UploadCloud size={12} /> Sửa nháp / Nộp
                    </button>
                  </div>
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
          </div>

          <Button onClick={onUpload} className="mt-6 w-full justify-center gap-2 bg-navy text-xs font-semibold hover:bg-navy-light">
            <UploadCloud size={16} /> Tải lên phiên bản mới
          </Button>
        </Card>

        <Card className="p-5 border-slate/15">
          <h2 className="text-sm font-bold text-navy">Quy tắc nộp hồ sơ chuẩn</h2>
          <ul className="mt-3 space-y-2.5 text-xs leading-5 text-slate">
            <li>• Soạn thảo bằng công cụ chuyên dụng (Word, Excel, Draw.io, Figma).</li>
            <li>• Không ghi đè phiên bản cũ; luôn tăng số hiệu v1.0, v1.1, v1.2.</li>
            <li>• Sơ đồ Draw.io phải đính kèm file xuất PDF hoặc PNG để chấm điểm.</li>
            <li>• Mọi yêu cầu bắt buộc phải liên kết với mã bằng chứng đã lưu.</li>
            <li>• AI không viết hộ tài liệu; chỉ đóng vai trò rà soát và phản biện.</li>
          </ul>
        </Card>
      </aside>
    </div>
  );
}

function UploadWorkspace({
  items,
  selected,
  onSelect,
  onEditA4,
  onSubmittedDone,
  backendArtifact,
  currentSessionId,
  onRefresh,
}: {
  items: Deliverable[];
  selected?: Deliverable;
  onSelect: (id: string) => void;
  onEditA4: (item: Deliverable) => void;
  onSubmittedDone?: () => void;
  backendArtifact?: ArtifactDto;
  currentSessionId: number | null;
  onRefresh: (submittedArtifactId?: number) => void;
}) {
  const { setCurrentSubmissionId } = useApp();
  const [changeNote, setChangeNote] = useState("");
  const [draftContent, setDraftContent] = useState(backendArtifact?.draftPlainTextContent || "");
  const [versions, setVersions] = useState<ArtifactVersionDto[]>([]);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isFreezing, setIsFreezing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setDraftContent(backendArtifact?.draftPlainTextContent || "");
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
    setIsSavingDraft(true);
    try {
      const artId = await ensureBackendArtifactId();
      if (!artId) {
        toast.info("Vui lòng bắt đầu phiên thực hành trước khi lưu bản nháp.");
        return;
      }
      await artifactService.updateDraft(artId, {
        draftPlainTextContent: draftContent,
        draftStructuredContentJson: JSON.stringify({ note: changeNote, content: draftContent }),
      });
      toast.success(`Đã lưu bản nháp cho ${selected?.title || "tài liệu"}!`);
      onRefresh();
    } catch (e: any) {
      toast.error(`Lỗi lưu nháp: ${e.message}`);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleFreezeVersion = async () => {
    setIsFreezing(true);
    try {
      const artId = await ensureBackendArtifactId();
      if (!artId) {
        toast.info("Vui lòng bắt đầu phiên thực hành trước khi đóng băng phiên bản.");
        return;
      }
      const v = await artifactService.freezeVersion(artId, {
        plainTextContent: draftContent || `Tài liệu ${selected?.title || ""} - ${selected?.id || ""}`,
        structuredContentJson: JSON.stringify({
          changeNote: changeNote || "Cập nhật tài liệu bàn giao mới",
          timestamp: new Date().toISOString(),
        }),
      });
      toast.success(`Đã đóng băng phiên bản v${v.versionNo}.0 thành công!`);
      const vList = await artifactService.getArtifactVersions(artId);
      setVersions(vList);
      onRefresh();
    } catch (e: any) {
      toast.error(`Lỗi đóng băng: ${e.message}`);
    } finally {
      setIsFreezing(false);
    }
  };

  const handleSubmitArtifact = async () => {
    if (!currentSessionId || versions.length === 0) {
      toast.info("Bạn cần đóng băng ít nhất 1 phiên bản trước khi nộp bài.");
      return;
    }
    setIsSubmitting(true);
    try {
      const latestVersionId = versions[versions.length - 1].id;
      const subRes = await artifactService.submitArtifactVersion(currentSessionId, latestVersionId);
      if (subRes?.id) {
        setCurrentSubmissionId(subRes.id);
      }
      toast.success(`Đã nộp gói tài liệu ${selected?.title || ""} thành công!`);
      setChangeNote("");
      onRefresh(backendArtifact?.id ?? selected?.backendArtifactId);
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
    <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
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
              onChange={(e) => setDraftContent(e.target.value)}
              className="min-h-32 w-full rounded-xl border border-slate/20 bg-white p-3 text-xs text-navy outline-none focus:border-navy font-sans leading-5"
              placeholder="Nhập nội dung đặc tả yêu cầu, tóm tắt giải pháp, quy tắc nghiệp vụ..."
            />
          </div>

          <label className="mt-4 block">
            <span className="text-xs font-bold text-navy">Mô tả những điểm thay đổi trong phiên bản này:</span>
            <textarea
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              className="mt-2 min-h-20 w-full rounded-xl border border-slate/20 bg-white p-3 text-xs text-navy outline-none focus:border-navy"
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
          </div>
        </Card>

        {/* Version History */}
        <Card className="overflow-hidden border-slate/15">
          <div className="flex items-center gap-3 border-b border-slate/10 p-5">
            <History className="text-navy" size={20} />
            <h2 className="text-base font-bold text-navy">Lịch sử các phiên bản đã đóng băng</h2>
          </div>
          <div className="divide-y divide-slate/10">
            {versions.length > 0 ? (
              versions.map((ver) => (
                <div key={ver.id} className="grid gap-3 p-5 sm:grid-cols-[90px_1fr_150px] sm:items-center">
                  <strong className="font-mono text-sm font-bold text-navy">v{ver.versionNo}.0</strong>
                  <div>
                    <p className="text-xs font-semibold text-navy">{ver.plainTextContent.slice(0, 70)}...</p>
                    <span className="text-[11px] text-slate">
                      {new Date(ver.createdAt).toLocaleString("vi-VN")} · Đã đóng băng
                    </span>
                  </div>
                  <span className="text-xs font-medium text-emerald-700 sm:text-right">Sẵn sàng nộp</span>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-slate">
                Chưa có phiên bản nào được đóng băng. Hãy soạn bản nháp rồi bấm &quot;Đóng băng phiên bản mới&quot;.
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
}: {
  navigate: (route: RouteKey) => void;
  items: Deliverable[];
}) {
  const submittedItems = items.filter(
    (i) => i.status === "submitted" || i.status === "approved" || i.status === "ai-reviewed"
  );
  const draftItems = items.filter((i) => i.status === "needs-revision");
  const missingItems = items.filter((i) => i.status === "missing");

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Card className="p-6 border-slate/15">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-bold text-slate">
                Đồng bộ phiên hiện tại ({items.length} hạng mục tài liệu)
              </p>
              <h2 className="mt-1 text-base font-bold text-navy">
                Trạng thái thẩm định AI & Chuyên gia BA
              </h2>
            </div>
            <Badge tone={submittedItems.length > 0 && missingItems.length === 0 ? "green" : "amber"}>
              {submittedItems.length}/{items.length} tài liệu đã nộp
            </Badge>
          </div>

          {items.length === 0 ? (
            <div className="mt-5 rounded-xl border border-slate/15 bg-offwhite/60 p-5 text-xs leading-relaxed text-slate">
              Chưa có tài liệu nào trong phiên này. Hãy soạn thảo tài liệu trong <strong>Tài liệu BA (Docs)</strong> hoặc tạo bản nháp tại tab <strong>Gói tài liệu bàn giao</strong> trước khi gửi đánh giá.
            </div>
          ) : (
            <div className="mt-5 space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate/15 bg-white p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate">{item.id}</span>
                      <strong className="text-xs font-bold text-navy truncate">{item.title}</strong>
                    </div>
                    <p className="mt-1 text-[11px] text-slate">{item.purpose}</p>
                  </div>
                  {statusBadge(item.status)}
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button
              onClick={() => navigate("assessment")}
              className="gap-2 bg-navy text-xs font-bold text-white hover:bg-navy-light"
            >
              <ClipboardCheck size={15} /> Mở trang Chấm điểm AI & Chuyên gia →
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate("docs")}
              className="gap-2 border-slate/20 text-xs font-semibold text-navy"
            >
              <FileText size={15} /> Chỉnh sửa tài liệu BA
            </Button>
          </div>
        </Card>

        <Card className="p-6 border-slate/15">
          <div className="flex items-center gap-3">
            <MessageSquareText className="text-navy" size={20} />
            <h2 className="text-base font-bold text-navy">Hướng dẫn gửi chấm điểm & phản hồi</h2>
          </div>
          <p className="mt-3 text-xs leading-6 text-slate">
            Sau khi nộp các tài liệu trong phiên, hãy chuyển sang mục <strong>Đánh giá năng lực</strong> để chạy chấm điểm tự động bằng AI đối chiếu với bộ Rubric chuẩn BABOK® v3, hoặc gửi yêu cầu <strong>Chuyên gia BA thẩm định hồ sơ</strong> và nhận nhận xét chi tiết theo từng tiêu chí.
          </p>
        </Card>
      </div>

      <aside className="space-y-5">
        <Card className="p-5 border-slate/15">
          <h2 className="text-sm font-bold text-navy">Quy trình thẩm định hồ sơ</h2>
          <div className="mt-4 space-y-3.5">
            {[
              ["Khởi tạo & soạn thảo tài liệu BA", submittedItems.length + draftItems.length > 0],
              ["Nộp tài liệu bàn giao trong phiên", submittedItems.length > 0],
              ["Hoàn tất toàn bộ hạng mục bắt buộc", items.length > 0 && missingItems.length === 0 && draftItems.length === 0],
              ["Chấm điểm AI & Chuyên gia thẩm định", false],
            ].map(([label, done], index) => (
              <div key={String(label)} className="flex items-center gap-3">
                <span
                  className={classNames(
                    "grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold",
                    done ? "bg-emerald-100 text-emerald-700" : "bg-mist text-slate"
                  )}
                >
                  {done ? <CheckCircle2 size={14} /> : index + 1}
                </span>
                <span className="text-xs font-semibold text-navy">{String(label)}</span>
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
            Hệ thống đối soát tài liệu của bạn trực tiếp với nhật ký phỏng vấn và bằng chứng tại Trung tâm Phân tích, kết hợp Rubric chuẩn BABOK® và thẩm định của Chuyên gia BA.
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
}: {
  navigate: (route: RouteKey) => void;
  items: Deliverable[];
}) {
  const totalCount = items.length;
  const createdCount = items.filter((i) => i.status !== "missing").length;
  const submittedCount = items.filter(
    (i) => i.status === "submitted" || i.status === "approved" || i.status === "ai-reviewed"
  ).length;
  const missingItems = items.filter((i) => i.status === "missing");
  const draftItems = items.filter((i) => i.status === "needs-revision");

  const draftPct = totalCount > 0 ? Math.round((createdCount / totalCount) * 100) : 0;
  const submittedPct = totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0;
  const isReadyForAssessment = totalCount > 0 && submittedCount > 0;

  const progressChecks: Array<[string, boolean, string]> = [
    [
      "Đã khởi tạo tài liệu trong phiên",
      createdCount > 0,
      `${createdCount}/${totalCount} hạng mục đã có nội dung`,
    ],
    [
      "Đã nộp bài cho các hạng mục bắt buộc",
      totalCount > 0 && submittedCount === totalCount,
      `${submittedCount}/${totalCount} hạng mục đã nộp`,
    ],
    [
      "Không còn tài liệu bỏ trống",
      totalCount > 0 && missingItems.length === 0,
      missingItems.length === 0 ? "Đã hoàn đủ danh mục" : `Còn ${missingItems.length} hạng mục chưa tạo`,
    ],
    [
      "Đã rà soát bản nháp trước khi nộp",
      draftItems.length === 0 && submittedCount > 0,
      draftItems.length === 0 ? "Không còn bản nháp chờ nộp" : `Còn ${draftItems.length} bản nháp chưa nộp`,
    ],
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <GateCard
          title="Kiểm tra điều kiện nộp hồ sơ phiên thực hành"
          description="Tổng hợp trực tiếp từ trạng thái tài liệu thực tế trong phiên mô phỏng hiện tại"
          items={progressChecks}
        />
      </div>

      <aside className="space-y-5">
        <Card className="p-6 border-slate/15">
          <FileCheck2 className="text-navy" size={24} />
          <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-slate">Nghiệm thu phiên thực hành</p>
          <h2 className="mt-1 text-lg font-bold text-navy">
            {isReadyForAssessment ? "Sẵn sàng đánh giá năng lực" : "Cần hoàn thiện hồ sơ bàn giao"}
          </h2>
          <p className="mt-2 text-xs leading-5 text-slate">
            Tiến độ dưới đây được tính trực tiếp từ số lượng tài liệu đã khởi tạo và đã nộp trong phiên của bạn.
          </p>

          <div className="mt-5 space-y-3.5">
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-semibold">
                <span className="text-slate">Tài liệu đã khởi tạo</span>
                <strong className="text-navy">{draftPct}%</strong>
              </div>
              <ProgressBar value={draftPct} />
            </div>
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-semibold">
                <span className="text-slate">Tài liệu đã nộp bài</span>
                <strong className="text-amber-700">{submittedPct}%</strong>
              </div>
              <ProgressBar value={submittedPct} color="#c58b52" />
            </div>
          </div>

          <Button
            onClick={() => navigate("assessment")}
            className="mt-6 w-full justify-center gap-2 bg-navy py-3 text-xs font-bold text-white shadow-md hover:bg-navy-light transition-all"
          >
            Nghiệm thu & Xem bảng đánh giá năng lực <ArrowRight size={15} />
          </Button>
        </Card>

        {(missingItems.length > 0 || draftItems.length > 0) && (
          <Card className="border-amber-400/20 bg-amber-500/5 p-5">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 shrink-0 text-amber-700" size={18} />
              <div>
                <h3 className="text-xs font-bold text-amber-900 uppercase">Hành động cần làm tiếp:</h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-5 text-amber-900/80">
                  {missingItems.slice(0, 3).map((m) => (
                    <li key={m.id}>• Khởi tạo và soạn thảo hạng mục {m.id} ({m.title}).</li>
                  ))}
                  {draftItems.slice(0, 3).map((d) => (
                    <li key={d.id}>• Rà soát và nộp bản chính thức cho {d.id} ({d.title}).</li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        )}

        <button
          onClick={() => navigate("analysis")}
          className="w-full text-center text-xs font-bold text-navy hover:underline"
        >
          ← Quay lại Trung tâm Phân tích & Thẩm định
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
