import { ArrowLeft, ArrowRight, Award, BarChart3, CheckCircle2, Clock, Download, Eye, MessageSquare, RefreshCcw, Scale, ShieldAlert, Target, Loader2, ClipboardCheck, X } from "lucide-react";
import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { AppToast, type ToastTone } from "../../components/ui/AppToast";
import { PageHeader } from "../../components/common/PageHeader";
import { ProgressBar } from "../../components/ui/ProgressBar";
import type { RouteKey } from "../../types/models";
import { useApp } from "../../contexts/AppContext";
import { ApiError } from "../../services/apiClient";
import {
  assessmentService,
  type AIFeedbackCriterionScoreDto,
  type AIPracticeFeedbackDto,
  type FinalSubmissionReportDto,
} from "../../services/assessmentService";
import { artifactService } from "../../services/artifactService";
import { simulationService, type SprintBoardDto } from "../../services/simulationService";
import { getAiGradeReadiness } from "../../utils/aiGradeReadiness";
import { resolveBabokAreaMeta, sortBabokAreas } from "./babokCatalog";
import { BabokRadarChart } from "./BabokRadarChart";
import { escapePrintHtml, printStructuredReport } from "./printReportHtml";

function readSubmissionIdFromUrl(): number | null {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const fromSearch = searchParams.get("submissionId");
    const hashQuery = window.location.hash.includes("?")
      ? window.location.hash.slice(window.location.hash.indexOf("?"))
      : "";
    const fromHash = hashQuery ? new URLSearchParams(hashQuery).get("submissionId") : null;
    const raw = fromSearch || fromHash;
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function formatDelta(delta: number | null): string {
  if (delta == null) return "—";
  const rounded = Math.round(delta * 10) / 10;
  if (rounded > 0) return `+${rounded}`;
  return String(rounded);
}

interface KnowledgeAreaScore {
  code: string;
  name: string;
  score: number | null;
  evidenceCount: number;
  shortDesc: string;
}

/** Tách nhận xét tiêu chí thành các ý rõ ràng để learner đọc. */
function parseCriterionDetail(comment: string | null | undefined): {
  verdict: string;
  points: string[];
  action: string | null;
} {
  const text = (comment || "").trim();
  if (!text) {
    return { verdict: "Chưa có nhận xét chi tiết cho tiêu chí này.", points: [], action: null };
  }

  let action: string | null = null;
  let main = text;
  const actionMatch = text.match(/Gợi ý cải thiện:\s*([\s\S]+)$/i);
  if (actionMatch && actionMatch.index != null) {
    action = actionMatch[1].trim().replace(/\s+/g, " ");
    main = text.slice(0, actionMatch.index).trim();
  }

  const sentences = main
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (sentences.length === 0) {
    return { verdict: main, points: [], action };
  }

  return {
    verdict: sentences[0],
    points: sentences.slice(1),
    action,
  };
}

type OverallFeedbackSection = { label: string; body: string };

/** Tách nhận xét tổng thể thành các mục có nhãn rõ ràng. */
function parseOverallFeedback(feedback: string | null | undefined): {
  headline: string;
  sections: OverallFeedbackSection[];
  systemNote: string | null;
} {
  let text = (feedback || "").trim();
  if (!text) {
    return {
      headline: "Chưa có nhận xét tổng thể cho bài nộp này.",
      sections: [],
      systemNote: null,
    };
  }

  let systemNote: string | null = null;
  const systemMatch = text.match(/\((Báo cáo dự phòng[^)]*)\)\s*$/i);
  if (systemMatch && systemMatch.index != null) {
    systemNote = systemMatch[1].trim();
    text = text.slice(0, systemMatch.index).trim();
  }

  const labelPatterns: Array<{ label: string; pattern: RegExp }> = [
    { label: "Quá trình mô phỏng", pattern: /Quá trình mô phỏng[\s\S]*?(?=(Điểm nổi bật:|Ưu tiên cải thiện|Lưu ý nghiêm trọng|Chưa ghi nhận lỗi|Khuyến nghị:|$))/i },
    { label: "Điểm nổi bật", pattern: /Điểm nổi bật:\s*([\s\S]*?)(?=(Ưu tiên cải thiện|Lưu ý nghiêm trọng|Chưa ghi nhận lỗi|Khuyến nghị:|$))/i },
    { label: "Ưu tiên cải thiện", pattern: /Ưu tiên cải thiện(?:\s*tiếp)?:\s*([\s\S]*?)(?=(Lưu ý nghiêm trọng|Chưa ghi nhận lỗi|Khuyến nghị:|$))/i },
    { label: "Rủi ro / lỗi nghiệp vụ", pattern: /((?:Lưu ý nghiêm trọng:|Chưa ghi nhận lỗi)[\s\S]*?)(?=(Khuyến nghị:|$))/i },
    { label: "Khuyến nghị", pattern: /Khuyến nghị:\s*([\s\S]*?)$/i },
  ];

  const sections: OverallFeedbackSection[] = [];
  for (const item of labelPatterns) {
    const match = text.match(item.pattern);
    if (!match) continue;
    const body = (match[1] || match[0] || "").trim().replace(/\s+/g, " ");
    if (body.length < 8) continue;
    sections.push({ label: item.label, body });
  }

  // Headline = phần đầu trước các nhãn, hoặc câu đầu
  let headline = text;
  const cutMarkers = [
    "Quá trình mô phỏng",
    "Điểm nổi bật:",
    "Ưu tiên cải thiện",
    "Lưu ý nghiêm trọng",
    "Chưa ghi nhận lỗi",
    "Khuyến nghị:",
  ];
  let cutAt = -1;
  for (const marker of cutMarkers) {
    const idx = text.indexOf(marker);
    if (idx >= 0 && (cutAt < 0 || idx < cutAt)) cutAt = idx;
  }
  if (cutAt > 0) {
    headline = text.slice(0, cutAt).trim();
  } else {
    headline = text.split(/(?<=[.!?…])\s+/)[0] || text;
  }

  // Nếu không bắt được section theo nhãn, tách theo câu
  if (sections.length === 0) {
    const sentences = text
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    headline = sentences[0] || text;
    sentences.slice(1).forEach((s, i) => {
      sections.push({ label: `Ý ${i + 1}`, body: s });
    });
  }

  return { headline, sections, systemNote };
}

export function AssessmentPage({
  navigate,
  embedded = false,
}: {
  navigate: (route: RouteKey) => void;
  /** Nhúng trong simulation-review (tab Nghiệm thu) — bỏ header trang riêng. */
  embedded?: boolean;
}) {
  const {
    currentSessionId,
    currentSubmissionId,
    setCurrentSubmissionId,
    isWorkspaceReadOnly,
    setHistoryReviewPanel,
  } = useApp();
  const urlSubmissionId = embedded ? null : readSubmissionIdFromUrl();
  const submissionId = urlSubmissionId ?? currentSubmissionId;
  const autoGradeAttemptedRef = useRef<number | null>(null);

  const [report, setReport] = useState<FinalSubmissionReportDto | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AIPracticeFeedbackDto | null>(null);
  const [babokAreas, setBabokAreas] = useState<KnowledgeAreaScore[]>([]);
  const [accessError, setAccessError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isRequestingReview, setIsRequestingReview] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const [detailCriterion, setDetailCriterion] = useState<AIFeedbackCriterionScoreDto | null>(null);
  const [showOverallDetail, setShowOverallDetail] = useState(false);
  const [sprintBoard, setSprintBoard] = useState<SprintBoardDto | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);

  const showToast = (message: string, tone: ToastTone = "info") => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const calibrationRows = useMemo(() => {
    const aiList = aiFeedback?.criterionScores ?? report?.aiFeedback?.criterionScores ?? [];
    const expertList = report?.expertReview?.criterionScores ?? [];
    const map = new Map<
      string,
      {
        key: string;
        code: string;
        name: string;
        maxScore: number;
        aiScore: number | null;
        expertScore: number | null;
        delta: number | null;
        aiComment: string | null;
        evidenceSnippet: string | null;
        expertComment: string | null;
      }
    >();

    for (const c of aiList) {
      const key = String(c.rubricCriterionId || c.criterionCode);
      map.set(key, {
        key,
        code: c.criterionCode,
        name: c.criterionName,
        maxScore: c.maxScore,
        aiScore: Number(c.score),
        expertScore: null,
        delta: null,
        aiComment: c.comment,
        evidenceSnippet: c.evidenceSnippet,
        expertComment: null,
      });
    }

    for (const e of expertList) {
      const key = String(e.rubricCriterionId || e.criterionCode);
      const existing = map.get(key);
      const expertScore = Number(e.score);
      if (existing) {
        existing.expertScore = expertScore;
        existing.delta = existing.aiScore != null ? expertScore - existing.aiScore : null;
        existing.expertComment = e.comment;
      } else {
        map.set(key, {
          key,
          code: e.criterionCode,
          name: e.criterionName,
          maxScore: e.maxScore,
          aiScore: null,
          expertScore,
          delta: null,
          aiComment: null,
          evidenceSnippet: null,
          expertComment: e.comment,
        });
      }
    }

    return Array.from(map.values());
  }, [aiFeedback, report]);

  const overallDelta = useMemo(() => {
    const ai = aiFeedback?.suggestedScore;
    const exp = report?.expertReview?.finalScore;
    if (ai == null || exp == null) return null;
    return Math.round(Number(exp)) - Math.round(Number(ai));
  }, [aiFeedback?.suggestedScore, report?.expertReview?.finalScore]);

  const exportPdf = () => {
    if (!report && !aiFeedback) return;
    const aiTotal =
      aiFeedback?.suggestedScore != null ? `${Math.round(Number(aiFeedback.suggestedScore))}/100` : "—";
    const expTotal =
      report?.expertReview?.finalScore != null
        ? `${Math.round(Number(report.expertReview.finalScore))}/100`
        : "Chưa chấm";
    const finalDisplay = currentScore != null ? `${currentScore}/100` : "—";

    const babokRowsHtml = babokAreas
      .map(
        (a) =>
          `<tr><td><strong>${escapePrintHtml(a.code)}</strong> — ${escapePrintHtml(a.name)}</td><td class="num">${a.score != null ? `${a.score}%` : "—"}</td><td class="num">${a.evidenceCount}</td></tr>`
      )
      .join("");

    const calRowsHtml = calibrationRows
      .map((row) => {
        const deltaClass = row.delta == null ? "" : row.delta > 0 ? "pos" : row.delta < 0 ? "neg" : "";
        return `<tr>
          <td><strong>${escapePrintHtml(row.code)}</strong> · ${escapePrintHtml(row.name)}</td>
          <td class="num">${row.aiScore != null ? `${row.aiScore}/${row.maxScore}` : "—"}</td>
          <td class="num">${row.expertScore != null ? `${row.expertScore}/${row.maxScore}` : "Chờ chấm"}</td>
          <td class="num ${deltaClass}">${escapePrintHtml(formatDelta(row.delta))}</td>
          <td>${escapePrintHtml(row.expertComment || row.aiComment || "—")}${
            row.evidenceSnippet
              ? `<div class="evidence">Bằng chứng: ${escapePrintHtml(row.evidenceSnippet)}</div>`
              : ""
          }</td>
        </tr>`;
      })
      .join("");

    const strengthsHtml = learnerStrengths.length
      ? `<ul>${learnerStrengths.map((s) => `<li>${escapePrintHtml(s)}</li>`).join("")}</ul>`
      : `<p class="muted">Chưa có ghi nhận điểm mạnh.</p>`;
    const weaknessesHtml = learnerWeaknesses.length
      ? `<ul>${learnerWeaknesses.map((w) => `<li>${escapePrintHtml(w)}</li>`).join("")}</ul>`
      : `<p class="muted">Chưa có ghi nhận cơ hội cải thiện.</p>`;

    const bodyHtml = `
      <div class="eyebrow">BA-VES · Báo cáo đánh giá năng lực &amp; hiệu chuẩn điểm số (BABOK® v3)</div>
      <h1>Báo cáo Tổng kết Năng lực Thực chiến</h1>
      <p class="muted">Bài nộp #${escapePrintHtml(submissionId ?? "—")} · Phiên #${escapePrintHtml(report?.sessionId ?? currentSessionId ?? "—")} · Ngày xuất: ${escapePrintHtml(new Date().toLocaleString("vi-VN"))}</p>

      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-label">Điểm hiển thị</div><div class="kpi-value">${escapePrintHtml(finalDisplay)}</div></div>
        <div class="kpi"><div class="kpi-label">Điểm đề xuất AI</div><div class="kpi-value">${escapePrintHtml(aiTotal)}</div></div>
        <div class="kpi"><div class="kpi-label">Điểm Chuyên gia (Δ ${escapePrintHtml(formatDelta(overallDelta))})</div><div class="kpi-value">${escapePrintHtml(expTotal)}</div></div>
      </div>

      <h2>1. Nhận xét tổng quan</h2>
      <div class="box">
        <p><strong>${escapePrintHtml(overallDetail.headline)}</strong></p>
        ${overallDetail.sections.map((s) => `<p><strong>${escapePrintHtml(s.label)}:</strong> ${escapePrintHtml(s.body)}</p>`).join("")}
        ${report?.expertReview?.overallFeedback ? `<p><strong>Nhận xét Chuyên gia:</strong> ${escapePrintHtml(report.expertReview.overallFeedback)}</p>` : ""}
      </div>

      <h2>2. Hồ sơ 6 vùng tri thức BABOK® v3</h2>
      ${
        babokAreas.length > 0
          ? `<table><thead><tr><th>Vùng tri thức</th><th class="num">Điểm</th><th class="num">Số tiêu chí</th></tr></thead><tbody>${babokRowsHtml}</tbody></table>`
          : `<p class="muted">Chưa có dữ liệu điểm vùng tri thức.</p>`
      }

      <h2>3. Ma trận hiệu chuẩn điểm số (AI vs. Chuyên gia) &amp; Bằng chứng</h2>
      ${
        calibrationRows.length > 0
          ? `<table><thead><tr><th>Tiêu chí Rubric</th><th class="num">AI</th><th class="num">Chuyên gia</th><th class="num">Độ lệch (Δ)</th><th>Nhận xét &amp; Bằng chứng</th></tr></thead><tbody>${calRowsHtml}</tbody></table>`
          : `<p class="muted">Chưa có chi tiết tiêu chí chấm điểm.</p>`
      }

      <h2>4. Điểm mạnh &amp; Cơ hội cải thiện</h2>
      <div class="box"><strong>Điểm mạnh:</strong>${strengthsHtml}</div>
      <div class="box"><strong>Cơ hội cải thiện:</strong>${weaknessesHtml}</div>
    `;

    printStructuredReport(`Báo cáo năng lực BA-VES #${submissionId ?? ""}`, bodyHtml);
  };

  const resolveSubmissionFromSession = async (sessionId: number): Promise<number | null> => {
    try {
      const list = await artifactService.getSessionSubmissions(sessionId);
      if (!list.length) return null;
      const latest = [...list].sort(
        (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime() || b.id - a.id
      )[0];
      return latest.id;
    } catch {
      return null;
    }
  };

  const loadAssessment = async (explicitSubmissionId?: number | null) => {
    const sid = explicitSubmissionId ?? submissionId;
    setAccessError(null);
    if (!sid) {
      setReport(null);
      setAiFeedback(null);
      setBabokAreas([]);
      return { hasAiFeedback: false, submissionId: null as number | null, blocked: false };
    }
    setLoading(true);
    try {
      const [repRes, fbRes, tasksRes] = await Promise.allSettled([
        assessmentService.getFinalReport(sid),
        assessmentService.getAiFeedback(sid),
        assessmentService.getBabokTasks(),
      ]);

      const reportErr = repRes.status === "rejected" ? repRes.reason : null;
      const fbErr = fbRes.status === "rejected" ? fbRes.reason : null;
      const forbiddenErr =
        (reportErr instanceof ApiError && reportErr.status === 403 && reportErr) ||
        (fbErr instanceof ApiError && fbErr.status === 403 && fbErr) ||
        null;
      if (forbiddenErr) {
        setReport(null);
        setAiFeedback(null);
        setBabokAreas([]);
        setAccessError({
          status: 403,
          message:
            "Truy cập bị từ chối (403 Forbidden) — Bạn không có quyền xem báo cáo đánh giá của học viên khác.",
        });
        return { hasAiFeedback: false, submissionId: sid, blocked: true };
      }

      if (
        reportErr instanceof ApiError &&
        reportErr.status === 404 &&
        fbRes.status === "rejected"
      ) {
        setReport(null);
        setAiFeedback(null);
        setBabokAreas([]);
        setAccessError({
          status: 404,
          message: `Không tìm thấy báo cáo cho bài nộp #${sid} (404 Not Found).`,
        });
        return { hasAiFeedback: false, submissionId: sid, blocked: true };
      }

      let currentFeedback: AIPracticeFeedbackDto | null = null;
      if (repRes.status === "fulfilled" && repRes.value) {
        setReport(repRes.value);
        if (repRes.value.aiFeedback) {
          currentFeedback = repRes.value.aiFeedback;
          setAiFeedback(repRes.value.aiFeedback);
        } else {
          setAiFeedback(null);
        }
      } else {
        setReport(null);
      }
      if (fbRes.status === "fulfilled" && fbRes.value) {
        currentFeedback = fbRes.value;
        setAiFeedback(fbRes.value);
      }

      // Group BABOK Tasks → 6 Knowledge Areas; điểm theo KnowledgeAreaCode của tiêu chí (không fallback overall score)
      if (tasksRes.status === "fulfilled" && tasksRes.value.length > 0) {
        const areaMap = new Map<string, { code: string; name: string }>();
        tasksRes.value.forEach((t) => {
          const normalizedCode = (t.knowledgeAreaCode || "").trim().toUpperCase();
          if (normalizedCode && !areaMap.has(normalizedCode)) {
            areaMap.set(normalizedCode, {
              code: normalizedCode,
              name: t.knowledgeAreaName || normalizedCode,
            });
          }
        });

        const reportValue = repRes.status === "fulfilled" ? repRes.value : null;
        const expertScores = reportValue?.expertReview?.criterionScores ?? [];
        const aiScores = currentFeedback?.criterionScores ?? [];

        const computedAreas: KnowledgeAreaScore[] = Array.from(areaMap.values()).map((area) => {
          const meta = resolveBabokAreaMeta(area.code, area.name);
          const expertMatches = expertScores.filter(
            (c) => (c.knowledgeAreaCode || "").toUpperCase() === area.code.toUpperCase()
          );
          const aiMatches = aiScores.filter(
            (c) => (c.knowledgeAreaCode || "").toUpperCase() === area.code.toUpperCase()
          );
          const matches = expertMatches.length > 0 ? expertMatches : aiMatches;

          if (matches.length === 0) {
            return {
              code: area.code,
              name: meta.nameVi,
              score: null,
              evidenceCount: 0,
              shortDesc: meta.shortDesc,
            };
          }

          const totalScore = matches.reduce((acc, m) => acc + Number(m.score), 0);
          const maxScore = matches.reduce((acc, m) => acc + Number(m.maxScore), 0);
          return {
            code: area.code,
            name: meta.nameVi,
            score: maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : null,
            evidenceCount: matches.length,
            shortDesc: meta.shortDesc,
          };
        });
        setBabokAreas(sortBabokAreas(computedAreas));
      }

      return { hasAiFeedback: Boolean(currentFeedback), submissionId: sid, blocked: false };
    } catch (err) {
      console.warn("Could not load assessment data:", err);
      return { hasAiFeedback: false, submissionId: sid, blocked: false };
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadBoard = async () => {
      if (!currentSessionId) {
        setSprintBoard(null);
        return null as SprintBoardDto | null;
      }
      setReadinessLoading(true);
      try {
        const board = await simulationService.getSprintBoard(currentSessionId);
        if (!cancelled) setSprintBoard(board);
        return board;
      } catch {
        if (!cancelled) setSprintBoard(null);
        return null;
      } finally {
        if (!cancelled) setReadinessLoading(false);
      }
    };

    const bootstrap = async () => {
      const board = await loadBoard();
      const readiness = getAiGradeReadiness(board);

      let sid: number | null = urlSubmissionId;
      if (sid == null && currentSessionId) {
        try {
          const list = await artifactService.getSessionSubmissions(currentSessionId);
          const belongsToSession =
            currentSubmissionId != null && list.some((s) => s.id === currentSubmissionId);
          sid = belongsToSession
            ? currentSubmissionId
            : await resolveSubmissionFromSession(currentSessionId);
          if (!cancelled && sid !== currentSubmissionId) {
            setCurrentSubmissionId(sid);
          }
        } catch {
          sid = null;
        }
      }

      if (cancelled) return;
      const loaded = await loadAssessment(sid);

      // Chỉ tự chạy AI khi đã chốt hết sprint + nộp đủ docs (tránh chấm sớm) và không phải direct-link bị chặn quyền.
      if (
        !cancelled &&
        !loaded.blocked &&
        !urlSubmissionId &&
        readiness.ready &&
        loaded.submissionId &&
        !loaded.hasAiFeedback &&
        autoGradeAttemptedRef.current !== loaded.submissionId
      ) {
        autoGradeAttemptedRef.current = loaded.submissionId;
        setIsEvaluating(true);
        try {
          const res = await assessmentService.evaluateSubmission(loaded.submissionId);
          if (!cancelled) {
            setAiFeedback(res);
            showToast(
              `AI đã chấm điểm BABOK: ${Math.round(Number(res.suggestedScore ?? 0))}/100.`,
              "success"
            );
            await loadAssessment(loaded.submissionId);
          }
        } catch (err: any) {
          if (!cancelled) {
            showToast(
              `Chưa chấm được tự động: ${err?.message || "thử nút Chạy AI Chấm điểm"}.`,
              "warning"
            );
          }
        } finally {
          if (!cancelled) setIsEvaluating(false);
        }
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [currentSessionId, currentSubmissionId, urlSubmissionId]);

  const gradeReadiness = getAiGradeReadiness(sprintBoard);
  const canRunAiGrade = gradeReadiness.ready && !readinessLoading;

  const handleReEvaluate = async () => {
    if (!submissionId) {
      showToast("Chưa có bài nộp để chấm. Hãy nộp bài nghiệm thu từ Hồ sơ bàn giao trước.", "warning");
      return;
    }
    if (!canRunAiGrade) {
      showToast(
        gradeReadiness.reason ||
          "Cần hoàn thành tất cả sprint và nộp đủ docs bắt buộc trước khi AI chấm điểm.",
        "warning"
      );
      return;
    }
    setIsEvaluating(true);
    try {
      const res = await assessmentService.evaluateSubmission(submissionId);
      setAiFeedback(res);
      showToast(`AI đã chấm điểm thành công: ${Math.round(Number(res.suggestedScore ?? 0))}/100.`, "success");
      await loadAssessment(submissionId);
    } catch (err: any) {
      showToast(`AI đánh giá chưa xong: ${err?.message || "Vui lòng thử lại"}.`, "error");
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleRequestHumanReview = async () => {
    if (!submissionId) {
      showToast("Chưa có bài nộp để gửi chuyên gia.", "warning");
      return;
    }
    if (!canRunAiGrade) {
      showToast(
        gradeReadiness.reason ||
          "Cần hoàn thành bấm Review Sprint cho tất cả các sprint và nộp đủ tài liệu bắt buộc trước khi gửi Chuyên gia.",
        "warning"
      );
      return;
    }
    setIsRequestingReview(true);
    try {
      await assessmentService.requestReview(
        submissionId,
        "Học viên gửi yêu cầu chuyên gia chấm điểm từ đánh giá AI và artifact đã nộp."
      );
      showToast("Đã gửi chuyên gia. 1 Review Credit đã được trừ.", "success");
    } catch (err: any) {
      showToast(err?.message || "Không gửi được yêu cầu chuyên gia.", "error");
    } finally {
      setIsRequestingReview(false);
    }
  };

  const currentScore =
    report?.finalScore != null
      ? Math.round(Number(report.finalScore))
      : aiFeedback?.suggestedScore != null
        ? Math.round(Number(aiFeedback.suggestedScore))
        : null;

  /** Lọc bỏ checklist DEL / thông báo lỗi AI khỏi khối năng lực learner. */
  const isSystemOrInventoryNote = (text: string) => {
    const t = text.toLowerCase();
    return (
      t.includes("nhà cung cấp ai") ||
      t.includes("serviceunavailable") ||
      t.includes("api key") ||
      t.includes("chấm dự phòng") ||
      t.includes("heuristic") ||
      t.includes("gemini") ||
      t.startsWith("có del") ||
      t.startsWith("có brd") ||
      t.startsWith("có srs") ||
      t.startsWith("có rtm") ||
      t.includes("trong gói tài liệu phiên") ||
      t.includes("trong hồ sơ bàn giao")
    );
  };
  const learnerStrengths = (aiFeedback?.strengths ?? []).filter((s) => s && !isSystemOrInventoryNote(s));
  const learnerWeaknesses = (aiFeedback?.weaknesses ?? []).filter((s) => s && !isSystemOrInventoryNote(s));
  const overallDetail = parseOverallFeedback(
    aiFeedback?.overallFeedback ||
      (currentScore != null
        ? "Kết quả đánh giá tổng hợp từ các tiêu chí thẩm định của mô phỏng."
        : canRunAiGrade
          ? "Chưa có báo cáo chấm điểm cho bài nộp này. Hãy nhấn nút 'Chạy AI Chấm điểm' để tạo bản đánh giá."
          : gradeReadiness.reason ||
            "Chưa thể chấm điểm: hoàn thành tất cả sprint và nộp đủ docs bắt buộc trước.")
  );

  return (
    <>
      {toast && (
        <AppToast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
      )}
      {!embedded ? (
        <PageHeader
          eyebrow="Bước 5/5 · Đánh giá & Chấm điểm năng lực (Assessment & Debrief)"
          title="Báo cáo Đánh giá Năng lực Thực chiến"
          description="Đo lường năng lực hành vi thực tế qua biên bản phỏng vấn, quyết định xử lý tình huống và chất lượng hồ sơ bàn giao theo chuẩn BABOK® v3."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => navigate("artifacts")}
                className="gap-1.5 border-slate/20 text-xs font-semibold text-navy hover:bg-mist/30"
              >
                <ArrowLeft size={14} /> Xem lại Hồ sơ BA
              </Button>
              <Button
                onClick={handleReEvaluate}
                disabled={isEvaluating || loading || !canRunAiGrade || Boolean(accessError) || !submissionId}
                title={
                  canRunAiGrade
                    ? "Chạy AI chấm điểm BABOK"
                    : gradeReadiness.reason || "Hoàn thành mọi sprint và nộp đủ docs trước"
                }
                className="gap-2 bg-navy text-xs font-semibold hover:bg-navy-light text-white shadow-sm disabled:opacity-50"
              >
                {isEvaluating ? <Loader2 size={15} className="animate-spin" /> : <RefreshCcw size={15} />}
                {isEvaluating ? "Đang chấm điểm AI..." : "Chạy AI Chấm điểm"}
              </Button>
              <Button
                onClick={handleRequestHumanReview}
                disabled={isRequestingReview || Boolean(accessError) || !submissionId || !canRunAiGrade}
                title={
                  canRunAiGrade
                    ? "Gửi hồ sơ để Chuyên gia BA thẩm định"
                    : gradeReadiness.reason || "Hoàn thành Review Sprint và nộp đủ tài liệu trước khi gửi Chuyên gia"
                }
                variant="secondary"
                className="gap-1.5 border-slate/20 text-xs font-semibold text-navy hover:bg-mist/30 disabled:opacity-50"
              >
                {isRequestingReview ? <Loader2 size={15} className="animate-spin" /> : <ClipboardCheck size={15} />}
                Gửi Chuyên gia
              </Button>
              <Button
                onClick={() => navigate("booking")}
                className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
              >
                <MessageSquare size={14} /> Đặt lịch Cố vấn 1-on-1
              </Button>
              <Button
                variant="secondary"
                onClick={exportPdf}
                disabled={!report && !aiFeedback}
                className="gap-2 border-slate/20 text-xs font-semibold text-navy"
              >
                <Download size={15} /> Xuất báo cáo PDF
              </Button>
              <Button
                onClick={() => navigate("progress")}
                className="gap-2 bg-brass text-navy-deep text-xs font-bold hover:bg-brass-light shadow-sm"
              >
                <BarChart3 size={15} /> Hồ sơ năng lực BABOK <ArrowRight size={14} />
              </Button>
            </div>
          }
        />
      ) : (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate">
              Nghiệm thu phiên · Chỉ xem báo cáo
            </p>
            <p className="mt-0.5 text-xs text-slate">
              Điểm và nhận xét BABOK của phiên #{currentSessionId ?? "—"}
              {submissionId ? ` · Bài nộp #${submissionId}` : ""}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setHistoryReviewPanel("artifacts")}
              className="h-7 gap-1.5 text-[11px] font-bold"
            >
              <ArrowLeft size={12} /> Artifacts
            </Button>
            {!isWorkspaceReadOnly && (
              <Button
                size="sm"
                onClick={handleReEvaluate}
                disabled={isEvaluating || loading || !canRunAiGrade}
                title={
                  canRunAiGrade
                    ? "Chạy AI chấm điểm BABOK"
                    : gradeReadiness.reason || "Hoàn thành mọi sprint và nộp đủ docs trước"
                }
                className="h-7 gap-1.5 bg-navy text-[11px] font-bold text-white disabled:opacity-50"
              >
                {isEvaluating ? <Loader2 size={12} className="animate-spin" /> : <RefreshCcw size={12} />}
                {isEvaluating ? "Đang chấm…" : "Chạy AI"}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={exportPdf}
              disabled={!report && !aiFeedback}
              className="h-7 gap-1.5 text-[11px] font-bold"
            >
              <Download size={12} /> PDF
            </Button>
          </div>
        </div>
      )}

      {accessError ? (
        <Card className="border-red-200 bg-red-50/70 p-8 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-red-100 text-red-700">
            <ShieldAlert size={24} />
          </div>
          <h2 className="mt-3 text-base font-bold text-red-900">
            {accessError.status === 403 ? "Không có quyền truy cập (403 Forbidden)" : "Không tìm thấy báo cáo"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-red-800">{accessError.message}</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => navigate("progress")}>
              Về Hồ sơ năng lực của tôi
            </Button>
            <Button size="sm" onClick={() => navigate("scenarios")}>
              Thư viện kịch bản
            </Button>
          </div>
        </Card>
      ) : (
      <div>
      {!loading && !aiFeedback && !report?.expertReview && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 text-xs text-amber-950">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Clock size={18} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold text-amber-900">
                {urlSubmissionId != null
                  ? `Bài nộp #${submissionId ?? urlSubmissionId} đang ở trạng thái chờ xử lý / chưa hoàn tất chấm điểm`
                  : canRunAiGrade
                    ? `Bài nộp #${submissionId ?? "—"} đã sẵn sàng chấm điểm tổng kết`
                    : "Chưa đủ điều kiện chấm tổng kết (cần hoàn tất Review Sprint)"}
              </p>
              <p className="mt-0.5 leading-5">
                {urlSubmissionId != null
                  ? "Báo cáo này chưa có điểm chính thức từ AI Assessor hoặc Chuyên gia. Hệ thống giữ trạng thái đang xử lý (không hiển thị điểm rỗng)."
                  : canRunAiGrade
                    ? "Bạn đã hoàn tất các Sprint và nộp đủ tài liệu bắt buộc. Bấm «Chạy AI Chấm điểm» hoặc «Gửi Chuyên gia» ở thanh công cụ phía trên."
                    : gradeReadiness.reason ||
                      "Nộp đủ tài liệu bắt buộc (có thể sửa & nộp lại nhiều lần), sau đó bấm Review Sprint cho từng Sprint trước khi chấm tổng kết."}
              </p>
            </div>
          </div>
          {!canRunAiGrade && urlSubmissionId == null && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => navigate("artifacts")}
                className="bg-navy text-xs font-bold text-white hover:bg-navy-light"
              >
                Mở Hồ sơ &amp; Review Sprint →
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigate("simulation")}
                className="border-amber-300 bg-white text-xs font-semibold text-amber-950 hover:bg-amber-100/60"
              >
                Về Phỏng vấn
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        {/* Overall Score Badge */}
        <Card className="p-7 text-center border-slate/15">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-navy/10 text-navy">
            <Award size={28} />
          </span>
          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-slate">Điểm năng lực tổng thể</p>
          <strong className="mt-1 block text-6xl font-bold tracking-tight text-navy">
            {currentScore != null ? currentScore : "—"}
          </strong>
          <div className="mt-2">
            {currentScore != null ? (
              <Badge tone={currentScore >= 70 ? "green" : currentScore >= 50 ? "amber" : "red"}>
                {report?.expertReview ? "Đã hiệu chuẩn (Finalized)" : currentScore >= 70 ? "Đạt yêu cầu (AI)" : "Cần hoàn thiện thêm"}
              </Badge>
            ) : (
              <Badge tone="amber">Đang chờ chấm điểm</Badge>
            )}
          </div>
          <p className="mt-4 line-clamp-3 text-xs leading-5 text-slate">{overallDetail.headline}</p>
          {(aiFeedback?.overallFeedback || currentScore != null) && (
            <button
              type="button"
              onClick={() => setShowOverallDetail(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-navy/15 bg-mist/30 px-2.5 py-1.5 text-[11px] font-bold text-navy transition hover:bg-mist/50"
            >
              <Eye size={13} />
              Xem chi tiết nhận xét
            </button>
          )}

          <div className="mt-6 border-t border-slate/10 pt-4 text-left space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate">Điểm đề xuất từ AI:</span>
              <strong className="text-navy font-mono font-bold">
                {aiFeedback?.suggestedScore != null ? `${Math.round(Number(aiFeedback.suggestedScore))}/100` : "—"}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate">Điểm chuyên gia:</span>
              <strong className="text-navy font-mono font-bold">
                {report?.expertReview?.finalScore != null
                  ? `${Math.round(Number(report.expertReview.finalScore))}/100`
                  : "Chưa chấm"}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate">Độ lệch hiệu chuẩn (Δ):</span>
              <strong
                className={`font-mono font-bold ${
                  overallDelta == null
                    ? "text-slate"
                    : overallDelta > 0
                      ? "text-emerald-700"
                      : overallDelta < 0
                        ? "text-amber-700"
                        : "text-navy"
                }`}
              >
                {formatDelta(overallDelta)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate">Điểm hiển thị:</span>
              <strong className="text-navy font-mono font-bold">
                {report?.finalScore != null ? `${Math.round(Number(report.finalScore))}/100` : currentScore != null ? `${currentScore}/100` : "—"}
              </strong>
            </div>
          </div>
        </Card>

        {/* Knowledge Areas + BABOK Radar Chart (F-RPT-01) */}
        <Card className="p-6 border-slate/15">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-navy">Biểu đồ Radar &amp; 6 Vùng tri thức BABOK® v3</h2>
              <p className="text-[11px] text-slate">
                Tổng hợp điểm tiêu chí rubric theo 6 Knowledge Areas ({report?.expertReview ? "ưu tiên điểm Chuyên gia" : "theo AI Assessor"}).
              </p>
            </div>
            {aiFeedback?.confidence != null && (
              <span className="rounded-full bg-mist/40 px-2.5 py-1 text-[11px] font-bold text-navy">
                Độ tin cậy AI: {Math.round(Number(aiFeedback.confidence) * 100)}%
              </span>
            )}
          </div>

          {babokAreas.length > 0 ? (
            <div className="mt-5 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-center">
              <div className="rounded-xl border border-slate/10 bg-[#f8fafc] p-3">
                <BabokRadarChart
                  compact
                  areas={babokAreas.map((a) => ({ code: a.code, name: a.name, score: a.score }))}
                />
              </div>
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {babokAreas.map((skill) => (
                  <div key={skill.code}>
                    <div className="mb-1.5 flex justify-between gap-2 text-xs font-semibold">
                      <span className="text-navy">
                        {skill.code} — {skill.name}
                      </span>
                      <strong className="shrink-0 font-mono text-navy">
                        {skill.score != null ? `${skill.score}%` : "—"}
                      </strong>
                    </div>
                    <ProgressBar
                      value={skill.score ?? 0}
                      color={
                        skill.score == null
                          ? "#cbd5e1"
                          : skill.score >= 70
                            ? "#102a43"
                            : skill.score >= 60
                              ? "#4f779d"
                              : "#c58b52"
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate">
              {loading
                ? "Đang tải danh mục vùng tri thức BABOK từ cơ sở dữ liệu..."
                : "Chưa có dữ liệu điểm 6 vùng tri thức BABOK cho bài nộp này."}
            </div>
          )}
        </Card>
      </div>

      {/* Score Calibration Matrix: AI vs. Human Expert (F-RPT-02) */}
      <Card className="mt-6 overflow-hidden border-slate/15">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate/10 bg-[#f8fafc] px-6 py-4">
          <div className="flex items-center gap-3">
            <Scale className="text-navy" size={20} />
            <div>
              <h2 className="text-base font-bold text-navy">
                Ma trận hiệu chuẩn điểm số (AI vs. Chuyên gia)
              </h2>
              <p className="text-xs text-slate">
                Đối chiếu song song điểm AI gợi ý và điểm Chuyên gia chính thức kèm độ lệch (Δ = Chuyên gia − AI).
              </p>
            </div>
          </div>
          <Badge tone={report?.expertReview ? "green" : "amber"}>
            {report?.expertReview ? "Đã hiệu chuẩn" : "Đang chờ Chuyên gia chấm"}
          </Badge>
        </div>

        {calibrationRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate/15 bg-white text-[11px] uppercase tracking-wider text-slate">
                <tr>
                  <th className="px-5 py-3">Tiêu chí Rubric</th>
                  <th className="px-4 py-3 text-right">Điểm AI</th>
                  <th className="px-4 py-3 text-right">Điểm Chuyên gia</th>
                  <th className="px-4 py-3 text-right">Độ lệch (Δ)</th>
                  <th className="px-5 py-3">Nhận xét hiệu chuẩn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate/10">
                {calibrationRows.map((row) => (
                  <tr key={row.key} className="hover:bg-[#f8fafc]">
                    <td className="px-5 py-3.5">
                      <span className="font-mono text-[10px] font-bold text-brass">{row.code}</span>
                      <p className="font-semibold text-navy">{row.name}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-navy">
                      {row.aiScore != null ? `${row.aiScore}/${row.maxScore}` : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-navy">
                      {row.expertScore != null ? (
                        `${row.expertScore}/${row.maxScore}`
                      ) : (
                        <span className="font-sans text-[11px] font-normal text-slate">Chưa chấm</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold">
                      <span
                        className={
                          row.delta == null
                            ? "text-slate"
                            : row.delta > 0
                              ? "rounded bg-emerald-50 px-2 py-0.5 text-emerald-700"
                              : row.delta < 0
                                ? "rounded bg-amber-50 px-2 py-0.5 text-amber-700"
                                : "rounded bg-slate-100 px-2 py-0.5 text-navy"
                        }
                      >
                        {formatDelta(row.delta)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-[11px] leading-5 text-slate">
                      {row.expertComment || (row.expertScore == null ? "Chờ Chuyên gia đánh giá." : "Không có nhận xét thêm.")}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate/15 bg-[#f8fafc] font-bold text-navy">
                <tr>
                  <td className="px-5 py-3">Tổng điểm bài nộp (thang 100)</td>
                  <td className="px-4 py-3 text-right font-mono">
                    {aiFeedback?.suggestedScore != null ? `${Math.round(Number(aiFeedback.suggestedScore))}/100` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {report?.expertReview?.finalScore != null
                      ? `${Math.round(Number(report.expertReview.finalScore))}/100`
                      : "Chưa chấm"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    <span
                      className={
                        overallDelta == null
                          ? "text-slate"
                          : overallDelta > 0
                            ? "text-emerald-700"
                            : overallDelta < 0
                              ? "text-amber-700"
                              : "text-navy"
                      }
                    >
                      {formatDelta(overallDelta)}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-[11px] font-normal text-slate">
                    {report?.expertReview?.overallFeedback || "Sau khi Chuyên gia chốt điểm, cột độ lệch Δ sẽ hiển thị tự động."}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="px-6 py-8 text-center text-xs text-slate">
            Chưa có dữ liệu tiêu chí chấm điểm để lập ma trận hiệu chuẩn.
          </div>
        )}
      </Card>

      {/* Observed Criteria / Underlying Competencies */}
      <Card className="mt-6 p-6 border-slate/15">
        <div className="flex items-center gap-3">
          <Eye className="text-navy" size={20} />
          <div>
            <h2 className="text-base font-bold text-navy">Tiêu chí Chấm điểm & Năng lực Cốt lõi (Rubric Criteria)</h2>
            <p className="text-xs text-slate">Năng lực thể hiện qua hành vi đối thoại, tư duy và lập luận phản biện của học viên.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {aiFeedback?.criterionScores && aiFeedback.criterionScores.length > 0 ? (
            aiFeedback.criterionScores.map((crit) => {
              const percent = crit.maxScore > 0 ? Math.round((crit.score / crit.maxScore) * 100) : 0;
              const detail = parseCriterionDetail(crit.comment || crit.evidenceSnippet);
              return (
                <div
                  key={crit.rubricCriterionId}
                  className="flex flex-col rounded-xl border border-slate/15 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <strong className="text-xs font-bold text-navy leading-5">
                      {crit.criterionName} ({crit.criterionCode})
                    </strong>
                    <span className="shrink-0 font-mono text-base font-black text-navy">
                      {crit.score}/{crit.maxScore}
                    </span>
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={percent} />
                  </div>
                  <p className="mt-3 line-clamp-2 text-[11px] leading-5 text-slate">{detail.verdict}</p>
                  {crit.evidenceSnippet && (
                    <p className="mt-2 line-clamp-2 rounded-lg border border-brass/20 bg-[#fbf6ec] px-2.5 py-1.5 text-[11px] italic text-navy/90">
                      Bằng chứng: “{crit.evidenceSnippet}”
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => setDetailCriterion(crit)}
                    className="mt-3 inline-flex items-center gap-1.5 self-start rounded-lg border border-navy/15 bg-mist/30 px-2.5 py-1.5 text-[11px] font-bold text-navy transition hover:bg-mist/50"
                  >
                    <Eye size={13} />
                    Xem chi tiết &amp; bằng chứng
                  </button>
                </div>
              );
            })
          ) : (
            <div className="col-span-full py-8 text-center text-xs text-slate">
              Chưa có chi tiết điểm rubric cho bài nộp này. Hãy kích hoạt &quot;Chạy AI Chấm điểm&quot; để nhận điểm theo tiêu chí.
            </div>
          )}
        </div>
      </Card>

      {/* Strengths & Improvement Opportunities — chỉ năng lực BA, không hiện lỗi hệ thống */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-6 border-slate/15">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="text-emerald-700" size={20} />
            <div>
              <h2 className="text-base font-bold text-navy">Điểm mạnh dựa trên bằng chứng</h2>
              <p className="text-[11px] text-slate">Phỏng vấn trọng tâm · chuyển hóa stakeholder → Docs · bám đề bài</p>
            </div>
          </div>
          <div className="mt-4 space-y-3.5">
            {learnerStrengths.length > 0 ? (
              learnerStrengths.map((str, idx) => (
                <div key={idx} className="rounded-xl border border-emerald-400/20 bg-emerald-50/40 p-4">
                  <strong className="text-xs font-bold text-emerald-900">Điểm mạnh #{idx + 1}</strong>
                  <p className="mt-1 text-xs leading-5 text-emerald-950">{str}</p>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-xs text-slate">
                Chưa có nhận xét điểm mạnh về quá trình BA. Chạy lại AI Chấm điểm sau khi có hội thoại/Docs.
              </div>
            )}
          </div>
        </Card>

        <Card className="p-6 border-slate/15">
          <div className="flex items-center gap-3">
            <Target className="text-brass" size={20} />
            <div>
              <h2 className="text-base font-bold text-navy">Cơ hội cải thiện chuyên môn</h2>
              <p className="text-[11px] text-slate">Gợi ý hành vi elicitation &amp; chất lượng hồ sơ — không gồm lỗi kỹ thuật hệ thống</p>
            </div>
          </div>
          <div className="mt-4 space-y-3.5">
            {learnerWeaknesses.length > 0 ? (
              learnerWeaknesses.map((weak, idx) => (
                <div key={idx} className="rounded-xl border border-amber-400/20 bg-amber-50/40 p-4">
                  <strong className="text-xs font-bold text-amber-900">Cơ hội cải thiện #{idx + 1}</strong>
                  <p className="mt-1 text-xs leading-5 text-amber-950">{weak}</p>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-xs text-slate">
                Chưa có gợi ý cải thiện chuyên môn từ Assessor.
              </div>
            )}
          </div>
        </Card>
      </div>

      {(report?.sprintReviews?.length ?? 0) > 0 && (
        <Card className="mt-6 border-slate/15 p-6">
          <h2 className="text-base font-bold text-navy">Điểm sprint AI trong phiên</h2>
          <p className="mt-0.5 text-xs text-slate">Các sprint đã chốt từ luồng mô phỏng, dùng làm bằng chứng cho báo cáo tổng hợp.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {report!.sprintReviews!.map((sprint) => (
              <div key={sprint.sprintNo} className="rounded-xl border border-slate/15 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs font-bold text-navy">Sprint {sprint.sprintNo}</strong>
                  <Badge tone={sprint.status === "Finalized" ? "green" : "amber"}>
                    {sprint.status}
                    {sprint.score != null ? ` · ${Number(sprint.score).toFixed(1)}` : ""}
                  </Badge>
                </div>
                {(sprint.score != null || sprint.decision || sprint.digest) && (
                  <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] leading-5 text-emerald-950">
                    {sprint.score != null && (
                      <p>
                        Điểm: <strong>{Number(sprint.score).toFixed(1)}</strong>
                      </p>
                    )}
                    {sprint.decision && <p className="mt-0.5">Quyết định: {sprint.decision}</p>}
                    {sprint.digest && <p className="mt-1 whitespace-pre-wrap">{sprint.digest}</p>}
                  </div>
                )}
                <div className="mt-2 rounded-lg border border-slate/15 bg-white p-2.5 text-[11px] leading-5 text-navy">
                  <p className="font-bold">{sprint.chairSpeakerName || "Hội đồng AI"} · Nhận xét</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-800">
                    {sprint.chairReply || "Chưa có nhận xét."}
                  </p>
                </div>
                {(sprint.improvementNotes?.length ?? 0) > 0 && (
                  <div className="mt-2 rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-[11px] leading-5 text-sky-950">
                    <p className="font-bold">Điểm yếu & hướng cải thiện</p>
                    <ul className="mt-1 list-disc pl-4">
                      {sprint.improvementNotes!.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      </div>
      )}

      {detailCriterion ? (
        <CriterionDetailModal
          criterion={detailCriterion}
          onClose={() => setDetailCriterion(null)}
        />
      ) : null}

      {showOverallDetail ? (
        <OverallFeedbackModal
          score={currentScore}
          suggestedScore={aiFeedback?.suggestedScore ?? null}
          expertScore={report?.expertReview?.finalScore ?? null}
          detail={overallDetail}
          onClose={() => setShowOverallDetail(false)}
        />
      ) : null}
    </>
  );
}

function OverallFeedbackModal({
  score,
  suggestedScore,
  expertScore,
  detail,
  onClose,
}: {
  score: number | null;
  suggestedScore: number | null;
  expertScore: number | null;
  detail: ReturnType<typeof parseOverallFeedback>;
  onClose: () => void;
}) {
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="overall-detail-title"
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#d9e4ec] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e2e9ef] bg-[#f8fafc] px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate">Báo cáo tổng thể</p>
            <h3 id="overall-detail-title" className="mt-1 text-sm font-bold text-navy">
              Nhận xét năng lực tổng hợp
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate hover:bg-[#eaf1f7] hover:text-navy"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="rounded-xl border border-slate/15 bg-mist/20 p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate">Điểm hiển thị</p>
                <p className="mt-1 font-mono text-3xl font-black text-navy">{score ?? "—"}</p>
              </div>
              <div className="space-y-1 text-right text-[11px] text-slate">
                <p>
                  AI:{" "}
                  <strong className="font-mono text-navy">
                    {suggestedScore != null ? `${Math.round(Number(suggestedScore))}/100` : "—"}
                  </strong>
                </p>
                <p>
                  Chuyên gia:{" "}
                  <strong className="font-mono text-navy">
                    {expertScore != null ? `${Math.round(Number(expertScore))}/100` : "Chưa chấm"}
                  </strong>
                </p>
              </div>
            </div>
          </div>

          <section className="rounded-xl border border-slate/15 p-4">
            <h4 className="text-[11px] font-bold uppercase tracking-wide text-navy">1. Kết luận</h4>
            <p className="mt-2 text-xs leading-6 text-slate">{detail.headline}</p>
          </section>

          {detail.sections.map((section, idx) => (
            <section key={`${section.label}-${idx}`} className="rounded-xl border border-slate/15 p-4">
              <h4 className="text-[11px] font-bold uppercase tracking-wide text-navy">
                {idx + 2}. {section.label}
              </h4>
              <p className="mt-2 text-xs leading-6 text-slate">{section.body}</p>
            </section>
          ))}

          {detail.systemNote ? (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h4 className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                Ghi chú hệ thống
              </h4>
              <p className="mt-2 text-xs leading-6 text-amber-950">{detail.systemNote}</p>
            </section>
          ) : null}
        </div>

        <div className="border-t border-[#e2e9ef] bg-[#f8fafc] px-5 py-3">
          <Button variant="secondary" size="sm" onClick={onClose} className="ml-auto block">
            Đóng
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function CriterionDetailModal({
  criterion,
  onClose,
}: {
  criterion: AIFeedbackCriterionScoreDto;
  onClose: () => void;
}) {
  const detail = parseCriterionDetail(criterion.comment || criterion.evidenceSnippet);
  const percent =
    criterion.maxScore > 0 ? Math.round((criterion.score / criterion.maxScore) * 100) : 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#132d49]/50 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="criterion-detail-title"
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#d9e4ec] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e2e9ef] bg-[#f8fafc] px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate">Chi tiết tiêu chí</p>
            <h3 id="criterion-detail-title" className="mt-1 text-sm font-bold text-navy">
              {criterion.criterionName}
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-slate">{criterion.criterionCode}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate hover:bg-[#eaf1f7] hover:text-navy"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="rounded-xl border border-slate/15 bg-mist/20 p-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate">Điểm đạt được</p>
                <p className="mt-1 font-mono text-2xl font-black text-navy">
                  {criterion.score}
                  <span className="text-sm font-bold text-slate"> / {criterion.maxScore}</span>
                </p>
              </div>
              <Badge tone={percent >= 80 ? "green" : percent >= 60 ? "amber" : "red"}>
                {percent}%
              </Badge>
            </div>
            <div className="mt-3">
              <ProgressBar value={percent} />
            </div>
          </div>

          <section className="rounded-xl border border-slate/15 p-4">
            <h4 className="text-[11px] font-bold uppercase tracking-wide text-navy">1. Nhận định</h4>
            <p className="mt-2 text-xs leading-6 text-slate">{detail.verdict}</p>
          </section>

          <section className="rounded-xl border border-slate/15 p-4">
            <h4 className="text-[11px] font-bold uppercase tracking-wide text-navy">2. Phân tích theo ý</h4>
            {detail.points.length > 0 ? (
              <ol className="mt-3 space-y-3">
                {detail.points.map((point, idx) => (
                  <li key={`detail-point-${idx}`} className="flex gap-3 text-xs leading-6 text-slate">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy text-[10px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-xs leading-6 text-slate">
                Chưa tách thêm ý phân tích ngoài nhận định tổng quan.
              </p>
            )}
          </section>

          {criterion.evidenceSnippet && (
            <section className="rounded-xl border border-brass/30 bg-[#fbf6ec] p-4">
              <h4 className="text-[11px] font-bold uppercase tracking-wide text-brass">
                3. Bằng chứng trích dẫn (Evidence)
              </h4>
              <p className="mt-2 whitespace-pre-wrap text-xs italic leading-6 text-navy">
                “{criterion.evidenceSnippet}”
              </p>
            </section>
          )}

          <section className="rounded-xl border border-brass/30 bg-[#fff8ee] p-4">
            <h4 className="text-[11px] font-bold uppercase tracking-wide text-brass">
              {criterion.evidenceSnippet ? "4. Gợi ý cải thiện" : "3. Gợi ý cải thiện"}
            </h4>
            <p className="mt-2 text-xs leading-6 text-navy">
              {detail.action || "Tiếp tục đối chiếu tiêu chí này với Docs và bằng chứng phỏng vấn ở vòng làm việc tiếp theo."}
            </p>
          </section>
        </div>

        <div className="border-t border-[#e2e9ef] bg-[#f8fafc] px-5 py-3">
          <Button variant="secondary" size="sm" onClick={onClose} className="ml-auto block">
            Đóng
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
