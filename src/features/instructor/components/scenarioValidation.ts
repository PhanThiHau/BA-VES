import type {
  AgentKnowledgeItem,
  KnowledgePersonaAccess,
  ScenarioEventConfig,
  ScenarioVersion,
  StakeholderPersona,
} from "../instructorData";
import type { SprintPlan } from "./sprintAssignment";

/** Chuẩn mã định danh dùng chung giữa Content/Scenario/Rubric (A-Z, 0-9, -, _). */
export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]*$/;
export const BABOK_CODE_PATTERN = /^[A-Z0-9][A-Z0-9._-]*$/;

export type FieldErrors = Record<string, string>;

export function normalizeCodeInput(value: string): string {
  return value.toUpperCase().replace(/\s+/g, "-");
}

export function validateCodeField(
  raw: string,
  label: string,
  opts: { required?: boolean } = {}
): string | null {
  const { required = true } = opts;
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) {
    return required ? `${label} là bắt buộc.` : null;
  }
  if (!CODE_PATTERN.test(trimmed)) {
    return `${label} chỉ gồm chữ không dấu (A-Z), số (0-9), dấu "-" hoặc "_", bắt đầu bằng chữ/số.`;
  }
  return null;
}

export function validateRequiredText(raw: string, label: string): string | null {
  if (!raw.trim()) {
    return `${label} là bắt buộc.`;
  }
  return null;
}

export interface BlueprintValidationInput {
  isCreatingNew: boolean;
  code: string;
  title: string;
  selectedIndustryId: number | "";
  appMode: "existing" | "new";
  selectedApplicationId: number | "";
  newAppCode: string;
  newAppName: string;
  existingScenarioCodes: string[];
  existingAppCodesInIndustry: string[];
  businessContext: string;
  businessProblem: string;
  businessObjectives: string;
  baRole: string;
  sprints: SprintPlan[];
}

export function validateBlueprintFields(input: BlueprintValidationInput): FieldErrors {
  const errors: FieldErrors = {};

  if (input.isCreatingNew) {
    const codeErr = validateCodeField(input.code, "Mã kịch bản", { required: true });
    if (codeErr) {
      errors.code = codeErr;
    } else {
      const normalized = input.code.trim().toUpperCase();
      if (input.existingScenarioCodes.some((c) => c.trim().toUpperCase() === normalized)) {
        errors.code = `Mã kịch bản "${normalized}" đã tồn tại.`;
      }
    }

    const titleErr = validateRequiredText(input.title, "Tên kịch bản");
    if (titleErr) errors.title = titleErr;

    if (input.selectedIndustryId === "") {
      errors.industry = "Vui lòng chọn ngành nghề.";
    }

    if (input.appMode === "existing") {
      if (input.selectedApplicationId === "") {
        errors.application = "Ngành này chưa có ứng dụng. Vui lòng tạo ứng dụng mới.";
      }
    } else {
      const appCodeErr = validateCodeField(input.newAppCode, "Mã ứng dụng", { required: true });
      if (appCodeErr) {
        errors.newAppCode = appCodeErr;
      } else {
        const up = input.newAppCode.trim().toUpperCase();
        if (input.existingAppCodesInIndustry.some((c) => c.trim().toUpperCase() === up)) {
          errors.newAppCode = `Mã ứng dụng "${up}" đã có trong ngành này.`;
        }
      }

      const appNameErr = validateRequiredText(input.newAppName, "Tên ứng dụng");
      if (appNameErr) errors.newAppName = appNameErr;
    }
  }

  const ctxErr = validateRequiredText(input.businessContext, "Bối cảnh doanh nghiệp");
  if (ctxErr) errors.businessContext = ctxErr;

  const probErr = validateRequiredText(input.businessProblem, "Vấn đề nghiệp vụ");
  if (probErr) errors.businessProblem = probErr;

  const objErr = validateRequiredText(input.businessObjectives, "Mục tiêu kinh doanh");
  if (objErr) errors.businessObjectives = objErr;

  const roleErr = validateRequiredText(input.baRole, "Vai trò BA");
  if (roleErr) errors.baRole = roleErr;

  if (input.sprints.length === 0) {
    errors.sprints = "Cần ít nhất 1 sprint.";
  } else {
    input.sprints.forEach((sprint, idx) => {
      const focusErr = validateRequiredText(sprint.focus, `Nhiệm vụ Sprint ${idx + 1}`);
      if (focusErr) {
        errors[`sprint_${idx}_focus`] = focusErr;
      }
      if (!Number.isFinite(sprint.durationValue) || sprint.durationValue < 1 || sprint.durationValue > 365) {
        errors[`sprint_${idx}_duration`] = `Thời hạn Sprint ${idx + 1} phải từ 1 đến 365.`;
      }
    });
  }

  return errors;
}

export function validatePersonaFields(
  form: {
    name: string;
    role: string;
  },
  existingPersonas: StakeholderPersona[],
  editingPersonaId: string | null
): FieldErrors {
  const errors: FieldErrors = {};

  const nameErr = validateRequiredText(form.name, "Tên persona");
  if (nameErr) {
    errors.name = nameErr;
  } else {
    const trimmed = form.name.trim().toLowerCase();
    if (existingPersonas.some((p) => p.id !== editingPersonaId && p.name.trim().toLowerCase() === trimmed)) {
      errors.name = "Tên Persona bị trùng trong kịch bản này. Hãy đặt tên phân biệt.";
    }
  }

  const roleErr = validateRequiredText(form.role, "Chức vụ / role");
  if (roleErr) errors.role = roleErr;

  return errors;
}

export function validateKnowledgeFields(
  form: {
    code: string;
    title: string;
    content: string;
    personaAccess: KnowledgePersonaAccess[];
  },
  existingKnowledge: AgentKnowledgeItem[],
  editingKnowledgeId: string | null
): FieldErrors {
  const errors: FieldErrors = {};

  if (form.code.trim()) {
    const codeErr = validateCodeField(form.code, "Mã knowledge", { required: false });
    if (codeErr) {
      errors.code = codeErr;
    } else {
      const normalized = form.code.trim().toUpperCase();
      if (
        existingKnowledge.some(
          (k) => k.id !== editingKnowledgeId && (k.code || "").trim().toUpperCase() === normalized
        )
      ) {
        errors.code = `Mã Knowledge "${normalized}" đã tồn tại trong kịch bản.`;
      }
    }
  }

  const titleErr = validateRequiredText(form.title, "Tiêu đề knowledge");
  if (titleErr) errors.title = titleErr;

  const contentErr = validateRequiredText(form.content, "Nội dung knowledge");
  if (contentErr) errors.content = contentErr;

  if (form.personaAccess.length === 0) {
    errors.personaAccess = "Bắt buộc chọn ít nhất 1 Persona nhận biết knowledge này.";
  }

  return errors;
}

export function validateBusinessRuleFields(
  form: { code: string; title: string; description: string },
  existingRules: Array<{ code: string }>,
  editingRuleIndex: number | null
): FieldErrors {
  const errors: FieldErrors = {};

  if (form.code.trim()) {
    const codeErr = validateCodeField(form.code, "Mã business rule", { required: false });
    if (codeErr) {
      errors.code = codeErr;
    } else {
      const normalized = form.code.trim().toUpperCase();
      if (existingRules.some((r, idx) => idx !== editingRuleIndex && r.code.trim().toUpperCase() === normalized)) {
        errors.code = `Mã Business rule "${normalized}" đã tồn tại trong kịch bản.`;
      }
    }
  }

  const titleErr = validateRequiredText(form.title, "Tiêu đề rule");
  if (titleErr) errors.title = titleErr;

  const descErr = validateRequiredText(form.description, "Mô tả rule");
  if (descErr) errors.description = descErr;

  return errors;
}

export function validateEventFields(
  form: { title: string; afterSprintNo: number; description: string; injectedFact: string },
  sprintCount: number
): FieldErrors {
  const errors: FieldErrors = {};

  const titleErr = validateRequiredText(form.title, "Tiêu đề biến cố");
  if (titleErr) errors.title = titleErr;

  const maxSprint = Math.max(1, sprintCount);
  if (!Number.isFinite(form.afterSprintNo) || form.afterSprintNo < 1 || form.afterSprintNo > maxSprint) {
    errors.afterSprintNo = `Sprint kích hoạt phải từ 1 đến ${maxSprint}.`;
  }

  const descErr = validateRequiredText(form.description, "Mô tả biến cố");
  if (descErr) errors.description = descErr;

  const factErr = validateRequiredText(form.injectedFact, "Nội dung sự kiện (Injected fact)");
  if (factErr) errors.injectedFact = factErr;

  return errors;
}

export function firstErrorMessage(errors: FieldErrors): string | null {
  const firstKey = Object.keys(errors)[0];
  return firstKey ? errors[firstKey] : null;
}

export function validateRubricFields(input: {
  name: string;
  criteria: Array<{
    babokTaskId: number;
    code: string;
    name: string;
    description: string;
    weight: number;
    maxScore: number;
    evidenceGuidance?: string | null;
  }>;
}): FieldErrors {
  const errors: FieldErrors = {};

  const nameErr = validateRequiredText(input.name, "Tên bộ Rubric");
  if (nameErr) errors.name = nameErr;

  if (input.criteria.length === 0) {
    errors.criteria = "Vui lòng tạo ít nhất 1 tiêu chí đánh giá.";
    return errors;
  }

  const seenCodes = new Set<string>();
  let totalWeight = 0;

  input.criteria.forEach((c, idx) => {
    const codeErr = validateCodeField(c.code, `Code tiêu chí #${idx + 1}`, { required: true });
    if (codeErr) {
      errors[`crit_${idx}_code`] = codeErr;
    } else {
      const up = c.code.trim().toUpperCase();
      if (seenCodes.has(up)) {
        errors[`crit_${idx}_code`] = `Mã tiêu chí "${up}" bị trùng trong cùng bộ Rubric.`;
      }
      seenCodes.add(up);
    }

    const critNameErr = validateRequiredText(c.name, `Tên tiêu chí #${idx + 1}`);
    if (critNameErr) errors[`crit_${idx}_name`] = critNameErr;

    const critDescErr = validateRequiredText(c.description, `Mô tả tiêu chí #${idx + 1}`);
    if (critDescErr) errors[`crit_${idx}_description`] = critDescErr;

    const w = Math.round(Number(c.weight) || 0);
    if (w < 1 || w > 100) {
      errors[`crit_${idx}_weight`] = "Trọng số phải là số nguyên từ 1% đến 100%.";
    }
    totalWeight += w;

    const maxScore = Number(c.maxScore);
    if (!Number.isFinite(maxScore) || maxScore < 1 || maxScore > 1000) {
      errors[`crit_${idx}_maxScore`] = "Max score phải từ 1 đến 1000.";
    }

    if (!Number.isFinite(c.babokTaskId) || c.babokTaskId < 1) {
      errors[`crit_${idx}_babokTaskId`] = "Vui lòng chọn BABOK task.";
    }
  });

  if (totalWeight !== 100) {
    errors.totalWeight = `Tổng trọng số phải bằng 100% (hiện tại: ${totalWeight}%).`;
  }

  return errors;
}

export function summarizeExistingCodes(scenarios: ScenarioVersion[]): string[] {
  return scenarios.map((s) => s.scenarioId).filter(Boolean);
}

export function validateCatalogFields(input: {
  code: string;
  name: string;
  displayOrder: number;
  existingCodes: string[];
  isApplication?: boolean;
}): FieldErrors {
  const errors: FieldErrors = {};
  const label = input.isApplication ? "ứng dụng" : "ngành";

  const codeErr = validateCodeField(input.code, `Mã ${label}`, { required: true });
  if (codeErr) {
    errors.code = codeErr;
  } else {
    const up = input.code.trim().toUpperCase();
    if (input.existingCodes.some((c) => c.trim().toUpperCase() === up)) {
      errors.code = `Mã ${label} "${up}" đã tồn tại.`;
    }
  }

  const nameErr = validateRequiredText(input.name, `Tên ${label}`);
  if (nameErr) errors.name = nameErr;

  if (!Number.isFinite(input.displayOrder) || input.displayOrder < 0 || input.displayOrder > 10000) {
    errors.displayOrder = "Thứ tự hiển thị phải từ 0 đến 10000.";
  }

  return errors;
}

export function validateBabokTaskFields(input: {
  knowledgeAreaCode: string;
  knowledgeAreaName: string;
  code: string;
  name: string;
  babokVersion: string;
  displayOrder: number;
}): FieldErrors {
  const errors: FieldErrors = {};

  if (!input.knowledgeAreaCode.trim() || !input.knowledgeAreaName.trim()) {
    errors.knowledgeAreaCode = "Vui lòng chọn vùng tri thức.";
  }

  const trimmedCode = input.code.trim().toUpperCase();
  if (!trimmedCode) {
    errors.code = "Mã tác vụ là bắt buộc.";
  } else if (!BABOK_CODE_PATTERN.test(trimmedCode)) {
    errors.code = 'Mã tác vụ chỉ gồm chữ không dấu (A-Z), số, ".", "-" hoặc "_" (VD: BAPM-3.1).';
  }

  const nameErr = validateRequiredText(input.name, "Tên tác vụ");
  if (nameErr) errors.name = nameErr;

  const verErr = validateRequiredText(input.babokVersion, "Phiên bản BABOK");
  if (verErr) errors.babokVersion = verErr;

  if (!Number.isFinite(input.displayOrder) || input.displayOrder < 0 || input.displayOrder > 10000) {
    errors.displayOrder = "Thứ tự hiển thị phải từ 0 đến 10000.";
  }

  return errors;
}

export function validateCohortFields(input: {
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  existingCodes?: string[];
}): FieldErrors {
  const errors: FieldErrors = {};

  const codeErr = validateCodeField(input.code, "Mã lớp", { required: true });
  if (codeErr) {
    errors.code = codeErr;
  } else if (input.existingCodes) {
    const up = input.code.trim().toUpperCase();
    if (input.existingCodes.some((c) => c.trim().toUpperCase() === up)) {
      errors.code = `Mã lớp "${up}" đã tồn tại.`;
    }
  }

  const nameErr = validateRequiredText(input.name, "Tên lớp học");
  if (nameErr) errors.name = nameErr;

  if (input.startDate && input.endDate && input.startDate > input.endDate) {
    errors.endDate = "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.";
  }

  return errors;
}

export function validateAssignmentFields(input: {
  title: string;
  attemptLimit: number;
  deadlineDate?: string;
  requireDeadline?: boolean;
}): FieldErrors {
  const errors: FieldErrors = {};

  const titleErr = validateRequiredText(input.title, "Tiêu đề bài tập");
  if (titleErr) errors.title = titleErr;

  if (!Number.isFinite(input.attemptLimit) || input.attemptLimit < 1 || input.attemptLimit > 100) {
    errors.attemptLimit = "Số lần làm tối đa phải từ 1 đến 100.";
  }

  if (input.requireDeadline && !input.deadlineDate) {
    errors.deadlineDate = "Vui lòng chọn hạn nộp.";
  }

  return errors;
}

export type { ScenarioEventConfig };
