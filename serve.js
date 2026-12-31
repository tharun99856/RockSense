// Small local web server: `npm start`, then open http://localhost:4174
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./app/", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".gz": "application/octet-stream",
  ".webmanifest": "application/manifest+json",
};
http
  .createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) {
      p += "index.html";
    }

    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404);
      return res.end("Not found");
    }

    res.writeHead(200, {
      "content-type": types[path.extname(f)] ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    fs.createReadStream(f).pipe(res);
  })
  .listen(process.env.PORT ?? 4174, "127.0.0.1", () =>
    console.log("Open http://localhost:" + (process.env.PORT ?? 4174)),
  );
