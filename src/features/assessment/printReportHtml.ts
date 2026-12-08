import type { CompetencySessionScoreDto } from "../../services/assessmentService";
import { requestPrintPreview } from "../../utils/printPreview";

export { escapePrintHtml } from "../../utils/printPreview";

export function getPrintableCompetencySessions(sessions: CompetencySessionScoreDto[]) {
  return sessions.filter((session) => {
    // Abandoned sessions also have completedAt, and sprint scores aren't final AI assessments.
    const status = String(session.status).trim().toLowerCase();
    return (status === "completed" || status === "2") && Number.isFinite(session.aiSuggestedScore);
  });
}

export function printStructuredReport(title: string, bodyHtml: string): void {
  requestPrintPreview(title, bodyHtml, `
    body { color: #102a43; line-height: 1.5; font-size: 12px; }
    h1 { font-size: 20px; margin: 0 0 4px; color: #102a43; }
    h2 { font-size: 14px; margin: 18px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #d9e4ec; color: #102a43; }
    p { margin: 4px 0; }
    .eyebrow { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #b7791f; }
    .muted { color: #667d93; font-size: 11px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0; }
    .kpi { border: 1px solid #d9e4ec; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .kpi-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #667d93; }
    .kpi-value { font-size: 22px; font-weight: 800; color: #102a43; margin-top: 2px; font-family: Consolas, monospace; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 11px; }
    th, td { border: 1px solid #d9e4ec; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; color: #102a43; }
    .num { text-align: right; font-family: Consolas, monospace; font-weight: 700; white-space: nowrap; }
    .pos { color: #047857; }
    .neg { color: #b45309; }
    .box { border: 1px solid #d9e4ec; border-radius: 8px; padding: 10px 12px; margin: 8px 0; background: #fff; }
    .evidence { background: #fbf6ec; border-left: 3px solid #b7791f; padding: 6px 10px; margin-top: 6px; font-style: italic; font-size: 11px; }
    ul { margin: 6px 0 0 18px; padding: 0; }
    li { margin-bottom: 4px; }
  `);
}
