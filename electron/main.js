const { app, BrowserWindow, Menu, shell } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const isDev = process.env.NODE_ENV === "development";
const DEV_SERVER_URL = "http://localhost:5173";
// Các cổng localhost đã nằm sẵn trong CORS AllowedOrigins của Backend (không cần sửa Backend)
const PROD_SERVER_PORTS = [5174, 4200, 3000, 5173];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};

if (process.platform === "win32") {
  app.setAppUserModelId("com.baves.desktop");
}

let mainWindow = null;
let staticServer = null;
let appBaseUrl = isDev ? DEV_SERVER_URL : "";

function isSafeExternalUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

function isInternalAppUrl(url) {
  if (appBaseUrl && url.startsWith(appBaseUrl)) return true;
  return url.startsWith(DEV_SERVER_URL) || url.startsWith("file://");
}

function startStaticServer(distDir) {
  return new Promise((resolve) => {
    const indexPath = path.join(distDir, "index.html");

    const createHandler = (req, res) => {
      try {
        const reqUrl = new URL(req.url || "/", "http://localhost");
        let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, "");
        if (!relPath) relPath = "index.html";

        const resolvedDist = path.resolve(distDir);
        const resolveDistFile = (rel) => {
          const candidate = path.resolve(resolvedDist, rel);
          const inside =
            candidate === resolvedDist || candidate.startsWith(resolvedDist + path.sep);
          if (inside && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return candidate;
          }
          return null;
        };

        const serveFile = (filePath) => {
          fs.readFile(filePath, (err, data) => {
            if (err) {
              res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
              res.end("Not Found");
              return;
            }
            const ext = path.extname(filePath).toLowerCase();
            res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
            res.end(data);
          });
        };

        // Hỗ trợ đường dẫn tương đối ./assets/... khi reload ở route nhiều cấp như /learner/scenarios, /admin/scenarios
        const directFile = resolveDistFile(relPath);
        let strippedFile = null;
        if (!directFile && path.extname(relPath)) {
          let cursor = relPath;
          while (cursor.includes("/")) {
            cursor = cursor.slice(cursor.indexOf("/") + 1);
            const found = resolveDistFile(cursor);
            if (found) {
              strippedFile = found;
              break;
            }
          }
        }

        if (directFile) {
          serveFile(directFile);
        } else if (strippedFile) {
          serveFile(strippedFile);
        } else if (path.extname(relPath)) {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Not Found");
        } else {
          // SPA fallback cho các clean route (/learner/scenarios, /admin/scenarios, /expert/bookings, ...)
          serveFile(indexPath);
        }
      } catch {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Internal Server Error");
      }
    };

    const tryPort = (index) => {
      if (index >= PROD_SERVER_PORTS.length) {
        resolve(null);
        return;
      }

      const port = PROD_SERVER_PORTS[index];
      const server = http.createServer(createHandler);

      server.once("error", () => {
        tryPort(index + 1);
      });

      server.listen(port, "127.0.0.1", () => {
        staticServer = server;
        resolve(`http://localhost:${port}`);
      });
    };

    tryPort(0);
  });
}

async function createWindow() {
  const iconFile = process.platform === "win32" ? "icon.ico" : "icon.png";

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 640,
    title: "BA-VES Desktop — Business Analysis Virtual Enterprise Simulation",
    icon: path.join(__dirname, iconFile),
    show: true,
    backgroundColor: "#102a43",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
      devTools: isDev,
    },
  });

  // Ẩn thanh menu mặc định (File, Edit, View, Window, Help...)
  Menu.setApplicationMenu(null);

  // Chặn phím tắt reload cục bộ trong cửa sổ Electron trên bản production
  // (không dùng globalShortcut để tránh chiếm phím F5/Ctrl+R của app khác khi demo)
  if (!isDev) {
    mainWindow.webContents.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown") return;
      const key = input.key.toLowerCase();
      const ctrlOrMeta = input.control || input.meta;
      if (key === "f5" || (ctrlOrMeta && key === "r")) {
        event.preventDefault();
      }
    });
  }

  // Đảm bảo cửa sổ luôn hiện lên foreground sau khi tải xong
  mainWindow.webContents.once("did-finish-load", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // Tải trang từ Vite dev server (dev) hoặc server cục bộ phục vụ dist/ (production)
  if (isDev) {
    appBaseUrl = DEV_SERVER_URL;
    mainWindow.loadURL(DEV_SERVER_URL);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    const distDir = path.join(__dirname, "../dist");
    const localUrl = await startStaticServer(distDir);
    if (localUrl) {
      appBaseUrl = localUrl;
      mainWindow.loadURL(localUrl);
    } else {
      mainWindow.loadFile(path.join(distDir, "index.html"));
    }
  }

  // Nếu điều hướng sang link ngoài (tài liệu, thanh toán, lấy API Key...), mở bằng trình duyệt mặc định
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isInternalAppUrl(url)) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) {
        shell.openExternal(url);
      }
    }
  });

  // Mở popup link ngoài bằng trình duyệt mặc định thay vì cửa sổ Electron mới
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url) && !isInternalAppUrl(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// Single-instance lock: bấm lại biểu tượng Desktop sẽ focus cửa sổ đang mở
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on("will-quit", () => {
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
