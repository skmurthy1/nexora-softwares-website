// Lead-capture routes for the Nexora Softwares site.
// Database access stays inside the Function; the browser never receives DB credentials.

const RECENT = new Map();
function rateLimited(key) {
  const now = Date.now();
  const last = RECENT.get(key) || 0;
  if (now - last < 30_000) return true;
  RECENT.set(key, now);
  if (RECENT.size > 5000) RECENT.clear();
  return false;
}

const clean = (value, max) =>
  String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);

async function readJson(request) {
  const type = request.headers.get("content-type") || "";
  if (!type.includes("application/json")) return null;
  const text = await request.text();
  if (text.length > 10_000) return null;
  try {
    const body = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

function normalizePhone(raw) {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}

const validEmail = (email) => !email || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

async function sendEmail(fields) {
  const env = typeof Deno !== "undefined" ? Deno.env : null;
  const key = env?.get("RESEND_API_KEY");
  if (!key) return;
  const to = env.get("INQUIRY_TO") || "cs@nexorasoftwares.com";
  const from = env.get("INQUIRY_FROM") || "Nexora Leads <onboarding@resend.dev>";
  const lines = [
    `Name: ${fields.name}`,
    `Phone: ${fields.phone}`,
    `Email: ${fields.email || "—"}`,
    `Service: ${fields.service || "—"}`,
    `Message: ${fields.message || "—"}`,
    `Page: ${fields.source || "—"}`,
    `UTM: ${fields.utm || "—"}`,
  ].join("\n");
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `New enquiry: ${fields.name} — ${fields.service || "General"}`,
        text: lines,
      }),
    });
  } catch {
    // The lead is already stored; email is a best-effort notification.
  }
}

export function application({ db, BackendError }) {
  const fail = (code, status) => {
    throw new BackendError(code, status);
  };
  const rows = (result) => {
    if (result?.error) fail(result.error.code || "database_request_failed", 503);
    return result?.data;
  };

  async function handleInquiry(request) {
    const body = await readJson(request);
    if (!body) fail("invalid_request", 400);

    const ip = (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();

    if (clean(body.company_website, 200)) fail("invalid_request", 400);
    const started = Number(body.started || 0);
    if (!started || Date.now() - started < 3000 || Date.now() - started > 7 * 24 * 3600 * 1000) {
      fail("invalid_request", 400);
    }

    const name = clean(body.name, 80);
    const phone = normalizePhone(body.phone);
    const email = clean(body.email, 120).toLowerCase();
    const service = clean(body.service, 120);
    const message = clean(body.message, 2000);
    const source = clean(body.source, 200);
    const utm = clean(body.utm, 120);

    if (name.length < 2) fail("invalid_name", 400);
    if (!phone) fail("invalid_phone", 400);
    if (!validEmail(email)) fail("invalid_email", 400);
    if (message.length && message.length < 2) fail("invalid_message", 400);
    if (rateLimited(ip)) fail("too_many_requests", 429);

    rows(
      await db.from("inquiries").insert({
        name,
        phone,
        email: email || null,
        service: service || null,
        message: message || null,
        source_page: source || null,
        utm_source: utm || null,
      }),
    );
    await sendEmail({ name, phone, email, service, message, source, utm });
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  }

  async function handleSubscribe(request) {
    const body = await readJson(request);
    if (!body) fail("invalid_request", 400);
    const email = clean(body.email, 120).toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fail("invalid_email", 400);
    const source = clean(body.source, 200);

    rows(
      await db
        .from("subscribers")
        .insertIfAbsent({ email, source_page: source || null }, { onConflict: "email" }),
    );
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  }

  return async (context) => {
    const { request } = context;
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { allow: "POST, GET, OPTIONS" } });
    }
    const pathname = new URL(request.url).pathname;
    const match = pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
    if (!match) fail("not_found", 404);
    const route = (match[1] || "/").replace(/\/+$/, "") || "/";

    if (route === "/api/health" && request.method === "GET") {
      return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
    }
    if (route === "/api/inquiries") {
      if (request.method !== "POST") fail("method_not_allowed", 405);
      return handleInquiry(request);
    }
    if (route === "/api/subscribe") {
      if (request.method !== "POST") fail("method_not_allowed", 405);
      return handleSubscribe(request);
    }
    fail("not_found", 404);
  };
}
