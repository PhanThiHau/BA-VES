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

export const SCENARIO_LIMITS = {
  codeMin: 3,
  codeMax: 80,
  titleMin: 5,
  titleMax: 200,
  appCodeMin: 2,
  appCodeMax: 80,
  appNameMin: 2,
  appNameMax: 200,
  summaryMax: 1000,
  contextMin: 20,
  contextMax: 5000,
  problemMin: 20,
  problemMax: 5000,
  objectivesMin: 20,
  objectivesMax: 5000,
  baRoleMin: 10,
  baRoleMax: 500,
  scopeMax: 4000,
  sprintFocusMin: 10,
  sprintFocusMax: 2000,
  sprintDurationMin: 1,
  sprintDurationMax: 365,
  sprintTemplateCodesMax: 1000,
  personaNameMin: 2,
  personaNameMax: 200,
  personaRoleMin: 2,
  personaRoleMax: 200,
  personaCommStyleMax: 200,
  personaLongTextMax: 3000,
  itemCodeMin: 2,
  itemCodeMax: 80,
  itemTitleMin: 3,
  itemTitleMax: 200,
  knowledgeContentMin: 15,
  knowledgeContentMax: 8000,
  ruleDescMin: 10,
  ruleDescMax: 4000,
  eventDescMin: 10,
  eventDescMax: 4000,
  eventContentMin: 10,
  eventContentMax: 4000,
  rubricNameMin: 3,
  rubricNameMax: 200,
  rubricDescMax: 1000,
  criterionCodeMin: 1,
  criterionCodeMax: 80,
  criterionNameMin: 1,
  criterionNameMax: 200,
  criterionDescMin: 5,
  criterionDescMax: 2000,
  criterionGuidanceMax: 2000,
} as const;

export type FieldErrors = Record<string, string>;

export function normalizeCodeInput(value: string): string {
  return value.toUpperCase().replace(/\s+/g, "-");
}

export function validateCodeField(
  raw: string,
  label: string,
  opts: { required?: boolean; min?: number; max?: number } = {}
): string | null {
  const { required = true, min = SCENARIO_LIMITS.itemCodeMin, max = SCENARIO_LIMITS.itemCodeMax } = opts;
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) {
    return required ? `${label} là bắt buộc.` : null;
  }
  if (trimmed.length < min || trimmed.length > max) {
    return `${label} phải từ ${min} đến ${max} ký tự.`;
  }
  if (!CODE_PATTERN.test(trimmed)) {
    return `${label} chỉ gồm chữ không dấu (A-Z), số (0-9), dấu "-" hoặc "_", bắt đầu bằng chữ/số.`;
  }
  return null;
}

export function validateTextField(
  raw: string,
  label: string,
  opts: { required?: boolean; min?: number; max?: number } = {}
): string | null {
  const { required = true, min = 1, max = 5000 } = opts;
  const trimmed = raw.trim();
  if (!trimmed) {
    return required ? `${label} là bắt buộc.` : null;
  }
  if (trimmed.length < min) {
    return `${label} cần tối thiểu ${min} ký tự (hiện có ${trimmed.length}).`;
  }
  if (trimmed.length > max) {
    return `${label} không được vượt quá ${max} ký tự.`;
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
  summary: string;
  businessContext: string;
  businessProblem: string;
  businessObjectives: string;
  baRole: string;
  inScope: string;
  outOfScope: string;
  knownConstraints: string;
  sprints: SprintPlan[];
}

export function validateBlueprintFields(input: BlueprintValidationInput): FieldErrors {
  const errors: FieldErrors = {};

  if (input.isCreatingNew) {
    const codeErr = validateCodeField(input.code, "Mã kịch bản", {
      required: true,
      min: SCENARIO_LIMITS.codeMin,
      max: SCENARIO_LIMITS.codeMax,
    });
    if (codeErr) {
      errors.code = codeErr;
    } else {
      const normalized = input.code.trim().toUpperCase();
      if (input.existingScenarioCodes.some((c) => c.trim().toUpperCase() === normalized)) {
        errors.code = `Mã kịch bản "${normalized}" đã tồn tại.`;
      }
    }

    const titleErr = validateTextField(input.title, "Tên kịch bản", {
      required: true,
      min: SCENARIO_LIMITS.titleMin,
      max: SCENARIO_LIMITS.titleMax,
    });
    if (titleErr) errors.title = titleErr;

    if (input.selectedIndustryId === "") {
      errors.industry = "Vui lòng chọn ngành nghề.";
    }

    if (input.appMode === "existing") {
      if (input.selectedApplicationId === "") {
        errors.application = "Ngành này chưa có ứng dụng. Vui lòng tạo ứng dụng mới.";
      }
    } else {
      const appCodeErr = validateCodeField(input.newAppCode, "Mã ứng dụng", {
        required: true,
        min: SCENARIO_LIMITS.appCodeMin,
        max: SCENARIO_LIMITS.appCodeMax,
      });
      if (appCodeErr) {
        errors.newAppCode = appCodeErr;
      } else {
        const up = input.newAppCode.trim().toUpperCase();
        if (input.existingAppCodesInIndustry.some((c) => c.trim().toUpperCase() === up)) {
          errors.newAppCode = `Mã ứng dụng "${up}" đã có trong ngành này.`;
        }
      }

      const appNameErr = validateTextField(input.newAppName, "Tên ứng dụng", {
        required: true,
        min: SCENARIO_LIMITS.appNameMin,
        max: SCENARIO_LIMITS.appNameMax,
      });
      if (appNameErr) errors.newAppName = appNameErr;
    }
  }

  const summaryErr = validateTextField(input.summary, "Tóm tắt", {
    required: false,
    max: SCENARIO_LIMITS.summaryMax,
  });
  if (summaryErr) errors.summary = summaryErr;

  const ctxErr = validateTextField(input.businessContext, "Bối cảnh doanh nghiệp", {
    required: true,
    min: SCENARIO_LIMITS.contextMin,
    max: SCENARIO_LIMITS.contextMax,
  });
  if (ctxErr) errors.businessContext = ctxErr;

  const probErr = validateTextField(input.businessProblem, "Vấn đề nghiệp vụ", {
    required: true,
    min: SCENARIO_LIMITS.problemMin,
    max: SCENARIO_LIMITS.problemMax,
  });
  if (probErr) errors.businessProblem = probErr;

  const objErr = validateTextField(input.businessObjectives, "Mục tiêu kinh doanh", {
    required: true,
    min: SCENARIO_LIMITS.objectivesMin,
    max: SCENARIO_LIMITS.objectivesMax,
  });
  if (objErr) errors.businessObjectives = objErr;

  const roleErr = validateTextField(input.baRole, "Vai trò BA", {
    required: true,
    min: SCENARIO_LIMITS.baRoleMin,
    max: SCENARIO_LIMITS.baRoleMax,
  });
  if (roleErr) errors.baRole = roleErr;

  const inScopeErr = validateTextField(input.inScope, "In scope", {
    required: false,
    max: SCENARIO_LIMITS.scopeMax,
  });
  if (inScopeErr) errors.inScope = inScopeErr;

  const outScopeErr = validateTextField(input.outOfScope, "Out of scope", {
    required: false,
    max: SCENARIO_LIMITS.scopeMax,
  });
  if (outScopeErr) errors.outOfScope = outScopeErr;

  const constraintsErr = validateTextField(input.knownConstraints, "Constraints", {
    required: false,
    max: SCENARIO_LIMITS.scopeMax,
  });
  if (constraintsErr) errors.knownConstraints = constraintsErr;

  if (input.sprints.length === 0) {
    errors.sprints = "Cần ít nhất 1 sprint.";
  } else {
    input.sprints.forEach((sprint, idx) => {
      const focusErr = validateTextField(sprint.focus, `Nhiệm vụ Sprint ${idx + 1}`, {
        required: true,
        min: SCENARIO_LIMITS.sprintFocusMin,
        max: SCENARIO_LIMITS.sprintFocusMax,
      });
      if (focusErr) {
        errors[`sprint_${idx}_focus`] = focusErr;
      }
      if (
        !Number.isFinite(sprint.durationValue) ||
        sprint.durationValue < SCENARIO_LIMITS.sprintDurationMin ||
        sprint.durationValue > SCENARIO_LIMITS.sprintDurationMax
      ) {
        errors[`sprint_${idx}_duration`] = `Thời hạn Sprint ${idx + 1} phải từ 1 đến 365.`;
      }
      const joinedTemplates = sprint.templateCodes.join(",");
      if (joinedTemplates.length > SCENARIO_LIMITS.sprintTemplateCodesMax) {
        errors[`sprint_${idx}_templates`] = `Danh sách mẫu gắn Sprint ${idx + 1} vượt quá 1000 ký tự.`;
      }
    });
  }

  return errors;
}

export function validatePersonaFields(
  form: {
    name: string;
    role: string;
    businessGoal: string;
    authority: string;
    knowledgeBoundary: string;
    hiddenInformation: string;
    conflictingStance: string;
    communicationStyle: string;
    personality: string;
  },
  existingPersonas: StakeholderPersona[],
  editingPersonaId: string | null
): FieldErrors {
  const errors: FieldErrors = {};

  const nameErr = validateTextField(form.name, "Tên persona", {
    required: true,
    min: SCENARIO_LIMITS.personaNameMin,
    max: SCENARIO_LIMITS.personaNameMax,
  });
  if (nameErr) {
    errors.name = nameErr;
  } else {
    const trimmed = form.name.trim().toLowerCase();
    if (existingPersonas.some((p) => p.id !== editingPersonaId && p.name.trim().toLowerCase() === trimmed)) {
      errors.name = "Tên Persona bị trùng trong kịch bản này. Hãy đặt tên phân biệt.";
    }
  }

  const roleErr = validateTextField(form.role, "Chức vụ / role", {
    required: true,
    min: SCENARIO_LIMITS.personaRoleMin,
    max: SCENARIO_LIMITS.personaRoleMax,
  });
  if (roleErr) errors.role = roleErr;

  const commErr = validateTextField(form.communicationStyle, "Communication style", {
    required: false,
    max: SCENARIO_LIMITS.personaCommStyleMax,
  });
  if (commErr) errors.communicationStyle = commErr;

  const optionalLongFields: Array<[string, string, string]> = [
    ["businessGoal", form.businessGoal, "Mục tiêu"],
    ["authority", form.authority, "Trách nhiệm / quyền hạn"],
    ["knowledgeBoundary", form.knowledgeBoundary, "Pain points / ranh giới kiến thức"],
    ["hiddenInformation", form.hiddenInformation, "Thông tin ẩn"],
    ["conflictingStance", form.conflictingStance, "Lập trường xung đột"],
    ["personality", form.personality, "Personality"],
  ];
  for (const [key, val, label] of optionalLongFields) {
    const err = validateTextField(val, label, { required: false, max: SCENARIO_LIMITS.personaLongTextMax });
    if (err) errors[key] = err;
  }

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
    const codeErr = validateCodeField(form.code, "Mã knowledge", {
      required: false,
      min: SCENARIO_LIMITS.itemCodeMin,
      max: SCENARIO_LIMITS.itemCodeMax,
    });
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

  const titleErr = validateTextField(form.title, "Tiêu đề knowledge", {
    required: true,
    min: SCENARIO_LIMITS.itemTitleMin,
    max: SCENARIO_LIMITS.itemTitleMax,
  });
  if (titleErr) errors.title = titleErr;

  const contentErr = validateTextField(form.content, "Nội dung knowledge", {
    required: true,
    min: SCENARIO_LIMITS.knowledgeContentMin,
    max: SCENARIO_LIMITS.knowledgeContentMax,
  });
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
    const codeErr = validateCodeField(form.code, "Mã business rule", {
      required: false,
      min: SCENARIO_LIMITS.itemCodeMin,
      max: SCENARIO_LIMITS.itemCodeMax,
    });
    if (codeErr) {
      errors.code = codeErr;
    } else {
      const normalized = form.code.trim().toUpperCase();
      if (existingRules.some((r, idx) => idx !== editingRuleIndex && r.code.trim().toUpperCase() === normalized)) {
        errors.code = `Mã Business rule "${normalized}" đã tồn tại trong kịch bản.`;
      }
    }
  }

  const titleErr = validateTextField(form.title, "Tiêu đề rule", {
    required: true,
    min: SCENARIO_LIMITS.itemTitleMin,
    max: SCENARIO_LIMITS.itemTitleMax,
  });
  if (titleErr) errors.title = titleErr;

  const descErr = validateTextField(form.description, "Mô tả rule", {
    required: true,
    min: SCENARIO_LIMITS.ruleDescMin,
    max: SCENARIO_LIMITS.ruleDescMax,
  });
  if (descErr) errors.description = descErr;

  return errors;
}

export function validateEventFields(
  form: { title: string; afterSprintNo: number; description: string; injectedFact: string },
  sprintCount: number
): FieldErrors {
  const errors: FieldErrors = {};

  const titleErr = validateTextField(form.title, "Tiêu đề biến cố", {
    required: true,
    min: SCENARIO_LIMITS.itemTitleMin,
    max: SCENARIO_LIMITS.itemTitleMax,
  });
  if (titleErr) errors.title = titleErr;

  const maxSprint = Math.max(1, sprintCount);
  if (!Number.isFinite(form.afterSprintNo) || form.afterSprintNo < 1 || form.afterSprintNo > maxSprint) {
    errors.afterSprintNo = `Sprint kích hoạt phải từ 1 đến ${maxSprint}.`;
  }

  const descErr = validateTextField(form.description, "Mô tả biến cố", {
    required: true,
    min: SCENARIO_LIMITS.eventDescMin,
    max: SCENARIO_LIMITS.eventDescMax,
  });
  if (descErr) errors.description = descErr;

  const factErr = validateTextField(form.injectedFact, "Nội dung sự kiện (Injected fact)", {
    required: true,
    min: SCENARIO_LIMITS.eventContentMin,
    max: SCENARIO_LIMITS.eventContentMax,
  });
  if (factErr) errors.injectedFact = factErr;

  return errors;
}

export function firstErrorMessage(errors: FieldErrors): string | null {
  const firstKey = Object.keys(errors)[0];
  return firstKey ? errors[firstKey] : null;
}

export function validateRubricFields(input: {
  name: string;
  description: string;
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

  const nameErr = validateTextField(input.name, "Tên bộ Rubric", {
    required: true,
    min: SCENARIO_LIMITS.rubricNameMin,
    max: SCENARIO_LIMITS.rubricNameMax,
  });
  if (nameErr) errors.name = nameErr;

  const descErr = validateTextField(input.description, "Mô tả bộ Rubric", {
    required: false,
    max: SCENARIO_LIMITS.rubricDescMax,
  });
  if (descErr) errors.description = descErr;

  if (input.criteria.length === 0) {
    errors.criteria = "Vui lòng tạo ít nhất 1 tiêu chí đánh giá.";
    return errors;
  }

  const seenCodes = new Set<string>();
  let totalWeight = 0;

  input.criteria.forEach((c, idx) => {
    const codeErr = validateCodeField(c.code, `Code tiêu chí #${idx + 1}`, {
      required: true,
      min: SCENARIO_LIMITS.criterionCodeMin,
      max: SCENARIO_LIMITS.criterionCodeMax,
    });
    if (codeErr) {
      errors[`crit_${idx}_code`] = codeErr;
    } else {
      const up = c.code.trim().toUpperCase();
      if (seenCodes.has(up)) {
        errors[`crit_${idx}_code`] = `Mã tiêu chí "${up}" bị trùng trong cùng bộ Rubric.`;
      }
      seenCodes.add(up);
    }

    const critNameErr = validateTextField(c.name, `Tên tiêu chí #${idx + 1}`, {
      required: true,
      min: SCENARIO_LIMITS.criterionNameMin,
      max: SCENARIO_LIMITS.criterionNameMax,
    });
    if (critNameErr) errors[`crit_${idx}_name`] = critNameErr;

    const critDescErr = validateTextField(c.description, `Mô tả tiêu chí #${idx + 1}`, {
      required: true,
      min: SCENARIO_LIMITS.criterionDescMin,
      max: SCENARIO_LIMITS.criterionDescMax,
    });
    if (critDescErr) errors[`crit_${idx}_description`] = critDescErr;

    const guidanceErr = validateTextField(c.evidenceGuidance || "", `Chỉ dẫn bằng chứng #${idx + 1}`, {
      required: false,
      max: SCENARIO_LIMITS.criterionGuidanceMax,
    });
    if (guidanceErr) errors[`crit_${idx}_guidance`] = guidanceErr;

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

export const BABOK_CODE_PATTERN = /^[A-Z0-9][A-Z0-9._-]*$/;

export function validateCatalogFields(input: {
  code: string;
  name: string;
  description: string;
  displayOrder: number;
  existingCodes: string[];
  isApplication?: boolean;
}): FieldErrors {
  const errors: FieldErrors = {};
  const label = input.isApplication ? "ứng dụng" : "ngành";

  const codeErr = validateCodeField(input.code, `Mã ${label}`, {
    required: true,
    min: 2,
    max: 80,
  });
  if (codeErr) {
    errors.code = codeErr;
  } else {
    const up = input.code.trim().toUpperCase();
    if (input.existingCodes.some((c) => c.trim().toUpperCase() === up)) {
      errors.code = `Mã ${label} "${up}" đã tồn tại.`;
    }
  }

  const nameErr = validateTextField(input.name, `Tên ${label}`, {
    required: true,
    min: 2,
    max: 200,
  });
  if (nameErr) errors.name = nameErr;

  const descErr = validateTextField(input.description, "Mô tả", {
    required: false,
    max: 1000,
  });
  if (descErr) errors.description = descErr;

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
  purpose: string;
  description: string;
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
  } else if (trimmedCode.length < 2 || trimmedCode.length > 80) {
    errors.code = "Mã tác vụ phải từ 2 đến 80 ký tự.";
  } else if (!BABOK_CODE_PATTERN.test(trimmedCode)) {
    errors.code = 'Mã tác vụ chỉ gồm chữ không dấu (A-Z), số, ".", "-" hoặc "_" (VD: BAPM-3.1).';
  }

  const nameErr = validateTextField(input.name, "Tên tác vụ", {
    required: true,
    min: 3,
    max: 200,
  });
  if (nameErr) errors.name = nameErr;

  const purposeErr = validateTextField(input.purpose, "Mục đích", {
    required: false,
    max: 2000,
  });
  if (purposeErr) errors.purpose = purposeErr;

  const descErr = validateTextField(input.description, "Mô tả", {
    required: false,
    max: 4000,
  });
  if (descErr) errors.description = descErr;

  const verErr = validateTextField(input.babokVersion, "Phiên bản BABOK", {
    required: true,
    min: 1,
    max: 50,
  });
  if (verErr) errors.babokVersion = verErr;

  if (!Number.isFinite(input.displayOrder) || input.displayOrder < 0 || input.displayOrder > 10000) {
    errors.displayOrder = "Thứ tự hiển thị phải từ 0 đến 10000.";
  }

  return errors;
}

export function validateCohortFields(input: {
  code: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  existingCodes?: string[];
}): FieldErrors {
  const errors: FieldErrors = {};

  const codeErr = validateCodeField(input.code, "Mã lớp", {
    required: true,
    min: 2,
    max: 80,
  });
  if (codeErr) {
    errors.code = codeErr;
  } else if (input.existingCodes) {
    const up = input.code.trim().toUpperCase();
    if (input.existingCodes.some((c) => c.trim().toUpperCase() === up)) {
      errors.code = `Mã lớp "${up}" đã tồn tại.`;
    }
  }

  const nameErr = validateTextField(input.name, "Tên lớp học", {
    required: true,
    min: 3,
    max: 200,
  });
  if (nameErr) errors.name = nameErr;

  const descErr = validateTextField(input.description, "Mô tả lớp học", {
    required: false,
    max: 2000,
  });
  if (descErr) errors.description = descErr;

  if (input.startDate && input.endDate && input.startDate > input.endDate) {
    errors.endDate = "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.";
  }

  return errors;
}

export function validateAssignmentFields(input: {
  title: string;
  instructions: string;
  attemptLimit: number;
  deadlineDate?: string;
  requireDeadline?: boolean;
}): FieldErrors {
  const errors: FieldErrors = {};

  const titleErr = validateTextField(input.title, "Tiêu đề bài tập", {
    required: true,
    min: 3,
    max: 200,
  });
  if (titleErr) errors.title = titleErr;

  const instErr = validateTextField(input.instructions, "Hướng dẫn làm bài", {
    required: false,
    max: 4000,
  });
  if (instErr) errors.instructions = instErr;

  if (!Number.isFinite(input.attemptLimit) || input.attemptLimit < 1 || input.attemptLimit > 100) {
    errors.attemptLimit = "Số lần làm tối đa phải từ 1 đến 100.";
  }

  if (input.requireDeadline && !input.deadlineDate) {
    errors.deadlineDate = "Vui lòng chọn hạn nộp.";
  }

  return errors;
}
