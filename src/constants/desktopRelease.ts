export const DESKTOP_APP_VERSION = "1.0.17";

export const DESKTOP_INSTALLER_FILENAME = `BA-VES-Desktop-Setup-${DESKTOP_APP_VERSION}.exe`;

export const DESKTOP_STABLE_INSTALLER_FILENAME = "BA-VES-Desktop-Setup.exe";

export const DESKTOP_GITHUB_REPO = "PhanThiHau/BA-VES";

export const DESKTOP_RELEASES_PAGE_URL =
  import.meta.env.VITE_DESKTOP_RELEASES_URL ||
  `https://github.com/${DESKTOP_GITHUB_REPO}/releases/latest`;

export const DESKTOP_LATEST_RELEASE_API_URL =
  `https://api.github.com/repos/${DESKTOP_GITHUB_REPO}/releases/latest`;

export const DESKTOP_DOWNLOAD_URL =
  import.meta.env.VITE_DESKTOP_DOWNLOAD_URL ||
  `https://github.com/${DESKTOP_GITHUB_REPO}/releases/latest/download/${DESKTOP_STABLE_INSTALLER_FILENAME}`;

export function isRunningInElectron(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as unknown as { electronAPI?: { isElectron?: boolean } }).electronAPI?.isElectron);
}
