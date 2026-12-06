/**
 * Chuẩn hóa đường dẫn asset tĩnh trong `public/` để chạy tốt trên cả Web (`base: "/"`)
 * lẫn Desktop Electron (`base: "./"` trên giao thức `file://`).
 */
export function assetUrl(path: string): string {
  const normalized = path.replace(/^\/+/, "");
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}${normalized}`;
}
