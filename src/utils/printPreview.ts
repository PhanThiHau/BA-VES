import DOMPurify from "dompurify";

export const PRINT_PREVIEW_EVENT = "baves:print-preview";

export interface PrintPreviewDocument {
  title: string;
  html: string;
}

export function escapePrintHtml(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function requestPrintPreview(title: string, bodyHtml: string, documentStyles = "") {
  const content = DOMPurify.sanitize(bodyHtml, {
    FORBID_TAGS: ["style", "link", "form", "iframe", "object", "embed", "base", "meta"],
    FORBID_ATTR: ["target", "contenteditable", "autofocus"],
  });
  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data: blob:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>${escapePrintHtml(title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    html { background: #e7ebf0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font: 14px/1.55 "Segoe UI", Arial, sans-serif; color: #172b4d; background: white; overflow-wrap: anywhere; }
    h1, h2, h3 { line-height: 1.3; break-after: avoid; }
    img { display: block; max-width: 100%; height: auto; margin: 0.6em auto; break-inside: avoid; }
    table { border-collapse: collapse; width: 100%; margin: 0.8em 0; }
    th, td { border: 1px solid #dfe1e6; padding: 6px 8px; vertical-align: top; }
    th { background: #f4f5f7; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    td p, th p { margin: 0; }
    pre { white-space: pre-wrap; overflow-wrap: anywhere; }
    ul[data-type="taskList"] { list-style: none; padding-inline-start: 0; }
    li[data-type="taskItem"] { display: flex; gap: 0.5em; }
    input { pointer-events: none; }
    ${documentStyles}
    @media screen {
      body { width: min(100%, 210mm); min-height: 297mm; margin: 0 auto; padding: min(5vw, 16mm); }
    }
    @media print {
      html { background: white; }
      body { margin: 0; padding: 0; }
      img { max-height: 250mm; object-fit: contain; }
    }
  </style>
</head>
<body>${content}</body>
</html>`;
  window.dispatchEvent(new CustomEvent<PrintPreviewDocument>(PRINT_PREVIEW_EVENT, { detail: { title, html } }));
}
