import { useEffect, useState } from "react";
import {
  scenarioAuthoringService,
  type ScenarioReviewQueueItemDto,
} from "../../../services/scenarioAuthoringService";
import { AuthoringTab } from "../../instructor/components/AuthoringTab";
import {
  type AgentKnowledgeItem,
  type ScenarioEventConfig,
  type ScenarioVersion,
  type StakeholderPersona,
  pickPreferredVersionsPerScenario,
  upsertScenarioByCode,
} from "../../instructor/instructorData";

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

/**
 * Admin soạn kịch bản toàn hệ thống (reuse AuthoringTab của Instructor).
 * Sau Expert duyệt → publish vào Scenario Library (backend gắn IsFreeAccess).
 */
function mapListItem(item: ScenarioReviewQueueItemDto): ScenarioVersion {
  return {
    id: `SCV-${item.versionId}`,
    versionNumber: `v${item.versionNo}.0`,
    scenarioId: item.code,
    scenarioTitle: item.title,
    domain: resolveScenarioDomain(item.industryName, item.code),
    status: authoringStatus(item.status, item.status === "Published"),
    reviewComment: item.reviewComment || undefined,
    baselineProblem: item.businessContext || "",
    groundTruth: item.businessProblem || "",
    summary: item.summary || undefined,
    businessContext: item.businessContext,
    businessProblem: item.businessProblem,
    businessObjectives: item.businessObjectives,
    baRole: item.baRole,
    assignment: item.assignment,
    inScope: item.inScope || undefined,
    outOfScope: item.outOfScope || undefined,
    knownConstraints: item.knownConstraints || undefined,
    stakeholdersCount: item.personaCount,
    eventsCount: item.eventCount,
    evidenceCount: item.knowledgeItemCount,
    rubricCriteriaCount: 5,
    updatedAt: item.submittedForReviewAt
      ? new Date(item.submittedForReviewAt).toLocaleDateString("vi-VN")
      : "Mới cập nhật",
  };
}

export function AdminAuthoringTab() {
  const [scenarios, setScenarios] = useState<ScenarioVersion[]>([]);
  const [personas, setPersonas] = useState<StakeholderPersona[]>([]);
  const [knowledgeItems, setKnowledgeItems] = useState<AgentKnowledgeItem[]>([]);
  const [events, setEvents] = useState<ScenarioEventConfig[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadMine() {
      setLoadError(null);
      setListLoading(true);
      try {
        const mine = await scenarioAuthoringService.listMyVersions();
        if (cancelled) return;

        // Chi tiết (persona, knowledge, event) tải khi mở từng kịch bản.
        setScenarios(pickPreferredVersionsPerScenario(mine).map(mapListItem));
        setPersonas([]);
        setKnowledgeItems([]);
        setEvents([]);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Không tải được kịch bản Admin.";
        setLoadError(message);
      } finally {
        if (!cancelled) setListLoading(false);
      }
    }

    void loadMine();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAddScenario = (newSc: ScenarioVersion) => {
    setScenarios((prev) => [newSc, ...prev]);
  };

  const handleUpdateScenario = (scenarioId: string, patch: Partial<ScenarioVersion>) => {
    setScenarios((prev) => upsertScenarioByCode(prev, scenarioId, patch));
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

  const handleRemoveScenario = (scenarioId: string) => {
    setScenarios((prev) => prev.filter((s) => s.scenarioId !== scenarioId));
    setPersonas((prev) => prev.filter((p) => p.scenarioId !== scenarioId));
    setKnowledgeItems((prev) => prev.filter((k) => k.scenarioId !== scenarioId));
    setEvents((prev) => prev.filter((e) => e.scenarioId !== scenarioId));
  };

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

  return (
    <div className="space-y-4">
      {loadError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {loadError}
        </div>
      )}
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
        listMode="admin"
        listLoading={listLoading}
      />
    </div>
  );
}
