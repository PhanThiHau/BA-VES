import { useState, useEffect, type ReactNode } from "react";
import { Plus, Users } from "lucide-react";
import { PageHeader } from "../../components/common/PageHeader";
import { Button } from "../../components/ui/Button";
import { useApp } from "../../contexts/AppContext";
import {
  getPortalTabFromLocation,
  NAVIGATE_EVENT,
  navigateToPath,
  portalTabPath,
} from "../../constants/routes";
import { cohortService } from "../../services/cohortService";
import { assignmentService } from "../../services/assignmentService";
import { normalizeMultilineText } from "../../components/common/ReadableProse";
import { scenarioAuthoringService } from "../../services/scenarioAuthoringService";
import { catalogService } from "../../services/catalogService";
import {
  type ScenarioVersion,
  type StakeholderPersona,
  type AgentKnowledgeItem,
  type ScenarioEventConfig,
  type CohortItem,
  type AssignmentItem,
  knowledgeAccessTypeFromApi,
  pickPreferredVersionsPerScenario,
  upsertScenarioByCode,
} from "./instructorData";

import { OverviewTab } from "./components/OverviewTab";
import { AuthoringTab } from "./components/AuthoringTab";
import { CohortAssignmentTab } from "./components/CohortAssignmentTab";
import { CompetencyAnalyticsTab } from "./components/CompetencyAnalyticsTab";

type TabId = "overview" | "authoring" | "cohorts" | "analytics";
const VALID_TABS: TabId[] = ["overview", "authoring", "cohorts", "analytics"];

function authoringStatus(reviewState: string | undefined, hasPublished: boolean): ScenarioVersion["status"] {
  if (reviewState === "PendingReview") return "Chờ duyệt";
  if (reviewState === "Rejected") return "Từ chối";
  if (reviewState === "Published") return "Đã ban hành";
  if (reviewState === "Archived") return "Lưu trữ";
  if (reviewState === "Draft") return "Bản nháp";
  return hasPublished ? "Đã ban hành" : "Bản nháp";
}

function resolveScenarioDomain(
  industryName: string | null | undefined,
  code: string
): ScenarioVersion["domain"] {
  const ind = (industryName || "").toLowerCase();
  if (ind.includes("tài chính") || ind.includes("finance") || ind.includes("fin")) return "Tài chính";
  if (ind.includes("bán lẻ") || ind.includes("retail")) return "Bán lẻ";
  if (ind.includes("chuỗi cung ứng") || ind.includes("supply") || ind.includes("logistics")) {
    return "Chuỗi cung ứng";
  }
  const codeUpper = code.toUpperCase();
  if (codeUpper.startsWith("FIN") || codeUpper.includes("LOS") || codeUpper.includes("EKYC")) {
    return "Tài chính";
  }
  if (
    codeUpper.startsWith("RET") ||
    codeUpper.startsWith("OMNI") ||
    codeUpper.includes("PROMO") ||
    codeUpper.includes("OMS")
  ) {
    return "Bán lẻ";
  }
  return "Chuỗi cung ứng";
}

export function InstructorPage() {
  const { instructorTab, setInstructorTab, user } = useApp();
  const activeTab =
    instructorTab === "review"
      ? "cohorts"
      : VALID_TABS.includes(instructorTab as TabId)
        ? (instructorTab as TabId)
        : "overview";
  const setActiveTab = (tab: TabId) => {
    setInstructorTab(tab);
    navigateToPath(portalTabPath("instructor", tab));
  };

  useEffect(() => {
    const syncTabFromUrl = () => {
      const nextTab = getPortalTabFromLocation("instructor");
      if (VALID_TABS.includes(nextTab as TabId)) {
        setInstructorTab(nextTab);
      } else {
        setInstructorTab("overview");
      }
    };
    syncTabFromUrl();
    window.addEventListener("popstate", syncTabFromUrl);
    window.addEventListener("hashchange", syncTabFromUrl);
    window.addEventListener(NAVIGATE_EVENT, syncTabFromUrl);
    return () => {
      window.removeEventListener("popstate", syncTabFromUrl);
      window.removeEventListener("hashchange", syncTabFromUrl);
      window.removeEventListener(NAVIGATE_EVENT, syncTabFromUrl);
    };
  }, [setInstructorTab]);

  // Quản lý trạng thái dữ liệu tương tác
  const [scenarios, setScenarios] = useState<ScenarioVersion[]>([]);
  const [personas, setPersonas] = useState<StakeholderPersona[]>([]);
  const [knowledgeItems, setKnowledgeItems] = useState<AgentKnowledgeItem[]>([]);
  const [events, setEvents] = useState<ScenarioEventConfig[]>([]);
  const [cohorts, setCohorts] = useState<CohortItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);

  useEffect(() => {
    async function loadInstructorData() {
      try {
        const [cohortsRes, assignmentsRes, mineVersionsRes, libraryRes, appsRes] =
          await Promise.allSettled([
            cohortService.getCohorts(),
            assignmentService.getAssignments(),
            scenarioAuthoringService.listMyVersions(),
            catalogService.getScenarios(undefined, true),
            catalogService.getApplications(),
          ]);

        const industryNameByAppId = new Map<number, string>();
        if (appsRes.status === "fulfilled" && appsRes.value) {
          for (const app of appsRes.value) {
            if (app.industry?.name) {
              industryNameByAppId.set(app.id, app.industry.name);
            }
          }
        }

        if (cohortsRes.status === "fulfilled" && cohortsRes.value) {
          const mappedCohorts: CohortItem[] = cohortsRes.value.map((c) => ({
            id: `COH-${c.id}`,
            code: c.code,
            name: c.name,
            instructorName: user?.fullName || "Giảng viên phụ trách",
            studentsCount: c.activeMemberCount,
            pendingRequestCount: c.pendingRequestCount || 0,
            activeAssignmentsCount: c.assignmentCount,
            completionRate: 0,
            averageScore: 0,
            domain: "Đa lĩnh vực",
            status: c.status === "Active" || c.status === 1 ? ("active" as const) : ("archived" as const),
          }));
          setCohorts(mappedCohorts);
        }

        if (assignmentsRes.status === "fulfilled" && assignmentsRes.value) {
          const mappedAssignments: AssignmentItem[] = assignmentsRes.value.map((a) => ({
            id: `ASN-${a.id}`,
            title: a.title,
            cohortId: `COH-${a.cohortId ?? 1}`,
            cohortName: a.cohortName || "Chung",
            scenarioVersionId: `SCV-${a.scenarioVersionId}`,
            scenarioTitle: a.cohortName ? `${a.title} · ${a.cohortName}` : a.title,
            deadline: a.dueAt ? new Date(a.dueAt).toLocaleDateString("vi-VN") : "Chưa đặt hạn",
            attemptLimit: a.maxAttempts ?? 3,
            submissionsCount: 0,
            totalStudents: 0,
            status: a.status === "Active" || a.status === 1 ? ("active" as const) : ("closed" as const),
          }));
          setAssignments(mappedAssignments);
        }

        // Của tôi (mọi trạng thái) + Thư viện hệ thống (published IsFreeAccess).
        const mine =
          mineVersionsRes.status === "fulfilled" && mineVersionsRes.value
            ? mineVersionsRes.value
            : [];
        if (mineVersionsRes.status === "rejected") {
          console.warn("Could not load authored scenario versions:", mineVersionsRes.reason);
        }

        const loadedPersonas: StakeholderPersona[] = [];
        const loadedKnowledge: AgentKnowledgeItem[] = [];
        const loadedEvents: ScenarioEventConfig[] = [];

        const preferredMine = pickPreferredVersionsPerScenario(mine);
        const defResults = await Promise.allSettled(
          preferredMine.map((item) => scenarioAuthoringService.getDefinition(item.versionId))
        );

        const myScenarios: ScenarioVersion[] = preferredMine.map((item, idx) => {
          const defRes = defResults[idx];
          const def = defRes?.status === "fulfilled" ? defRes.value : null;
          const status = authoringStatus(item.status, item.status === "Published");

          const personaCodeByName = new Map<string, string>();
          if (def?.personas) {
            for (const [index, ag] of def.personas.entries()) {
              const pCode = `P${String(index + 1).padStart(2, "0")}`;
              personaCodeByName.set(ag.name, pCode);
              const concernsRaw = ag.businessConcerns || "";
              const stanceMarker = "Lập trường xung đột:";
              const stanceIdx = concernsRaw.indexOf(stanceMarker);
              const hiddenInformation =
                stanceIdx >= 0 ? concernsRaw.slice(0, stanceIdx).trim() : concernsRaw;
              const conflictingStance =
                stanceIdx >= 0
                  ? concernsRaw.slice(stanceIdx + stanceMarker.length).trim()
                  : "";
              loadedPersonas.push({
                id: `AG-${ag.id}`,
                code: pCode,
                scenarioId: item.code,
                name: ag.name,
                role: ag.stakeholderRole,
                department: ag.department || "",
                businessGoal: ag.goals || "",
                authority: ag.responsibilities || "",
                knowledgeBoundary: ag.painPoints || "",
                hiddenInformation,
                conflictingStance,
                communicationStyle: ag.communicationStyle || "",
                personality: ag.personality || "",
                status: "Đã kiểm thử đạt",
              });
            }
          }

          if (def?.knowledgeItems) {
            for (const ks of def.knowledgeItems) {
              const personaAccess = (ks.accessList || []).map((a) => ({
                personaCode: personaCodeByName.get(a.personaName) || a.personaName,
                accessType: knowledgeAccessTypeFromApi(a.accessType),
                isHidden: !!a.isHidden,
              }));
              loadedKnowledge.push({
                id: `KS-${ks.id}`,
                code: ks.code,
                scenarioId: item.code,
                title: ks.title,
                category:
                  ks.category === 1
                    ? "Thực tế quy trình"
                    : ks.category === 2
                      ? "Ràng buộc dữ liệu"
                      : ks.category === 4
                        ? "Kiến trúc hệ thống"
                        : "Quy tắc nghiệp vụ",
                content: normalizeMultilineText(ks.content),
                confidentiality: personaAccess.some((a) => a.isHidden) ? "Tuyệt mật" : "Nội bộ",
                knownByStakeholders: personaAccess.map((a) => a.personaCode),
                personaAccess,
              });
            }
          }

          if (def?.events) {
            for (const ev of def.events) {
              const afterMatch = (ev.triggerConditionJson || "").match(
                /"afterSprintNo"\s*:\s*(\d+)/
              );
              const afterSprintNo = afterMatch ? Number(afterMatch[1]) : undefined;
              const isAfterSprint =
                ev.triggerType === 4 ||
                String(ev.triggerType) === "AfterSprintEnds" ||
                afterSprintNo != null;
              loadedEvents.push({
                id: `EV-${ev.id}`,
                scenarioId: item.code,
                title: ev.title,
                triggerType: isAfterSprint
                  ? "after_sprint_ends"
                  : ev.triggerType === 1
                    ? "message_count"
                    : ev.triggerType === 2
                      ? "time_elapsed"
                      : "manual_instructor",
                afterSprintNo,
                triggerCondition: isAfterSprint
                  ? `Sau khi kết thúc Sprint ${afterSprintNo || 1}`
                  : "Theo cấu hình thời điểm",
                description: normalizeMultilineText(ev.description),
                impactedRequirements: [],
                injectedFact: normalizeMultilineText(ev.eventContent),
              });
            }
          }

          return {
            id: `SCV-${item.versionId}`,
            versionNumber: `v${item.versionNo}.0`,
            scenarioId: item.code,
            scenarioTitle: item.title,
            domain: resolveScenarioDomain(
              item.industryName || (item.applicationId ? industryNameByAppId.get(item.applicationId) : undefined),
              item.code
            ),
            status,
            reviewComment: item.reviewComment || def?.reviewComment || undefined,
            baselineProblem: def?.businessContext || item.businessContext || "",
            groundTruth: def?.businessProblem || item.businessProblem || "",
            isSystemLibrary: false,
            isFreeAccess: Boolean(def?.isFreeAccess),
            stakeholdersCount: def?.personas?.length ?? item.personaCount,
            eventsCount: def?.events?.length ?? item.eventCount,
            evidenceCount: def?.knowledgeItems?.length ?? item.knowledgeItemCount,
            rubricCriteriaCount: 5,
            updatedAt: item.submittedForReviewAt
              ? new Date(item.submittedForReviewAt).toLocaleDateString("vi-VN")
              : "Mới cập nhật",
          };
        });

        const mineCodes = new Set(myScenarios.map((s) => s.scenarioId.toUpperCase()));
        const libraryRaw =
          libraryRes.status === "fulfilled" && libraryRes.value ? libraryRes.value : [];
        const libraryScenarios: ScenarioVersion[] = libraryRaw
          .filter(
            (s) =>
              s.isFreeAccess &&
              s.hasPublishedVersion &&
              s.publishedVersionId &&
              !mineCodes.has(s.code.toUpperCase())
          )
          .map((s) => ({
            id: `SCV-${s.publishedVersionId}`,
            versionNumber: "v1.0",
            scenarioId: s.code,
            scenarioTitle: s.title,
            domain: resolveScenarioDomain(industryNameByAppId.get(s.applicationId), s.code),
            status: "Đã ban hành" as const,
            baselineProblem: s.description || "",
            groundTruth: "",
            isSystemLibrary: true,
            isFreeAccess: true,
            stakeholdersCount: 0,
            eventsCount: 0,
            evidenceCount: 0,
            rubricCriteriaCount: 5,
            updatedAt: "Thư viện hệ thống",
          }));

        setScenarios([...myScenarios, ...libraryScenarios]);
        setPersonas(loadedPersonas);
        setKnowledgeItems(loadedKnowledge);
        setEvents(loadedEvents);
      } catch (err) {
        console.warn("Could not load instructor data from APIs:", err);
      }
    }
    loadInstructorData();
  }, [user?.fullName]);

  // Xử lý thêm kịch bản mới
  const handleAddScenario = (newSc: ScenarioVersion) => {
    setScenarios((prev) => [newSc, ...prev]);
  };

  const handleUpdateScenario = (scenarioId: string, patch: Partial<ScenarioVersion>) => {
    setScenarios((prev) => upsertScenarioByCode(prev, scenarioId, patch));
  };

  const handleRemoveScenario = (scenarioId: string) => {
    setScenarios((prev) => prev.filter((s) => s.scenarioId !== scenarioId));
    setPersonas((prev) => prev.filter((p) => p.scenarioId !== scenarioId));
    setKnowledgeItems((prev) => prev.filter((k) => k.scenarioId !== scenarioId));
    setEvents((prev) => prev.filter((e) => e.scenarioId !== scenarioId));
  };

  const handleReplaceScenarioAssets = (
    scenarioId: string,
    next: {
      personas: StakeholderPersona[];
      knowledgeItems: AgentKnowledgeItem[];
      events: ScenarioEventConfig[];
    }
  ) => {
    setPersonas((prev) => [...prev.filter((p) => p.scenarioId !== scenarioId), ...next.personas]);
    setKnowledgeItems((prev) => [
      ...prev.filter((k) => k.scenarioId !== scenarioId),
      ...next.knowledgeItems,
    ]);
    setEvents((prev) => [...prev.filter((e) => e.scenarioId !== scenarioId), ...next.events]);
    setScenarios((prev) =>
      prev.map((s) =>
        s.scenarioId === scenarioId
          ? {
              ...s,
              stakeholdersCount: next.personas.length,
              evidenceCount: next.knowledgeItems.length,
              eventsCount: next.events.length,
            }
          : s
      )
    );
  };

  const handleSubmitForReview = (scenarioId: string) => {
    setScenarios((prev) =>
      prev.map((s) => (s.scenarioId === scenarioId ? { ...s, status: "Chờ duyệt" } : s))
    );
  };

  // Xử lý thêm nhân vật AI mới
  const handleAddPersona = (newP: StakeholderPersona) => {
    setPersonas((prev) => [...prev, newP]);
    setScenarios((prev) =>
      prev.map((s) =>
        s.scenarioId === newP.scenarioId
          ? { ...s, stakeholdersCount: s.stakeholdersCount + 1 }
          : s
      )
    );
  };

  const handleUpdatePersona = (updated: StakeholderPersona) => {
    setPersonas((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleAddKnowledge = (newK: AgentKnowledgeItem) => {
    setKnowledgeItems((prev) => [...prev, newK]);
  };

  const handleUpdateKnowledge = (updated: AgentKnowledgeItem) => {
    setKnowledgeItems((prev) => prev.map((k) => (k.id === updated.id ? updated : k)));
  };

  const handleAddEvent = (newEv: ScenarioEventConfig) => {
    setEvents((prev) => [...prev, newEv]);
    setScenarios((prev) =>
      prev.map((s) =>
        s.scenarioId === newEv.scenarioId ? { ...s, eventsCount: s.eventsCount + 1 } : s
      )
    );
  };

  const handleUpdateEvent = (updated: ScenarioEventConfig) => {
    setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
  };

  const handleAddAssignment = (newAssignment: AssignmentItem) => {
    setAssignments((prev) => [newAssignment, ...prev]);
  };

  const handleAddCohort = (newCohort: CohortItem) => {
    setCohorts((prev) => [...prev, newCohort]);
  };

  const tabHeaders: Record<
    TabId,
    { title: string; description?: string; actions?: ReactNode }
  > = {
    overview: {
      title: "Tổng quan",
      description: "Điều hành lớp, kịch bản mô phỏng và hàng đợi chấm.",
      actions: (
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => setActiveTab("authoring")}
            className="gap-1.5 border-navy/20 bg-white text-xs font-semibold text-navy"
          >
            <Plus size={15} /> Kịch bản mô phỏng
          </Button>
          <Button onClick={() => setActiveTab("cohorts")} className="gap-1.5 text-xs font-semibold text-white">
            <Users size={15} /> Giao bài
          </Button>
        </div>
      ),
    },
    authoring: {
      title: "Kịch bản mô phỏng",
      description: "Danh sách kịch bản và tạo kịch bản mới.",
      actions: (
        <Button onClick={() => setActiveTab("cohorts")} className="gap-1.5 text-xs font-semibold">
          <Users size={15} /> Giao bài
        </Button>
      ),
    },
    cohorts: {
      title: "Lớp học",
      description: "Quản lý lớp và giao bài tập.",
    },
    analytics: {
      title: "Bảng điểm",
      description: "Thống kê năng lực theo lớp.",
    },
  };

  const currentHeader = tabHeaders[activeTab];

  const hidePageHeader = activeTab === "cohorts";

  return (
    <>
      {hidePageHeader ? null : (
        <PageHeader
          eyebrow="Giảng viên"
          title={currentHeader.title}
          description={currentHeader.description}
          actions={currentHeader.actions}
        />
      )}

      {activeTab === "overview" && (
        <OverviewTab
          scenarios={scenarios}
          cohorts={cohorts}
          assignments={assignments}
          onSelectTab={(tabId) => setActiveTab(tabId as TabId)}
        />
      )}

      {activeTab === "authoring" && (
        <AuthoringTab
          scenarios={scenarios}
          personas={personas}
          knowledgeItems={knowledgeItems}
          events={events}
          onAddScenario={handleAddScenario}
          onAddPersona={handleAddPersona}
          onUpdatePersona={handleUpdatePersona}
          onAddKnowledge={handleAddKnowledge}
          onUpdateKnowledge={handleUpdateKnowledge}
          onAddEvent={handleAddEvent}
          onUpdateEvent={handleUpdateEvent}
          onUpdateScenario={handleUpdateScenario}
          onRemoveScenario={handleRemoveScenario}
          onReplaceScenarioAssets={handleReplaceScenarioAssets}
          onSubmitForReview={handleSubmitForReview}
        />
      )}

      {activeTab === "cohorts" && (
        <CohortAssignmentTab
          cohorts={cohorts}
          assignments={assignments}
          scenarios={scenarios}
          onAddAssignment={handleAddAssignment}
          onAddCohort={handleAddCohort}
        />
      )}

      {activeTab === "analytics" && <CompetencyAnalyticsTab />}
    </>
  );
}
