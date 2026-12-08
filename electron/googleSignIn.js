const http = require("http");
const crypto = require("crypto");
const { shell, BrowserWindow } = require("electron");

function base64url(buffer) {
  return buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

let pending = null;

function focusApp() {
  const win = BrowserWindow.getAllWindows().find((item) => !item.isDestroyed());
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function resultPage(ok) {
  const title = ok ? "Đăng nhập thành công" : "Chưa đăng nhập được";
  const detail = ok
    ? "Cửa sổ BA-VES đã được mở. Tab này sẽ tự đóng."
    : "Quay lại cửa sổ BA-VES để thử lại. Tab này sẽ tự đóng.";
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>BA-VES</title>
  <style>
    html, body { height: 100%; margin: 0; }
    body {
      display: grid;
      place-items: center;
      background: #f4f7fb;
      color: #102a43;
      font-family: "Segoe UI", sans-serif;
    }
    .card {
      width: min(420px, calc(100% - 48px));
      padding: 36px 32px;
      text-align: center;
      background: #fff;
      border-radius: 20px;
      box-shadow: 0 16px 40px rgba(16, 42, 67, 0.12);
    }
    .mark {
      width: 64px;
      height: 64px;
      margin: 0 auto 18px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: ${ok ? "#e8f6ef" : "#fdecec"};
      color: ${ok ? "#0f7b4c" : "#b42318"};
      font-size: 32px;
      font-weight: 700;
    }
    h1 { margin: 0; font-size: 22px; }
    p { margin: 10px 0 0; color: #627d98; font-size: 15px; line-height: 1.5; }
  </style>
</head>
<body>
  <main class="card">
    <div class="mark">${ok ? "✓" : "!"}</div>
    <h1>${title}</h1>
    <p>${detail}</p>
  </main>
  <script>
    setTimeout(function () {
      window.open("", "_self");
      window.close();
    }, 400);
  </script>
</body>
</html>`;
}

async function signInWithGoogle(clientId, clientSecret) {
  if (pending) return pending;
  pending = run(clientId, clientSecret).finally(() => {
    pending = null;
  });
  return pending;
}

async function run(clientId, clientSecret) {
  const codeVerifier = base64url(crypto.randomBytes(32));
  const codeChallenge = base64url(crypto.createHash("sha256").update(codeVerifier).digest());
  const state = base64url(crypto.randomBytes(16));

  const server = http.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  const port = address && typeof address === "object" ? address.port : 0;
  const redirectUri = `http://127.0.0.1:${port}`;

  let settled = false;
  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error("Hết thời gian chờ đăng nhập Google.")), 120000);

    function finish(error, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      server.close();
      if (error) reject(error);
      else resolve(value);
    }

    server.on("request", (request, response) => {
      const url = new URL(request.url || "/", redirectUri);
      const error = url.searchParams.get("error");
      const returnedState = url.searchParams.get("state");
      const authCode = url.searchParams.get("code");
      if (!error && !authCode && !returnedState) {
        response.writeHead(404);
        response.end();
        return;
      }
      const ok = !error && returnedState === state && Boolean(authCode);
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(resultPage(ok));
      focusApp();
      if (error) finish(new Error("Bạn đã hủy đăng nhập Google."));
      else if (!ok) finish(new Error("Phản hồi Google không hợp lệ."));
      else finish(null, authCode);
    });

    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set(
      "scope",
      "openid email profile https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile"
    );
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("prompt", "select_account");

    shell.openExternal(authUrl.toString()).catch((error) => finish(error));
  });

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
    code_verifier: codeVerifier,
  });
  if (clientSecret) body.set("client_secret", clientSecret);
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const tokenJson = await tokenResponse.json().catch(() => null);
  if (!tokenResponse.ok || !tokenJson) {
    const detail = tokenJson && (tokenJson.error_description || tokenJson.error);
    throw new Error(detail ? `Google từ chối đăng nhập: ${detail}` : "Google không cấp phiên đăng nhập.");
  }
  if (typeof tokenJson.id_token !== "string") {
    throw new Error(
      "Google không trả mã đăng nhập. Vào Google Cloud, mục Data access, thêm quyền openid, email và profile rồi thử lại."
    );
  }
  return tokenJson.id_token;
}

module.exports = { signInWithGoogle };
