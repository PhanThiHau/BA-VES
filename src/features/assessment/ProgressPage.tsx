import {
  ArrowRight,
  Download,
  History,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge as AstryxBadge } from "@astryxdesign/core/Badge";
import { Button as AstryxButton } from "@astryxdesign/core/Button";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ProgressBar } from "../../components/ui/ProgressBar";
import type { RouteKey } from "../../types/models";
import { useApp } from "../../contexts/AppContext";
import {
  assessmentService,
  type CompetencyKnowledgeAreaDto,
  type CompetencyProgressDto,
  type CompetencySessionScoreDto,
} from "../../services/assessmentService";
import { artifactService } from "../../services/artifactService";
import { catalogService } from "../../services/catalogService";
import {
  BABOK_KNOWLEDGE_AREAS,
  CRITERION_KNOWLEDGE_AREA,
  resolveBabokAreaMeta,
  resolveCriterionKnowledgeArea,
  sortBabokAreas,
} from "./babokCatalog";
import { BabokRadarChart } from "./BabokRadarChart";
import { escapePrintHtml, printStructuredReport } from "./printReportHtml";

type AreaView = {
  code: string;
  nameVi: string;
  score: number | null;
};

function levelFromScore(score: number | null): { label: string; hint: string } {
  if (score == null) {
    return {
      label: "Chưa định hình",
      hint: "Hoàn thành và chấm ít nhất một phiên để thấy chân dung năng lực.",
    };
  }
  if (score >= 85) {
    return { label: "Vững chắc", hint: "Duy trì phong độ và thử kịch bản khó hơn." };
  }
  if (score >= 70) {
    return { label: "Khá tốt", hint: "Đã có nền tảng — hãy khoét sâu vùng còn thấp." };
  }
  if (score >= 55) {
    return { label: "Đang phát triển", hint: "Cần luyện thêm để các vùng đạt mức ổn định." };
  }
  return { label: "Cần củng cố", hint: "Ưu tiên 1–2 vùng yếu trước khi mở rộng phạm vi." };
}

type CriterionPoint = {
  rubricCriterionId: number;
  criterionCode?: string | null;
  knowledgeAreaCode?: string | null;
  score: number;
  maxScore: number;
};

function knownCriterionArea(criterionCode?: string | null): string | null {
  return CRITERION_KNOWLEDGE_AREA[(criterionCode || "").trim().toUpperCase()] ?? null;
}

/** Điểm chuyên gia giữ số, nhưng lấy mã tiêu chí từ AI nếu bản chuyên gia không map được vùng. */
function placeExpertScore(score: CriterionPoint, aiById: Map<number, CriterionPoint>): CriterionPoint {
  if (knownCriterionArea(score.criterionCode)) return score;
  const twin = aiById.get(score.rubricCriterionId);
  if (twin && knownCriterionArea(twin.criterionCode)) {
    return {
      ...score,
      criterionCode: twin.criterionCode,
      knowledgeAreaCode: twin.knowledgeAreaCode,
    };
  }
  return score;
}

function percentOf(scores: CriterionPoint[]): number | null {
  const usable = scores.filter((score) => Number(score.maxScore) > 0);
  if (!usable.length) return null;
  const total = usable.reduce((sum, score) => sum + Number(score.score), 0);
  const max = usable.reduce((sum, score) => sum + Number(score.maxScore), 0);
  return max > 0 ? (total / max) * 100 : null;
}

type ReportAreas = {
  expertReview?: { criterionScores?: CriterionPoint[] | null } | null;
  aiFeedback?: { criterionScores?: CriterionPoint[] | null } | null;
};

/**
 * Cùng quy tắc với radar nghiệm thu của một scenario:
 * vùng nào có điểm chuyên gia thì dùng điểm đó, vùng không có thì giữ điểm AI.
 */
function areasFromReports(
  base: CompetencyKnowledgeAreaDto[],
  reports: ReportAreas[]
): CompetencyKnowledgeAreaDto[] {
  const buckets = new Map<string, number[]>();
  for (const report of reports) {
    const ai = report.aiFeedback?.criterionScores ?? [];
    const expert = report.expertReview?.criterionScores ?? [];
    const aiById = new Map(ai.map((score) => [score.rubricCriterionId, score]));
    const placedExpert = expert.map((score) => placeExpertScore(score, aiById));
    for (const meta of Object.values(BABOK_KNOWLEDGE_AREAS)) {
      const expertMatches = placedExpert.filter(
        (score) => resolveCriterionKnowledgeArea(score.criterionCode, score.knowledgeAreaCode) === meta.code
      );
      const aiMatches = ai.filter(
        (score) => resolveCriterionKnowledgeArea(score.criterionCode, score.knowledgeAreaCode) === meta.code
      );
      const matches = expertMatches.length > 0 ? expertMatches : aiMatches;
      const percent = percentOf(matches);
      if (percent == null) continue;
      const list = buckets.get(meta.code) ?? [];
      list.push(percent);
      buckets.set(meta.code, list);
    }
  }

  const byCode = new Map(base.map((area) => [area.code.trim().toUpperCase(), area]));
  const catalog: CompetencyKnowledgeAreaDto[] = Object.values(BABOK_KNOWLEDGE_AREAS).map((meta) => {
    const existing = byCode.get(meta.code);
    const samples = buckets.get(meta.code);
    if (!samples?.length) {
      return {
        code: meta.code,
        name: existing?.name || meta.nameVi,
        averageScore: null,
        evidenceCount: 0,
        description: existing?.description,
        taskCodes: existing?.taskCodes,
      };
    }
    const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    return {
      code: meta.code,
      name: existing?.name || meta.nameVi,
      averageScore: Math.round(average * 10) / 10,
      evidenceCount: samples.length,
      description: existing?.description,
      taskCodes: existing?.taskCodes,
    };
  });

  for (const area of base) {
    const code = area.code.trim().toUpperCase();
    if (catalog.some((item) => item.code === code)) continue;
    const samples = buckets.get(code);
    catalog.push(
      samples?.length
        ? {
            ...area,
            averageScore: Math.round((samples.reduce((sum, value) => sum + value, 0) / samples.length) * 10) / 10,
            evidenceCount: samples.length,
          }
        : { ...area, averageScore: null, evidenceCount: 0 }
    );
  }

  return catalog;
}

function toAreaViews(areas: CompetencyKnowledgeAreaDto[]): AreaView[] {
  return sortBabokAreas(areas).map((area) => {
    const meta = resolveBabokAreaMeta(area.code, area.name);
    return {
      code: meta.code,
      nameVi: meta.nameVi,
      score: area.averageScore != null ? Math.round(Number(area.averageScore)) : null,
    };
  });
}

async function submissionIdsForProgress(progressRes: CompetencyProgressDto): Promise<number[]> {
  const recovered = await Promise.all(
    (progressRes.sessions ?? []).map(async (session) => {
      if (session.latestSubmissionId != null && session.latestSubmissionId > 0) {
        return session.latestSubmissionId;
      }
      if (!session.sessionId) return null;
      try {
        const list = await artifactService.getSessionSubmissions(session.sessionId);
        if (!list?.length) return null;
        const latest = [...list].sort(
          (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime() || b.id - a.id
        )[0];
        return latest?.id ?? null;
      } catch {
        return null;
      }
    })
  );
  return [...new Set(recovered.filter((id): id is number => id != null && id > 0))];
}

function isCompletedSession(ses: CompetencySessionScoreDto): boolean {
  const status = String(ses.status || "").toLowerCase();
  return status.includes("completed") || status === "2" || ses.completedAt != null;
}

function isAcceptedAiGradedSession(ses: CompetencySessionScoreDto): boolean {
  return isCompletedSession(ses) && ses.aiSuggestedScore != null && Number.isFinite(Number(ses.aiSuggestedScore));
}

export function ProgressPage({ navigate }: { navigate: (route: RouteKey) => void }) {
  const { setCurrentSubmissionId, openSessionWorkspace } = useApp();
  const [progress, setProgress] = useState<CompetencyProgressDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [scenarioTitles, setScenarioTitles] = useState<Record<number, string>>({});

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [progressRes, scenarios] = await Promise.all([
          assessmentService.getCompetencyProgress(),
          catalogService.getScenarios(undefined, true).catch(() => []),
        ]);
        const submissionIds = await submissionIdsForProgress(progressRes);
        const reports = (
          await Promise.all(submissionIds.map((id) => assessmentService.getFinalReport(id).catch(() => null)))
        ).filter((report): report is NonNullable<typeof report> => report != null);
        const usable = reports.filter(
          (report) =>
            (report.expertReview?.criterionScores?.length ?? 0) > 0 ||
            (report.aiFeedback?.criterionScores?.length ?? 0) > 0
        );
        setProgress(
          usable.length > 0
            ? {
                ...progressRes,
                knowledgeAreas: areasFromReports(progressRes.knowledgeAreas ?? [], usable),
              }
            : progressRes
        );
        const titles: Record<number, string> = {};
        for (const sc of scenarios || []) {
          const vid = sc.publishedVersionId ?? sc.id;
          if (vid) titles[vid] = sc.title;
        }
        setScenarioTitles(titles);
      } catch (err) {
        console.warn("Chưa tải được hồ sơ năng lực:", err);
        setProgress(null);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const averageScore =
    progress?.averageDisplayScore != null ? Math.round(Number(progress.averageDisplayScore)) : null;
  const averageRawScore =
    progress?.averageRawScore != null ? Math.round(Number(progress.averageRawScore)) : null;
  const sessions = (progress?.sessions ?? []).filter(isAcceptedAiGradedSession);
  const areas = useMemo(() => toAreaViews(progress?.knowledgeAreas ?? []), [progress]);
  const level = levelFromScore(averageScore);

  const difficultyLabel = (value?: string | null) => {
    const key = (value || "").toLowerCase();
    if (key === "beginner") return "Cơ bản";
    if (key === "intermediate") return "Trung cấp";
    if (key === "advanced") return "Nâng cao";
    return value || "—";
  };

  const openRecentSession = (ses: CompetencySessionScoreDto) => {
    void openSessionWorkspace(
      ses.sessionId,
      ses.scenarioVersionId,
      scenarioTitles[ses.scenarioVersionId] || `Kịch bản #${ses.scenarioVersionId}`
    );
    setCurrentSubmissionId(ses.latestSubmissionId ?? null);
    if (ses.latestSubmissionId) {
      navigate("assessment");
      return;
    }
    navigate(isCompletedSession(ses) ? "simulation-history" : "simulation");
  };

  const scoredAreas = areas.filter((a) => a.score != null) as Array<AreaView & { score: number }>;
  const strengths = [...scoredAreas].sort((a, b) => b.score - a.score).slice(0, 2);
  const strengthCodes = new Set(strengths.map((s) => s.code));
  const weakest = [...scoredAreas]
    .sort((a, b) => a.score - b.score)
    .filter((a) => !strengthCodes.has(a.code) || scoredAreas.length <= 2)
    .slice(0, 2);
  const unscored = areas.filter((a) => a.score == null);
  const improveList = [...weakest, ...unscored].slice(0, 3);

  const coveredCount = scoredAreas.length;
  const focusArea = improveList[0] ?? null;

  const exportPdf = () => {
    if (!progress) return;
    const areaRowsHtml = areas
      .map(
        (a) =>
          `<tr><td><strong>${escapePrintHtml(a.code)}</strong> — ${escapePrintHtml(a.nameVi)}</td><td class="num">${a.score != null ? `${a.score}%` : "Chưa có"}</td></tr>`
      )
      .join("");
    const sessionRowsHtml = sessions
      .map((ses) => {
        const ai = ses.aiSuggestedScore != null ? `${Math.round(Number(ses.aiSuggestedScore))}` : "—";
        const exp = ses.expertFinalScore != null ? `${Math.round(Number(ses.expertFinalScore))}` : "—";
        const delta =
          ses.aiSuggestedScore != null && ses.expertFinalScore != null
            ? Math.round(Number(ses.expertFinalScore)) - Math.round(Number(ses.aiSuggestedScore))
            : null;
        const deltaStr = delta == null ? "—" : delta > 0 ? `+${delta}` : String(delta);
        const adj = ses.adjustedScore != null ? `${Math.round(Number(ses.adjustedScore))}/100` : ses.displayScore != null ? `${Math.round(Number(ses.displayScore))}/100` : "—";
        return `<tr>
          <td><strong>SES-${String(ses.sessionId).padStart(4, "0")}</strong> · ${escapePrintHtml(scenarioTitles[ses.scenarioVersionId] || `Kịch bản #${ses.scenarioVersionId}`)} (Lần ${ses.attemptNo})</td>
          <td>${escapePrintHtml(difficultyLabel(ses.scenarioDifficulty))}</td>
          <td class="num">${escapePrintHtml(ai)}</td>
          <td class="num">${escapePrintHtml(exp)}</td>
          <td class="num">${escapePrintHtml(deltaStr)}</td>
          <td class="num">${escapePrintHtml(adj)}</td>
        </tr>`;
      })
      .join("");

    const bodyHtml = `
      <div class="eyebrow">BA-VES · Hồ sơ năng lực dọc theo chuẩn BABOK® v3</div>
      <h1>Chân dung &amp; Tiến bộ Năng lực BA</h1>
      <p class="muted">Ngày xuất: ${escapePrintHtml(new Date().toLocaleString("vi-VN"))} · Mức năng lực: ${escapePrintHtml(level.label)}</p>
      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-label">Điểm năng lực điều chỉnh</div><div class="kpi-value">${averageScore != null ? `${averageScore}/100` : "—"}</div></div>
        <div class="kpi"><div class="kpi-label">Phiên hoàn thành</div><div class="kpi-value">${progress.completedSessions}/${progress.totalSessions}</div></div>
        <div class="kpi"><div class="kpi-label">Vùng BABOK đã có điểm</div><div class="kpi-value">${coveredCount}/6</div></div>
      </div>
      <h2>1. Điểm theo 6 vùng tri thức BABOK® v3</h2>
      <table><thead><tr><th>Vùng tri thức</th><th class="num">Điểm trung bình</th></tr></thead><tbody>${areaRowsHtml}</tbody></table>
      <h2>2. Lịch sử tiến bộ &amp; hiệu chuẩn qua các phiên</h2>
      ${
        sessions.length > 0
          ? `<table><thead><tr><th>Phiên / Kịch bản</th><th>Độ khó</th><th class="num">AI</th><th class="num">Chuyên gia</th><th class="num">Δ</th><th class="num">Điều chỉnh</th></tr></thead><tbody>${sessionRowsHtml}</tbody></table>`
          : `<p class="muted">Chưa có phiên nào đã nghiệm thu và được AI chấm.</p>`
      }
    `;
    printStructuredReport("Hồ sơ năng lực BA-VES", bodyHtml);
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2.5">
        <AstryxButton
          label="Lịch sử mô phỏng"
          variant="secondary"
          size="sm"
          icon={<History size={14} />}
          onClick={() => navigate("simulation-history")}
        />
        <AstryxButton
          label="Xuất PDF"
          variant="secondary"
          size="sm"
          icon={<Download size={14} />}
          isDisabled={!progress}
          onClick={exportPdf}
        />
        <AstryxButton
          label="Luyện tiếp"
          variant="primary"
          size="sm"
          icon={<ArrowRight size={14} />}
          onClick={() => navigate("scenarios")}
        />
      </div>

      <div className="space-y-5">
        {/* Snapshot */}
        <section className="reveal-up learner-hero-sheen relative overflow-hidden rounded-2xl border border-slate/15 bg-gradient-to-br from-navy via-navy to-[#1a3a5c] p-5 text-white shadow-[0_18px_40px_-22px_rgba(16,42,67,0.55)] sm:p-6">
          <div
            className="pointer-events-none absolute -right-10 top-0 h-36 w-36 rounded-full bg-brass/20 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative z-10 grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                Mức năng lực hiện tại
              </p>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <strong className="font-display text-4xl font-black tracking-tight sm:text-5xl">
                  {loading ? "…" : averageScore != null ? averageScore : "—"}
                </strong>
                <span className="mb-1 text-sm text-white/70">/ 100</span>
                <AstryxBadge
                  variant="warning"
                  label={loading ? "Đang tải" : level.label}
                />
              </div>
              <p className="mt-2 max-w-xl text-sm text-white/75">{level.hint}</p>
              <p className="mt-2 max-w-xl text-[11px] leading-5 text-white/60">
                Điểm đã điều chỉnh theo độ khó kịch bản: Cơ bản ×0.80 · Trung cấp ×0.92 · Nâng cao ×1.00
                {averageRawScore != null && averageScore != null && averageRawScore !== averageScore
                  ? ` (điểm thô trung bình ${averageRawScore} → năng lực ${averageScore}).`
                  : "."}{" "}
                Làm tốt scenario khó đóng góp nhiều hơn scenario dễ.
              </p>

              <div className="mt-5 flex flex-wrap gap-4 text-xs">
                <div>
                  <span className="block text-white/50">Phiên hoàn thành</span>
                  <strong className="mt-0.5 block font-mono text-base">
                    {progress?.completedSessions ?? 0}/{progress?.totalSessions ?? 0}
                  </strong>
                </div>
                <div>
                  <span className="block text-white/50">Vùng đã có điểm</span>
                  <strong className="mt-0.5 block font-mono text-base">{coveredCount}/6</strong>
                </div>
                <div>
                  <span className="block text-white/50">Đã chấm</span>
                  <strong className="mt-0.5 block font-mono text-base">
                    {sessions.filter((s) => s.displayScore != null).length} phiên
                  </strong>
                </div>
              </div>

              {focusArea && (
                <div className="mt-5 inline-flex flex-wrap items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs">
                  <Target size={14} className="text-brass" />
                  <span>
                    Ưu tiên tiếp theo:{" "}
                    <strong>
                      {focusArea.code} — {focusArea.nameVi}
                    </strong>
                    {focusArea.score != null ? ` (${focusArea.score}%)` : " (chưa có điểm)"}
                  </span>
                  <Button
                    onClick={() => navigate("scenarios")}
                    className="ml-1 h-7 gap-1 bg-brass px-2.5 text-[11px] font-bold text-navy hover:bg-brass/90"
                  >
                    Chọn kịch bản <ArrowRight size={12} />
                  </Button>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white/95 p-4 text-navy shadow-inner">
              {areas.length > 0 ? (
                <BabokRadarChart areas={areas.map((a) => ({ code: a.code, name: a.nameVi, score: a.score }))} />
              ) : (
                <p className="py-10 text-center text-xs text-slate">
                  {loading ? "Đang tải bản đồ năng lực…" : "Chưa có dữ liệu vùng tri thức."}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Strengths / Improve */}
        <section className="reveal-up reveal-delay-1 grid gap-4 md:grid-cols-2">
          <Card className="border-emerald-200/70 bg-emerald-50/40 p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-600/15 text-emerald-700">
                <Zap size={16} />
              </span>
              <h2 className="text-sm font-bold text-navy">Điểm mạnh — phát huy</h2>
            </div>
            <div className="mt-4 space-y-3">
              {strengths.length > 0 ? (
                strengths.map((area) => (
                  <div key={area.code} className="flex items-center justify-between gap-3">
                    <div>
                      <strong className="text-xs font-bold text-navy">
                        {area.code} — {area.nameVi}
                      </strong>
                    </div>
                    <span className="font-mono text-sm font-bold text-emerald-700">{area.score}%</span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate">
                  Chưa đủ điểm để nhận diện điểm mạnh. Hoàn thành thêm phiên đã chấm.
                </p>
              )}
            </div>
          </Card>

          <Card className="border-amber-200/80 bg-amber-50/35 p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-500/15 text-amber-700">
                <TrendingUp size={16} />
              </span>
              <h2 className="text-sm font-bold text-navy">Cần cải thiện</h2>
            </div>
            <div className="mt-4 space-y-3">
              {improveList.length > 0 ? (
                improveList.map((area) => (
                  <div key={area.code} className="flex items-center justify-between gap-3">
                    <strong className="text-xs font-bold text-navy">
                      {area.code} — {area.nameVi}
                    </strong>
                    <span className="font-mono text-sm font-bold text-amber-700">
                      {area.score != null ? `${area.score}%` : "Chưa có"}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate">Chưa có gợi ý cải thiện — hãy bắt đầu một phiên mô phỏng.</p>
              )}
            </div>
          </Card>
        </section>

        {/* KA bars + trend */}
        <section className="reveal-up reveal-delay-2 grid gap-4 xl:grid-cols-2">
          <Card className="border-slate/15 p-5">
            <h2 className="text-sm font-bold text-navy">Sáu vùng tri thức</h2>
            <div className="mt-4 space-y-3.5">
              {areas.length > 0 ? (
                areas.map((area) => {
                  const isStrength = strengths.some((s) => s.code === area.code);
                  const isFocus = focusArea?.code === area.code;
                  return (
                    <div key={area.code}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-navy">
                          {area.code} — {area.nameVi}
                          {isStrength ? (
                            <span className="ml-2 text-[10px] font-bold text-emerald-700">Mạnh</span>
                          ) : null}
                          {isFocus ? (
                            <span className="ml-2 text-[10px] font-bold text-amber-700">Ưu tiên</span>
                          ) : null}
                        </span>
                        <span className="font-mono text-xs font-bold text-navy">
                          {area.score != null ? `${area.score}%` : "—"}
                        </span>
                      </div>
                      <ProgressBar
                        value={area.score ?? 0}
                        color={isStrength ? "#047857" : isFocus ? "#b45309" : "#102a43"}
                      />
                    </div>
                  );
                })
              ) : (
                <p className="py-6 text-center text-xs text-slate">
                  {loading ? "Đang tải…" : "Chưa có dữ liệu vùng tri thức."}
                </p>
              )}
            </div>
          </Card>

          <Card className="border-slate/15 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-navy">Xu hướng gần đây</h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate">
                <Sparkles size={12} /> {sessions.length} phiên
              </span>
            </div>
            <div className="mt-4 max-h-60 space-y-2 overflow-y-auto pr-1">
              {sessions.slice(0, 10).map((ses) => {
                const done = isCompletedSession(ses);
                const ai = ses.aiSuggestedScore != null ? Math.round(Number(ses.aiSuggestedScore)) : null;
                const exp = ses.expertFinalScore != null ? Math.round(Number(ses.expertFinalScore)) : null;
                return (
                  <button
                    key={ses.sessionId}
                    type="button"
                    onClick={() => openRecentSession(ses)}
                    className="learner-surface flex w-full items-center justify-between gap-3 rounded-lg border border-slate/10 bg-white px-3 py-2.5 text-left"
                  >
                    <div>
                      <span className="font-mono text-[10px] font-bold text-brass">
                        SES-{String(ses.sessionId).padStart(4, "0")}
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold text-navy">
                        {scenarioTitles[ses.scenarioVersionId] || `Kịch bản #${ses.scenarioVersionId}`}
                        {" · "}Lần {ses.attemptNo}
                        {" · "}
                        {difficultyLabel(ses.scenarioDifficulty)}
                      </span>
                      {(ai != null || exp != null) && (
                        <span className="mt-0.5 block font-mono text-[10px] text-slate">
                          AI: {ai != null ? `${ai}` : "—"} · Chuyên gia: {exp != null ? `${exp}` : "Chờ"}
                          {ai != null && exp != null
                            ? ` · Δ ${exp - ai > 0 ? `+${exp - ai}` : exp - ai}`
                            : ""}
                        </span>
                      )}
                    </div>
                    <Badge tone={ses.adjustedScore != null || ses.displayScore != null ? "green" : done ? "amber" : "gray"}>
                      {ses.adjustedScore != null
                        ? `${Math.round(Number(ses.adjustedScore))}/100`
                        : ses.displayScore != null
                          ? `${Math.round(Number(ses.displayScore))}/100`
                          : done
                            ? "Đã nghiệm thu"
                            : "Đang làm"}
                    </Badge>
                  </button>
                );
              })}
              {sessions.length === 0 && (
                <p className="py-4 text-center text-xs text-slate">
                  {loading ? "Đang tải…" : "Chưa có phiên nào đã nghiệm thu và được AI chấm."}
                </p>
              )}
            </div>
          </Card>
        </section>

      </div>
    </>
  );
}
