import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "dist");
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";

const MIME = {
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
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

function sendSecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  // Required for Google Sign-In popup communication in modern browsers
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";
  const isImmutable = filePath.includes(`${path.sep}assets${path.sep}`);
  const isNoCache = ext === ".html" || path.basename(filePath) === "sw.js" || path.basename(filePath) === "manifest.json";

  sendSecurityHeaders(res);
  res.setHeader("Content-Type", contentType);
  if (isImmutable) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  } else if (isNoCache) {
    res.setHeader("Cache-Control", "no-cache");
  } else {
    res.setHeader("Cache-Control", "public, max-age=3600");
  }

  const stream = fs.createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    }
    res.end("Not Found");
  });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === "/api/health") {
    sendSecurityHeaders(res);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: true, service: "tuitiondesk" }));
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendSecurityHeaders(res);
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }

  const normalized = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, "");
  let target = path.resolve(DIST_DIR, `.${normalized}`);

  if (!target.startsWith(DIST_DIR)) {
    sendSecurityHeaders(res);
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    target = path.join(target, "index.html");
  }

  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    serveFile(res, target);
    return;
  }

  // Missing static file with extension -> 404
  if (path.extname(pathname)) {
    sendSecurityHeaders(res);
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  // SPA fallback
  const fallback = path.join(DIST_DIR, "index.html");
  if (fs.existsSync(fallback)) {
    serveFile(res, fallback);
    return;
  }

  sendSecurityHeaders(res);
  res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("App build not found. Run npm run build first.");
});

server.listen(PORT, HOST, () => {
  console.log(`TuitionDesk listening at http://localhost:${PORT}`);
});
