import type { ArtifactTemplateDocumentPayload, ArtifactTemplateDto, UpdateArtifactTemplatePayload } from "../../services/artifactService";
import { mapArtifactTemplateToDocTemplate, repairMojibake } from "../docs/docTemplateMapper";
import type { TemplateChecklistItem } from "../docs/jiraTemplates";
import { CODE_PATTERN } from "../instructor/components/scenarioValidation";

export const artifactTypes = [
  "BRD", "Generic", "BAP", "StakeholderRegister", "BusinessRulesCatalog", "SRS",
  "UserStories", "UseCaseSpecification", "ImpactAnalysis", "RTM", "ProblemStatement",
  "ElicitationNotes", "ProcessModel",
] as const;

const typeLabels: Record<(typeof artifactTypes)[number], string> = {
  BRD: "BRD — Yêu cầu nghiệp vụ",
  Generic: "Biểu mẫu BA tùy chỉnh",
  BAP: "BAP — Kế hoạch phân tích nghiệp vụ",
  StakeholderRegister: "Danh mục bên liên quan",
  BusinessRulesCatalog: "Danh mục quy tắc nghiệp vụ",
  SRS: "SRS — Đặc tả yêu cầu phần mềm",
  UserStories: "User Stories",
  UseCaseSpecification: "Đặc tả ca sử dụng",
  ImpactAnalysis: "Phân tích tác động",
  RTM: "RTM — Ma trận truy vết",
  ProblemStatement: "Tuyên bố vấn đề",
  ElicitationNotes: "Kết quả khơi gợi",
  ProcessModel: "Mô hình quy trình",
};

export function artifactTypeOf(value: number | string) {
  const index = Number(value);
  return (/^\d+$/.test(String(value)) ? artifactTypes[index] : artifactTypes.find((type) =>
    type.toLowerCase() === String(value).toLowerCase())) ?? "Generic";
}

export function artifactTypeLabel(value: number | string) {
  return typeLabels[artifactTypeOf(value)];
}

export type TemplateStatus = "Draft" | "Published" | "Archived";
export const statusLabel = { Draft: "Bản nháp", Published: "Đã ban hành", Archived: "Đã lưu trữ" };
const statusOrder = { Draft: 0, Published: 1, Archived: 2 };

export function templateStatus(template: ArtifactTemplateDto): TemplateStatus {
  const value = String(template.status).toLowerCase();
  return value === "published" || value === "1" ? "Published" : value === "archived" || value === "2" ? "Archived" : "Draft";
}

export function templateCode(template: ArtifactTemplateDto) {
  return (template.code || template.deliverableCode || `TMP-${template.id}`).toUpperCase();
}

export function sortTemplates(templates: ArtifactTemplateDto[]) {
  return [...templates].sort((a, b) =>
    statusOrder[templateStatus(a)] - statusOrder[templateStatus(b)] ||
    templateCode(a).localeCompare(templateCode(b), "en")
  );
}

export function nextCloneCode(template: ArtifactTemplateDto, templates: ArtifactTemplateDto[]) {
  const codes = new Set(templates.map(templateCode));
  const root = templateCode(template).replace(/[^A-Z0-9_-]/g, "") || "TPL";
  for (let n = 2; ; n += 1) {
    const suffix = `-V${n}`;
    const candidate = root.slice(0, 60 - suffix.length) + suffix;
    if (!codes.has(candidate)) return candidate;
  }
}

export type TemplateDraft = {
  code: string;
  name: string;
  artifactType: string;
  description: string;
  category: string;
  defaultTitle: string;
  issueKeyPrefix: string;
  displayOrder: string;
  scaffold: string;
  sample: string;
  checklist: TemplateChecklistItem[];
  /** Keep original seed data until the author specifically edits the checklist. */
  checklistJson: string | null;
  sections: UpdateArtifactTemplatePayload["sections"];
};

export function newTemplate(): TemplateDraft {
  return {
    code: "", name: "", artifactType: "BRD", description: "", category: "", defaultTitle: "",
    issueKeyPrefix: "", displayOrder: "0", scaffold: "", sample: "", checklist: [], checklistJson: null, sections: [],
  };
}

export function templateToDraft(template: ArtifactTemplateDto, cloneCode?: string): TemplateDraft {
  const doc = mapArtifactTemplateToDocTemplate(template);
  return {
    code: cloneCode ?? templateCode(template),
    name: cloneCode ? `${doc.name.slice(0, 186)} (Bản sao)` : doc.name,
    artifactType: artifactTypeOf(template.artifactType),
    description: doc.summary,
    category: template.category ?? "",
    defaultTitle: repairMojibake(template.defaultTitle),
    issueKeyPrefix: template.issueKeyPrefix ?? "",
    displayOrder: String(template.displayOrder ?? 0),
    scaffold: template.skeletonHtmlContent || (template.sections?.length ? doc.skeletonHtmlContent : ""),
    sample: template.sampleHtmlContent || "",
    checklist: doc.checklist,
    checklistJson: template.checklistJson ?? null,
    sections: (template.sections ?? []).map((section) => ({
      sectionKey: section.sectionKey,
      title: section.title,
      instructions: section.instructions ?? undefined,
      displayOrder: section.displayOrder,
      isRequired: section.isRequired,
    })),
  };
}

export function validateTemplateDraft(draft: TemplateDraft, creating: boolean, templates: ArtifactTemplateDto[]) {
  const code = draft.code.trim().toUpperCase();
  if (creating) {
    if (code.length < 2 || code.length > 60 || !CODE_PATTERN.test(code)) {
      return 'Mã mẫu cần 2–60 ký tự gồm chữ không dấu (A-Z), số, "-" hoặc "_".';
    }
    if (templates.some((item) => templateCode(item) === code)) return `Mã mẫu ${code} đã được sử dụng.`;
  }
  const name = draft.name.trim();
  if (name.length < 3 || name.length > 200) return "Tên mẫu phải từ 3 đến 200 ký tự.";
  if (draft.description.trim().length > 1000) return "Mô tả mẫu tối đa 1000 ký tự.";
  if (!draft.scaffold && !draft.sample && !draft.sections.length) return "Hãy soạn khung tài liệu, bài mẫu hoặc thêm một đề mục.";
  if (draft.scaffold.length > 250_000 || draft.sample.length > 250_000) {
    return "Nội dung khung tài liệu hoặc bài mẫu quá dài. Hãy rút gọn nội dung hoặc kích thước hình.";
  }
  const displayOrder = Number(draft.displayOrder);
  if (!Number.isInteger(displayOrder) || displayOrder < 0 || displayOrder > 2_147_483_647) return "Thứ tự hiển thị phải là số nguyên không âm.";
  if (draft.checklist.some((item) => !item.title.trim())) return "Hãy nhập tiêu đề cho từng mục checklist.";
  const keys = draft.sections.map((item) => item.sectionKey.trim().toUpperCase());
  if (
    keys.some((key) => !key || key.length > 80 || !CODE_PATTERN.test(key)) ||
    new Set(keys).size !== keys.length ||
    draft.sections.some((item) => !item.title.trim() || item.title.trim().length > 200)
  ) {
    return "Mỗi đề mục cần tiêu đề (1–200 ký tự) và một mã riêng hợp lệ (1–80 ký tự: A-Z, 0-9, -, _).";
  }
  return null;
}

export function documentPayload(draft: TemplateDraft): ArtifactTemplateDocumentPayload {
  return {
    category: draft.category.trim() || undefined,
    defaultTitle: draft.defaultTitle.trim() || undefined,
    issueKeyPrefix: draft.issueKeyPrefix.trim() || undefined,
    displayOrder: Number(draft.displayOrder),
    skeletonHtmlContent: draft.scaffold || undefined,
    sampleHtmlContent: draft.sample || undefined,
    checklistJson: draft.checklistJson || undefined,
  };
}
