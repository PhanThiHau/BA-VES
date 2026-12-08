import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, FileText, Loader2, Plus, Save, Send, Trash2 } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { artifactService, type ArtifactTemplateDto } from "../../services/artifactService";
import { systemConfirm } from "../../utils/systemConfirm";
import { toast } from "../../utils/systemToast";
import { reloadTemplateCatalog } from "../instructor/components/SprintTemplateAttach";
import { TemplateContentEditor } from "./TemplateContentEditor";
import {
  artifactTypeLabel, artifactTypes, documentPayload, newTemplate, nextCloneCode,
  sortTemplates, statusLabel, templateCode, templateStatus, templateToDraft, validateTemplateDraft,
  type TemplateDraft,
} from "./templateAuthoring";

type Panel = "scaffold" | "sample" | "checklist" | "settings";
const panels: Array<{ key: Panel; label: string }> = [
  { key: "scaffold", label: "Khung tài liệu" },
  { key: "sample", label: "Bài mẫu" },
  { key: "checklist", label: "Checklist" },
  { key: "settings", label: "Thông tin mẫu" },
];
const fieldClass = "mt-1 w-full rounded-lg border border-slate/25 bg-white px-3 py-2 text-sm text-navy focus:border-navy focus:outline-none disabled:bg-offwhite";

function errorText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function ArtifactTemplateWorkspace() {
  const [catalog, setCatalog] = useState<ArtifactTemplateDto[]>([]);
  const [selected, setSelected] = useState<ArtifactTemplateDto | null>(null);
  const [draft, setDraft] = useState<TemplateDraft>(newTemplate);
  const [panel, setPanel] = useState<Panel>("scaffold");
  const [generation, setGeneration] = useState(0);
  const [search, setSearch] = useState("");
  const templateListRef = useRef<HTMLUListElement>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"save" | "publish" | "remove" | null>(null);

  const state = selected ? templateStatus(selected) : "Draft";
  const readOnly = state !== "Draft";
  const disabled = readOnly || busy !== null;

  function openTemplate(template: ArtifactTemplateDto | null, cloneCode?: string, resetPanel = true) {
    setSelected(cloneCode ? null : template);
    setDraft(template ? templateToDraft(template, cloneCode) : newTemplate());
    setGeneration((prev) => prev + 1);
    setDirty(!!cloneCode);
    setError(null);
    if (resetPanel) setPanel("scaffold");
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    artifactService.getTemplates()
      .then((result) => {
        if (!active) return;
        const sorted = sortTemplates(result);
        setCatalog(sorted);
        openTemplate(sorted[0] ?? null);
      })
      .catch((err) => {
        if (active) setLoadError(errorText(err, "Không tải được thư viện hồ sơ mẫu."));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? catalog.filter((template) =>
      `${templateCode(template)} ${template.name} ${artifactTypeLabel(template.artifactType)}`.toLowerCase().includes(query)
    ) : catalog;
  }, [catalog, search]);

  function change<K extends keyof TemplateDraft>(key: K, value: TemplateDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  async function switchTemplate(template: ArtifactTemplateDto | null, cloneCode?: string) {
    if (busy || (template && template.id === selected?.id && !cloneCode)) return;
    if (dirty && !await systemConfirm("Các thay đổi chưa lưu sẽ bị bỏ.", {
      title: "Rời mẫu đang soạn?", confirmLabel: "Bỏ thay đổi",
    })) return;
    openTemplate(template, cloneCode);
  }

  function store(template: ArtifactTemplateDto) {
    setCatalog((current) => sortTemplates([...current.filter((item) => item.id !== template.id), template]));
    openTemplate(template, undefined, false);
  }

  async function save(publish: boolean) {
    if (disabled) return;
    const validation = validateTemplateDraft(draft, !selected, catalog);
    if (validation) {
      setError(validation);
      if (!draft.code.trim() || draft.name.trim().length < 3) setPanel("settings");
      return;
    }

    setBusy(publish ? "publish" : "save");
    setError(null);
    let draftSaved = false;
    try {
      const payload = {
        name: draft.name.trim(),
        artifactType: draft.artifactType,
        description: draft.description.trim() || undefined,
        document: documentPayload(draft),
        sections: draft.sections,
      };
      if (selected) {
        const updated = await artifactService.updateTemplate(selected.id, payload);
        store(updated);
        draftSaved = true;
        if (publish) store(await artifactService.publishTemplate(updated.id));
      } else {
        store(await artifactService.createTemplate({
          ...payload, code: draft.code.trim().toUpperCase(), publishImmediately: publish,
        }));
      }
      if (publish) void reloadTemplateCatalog();
      toast.success(publish ? "Đã ban hành hồ sơ mẫu." : "Đã lưu bản nháp.");
    } catch (err) {
      const message = errorText(err, "Không lưu được hồ sơ mẫu.");
      setError(draftSaved && publish ? `Đã lưu bản nháp nhưng chưa ban hành: ${message}` : message);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!selected || busy || state === "Archived") return;
    const code = templateCode(selected);
    const archive = state === "Published";
    if (!await systemConfirm(archive
      ? `Mẫu ${code} sẽ không còn xuất hiện trong danh sách mẫu có thể gắn vào Sprint.`
      : `Bản nháp ${code} và các thay đổi chưa lưu sẽ bị xóa vĩnh viễn.`, {
      title: archive ? "Lưu trữ hồ sơ mẫu?" : "Xóa bản nháp?",
      confirmLabel: archive ? "Lưu trữ mẫu" : "Xóa bản nháp",
      tone: archive ? "warning" : "error",
    })) return;

    setBusy("remove");
    setError(null);
    try {
      await artifactService.removeTemplate(selected.id);
      if (archive) {
        store({ ...selected, status: "Archived" });
        void reloadTemplateCatalog();
      } else {
        const remaining = catalog.filter((template) => template.id !== selected.id);
        setCatalog(remaining);
        openTemplate(remaining[0] ?? null);
      }
      toast.success(archive ? "Đã lưu trữ hồ sơ mẫu." : "Đã xóa bản nháp.");
    } catch (err) {
      setError(errorText(err, "Không thể xóa hoặc lưu trữ hồ sơ mẫu."));
    } finally {
      setBusy(null);
    }
  }

  function changeChecklist(items: TemplateDraft["checklist"]) {
    setDraft((current) => ({ ...current, checklist: items, checklistJson: items.length ? JSON.stringify(items) : null }));
    setDirty(true);
  }

  function addSection() {
    const existing = new Set(draft.sections.map((item) => item.sectionKey.trim().toUpperCase()));
    let index = draft.sections.length + 1;
    while (existing.has(`SEC-${index}`)) index++;
    change("sections", [...draft.sections, { sectionKey: `SEC-${index}`, title: "", displayOrder: draft.sections.length + 1, isRequired: true }]);
  }

  return (
    <section className="space-y-4 pb-8" aria-labelledby="template-workspace-title">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <section>
          <h1 id="template-workspace-title" className="text-xl font-bold text-navy">Hồ sơ mẫu</h1>
          <p className="mt-1 text-sm text-slate">Soạn tài liệu chuẩn cho học viên. Sau khi ban hành, mẫu có thể được gắn vào Sprint.</p>
        </section>
        <Button type="button" disabled={loading || !!loadError || !!busy} onClick={() => void switchTemplate(null)}>
          <Plus size={16} /> Tạo mẫu mới
        </Button>
      </header>

      {loadError ? (
        <section role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {loadError}
          <Button type="button" variant="secondary" onClick={() => setRefresh((n) => n + 1)}>Tải lại</Button>
        </section>
      ) : loading ? (
        <p role="status" className="flex items-center gap-2 p-4 text-sm text-slate"><Loader2 size={16} className="animate-spin" /> Đang tải hồ sơ mẫu…</p>
      ) : (
        <section className="grid items-start gap-4 lg:grid-cols-4" aria-label="Không gian soạn hồ sơ mẫu">
          {/* Leave room for the app header (h-14) and the top/bottom gaps (3 each). */}
          <aside className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate/20 bg-white lg:sticky lg:top-3 lg:max-h-[calc(100dvh-5rem)]">
            <header className="shrink-0 space-y-2 border-b border-slate/15 p-3">
              <h2 className="text-sm font-bold text-navy">Thư viện mẫu</h2>
              <input aria-label="Tìm mã hoặc tên mẫu" type="search" className={fieldClass} value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  if (templateListRef.current) templateListRef.current.scrollTop = 0;
                }} placeholder="Tìm mã hoặc tên mẫu…" />
            </header>
            {/* Five h-20 rows fit before the catalog scrolls. */}
            <ul ref={templateListRef} className="min-h-0 max-h-100 overflow-y-auto divide-y divide-slate/10">
              {visible.map((template) => {
                const code = templateCode(template);
                const status = templateStatus(template);
                const active = template.id === selected?.id;
                return (
                  <li key={template.id} className="h-20">
                    <button type="button" disabled={!!busy} aria-current={active ? "true" : undefined}
                      className={`flex h-full w-full flex-col justify-center gap-1 px-3 text-left hover:bg-mist/35 ${active ? "bg-mist/55" : ""}`}
                      onClick={() => void switchTemplate(template)}>
                      <p className="flex w-full items-center justify-between gap-1">
                        <strong className="truncate font-mono text-xs text-navy" title={code}>{code}</strong>
                        <Badge className="shrink-0" tone={status === "Draft" ? "amber" : status === "Published" ? "green" : "navy"}>
                          {statusLabel[status]}
                        </Badge>
                      </p>
                      <p className="line-clamp-2 w-full break-words text-sm leading-tight font-medium text-navy" title={template.name}>{template.name}</p>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!visible.length && <p className="p-3 text-sm text-slate">Không có mẫu phù hợp.</p>}
          </aside>

          <section className="min-w-0 overflow-hidden rounded-xl border border-slate/20 bg-white lg:col-span-3" aria-label="Tài liệu mẫu đang mở">
            <header className="space-y-3 border-b border-slate/15 p-4">
              <section className="flex flex-wrap items-start justify-between gap-3">
                <section>
                  <h2 className="flex items-center gap-2 break-words text-base font-bold text-navy">
                    <FileText size={17} className="shrink-0" /> {draft.name.trim() || "Hồ sơ mẫu mới"}
                  </h2>
                  <p className="mt-1 text-xs text-slate">
                    {[selected ? templateCode(selected) : null, statusLabel[state], dirty ? "Có thay đổi chưa lưu" : null].filter(Boolean).join(" · ")}
                  </p>
                </section>
                <section className="flex flex-wrap gap-2" aria-label="Thao tác với hồ sơ mẫu">
                  {selected && state !== "Archived" && (
                    <Button type="button" size="sm" variant="ghost" disabled={!!busy} onClick={() => void remove()}>
                      <Trash2 size={14} /> {state === "Published" ? "Lưu trữ" : "Xóa bản nháp"}
                    </Button>
                  )}
                  {readOnly && selected ? (
                    <Button type="button" size="sm" disabled={!!busy}
                      onClick={() => void switchTemplate(selected, nextCloneCode(selected, catalog))}>
                      <Copy size={14} /> Nhân bản để soạn
                    </Button>
                  ) : (
                    <>
                      <Button type="button" size="sm" variant="secondary" disabled={!!busy} onClick={() => void save(false)}>
                        {busy === "save" ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Lưu bản nháp
                      </Button>
                      <Button type="button" size="sm" disabled={!!busy} onClick={() => void save(true)}>
                        {busy === "publish" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Ban hành
                      </Button>
                    </>
                  )}
                </section>
              </section>
              {readOnly && <p className="text-xs text-slate">Mẫu ở chế độ chỉ xem. Hãy nhân bản để sửa nội dung trong một bản nháp mới.</p>}
              <nav className="flex flex-wrap gap-2" aria-label="Các phần của hồ sơ mẫu">
                {panels.map(({ key, label }) => (
                  <Button key={key} type="button" size="sm" aria-pressed={panel === key}
                    variant={panel === key ? "primary" : "secondary"} onClick={() => setPanel(key)}>
                    {label}
                  </Button>
                ))}
              </nav>
              {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
            </header>

            <section className="space-y-3 p-4">
              {(panel === "scaffold" || panel === "sample") && (
                <>
                  {!selected && (
                    <section className="grid gap-3 sm:grid-cols-2" aria-label="Thông tin cơ bản">
                      <label className="text-xs font-semibold text-navy">Mã mẫu
                        <input className={fieldClass} maxLength={60} value={draft.code} disabled={disabled}
                          onChange={(event) => change("code", event.target.value.toUpperCase())} placeholder="VD: DEL-09" />
                      </label>
                      <label className="text-xs font-semibold text-navy">Tên mẫu
                        <input className={fieldClass} maxLength={200} value={draft.name} disabled={disabled}
                          onChange={(event) => change("name", event.target.value)} placeholder="VD: Tài liệu yêu cầu nghiệp vụ" />
                      </label>
                    </section>
                  )}
                  <p className="text-xs text-slate">{panel === "scaffold"
                    ? "Đây là tài liệu khởi đầu khi học viên áp dụng mẫu."
                    : "Bài mẫu là tài liệu đã điền để học viên tham khảo. Có thể để trống."}</p>
                  {panel === "sample" && !draft.sample && draft.scaffold && !disabled && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => {
                      change("sample", draft.scaffold);
                      setGeneration((n) => n + 1);
                    }}><Copy size={14} /> Sao chép khung sang bài mẫu</Button>
                  )}
                  <TemplateContentEditor key={`${generation}-${panel}`} html={draft[panel]} readOnly={disabled}
                    label={panel === "scaffold" ? "Nội dung khung tài liệu" : "Nội dung bài mẫu"}
                    onChange={(html) => change(panel, html)} />
                </>
              )}

              {panel === "checklist" && (
                <>
                  <p className="text-sm text-slate">Checklist xuất hiện trong phần hướng dẫn bên cạnh tài liệu của học viên.</p>
                  {draft.checklist.map((item, index) => (
                    <fieldset key={`${item.id}-${index}`} disabled={disabled} className="space-y-2 rounded-lg border border-slate/20 p-3">
                      <legend className="px-1 text-xs font-semibold text-navy">Mục {index + 1}</legend>
                      {([
                        ["title", "Tiêu đề"], ["description", "Hướng dẫn"], ["rubricHint", "Gợi ý tiêu chí"],
                      ] as const).map(([field, label]) => (
                        <label key={field} className="block text-xs font-semibold text-navy">{label}
                          <input className={fieldClass} value={item[field]}
                            onChange={(event) => changeChecklist(draft.checklist.map((entry, i) => i === index ? { ...entry, [field]: event.target.value } : entry))} />
                        </label>
                      ))}
                      {!disabled && <Button type="button" size="sm" variant="ghost" onClick={() =>
                        changeChecklist(draft.checklist.filter((_, i) => i !== index))}>Gỡ mục {index + 1}</Button>}
                    </fieldset>
                  ))}
                  {!disabled && <Button type="button" size="sm" variant="secondary" onClick={() =>
                    changeChecklist([...draft.checklist, { id: crypto.randomUUID(), title: "", description: "", rubricHint: "", snippetHtml: "" }])
                  }><Plus size={14} /> Thêm mục checklist</Button>}
                </>
              )}

              {panel === "settings" && (
                <fieldset disabled={disabled} className="space-y-4">
                  <section className="grid gap-3 sm:grid-cols-2" aria-label="Thông tin hồ sơ mẫu">
                    {([
                      ["code", "Mã mẫu", 60], ["name", "Tên mẫu", 200], ["category", "Nhóm tài liệu", 80],
                      ["defaultTitle", "Tiêu đề mặc định", 200], ["issueKeyPrefix", "Tiền tố mã công việc", 20],
                    ] as const).map(([field, label, max]) => (
                      <label key={field} className="text-xs font-semibold text-navy">{label}
                        <input className={fieldClass} disabled={field === "code" && !!selected} maxLength={max} value={draft[field]}
                          onChange={(event) => change(field, field === "code" ? event.target.value.toUpperCase() : event.target.value)} />
                      </label>
                    ))}
                    <label className="text-xs font-semibold text-navy">Loại tài liệu
                      <select className={fieldClass} value={draft.artifactType} onChange={(event) => change("artifactType", event.target.value)}>
                        {artifactTypes.map((type) => <option key={type} value={type}>{artifactTypeLabel(type)}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-navy">Thứ tự hiển thị
                      <input type="number" min={0} className={fieldClass} value={draft.displayOrder} onChange={(event) => change("displayOrder", event.target.value)} />
                    </label>
                  </section>
                  <label className="block text-xs font-semibold text-navy">Mô tả
                    <textarea rows={2} maxLength={1000} className={fieldClass} value={draft.description} onChange={(event) => change("description", event.target.value)} />
                  </label>
                  <details className="space-y-3 rounded-lg border border-slate/20 p-3">
                    <summary className="cursor-pointer text-sm font-semibold text-navy">Đề mục có cấu trúc ({draft.sections.length})</summary>
                    <p className="text-xs text-slate">Có thể giữ đề mục riêng cho mẫu cũ. Không bắt buộc nếu đã soạn nội dung trong trình soạn thảo.</p>
                    {draft.sections.map((item, index) => (
                      <fieldset key={index} className="space-y-2 rounded-lg border border-slate/15 p-3">
                        <legend className="px-1 text-xs text-slate">Đề mục {index + 1}</legend>
                        {([
                          ["sectionKey", "Mã đề mục", 80], ["title", "Tiêu đề", 200], ["instructions", "Hướng dẫn", 2000],
                        ] as const).map(([field, label, max]) => (
                          <label key={field} className="block text-xs font-semibold text-navy">{label}
                            <input className={fieldClass} maxLength={max} value={item[field] ?? ""} onChange={(event) =>
                              change("sections", draft.sections.map((entry, i) => i === index ? { ...entry, [field]: event.target.value } : entry))} />
                          </label>
                        ))}
                        <label className="flex items-center gap-2 text-xs text-navy">
                          <input type="checkbox" checked={item.isRequired} onChange={(event) =>
                            change("sections", draft.sections.map((entry, i) => i === index ? { ...entry, isRequired: event.target.checked } : entry))} />
                          Bắt buộc
                        </label>
                        {!disabled && <Button type="button" size="sm" variant="ghost" onClick={() =>
                          change("sections", draft.sections.filter((_, i) => i !== index))}>Gỡ đề mục {index + 1}</Button>}
                      </fieldset>
                    ))}
                    {!disabled && <Button type="button" size="sm" variant="secondary" onClick={addSection}><Plus size={14} /> Thêm đề mục</Button>}
                  </details>
                </fieldset>
              )}
            </section>
          </section>
        </section>
      )}
    </section>
  );
}
