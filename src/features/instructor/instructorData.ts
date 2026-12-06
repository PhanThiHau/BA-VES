export interface ScenarioVersion {
  id: string;
  versionNumber: string;
  scenarioId: string;
  scenarioTitle: string;
  domain: "Bán lẻ" | "Chuỗi cung ứng" | "Tài chính";
  status: "Đã ban hành" | "Bản nháp" | "Lưu trữ" | "Chờ duyệt" | "Từ chối";
  reviewComment?: string;
  baselineProblem: string;
  groundTruth: string;
  summary?: string;
  businessContext?: string;
  businessProblem?: string;
  businessObjectives?: string;
  baRole?: string;
  assignment?: string;
  inScope?: string;
  outOfScope?: string;
  knownConstraints?: string;
  difficulty?: number;
  /** true = Scenario Library toàn hệ thống (Admin); false/undefined = của instructor. */
  isSystemLibrary?: boolean;
  isFreeAccess?: boolean;
  stakeholdersCount: number;
  eventsCount: number;
  evidenceCount: number;
  rubricCriteriaCount: number;
  updatedAt: string;
}

export interface StakeholderPersona {
  id: string;
  code?: string;
  scenarioId: string;
  name: string;
  role: string;
  department: string;
  businessGoal: string;
  authority: string;
  knowledgeBoundary: string;
  hiddenInformation: string;
  conflictingStance: string;
  communicationStyle?: string;
  personality?: string;
  status: "Đã kiểm thử đạt" | "Cần kiểm tra lại";
}

/** Mức nhận biết knowledge của stakeholder — khớp KnowledgeAccessType backend. */
export type KnowledgeAccessLevel = "Knows" | "Partial" | "DoesNotKnow";

export interface KnowledgePersonaAccess {
  personaCode: string;
  accessType: KnowledgeAccessLevel;
  /** true = AI không chủ động tiết lộ; learner phải elicit đúng. */
  isHidden: boolean;
}

export function knowledgeAccessTypeFromApi(
  value: number | string | undefined | null
): KnowledgeAccessLevel {
  const key = String(value ?? "").trim().toLowerCase();
  if (value === 1 || key === "1" || key === "partial") return "Partial";
  if (value === 2 || key === "2" || key === "doesnotknow") return "DoesNotKnow";
  return "Knows";
}

export function knowledgeAccessTypeToApi(accessType: KnowledgeAccessLevel): number {
  if (accessType === "Partial") return 1;
  if (accessType === "DoesNotKnow") return 2;
  return 0;
}

export function difficultyFromApi(value: number | string | undefined | null): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value <= 0 ? 0 : value >= 2 ? 2 : 1;
  }
  const key = String(value ?? "").trim().toLowerCase();
  if (key === "0" || key === "beginner") return 0;
  if (key === "2" || key === "advanced") return 2;
  return 1;
}

export function knowledgeCategoryFromApi(
  value: number | string | undefined | null
): AgentKnowledgeItem["category"] {
  const key = String(value ?? "").trim().toLowerCase();
  if (value === 1 || key === "1" || key === "process") return "Thực tế quy trình";
  if (value === 2 || key === "2" || key === "data") return "Ràng buộc dữ liệu";
  if (value === 4 || key === "4" || key === "system") return "Kiến trúc hệ thống";
  return "Quy tắc nghiệp vụ";
}

export function importanceFromApi(value: number | string | undefined | null): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, Math.min(3, Math.floor(value)));
  }
  const key = String(value ?? "").trim().toLowerCase();
  if (key === "0" || key === "low") return 0;
  if (key === "1" || key === "medium") return 1;
  if (key === "3" || key === "critical") return 3;
  return 2;
}

export function eventTriggerFromApi(
  value: number | string | undefined | null,
  conditionJson?: string | null
): ScenarioEventTriggerType {
  const key = String(value ?? "").trim().toLowerCase();
  if (value === 4 || key === "4" || key === "aftersprintends") return "after_sprint_ends";
  if (value === 1 || key === "1" || key === "messagecount") return "message_count";
  if (value === 2 || key === "2" || key === "timeelapsed") return "time_elapsed";
  if (conditionJson && /"afterSprintNo"\s*:\s*\d+/i.test(conditionJson)) return "after_sprint_ends";
  return "manual_instructor";
}

export interface AgentKnowledgeItem {
  id: string;
  code?: string;
  scenarioId: string;
  title: string;
  category: "Quy tắc nghiệp vụ" | "Thực tế quy trình" | "Ràng buộc dữ liệu" | "Kiến trúc hệ thống";
  content: string;
  confidentiality: "Công khai" | "Nội bộ" | "Tuyệt mật";
  knownByStakeholders: string[];
  /** Chi tiết mức nhận biết theo từng persona (ưu tiên khi lưu API). */
  personaAccess?: KnowledgePersonaAccess[];
}

export type ScenarioEventTriggerType =
  | "manual_instructor"
  | "after_sprint_ends"
  | "message_count"
  | "time_elapsed";

export interface ScenarioEventConfig {
  id: string;
  scenarioId: string;
  title: string;
  triggerType: ScenarioEventTriggerType;
  /** Mô tả / JSON điều kiện (VD afterSprintNo). */
  triggerCondition: string;
  /** Sprint N phải kết thúc trước khi event xuất hiện (khi triggerType = after_sprint_ends). */
  afterSprintNo?: number;
  description: string;
  impactedRequirements: string[];
  injectedFact: string;
}

export interface CohortItem {
  id: string;
  code: string;
  name: string;
  instructorName: string;
  studentsCount: number;
  pendingRequestCount?: number;
  activeAssignmentsCount: number;
  completionRate: number;
  averageScore: number;
  domain: string;
  status: "active" | "archived";
}

export interface AssignmentItem {
  id: string;
  title: string;
  cohortId: string;
  cohortName: string;
  scenarioVersionId: string;
  scenarioTitle: string;
  deadline: string;
  attemptLimit: number;
  submissionsCount: number;
  totalStudents: number;
  status: "active" | "upcoming" | "closed";
}

/** Ưu tiên version đang soạn (nháp/từ chối/chờ duyệt) hơn bản đã ban hành. */
function authoringVersionRank(status: string | undefined): number {
  switch (status) {
    case "Draft":
    case "Bản nháp":
      return 0;
    case "Rejected":
    case "Từ chối":
      return 1;
    case "PendingReview":
    case "Chờ duyệt":
      return 2;
    case "Published":
    case "Đã ban hành":
      return 3;
    case "Archived":
    case "Lưu trữ":
      return 4;
    default:
      return 5;
  }
}

/**
 * /mine trả về mọi version — UI chỉ hiện 1 card / mã kịch bản.
 * Ưu tiên bản đang làm việc, rồi versionNo cao hơn.
 */
export function pickPreferredVersionsPerScenario<
  T extends { code: string; versionNo: number; status: string },
>(items: T[]): T[] {
  const byCode = new Map<string, T>();
  for (const item of items) {
    const key = item.code.toUpperCase();
    const prev = byCode.get(key);
    if (!prev) {
      byCode.set(key, item);
      continue;
    }
    const rankNew = authoringVersionRank(item.status);
    const rankPrev = authoringVersionRank(prev.status);
    if (rankNew < rankPrev || (rankNew === rankPrev && item.versionNo > prev.versionNo)) {
      byCode.set(key, item);
    }
  }
  return Array.from(byCode.values());
}

/** Cập nhật 1 kịch bản và gộp mọi card trùng mã (tránh nhân bản sau xóa nháp / tạo version). */
export function upsertScenarioByCode(
  list: ScenarioVersion[],
  scenarioId: string,
  patch: Partial<ScenarioVersion>
): ScenarioVersion[] {
  const matches = list.filter((s) => s.scenarioId === scenarioId);
  const others = list.filter((s) => s.scenarioId !== scenarioId);
  if (matches.length === 0) return list;
  const base =
    (patch.id ? matches.find((s) => s.id === patch.id) : undefined) ?? matches[0];
  return [{ ...base, ...patch }, ...others];
}

/** Gộp card trùng mã trên UI (ScenarioVersion). */
export function dedupeScenarioCards(list: ScenarioVersion[]): ScenarioVersion[] {
  return pickPreferredVersionsPerScenario(
    list.map((s) => ({
      ...s,
      code: s.scenarioId,
      versionNo: Number.parseFloat(String(s.versionNumber).replace(/^v/i, "")) || 0,
      status: s.status,
    }))
  ).map(({ code: _code, versionNo: _versionNo, ...rest }) => rest);
}
