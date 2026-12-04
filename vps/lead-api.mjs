import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const PORT = Number(process.env.PORT || 3310);
const HOST = process.env.HOST || "127.0.0.1";
const DATA_DIR = process.env.DATA_DIR || "/srv/fixsolar/data";
const SITE_HOSTS = (process.env.SITE_HOSTS || "fixsolar.site,www.fixsolar.site")
  .split(",")
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);

mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(join(DATA_DIR, "leads.db"));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    service TEXT,
    message TEXT,
    source_page TEXT,
    utm_source TEXT
  );
  CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    source_page TEXT
  );
`);

const insertInquiry = db.prepare(
  `INSERT INTO inquiries (created_at, name, phone, email, service, message, source_page, utm_source)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
);
const insertSubscriber = db.prepare(
  `INSERT OR IGNORE INTO subscribers (created_at, email, source_page) VALUES (?, ?, ?)`,
);

const recent = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const last = recent.get(ip) || 0;
  if (now - last < 30_000) return true;
  recent.set(ip, now);
  if (recent.size > 5000) {
    for (const [key, at] of recent) if (now - at > 600_000) recent.delete(key);
  }
  return false;
}

function clean(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

function normalizePhone(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  const local = digits.replace(/^0+/, "").replace(/^91(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(local) ? local : "";
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function json(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  const type = String(req.headers["content-type"] || "");
  if (!type.includes("application/json")) return null;
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 10 * 1024) return null;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

function originAllowed(req) {
  const origin = String(req.headers.origin || "").toLowerCase();
  if (!origin) return true;
  try {
    return SITE_HOSTS.includes(new URL(origin).hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function sendEmail(lead) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  const from = process.env.INQUIRY_FROM || "Nexora Leads <onboarding@resend.dev>";
  const to = process.env.INQUIRY_TO || "cs@nexorasoftwares.com";
  const lines = [
    `Name: ${lead.name}`,
    `Phone: ${lead.phone}`,
    lead.email ? `Email: ${lead.email}` : "",
    lead.service ? `Service: ${lead.service}` : "",
    lead.message ? `Message: ${lead.message}` : "",
    lead.source ? `Source: ${lead.source}` : "",
  ].filter(Boolean);
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from,
        to,
        subject: `New website enquiry from ${lead.name}`,
        text: lines.join("\n"),
      }),
    });
  } catch {
    // The lead is already stored; email delivery is best effort.
  }
}

function clientIp(req) {
  // Caddy appends the real peer address, so the last hop is the trustworthy one.
  const forwarded = String(req.headers["x-forwarded-for"] || "");
  const hops = forwarded.split(",").map((hop) => hop.trim()).filter(Boolean);
  return hops[hops.length - 1] || req.socket.remoteAddress || "unknown";
}

async function handleInquiry(req, res) {
  const body = await readJson(req);
  if (!body) return json(res, 400, { error: "invalid_request" });

  if (clean(body.company_website, 200)) return json(res, 400, { error: "invalid_request" });
  const started = Number(body.started || 0);
  if (!started || Date.now() - started < 3000 || Date.now() - started > 604800000) {
    return json(res, 400, { error: "invalid_request" });
  }

  const name = clean(body.name, 80);
  const phone = normalizePhone(body.phone);
  const email = clean(body.email, 120).toLowerCase();
  const service = clean(body.service, 120);
  const message = clean(body.message, 2000);
  const source = clean(body.source, 200);
  const utm = clean(body.utm, 120);

  if (name.length < 2) return json(res, 400, { error: "invalid_name" });
  if (!phone) return json(res, 400, { error: "invalid_phone" });
  if (email && !validEmail(email)) return json(res, 400, { error: "invalid_email" });
  if (message.length === 1) return json(res, 400, { error: "invalid_message" });
  if (rateLimited(clientIp(req))) return json(res, 429, { error: "too_many_requests" });

  insertInquiry.run(
    new Date().toISOString(),
    name,
    phone,
    email || null,
    service || null,
    message || null,
    source || null,
    utm || null,
  );
  await sendEmail({ name, phone, email, service, message, source });
  return json(res, 200, { ok: true });
}

async function handleSubscribe(req, res) {
  const body = await readJson(req);
  if (!body) return json(res, 400, { error: "invalid_request" });
  const email = clean(body.email, 120).toLowerCase();
  if (!validEmail(email)) return json(res, 400, { error: "invalid_email" });
  const source = clean(body.source_page ?? body.source, 200);
  insertSubscriber.run(new Date().toISOString(), email, source || null);
  return json(res, 200, { ok: true });
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, { allow: "GET, POST, OPTIONS" });
      return res.end();
    }
    if (!originAllowed(req)) return json(res, 403, { error: "origin_forbidden" });

    const path = new URL(req.url, "http://localhost").pathname;
    const route = path
      .replace(/^\/functions\/v1\/app/, "")
      .replace(/^\/api/, "/api")
      .replace(/\/+$/, "");

    if (route === "/api/health" && req.method === "GET") return json(res, 200, { ok: true });
    if (route === "/api/inquiries" && req.method === "POST") return await handleInquiry(req, res);
    if (route === "/api/subscribe" && req.method === "POST") return await handleSubscribe(req, res);
    return json(res, 404, { error: "not_found" });
  } catch {
    return json(res, 503, { error: "database_request_failed" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`lead-api listening on ${HOST}:${PORT}`);
});
