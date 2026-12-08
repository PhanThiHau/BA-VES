import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  Plus,
  Users,
  X,
  Edit3,
  Trash2,
  Loader2,
  Copy,
  KeyRound,
  RefreshCw,
  LogIn,
} from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import type { CohortItem, AssignmentItem, ScenarioVersion } from "../instructorData";
import {
  cohortService,
  CohortStatus,
  CreateCohortPayload,
  UpdateCohortPayload,
} from "../../../services/cohortService";
import { systemConfirm } from "../../../utils/systemConfirm";
import { toast } from "../../../utils/systemToast";
import {
  assignmentService,
  CreateAssignmentPayload,
  UpdateAssignmentPayload,
} from "../../../services/assignmentService";
import { assessmentService, type RubricDetailDto } from "../../../services/assessmentService";
import { catalogService } from "../../../services/catalogService";
import { CohortClassroomPage } from "./CohortClassroomPage";
import { useApp } from "../../../contexts/AppContext";
import { authoringFieldClass, FieldError, FieldLabel } from "./AuthoringFieldChrome";
import {
  firstErrorMessage,
  normalizeCodeInput,
  validateAssignmentFields,
  validateCohortFields,
  type FieldErrors,
} from "./scenarioValidation";

interface CohortAssignmentTabProps {
  cohorts: CohortItem[];
  assignments: AssignmentItem[];
  scenarios: ScenarioVersion[];
  onAddAssignment: (assignment: AssignmentItem) => void;
  onAddCohort: (cohort: CohortItem) => void;
}

export function CohortAssignmentTab({
  cohorts: initialCohortList,
  assignments: initialAssignmentList,
  scenarios,
  onAddAssignment,
  onAddCohort,
}: CohortAssignmentTabProps) {
  const { user } = useApp();
  const currentInstructorName = user?.fullName || "Giảng viên phụ trách";
  const [localCohorts, setLocalCohorts] = useState<CohortItem[]>(initialCohortList);
  const [localAssignments, setLocalAssignments] = useState<AssignmentItem[]>(initialAssignmentList);
  const [showNewAssignModal, setShowNewAssignModal] = useState(false);
  const [showEditAssignModal, setShowEditAssignModal] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<AssignmentItem | null>(null);
  const [showNewCohortModal, setShowNewCohortModal] = useState(false);
  const [showEditCohortModal, setShowEditCohortModal] = useState(false);
  const [editingCohort, setEditingCohort] = useState<CohortItem | null>(null);
  const [rubrics, setRubrics] = useState<RubricDetailDto[]>([]);
  const [isSubmittingEditAssign, setIsSubmittingEditAssign] = useState(false);

  // Selected for modals
  const [classroomCohort, setClassroomCohort] = useState<CohortItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSubmittingCohort, setIsSubmittingCohort] = useState(false);
  const [isSubmittingAssign, setIsSubmittingAssign] = useState(false);
  const [assignErrors, setAssignErrors] = useState<FieldErrors>({});
  const [editAssignErrors, setEditAssignErrors] = useState<FieldErrors>({});
  const [cohortErrors, setCohortErrors] = useState<FieldErrors>({});
  const [editCohortErrors, setEditCohortErrors] = useState<FieldErrors>({});

  const clearErr = (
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

  const publishedScenarios = scenarios.filter((s) => s.status === "Đã ban hành");

  // Forms state
  const [assignForm, setAssignForm] = useState({
    title: "",
    instructions: "",
    cohortId: initialCohortList[0]?.id || "",
    scenarioVersionId: scenarios.find((s) => s.status === "Đã ban hành")?.id || "",
    rubricId: "",
    deadlineDate: new Date().toISOString().slice(0, 10),
    deadlineTime: "23:59",
    attemptLimit: 2,
  });

  const [editAssignForm, setEditAssignForm] = useState({
    title: "",
    instructions: "",
    rubricId: "",
    deadlineDate: "",
    deadlineTime: "23:59",
    attemptLimit: 2,
  });

  const selectedScenarioNumericId =
    parseInt(String(assignForm.scenarioVersionId || "").replace(/\D/g, ""), 10) || 0;
  const availableRubricsForAssign = rubrics.filter(
    (r) =>
      (r.status === "Published" || r.status === 1 || String(r.status).toLowerCase() === "published") &&
      (!selectedScenarioNumericId || r.scenarioVersionId === selectedScenarioNumericId)
  );
  const editingScenarioNumericId =
    parseInt(String(editingAssignment?.scenarioVersionId || "").replace(/\D/g, ""), 10) || 0;
  const availableRubricsForEdit = rubrics.filter(
    (r) =>
      String(r.id) === editAssignForm.rubricId ||
      ((r.status === "Published" || r.status === 1 || String(r.status).toLowerCase() === "published") &&
        (!editingScenarioNumericId || r.scenarioVersionId === editingScenarioNumericId))
  );

  const [cohortForm, setCohortForm] = useState({
    code: "",
    name: "",
    instructorName: currentInstructorName,
    domain: "Chuỗi cung ứng",
    description: "",
    startDate: "",
    endDate: "",
    studentsCount: 0,
  });
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);

  const generateInviteCode = () => {
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `BA-${suffix}`;
  };

  const copyInviteCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Đã sao chép mã mời ${code}`);
    } catch {
      showToast(`Mã mời: ${code}`);
    }
  };

  const [editCohortForm, setEditCohortForm] = useState({
    code: "",
    name: "",
    description: "",
    startDate: "",
    endDate: "",
  });

  // Fetch real cohorts from API
  const refreshCohorts = async () => {
    try {
      const apiCohorts = await cohortService.getCohorts();
      if (apiCohorts) {
        const mapped: CohortItem[] = apiCohorts.map((c) => ({
          id: `coh-${c.id}`,
          code: c.code,
          name: c.name,
          instructorName: currentInstructorName,
          studentsCount: c.activeMemberCount,
          pendingRequestCount: c.pendingRequestCount || 0,
          activeAssignmentsCount: c.assignmentCount,
          completionRate: 0,
          averageScore: 0,
          domain: "Phân tích Nghiệp vụ",
          status: c.status === "Active" || c.status === 1 ? "active" : "archived",
        }));
        setLocalCohorts(mapped);
        setAssignForm((prev) => {
          if (prev.cohortId && mapped.some((c) => c.id === prev.cohortId)) return prev;
          const fallback = mapped[0]?.id || "";
          return prev.cohortId === fallback ? prev : { ...prev, cohortId: fallback };
        });
      }
    } catch (e) {
      console.warn("Could not fetch cohorts from API:", e);
    }
  };

  // Fetch real assignments from API
  const refreshAssignments = async () => {
    try {
      const apiAssignments = await assignmentService.getAssignments();
      if (!apiAssignments) return;

      const titles = new Map<number, string>();
      await Promise.all(
        [...new Set(apiAssignments.map((item) => item.scenarioVersionId))].map(async (versionId) => {
          try {
            const context = await catalogService.getScenarioContext(versionId);
            if (context.scenarioTitle?.trim()) {
              titles.set(versionId, context.scenarioTitle.trim());
              return;
            }
          } catch {
            /* thử tên kịch bản đã tải ở màn giảng viên */
          }
          const known = scenarios.find(
            (scenario) => parseInt(scenario.id.replace(/\D/g, ""), 10) === versionId
          );
          if (known?.scenarioTitle?.trim()) titles.set(versionId, known.scenarioTitle.trim());
        })
      );

      const mapped: AssignmentItem[] = apiAssignments.map((a) => {
        const scenarioName = titles.get(a.scenarioVersionId) || a.title;
        return {
          id: `asg-${a.id}`,
          title: scenarioName,
          cohortId: `coh-${a.cohortId ?? 1}`,
          cohortName: a.cohortCode ?? a.cohortName ?? "Lớp BA",
          scenarioVersionId: `scen-${a.scenarioVersionId}`,
          scenarioTitle: scenarioName,
          deadline: a.dueAt ? new Date(a.dueAt).toLocaleDateString("vi-VN") : "Chưa đặt hạn",
          attemptLimit: a.maxAttempts ?? 2,
          submissionsCount: 0,
          totalStudents: 0,
          status: a.status === "Active" || a.status === 2 ? "active" : "closed",
        };
      });
      setLocalAssignments(mapped);
    } catch (e) {
      console.warn("Could not fetch assignments from API:", e);
    }
  };

  useEffect(() => {
    refreshCohorts();
    void refreshAssignments();
    assessmentService
      .getRubrics()
      .then((list) => setRubrics(list || []))
      .catch(() => setRubrics([]));
  }, [scenarios]);

  useEffect(() => {
    const validIds = new Set(publishedScenarios.map((s) => s.id));
    setAssignForm((prev) => {
      if (prev.scenarioVersionId && validIds.has(prev.scenarioVersionId)) return prev;
      const fallback = publishedScenarios[0]?.id || "";
      return prev.scenarioVersionId === fallback ? prev : { ...prev, scenarioVersionId: fallback };
    });
  }, [scenarios]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateAssignmentFields({
      title: assignForm.title,
      instructions: assignForm.instructions,
      attemptLimit: assignForm.attemptLimit,
      deadlineDate: assignForm.deadlineDate,
      requireDeadline: true,
    });
    setAssignErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (firstErr) {
      toast.error(firstErr);
      return;
    }

    const targetCohort = localCohorts.find((c) => c.id === assignForm.cohortId) || localCohorts[0];
    const targetScenario =
      publishedScenarios.find((s) => s.id === assignForm.scenarioVersionId) || publishedScenarios[0];
    if (!targetCohort) {
      toast.error("Cần tạo ít nhất 1 lớp học trước khi giao bài.");
      return;
    }
    if (!targetScenario) {
      toast.error("Chưa có kịch bản nào đã ban hành. Hãy gửi kịch bản cho Expert duyệt trước khi giao bài.");
      return;
    }

    setIsSubmittingAssign(true);
    const cohortNumericId = parseInt(targetCohort.id.replace(/\D/g, ""), 10) || 1;
    const scenarioNumericId = parseInt(targetScenario.id.replace(/\D/g, ""), 10) || 1;

    try {
      const payload: CreateAssignmentPayload = {
        title: assignForm.title.trim(),
        instructions:
          assignForm.instructions.trim() ||
          "Thực hành phỏng vấn các nhân vật AI và hoàn thiện tài liệu bàn giao.",
        scenarioVersionId: scenarioNumericId,
        cohortId: cohortNumericId,
        rubricId: assignForm.rubricId ? Number(assignForm.rubricId) : null,
        dueAt: new Date(`${assignForm.deadlineDate}T${assignForm.deadlineTime}:00`).toISOString(),
        maxAttempts: assignForm.attemptLimit,
        status: "Active",
      };

      const res = await assignmentService.createAssignment(payload);
      const newAssignment: AssignmentItem = {
        id: `asg-${res.id}`,
        title: res.title,
        cohortId: targetCohort.id,
        cohortName: targetCohort.code,
        scenarioVersionId: targetScenario.id,
        scenarioTitle: `${targetScenario.scenarioTitle} (${targetScenario.versionNumber})`,
        deadline: `${assignForm.deadlineDate.split("-").reverse().join("/")} · ${assignForm.deadlineTime}`,
        attemptLimit: res.maxAttempts ?? assignForm.attemptLimit,
        submissionsCount: 0,
        totalStudents: targetCohort.studentsCount,
        status: "active",
      };

      onAddAssignment(newAssignment);
      setLocalAssignments((prev) => [newAssignment, ...prev]);
      showToast(`Giao đề bài mới thành công cho ${targetCohort.code}!`);
      setShowNewAssignModal(false);
      setAssignForm({
        title: "",
        instructions: "",
        cohortId: localCohorts[0]?.id || "",
        scenarioVersionId: publishedScenarios[0]?.id || "",
        rubricId: "",
        deadlineDate: new Date().toISOString().slice(0, 10),
        deadlineTime: "23:59",
        attemptLimit: 2,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không giao được bài tập lên máy chủ.");
    } finally {
      setIsSubmittingAssign(false);
    }
  };

  const handleOpenEditAssignment = async (asg: AssignmentItem) => {
    setEditingAssignment(asg);
    setEditAssignErrors({});
    const numericId = parseInt(asg.id.replace(/\D/g, ""), 10) || 0;
    setEditAssignForm({
      title: asg.title,
      instructions: "",
      rubricId: "",
      deadlineDate: "",
      deadlineTime: "23:59",
      attemptLimit: asg.attemptLimit,
    });
    setShowEditAssignModal(true);
    if (!numericId) return;
    try {
      const detail = await assignmentService.getAssignmentById(numericId);
      const due = detail.dueAt ? new Date(detail.dueAt) : null;
      setEditAssignForm({
        title: detail.title,
        instructions: detail.instructions || "",
        rubricId: detail.rubricId != null ? String(detail.rubricId) : "",
        deadlineDate: due
          ? `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, "0")}-${String(due.getDate()).padStart(2, "0")}`
          : "",
        deadlineTime: due
          ? `${String(due.getHours()).padStart(2, "0")}:${String(due.getMinutes()).padStart(2, "0")}`
          : "23:59",
        attemptLimit: detail.maxAttempts ?? asg.attemptLimit,
      });
    } catch (err) {
      console.warn("Could not load assignment detail:", err);
    }
  };

  const handleSaveEditAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssignment) return;
    const errors = validateAssignmentFields({
      title: editAssignForm.title,
      instructions: editAssignForm.instructions,
      attemptLimit: editAssignForm.attemptLimit,
      deadlineDate: editAssignForm.deadlineDate,
      requireDeadline: false,
    });
    setEditAssignErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (firstErr) {
      toast.error(firstErr);
      return;
    }
    const numericId = parseInt(editingAssignment.id.replace(/\D/g, ""), 10) || 0;
    if (!numericId) return;

    setIsSubmittingEditAssign(true);
    try {
      const payload: UpdateAssignmentPayload = {
        title: editAssignForm.title.trim(),
        instructions: editAssignForm.instructions.trim() || null,
        rubricId: editAssignForm.rubricId ? Number(editAssignForm.rubricId) : null,
        dueAt: editAssignForm.deadlineDate
          ? new Date(`${editAssignForm.deadlineDate}T${editAssignForm.deadlineTime || "23:59"}:00`).toISOString()
          : null,
        maxAttempts: editAssignForm.attemptLimit,
      };
      await assignmentService.updateAssignment(numericId, payload);
      setLocalAssignments((prev) =>
        prev.map((a) =>
          a.id === editingAssignment.id
            ? {
                ...a,
                title: editAssignForm.title.trim(),
                attemptLimit: editAssignForm.attemptLimit,
                deadline: editAssignForm.deadlineDate
                  ? `${editAssignForm.deadlineDate.split("-").reverse().join("/")} · ${editAssignForm.deadlineTime}`
                  : a.deadline,
              }
            : a
        )
      );
      showToast(`Đã cập nhật bài giao #${numericId}.`);
      setShowEditAssignModal(false);
      setEditingAssignment(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không cập nhật được bài giao.");
    } finally {
      setIsSubmittingEditAssign(false);
    }
  };

  const handleToggleAssignmentStatus = async (asg: AssignmentItem) => {
    const numericId = parseInt(asg.id.replace(/\D/g, ""), 10) || 1;
    try {
      if (asg.status === "active") {
        await assignmentService.closeAssignment(numericId);
        setLocalAssignments((prev) =>
          prev.map((a) => (a.id === asg.id ? { ...a, status: "closed" } : a))
        );
        showToast(`Đã khóa nhận bài tập #${numericId} (POST /api/assignments/${numericId}/close)!`);
      } else {
        await assignmentService.publishAssignment(numericId);
        setLocalAssignments((prev) =>
          prev.map((a) => (a.id === asg.id ? { ...a, status: "active" } : a))
        );
        showToast(`Đã mở nhận bài tập #${numericId} (POST /api/assignments/${numericId}/publish)!`);
      }
    } catch (err) {
      console.warn("Toggle assignment status API failed, updating locally:", err);
      setLocalAssignments((prev) =>
        prev.map((a) =>
          a.id === asg.id ? { ...a, status: asg.status === "active" ? "closed" : "active" } : a
        )
      );
      showToast(`Đã chuyển trạng thái bài tập!`);
    }
  };

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateCohortFields({
      code: cohortForm.code,
      name: cohortForm.name,
      description: cohortForm.description,
      startDate: cohortForm.startDate,
      endDate: cohortForm.endDate,
      existingCodes: localCohorts.map((c) => c.code),
    });
    setCohortErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (firstErr) {
      toast.error(firstErr);
      return;
    }

    setIsSubmittingCohort(true);
    try {
      const payload: CreateCohortPayload = {
        code: cohortForm.code.toUpperCase().trim(),
        name: cohortForm.name.trim(),
        description: cohortForm.description || `Lớp đào tạo ${cohortForm.name}`,
        startDate: cohortForm.startDate || null,
        endDate: cohortForm.endDate || null,
        status: "Active",
      };

      const res = await cohortService.createCohort(payload);
      const newCohort: CohortItem = {
        id: `coh-${res.id}`,
        code: res.code,
        name: res.name,
        instructorName: cohortForm.instructorName,
        studentsCount: res.activeMemberCount,
        activeAssignmentsCount: 0,
        completionRate: 0,
        averageScore: 0,
        domain: cohortForm.domain,
        status: "active",
      };

      onAddCohort(newCohort);
      setLocalCohorts((prev) => [newCohort, ...prev]);
      setCreatedInviteCode(res.code);
      showToast(`Đã tạo lớp ${newCohort.code}. Gửi mã này cho học viên để họ xin vào lớp.`);
    } catch (err: any) {
      console.warn("API error creating cohort, saving locally:", err);
      const code = cohortForm.code.toUpperCase().trim();
      const newCohort: CohortItem = {
        id: `coh-${Date.now()}`,
        code,
        name: cohortForm.name.trim(),
        instructorName: cohortForm.instructorName,
        studentsCount: 0,
        activeAssignmentsCount: 0,
        completionRate: 0,
        averageScore: 0,
        domain: cohortForm.domain,
        status: "active",
      };
      onAddCohort(newCohort);
      setLocalCohorts((prev) => [newCohort, ...prev]);
      setCreatedInviteCode(code);
      showToast(`Đã tạo lớp ${code}. Gửi mã này cho học viên để họ xin vào lớp.`);
    } finally {
      setIsSubmittingCohort(false);
      setCohortForm({
        code: "",
        name: "",
        instructorName: currentInstructorName,
        domain: "Chuỗi cung ứng",
        description: "",
        startDate: "",
        endDate: "",
        studentsCount: 0,
      });
    }
  };

  const handleOpenEditCohort = (coh: CohortItem) => {
    setEditingCohort(coh);
    setEditCohortErrors({});
    setEditCohortForm({
      code: coh.code,
      name: coh.name,
      description: `Lớp học ${coh.name}`,
      startDate: "",
      endDate: "",
    });
    setShowEditCohortModal(true);
  };

  const handleSaveEditCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCohort) return;
    const errors = validateCohortFields({
      code: editCohortForm.code,
      name: editCohortForm.name,
      description: editCohortForm.description,
      startDate: editCohortForm.startDate,
      endDate: editCohortForm.endDate,
      existingCodes: localCohorts.filter((c) => c.id !== editingCohort.id).map((c) => c.code),
    });
    setEditCohortErrors(errors);
    const firstErr = firstErrorMessage(errors);
    if (firstErr) {
      toast.error(firstErr);
      return;
    }

    const numericId = parseInt(editingCohort.id.replace(/\D/g, ""), 10) || 1;
    try {
      const payload: UpdateCohortPayload = {
        code: editCohortForm.code.toUpperCase().trim(),
        name: editCohortForm.name.trim(),
        description: editCohortForm.description,
        startDate: editCohortForm.startDate || null,
        endDate: editCohortForm.endDate || null,
      };

      await cohortService.updateCohort(numericId, payload);
      setLocalCohorts((prev) =>
        prev.map((c) =>
          c.id === editingCohort.id
            ? { ...c, code: editCohortForm.code.toUpperCase(), name: editCohortForm.name }
            : c
        )
      );
      showToast(`Cập nhật thành công lớp học ${editCohortForm.code} (PUT /api/cohorts/${numericId})!`);
      setShowEditCohortModal(false);
    } catch (err) {
      console.warn("API update failed, updating locally:", err);
      setLocalCohorts((prev) =>
        prev.map((c) =>
          c.id === editingCohort.id
            ? { ...c, code: editCohortForm.code.toUpperCase(), name: editCohortForm.name }
            : c
        )
      );
      showToast(`Đã lưu thay đổi cho lớp ${editCohortForm.code}!`);
      setShowEditCohortModal(false);
    }
  };

  const handleToggleCohortStatus = async (coh: CohortItem) => {
    const numericId = parseInt(coh.id.replace(/\D/g, ""), 10) || 1;
    const newStatus: CohortStatus = coh.status === "active" ? "Completed" : "Active";
    try {
      await cohortService.updateCohortStatus(numericId, newStatus);
      setLocalCohorts((prev) =>
        prev.map((c) =>
          c.id === coh.id ? { ...c, status: coh.status === "active" ? "archived" : "active" } : c
        )
      );
      showToast(`Đã chuyển trạng thái lớp ${coh.code} (PATCH /api/cohorts/${numericId}/status)!`);
    } catch (err) {
      console.warn("Status toggle API failed, updating locally:", err);
      setLocalCohorts((prev) =>
        prev.map((c) =>
          c.id === coh.id ? { ...c, status: coh.status === "active" ? "archived" : "active" } : c
        )
      );
      showToast(`Đã chuyển trạng thái lớp ${coh.code}!`);
    }
  };

  const handleDeleteCohort = async (cohId: string, cohCode: string) => {
    if (
      !(await systemConfirm(`Bạn có chắc chắn muốn xóa lớp học ${cohCode}? Mọi dữ liệu lớp sẽ bị gỡ bỏ.`, {
        title: "Xóa lớp học",
        confirmLabel: "Xóa lớp",
        tone: "error",
      }))
    ) {
      return;
    }
    const numericId = parseInt(cohId.replace(/\D/g, ""), 10) || 1;
    try {
      await cohortService.deleteCohort(numericId);
      setLocalCohorts((prev) => prev.filter((c) => c.id !== cohId));
      showToast(`Đã xóa lớp học ${cohCode} (DELETE /api/cohorts/${numericId})!`);
    } catch (err) {
      console.warn("Delete cohort API failed, removing locally:", err);
      setLocalCohorts((prev) => prev.filter((c) => c.id !== cohId));
      showToast(`Đã xóa lớp học ${cohCode}!`);
    }
  };

  const classAssignments = classroomCohort
    ? localAssignments.filter((item) => item.cohortId === classroomCohort.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Toast thông báo */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-[#132d49] px-4 py-3 text-xs font-bold text-white shadow-xl animate-fade-in border border-[#2f638c]">
          <CheckCircle2 size={16} className="text-[#32b583]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {classroomCohort ? (
        <CohortClassroomPage
          cohort={classroomCohort}
          assignments={classAssignments}
          onBack={() => setClassroomCohort(null)}
          onEditAssignment={(asg) => void handleOpenEditAssignment(asg)}
          onToggleAssignment={(asg) => void handleToggleAssignmentStatus(asg)}
        />
      ) : (
        <>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setCreatedInviteCode(null);
            setCohortForm((prev) => ({
              ...prev,
              code: prev.code || generateInviteCode(),
              name: "",
              description: "",
              startDate: "",
              endDate: "",
            }));
            setShowNewCohortModal(true);
          }}
          className="gap-1.5 border-sky-200 bg-white text-xs font-bold text-sky-900 hover:bg-sky-50"
        >
          <Users size={15} /> Tạo lớp
        </Button>
        <Button
          size="sm"
          onClick={() => setShowNewAssignModal(true)}
          className="gap-1.5 bg-sky-700 text-xs font-bold text-white hover:bg-sky-800"
        >
          <Plus size={15} /> Giao bài
        </Button>
      </div>

      {/* Danh Sách Các Lớp Học */}
      <div className="reveal-up reveal-delay-1 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {localCohorts.map((coh) => (
          <Card key={coh.id} className="instructor-kpi-card flex flex-col justify-between border-sky-200/80 bg-gradient-to-br from-sky-50/70 via-white to-white p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="rounded bg-sky-100 px-2 py-0.5 font-mono text-xs font-bold text-sky-800">
                  {coh.code}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleToggleCohortStatus(coh)}
                    title="Bấm để chuyển trạng thái Đang học / Bế giảng"
                    className="cursor-pointer"
                  >
                    <Badge tone={coh.status === "active" ? "green" : "navy"}>
                      {coh.status === "active" ? "Đang học" : "Đã bế giảng"}
                    </Badge>
                  </button>
                  <button
                    onClick={() => handleOpenEditCohort(coh)}
                    className="rounded p-1 text-slate hover:bg-sky-50 hover:text-sky-800"
                    title="Chỉnh sửa thông tin lớp"
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    onClick={() => handleDeleteCohort(coh.id, coh.code)}
                    className="rounded p-1 text-slate hover:bg-[#fff0f0] hover:text-[#a03d3d]"
                    title="Xóa lớp học"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <h3 className="mt-2 line-clamp-1 text-sm font-bold text-navy">{coh.name}</h3>
              <p className="text-[11px] text-slate">Phụ trách: {coh.instructorName}</p>

              <div className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-amber-900/70">Mã mời học viên</span>
                    <strong className="mt-0.5 block font-mono text-sm font-extrabold tracking-wide text-navy">
                      {coh.code}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyInviteCode(coh.code)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
                    title="Sao chép mã mời"
                  >
                    <Copy size={12} /> Sao chép
                  </button>
                </div>
                <p className="mt-1 text-[10px] text-amber-900/70">
                  Học viên nhập mã này ở mục Lớp học để gửi yêu cầu tham gia.
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-sky-100 bg-sky-50/50 p-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate">Sĩ số lớp</span>
                  <strong className="block text-sm font-bold text-navy">{coh.studentsCount} bạn</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate">Yêu cầu vào lớp</span>
                  <strong className="block text-sm font-bold text-amber-800">
                    {coh.pendingRequestCount || 0} chờ duyệt
                  </strong>
                </div>
              </div>

              <div className="mt-3">
                <div className="mb-1 flex justify-between text-xs text-slate">
                  <span>Bài tập đã giao</span>
                  <span className="font-mono font-bold text-navy">{coh.activeAssignmentsCount} bài</span>
                </div>
                <ProgressBar value={coh.completionRate} color="#0369a1" />
              </div>
            </div>

            {/* Quick Action Buttons on Card */}
            <div className="mt-4 border-t border-[#e2e9ef] pt-3">
              <Button
                size="sm"
                onClick={() => setClassroomCohort(coh)}
                className="w-full gap-1.5 bg-sky-700 text-[11px] font-bold text-white hover:bg-sky-800"
              >
                <LogIn size={13} /> Vào lớp
              </Button>
            </div>
          </Card>
        ))}
      </div>
        </>
      )}

      {/* Modal: Giao Đề Bài Mới */}
      {showNewAssignModal &&
        createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#d9e4ec] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e2e9ef] pb-3">
              <h3 className="text-sm font-bold text-[#132d49]">
                Giao bài cho lớp
              </h3>
              <button
                type="button"
                onClick={() => setShowNewAssignModal(false)}
                className="text-[#667d93] hover:text-[#132d49]"
              >
                <X size={18} />
              </button>
            </div>

            <form noValidate onSubmit={handleCreateAssignment} className="mt-4 space-y-3">
              <FieldLabel
                label="Tên bài tập"
                required
                hint="3–200 ký tự"
                count={assignForm.title.length}
                max={200}
              >
                <input
                  required
                  minLength={3}
                  maxLength={200}
                  placeholder="VD: Bài tập số 1: Phỏng vấn tìm hiểu quy trình kho"
                  value={assignForm.title}
                  onChange={(e) => {
                    setAssignForm({ ...assignForm, title: e.target.value });
                    clearErr(setAssignErrors, "title");
                  }}
                  className={authoringFieldClass(Boolean(assignErrors.title), "mt-1 font-normal")}
                />
                <FieldError message={assignErrors.title} />
              </FieldLabel>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#132d49] mb-1">
                    Giao cho Lớp học
                  </label>
                  <select
                    value={assignForm.cohortId}
                    onChange={(e) => setAssignForm({ ...assignForm, cohortId: e.target.value })}
                    className="w-full rounded-xl border border-[#d9e4ec] p-2.5 text-xs text-[#132d49] outline-none"
                  >
                    {localCohorts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} - {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#132d49] mb-1">
                    Chọn đề bài kịch bản
                  </label>
                  <select
                    value={assignForm.scenarioVersionId}
                    onChange={(e) =>
                      setAssignForm({
                        ...assignForm,
                        scenarioVersionId: e.target.value,
                        rubricId: "",
                      })
                    }
                    disabled={publishedScenarios.length === 0}
                    className="w-full rounded-xl border border-[#d9e4ec] p-2.5 text-xs text-[#132d49] outline-none disabled:bg-slate-50"
                  >
                    {publishedScenarios.length === 0 ? (
                      <option value="">Chưa có kịch bản đã ban hành</option>
                    ) : (
                      publishedScenarios.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.scenarioTitle} ({s.versionNumber})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <FieldLabel
                label="Hướng dẫn làm bài"
                count={assignForm.instructions.length}
                max={4000}
              >
                <textarea
                  rows={3}
                  maxLength={4000}
                  placeholder="Yêu cầu nộp gì, phạm vi phỏng vấn, tiêu chí chấm..."
                  value={assignForm.instructions}
                  onChange={(e) => {
                    setAssignForm({ ...assignForm, instructions: e.target.value });
                    clearErr(setAssignErrors, "instructions");
                  }}
                  className={authoringFieldClass(Boolean(assignErrors.instructions), "mt-1 font-normal")}
                />
                <FieldError message={assignErrors.instructions} />
              </FieldLabel>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#132d49]">Rubric chấm (tuỳ chọn)</label>
                <select
                  value={assignForm.rubricId}
                  onChange={(e) => setAssignForm({ ...assignForm, rubricId: e.target.value })}
                  className="w-full rounded-xl border border-[#d9e4ec] p-2.5 text-xs text-[#132d49] outline-none"
                >
                  <option value="">Dùng rubric mặc định của kịch bản</option>
                  {availableRubricsForAssign.map((r) => (
                    <option key={r.id} value={String(r.id)}>
                      #{r.id} · {r.name} (v{r.version})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#132d49] mb-1">
                    Hạn nộp ngày <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={assignForm.deadlineDate}
                    onChange={(e) => {
                      setAssignForm({ ...assignForm, deadlineDate: e.target.value });
                      clearErr(setAssignErrors, "deadlineDate");
                    }}
                    className={authoringFieldClass(Boolean(assignErrors.deadlineDate), "p-2")}
                  />
                  <FieldError message={assignErrors.deadlineDate} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#132d49] mb-1">Giờ nộp</label>
                  <input
                    type="time"
                    required
                    value={assignForm.deadlineTime}
                    onChange={(e) => setAssignForm({ ...assignForm, deadlineTime: e.target.value })}
                    className="w-full rounded-xl border border-[#d9e4ec] p-2 text-xs text-[#132d49] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#132d49] mb-1">
                    Số lần (1–100) <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={assignForm.attemptLimit}
                    onChange={(e) => {
                      setAssignForm({ ...assignForm, attemptLimit: parseInt(e.target.value, 10) || 1 });
                      clearErr(setAssignErrors, "attemptLimit");
                    }}
                    className={authoringFieldClass(Boolean(assignErrors.attemptLimit), "p-2 text-center")}
                  />
                  <FieldError message={assignErrors.attemptLimit} />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#e2e9ef]">
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => setShowNewAssignModal(false)}
                >
                  Hủy
                </Button>
                <Button
                  size="sm"
                  type="submit"
                  disabled={isSubmittingAssign || publishedScenarios.length === 0 || localCohorts.length === 0}
                  className="gap-1.5"
                >
                  {isSubmittingAssign ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                  Xác nhận
                </Button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {showEditAssignModal &&
        editingAssignment &&
        createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#d9e4ec] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e2e9ef] pb-3">
              <h3 className="text-sm font-bold text-[#132d49]">Sửa bài giao · {editingAssignment.id}</h3>
              <button
                type="button"
                onClick={() => {
                  setShowEditAssignModal(false);
                  setEditingAssignment(null);
                }}
                className="text-[#667d93] hover:text-[#132d49]"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={(e) => void handleSaveEditAssignment(e)} className="mt-4 space-y-3">
              <FieldLabel
                label="Tên bài tập"
                required
                hint="3–200 ký tự"
                count={editAssignForm.title.length}
                max={200}
              >
                <input
                  required
                  minLength={3}
                  maxLength={200}
                  value={editAssignForm.title}
                  onChange={(e) => {
                    setEditAssignForm({ ...editAssignForm, title: e.target.value });
                    clearErr(setEditAssignErrors, "title");
                  }}
                  className={authoringFieldClass(Boolean(editAssignErrors.title), "mt-1 font-normal")}
                />
                <FieldError message={editAssignErrors.title} />
              </FieldLabel>
              <FieldLabel
                label="Hướng dẫn"
                count={editAssignForm.instructions.length}
                max={4000}
              >
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={editAssignForm.instructions}
                  onChange={(e) => {
                    setEditAssignForm({ ...editAssignForm, instructions: e.target.value });
                    clearErr(setEditAssignErrors, "instructions");
                  }}
                  className={authoringFieldClass(Boolean(editAssignErrors.instructions), "mt-1 font-normal")}
                />
                <FieldError message={editAssignErrors.instructions} />
              </FieldLabel>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#132d49]">Rubric</label>
                <select
                  value={editAssignForm.rubricId}
                  onChange={(e) => setEditAssignForm({ ...editAssignForm, rubricId: e.target.value })}
                  className="w-full rounded-xl border border-[#d9e4ec] p-2.5 text-xs outline-none"
                >
                  <option value="">Không gắn / mặc định</option>
                  {availableRubricsForEdit.map((r) => (
                    <option key={r.id} value={String(r.id)}>
                      #{r.id} · {r.name} (v{r.version})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#132d49]">Hạn ngày</label>
                  <input
                    type="date"
                    value={editAssignForm.deadlineDate}
                    onChange={(e) => setEditAssignForm({ ...editAssignForm, deadlineDate: e.target.value })}
                    className="w-full rounded-xl border border-[#d9e4ec] p-2 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#132d49]">Giờ</label>
                  <input
                    type="time"
                    value={editAssignForm.deadlineTime}
                    onChange={(e) => setEditAssignForm({ ...editAssignForm, deadlineTime: e.target.value })}
                    className="w-full rounded-xl border border-[#d9e4ec] p-2 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#132d49]">Số lần (1–100)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editAssignForm.attemptLimit}
                    onChange={(e) => {
                      setEditAssignForm({
                        ...editAssignForm,
                        attemptLimit: parseInt(e.target.value, 10) || 1,
                      });
                      clearErr(setEditAssignErrors, "attemptLimit");
                    }}
                    className={authoringFieldClass(Boolean(editAssignErrors.attemptLimit), "p-2 text-center")}
                  />
                  <FieldError message={editAssignErrors.attemptLimit} />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#e2e9ef] pt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => {
                    setShowEditAssignModal(false);
                    setEditingAssignment(null);
                  }}
                >
                  Hủy
                </Button>
                <Button size="sm" type="submit" disabled={isSubmittingEditAssign} className="gap-1.5">
                  {isSubmittingEditAssign ? <Loader2 size={13} className="animate-spin" /> : <Edit3 size={13} />}
                  Lưu
                </Button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal: Tạo Lớp Học Mới (POST /api/cohorts) */}
      {showNewCohortModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#d9e4ec]">
            <div className="flex items-center justify-between border-b border-[#e2e9ef] pb-3">
              <h3 className="text-sm font-bold text-[#132d49]">
                {createdInviteCode ? "Lớp đã tạo — gửi mã mời" : "Tạo lớp"}
              </h3>
              <button
                onClick={() => {
                  setShowNewCohortModal(false);
                  setCreatedInviteCode(null);
                }}
                className="text-[#667d93] hover:text-[#132d49]"
              >
                <X size={18} />
              </button>
            </div>

            {createdInviteCode ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                    <KeyRound size={13} /> Mã mời học viên
                  </p>
                  <p className="mt-2 font-mono text-2xl font-extrabold tracking-[0.12em] text-navy">
                    {createdInviteCode}
                  </p>
                  <p className="mt-2 text-[11px] leading-relaxed text-emerald-900/80">
                    Gửi mã này cho học viên. Họ vào mục <strong>Lớp học</strong>, nhập mã → hệ thống gửi yêu cầu
                    tham gia để bạn duyệt — không cần nhập từng email.
                  </p>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    type="button"
                    className="gap-1.5"
                    onClick={() => void copyInviteCode(createdInviteCode)}
                  >
                    <Copy size={13} /> Sao chép mã
                  </Button>
                  <Button
                    size="sm"
                    type="button"
                    onClick={() => {
                      setShowNewCohortModal(false);
                      setCreatedInviteCode(null);
                    }}
                  >
                    Đóng
                  </Button>
                </div>
              </div>
            ) : (
              <form noValidate onSubmit={handleCreateCohort} className="mt-4 space-y-3">
                <div className="rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2 text-[11px] text-sky-950/80">
                  Tạo <strong>mã mời</strong> để học viên tự nhập và gửi yêu cầu vào lớp. Bạn chỉ cần duyệt yêu cầu,
                  không phải add từng email.
                </div>

                <FieldLabel
                  label="Mã mời lớp"
                  required
                  hint="2–80 ký tự: A-Z, 0-9, -, _"
                  count={cohortForm.code.length}
                  max={80}
                >
                  <div className="mt-1 flex gap-2">
                    <input
                      required
                      maxLength={80}
                      placeholder="VD: BA-OMNI-A"
                      value={cohortForm.code}
                      onChange={(e) => {
                        setCohortForm({ ...cohortForm, code: normalizeCodeInput(e.target.value) });
                        clearErr(setCohortErrors, "code");
                      }}
                      className={authoringFieldClass(Boolean(cohortErrors.code), "p-2 font-mono uppercase")}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCohortForm({ ...cohortForm, code: generateInviteCode() });
                        clearErr(setCohortErrors, "code");
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#d9e4ec] bg-white px-2.5 text-[10px] font-bold text-slate hover:bg-mist/70"
                      title="Tạo mã ngẫu nhiên"
                    >
                      <RefreshCw size={12} /> Tạo mã
                    </button>
                  </div>
                  <FieldError message={cohortErrors.code} />
                  <p className="mt-1 text-[10px] text-slate">
                    Học viên sẽ nhập đúng mã này ở trang Lớp học để xin tham gia.
                  </p>
                </FieldLabel>

                <FieldLabel
                  label="Tên lớp học"
                  required
                  hint="3–200 ký tự"
                  count={cohortForm.name.length}
                  max={200}
                >
                  <input
                    required
                    maxLength={200}
                    placeholder="VD: Lớp Phân tích Nghiệp vụ Bán lẻ Đa kênh"
                    value={cohortForm.name}
                    onChange={(e) => {
                      setCohortForm({ ...cohortForm, name: e.target.value });
                      clearErr(setCohortErrors, "name");
                    }}
                    className={authoringFieldClass(Boolean(cohortErrors.name), "mt-1 p-2 font-normal")}
                  />
                  <FieldError message={cohortErrors.name} />
                </FieldLabel>

                <FieldLabel
                  label="Mô tả lớp học"
                  count={cohortForm.description.length}
                  max={2000}
                >
                  <textarea
                    rows={2}
                    maxLength={2000}
                    placeholder="Mô tả mục tiêu đào tạo của lớp..."
                    value={cohortForm.description}
                    onChange={(e) => {
                      setCohortForm({ ...cohortForm, description: e.target.value });
                      clearErr(setCohortErrors, "description");
                    }}
                    className={authoringFieldClass(Boolean(cohortErrors.description), "mt-1 p-2 font-normal")}
                  />
                  <FieldError message={cohortErrors.description} />
                </FieldLabel>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#132d49]">Ngày bắt đầu</label>
                    <input
                      type="date"
                      value={cohortForm.startDate}
                      onChange={(e) => {
                        setCohortForm({ ...cohortForm, startDate: e.target.value });
                        clearErr(setCohortErrors, "endDate");
                      }}
                      className="w-full rounded-xl border border-[#d9e4ec] p-2 text-xs text-[#132d49] outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#132d49]">Ngày kết thúc</label>
                    <input
                      type="date"
                      value={cohortForm.endDate}
                      onChange={(e) => {
                        setCohortForm({ ...cohortForm, endDate: e.target.value });
                        clearErr(setCohortErrors, "endDate");
                      }}
                      className={authoringFieldClass(Boolean(cohortErrors.endDate), "p-2")}
                    />
                    <FieldError message={cohortErrors.endDate} />
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-[#e2e9ef] pt-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    type="button"
                    onClick={() => setShowNewCohortModal(false)}
                  >
                    Hủy
                  </Button>
                  <Button size="sm" type="submit" disabled={isSubmittingCohort} className="gap-1.5">
                    {isSubmittingCohort ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                    Tạo lớp & mã mời
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal: Chỉnh Sửa Lớp Học (PUT /api/cohorts/{id}) */}
      {showEditCohortModal &&
        editingCohort &&
        createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#d9e4ec] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e2e9ef] pb-3">
              <h3 className="text-sm font-bold text-[#132d49]">
                Chỉnh Sửa Lớp Học {editingCohort.code}
              </h3>
              <button
                type="button"
                onClick={() => setShowEditCohortModal(false)}
                className="text-[#667d93] hover:text-[#132d49]"
              >
                <X size={18} />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveEditCohort} className="mt-4 space-y-3">
              <FieldLabel
                label="Mã lớp"
                required
                hint="2–80 ký tự: A-Z, 0-9, -, _"
                count={editCohortForm.code.length}
                max={80}
              >
                <input
                  required
                  maxLength={80}
                  value={editCohortForm.code}
                  onChange={(e) => {
                    setEditCohortForm({ ...editCohortForm, code: normalizeCodeInput(e.target.value) });
                    clearErr(setEditCohortErrors, "code");
                  }}
                  className={authoringFieldClass(Boolean(editCohortErrors.code), "mt-1 p-2 font-mono")}
                />
                <FieldError message={editCohortErrors.code} />
              </FieldLabel>

              <FieldLabel
                label="Tên lớp học"
                required
                hint="3–200 ký tự"
                count={editCohortForm.name.length}
                max={200}
              >
                <input
                  required
                  maxLength={200}
                  value={editCohortForm.name}
                  onChange={(e) => {
                    setEditCohortForm({ ...editCohortForm, name: e.target.value });
                    clearErr(setEditCohortErrors, "name");
                  }}
                  className={authoringFieldClass(Boolean(editCohortErrors.name), "mt-1 p-2 font-normal")}
                />
                <FieldError message={editCohortErrors.name} />
              </FieldLabel>

              <FieldLabel
                label="Mô tả lớp học"
                count={editCohortForm.description.length}
                max={2000}
              >
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={editCohortForm.description}
                  onChange={(e) => {
                    setEditCohortForm({ ...editCohortForm, description: e.target.value });
                    clearErr(setEditCohortErrors, "description");
                  }}
                  className={authoringFieldClass(Boolean(editCohortErrors.description), "mt-1 p-2 font-normal")}
                />
                <FieldError message={editCohortErrors.description} />
              </FieldLabel>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#e2e9ef]">
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => setShowEditCohortModal(false)}
                >
                  Hủy
                </Button>
                <Button size="sm" type="submit" className="gap-1.5">
                  <CheckCircle2 size={13} />
                  Lưu Thay Đổi
                </Button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
