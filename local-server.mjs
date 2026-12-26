// Local preview server (not deployed): serves public/ + /api via functions/api.js
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { onRequest } from "./functions/api.js";
const root = path.join(process.cwd(), "public");
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api") {
    const r = await onRequest({ request: new Request(url) });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const file = path.join(root, url.pathname === "/" ? "index.html" : url.pathname);
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(fs.readFileSync(file));
  } else { res.writeHead(404); res.end("not found"); }
}).listen(8788, () => console.log("http://localhost:8788"));
