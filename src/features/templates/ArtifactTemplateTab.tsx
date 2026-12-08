import { lazy, Suspense, useEffect, useState } from "react";

const Workspace = lazy(() => import("./ArtifactTemplateWorkspace"));

export function ArtifactTemplateTab({ active }: { active: boolean }) {
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (active) setOpened(true);
  }, [active]);

  if (!active && !opened) return null;

  // Keep the editor mounted while switching between tabs of the same portal.
  return (
    <section hidden={!active}>
      <Suspense fallback={<p role="status" className="p-4 text-sm text-slate">Đang mở không gian soạn mẫu…</p>}>
        <Workspace />
      </Suspense>
    </section>
  );
}
