// Helyi szerver: kiszolgálja az oldalt, és az RSS-csatornákat szerveroldalon tölti le (nincs CORS, nincs külső proxy).
// Gyorsítótárazza a válaszokat (5 perc) és tömöríti őket. Indítás: node server.js → http://localhost:3000
const http = require("http"),
  fs = require("fs"),
  path = require("path"),
  zlib = require("zlib");
const PORT = process.env.PORT || 3000,
  TTL = 5 * 60e3;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};
const cache = new Map(),
  inflight = new Map();

async function getFeed(target) {
  const hit = cache.get(target);
  if (hit && Date.now() - hit.t < TTL) return hit;
  if (inflight.has(target)) return inflight.get(target);
  const p = (async () => {
    try {
      const r = await fetch(target, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; HirRadar/2.0)",
          Accept:
            "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
        },
        signal: AbortSignal.timeout(8000),
      });
      const entry = {
        t: Date.now(),
        status: r.status,
        body: Buffer.from(await r.arrayBuffer()),
      };
      if (r.ok) cache.set(target, entry);
      return hit && !r.ok ? hit : entry; // hiba esetén a régi (lejárt) példány is jobb a semminél
    } catch (e) {
      if (hit) return hit;
      return { status: 502, body: Buffer.from("Hiba: " + e.message) };
    } finally {
      inflight.delete(target);
    }
  })();
  inflight.set(target, p);
  return p;
}
function send(req, res, status, headers, body) {
  if (
    /\bgzip\b/.test(req.headers["accept-encoding"] || "") &&
    body.length > 1024
  ) {
    body = zlib.gzipSync(body);
    headers["Content-Encoding"] = "gzip";
  }
  res.writeHead(status, headers);
  res.end(body);
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/rss") {
      const target = url.searchParams.get("url") || "";
      let host = "";
      try {
        const u = new URL(target);
        host = u.hostname;
        if (u.protocol !== "https:") throw 0;
      } catch {
        res.writeHead(400);
        return res.end("Csak https cím engedélyezett");
      }
      if (
        /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i.test(
          host
        )
      ) {
        res.writeHead(403);
        return res.end("Belső cím nem engedélyezett");
      }
      const f = await getFeed(target);
      return send(
        req,
        res,
        f.status,
        {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "public, max-age=60",
        },
        f.body
      );
    }
    const file = path.join(
      __dirname,
      url.pathname === "/"
        ? "index.html"
        : path.normalize(url.pathname).replace(/^(\.\.[\/\\])+/, "")
    );
    if (!file.startsWith(__dirname)) {
      res.writeHead(403);
      return res.end();
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end("Nem található");
      }
      send(
        req,
        res,
        200,
        {
          "Content-Type":
            TYPES[path.extname(file)] || "application/octet-stream",
          "Cache-Control": "no-cache",
        },
        data
      );
    });
  })
  .listen(PORT, () => console.log(`HírRadar fut: http://localhost:${PORT}`));
