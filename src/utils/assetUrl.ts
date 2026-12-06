/**
 * Chuẩn hóa đường dẫn asset tĩnh trong `public/` để chạy tốt trên cả Web (`https://...`),
 * Electron HTTP cục bộ (`http://localhost:5174/learner/...`) lẫn Electron `file://`.
 */
export function assetUrl(path: string): string {
  const normalized = path.replace(/^\/+/, "");
  if (typeof window !== "undefined" && window.location.protocol !== "file:") {
    return `/${normalized}`;
  }
  const base = import.meta.env.BASE_URL || "./";
  return `${base.endsWith("/") ? base : `${base}/`}${normalized}`;
}
