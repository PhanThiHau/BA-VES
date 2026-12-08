import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import {
  artifactService,
  type ArtifactTemplateDocumentPayload,
  type ArtifactTemplateDto,
  type ArtifactTemplateSectionDto,
} from "../../../services/artifactService";
import { toast } from "../../../utils/systemToast";

const ARTIFACT_TYPE_OPTIONS = [
  { value: "BRD", num: 0, label: "BRD — Tài liệu yêu cầu nghiệp vụ" },
  { value: "BAP", num: 2, label: "BAP — Kế hoạch phân tích nghiệp vụ" },
  { value: "StakeholderRegister", num: 3, label: "Stakeholder Register — Phân tích bên liên quan" },
  { value: "ElicitationNotes", num: 11, label: "Elicitation Notes — Kết quả khơi gợi" },
  { value: "BusinessRulesCatalog", num: 4, label: "Business Rules — Danh mục quy tắc nghiệp vụ" },
  { value: "SRS", num: 5, label: "SRS — Đặc tả yêu cầu phần mềm" },
  { value: "UserStories", num: 6, label: "User Stories — Backlog & Tiêu chí nghiệm thu" },
  { value: "UseCaseSpecification", num: 7, label: "Use Case — Đặc tả ca sử dụng" },
  { value: "ProcessModel", num: 12, label: "Process Model — Mô hình quy trình AS-IS / TO-BE" },
  { value: "ImpactAnalysis", num: 8, label: "Impact Analysis — Phân tích tác động thay đổi" },
  { value: "RTM", num: 9, label: "RTM — Ma trận truy vết yêu cầu" },
  { value: "ProblemStatement", num: 10, label: "Problem Statement — Tuyên bố vấn đề" },
  { value: "Generic", num: 1, label: "Generic — Biểu mẫu BA tùy chỉnh" },
] as const;

function normalizeArtifactType(raw: number | string | undefined | null): string {
  if (typeof raw === "number") {
    return ARTIFACT_TYPE_OPTIONS.find((o) => o.num === raw)?.value ?? "Generic";
  }
  const key = String(raw ?? "").trim().toLowerCase();
  const matched = ARTIFACT_TYPE_OPTIONS.find(
    (o) => o.value.toLowerCase() === key || String(o.num) === key
  );
  return matched?.value ?? "Generic";
}

function templateStatusKind(status: ArtifactTemplateDto["status"]): "Draft" | "Published" | "Archived" {
  if (status === 1 || String(status).toLowerCase() === "published") return "Published";
  if (status === 2 || String(status).toLowerCase() === "archived") return "Archived";
  return "Draft";
}

function templateDisplayCode(t: ArtifactTemplateDto): string {
  return (t.code || t.deliverableCode || `TMP-${t.id}`).toUpperCase();
}

const STATUS_LABEL = { Draft: "Bản nháp", Published: "Đã ban hành", Archived: "Đã lưu trữ" };
const STATUS_ORDER = { Draft: 0, Published: 1, Archived: 2 };
const DOCUMENT_TEXT_FIELDS = [
  { key: "category", label: "Nhóm tài liệu", maxLength: 80 },
  { key: "defaultTitle", label: "Tiêu đề mặc định", maxLength: 200 },
  { key: "issueKeyPrefix", label: "Tiền tố mã công việc", maxLength: 20 },
] as const;
const DOCUMENT_CONTENT_FIELDS = [
  { key: "skeletonHtmlContent", label: "Khung tài liệu (HTML)", placeholder: "<h1>Tên tài liệu</h1><h2>Phạm vi</h2>" },
  { key: "sampleHtmlContent", label: "Bài mẫu đã điền (HTML)", placeholder: "<h2>Phạm vi</h2><p>Ví dụ nội dung...</p>" },
  { key: "checklistJson", label: "Checklist tùy chỉnh (JSON)", placeholder: '[{"id":"scope","title":"Phạm vi","description":"Mô tả phạm vi nghiệp vụ."}]' },
] as const;

function sortTemplates(list: ArtifactTemplateDto[]) {
  return [...list].sort((a, b) =>
    STATUS_ORDER[templateStatusKind(a.status)] - STATUS_ORDER[templateStatusKind(b.status)] ||
    templateDisplayCode(a).localeCompare(templateDisplayCode(b), "en")
  );
}

interface SectionDraft {
  localId: string;
  sectionKey: string;
  title: string;
  instructions: string;
  isRequired: boolean;
}

interface TemplateFormDraft {
  code: string;
  name: string;
  artifactType: string;
  description: string;
  sections: SectionDraft[];
  document: {
    category: string;
    defaultTitle: string;
    issueKeyPrefix: string;
    displayOrder: string;
    skeletonHtmlContent: string;
    sampleHtmlContent: string;
    checklistJson: string;
  };
}

function makeLocalId(): string {
  return `sec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function emptySection(index: number): SectionDraft {
  return {
    localId: makeLocalId(),
    sectionKey: `SEC-${String(index + 1).padStart(2, "0")}`,
    title: "",
    instructions: "",
    isRequired: true,
  };
}

function emptyTemplateDraft(suggestedCode = ""): TemplateFormDraft {
  return {
    code: suggestedCode,
    name: "",
    artifactType: "BRD",
    description: "",
    document: {
      category: "",
      defaultTitle: "",
      issueKeyPrefix: "",
      displayOrder: "0",
      skeletonHtmlContent: "",
      sampleHtmlContent: "",
      checklistJson: "",
    },
    sections: [
      {
        localId: makeLocalId(),
        sectionKey: "SEC-01",
        title: "Mục tiêu & Phạm vi tài liệu",
        instructions: "Nêu rõ bối cảnh, mục tiêu nghiệp vụ và phạm vi áp dụng của tài liệu.",
        isRequired: true,
      },
      {
        localId: makeLocalId(),
        sectionKey: "SEC-02",
        title: "Nội dung phân tích chi tiết",
        instructions: "Trình bày các yêu cầu, quy tắc nghiệp vụ và bằng chứng thu thập được.",
        isRequired: true,
      },
    ],
  };
}

function sectionsFromDto(sections: ArtifactTemplateSectionDto[] | undefined): SectionDraft[] {
  const sorted = [...(sections || [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  if (sorted.length === 0) return [emptySection(0)];
  return sorted.map((s, idx) => ({
    localId: makeLocalId(),
    sectionKey: s.sectionKey || `SEC-${String(idx + 1).padStart(2, "0")}`,
    title: s.title || "",
    instructions: s.instructions || "",
    isRequired: s.isRequired !== false,
  }));
}

function draftFromTemplate(tpl: ArtifactTemplateDto, cloneCode?: string): TemplateFormDraft {
  return {
    code: cloneCode ?? templateDisplayCode(tpl),
    name: cloneCode ? `${tpl.name} (Tùy chỉnh)` : tpl.name,
    artifactType: normalizeArtifactType(tpl.artifactType),
    description: tpl.description || "",
    sections: sectionsFromDto(tpl.sections),
    document: {
      category: tpl.category ?? "",
      defaultTitle: tpl.defaultTitle ?? "",
      issueKeyPrefix: tpl.issueKeyPrefix ?? "",
      displayOrder: String(tpl.displayOrder ?? 0),
      skeletonHtmlContent: tpl.skeletonHtmlContent ?? "",
      sampleHtmlContent: tpl.sampleHtmlContent ?? "",
      checklistJson: tpl.checklistJson ?? "",
    },
  };
}

function suggestCloneCode(baseCode: string, existingCodes: Set<string>): string {
  const clean = baseCode.replace(/[^A-Za-z0-9_-]/g, "").replace(/^[-_]+/, "").toUpperCase() || "TPL";
  for (let n = 2; ; n += 1) {
    const suffix = `-V${n}`;
    const candidate = `${clean.slice(0, 60 - suffix.length)}${suffix}`;
    if (!existingCodes.has(candidate)) return candidate;
  }
}

interface ArtifactTemplateManagerModalProps {
  open: boolean;
  onClose: () => void;
  /** Mã template muốn mở sẵn (VD DEL-05). */
  initialCode?: string;
  /** Mở sẵn form tạo mới. */
  startInCreate?: boolean;
  /** Nếu mở từ 1 Sprint cụ thể, hiển thị nút gắn nhanh vào Sprint đó. */
  attachSprintNo?: number;
  onAttachToSprint?: (templateCode: string) => void;
  /** Bao gồm cả các Sprint đang soạn nhưng chưa lưu. */
  sprintTemplateCodes?: string[];
  /** Gọi sau khi thay đổi để làm mới catalog dùng chung. */
  onCatalogChanged?: () => void;
}

export function ArtifactTemplateManagerModal({
  open,
  onClose,
  initialCode,
  startInCreate = false,
  attachSprintNo,
  onAttachToSprint,
  sprintTemplateCodes,
  onCatalogChanged,
}: ArtifactTemplateManagerModalProps) {
  const [templates, setTemplates] = useState<ArtifactTemplateDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<"create" | "view-edit">("view-edit");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<TemplateFormDraft>(emptyTemplateDraft());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const existingCodes = useMemo(
    () => new Set(templates.map((t) => templateDisplayCode(t).toUpperCase())),
    [templates]
  );

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? null,
    [templates, selectedId]
  );

  const selectedStatus = selectedTemplate ? templateStatusKind(selectedTemplate.status) : "Draft";
  const isReadOnly = mode === "view-edit" && selectedTemplate != null && selectedStatus !== "Draft";
  const busy = loading || saving || publishing || removing;
  const editorDisabled = isReadOnly || busy || confirmRemoval;
  const removalLabel = selectedStatus === "Published" ? "Lưu trữ mẫu" : "Xóa bản nháp";
  const isAttachedLocally = selectedTemplate != null && sprintTemplateCodes?.some((code) =>
    code.toUpperCase() === templateDisplayCode(selectedTemplate) || code === String(selectedTemplate.id)
  );

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        templateDisplayCode(t).toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        String(t.artifactType).toLowerCase().includes(q)
    );
  }, [templates, search]);

  const loadTemplates = async (preferCode?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await artifactService.getTemplates();
      const sorted = sortTemplates(list || []);
      setTemplates(sorted);

      if (startInCreate && !preferCode) {
        setMode("create");
        setSelectedId(null);
        setForm(emptyTemplateDraft());
        return;
      }

      let pick: ArtifactTemplateDto | undefined;
      if (preferCode) {
        const up = preferCode.trim().toUpperCase();
        pick = sorted.find((t) => templateDisplayCode(t) === up);
      }
      if (!pick) pick = sorted[0];

      if (pick) {
        setMode("view-edit");
        setSelectedId(pick.id);
        setForm(draftFromTemplate(pick));
      } else {
        setMode("create");
        setSelectedId(null);
        setForm(emptyTemplateDraft());
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không tải được danh sách hồ sơ mẫu.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setConfirmRemoval(false);
    void loadTemplates(initialCode);
  }, [open, initialCode, startInCreate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || busy) return;
      if (confirmRemoval) setConfirmRemoval(false);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, busy, confirmRemoval]);

  if (!open || typeof document === "undefined") return null;

  const selectTemplate = (tpl: ArtifactTemplateDto) => {
    setMode("view-edit");
    setSelectedId(tpl.id);
    setForm(draftFromTemplate(tpl));
    setErrorMsg(null);
  };

  const startCreateBlank = () => {
    setMode("create");
    setSelectedId(null);
    setForm(emptyTemplateDraft());
    setErrorMsg(null);
  };

  const startCloneFromSelected = () => {
    if (!selectedTemplate) return;
    const nextCode = suggestCloneCode(templateDisplayCode(selectedTemplate), existingCodes);
    setMode("create");
    setSelectedId(null);
    setForm(draftFromTemplate(selectedTemplate, nextCode));
    setErrorMsg(null);
    toast.info(`Đã nhân bản các mục từ ${templateDisplayCode(selectedTemplate)}. Bạn có thể chỉnh sửa tự do rồi lưu hoặc ban hành.`);
  };

  const updateSection = (localId: string, patch: Partial<SectionDraft>) => {
    setForm((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.localId === localId ? { ...s, ...patch } : s)),
    }));
  };

  const updateDocument = (key: keyof TemplateFormDraft["document"], value: string) => {
    setForm((prev) => ({ ...prev, document: { ...prev.document, [key]: value } }));
  };

  const addSection = () => {
    setForm((prev) => {
      const keys = new Set(prev.sections.map((s) => s.sectionKey.trim().toUpperCase()));
      let next = emptySection(prev.sections.length);
      for (let index = prev.sections.length + 1; keys.has(next.sectionKey); index += 1) {
        next = emptySection(index);
      }
      return { ...prev, sections: [...prev.sections, next] };
    });
  };

  const removeSection = (localId: string) => {
    setForm((prev) => {
      if (prev.sections.length <= 1) {
        toast.warning("Hồ sơ mẫu phải có ít nhất 1 mục.");
        return prev;
      }
      return {
        ...prev,
        sections: prev.sections.filter((s) => s.localId !== localId),
      };
    });
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    setForm((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.sections.length) return prev;
      const next = [...prev.sections];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, sections: next };
    });
  };

  const validateForm = (): string | null => {
    if (mode === "create") {
      const code = form.code.trim();
      if (code.length < 2 || code.length > 60) {
        return "Mã hồ sơ mẫu phải từ 2 đến 60 ký tự (VD: DEL-09, BRD-RET-01).";
      }
      if (existingCodes.has(code.toUpperCase())) {
        return `Mã hồ sơ mẫu «${code.toUpperCase()}» đã tồn tại. Hãy đặt mã khác.`;
      }
    }
    const name = form.name.trim();
    if (name.length < 3 || name.length > 200) {
      return "Tên hồ sơ mẫu phải từ 3 đến 200 ký tự.";
    }
    if (form.description.trim().length > 1000) {
      return "Mô tả hồ sơ mẫu tối đa 1000 ký tự.";
    }
    const order = Number(form.document.displayOrder);
    if (!Number.isInteger(order) || order < 0 || order > 2_147_483_647) {
      return "Thứ tự hiển thị phải là số nguyên không âm, tối đa 2.147.483.647.";
    }
    if (form.sections.length === 0) {
      return "Hồ sơ mẫu phải có ít nhất 1 đề mục.";
    }
    const seenKeys = new Set<string>();
    for (let i = 0; i < form.sections.length; i += 1) {
      const sec = form.sections[i];
      const key = sec.sectionKey.trim();
      const title = sec.title.trim();
      if (!key || key.length > 80) {
        return `Mục #${i + 1}: Mã mục (SectionKey) cần từ 1 đến 80 ký tự.`;
      }
      if (seenKeys.has(key.toUpperCase())) {
        return `Mã mục «${key}» bị trùng lặp. Mỗi mục trong hồ sơ mẫu phải có mã riêng.`;
      }
      seenKeys.add(key.toUpperCase());
      if (!title || title.length > 200) {
        return `Mục #${i + 1}: Tiêu đề mục cần từ 1 đến 200 ký tự.`;
      }
      if (sec.instructions.trim().length > 2000) {
        return `Mục #${i + 1}: Hướng dẫn tối đa 2000 ký tự.`;
      }
    }
    return null;
  };

  const buildSectionsPayload = () =>
    form.sections.map((s, idx) => ({
      sectionKey: s.sectionKey.trim(),
      title: s.title.trim(),
      instructions: s.instructions.trim() || undefined,
      displayOrder: idx + 1,
      isRequired: s.isRequired,
    }));

  const buildDocumentPayload = (): ArtifactTemplateDocumentPayload => ({
    category: form.document.category.trim() || undefined,
    defaultTitle: form.document.defaultTitle.trim() || undefined,
    issueKeyPrefix: form.document.issueKeyPrefix.trim() || undefined,
    displayOrder: Number(form.document.displayOrder),
    skeletonHtmlContent: form.document.skeletonHtmlContent.trim() || undefined,
    sampleHtmlContent: form.document.sampleHtmlContent.trim() || undefined,
    checklistJson: form.document.checklistJson.trim() || undefined,
  });

  const handleSave = async (publishAfterSave: boolean) => {
    if (editorDisabled || (mode !== "create" && !selectedTemplate)) return;
    const errText = validateForm();
    if (errText) {
      setErrorMsg(errText);
      return;
    }
    setErrorMsg(null);
    if (publishAfterSave) setPublishing(true);
    else setSaving(true);

    try {
      let saved: ArtifactTemplateDto;
      if (mode === "create") {
        saved = await artifactService.createTemplate({
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          artifactType: form.artifactType,
          description: form.description.trim() || undefined,
          publishImmediately: publishAfterSave,
          document: buildDocumentPayload(),
          sections: buildSectionsPayload(),
        });
        toast.success(
          publishAfterSave
            ? `Đã tạo và ban hành hồ sơ mẫu ${templateDisplayCode(saved)}.`
            : `Đã lưu bản nháp hồ sơ mẫu ${templateDisplayCode(saved)}.`
        );
      } else {
        if (!selectedTemplate) return;
        saved = await artifactService.updateTemplate(selectedTemplate.id, {
          name: form.name.trim(),
          artifactType: form.artifactType,
          description: form.description.trim() || null,
          document: buildDocumentPayload(),
          sections: buildSectionsPayload(),
        });
        const updated = saved;
        setTemplates((prev) => prev.map((t) => t.id === updated.id ? updated : t));
        if (publishAfterSave) {
          saved = await artifactService.publishTemplate(saved.id);
          toast.success(`Đã cập nhật và ban hành hồ sơ mẫu ${templateDisplayCode(saved)}.`);
        } else {
          toast.success(`Đã lưu các mục hồ sơ mẫu ${templateDisplayCode(saved)}.`);
        }
      }

      const result = saved;
      setTemplates((prev) => sortTemplates([...prev.filter((t) => t.id !== result.id), result]));
      selectTemplate(saved);
      onCatalogChanged?.();

      if (publishAfterSave && attachSprintNo != null && onAttachToSprint) {
        onAttachToSprint(templateDisplayCode(saved));
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không lưu được hồ sơ mẫu.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
      setPublishing(false);
    }
  };

  const handleRemove = async () => {
    if (!selectedTemplate || !confirmRemoval || selectedStatus === "Archived" || isAttachedLocally || busy) return;
    setRemoving(true);
    setErrorMsg(null);
    try {
      await artifactService.removeTemplate(selectedTemplate.id);
      if (selectedStatus === "Published") {
        const archived: ArtifactTemplateDto = { ...selectedTemplate, status: "Archived" };
        setTemplates(sortTemplates(templates.map((t) => t.id === archived.id ? archived : t)));
        selectTemplate(archived);
        toast.success(`Đã lưu trữ hồ sơ mẫu ${templateDisplayCode(archived)}.`);
      } else {
        const remaining = templates.filter((t) => t.id !== selectedTemplate.id);
        setTemplates(remaining);
        if (remaining[0]) selectTemplate(remaining[0]);
        else startCreateBlank();
        toast.success(`Đã xóa bản nháp ${templateDisplayCode(selectedTemplate)}.`);
      }
      onCatalogChanged?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể xóa hoặc lưu trữ hồ sơ mẫu.";
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setConfirmRemoval(false);
      setRemoving(false);
    }
  };

  const requestClose = () => {
    if (!busy && !confirmRemoval) onClose();
  };

  const inputClass =
    "w-full rounded-xl border border-[#d9e4ec] bg-white px-3 py-2 text-xs text-[#102a43] outline-none focus:border-[#2f638c] disabled:bg-[#f4f7fa] disabled:text-[#486581]";

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#102a43]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="artifact-template-manager-title"
      onClick={requestClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#d9e4ec] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e9ef] bg-[#f8fafc] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-navy text-brass">
              <FileText size={17} />
            </span>
            <div>
              <h3 id="artifact-template-manager-title" className="text-sm font-extrabold text-navy">
                Quản lý hồ sơ mẫu
              </h3>
              <p className="text-[11px] text-slate">
                Tạo, chỉnh sửa và ban hành mẫu tài liệu cho học viên.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={busy || confirmRemoval}
            aria-label="Đóng"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate hover:bg-slate-200/60 hover:text-navy cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body 2 columns */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[270px_1fr]">
          {/* Left: Template list */}
          <aside className="flex min-h-0 flex-col border-b border-[#e2e9ef] bg-[#f8fafc] md:border-b-0 md:border-r">
            <div className="space-y-2 border-b border-[#e2e9ef] p-3">
              <Button
                type="button"
                size="sm"
                onClick={startCreateBlank}
                disabled={busy || confirmRemoval}
                className="w-full gap-1.5 text-xs"
              >
                <Plus size={14} /> Tạo hồ sơ mẫu mới
              </Button>
              <div className="relative">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-slate" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm mã hoặc tên mẫu..."
                  className="w-full rounded-lg border border-[#d9e4ec] bg-white py-1.5 pl-8 pr-2.5 text-xs text-navy outline-none focus:border-[#2f638c]"
                />
              </div>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
              {loading && templates.length === 0 ? (
                <p className="flex items-center gap-2 px-2 py-4 text-xs text-slate">
                  <Loader2 size={14} className="animate-spin" /> Đang tải hồ sơ mẫu...
                </p>
              ) : filteredTemplates.length === 0 ? (
                <p className="px-2 py-4 text-xs text-slate">Không tìm thấy hồ sơ mẫu phù hợp.</p>
              ) : (
                filteredTemplates.map((tpl) => {
                  const status = templateStatusKind(tpl.status);
                  const active = mode === "view-edit" && selectedId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={busy || confirmRemoval}
                      onClick={() => selectTemplate(tpl)}
                      className={`w-full rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? "border-[#2f638c] bg-white shadow-xs ring-2 ring-[#2f638c]/15"
                          : "border-transparent bg-white/75 hover:border-[#cbd5e1] hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-[#2f638c]">
                          {templateDisplayCode(tpl)}
                        </span>
                        <Badge tone={status === "Published" ? "green" : status === "Draft" ? "amber" : "navy"}>
                          {STATUS_LABEL[status]}
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs font-bold text-navy">{tpl.name}</p>
                      <p className="mt-0.5 text-[10px] text-slate">
                        {normalizeArtifactType(tpl.artifactType)} · {tpl.sections?.length ?? 0} đề mục
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: Editor / Detail */}
          <div className="flex min-h-0 flex-col overflow-y-auto p-5">
            {errorMsg && (
              <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {errorMsg}
              </div>
            )}

            {isReadOnly && selectedTemplate && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3">
                <div className="text-xs text-amber-950">
                  <p className="font-bold">{STATUS_LABEL[selectedStatus]} (chỉ xem)</p>
                  <p className="mt-0.5 text-[11px] text-amber-900/85">
                    {selectedStatus === "Archived"
                      ? "Mẫu không còn xuất hiện trong danh sách cho học viên hoặc Sprint mới. Bạn có thể nhân bản mẫu để dùng lại."
                      : "Mẫu đã ban hành không sửa trực tiếp để giữ nguyên cấu trúc cho học viên. Bạn có thể nhân bản mẫu để chỉnh sửa."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={startCloneFromSelected}
                    disabled={busy || confirmRemoval}
                    className="gap-1.5 text-xs"
                  >
                    <Copy size={13} /> Nhân bản &amp; chỉnh sửa các mục
                  </Button>
                  {selectedStatus === "Published" && attachSprintNo != null && onAttachToSprint && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busy || confirmRemoval}
                      onClick={() => {
                        onAttachToSprint(templateDisplayCode(selectedTemplate));
                        onClose();
                      }}
                      className="gap-1.5 text-xs"
                    >
                      <CheckCircle2 size={13} /> Gắn vào Sprint {attachSprintNo}
                    </Button>
                  )}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-navy">
                Mã hồ sơ mẫu *
                <input
                  disabled={mode !== "create" || editorDisabled}
                  maxLength={60}
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="VD: DEL-09 hoặc BRD-BORIS"
                  className={`${inputClass} mt-1 font-mono`}
                />
              </label>

              <label className="block text-xs font-bold text-navy">
                Loại tài liệu BA *
                <select
                  disabled={editorDisabled}
                  value={form.artifactType}
                  onChange={(e) => setForm({ ...form, artifactType: e.target.value })}
                  className={`${inputClass} mt-1`}
                >
                  {ARTIFACT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-3 block text-xs font-bold text-navy">
              Tên hồ sơ mẫu *
              <input
                disabled={editorDisabled}
                maxLength={200}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: Tài liệu đặc tả yêu cầu nghiệp vụ (BRD) — Đổi trả đa kênh"
                className={`${inputClass} mt-1`}
              />
            </label>

            <label className="mt-3 block text-xs font-bold text-navy">
              Mô tả mục đích sử dụng
              <textarea
                disabled={editorDisabled}
                rows={2}
                maxLength={1000}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Mô tả ngắn gọn khi nào học viên dùng hồ sơ mẫu này và yêu cầu đầu ra..."
                className={`${inputClass} mt-1`}
              />
            </label>

            <details className="mt-4 rounded-lg border border-slate/20 px-3 py-2">
              <summary className="cursor-pointer text-xs font-bold text-navy">Nội dung tài liệu nâng cao (tùy chọn)</summary>
              <p className="mt-2 text-xs text-slate">
                Nếu không nhập khung HTML hoặc checklist, trình soạn thảo sẽ tạo từ các đề mục bên dưới.
              </p>
              <section className="mt-3 grid gap-3 sm:grid-cols-2" aria-label="Thông tin tài liệu">
                {DOCUMENT_TEXT_FIELDS.map(({ key, label, maxLength }) => (
                  <label key={key} className="block text-xs font-bold text-navy">
                    {label}
                    <input
                      disabled={editorDisabled}
                      maxLength={maxLength}
                      value={form.document[key]}
                      onChange={(e) => updateDocument(key, e.target.value)}
                      className={`${inputClass} mt-1`}
                    />
                  </label>
                ))}
                <label className="block text-xs font-bold text-navy">
                  Thứ tự hiển thị
                  <input
                    type="number"
                    min={0}
                    max={2_147_483_647}
                    disabled={editorDisabled}
                    value={form.document.displayOrder}
                    onChange={(e) => updateDocument("displayOrder", e.target.value)}
                    className={`${inputClass} mt-1`}
                  />
                </label>
              </section>
              {DOCUMENT_CONTENT_FIELDS.map(({ key, label, placeholder }) => (
                <label key={key} className="mt-3 block text-xs font-bold text-navy">
                  {label}
                  <textarea
                    disabled={editorDisabled}
                    rows={4}
                    spellCheck={false}
                    maxLength={250_000}
                    value={form.document[key]}
                    placeholder={placeholder}
                    onChange={(e) => updateDocument(key, e.target.value)}
                    className={`${inputClass} mt-1 font-mono`}
                  />
                </label>
              ))}
            </details>

            {/* Sections list */}
            <div className="mt-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-navy">
                    Các mục trong hồ sơ mẫu ({form.sections.length})
                  </h4>
                  <p className="text-[11px] text-slate">
                    Học viên sẽ thấy chính xác các đề mục và hướng dẫn này trong trình soạn thảo A4.
                  </p>
                </div>
                {!isReadOnly && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={addSection}
                    disabled={editorDisabled}
                    className="gap-1 text-xs"
                  >
                    <Plus size={13} /> Thêm mục
                  </Button>
                )}
              </div>

              <div className="mt-3 space-y-3">
                {form.sections.map((sec, idx) => (
                  <div
                    key={sec.localId}
                    className="rounded-xl border border-[#d9e4ec] bg-[#f8fafc] p-3.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-navy">
                        <span className="grid h-5 w-5 place-items-center rounded bg-navy font-mono text-[10px] text-brass">
                          {idx + 1}
                        </span>
                        Đề mục #{idx + 1}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#d9e4ec] bg-white px-2 py-1 text-[11px] font-semibold text-navy">
                          <input
                            type="checkbox"
                            disabled={editorDisabled}
                            checked={sec.isRequired}
                            onChange={(e) =>
                              updateSection(sec.localId, { isRequired: e.target.checked })
                            }
                          />
                          Bắt buộc
                        </label>
                        {!isReadOnly && (
                          <>
                            <button
                              type="button"
                              disabled={editorDisabled || idx === 0}
                              onClick={() => moveSection(idx, -1)}
                              title="Đưa lên"
                              className="rounded-lg border border-[#d9e4ec] bg-white p-1 text-slate hover:text-navy disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={editorDisabled || idx === form.sections.length - 1}
                              onClick={() => moveSection(idx, 1)}
                              title="Đưa xuống"
                              className="rounded-lg border border-[#d9e4ec] bg-white p-1 text-slate hover:text-navy disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={editorDisabled || form.sections.length <= 1}
                              onClick={() => removeSection(sec.localId)}
                              title="Xóa mục"
                              className="rounded-lg border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-[160px_1fr]">
                      <label className="block text-[11px] font-semibold text-slate">
                        Mã mục *
                        <input
                          disabled={editorDisabled}
                          maxLength={80}
                          value={sec.sectionKey}
                          onChange={(e) =>
                            updateSection(sec.localId, { sectionKey: e.target.value })
                          }
                          placeholder="VD: SEC-01"
                          className={`${inputClass} mt-1 font-mono`}
                        />
                      </label>
                      <label className="block text-[11px] font-semibold text-slate">
                        Tiêu đề đề mục *
                        <input
                          disabled={editorDisabled}
                          maxLength={200}
                          value={sec.title}
                          onChange={(e) => updateSection(sec.localId, { title: e.target.value })}
                          placeholder="VD: 1. Hiện trạng quy trình & điểm nghẽn"
                          className={`${inputClass} mt-1`}
                        />
                      </label>
                    </div>

                    <label className="mt-2.5 block text-[11px] font-semibold text-slate">
                      Hướng dẫn / gợi ý cho học viên
                      <textarea
                        disabled={editorDisabled}
                        rows={2}
                        maxLength={2000}
                        value={sec.instructions}
                        onChange={(e) =>
                          updateSection(sec.localId, { instructions: e.target.value })
                        }
                        placeholder="Gợi ý nội dung cần có, tiêu chí hoàn thiện hoặc bảng mẫu..."
                        className={`${inputClass} mt-1`}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {confirmRemoval && selectedTemplate && (
          <section aria-label={removalLabel} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate/20 bg-rose-50 px-5 py-3">
            <p className="text-xs text-rose-800" role="status">
              {selectedStatus === "Draft"
                ? `Xóa vĩnh viễn bản nháp ${templateDisplayCode(selectedTemplate)}?`
                : `Lưu trữ ${templateDisplayCode(selectedTemplate)} và ẩn khỏi danh sách mẫu cho học viên và Sprint mới?`}
            </p>
            <Button type="button" size="sm" variant="secondary" disabled={removing} onClick={() => setConfirmRemoval(false)} autoFocus>
              Hủy
            </Button>
            <Button type="button" size="sm" variant="danger" disabled={removing} onClick={() => void handleRemove()}>
              {removing && <Loader2 size={13} className="animate-spin" />}
              {removalLabel}
            </Button>
          </section>
        )}

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e9ef] bg-[#f8fafc] px-5 py-3">
          <p className="text-[11px] text-slate">
            {mode === "create"
              ? "Đang soạn hồ sơ mẫu mới."
              : selectedTemplate
                ? `Đang xem ${templateDisplayCode(selectedTemplate)} (${STATUS_LABEL[selectedStatus]}).`
                : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {selectedTemplate && selectedStatus !== "Archived" && (
              <Button
                type="button"
                size="sm"
                variant="danger"
                disabled={busy || confirmRemoval}
                onClick={() => {
                  if (isAttachedLocally) {
                    const message = "Mẫu đang gắn với một Sprint trong kịch bản này. Hãy gỡ mẫu và lưu kịch bản trước.";
                    setErrorMsg(message);
                    toast.error(message);
                    return;
                  }
                  setErrorMsg(null);
                  setConfirmRemoval(true);
                }}
              >
                <Trash2 size={13} /> {removalLabel}
              </Button>
            )}
            <Button type="button" size="sm" variant="secondary" disabled={busy || confirmRemoval} onClick={requestClose}>
              Đóng
            </Button>
            {!isReadOnly && (mode === "create" || selectedTemplate) && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={editorDisabled}
                  onClick={() => void handleSave(false)}
                  className="gap-1.5 text-xs"
                >
                  {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                  Lưu bản nháp
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={editorDisabled}
                  onClick={() => void handleSave(true)}
                  className="gap-1.5 text-xs"
                >
                  {publishing ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  {attachSprintNo ? `Lưu, Ban hành & gắn Sprint ${attachSprintNo}` : "Lưu & Ban hành"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
