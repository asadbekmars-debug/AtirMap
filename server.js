// AtirMap — oddiy statik server (Railway va lokal ishga tushirish uchun, qo'shimcha paketsiz)
const http = require("http");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const PUBLIC = ["index.html", "robots.txt", "sitemap.xml", "assets", "css", "js", "vendor"];
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml)|image\/svg)/;

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
  let urlPath;
  try { urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400); return res.end(); }
  if (urlPath === "/") urlPath = "/index.html";
  const filePath = path.normalize(path.join(ROOT, urlPath));
  const top = path.relative(ROOT, filePath).split(path.sep)[0];
  if (!filePath.startsWith(ROOT) || !PUBLIC.includes(top)) return notFound(res);

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return notFound(res);
    const ext = path.extname(filePath).toLowerCase();
    const type = TYPES[ext] || "application/octet-stream";
    const headers = {
      "Content-Type": type,
      // Kod fayllari har safar tekshiriladi (yangilanish darhol ko'rinadi), rasm va kutubxonalar 7 kun keshlanadi
      "Cache-Control": /^(assets|vendor)$/.test(top) ? "public, max-age=604800" : "no-cache",
      "Last-Modified": stat.mtime.toUTCString(),
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "SAMEORIGIN",
      "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
    };
    const since = Date.parse(req.headers["if-modified-since"] || "");
    if (since && Math.floor(stat.mtimeMs / 1000) * 1000 <= since) { res.writeHead(304, headers); return res.end(); }
    const gzip = COMPRESSIBLE.test(type) && /\bgzip\b/.test(req.headers["accept-encoding"] || "");
    if (gzip) { headers["Content-Encoding"] = "gzip"; headers["Vary"] = "Accept-Encoding"; }
    res.writeHead(200, headers);
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(filePath);
    (gzip ? stream.pipe(zlib.createGzip()) : stream).pipe(res);
  });
});

function notFound(res) {
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("404 — sahifa topilmadi");
}

server.listen(PORT, () => console.log(`AtirMap: http://localhost:${PORT}`));
