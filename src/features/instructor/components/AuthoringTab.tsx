import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "../../../utils/systemToast";
import { systemConfirm } from "../../../utils/systemConfirm";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Layers3,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  scenarioAuthoringService,
  type ScenarioDefinitionDto,
} from "../../../services/scenarioAuthoringService";
import { AuthoringRubricsManager } from "./AuthoringRubricsManager";
import { SprintTemplateAttach } from "./SprintTemplateAttach";
import { authoringFieldClass, FieldError, FieldLabel } from "./AuthoringFieldChrome";
import {
  firstErrorMessage,
  normalizeCodeInput,
  SCENARIO_LIMITS,
  summarizeExistingCodes,
  validateBlueprintFields,
  validateBusinessRuleFields,
  validateEventFields,
  validateKnowledgeFields,
  validatePersonaFields,
  type FieldErrors,
} from "./scenarioValidation";
import {
  createSprintPlan,
  emptySprintPlans,
  formatSprintDuration,
  renumberSprints,
  sprintsFromDefinition,
  toUpsertSprintPayload,
  type SprintPlan,
} from "./sprintAssignment";
import { Card } from "../../../components/ui/Card";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { AutoResizeTextarea } from "../../../components/ui/AutoResizeTextarea";
import { CollapsibleDetail } from "../../../components/common/CollapsibleDetail";
import {
  normalizeMultilineText,
  ReadableProse,
} from "../../../components/common/ReadableProse";
import { classNames } from "../../../utils/format";
import { catalogService, type ApplicationItem, type IndustryItem } from "../../../services/catalogService";
import {
  difficultyFromApi,
  eventTriggerFromApi,
  importanceFromApi,
  knowledgeAccessTypeFromApi,
  knowledgeAccessTypeToApi,
  knowledgeCategoryFromApi,
  dedupeScenarioCards,
  type ScenarioVersion,
  type StakeholderPersona,
  type AgentKnowledgeItem,
  type KnowledgeAccessLevel,
  type KnowledgePersonaAccess,
  type ScenarioEventConfig,
} from "../instructorData";

const KNOWLEDGE_ACCESS_OPTIONS: Array<{ value: KnowledgeAccessLevel; label: string }> = [
  { value: "Knows", label: "Biết đầy đủ (Knows)" },
  { value: "Partial", label: "Biết một phần (Partial)" },
  { value: "DoesNotKnow", label: "Không biết (DoesNotKnow)" },
];

function accessTypeShortLabel(accessType: KnowledgeAccessLevel): string {
  if (accessType === "Partial") return "Partial";
  if (accessType === "DoesNotKnow") return "DoesNotKnow";
  return "Knows";
}

function resolvePersonaAccess(k: AgentKnowledgeItem): KnowledgePersonaAccess[] {
  if (k.personaAccess && k.personaAccess.length > 0) return k.personaAccess;
  return (k.knownByStakeholders || []).map((personaCode) => ({
    personaCode,
    accessType: "Knows" as const,
    isHidden: k.confidentiality === "Tuyệt mật",
  }));
}

function formatPersonaAccessMeta(k: AgentKnowledgeItem): string {
  const rows = resolvePersonaAccess(k);
  if (!rows.length) return "—";
  return rows
    .map((a) => `${a.personaCode}:${accessTypeShortLabel(a.accessType)}${a.isHidden ? "(ẩn)" : ""}`)
    .join(", ");
}

function statusTone(status: string): "green" | "amber" | "red" | "navy" | "gray" {
  if (status === "Đã ban hành") return "green";
  if (status === "Từ chối") return "red";
  if (status === "Chờ duyệt") return "navy";
  if (status === "Lưu trữ") return "gray";
  return "amber";
}

function statusFromReviewState(
  reviewState: string | null | undefined,
  isPublished?: boolean
): ScenarioVersion["status"] {
  if (reviewState === "PendingReview") return "Chờ duyệt";
  if (reviewState === "Rejected") return "Từ chối";
  if (reviewState === "Published") return "Đã ban hành";
  if (reviewState === "Archived") return "Lưu trữ";
  if (reviewState === "Draft") return "Bản nháp";
  return isPublished ? "Đã ban hành" : "Bản nháp";
}

function importanceLabel(level: number): string {
  if (level <= 0) return "Thấp";
  if (level === 1) return "Trung bình";
  if (level === 2) return "Cao";
  return "Rất quan trọng";
}

function domainFromIndustry(name: string): ScenarioVersion["domain"] {
  const normalized = name.toLowerCase();
  if (normalized.includes("bán lẻ") || normalized.includes("retail")) return "Bán lẻ";
  if (normalized.includes("tài chính") || normalized.includes("fin")) return "Tài chính";
  return "Chuỗi cung ứng";
}

function categoryToApi(category: AgentKnowledgeItem["category"]) {
  if (category === "Thực tế quy trình") return 1;
  if (category === "Ràng buộc dữ liệu") return 2;
  if (category === "Kiến trúc hệ thống") return 4;
  return 3; // Policy / business rule
}

function triggerToApi(trigger: ScenarioEventConfig["triggerType"]) {
  if (trigger === "message_count") return 1;
  if (trigger === "time_elapsed") return 2;
  if (trigger === "after_sprint_ends") return 4;
  return 0; // Manual
}

function triggerFromApi(
  triggerType: number | string | undefined,
  conditionJson?: string | null
): ScenarioEventConfig["triggerType"] {
  return eventTriggerFromApi(triggerType, conditionJson);
}

/** DB bắt buộc ISJSON(TriggerConditionJson)=1 — bọc mô tả tiếng Việt thành JSON. */
function toTriggerConditionJson(
  triggerType: ScenarioEventConfig["triggerType"],
  afterSprintNo: number | undefined,
  note?: string
): string | undefined {
  if (triggerType === "after_sprint_ends") {
    return JSON.stringify({ afterSprintNo: Math.max(1, afterSprintNo || 1) });
  }
  const text = (note || "").trim();
  if (!text) return undefined;
  try {
    JSON.parse(text);
    return text;
  } catch {
    return JSON.stringify({ note: text });
  }
}

function parseAfterSprintNo(raw?: string | null): number | undefined {
  const text = (raw || "").trim();
  if (!text) return undefined;
  try {
    const parsed = JSON.parse(text) as { afterSprintNo?: number; sprintNo?: number };
    const n = parsed.afterSprintNo ?? parsed.sprintNo;
    if (typeof n === "number" && n > 0) return Math.floor(n);
  } catch {
    /* ignore */
  }
  return undefined;
}

function formatEventTimingLabel(ev: ScenarioEventConfig): string {
  if (ev.triggerType === "after_sprint_ends") {
    const n = ev.afterSprintNo || parseAfterSprintNo(ev.triggerCondition) || 1;
    return `Sau khi kết thúc Sprint ${n}`;
  }
  if (ev.triggerType === "message_count") return "Theo số tin nhắn";
  if (ev.triggerType === "time_elapsed") return "Theo thời gian đã trôi";
  return "Instructor/Admin kích hoạt thủ công";
}

function slugCode(prefix: string, value: string, index: number) {
  const raw = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "")
    .toUpperCase()
    .slice(0, 12);
  return `${prefix}${String(index + 1).padStart(2, "0")}${raw ? `-${raw}` : ""}`;
}

function uniqueSlugCode(prefix: string, value: string, existingCodes: Iterable<string>) {
  const used = new Set(Array.from(existingCodes, (c) => c.trim().toUpperCase()).filter(Boolean));
  let idx = used.size;
  let candidate = slugCode(prefix, value, idx);
  while (used.has(candidate.toUpperCase())) {
    idx += 1;
    candidate = slugCode(prefix, value, idx);
  }
  return candidate;
}

interface BlueprintDraft {
  summary: string;
  businessContext: string;
  businessProblem: string;
  businessObjectives: string;
  baRole: string;
  inScope: string;
  outOfScope: string;
  knownConstraints: string;
  difficulty: number;
  isFreeAccess: boolean;
}

const emptyPersonaForm = () => ({
  name: "",
  role: "",
  businessGoal: "",
  authority: "",
  knowledgeBoundary: "",
  hiddenInformation: "",
  conflictingStance: "",
  communicationStyle: "",
  personality: "",
});

type PersonaFormState = ReturnType<typeof emptyPersonaForm>;

const STANCE_MARKER = "Lập trường xung đột:";

function packBusinessConcerns(hiddenInformation: string, conflictingStance: string) {
  const hidden = hiddenInformation.trim();
  const stance = conflictingStance.trim();
  if (hidden && stance) return `${hidden}\n\n${STANCE_MARKER} ${stance}`;
  if (stance) return `${STANCE_MARKER} ${stance}`;
  return hidden || undefined;
}

function unpackBusinessConcerns(raw?: string | null) {
  const text = (raw || "").trim();
  if (!text) return { hiddenInformation: "", conflictingStance: "" };
  const idx = text.indexOf(STANCE_MARKER);
  if (idx < 0) return { hiddenInformation: text, conflictingStance: "" };
  return {
    hiddenInformation: text.slice(0, idx).trim(),
    conflictingStance: text.slice(idx + STANCE_MARKER.length).trim(),
  };
}

interface AuthoringTabProps {
  scenarios: ScenarioVersion[];
  personas: StakeholderPersona[];
  knowledgeItems: AgentKnowledgeItem[];
  events: ScenarioEventConfig[];
  onAddScenario: (scenario: ScenarioVersion) => void;
  onAddPersona: (persona: StakeholderPersona) => void;
  onUpdatePersona?: (persona: StakeholderPersona) => void;
  onAddKnowledge: (item: AgentKnowledgeItem) => void;
  onUpdateKnowledge?: (item: AgentKnowledgeItem) => void;
  onAddEvent: (event: ScenarioEventConfig) => void;
  onUpdateEvent?: (event: ScenarioEventConfig) => void;
  onUpdateScenario?: (scenarioId: string, patch: Partial<ScenarioVersion>) => void;
  onRemoveScenario?: (scenarioId: string) => void;
  onReplaceScenarioAssets?: (
    scenarioId: string,
    next: {
      personas: StakeholderPersona[];
      knowledgeItems: AgentKnowledgeItem[];
      events: ScenarioEventConfig[];
    }
  ) => void;
  onSubmitForReview: (scenarioId: string) => void;
  /** Trang admin chỉ có một danh sách. Trang instructor tách kịch bản của tôi và thư viện hệ thống. */
  listMode?: "admin" | "instructor";
  /** Danh sách chưa về — tránh hiện trạng thái trống trong lúc chờ. */
  listLoading?: boolean;
}

const emptyBlueprint = (): BlueprintDraft => ({
  summary: "",
  businessContext: "",
  businessProblem: "",
  businessObjectives: "",
  baRole: "Bạn là Business Analyst phụ trách khảo sát hiện trạng và đặc tả yêu cầu phần mềm.",
  inScope: "",
  outOfScope: "",
  knownConstraints: "",
  difficulty: 1,
  isFreeAccess: false,
});

const SPRINT_PLACEHOLDERS = [
  "VD: Lập BAP, stakeholder analysis và phạm vi",
  "VD: Phỏng vấn stakeholder, elicitation notes, business rules",
  "VD: Xử lý biến cố, cập nhật requirements package",
  "VD: Impact analysis, hoàn thiện RTM / SRS",
];

function sprintPlaceholder(idx: number): string {
  return SPRINT_PLACEHOLDERS[idx] ?? `VD: Nhiệm vụ Sprint ${idx + 1}`;
}

export function AuthoringTab({
  scenarios,
  personas,
  knowledgeItems,
  events,
  onAddScenario,
  onAddPersona,
  onUpdatePersona,
  onAddKnowledge,
  onUpdateKnowledge,
  onAddEvent,
  onUpdateEvent,
  onUpdateScenario,
  onRemoveScenario,
  onReplaceScenarioAssets,
  onSubmitForReview,
  listMode = "instructor",
  listLoading = false,
}: AuthoringTabProps) {
  /** Danh sách, tạo kịch bản mới, hoặc trang soạn version — không gắn form dưới danh sách. */
  const [workspaceSection, setWorkspaceSection] = useState<"list" | "create" | "editor">("list");
  const isCreatePage = workspaceSection === "create";
  const isEditorPage = workspaceSection === "editor";
  const isListPage = workspaceSection === "list";

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(scenarios[0]?.scenarioId || "");
  const [creatingVersionFor, setCreatingVersionFor] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<
    "blueprint" | "personas" | "knowledge" | "rules" | "events" | "rubrics"
  >("blueprint");
  const [domainFilter, setDomainFilter] = useState<string>("all");
  const [blueprint, setBlueprint] = useState<BlueprintDraft>(emptyBlueprint());
  const [sprints, setSprints] = useState<SprintPlan[]>(emptySprintPlans());
  const [businessRules, setBusinessRules] = useState<
    Array<{ code: string; title: string; description: string; isHidden: boolean; importance: number }>
  >([]);
  const [showNewRuleModal, setShowNewRuleModal] = useState(false);
  const [newRuleForm, setNewRuleForm] = useState({
    code: "",
    title: "",
    description: "",
    isHidden: true,
    importance: 2,
  });
  const [loadingDefinition, setLoadingDefinition] = useState(false);
  const [savingDefinition, setSavingDefinition] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const skipNextDefinitionFetchRef = useRef(false);

  const [blueprintErrors, setBlueprintErrors] = useState<FieldErrors>({});
  const [personaErrors, setPersonaErrors] = useState<FieldErrors>({});
  const [knowledgeErrors, setKnowledgeErrors] = useState<FieldErrors>({});
  const [ruleErrors, setRuleErrors] = useState<FieldErrors>({});
  const [eventErrors, setEventErrors] = useState<FieldErrors>({});

  const clearFieldError = (
    setter: React.Dispatch<React.SetStateAction<FieldErrors>>,
    key: string
  ) => {
    setter((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const updateBlueprint = (next: BlueprintDraft) => {
    setBlueprint(next);
    if (!isCreatingNew && !readOnly) setHasUnsavedChanges(true);
  };

  const syncSprints = (next: SprintPlan[]) => {
    setSprints(next);
    clearFieldError(setBlueprintErrors, "sprints");
    if (!isCreatingNew && !readOnly) {
      setHasUnsavedChanges(true);
      if (currentScenario && next.length > 0 && scenarioEvents.some((ev) => (ev.afterSprintNo || 0) > next.length)) {
        const clampedEvents = scenarioEvents.map((ev) => {
          if (ev.triggerType !== "after_sprint_ends" || !ev.afterSprintNo || ev.afterSprintNo <= next.length) {
            return ev;
          }
          return {
            ...ev,
            afterSprintNo: next.length,
            triggerCondition: `Sau khi kết thúc Sprint ${next.length}`,
          };
        });
        onReplaceScenarioAssets?.(currentScenario.scenarioId, {
          personas: scenarioPersonas,
          knowledgeItems: scenarioKnowledge,
          events: clampedEvents,
        });
      }
    }
  };

  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [creatingScenario, setCreatingScenario] = useState(false);
  const [showPersonaModal, setShowPersonaModal] = useState(false);
  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);
  const [showNewKnowledgeModal, setShowNewKnowledgeModal] = useState(false);
  const [editingKnowledgeId, setEditingKnowledgeId] = useState<string | null>(null);
  const [showNewEventModal, setShowNewEventModal] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingRuleIndex, setEditingRuleIndex] = useState<number | null>(null);
  const [newScenForm, setNewScenForm] = useState({
    title: "",
    code: "",
    domain: "Chuỗi cung ứng" as ScenarioVersion["domain"],
  });
  const [catalogIndustries, setCatalogIndustries] = useState<IndustryItem[]>([]);
  const [catalogApps, setCatalogApps] = useState<ApplicationItem[]>([]);
  const [selectedIndustryId, setSelectedIndustryId] = useState<number | "">("");
  const [appMode, setAppMode] = useState<"existing" | "new">("existing");
  const [selectedApplicationId, setSelectedApplicationId] = useState<number | "">("");
  const [newAppForm, setNewAppForm] = useState({ code: "", name: "" });
  const appsInIndustry = catalogApps.filter((app) => app.industry.id === selectedIndustryId);

  useEffect(() => {
    if (!isCreatingNew) return;
    let cancelled = false;
    (async () => {
      try {
        const [industries, apps] = await Promise.all([
          catalogService.getIndustries(),
          catalogService.getApplications(),
        ]);
        if (cancelled) return;
        setCatalogIndustries(industries);
        setCatalogApps(apps);
        setSelectedIndustryId((current) => {
          if (current !== "" && industries.some((item) => item.id === current)) return current;
          return industries[0]?.id ?? "";
        });
      } catch (err) {
        if (!cancelled) toast.alert(err instanceof Error ? err.message : "Không tải được danh sách ứng dụng.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isCreatingNew]);

  useEffect(() => {
    if (selectedIndustryId === "") return;
    const industry = catalogIndustries.find((item) => item.id === selectedIndustryId);
    if (industry) {
      setNewScenForm((form) =>
        form.domain === domainFromIndustry(industry.name)
          ? form
          : { ...form, domain: domainFromIndustry(industry.name) }
      );
    }
    setSelectedApplicationId((current) => {
      const matches = catalogApps.filter((app) => app.industry.id === selectedIndustryId);
      if (current !== "" && matches.some((app) => app.id === current)) return current;
      return matches[0]?.id ?? "";
    });
  }, [selectedIndustryId, catalogApps, catalogIndustries]);

  const [personaForm, setPersonaForm] = useState<PersonaFormState>(emptyPersonaForm);

  const emptyKnowledgeForm = () => ({
    code: "",
    title: "",
    category: "Quy tắc nghiệp vụ" as AgentKnowledgeItem["category"],
    content: "",
    confidentiality: "Nội bộ" as AgentKnowledgeItem["confidentiality"],
    personaAccess: [] as KnowledgePersonaAccess[],
  });
  const [newKnoForm, setNewKnoForm] = useState(emptyKnowledgeForm);

  const [newEventForm, setNewEventForm] = useState({
    title: "",
    triggerType: "after_sprint_ends" as ScenarioEventConfig["triggerType"],
    afterSprintNo: 1,
    triggerCondition: "Sau khi kết thúc Sprint 1",
    description: "",
    impactedRequirements: "",
    injectedFact: "",
  });

  const draftScenario: ScenarioVersion = useMemo(
    () => ({
      id: "SCV-NEW",
      scenarioId: newScenForm.code.trim().toUpperCase() || "NEW-DRAFT",
      scenarioTitle: newScenForm.title.trim() || "Kịch bản mới (chưa lưu)",
      domain: newScenForm.domain,
      versionNumber: "v1.0",
      status: "Bản nháp",
      baselineProblem: "",
      groundTruth: "",
      summary: blueprint.summary,
      businessContext: blueprint.businessContext,
      businessProblem: blueprint.businessProblem,
      businessObjectives: blueprint.businessObjectives,
      baRole: blueprint.baRole,
      assignment: "",
      inScope: blueprint.inScope,
      outOfScope: blueprint.outOfScope,
      knownConstraints: blueprint.knownConstraints,
      difficulty: blueprint.difficulty,
      stakeholdersCount: 0,
      eventsCount: 0,
      evidenceCount: 0,
      rubricCriteriaCount: 5,
      updatedAt: new Date().toLocaleDateString("vi-VN"),
    }),
    [newScenForm, blueprint]
  );

  const currentScenario = useMemo(() => {
    if (isCreatingNew) return draftScenario;
    return scenarios.find((s) => s.scenarioId === selectedScenarioId) || scenarios[0];
  }, [isCreatingNew, draftScenario, scenarios, selectedScenarioId]);

  const filteredScenarios = scenarios.filter((s) => domainFilter === "all" || s.domain === domainFilter);
  const myScenarios = dedupeScenarioCards(filteredScenarios.filter((s) => !s.isSystemLibrary));
  const libraryScenarios = dedupeScenarioCards(filteredScenarios.filter((s) => s.isSystemLibrary));
  const scenarioPersonas = isCreatingNew
    ? []
    : personas.filter((p) => p.scenarioId === (currentScenario?.scenarioId || selectedScenarioId));
  const scenarioKnowledge = isCreatingNew
    ? []
    : knowledgeItems.filter((k) => k.scenarioId === (currentScenario?.scenarioId || selectedScenarioId));
  const scenarioEvents = isCreatingNew
    ? []
    : events.filter((e) => e.scenarioId === (currentScenario?.scenarioId || selectedScenarioId));

  const activeDbId = isCreatingNew
    ? 0
    : parseInt(String(currentScenario?.id || "").replace(/\D+/g, ""), 10) || 0;
  const readOnly =
    !isCreatingNew &&
    (Boolean(currentScenario?.isSystemLibrary) ||
      currentScenario?.status === "Đã ban hành" ||
      currentScenario?.status === "Chờ duyệt");

  const beginCreateScenario = () => {
    setWorkspaceSection("create");
    setIsCreatingNew(true);
    setHasUnsavedChanges(false);
    setSelectedScenarioId("__new__");
    setActiveSubTab("blueprint");
    setBlueprintErrors({});
    setNewScenForm({ title: "", code: "", domain: "Chuỗi cung ứng" });
    setAppMode("existing");
    setNewAppForm({ code: "", name: "" });
    setBlueprint(emptyBlueprint());
    setSprints(emptySprintPlans());
    setBusinessRules([]);
  };

  const cancelCreateScenario = () => {
    setWorkspaceSection("list");
    setIsCreatingNew(false);
    setCreatingScenario(false);
    setHasUnsavedChanges(false);
    setBlueprintErrors({});
    setNewScenForm({ title: "", code: "", domain: "Chuỗi cung ứng" });
    setAppMode("existing");
    setNewAppForm({ code: "", name: "" });
    setSelectedScenarioId(scenarios[0]?.scenarioId || "");
  };

  const selectExistingScenario = (scenarioId: string) => {
    setWorkspaceSection("editor");
    setIsCreatingNew(false);
    setCreatingScenario(false);
    setHasUnsavedChanges(false);
    setBlueprintErrors({});
    setNewScenForm({ title: "", code: "", domain: "Chuỗi cung ứng" });
    setSelectedScenarioId(scenarioId);
    setActiveSubTab("blueprint");
    document.getElementById("app-main-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openListSection = async () => {
    if (isEditorPage && !readOnly && hasUnsavedChanges) {
      const ok = await systemConfirm(
        "Bạn có thay đổi chưa lưu (Blueprint, Personas, Knowledge, Rules hoặc Events). Nếu quay lại danh sách bây giờ sẽ mất các thay đổi chưa lưu. Vẫn quay lại?",
        { title: "Thay đổi chưa được lưu", confirmLabel: "Quay lại (bỏ thay đổi)", tone: "warning" }
      );
      if (!ok) return;
    }
    setWorkspaceSection("list");
    setIsCreatingNew(false);
    setCreatingScenario(false);
    setHasUnsavedChanges(false);
    setNewScenForm({ title: "", code: "", domain: "Chuỗi cung ứng" });
    setAppMode("existing");
    setNewAppForm({ code: "", name: "" });
    if (scenarios[0]?.scenarioId && selectedScenarioId === "__new__") {
      setSelectedScenarioId(scenarios[0].scenarioId);
    }
  };

  useEffect(() => {
    if (isCreatingNew) return;
    if (scenarios.length && !scenarios.some((s) => s.scenarioId === selectedScenarioId)) {
      setSelectedScenarioId(scenarios[0].scenarioId);
    }
  }, [scenarios, selectedScenarioId, isCreatingNew]);

  useEffect(() => {
    // Danh sách không cần full definition. Chỉ tải khi mở trang soạn.
    if (!isEditorPage || isCreatingNew || !currentScenario || !activeDbId) return;
    if (skipNextDefinitionFetchRef.current) {
      skipNextDefinitionFetchRef.current = false;
      return;
    }

    let cancelled = false;
    const hydrateFromList = () => {
      setBlueprint({
        summary: currentScenario.summary || currentScenario.scenarioTitle || "",
        businessContext: currentScenario.businessContext || currentScenario.baselineProblem || "",
        businessProblem: currentScenario.businessProblem || currentScenario.groundTruth || "",
        businessObjectives: currentScenario.businessObjectives || "",
        baRole:
          currentScenario.baRole ||
          "Bạn là Business Analyst phụ trách khảo sát hiện trạng và đặc tả yêu cầu phần mềm.",
        inScope: currentScenario.inScope || "",
        outOfScope: currentScenario.outOfScope || "",
        knownConstraints: currentScenario.knownConstraints || "",
        difficulty: currentScenario.difficulty ?? 1,
        isFreeAccess: Boolean((currentScenario as { isFreeAccess?: boolean }).isFreeAccess),
      });
      setSprints(emptySprintPlans());
      setBusinessRules([]);
    };

    hydrateFromList();
    setLoadingDefinition(true);
    scenarioAuthoringService
      .getDefinition(activeDbId)
      .then((def) => {
        if (cancelled) return;
        applyDefinitionToUi(def);
      })
      .catch(() => {
        /* keep list hydrate */
      })
      .finally(() => {
        if (!cancelled) setLoadingDefinition(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isEditorPage, isCreatingNew, currentScenario?.id, currentScenario?.scenarioId]);

  const applyDefinitionToUi = (def: ScenarioDefinitionDto) => {
    const resolvedSprints = sprintsFromDefinition(def.sprints).map((s) => ({
      ...s,
      focus: normalizeMultilineText(s.focus),
    }));
    setBlueprint({
      summary: normalizeMultilineText(def.summary || def.scenarioTitle || ""),
      businessContext: normalizeMultilineText(def.businessContext || ""),
      businessProblem: normalizeMultilineText(def.businessProblem || ""),
      businessObjectives: normalizeMultilineText(def.businessObjectives || ""),
      baRole: normalizeMultilineText(def.baRole || ""),
      inScope: normalizeMultilineText(def.inScope || ""),
      outOfScope: normalizeMultilineText(def.outOfScope || ""),
      knownConstraints: normalizeMultilineText(def.knownConstraints || ""),
      difficulty: difficultyFromApi(def.difficulty),
      isFreeAccess: Boolean(def.isFreeAccess),
    });
    setSprints(resolvedSprints);
    setBusinessRules(
      (def.businessRules || []).map((r) => ({
        code: r.code,
        title: r.title,
        description: normalizeMultilineText(r.description),
        isHidden: Boolean(r.isHidden),
        importance: importanceFromApi(r.importance),
      }))
    );

    const nextPersonas: StakeholderPersona[] = (def.personas || []).map((p, index) => {
      const concerns = unpackBusinessConcerns(p.businessConcerns);
      return {
        id: `PER-${p.id}`,
        code: `P${String(index + 1).padStart(2, "0")}`,
        scenarioId: def.scenarioCode,
        name: p.name,
        role: p.stakeholderRole,
        department: "",
        businessGoal: p.goals || "",
        authority: p.responsibilities || "",
        knowledgeBoundary: p.painPoints || "",
        hiddenInformation: concerns.hiddenInformation,
        conflictingStance: concerns.conflictingStance,
        communicationStyle: p.communicationStyle || "",
        personality: p.personality || "",
        status: "Đã kiểm thử đạt" as const,
      };
    });

    const personaCodeByName = new Map(nextPersonas.map((p) => [p.name, p.code || ""]));
    const nextKnowledge: AgentKnowledgeItem[] = (def.knowledgeItems || []).map((k) => {
      const personaAccess: KnowledgePersonaAccess[] = (k.accessList || []).map((a) => ({
        personaCode: personaCodeByName.get(a.personaName) || a.personaName,
        accessType: knowledgeAccessTypeFromApi(a.accessType),
        isHidden: !!a.isHidden,
      }));
      return {
        id: `KNO-${k.id}`,
        code: k.code,
        scenarioId: def.scenarioCode,
        title: k.title,
        category: knowledgeCategoryFromApi(k.category),
        content: normalizeMultilineText(k.content),
        confidentiality: personaAccess.some((a) => a.isHidden) ? "Tuyệt mật" : "Nội bộ",
        knownByStakeholders: personaAccess.map((a) => a.personaCode).filter(Boolean),
        personaAccess,
      };
    });

    const nextEvents: ScenarioEventConfig[] = (def.events || []).map((ev) => {
      const triggerType = triggerFromApi(ev.triggerType, ev.triggerConditionJson);
      const afterSprintNo = parseAfterSprintNo(ev.triggerConditionJson);
      const draft: ScenarioEventConfig = {
        id: `EV-${ev.id}`,
        scenarioId: def.scenarioCode,
        title: ev.title,
        triggerType,
        afterSprintNo,
        triggerCondition: "",
        description: normalizeMultilineText(ev.description),
        impactedRequirements: [],
        injectedFact: normalizeMultilineText(ev.eventContent),
      };
      draft.triggerCondition = formatEventTimingLabel(draft);
      return draft;
    });

    onReplaceScenarioAssets?.(def.scenarioCode, {
      personas: nextPersonas,
      knowledgeItems: nextKnowledge,
      events: nextEvents,
    });
    onUpdateScenario?.(def.scenarioCode, {
      id: `SCV-${def.id}`,
      versionNumber: `v${def.versionNo}.0`,
      status: statusFromReviewState(def.reviewState, def.isPublished),
      scenarioTitle: def.scenarioTitle,
      summary: def.summary || undefined,
      businessContext: def.businessContext,
      businessProblem: def.businessProblem,
      businessObjectives: def.businessObjectives,
      baRole: def.baRole,
      assignment: "",
      inScope: def.inScope || undefined,
      outOfScope: def.outOfScope || undefined,
      knownConstraints: def.knownConstraints || undefined,
      difficulty: difficultyFromApi(def.difficulty),
      baselineProblem: def.businessContext,
      groundTruth: def.businessProblem,
      stakeholdersCount: nextPersonas.length,
      eventsCount: nextEvents.length,
      evidenceCount: nextKnowledge.length,
      reviewComment: def.reviewComment || undefined,
    });
    setHasUnsavedChanges(false);
  };

  const buildSavePayload = () => {
    const personaPayload = scenarioPersonas.map((p, index) => ({
      code: p.code || slugCode("P", p.name, index),
      name: p.name,
      stakeholderRole: p.role,
      responsibilities: p.authority || undefined,
      goals: p.businessGoal || undefined,
      painPoints: p.knowledgeBoundary || undefined,
      businessConcerns: packBusinessConcerns(p.hiddenInformation, p.conflictingStance),
      communicationStyle: p.communicationStyle || undefined,
      personality: p.personality || undefined,
      displayOrder: index + 1,
      isActive: true,
    }));

    const codeByLocalId = new Map(
      scenarioPersonas.map((p, index) => [p.id, p.code || slugCode("P", p.name, index)])
    );
    const codeByName = new Map(personaPayload.map((p) => [p.name, p.code]));

    const knowledgePayload = scenarioKnowledge.map((k, index) => {
      const resolved = resolvePersonaAccess(k);
      const accessByCode = new Map<string, KnowledgePersonaAccess>();
      for (const row of resolved) {
        const personaCode = codeByLocalId.get(row.personaCode) || codeByName.get(row.personaCode) || row.personaCode;
        if (!personaCode) continue;
        accessByCode.set(personaCode, {
          personaCode,
          accessType: row.accessType,
          isHidden: row.isHidden,
        });
      }
      const accessList = Array.from(accessByCode.values()).map((row) => ({
        personaCode: row.personaCode,
        accessType: knowledgeAccessTypeToApi(row.accessType),
        isHidden: row.isHidden,
      }));
      return {
        code: k.code || slugCode("K", k.title, index),
        title: k.title,
        content: k.content,
        category: categoryToApi(k.category),
        importance: accessList.some((a) => a.isHidden) || k.confidentiality === "Tuyệt mật" ? 3 : 2,
        accessList,
      };
    });

    const eventPayload = scenarioEvents.map((ev, index) => ({
      title: ev.title,
      description: ev.description || ev.title,
      triggerType: triggerToApi(ev.triggerType),
      triggerConditionJson: toTriggerConditionJson(
        ev.triggerType,
        ev.afterSprintNo,
        ev.triggerCondition
      ),
      eventContent: ev.injectedFact || ev.description || ev.title,
      displayOrder: index + 1,
      isActive: true,
    }));

    return {
      summary: blueprint.summary.trim() || currentScenario?.scenarioTitle,
      businessContext: blueprint.businessContext.trim(),
      businessProblem: blueprint.businessProblem.trim(),
      businessObjectives: blueprint.businessObjectives.trim(),
      baRole: blueprint.baRole.trim() || "Business Analyst",
      assignment: "",
      inScope: blueprint.inScope.trim() || undefined,
      outOfScope: blueprint.outOfScope.trim() || undefined,
      knownConstraints: blueprint.knownConstraints.trim() || undefined,
      difficulty: blueprint.difficulty,
      isFreeAccess: Number(blueprint.difficulty) === 0 && blueprint.isFreeAccess,
      personas: personaPayload,
      knowledgeItems: knowledgePayload,
      businessRules: businessRules.map((r) => ({
        code: r.code,
        title: r.title,
        description: r.description,
        isHidden: r.isHidden,
        importance: r.importance,
      })),
      events: eventPayload,
      sprints: toUpsertSprintPayload(sprints),
    };
  };

  const validateBlueprintStep = (creating: boolean): boolean => {
    const errors = validateBlueprintFields({
      isCreatingNew: creating,
      code: newScenForm.code,
      title: newScenForm.title,
      selectedIndustryId,
      appMode,
      selectedApplicationId,
      newAppCode: newAppForm.code,
      newAppName: newAppForm.name,
      existingScenarioCodes: summarizeExistingCodes(scenarios),
      existingAppCodesInIndustry: appsInIndustry.map((a) => a.code),
      summary: blueprint.summary,
      businessContext: blueprint.businessContext,
      businessProblem: blueprint.businessProblem,
      businessObjectives: blueprint.businessObjectives,
      baRole: blueprint.baRole,
      inScope: blueprint.inScope,
      outOfScope: blueprint.outOfScope,
      knownConstraints: blueprint.knownConstraints,
      sprints,
    });
    setBlueprintErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (!firstErr) return true;
    if (errors.application && appMode === "existing" && appsInIndustry.length === 0) {
      setAppMode("new");
    }
    setActiveSubTab("blueprint");
    toast.alert(firstErr);
    return false;
  };

  const handleCreateScenario = async () => {
    if (!validateBlueprintStep(true)) return;

    setCreatingScenario(true);
    try {
      let applicationId = Number(selectedApplicationId);
      if (appMode === "new") {
        const createdApp = await catalogService.createApplication({
          industryId: Number(selectedIndustryId),
          code: newAppForm.code.trim().toUpperCase(),
          name: newAppForm.name.trim(),
          description: null,
          status: "Active",
          displayOrder: appsInIndustry.length + 1,
        });
        applicationId = createdApp.id;
        setCatalogApps((prev) => [...prev, createdApp]);
        setSelectedApplicationId(createdApp.id);
        setAppMode("existing");
        setNewAppForm({ code: "", name: "" });
      }

      const normalizedCode = newScenForm.code.trim().toUpperCase();
      const created = await scenarioAuthoringService.createScenario({
        applicationId,
        code: normalizedCode,
        title: newScenForm.title.trim(),
        description: blueprint.businessProblem.trim() || newScenForm.title.trim(),
        summary: blueprint.summary.trim() || newScenForm.title.trim(),
        businessContext: blueprint.businessContext.trim(),
        businessProblem: blueprint.businessProblem.trim(),
        businessObjectives: blueprint.businessObjectives.trim(),
        baRole:
          blueprint.baRole.trim() ||
          "Bạn là Business Analyst phụ trách khảo sát hiện trạng và đặc tả yêu cầu phần mềm.",
        assignment: "",
      });

      const versionId = created.initialVersionId || created.currentDraftVersionId || created.id;
      const scenarioCode = (created.code || normalizedCode).trim();

      let savedDef: ScenarioDefinitionDto | null = null;
      let defSaveFailed = false;
      try {
        savedDef = await scenarioAuthoringService.updateDefinition(versionId, {
          summary: blueprint.summary.trim() || newScenForm.title.trim(),
          businessContext: blueprint.businessContext.trim(),
          businessProblem: blueprint.businessProblem.trim(),
          businessObjectives: blueprint.businessObjectives.trim(),
          baRole:
            blueprint.baRole.trim() ||
            "Bạn là Business Analyst phụ trách khảo sát hiện trạng và đặc tả yêu cầu phần mềm.",
          assignment: "",
          inScope: blueprint.inScope.trim() || undefined,
          outOfScope: blueprint.outOfScope.trim() || undefined,
          knownConstraints: blueprint.knownConstraints.trim() || undefined,
          difficulty: blueprint.difficulty,
          isFreeAccess: Number(blueprint.difficulty) === 0 && blueprint.isFreeAccess,
          personas: [],
          knowledgeItems: [],
          businessRules: businessRules,
          events: [],
          sprints: toUpsertSprintPayload(sprints),
        });
      } catch {
        defSaveFailed = true;
      }

      const newSc: ScenarioVersion = {
        id: `SCV-${versionId}`,
        scenarioId: scenarioCode,
        scenarioTitle: created.title || newScenForm.title.trim(),
        domain: newScenForm.domain,
        versionNumber: "v1.0",
        status: "Bản nháp",
        baselineProblem: blueprint.businessContext,
        groundTruth: blueprint.businessProblem,
        summary: blueprint.summary || newScenForm.title.trim(),
        businessContext: blueprint.businessContext,
        businessProblem: blueprint.businessProblem,
        businessObjectives: blueprint.businessObjectives,
        baRole: blueprint.baRole,
        assignment: "",
        inScope: blueprint.inScope,
        outOfScope: blueprint.outOfScope,
        knownConstraints: blueprint.knownConstraints,
        difficulty: blueprint.difficulty,
        stakeholdersCount: 0,
        eventsCount: 0,
        evidenceCount: 0,
        rubricCriteriaCount: 5,
        updatedAt: new Date().toLocaleDateString("vi-VN"),
      };
      skipNextDefinitionFetchRef.current = true;
      onAddScenario(newSc);
      setIsCreatingNew(false);
      setSelectedScenarioId(newSc.scenarioId);
      setNewScenForm({ title: "", code: "", domain: "Chuỗi cung ứng" });
      setAppMode("existing");
      setNewAppForm({ code: "", name: "" });
      setWorkspaceSection("editor");
      if (savedDef) {
        applyDefinitionToUi(savedDef);
        setActiveSubTab("personas");
        toast.success("Đã tạo kịch bản nháp! Tiếp tục thêm Personas và Knowledge rồi gửi Expert duyệt.");
      } else if (defSaveFailed) {
        setHasUnsavedChanges(true);
        setActiveSubTab("blueprint");
        toast.alert(
          "Đã tạo kịch bản nháp nhưng chưa lưu được lộ trình Sprint/Phạm vi. Hãy bấm «Lưu định nghĩa» trước khi tiếp tục."
        );
      } else {
        setHasUnsavedChanges(false);
        setActiveSubTab("personas");
        toast.success("Đã tạo kịch bản nháp! Tiếp tục thêm Personas và Knowledge rồi gửi Expert duyệt.");
      }
      document.getElementById("app-main-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.alert(err instanceof Error ? err.message : "Không tạo được kịch bản trên máy chủ.");
    } finally {
      setCreatingScenario(false);
    }
  };

  const handleSaveDefinition = async () => {
    if (!activeDbId) {
      toast.alert("Chưa xác định được versionId của kịch bản.");
      return;
    }
    if (readOnly) {
      toast.alert("Kịch bản đang chờ duyệt hoặc đã ban hành nên không thể sửa.");
      return;
    }
    if (!validateBlueprintStep(false)) return;

    setSavingDefinition(true);
    try {
      const saved = await scenarioAuthoringService.updateDefinition(activeDbId, buildSavePayload());
      applyDefinitionToUi(saved);
      toast.success("Đã lưu định nghĩa kịch bản (blueprint + personas + knowledge + events) lên máy chủ.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không lưu được định nghĩa kịch bản.");
    } finally {
      setSavingDefinition(false);
    }
  };

  const handleSubmitForReview = async (scId: string) => {
    if (!activeDbId || submittingReview) return;
    if (!validateBlueprintStep(false)) return;
    if (scenarioPersonas.length === 0) {
      toast.error("Cần thêm ít nhất 1 Persona ở bước 2 trước khi gửi Expert duyệt.");
      setActiveSubTab("personas");
      return;
    }
    const payload = buildSavePayload();
    const coveredPersonaCodes = new Set(
      (payload.knowledgeItems || []).flatMap((k) => (k.accessList || []).map((a) => a.personaCode))
    );
    const missingKnowledgePersonas = (payload.personas || [])
      .filter((p) => !coveredPersonaCodes.has(p.code))
      .map((p) => p.name);
    if (missingKnowledgePersonas.length > 0) {
      toast.error(
        `Mỗi Persona cần được gán ít nhất 1 Knowledge ở bước 3. Còn thiếu: ${missingKnowledgePersonas.join(", ")}.`
      );
      setActiveSubTab("knowledge");
      return;
    }

    setSubmittingReview(true);
    try {
      // Persist latest draft before submit so Expert sees full definition.
      if (!readOnly) {
        const saved = await scenarioAuthoringService.updateDefinition(activeDbId, payload);
        applyDefinitionToUi(saved);
      }
      await scenarioAuthoringService.submitForReview(activeDbId);
      onSubmitForReview(scId);
      onUpdateScenario?.(scId, { status: "Chờ duyệt" });
      setHasUnsavedChanges(false);
      toast.success("Đã gửi kịch bản cho Expert duyệt!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không gửi được yêu cầu duyệt.");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleCreateVersion = async (scenario: ScenarioVersion) => {
    const versionId = parseInt(String(scenario.id || "").replace(/\D+/g, ""), 10) || 0;
    if (!versionId || creatingVersionFor) {
      if (!versionId) toast.alert("Chưa xác định được kịch bản.");
      return;
    }
    setCreatingVersionFor(scenario.scenarioId);
    try {
      const def = await scenarioAuthoringService.getDefinition(versionId);
      const created = await scenarioAuthoringService.createVersion(
        def.scenarioId,
        true,
        def.summary || undefined
      );
      skipNextDefinitionFetchRef.current = true;
      onUpdateScenario?.(scenario.scenarioId, {
        id: `SCV-${created.id}`,
        versionNumber: `v${created.versionNo}.0`,
        status: "Bản nháp",
        reviewComment: undefined,
        summary: created.summary || def.summary || scenario.summary,
      });
      setWorkspaceSection("editor");
      setIsCreatingNew(false);
      setSelectedScenarioId(scenario.scenarioId);
      const fresh = await scenarioAuthoringService.getDefinition(created.id);
      applyDefinitionToUi(fresh);
      setActiveSubTab("blueprint");
      document.getElementById("app-main-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
      toast.success(
        `Đã tạo version mới v${created.versionNo}. Bạn có thể sửa blueprint, knowledge, rules, events rồi bấm Lưu định nghĩa. Nếu không muốn giữ bản này, dùng «Xóa bản nháp».`
      );
    } catch (err) {
      toast.alert(err instanceof Error ? err.message : "Không tạo được version mới.");
    } finally {
      setCreatingVersionFor(null);
    }
  };

  const handleDiscardDraft = async () => {
    if (!currentScenario || !activeDbId) {
      toast.alert("Chưa xác định được bản nháp hiện tại.");
      return;
    }
    if (currentScenario.status !== "Bản nháp" && currentScenario.status !== "Từ chối") {
      toast.alert("Chỉ xóa được bản nháp hoặc bản bị từ chối.");
      return;
    }
    const ok = await systemConfirm(
      `Xóa bản ${currentScenario.versionNumber}? Thao tác này không hoàn tác. Nếu còn version đã ban hành, hệ thống sẽ quay về bản đó.`,
      { title: "Xóa bản nháp", confirmLabel: "Xóa", tone: "error" }
    );
    if (!ok) return;

    try {
      const result = await scenarioAuthoringService.discardDraft(activeDbId);
      const scId = currentScenario.scenarioId;

      if (result.scenarioDeleted || !result.fallbackVersionId) {
        onRemoveScenario?.(scId);
        setSelectedScenarioId("");
        setBlueprint(emptyBlueprint());
        setSprints(emptySprintPlans());
        setBusinessRules([]);
        setWorkspaceSection("list");
        toast.alert("Đã xóa bản nháp (và kịch bản vì không còn version nào).");
        return;
      }

      const fallback = await scenarioAuthoringService.getDefinition(result.fallbackVersionId);
      onUpdateScenario?.(scId, {
        id: `SCV-${fallback.id}`,
        versionNumber: `v${fallback.versionNo}.0`,
        status: statusFromReviewState(fallback.reviewState, fallback.isPublished),
        reviewComment: fallback.reviewComment || undefined,
        summary: fallback.summary || result.fallbackSummary || "",
      });
      applyDefinitionToUi(fallback);
      setActiveSubTab("blueprint");
      toast.success(
        `Đã xóa bản nháp. Đang mở lại version v${result.fallbackVersionNo ?? fallback.versionNo}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không xóa được bản nháp.";
      toast.alert(
        msg.includes("Đã xảy ra lỗi máy chủ") || /not found|404/i.test(msg)
          ? "Không xóa được bản nháp. Hãy restart API (endpoint xóa bản nháp mới) rồi thử lại.\n\n" + msg
          : msg
      );
    }
  };

  const openCreatePersona = () => {
    setEditingPersonaId(null);
    setPersonaErrors({});
    setPersonaForm(emptyPersonaForm());
    setShowPersonaModal(true);
  };

  const openEditPersona = (p: StakeholderPersona) => {
    setEditingPersonaId(p.id);
    setPersonaErrors({});
    setPersonaForm({
      name: p.name,
      role: p.role,
      businessGoal: p.businessGoal,
      authority: p.authority,
      knowledgeBoundary: p.knowledgeBoundary,
      hiddenInformation: p.hiddenInformation,
      conflictingStance: p.conflictingStance,
      communicationStyle: p.communicationStyle || "",
      personality: p.personality || "",
    });
    setShowPersonaModal(true);
  };

  const closePersonaModal = () => {
    setShowPersonaModal(false);
    setEditingPersonaId(null);
    setPersonaErrors({});
    setPersonaForm(emptyPersonaForm());
  };

  const handleSavePersona = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentScenario) return;
    const errors = validatePersonaFields(personaForm, scenarioPersonas, editingPersonaId);
    setPersonaErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (firstErr) {
      toast.error(firstErr);
      return;
    }
    const trimmedName = personaForm.name.trim();

    if (editingPersonaId) {
      const existing = scenarioPersonas.find((p) => p.id === editingPersonaId);
      if (!existing) return;
      onUpdatePersona?.({
        ...existing,
        name: trimmedName,
        role: personaForm.role.trim(),
        department: "",
        businessGoal: personaForm.businessGoal.trim(),
        authority: personaForm.authority.trim(),
        knowledgeBoundary: personaForm.knowledgeBoundary.trim(),
        hiddenInformation: personaForm.hiddenInformation.trim(),
        conflictingStance: personaForm.conflictingStance.trim(),
        communicationStyle: personaForm.communicationStyle.trim(),
        personality: personaForm.personality.trim(),
      });
    } else {
      const code = uniqueSlugCode(
        "P",
        trimmedName,
        scenarioPersonas.map((p) => p.code || p.id)
      );
      onAddPersona({
        id: `per-${Date.now()}`,
        code,
        scenarioId: currentScenario.scenarioId,
        name: trimmedName,
        role: personaForm.role.trim(),
        department: "",
        businessGoal: personaForm.businessGoal.trim(),
        authority: personaForm.authority.trim(),
        knowledgeBoundary: personaForm.knowledgeBoundary.trim(),
        hiddenInformation: personaForm.hiddenInformation.trim(),
        conflictingStance: personaForm.conflictingStance.trim(),
        communicationStyle: personaForm.communicationStyle.trim(),
        personality: personaForm.personality.trim(),
        status: "Đã kiểm thử đạt",
      });
    }
    setHasUnsavedChanges(true);
    closePersonaModal();
  };

  const handleDeletePersona = async (persona: StakeholderPersona) => {
    if (!currentScenario || readOnly) return;
    const ok = await systemConfirm(
      `Xóa persona "${persona.name}"? Quyền truy cập Knowledge gắn với persona này cũng sẽ được gỡ khỏi bản nháp.`,
      { title: "Xóa persona", confirmLabel: "Xóa", tone: "error" }
    );
    if (!ok) return;
    const removedKeys = new Set([persona.code || "", persona.id, persona.name].filter(Boolean));
    const nextPersonas = scenarioPersonas.filter((p) => p.id !== persona.id);
    const nextKnowledge = scenarioKnowledge.map((k) => {
      const nextAccess = resolvePersonaAccess(k).filter((a) => !removedKeys.has(a.personaCode));
      return {
        ...k,
        personaAccess: nextAccess,
        knownByStakeholders: nextAccess.map((a) => a.personaCode),
      };
    });
    onReplaceScenarioAssets?.(currentScenario.scenarioId, {
      personas: nextPersonas,
      knowledgeItems: nextKnowledge,
      events: scenarioEvents,
    });
    setHasUnsavedChanges(true);
  };

  const openCreateKnowledge = () => {
    if (scenarioPersonas.length === 0) {
      toast.alert("Hãy thêm ít nhất 1 Persona ở bước 2 trước khi thêm Knowledge.");
      setActiveSubTab("personas");
      return;
    }
    setEditingKnowledgeId(null);
    setKnowledgeErrors({});
    setNewKnoForm(emptyKnowledgeForm());
    setShowNewKnowledgeModal(true);
  };

  const openEditKnowledge = (k: AgentKnowledgeItem) => {
    setEditingKnowledgeId(k.id);
    setKnowledgeErrors({});
    setNewKnoForm({
      code: k.code || "",
      title: k.title,
      category: k.category,
      content: k.content,
      confidentiality: k.confidentiality,
      personaAccess: resolvePersonaAccess(k).map((a) => ({ ...a })),
    });
    setShowNewKnowledgeModal(true);
  };

  const toggleKnowledgePersona = (personaCode: string, checked: boolean) => {
    setNewKnoForm((prev) => {
      if (!checked) {
        return {
          ...prev,
          personaAccess: prev.personaAccess.filter((a) => a.personaCode !== personaCode),
        };
      }
      if (prev.personaAccess.some((a) => a.personaCode === personaCode)) return prev;
      return {
        ...prev,
        personaAccess: [
          ...prev.personaAccess,
          {
            personaCode,
            accessType: "Knows" as const,
            isHidden: prev.confidentiality === "Tuyệt mật",
          },
        ],
      };
    });
  };

  const updateKnowledgePersonaAccess = (
    personaCode: string,
    patch: Partial<Pick<KnowledgePersonaAccess, "accessType" | "isHidden">>
  ) => {
    setNewKnoForm((prev) => ({
      ...prev,
      personaAccess: prev.personaAccess.map((a) =>
        a.personaCode === personaCode ? { ...a, ...patch } : a
      ),
    }));
  };

  const handleCreateKnowledge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentScenario) return;
    const errors = validateKnowledgeFields(newKnoForm, scenarioKnowledge, editingKnowledgeId);
    setKnowledgeErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (firstErr) {
      toast.alert(firstErr);
      return;
    }
    const personaAccess = newKnoForm.personaAccess.map((a) => ({ ...a }));
    const knownByStakeholders = personaAccess.map((a) => a.personaCode);
    const confidentiality: AgentKnowledgeItem["confidentiality"] = personaAccess.some((a) => a.isHidden)
      ? "Tuyệt mật"
      : newKnoForm.confidentiality === "Công khai"
        ? "Công khai"
        : "Nội bộ";

    const existingK = editingKnowledgeId
      ? scenarioKnowledge.find((k) => k.id === editingKnowledgeId)
      : undefined;
    const resolvedCode =
      newKnoForm.code.trim().toUpperCase() ||
      existingK?.code ||
      uniqueSlugCode(
        "K",
        newKnoForm.title,
        scenarioKnowledge.filter((k) => k.id !== editingKnowledgeId).map((k) => k.code || "")
      );

    if (editingKnowledgeId) {
      if (!existingK) return;
      onUpdateKnowledge?.({
        ...existingK,
        code: resolvedCode,
        title: newKnoForm.title.trim(),
        category: newKnoForm.category,
        content: normalizeMultilineText(newKnoForm.content.trim()),
        confidentiality,
        knownByStakeholders,
        personaAccess,
      });
    } else {
      const newK: AgentKnowledgeItem = {
        id: `kno-${Date.now()}`,
        code: resolvedCode,
        scenarioId: currentScenario.scenarioId,
        title: newKnoForm.title.trim(),
        category: newKnoForm.category,
        content: normalizeMultilineText(newKnoForm.content.trim()),
        confidentiality,
        knownByStakeholders,
        personaAccess,
      };
      onAddKnowledge(newK);
    }
    setHasUnsavedChanges(true);
    setShowNewKnowledgeModal(false);
    setEditingKnowledgeId(null);
    setNewKnoForm(emptyKnowledgeForm());
  };

  const handleDeleteKnowledge = async (item: AgentKnowledgeItem) => {
    if (!currentScenario || readOnly) return;
    const ok = await systemConfirm(`Xóa knowledge "${item.title}" khỏi bản nháp?`, {
      title: "Xóa knowledge",
      confirmLabel: "Xóa",
      tone: "error",
    });
    if (!ok) return;
    onReplaceScenarioAssets?.(currentScenario.scenarioId, {
      personas: scenarioPersonas,
      knowledgeItems: scenarioKnowledge.filter((k) => k.id !== item.id),
      events: scenarioEvents,
    });
    setHasUnsavedChanges(true);
  };

  const openCreateRule = () => {
    setEditingRuleIndex(null);
    setRuleErrors({});
    setNewRuleForm({ code: "", title: "", description: "", isHidden: true, importance: 2 });
    setShowNewRuleModal(true);
  };

  const openEditRule = (idx: number) => {
    const rule = businessRules[idx];
    if (!rule) return;
    setEditingRuleIndex(idx);
    setRuleErrors({});
    setNewRuleForm({
      code: rule.code,
      title: rule.title,
      description: rule.description,
      isHidden: rule.isHidden,
      importance: rule.importance,
    });
    setShowNewRuleModal(true);
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateBusinessRuleFields(newRuleForm, businessRules, editingRuleIndex);
    setRuleErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (firstErr) {
      toast.error(firstErr);
      return;
    }
    const code =
      newRuleForm.code.trim().toUpperCase() ||
      uniqueSlugCode(
        "BR",
        newRuleForm.title,
        businessRules.filter((_, i) => i !== editingRuleIndex).map((r) => r.code)
      );
    const next = {
      code,
      title: newRuleForm.title.trim(),
      description: normalizeMultilineText(newRuleForm.description.trim()),
      isHidden: newRuleForm.isHidden,
      importance: newRuleForm.importance,
    };
    if (editingRuleIndex != null) {
      setBusinessRules((prev) => prev.map((r, i) => (i === editingRuleIndex ? next : r)));
    } else {
      setBusinessRules((prev) => [...prev, next]);
    }
    if (!isCreatingNew && !readOnly) setHasUnsavedChanges(true);
    setNewRuleForm({ code: "", title: "", description: "", isHidden: true, importance: 2 });
    setEditingRuleIndex(null);
    setShowNewRuleModal(false);
  };

  const openCreateEvent = () => {
    setEditingEventId(null);
    setEventErrors({});
    setNewEventForm({
      title: "",
      triggerType: "after_sprint_ends",
      afterSprintNo: 1,
      triggerCondition: "Sau khi kết thúc Sprint 1",
      description: "",
      impactedRequirements: "",
      injectedFact: "",
    });
    setShowNewEventModal(true);
  };

  const openEditEvent = (ev: ScenarioEventConfig) => {
    setEditingEventId(ev.id);
    setEventErrors({});
    const maxSprint = Math.max(1, sprints.length);
    const rawSprint = ev.afterSprintNo || parseAfterSprintNo(ev.triggerCondition) || 1;
    setNewEventForm({
      title: ev.title,
      triggerType: "after_sprint_ends",
      afterSprintNo: Math.min(maxSprint, Math.max(1, rawSprint)),
      triggerCondition: ev.triggerCondition,
      description: ev.description,
      impactedRequirements: ev.impactedRequirements.join(", "),
      injectedFact: ev.injectedFact,
    });
    setShowNewEventModal(true);
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentScenario) return;
    const errors = validateEventFields(newEventForm, sprints.length);
    setEventErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (firstErr) {
      toast.error(firstErr);
      return;
    }
    const afterSprintNo = Math.max(1, newEventForm.afterSprintNo || 1);
    const payload: ScenarioEventConfig = {
      id: editingEventId || `evt-${Date.now()}`,
      scenarioId: currentScenario.scenarioId,
      title: newEventForm.title.trim(),
      triggerType: "after_sprint_ends",
      afterSprintNo,
      triggerCondition: `Sau khi kết thúc Sprint ${afterSprintNo}`,
      description: normalizeMultilineText(newEventForm.description.trim()),
      impactedRequirements: newEventForm.impactedRequirements
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      injectedFact: normalizeMultilineText(newEventForm.injectedFact.trim()),
    };
    if (editingEventId) onUpdateEvent?.(payload);
    else onAddEvent(payload);
    setHasUnsavedChanges(true);
    setShowNewEventModal(false);
    setEditingEventId(null);
    setNewEventForm({
      title: "",
      triggerType: "after_sprint_ends",
      afterSprintNo: 1,
      triggerCondition: "Sau khi kết thúc Sprint 1",
      description: "",
      impactedRequirements: "",
      injectedFact: "",
    });
  };

  const handleDeleteEvent = async (ev: ScenarioEventConfig) => {
    if (!currentScenario || readOnly) return;
    const ok = await systemConfirm(`Xóa biến cố "${ev.title}" khỏi bản nháp?`, {
      title: "Xóa biến cố",
      confirmLabel: "Xóa",
      tone: "error",
    });
    if (!ok) return;
    onReplaceScenarioAssets?.(currentScenario.scenarioId, {
      personas: scenarioPersonas,
      knowledgeItems: scenarioKnowledge,
      events: scenarioEvents.filter((item) => item.id !== ev.id),
    });
    setHasUnsavedChanges(true);
  };

  const fieldClass =
    "w-full whitespace-pre-wrap rounded-xl border border-[#d9e4ec] p-2.5 text-xs leading-5 text-[#132d49] outline-none focus:border-[#2f638c] disabled:bg-[#f5f8fa]";

  return (
    <div className="space-y-6">
      {isListPage && (
        <div className="reveal-up flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {(["all", "Bán lẻ", "Chuỗi cung ứng", "Tài chính"] as const).map((domain) => (
              <button
                key={domain}
                onClick={() => setDomainFilter(domain)}
                className={classNames(
                  "rounded-xl border px-3 py-1.5 text-xs font-bold",
                  domainFilter === domain
                    ? "border-brass bg-brass text-navy"
                    : "border-brass/20 bg-white text-slate hover:bg-[#fbf6ec]"
                )}
              >
                {domain === "all" ? "Tất cả ngành" : domain}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={beginCreateScenario} className="gap-1.5 text-xs">
              <Plus size={14} /> Tạo kịch bản mới
            </Button>
          </div>
        </div>
      )}

      {isCreatePage && (
        <div className="reveal-up rounded-2xl border border-dashed border-brass/40 bg-[#fbf6ec] p-4">
          <button
            type="button"
            onClick={() => void openListSection()}
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-sky-800 hover:text-sky-950"
          >
            <ArrowLeft size={14} /> Quay lại danh sách kịch bản
          </button>
          <p className="text-sm font-bold text-navy">
            {newScenForm.title.trim() || "Kịch bản mới (chưa lưu)"}
          </p>
          <p className="mt-1 text-[11px] text-slate">
            Điền Blueprint doanh nghiệp bên dưới rồi bấm Tạo kịch bản. Sau khi tạo sẽ chuyển thẳng sang bước thêm Personas & Knowledge.
          </p>
        </div>
      )}

      {isListPage && (
        <div className="reveal-up reveal-delay-1 space-y-5">
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-navy">
              {listMode === "admin" ? "Kịch bản" : "Kịch bản của tôi"} (
              {listLoading ? "…" : myScenarios.length})
            </h3>
            {listLoading && myScenarios.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate/25 bg-white px-3 py-4 text-xs text-slate">
                Đang tải danh sách kịch bản...
              </p>
            ) : myScenarios.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate/25 bg-white px-3 py-4 text-xs text-slate">
                Chưa có kịch bản tự soạn. Bấm “Tạo kịch bản mới” để bắt đầu.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {myScenarios.map((sc) => {
                  const canCreateVersion = sc.status === "Đã ban hành";
                  const creating = creatingVersionFor === sc.scenarioId;
                  return (
                    <div
                      key={sc.id}
                      className={classNames(
                        "instructor-kpi-card rounded-2xl border p-4 text-left",
                        currentScenario?.scenarioId === sc.scenarioId
                          ? "border-brass/50 bg-[#fbf6ec] shadow-sm ring-2 ring-brass/20"
                          : "border-brass/15 bg-white hover:border-brass/40 hover:bg-[#fbf6ec]/50"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectExistingScenario(sc.scenarioId)}
                        className="w-full text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold text-brass">
                            {sc.scenarioId}
                          </span>
                          <Badge tone={statusTone(sc.status)}>{sc.status}</Badge>
                        </div>
                        <p className="mt-2 line-clamp-2 text-sm font-bold text-navy">
                          {sc.scenarioTitle}
                        </p>
                        <p className="mt-1 text-[11px] text-slate">
                          {sc.domain} · {sc.versionNumber} · {sc.stakeholdersCount} persona
                        </p>
                      </button>
                      {canCreateVersion && (
                        <div className="mt-3 flex justify-end">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={creating || creatingVersionFor != null}
                            onClick={() => void handleCreateVersion(sc)}
                            className="gap-1.5 text-xs"
                          >
                            <Copy size={14} />
                            {creating ? "Đang tạo..." : "Tạo version mới"}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {listMode !== "admin" && <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-navy">
              Thư viện hệ thống ({libraryScenarios.length})
            </h3>
            {libraryScenarios.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate/25 bg-white px-3 py-4 text-xs text-slate">
                Chưa có kịch bản đã ban hành để tham khảo / giao bài.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {libraryScenarios.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => selectExistingScenario(sc.scenarioId)}
                    className={classNames(
                      "instructor-kpi-card rounded-2xl border p-4 text-left",
                      currentScenario?.scenarioId === sc.scenarioId
                        ? "border-teal-400/60 bg-teal-50/50 shadow-sm ring-2 ring-teal-200/50"
                        : "border-teal-200/60 bg-white hover:border-teal-300 hover:bg-teal-50/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-teal-700">
                        {sc.scenarioId}
                      </span>
                      <Badge tone="green">Thư viện</Badge>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm font-bold text-navy">
                      {sc.scenarioTitle}
                    </p>
                    <p className="mt-1 text-[11px] text-slate">
                      {sc.domain} · Chỉ xem / giao bài
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>}
        </div>
      )}

      {(isCreatePage || isEditorPage) && currentScenario && (
        <Card className="reveal-up reveal-delay-2 overflow-hidden border-brass/25 shadow-[0_8px_24px_rgba(183,121,31,0.06)]">
          <div className="border-b border-brass/15 bg-gradient-to-r from-[#fbf6ec] to-white p-5">
            {isEditorPage && (
              <button
                type="button"
                onClick={() => void openListSection()}
                className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-sky-800 hover:text-sky-950"
              >
                <ArrowLeft size={14} /> Quay lại danh sách kịch bản
              </button>
            )}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-navy">{currentScenario.scenarioTitle}</h2>
                  <Badge tone={statusTone(currentScenario.status)}>{currentScenario.status}</Badge>
                  {loadingDefinition && (
                    <span className="text-[11px] font-semibold text-slate">Đang tải định nghĩa...</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate">
                  {isCreatingNew
                    ? "Form trống — điền blueprint rồi bấm Tạo kịch bản"
                    : `Version id ${activeDbId || "—"} · ${currentScenario.domain} · ${currentScenario.versionNumber}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isCreatingNew ? (
                  <>
                    <Button variant="secondary" size="sm" onClick={cancelCreateScenario} className="gap-1.5 text-xs">
                      Hủy
                    </Button>
                    <Button
                      size="sm"
                      disabled={creatingScenario}
                      onClick={() => void handleCreateScenario()}
                      className="gap-1.5 text-xs bg-navy text-white"
                    >
                      <Save size={14} />
                      {creatingScenario ? "Đang tạo..." : "Tạo kịch bản"}
                    </Button>
                  </>
                ) : (
                  <>
                    {(currentScenario.status === "Bản nháp" ||
                      currentScenario.status === "Từ chối") && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={loadingDefinition || savingDefinition || submittingReview}
                        onClick={() => void handleDiscardDraft()}
                        className="gap-1.5 text-xs text-[#a03d3d] border-red-200"
                      >
                        <Trash2 size={14} /> Xóa bản nháp
                      </Button>
                    )}
                    {hasUnsavedChanges && !readOnly && (
                      <span className="inline-flex items-center rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                        Chưa lưu thay đổi
                      </span>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={loadingDefinition || savingDefinition || readOnly}
                      onClick={() => void handleSaveDefinition()}
                      className={classNames(
                        "gap-1.5 text-xs",
                        hasUnsavedChanges && !readOnly
                          ? "border-amber-400 bg-amber-50 text-navy ring-2 ring-amber-200"
                          : "border-brass/40"
                      )}
                    >
                      <Save size={14} className="text-brass" />
                      {savingDefinition ? "Đang lưu..." : "Lưu định nghĩa"}
                    </Button>
                    {currentScenario.status === "Đã ban hành" ? (
                      <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                        Đã ban hành
                      </span>
                    ) : currentScenario.status === "Chờ duyệt" ? (
                      <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-navy">
                        Đang chờ Expert duyệt
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        disabled={loadingDefinition || submittingReview || savingDefinition}
                        onClick={() => void handleSubmitForReview(currentScenario.scenarioId)}
                        className="gap-1.5 text-xs bg-navy text-white"
                      >
                        <CheckCircle2 size={14} />
                        {submittingReview ? "Đang gửi..." : "Gửi Expert duyệt"}
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>

            {currentScenario.reviewComment && currentScenario.status !== "Đã ban hành" && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
                <p className="font-bold">Expert đã từ chối</p>
                <p className="mt-1 leading-5">{currentScenario.reviewComment}</p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              {[
                { id: "blueprint", label: "1. Blueprint doanh nghiệp" },
                { id: "personas", label: `2. Personas (${scenarioPersonas.length})` },
                { id: "knowledge", label: `3. Knowledge (${scenarioKnowledge.length})` },
                { id: "rules", label: `4. Business rules (${businessRules.length})` },
                { id: "events", label: `5. Events (${scenarioEvents.length})` },
                { id: "rubrics", label: "6. Rubrics" },
              ].map((tab) => {
                const lockedUntilCreated = isCreatingNew && tab.id !== "blueprint";
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={lockedUntilCreated}
                    title={
                      lockedUntilCreated
                        ? "Hãy bấm 'Tạo kịch bản' ở bước 1 trước để mở các bước tiếp theo"
                        : undefined
                    }
                    onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
                    className={classNames(
                      "rounded-xl px-3.5 py-2 text-xs font-bold transition",
                      activeSubTab === tab.id
                        ? "bg-[#2f638c] text-white"
                        : lockedUntilCreated
                          ? "cursor-not-allowed border border-[#d9e4ec] bg-slate-50 text-slate/45"
                          : "border border-[#d9e4ec] bg-white text-slate hover:border-[#2f638c]/40 cursor-pointer"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {activeSubTab === "blueprint" && (
            <div className="space-y-4 p-6">
              <p className="text-xs text-slate">
                Các trường có dấu <span className="font-bold text-red-600">*</span> là bắt buộc. Mã định danh chỉ gồm chữ không dấu (A-Z), số, dấu &quot;-&quot; hoặc &quot;_&quot;.
              </p>
              {isCreatingNew && (
                <div className="grid gap-4 rounded-2xl border border-dashed border-[#2f638c]/40 bg-[#f4f8fb] p-4 lg:grid-cols-2">
                  <FieldLabel
                    label="Mã kịch bản"
                    required
                    hint="3–80 ký tự: A-Z, 0-9, -, _"
                    count={newScenForm.code.length}
                    max={SCENARIO_LIMITS.codeMax}
                  >
                    <input
                      required
                      maxLength={SCENARIO_LIMITS.codeMax}
                      className={authoringFieldClass(Boolean(blueprintErrors.code), "mt-1 font-mono font-normal")}
                      value={newScenForm.code}
                      onChange={(e) => {
                        setNewScenForm({ ...newScenForm, code: normalizeCodeInput(e.target.value) });
                        clearFieldError(setBlueprintErrors, "code");
                      }}
                      placeholder="VD: RET-BORIS-01"
                    />
                    <FieldError message={blueprintErrors.code} />
                  </FieldLabel>
                  <FieldLabel
                    label="Tên kịch bản"
                    required
                    hint="5–200 ký tự"
                    count={newScenForm.title.length}
                    max={SCENARIO_LIMITS.titleMax}
                  >
                    <input
                      required
                      maxLength={SCENARIO_LIMITS.titleMax}
                      className={authoringFieldClass(Boolean(blueprintErrors.title), "mt-1 font-normal")}
                      value={newScenForm.title}
                      onChange={(e) => {
                        setNewScenForm({ ...newScenForm, title: e.target.value });
                        clearFieldError(setBlueprintErrors, "title");
                      }}
                      placeholder="Tên kịch bản mô phỏng"
                    />
                    <FieldError message={blueprintErrors.title} />
                  </FieldLabel>
                  <FieldLabel label="Ngành" required>
                    <select
                      className={authoringFieldClass(Boolean(blueprintErrors.industry), "mt-1 font-normal")}
                      value={selectedIndustryId}
                      onChange={(e) => {
                        setSelectedIndustryId(e.target.value ? Number(e.target.value) : "");
                        clearFieldError(setBlueprintErrors, "industry");
                      }}
                    >
                      {catalogIndustries.length === 0 ? <option value="">Đang tải ngành...</option> : null}
                      {catalogIndustries.map((industry) => (
                        <option key={industry.id} value={industry.id}>
                          {industry.name} ({industry.code})
                        </option>
                      ))}
                    </select>
                    <FieldError message={blueprintErrors.industry} />
                  </FieldLabel>
                  <div className="block text-xs font-bold text-navy lg:col-span-2">
                    Ứng dụng <span className="text-red-600">*</span>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAppMode("existing");
                          clearFieldError(setBlueprintErrors, "newAppCode");
                          clearFieldError(setBlueprintErrors, "newAppName");
                        }}
                        className={classNames(
                          "rounded-xl border px-3 py-2 text-xs font-bold",
                          appMode === "existing"
                            ? "border-navy bg-navy text-white"
                            : "border-[#d9e4ec] bg-white text-slate"
                        )}
                      >
                        Chọn có sẵn
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAppMode("new");
                          clearFieldError(setBlueprintErrors, "application");
                        }}
                        className={classNames(
                          "rounded-xl border px-3 py-2 text-xs font-bold",
                          appMode === "new"
                            ? "border-navy bg-navy text-white"
                            : "border-[#d9e4ec] bg-white text-slate"
                        )}
                      >
                        Tạo ứng dụng mới
                      </button>
                    </div>
                    {appMode === "existing" ? (
                      <>
                        <select
                          className={authoringFieldClass(Boolean(blueprintErrors.application), "mt-2 font-normal")}
                          value={selectedApplicationId}
                          onChange={(e) => {
                            setSelectedApplicationId(e.target.value ? Number(e.target.value) : "");
                            clearFieldError(setBlueprintErrors, "application");
                          }}
                        >
                          {appsInIndustry.length === 0 ? (
                            <option value="">Ngành này chưa có ứng dụng</option>
                          ) : null}
                          {appsInIndustry.map((app) => (
                            <option key={app.id} value={app.id}>
                              {app.name} ({app.code})
                            </option>
                          ))}
                        </select>
                        <FieldError message={blueprintErrors.application} />
                      </>
                    ) : (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div>
                          <input
                            maxLength={SCENARIO_LIMITS.appCodeMax}
                            className={authoringFieldClass(Boolean(blueprintErrors.newAppCode), "font-mono font-normal")}
                            value={newAppForm.code}
                            onChange={(e) => {
                              setNewAppForm({ ...newAppForm, code: normalizeCodeInput(e.target.value) });
                              clearFieldError(setBlueprintErrors, "newAppCode");
                            }}
                            placeholder="Mã ứng dụng (2–80 ký tự), VD: WMS_NEW"
                          />
                          <FieldError message={blueprintErrors.newAppCode} />
                        </div>
                        <div>
                          <input
                            maxLength={SCENARIO_LIMITS.appNameMax}
                            className={authoringFieldClass(Boolean(blueprintErrors.newAppName), "font-normal")}
                            value={newAppForm.name}
                            onChange={(e) => {
                              setNewAppForm({ ...newAppForm, name: e.target.value });
                              clearFieldError(setBlueprintErrors, "newAppName");
                            }}
                            placeholder="Tên ứng dụng (2–200 ký tự)"
                          />
                          <FieldError message={blueprintErrors.newAppName} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="grid gap-4 lg:grid-cols-2">
                <FieldLabel
                  label="Tóm tắt"
                  hint="Tùy chọn"
                  count={blueprint.summary.length}
                  max={SCENARIO_LIMITS.summaryMax}
                >
                  <AutoResizeTextarea
                    disabled={readOnly}
                    rows={2}
                    maxLength={SCENARIO_LIMITS.summaryMax}
                    className={authoringFieldClass(Boolean(blueprintErrors.summary), "mt-1 break-words font-normal")}
                    value={blueprint.summary}
                    onChange={(e) => {
                      updateBlueprint({ ...blueprint, summary: e.target.value });
                      clearFieldError(setBlueprintErrors, "summary");
                    }}
                    placeholder="Mô tả ngắn mục tiêu / phạm vi kịch bản"
                  />
                  <FieldError message={blueprintErrors.summary} />
                </FieldLabel>
                <FieldLabel label="Độ khó" required>
                  <select
                    disabled={readOnly}
                    className={authoringFieldClass(false, "mt-1 font-normal")}
                    value={blueprint.difficulty}
                    onChange={(e) => {
                      const difficulty = Number(e.target.value);
                      updateBlueprint({
                        ...blueprint,
                        difficulty,
                        isFreeAccess: difficulty === 0 ? blueprint.isFreeAccess : false,
                      });
                    }}
                  >
                    <option value={0}>Beginner</option>
                    <option value={1}>Intermediate</option>
                    <option value={2}>Advanced</option>
                  </select>
                  {Number(blueprint.difficulty) === 0 && (
                    <label className="mt-2 flex items-start gap-2 text-[11px] font-medium text-slate">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        disabled={readOnly}
                        checked={blueprint.isFreeAccess}
                        onChange={(e) =>
                          updateBlueprint({ ...blueprint, isFreeAccess: e.target.checked })
                        }
                      />
                      <span>
                        Cho học viên học miễn phí. Chỉ Beginner, tối đa 2 kịch bản trong toàn hệ thống.
                      </span>
                    </label>
                  )}
                </FieldLabel>
              </div>
              <FieldLabel
                label="Bối cảnh doanh nghiệp (Business Context)"
                required
                hint={`Tối thiểu ${SCENARIO_LIMITS.contextMin} ký tự`}
                count={blueprint.businessContext.length}
                max={SCENARIO_LIMITS.contextMax}
              >
                <AutoResizeTextarea
                  disabled={readOnly}
                  rows={4}
                  maxLength={SCENARIO_LIMITS.contextMax}
                  className={authoringFieldClass(Boolean(blueprintErrors.businessContext), "mt-1 font-normal")}
                  value={blueprint.businessContext}
                  onChange={(e) => {
                    updateBlueprint({ ...blueprint, businessContext: e.target.value });
                    clearFieldError(setBlueprintErrors, "businessContext");
                  }}
                />
                <FieldError message={blueprintErrors.businessContext} />
              </FieldLabel>
              <FieldLabel
                label="Vấn đề nghiệp vụ (Business Problem)"
                required
                hint={`Tối thiểu ${SCENARIO_LIMITS.problemMin} ký tự`}
                count={blueprint.businessProblem.length}
                max={SCENARIO_LIMITS.problemMax}
              >
                <AutoResizeTextarea
                  disabled={readOnly}
                  rows={6}
                  maxLength={SCENARIO_LIMITS.problemMax}
                  className={authoringFieldClass(Boolean(blueprintErrors.businessProblem), "mt-1 font-normal")}
                  value={blueprint.businessProblem}
                  onChange={(e) => {
                    updateBlueprint({ ...blueprint, businessProblem: e.target.value });
                    clearFieldError(setBlueprintErrors, "businessProblem");
                  }}
                />
                <FieldError message={blueprintErrors.businessProblem} />
              </FieldLabel>
              <FieldLabel
                label="Mục tiêu kinh doanh (Business Objectives)"
                required
                hint={`Tối thiểu ${SCENARIO_LIMITS.objectivesMin} ký tự`}
                count={blueprint.businessObjectives.length}
                max={SCENARIO_LIMITS.objectivesMax}
              >
                <AutoResizeTextarea
                  disabled={readOnly}
                  rows={5}
                  maxLength={SCENARIO_LIMITS.objectivesMax}
                  className={authoringFieldClass(Boolean(blueprintErrors.businessObjectives), "mt-1 font-normal")}
                  value={blueprint.businessObjectives}
                  onChange={(e) => {
                    updateBlueprint({ ...blueprint, businessObjectives: e.target.value });
                    clearFieldError(setBlueprintErrors, "businessObjectives");
                  }}
                />
                <FieldError message={blueprintErrors.businessObjectives} />
              </FieldLabel>
              <FieldLabel
                label="Vai trò BA (BA Role)"
                required
                hint={`${SCENARIO_LIMITS.baRoleMin}–${SCENARIO_LIMITS.baRoleMax} ký tự`}
                count={blueprint.baRole.length}
                max={SCENARIO_LIMITS.baRoleMax}
              >
                <AutoResizeTextarea
                  disabled={readOnly}
                  maxLength={SCENARIO_LIMITS.baRoleMax}
                  rows={2}
                  className={authoringFieldClass(Boolean(blueprintErrors.baRole), "mt-1 font-normal")}
                  value={blueprint.baRole}
                  onChange={(e) => {
                    updateBlueprint({ ...blueprint, baRole: e.target.value });
                    clearFieldError(setBlueprintErrors, "baRole");
                  }}
                />
                <FieldError message={blueprintErrors.baRole} />
              </FieldLabel>
              <div className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-navy">
                      Lộ trình sprint <span className="text-red-600">*</span>
                    </h3>
                    <p className="text-[11px] text-slate">
                      Tối thiểu 1 sprint; thời hạn 1–365 (ngày/tuần). Gắn template deliverable ngay trên từng sprint (tối đa 1000 ký tự).
                    </p>
                  </div>
                  {!readOnly && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="gap-1.5 text-xs"
                      onClick={() =>
                        syncSprints([
                          ...sprints,
                          createSprintPlan(sprints.length + 1),
                        ])
                      }
                    >
                      <Plus size={14} /> Thêm sprint
                    </Button>
                  )}
                </div>
                <FieldError message={blueprintErrors.sprints} />
                <div className="grid gap-3 lg:grid-cols-2">
                  {sprints.map((sprint, idx) => (
                    <div
                      key={`sprint-${idx}-${sprint.sprintNo}`}
                      className="rounded-2xl border border-[#d9e4ec] bg-[#f8fafc] p-3 text-xs font-bold text-navy"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          Sprint {sprint.sprintNo}
                          {sprint.templateCodes.length > 0 && (
                            <span className="ml-2 font-mono text-[10px] font-semibold text-[#2f638c]">
                              · {sprint.templateCodes.length} mẫu
                            </span>
                          )}
                        </div>
                        {!readOnly && sprints.length > 1 && (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#a03d3d] hover:underline"
                            onClick={() =>
                              syncSprints(
                                renumberSprints(sprints.filter((_, i) => i !== idx))
                              )
                            }
                          >
                            <Trash2 size={12} /> Xóa
                          </button>
                        )}
                      </div>
                      {readOnly ? (
                        <p className="mt-2 text-[12px] font-semibold text-navy">
                          Thời hạn:{" "}
                          <span className="font-bold">
                            {formatSprintDuration(sprint.durationValue, sprint.durationUnit)}
                          </span>
                          <span className="mt-0.5 block text-[10px] font-medium text-slate">
                            {sprint.sprintNo === 1
                              ? "Tính từ lúc learner bắt đầu mô phỏng."
                              : "Tính sau khi sprint trước kết thúc."}
                          </span>
                        </p>
                      ) : (
                        <>
                          <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
                            <label className="block text-[11px] font-semibold text-slate">
                              Thời hạn (1–365) <span className="text-red-600">*</span>
                              <input
                                type="number"
                                min={1}
                                max={365}
                                className={authoringFieldClass(Boolean(blueprintErrors[`sprint_${idx}_duration`]), "mt-1 font-normal")}
                                value={sprint.durationValue}
                                onChange={(e) => {
                                  syncSprints(
                                    sprints.map((s, i) =>
                                      i === idx
                                        ? {
                                            ...s,
                                            durationValue: Math.min(
                                              365,
                                              Math.max(1, Number(e.target.value) || 1)
                                            ),
                                          }
                                        : s
                                    )
                                  );
                                  clearFieldError(setBlueprintErrors, `sprint_${idx}_duration`);
                                }}
                              />
                            </label>
                            <label className="block text-[11px] font-semibold text-slate">
                              Đơn vị <span className="text-red-600">*</span>
                              <select
                                className={`${fieldClass} mt-1 font-normal`}
                                value={sprint.durationUnit}
                                onChange={(e) =>
                                  syncSprints(
                                    sprints.map((s, i) =>
                                      i === idx
                                        ? {
                                            ...s,
                                            durationUnit:
                                              e.target.value === "days" ? "days" : "weeks",
                                          }
                                        : s
                                    )
                                  )
                                }
                              >
                                <option value="days">Ngày</option>
                                <option value="weeks">Tuần</option>
                              </select>
                            </label>
                          </div>
                          <FieldError message={blueprintErrors[`sprint_${idx}_duration`]} />
                          <p className="mt-1 text-[10px] font-medium text-slate">
                            {sprint.sprintNo === 1
                              ? "Tính từ lúc learner bắt đầu mô phỏng."
                              : "Tính sau khi sprint trước kết thúc."}
                          </p>
                        </>
                      )}
                      <div className="mt-2">
                        <div className="flex items-baseline justify-between text-[11px] font-semibold text-slate">
                          <span>
                            Nhiệm vụ sprint <span className="text-red-600">*</span>
                          </span>
                          <span className="font-mono text-[10px] text-slate/75">
                            {sprint.focus.length}/{SCENARIO_LIMITS.sprintFocusMax}
                          </span>
                        </div>
                        <AutoResizeTextarea
                          disabled={readOnly}
                          rows={3}
                          maxLength={SCENARIO_LIMITS.sprintFocusMax}
                          className={authoringFieldClass(Boolean(blueprintErrors[`sprint_${idx}_focus`]), "mt-1 font-normal")}
                          value={sprint.focus}
                          placeholder={sprintPlaceholder(idx)}
                          onChange={(e) => {
                            syncSprints(
                              sprints.map((s, i) =>
                                i === idx ? { ...s, focus: e.target.value } : s
                              )
                            );
                            clearFieldError(setBlueprintErrors, `sprint_${idx}_focus`);
                          }}
                        />
                        <FieldError message={blueprintErrors[`sprint_${idx}_focus`]} />
                      </div>
                      <SprintTemplateAttach
                        sprint={sprint}
                        readOnly={readOnly}
                        compact
                        onChange={(next) => {
                          syncSprints(sprints.map((s, i) => (i === idx ? next : s)));
                          clearFieldError(setBlueprintErrors, `sprint_${idx}_templates`);
                        }}
                      />
                      <FieldError message={blueprintErrors[`sprint_${idx}_templates`]} />
                    </div>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-3">
                <FieldLabel
                  label="In scope"
                  count={blueprint.inScope.length}
                  max={SCENARIO_LIMITS.scopeMax}
                >
                  <AutoResizeTextarea
                    disabled={readOnly}
                    rows={3}
                    maxLength={SCENARIO_LIMITS.scopeMax}
                    className={authoringFieldClass(Boolean(blueprintErrors.inScope), "mt-1 font-normal")}
                    value={blueprint.inScope}
                    onChange={(e) => {
                      updateBlueprint({ ...blueprint, inScope: e.target.value });
                      clearFieldError(setBlueprintErrors, "inScope");
                    }}
                  />
                  <FieldError message={blueprintErrors.inScope} />
                </FieldLabel>
                <FieldLabel
                  label="Out of scope"
                  count={blueprint.outOfScope.length}
                  max={SCENARIO_LIMITS.scopeMax}
                >
                  <AutoResizeTextarea
                    disabled={readOnly}
                    rows={3}
                    maxLength={SCENARIO_LIMITS.scopeMax}
                    className={authoringFieldClass(Boolean(blueprintErrors.outOfScope), "mt-1 font-normal")}
                    value={blueprint.outOfScope}
                    onChange={(e) => {
                      updateBlueprint({ ...blueprint, outOfScope: e.target.value });
                      clearFieldError(setBlueprintErrors, "outOfScope");
                    }}
                  />
                  <FieldError message={blueprintErrors.outOfScope} />
                </FieldLabel>
                <FieldLabel
                  label="Constraints"
                  count={blueprint.knownConstraints.length}
                  max={SCENARIO_LIMITS.scopeMax}
                >
                  <AutoResizeTextarea
                    disabled={readOnly}
                    rows={3}
                    maxLength={SCENARIO_LIMITS.scopeMax}
                    className={authoringFieldClass(Boolean(blueprintErrors.knownConstraints), "mt-1 font-normal")}
                    value={blueprint.knownConstraints}
                    onChange={(e) => {
                      updateBlueprint({ ...blueprint, knownConstraints: e.target.value });
                      clearFieldError(setBlueprintErrors, "knownConstraints");
                    }}
                  />
                  <FieldError message={blueprintErrors.knownConstraints} />
                </FieldLabel>
              </div>
            </div>
          )}

          {activeSubTab === "personas" && (
            <div className="space-y-4 p-6">
              {isCreatingNew && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Tạo kịch bản trước (tab Blueprint → Tạo kịch bản), rồi mới thêm persona.
                </p>
              )}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-navy">Personas stakeholder</h3>
                  <p className="text-xs text-slate">Mỗi persona active cần ≥ 1 knowledge khi gửi Expert duyệt.</p>
                </div>
                <Button
                  size="sm"
                  disabled={readOnly || isCreatingNew}
                  onClick={openCreatePersona}
                  className="gap-1.5 text-xs"
                >
                  <Plus size={14} /> Thêm persona
                </Button>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {scenarioPersonas.map((p) => (
                  <CollapsibleDetail
                    key={p.id}
                    title={p.name}
                    meta={
                      <>
                        <span className="font-semibold text-[#2f638c]">{p.role}</span>
                        <span className="ml-2 font-mono text-[10px]">{p.code || p.id}</span>
                      </>
                    }
                    actions={
                      !readOnly ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-navy underline-offset-2 hover:underline"
                            onClick={() => openEditPersona(p)}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-[#a03d3d] hover:underline"
                            onClick={() => void handleDeletePersona(p)}
                          >
                            Xóa
                          </button>
                        </div>
                      ) : undefined
                    }
                    detail={
                      <dl className="space-y-2 text-[11px] leading-5 text-slate">
                        <div>
                          <dt className="font-bold text-navy/70">Mục tiêu</dt>
                          <dd>
                            <ReadableProse text={p.businessGoal || "—"} lineClassName="text-slate" />
                          </dd>
                        </div>
                        <div>
                          <dt className="font-bold text-navy/70">Trách nhiệm / quyền hạn</dt>
                          <dd>
                            <ReadableProse text={p.authority || "—"} lineClassName="text-slate" />
                          </dd>
                        </div>
                        <div>
                          <dt className="font-bold text-navy/70">Pain points / ranh giới</dt>
                          <dd>
                            <ReadableProse text={p.knowledgeBoundary || "—"} lineClassName="text-slate" />
                          </dd>
                        </div>
                        <div>
                          <dt className="font-bold text-navy/70">Thông tin ẩn / business concerns</dt>
                          <dd>
                            <ReadableProse text={p.hiddenInformation || "—"} lineClassName="text-slate" />
                          </dd>
                        </div>
                        <div>
                          <dt className="font-bold text-navy/70">Lập trường xung đột</dt>
                          <dd>
                            <ReadableProse text={p.conflictingStance || "—"} lineClassName="text-slate" />
                          </dd>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <dt className="font-bold text-navy/70">Communication</dt>
                            <dd>{p.communicationStyle || "—"}</dd>
                          </div>
                          <div>
                            <dt className="font-bold text-navy/70">Personality</dt>
                            <dd>{p.personality || "—"}</dd>
                          </div>
                        </div>
                      </dl>
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {activeSubTab === "knowledge" && (
            <div className="space-y-4 p-6">
              {isCreatingNew && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Tạo kịch bản trước rồi mới thêm knowledge.
                </p>
              )}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-navy">Knowledge items</h3>
                  <p className="text-xs text-slate">
                    Gắn persona kèm mức nhận biết: Knows / Partial / DoesNotKnow (và cờ ẩn elicit).
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={readOnly || isCreatingNew}
                  onClick={openCreateKnowledge}
                  className="gap-1.5 text-xs"
                >
                  <Plus size={14} /> Thêm knowledge
                </Button>
              </div>
              <div className="space-y-3">
                {scenarioKnowledge.map((k) => (
                  <CollapsibleDetail
                    key={k.id}
                    title={k.title}
                    meta={
                      <>
                        <span className="font-mono text-[10px] font-bold text-[#2f638c]">{k.code}</span>
                        <span className="mx-1.5 text-slate/40">·</span>
                        {k.category} · {k.confidentiality} · {formatPersonaAccessMeta(k)}
                      </>
                    }
                    actions={
                      !readOnly ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-navy underline-offset-2 hover:underline"
                            onClick={() => openEditKnowledge(k)}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-[#a03d3d] hover:underline"
                            onClick={() => void handleDeleteKnowledge(k)}
                          >
                            Xóa
                          </button>
                        </div>
                      ) : undefined
                    }
                    detailText={k.content}
                  />
                ))}
              </div>
            </div>
          )}

          {activeSubTab === "rules" && (
            <div className="space-y-4 p-6">
              {isCreatingNew && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Có thể soạn rule trước; rule sẽ lưu cùng lần tạo / lần Lưu sau.
                </p>
              )}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-navy">Business rules ẩn</h3>
                  <p className="text-xs text-slate">
                    Rule quan trọng học viên phải suy ra qua phỏng vấn — lưu qua PUT definition.
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={readOnly}
                  onClick={openCreateRule}
                  className="gap-1.5 text-xs"
                >
                  <Plus size={14} /> Thêm rule
                </Button>
              </div>
              <div className="space-y-3">
                {businessRules.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#d9e4ec] bg-[#f8fafc] px-3 py-4 text-xs text-slate">
                    Chưa có business rule. Thêm ít nhất 1–2 rule ẩn để tăng độ khó kịch bản.
                  </p>
                ) : (
                  businessRules.map((rule, idx) => (
                    <CollapsibleDetail
                      key={`${rule.code}-${idx}`}
                      title={rule.title}
                      meta={
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] font-bold text-[#2f638c]">{rule.code}</span>
                          <Badge tone={rule.isHidden ? "amber" : "navy"}>
                            {rule.isHidden ? "Ẩn" : "Công khai"}
                          </Badge>
                          <span className="text-[10px] text-slate">
                            Mức độ: {importanceLabel(rule.importance)}
                          </span>
                        </span>
                      }
                      actions={
                        !readOnly ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              className="text-[11px] font-semibold text-navy underline-offset-2 hover:underline"
                              onClick={() => openEditRule(idx)}
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              className="text-[11px] font-semibold text-[#a03d3d] hover:underline"
                              onClick={() => {
                                setBusinessRules((prev) => prev.filter((_, i) => i !== idx));
                                if (!isCreatingNew && !readOnly) setHasUnsavedChanges(true);
                              }}
                            >
                              Xóa
                            </button>
                          </div>
                        ) : undefined
                      }
                      detailText={rule.description}
                    />
                  ))
                )}
              </div>
            </div>
          )}

          {activeSubTab === "events" && (
            <div className="space-y-4 p-6">
              {isCreatingNew && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Tạo kịch bản trước rồi mới thêm event.
                </p>
              )}
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-navy">Biến cố mô phỏng</h3>
                <Button
                  size="sm"
                  disabled={readOnly || isCreatingNew}
                  onClick={openCreateEvent}
                  className="gap-1.5 text-xs"
                >
                  <Plus size={14} /> Thêm event
                </Button>
              </div>
              <div className="space-y-3">
                {scenarioEvents.map((ev) => (
                  <CollapsibleDetail
                    key={ev.id}
                    title={ev.title}
                    meta={
                      <>
                        Thời điểm:{" "}
                        <span className="text-navy/80">{formatEventTimingLabel(ev)}</span>
                      </>
                    }
                    actions={
                      !readOnly ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-navy underline-offset-2 hover:underline"
                            onClick={() => openEditEvent(ev)}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-[#a03d3d] hover:underline"
                            onClick={() => void handleDeleteEvent(ev)}
                          >
                            Xóa
                          </button>
                        </div>
                      ) : undefined
                    }
                    detail={
                      <div className="space-y-3">
                        {ev.description ? (
                          <div>
                            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate">
                              Mô tả
                            </p>
                            <ReadableProse text={ev.description} lineClassName="text-slate" />
                          </div>
                        ) : null}
                        {ev.injectedFact ? (
                          <div className="rounded-xl border border-navy/10 bg-offwhite/70 px-3 py-2.5">
                            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate">
                              Nội dung / Fact
                            </p>
                            <ReadableProse text={ev.injectedFact} lineClassName="text-navy" />
                          </div>
                        ) : null}
                      </div>
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {activeSubTab === "rubrics" && (
            <div className="p-6">
              <AuthoringRubricsManager
                scenarioVersionId={activeDbId || undefined}
                readOnly={readOnly}
              />
            </div>
          )}
        </Card>
      )}

      {showPersonaModal &&
        createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#d9e4ec] bg-white p-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-navy">
                {editingPersonaId ? "Sửa persona" : "Thêm persona"}
              </h3>
              <button type="button" onClick={closePersonaModal}>
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleSavePersona} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <FieldLabel
                  label="Tên"
                  required
                  count={personaForm.name.length}
                  max={SCENARIO_LIMITS.personaNameMax}
                >
                  <input
                    required
                    maxLength={SCENARIO_LIMITS.personaNameMax}
                    placeholder="VD: Trần Quốc Bảo"
                    className={authoringFieldClass(Boolean(personaErrors.name), "mt-1 font-normal")}
                    value={personaForm.name}
                    onChange={(e) => {
                      setPersonaForm({ ...personaForm, name: e.target.value });
                      clearFieldError(setPersonaErrors, "name");
                    }}
                  />
                  <FieldError message={personaErrors.name} />
                </FieldLabel>
                <FieldLabel
                  label="Chức vụ / role"
                  required
                  count={personaForm.role.length}
                  max={SCENARIO_LIMITS.personaRoleMax}
                >
                  <input
                    required
                    maxLength={SCENARIO_LIMITS.personaRoleMax}
                    placeholder="VD: Store Operations Manager"
                    className={authoringFieldClass(Boolean(personaErrors.role), "mt-1 font-normal")}
                    value={personaForm.role}
                    onChange={(e) => {
                      setPersonaForm({ ...personaForm, role: e.target.value });
                      clearFieldError(setPersonaErrors, "role");
                    }}
                  />
                  <FieldError message={personaErrors.role} />
                </FieldLabel>
              </div>
              <FieldLabel
                label="Mục tiêu (Goals)"
                count={personaForm.businessGoal.length}
                max={SCENARIO_LIMITS.personaLongTextMax}
              >
                <AutoResizeTextarea
                  rows={2}
                  maxLength={SCENARIO_LIMITS.personaLongTextMax}
                  placeholder="VD: Xử lý mỗi lượt đổi trả dưới 3 phút, không ùn quầy"
                  className={authoringFieldClass(Boolean(personaErrors.businessGoal), "mt-1 font-normal")}
                  value={personaForm.businessGoal}
                  onChange={(e) => {
                    setPersonaForm({ ...personaForm, businessGoal: e.target.value });
                    clearFieldError(setPersonaErrors, "businessGoal");
                  }}
                />
                <FieldError message={personaErrors.businessGoal} />
              </FieldLabel>
              <FieldLabel
                label="Trách nhiệm / quyền hạn (Responsibilities)"
                count={personaForm.authority.length}
                max={SCENARIO_LIMITS.personaLongTextMax}
              >
                <AutoResizeTextarea
                  rows={2}
                  maxLength={SCENARIO_LIMITS.personaLongTextMax}
                  placeholder="Phạm vi quyết định, quyền duyệt, báo cáo cho ai…"
                  className={authoringFieldClass(Boolean(personaErrors.authority), "mt-1 font-normal")}
                  value={personaForm.authority}
                  onChange={(e) => {
                    setPersonaForm({ ...personaForm, authority: e.target.value });
                    clearFieldError(setPersonaErrors, "authority");
                  }}
                />
                <FieldError message={personaErrors.authority} />
              </FieldLabel>
              <FieldLabel
                label="Pain points / ranh giới kiến thức"
                count={personaForm.knowledgeBoundary.length}
                max={SCENARIO_LIMITS.personaLongTextMax}
              >
                <AutoResizeTextarea
                  rows={2}
                  maxLength={SCENARIO_LIMITS.personaLongTextMax}
                  placeholder="Khó khăn, giới hạn hiểu biết, điều không muốn bàn…"
                  className={authoringFieldClass(Boolean(personaErrors.knowledgeBoundary), "mt-1 font-normal")}
                  value={personaForm.knowledgeBoundary}
                  onChange={(e) => {
                    setPersonaForm({ ...personaForm, knowledgeBoundary: e.target.value });
                    clearFieldError(setPersonaErrors, "knowledgeBoundary");
                  }}
                />
                <FieldError message={personaErrors.knowledgeBoundary} />
              </FieldLabel>
              <FieldLabel
                label="Thông tin ẩn / business concerns"
                count={personaForm.hiddenInformation.length}
                max={SCENARIO_LIMITS.personaLongTextMax}
              >
                <AutoResizeTextarea
                  rows={2}
                  maxLength={SCENARIO_LIMITS.personaLongTextMax}
                  placeholder="Chỉ tiết lộ khi learner hỏi đúng trọng tâm…"
                  className={authoringFieldClass(Boolean(personaErrors.hiddenInformation), "mt-1 font-normal")}
                  value={personaForm.hiddenInformation}
                  onChange={(e) => {
                    setPersonaForm({ ...personaForm, hiddenInformation: e.target.value });
                    clearFieldError(setPersonaErrors, "hiddenInformation");
                  }}
                />
                <FieldError message={personaErrors.hiddenInformation} />
              </FieldLabel>
              <FieldLabel
                label="Lập trường xung đột / bias"
                count={personaForm.conflictingStance.length}
                max={SCENARIO_LIMITS.personaLongTextMax}
              >
                <AutoResizeTextarea
                  rows={2}
                  maxLength={SCENARIO_LIMITS.personaLongTextMax}
                  placeholder="Ưu tiên KPI bộ phận, xung đột với stakeholder khác…"
                  className={authoringFieldClass(Boolean(personaErrors.conflictingStance), "mt-1 font-normal")}
                  value={personaForm.conflictingStance}
                  onChange={(e) => {
                    setPersonaForm({ ...personaForm, conflictingStance: e.target.value });
                    clearFieldError(setPersonaErrors, "conflictingStance");
                  }}
                />
                <FieldError message={personaErrors.conflictingStance} />
              </FieldLabel>
              <div className="grid grid-cols-2 gap-3">
                <FieldLabel
                  label="Communication style"
                  count={personaForm.communicationStyle.length}
                  max={SCENARIO_LIMITS.personaCommStyleMax}
                >
                  <input
                    maxLength={SCENARIO_LIMITS.personaCommStyleMax}
                    placeholder="VD: Thẳng, ngắn, thích số liệu"
                    className={authoringFieldClass(Boolean(personaErrors.communicationStyle), "mt-1 font-normal")}
                    value={personaForm.communicationStyle}
                    onChange={(e) => {
                      setPersonaForm({ ...personaForm, communicationStyle: e.target.value });
                      clearFieldError(setPersonaErrors, "communicationStyle");
                    }}
                  />
                  <FieldError message={personaErrors.communicationStyle} />
                </FieldLabel>
                <FieldLabel
                  label="Personality"
                  count={personaForm.personality.length}
                  max={SCENARIO_LIMITS.personaLongTextMax}
                >
                  <input
                    maxLength={SCENARIO_LIMITS.personaLongTextMax}
                    placeholder="VD: Thực dụng, dễ mất kiên nhẫn"
                    className={authoringFieldClass(Boolean(personaErrors.personality), "mt-1 font-normal")}
                    value={personaForm.personality}
                    onChange={(e) => {
                      setPersonaForm({ ...personaForm, personality: e.target.value });
                      clearFieldError(setPersonaErrors, "personality");
                    }}
                  />
                  <FieldError message={personaErrors.personality} />
                </FieldLabel>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" type="button" onClick={closePersonaModal}>
                  Hủy
                </Button>
                <Button size="sm" type="submit">
                  {editingPersonaId ? "Cập nhật persona" : "Thêm persona"}
                </Button>
              </div>
              <p className="text-[11px] text-slate">Xong nhớ bấm “Lưu định nghĩa” để ghi lên API.</p>
            </form>
          </div>
        </div>,
        document.body
      )}

      {showNewKnowledgeModal &&
        createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#d9e4ec] bg-white p-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-navy">{editingKnowledgeId ? "Sửa knowledge" : "Thêm knowledge"}</h3>
              <button type="button" onClick={() => setShowNewKnowledgeModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleCreateKnowledge} className="space-y-3">
              <FieldLabel
                label="Mã knowledge"
                hint="Tùy chọn (tự sinh nếu trống); A-Z, 0-9, -, _"
                count={newKnoForm.code.length}
                max={SCENARIO_LIMITS.itemCodeMax}
              >
                <input
                  maxLength={SCENARIO_LIMITS.itemCodeMax}
                  placeholder="VD: K-BORIS-01"
                  className={authoringFieldClass(Boolean(knowledgeErrors.code), "mt-1 font-mono font-normal")}
                  value={newKnoForm.code}
                  onChange={(e) => {
                    setNewKnoForm({ ...newKnoForm, code: normalizeCodeInput(e.target.value) });
                    clearFieldError(setKnowledgeErrors, "code");
                  }}
                />
                <FieldError message={knowledgeErrors.code} />
              </FieldLabel>
              <FieldLabel
                label="Tiêu đề knowledge"
                required
                hint="3–200 ký tự"
                count={newKnoForm.title.length}
                max={SCENARIO_LIMITS.itemTitleMax}
              >
                <input
                  required
                  maxLength={SCENARIO_LIMITS.itemTitleMax}
                  placeholder="VD: Cơ chế khấu trừ khuyến mãi theo tầng"
                  className={authoringFieldClass(Boolean(knowledgeErrors.title), "mt-1 font-normal")}
                  value={newKnoForm.title}
                  onChange={(e) => {
                    setNewKnoForm({ ...newKnoForm, title: e.target.value });
                    clearFieldError(setKnowledgeErrors, "title");
                  }}
                />
                <FieldError message={knowledgeErrors.title} />
              </FieldLabel>
              <FieldLabel
                label="Nội dung kiến thức"
                required
                hint={`Tối thiểu ${SCENARIO_LIMITS.knowledgeContentMin} ký tự`}
                count={newKnoForm.content.length}
                max={SCENARIO_LIMITS.knowledgeContentMax}
              >
                <AutoResizeTextarea
                  required
                  rows={3}
                  maxLength={SCENARIO_LIMITS.knowledgeContentMax}
                  placeholder="Mô tả chi tiết quy trình, dữ liệu hoặc quy tắc thực tế..."
                  className={authoringFieldClass(Boolean(knowledgeErrors.content), "mt-1 font-normal")}
                  value={newKnoForm.content}
                  onChange={(e) => {
                    setNewKnoForm({ ...newKnoForm, content: e.target.value });
                    clearFieldError(setKnowledgeErrors, "content");
                  }}
                />
                <FieldError message={knowledgeErrors.content} />
              </FieldLabel>
              <div className="grid grid-cols-2 gap-3">
                <FieldLabel label="Phân loại" required>
                  <select
                    className={authoringFieldClass(false, "mt-1 font-normal")}
                    value={newKnoForm.category}
                    onChange={(e) =>
                      setNewKnoForm({
                        ...newKnoForm,
                        category: e.target.value as AgentKnowledgeItem["category"],
                      })
                    }
                  >
                    <option value="Quy tắc nghiệp vụ">Quy tắc nghiệp vụ</option>
                    <option value="Thực tế quy trình">Thực tế quy trình</option>
                    <option value="Ràng buộc dữ liệu">Ràng buộc dữ liệu</option>
                    <option value="Kiến trúc hệ thống">Kiến trúc hệ thống</option>
                  </select>
                </FieldLabel>
                <FieldLabel label="Bảo mật" required>
                  <select
                    className={authoringFieldClass(false, "mt-1 font-normal")}
                    value={newKnoForm.confidentiality}
                    onChange={(e) => {
                      const confidentiality = e.target.value as AgentKnowledgeItem["confidentiality"];
                      setNewKnoForm((prev) => ({
                        ...prev,
                        confidentiality,
                        personaAccess:
                          confidentiality === "Tuyệt mật"
                            ? prev.personaAccess.map((a) => ({ ...a, isHidden: true }))
                            : prev.personaAccess.map((a) => ({ ...a, isHidden: false })),
                      }));
                    }}
                  >
                    <option value="Nội bộ">Nội bộ</option>
                    <option value="Tuyệt mật">Tuyệt mật</option>
                    <option value="Công khai">Công khai</option>
                  </select>
                </FieldLabel>
              </div>
              <div
                className={`rounded-xl border p-3 ${
                  knowledgeErrors.personaAccess ? "border-red-400 bg-red-50/20" : "border-[#d9e4ec]"
                }`}
              >
                <p className="mb-1 text-xs font-bold text-navy">
                  Persona &amp; mức nhận biết knowledge <span className="text-red-600">*</span>
                </p>
                <p className="mb-2 text-[11px] text-slate">
                  Bắt buộc chọn ít nhất 1 persona → chọn Knows/Partial/DoesNotKnow. Bật “Ẩn” nếu chỉ tiết lộ khi learner elicit đúng.
                </p>
                <div className="space-y-2">
                  {scenarioPersonas.map((p) => {
                    const code = p.code || p.id;
                    const access = newKnoForm.personaAccess.find((a) => a.personaCode === code);
                    const checked = !!access;
                    return (
                      <div
                        key={p.id}
                        className="rounded-lg border border-[#e8eef3] bg-[#f8fafc] px-2.5 py-2"
                      >
                        <label className="flex items-center gap-2 text-xs font-semibold text-navy">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              toggleKnowledgePersona(code, e.target.checked);
                              clearFieldError(setKnowledgeErrors, "personaAccess");
                            }}
                          />
                          {p.name}{" "}
                          <span className="font-mono text-[10px] font-bold text-[#2f638c]">({code})</span>
                        </label>
                        {checked && access ? (
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                            <select
                              className={`${fieldClass} font-normal`}
                              value={access.accessType}
                              onChange={(e) =>
                                updateKnowledgePersonaAccess(code, {
                                  accessType: e.target.value as KnowledgeAccessLevel,
                                })
                              }
                            >
                              {KNOWLEDGE_ACCESS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-navy">
                              <input
                                type="checkbox"
                                checked={access.isHidden}
                                onChange={(e) =>
                                  updateKnowledgePersonaAccess(code, { isHidden: e.target.checked })
                                }
                              />
                              Ẩn (cần elicit)
                            </label>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  {scenarioPersonas.length === 0 && (
                    <p className="text-[11px] text-slate">Hãy thêm persona trước.</p>
                  )}
                </div>
                <FieldError message={knowledgeErrors.personaAccess} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" type="button" onClick={() => setShowNewKnowledgeModal(false)}>
                  Hủy
                </Button>
                <Button size="sm" type="submit">
                  {editingKnowledgeId ? "Cập nhật knowledge" : "Thêm knowledge"}
                </Button>
              </div>
              <p className="text-[11px] text-slate">Xong nhớ bấm “Lưu định nghĩa” để ghi lên API.</p>
            </form>
          </div>
        </div>,
        document.body
      )}

      {showNewRuleModal &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs">
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#d9e4ec] bg-white p-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-navy">{editingRuleIndex != null ? "Sửa business rule" : "Thêm business rule"}</h3>
                <button type="button" onClick={() => setShowNewRuleModal(false)}>
                  <X size={18} />
                </button>
              </div>
              <form noValidate onSubmit={handleCreateRule} className="space-y-3">
                <FieldLabel
                  label="Mã rule"
                  hint="Tùy chọn (tự sinh nếu trống); A-Z, 0-9, -, _"
                  count={newRuleForm.code.length}
                  max={SCENARIO_LIMITS.itemCodeMax}
                >
                  <input
                    maxLength={SCENARIO_LIMITS.itemCodeMax}
                    placeholder="VD: BR-BORIS-01"
                    className={authoringFieldClass(Boolean(ruleErrors.code), "mt-1 font-mono font-normal")}
                    value={newRuleForm.code}
                    onChange={(e) => {
                      setNewRuleForm({ ...newRuleForm, code: normalizeCodeInput(e.target.value) });
                      clearFieldError(setRuleErrors, "code");
                    }}
                  />
                  <FieldError message={ruleErrors.code} />
                </FieldLabel>
                <FieldLabel
                  label="Tiêu đề rule"
                  required
                  hint="3–200 ký tự"
                  count={newRuleForm.title.length}
                  max={SCENARIO_LIMITS.itemTitleMax}
                >
                  <input
                    required
                    maxLength={SCENARIO_LIMITS.itemTitleMax}
                    placeholder="VD: Ngưỡng hoàn tiền tự động dưới 1 triệu"
                    className={authoringFieldClass(Boolean(ruleErrors.title), "mt-1 font-normal")}
                    value={newRuleForm.title}
                    onChange={(e) => {
                      setNewRuleForm({ ...newRuleForm, title: e.target.value });
                      clearFieldError(setRuleErrors, "title");
                    }}
                  />
                  <FieldError message={ruleErrors.title} />
                </FieldLabel>
                <FieldLabel
                  label="Mô tả rule"
                  required
                  hint={`Tối thiểu ${SCENARIO_LIMITS.ruleDescMin} ký tự`}
                  count={newRuleForm.description.length}
                  max={SCENARIO_LIMITS.ruleDescMax}
                >
                  <AutoResizeTextarea
                    required
                    rows={3}
                    maxLength={SCENARIO_LIMITS.ruleDescMax}
                    placeholder="Mô tả chi tiết rule (học viên phải phát hiện qua phỏng vấn)"
                    className={authoringFieldClass(Boolean(ruleErrors.description), "mt-1 font-normal")}
                    value={newRuleForm.description}
                    onChange={(e) => {
                      setNewRuleForm({ ...newRuleForm, description: e.target.value });
                      clearFieldError(setRuleErrors, "description");
                    }}
                  />
                  <FieldError message={ruleErrors.description} />
                </FieldLabel>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-navy">
                    <input
                      type="checkbox"
                      checked={newRuleForm.isHidden}
                      onChange={(e) => setNewRuleForm({ ...newRuleForm, isHidden: e.target.checked })}
                    />
                    Ẩn với học viên
                  </label>
                  <FieldLabel label="Importance" required>
                    <select
                      className={authoringFieldClass(false, "mt-1 font-normal")}
                      value={newRuleForm.importance}
                      onChange={(e) =>
                        setNewRuleForm({ ...newRuleForm, importance: Number(e.target.value) })
                      }
                    >
                      <option value={0}>0 · Thấp (Low)</option>
                      <option value={1}>1 · Trung bình (Medium)</option>
                      <option value={2}>2 · Cao (High)</option>
                      <option value={3}>3 · Rất quan trọng (Critical)</option>
                    </select>
                  </FieldLabel>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" size="sm" type="button" onClick={() => setShowNewRuleModal(false)}>
                    Hủy
                  </Button>
                  <Button size="sm" type="submit">
                    {editingRuleIndex != null ? "Cập nhật rule" : "Thêm rule"}
                  </Button>
                </div>
                <p className="text-[11px] text-slate">Xong nhớ bấm “Lưu định nghĩa” để ghi lên API.</p>
              </form>
            </div>
          </div>,
          document.body
        )}

      {showNewEventModal &&
        createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#d9e4ec] bg-white p-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-navy">{editingEventId ? "Sửa event" : "Thêm event"}</h3>
              <button type="button" onClick={() => setShowNewEventModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleCreateEvent} className="space-y-3">
              <FieldLabel
                label="Tiêu đề biến cố"
                required
                hint="3–200 ký tự"
                count={newEventForm.title.length}
                max={SCENARIO_LIMITS.itemTitleMax}
              >
                <input
                  required
                  maxLength={SCENARIO_LIMITS.itemTitleMax}
                  placeholder="VD: Chiến dịch Mega Sale 11.11 làm đơn trả tăng gấp 3,5 lần"
                  className={authoringFieldClass(Boolean(eventErrors.title), "mt-1 font-normal")}
                  value={newEventForm.title}
                  onChange={(e) => {
                    setNewEventForm({ ...newEventForm, title: e.target.value });
                    clearFieldError(setEventErrors, "title");
                  }}
                />
                <FieldError message={eventErrors.title} />
              </FieldLabel>
              <FieldLabel label="Thời điểm xuất hiện — sau khi kết thúc Sprint" required>
                <select
                  className={authoringFieldClass(Boolean(eventErrors.afterSprintNo), "mt-1 font-normal")}
                  value={newEventForm.afterSprintNo}
                  onChange={(e) => {
                    setNewEventForm({
                      ...newEventForm,
                      triggerType: "after_sprint_ends",
                      afterSprintNo: Math.max(1, Number(e.target.value) || 1),
                    });
                    clearFieldError(setEventErrors, "afterSprintNo");
                  }}
                >
                  {(sprints.length > 0 ? sprints : [{ sprintNo: 1 }]).map((s) => (
                    <option key={s.sprintNo} value={s.sprintNo}>
                      Sprint {s.sprintNo}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-[10px] font-medium text-slate">
                  Event tự xuất hiện khi learner hoàn tất (finalize) sprint này — không kích hoạt thủ công.
                </span>
                <FieldError message={eventErrors.afterSprintNo} />
              </FieldLabel>
              <FieldLabel
                label="Mô tả biến cố"
                required
                hint={`Tối thiểu ${SCENARIO_LIMITS.eventDescMin} ký tự`}
                count={newEventForm.description.length}
                max={SCENARIO_LIMITS.eventDescMax}
              >
                <AutoResizeTextarea
                  required
                  rows={2}
                  maxLength={SCENARIO_LIMITS.eventDescMax}
                  placeholder="Bối cảnh phát sinh biến cố giữa dự án..."
                  className={authoringFieldClass(Boolean(eventErrors.description), "mt-1 font-normal")}
                  value={newEventForm.description}
                  onChange={(e) => {
                    setNewEventForm({ ...newEventForm, description: e.target.value });
                    clearFieldError(setEventErrors, "description");
                  }}
                />
                <FieldError message={eventErrors.description} />
              </FieldLabel>
              <FieldLabel
                label="Nội dung sự kiện / Injected fact"
                required
                hint={`Tối thiểu ${SCENARIO_LIMITS.eventContentMin} ký tự`}
                count={newEventForm.injectedFact.length}
                max={SCENARIO_LIMITS.eventContentMax}
              >
                <AutoResizeTextarea
                  required
                  rows={2}
                  maxLength={SCENARIO_LIMITS.eventContentMax}
                  placeholder="Dữ kiện mới và yêu cầu thay đổi tiêm vào mô phỏng..."
                  className={authoringFieldClass(Boolean(eventErrors.injectedFact), "mt-1 font-normal")}
                  value={newEventForm.injectedFact}
                  onChange={(e) => {
                    setNewEventForm({ ...newEventForm, injectedFact: e.target.value });
                    clearFieldError(setEventErrors, "injectedFact");
                  }}
                />
                <FieldError message={eventErrors.injectedFact} />
              </FieldLabel>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" type="button" onClick={() => setShowNewEventModal(false)}>
                  Hủy
                </Button>
                <Button size="sm" type="submit">
                  {editingEventId ? "Cập nhật event" : "Thêm event"}
                </Button>
              </div>
              <p className="text-[11px] text-slate">Xong nhớ bấm “Lưu định nghĩa” để ghi lên API.</p>
            </form>
          </div>
        </div>,
        document.body
      )}

      {(isCreatePage || isEditorPage) && !currentScenario && (
        <Card className="border-[#d9e4ec] p-8 text-center">
          <Layers3 className="mx-auto text-slate" />
          <p className="mt-2 text-sm font-bold text-navy">Chưa có kịch bản nào</p>
          <p className="mt-1 text-xs text-slate">Bấm “Tạo kịch bản mới” trên danh sách để bắt đầu soạn.</p>
        </Card>
      )}

    </div>
  );
}
