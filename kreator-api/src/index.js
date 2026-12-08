/*
  COBBO - Worker "cobbo-kreator": pula kodów CK15 (-15% na cały koszyk)

  Strona kreatora leży jako plik statyczny w repo autoupdate: public/kreator-zestawow.html.
  Ten Worker tylko wydaje kody (Durable Object pilnuje liczników).

  POST /api/claim       -> wydaje kod CK15 z puli
                           body JSON: { token, ids?: [A, B], total?: number }
                           - ids: kreator (Worker sam liczy wartość z cen cobbo-promo-products),
                           - total: moduł koszykowy DUET v9.4 (wartość koszyka).
                           Odpowiedź: { ok, code, total, saving, percent, remaining }
                           albo { ok:false, reason: "min_total" | "pool_empty" | ..., error }
  GET  /admin/stats?key=ADMIN_KEY -> stan puli (ile razy wydano każdy kod)
  GET  /health          -> "ok"

  PULA KODÓW (Durable Object CodePool, jedna instancja = brak wyścigów):
    - każdy kod CK15 jest wydany najwyżej CODE_MAX_ISSUES (2) razy,
      bo w Sky-Shop ma 2 użycia,
    - ten sam klient (token w localStorage) przez TOKEN_TTL_MS dostaje
      ten sam kod i NIE zużywa kolejnego wydania (zmiana produktów,
      odświeżenie strony, powrót do koszyka),
    - wydawane są najpierw kody najmniej używane.
    Uwaga: Worker liczy WYDANIA, a nie faktyczne użycia w zamówieniach
    (tych Sky-Shop nie zgłasza). Wydany, a niewykorzystany kod też się liczy.
*/

import { CK15_CODES, CODE_MAX_ISSUES, CODE_MIN_TOTAL } from "./codes.js";

const DISCOUNT_PERCENT = 15;
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const PRODUCTS_URL = "https://cobbo-promo-products.biuro-technology.workers.dev/products";
const ALLOWED_ORIGINS = ["https://cobbo.pl", "https://www.cobbo.pl"];

// Dozwolone: sklep, Workery konta biuro-technology (np. autoupdate z kreatorem)
// i adresy dopisane w zmiennej EXTRA_ORIGINS (oddzielone przecinkami).
let EXTRA_ORIGINS = [];

function originAllowed(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin) || EXTRA_ORIGINS.includes(origin)) return true;
  return /^https:\/\/[a-z0-9-]+\.biuro-technology\.workers\.dev$/.test(origin);
}

function corsHeaders(origin) {
  const headers = {};
  if (originAllowed(origin)) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "GET, POST, OPTIONS";
    headers["access-control-allow-headers"] = "content-type, accept";
    headers["vary"] = "Origin";
  }
  return headers;
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...corsHeaders(origin)
    }
  });
}

function listProducts(payload) {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.products)) return payload.products;
  if (Array.isArray(payload.data)) return payload.data;
  if (payload.products && typeof payload.products === "object") return Object.values(payload.products);
  if (payload.data && typeof payload.data === "object") return Object.values(payload.data);
  return Object.keys(payload).filter((k) => /^\d+$/.test(k)).map((k) => payload[k]);
}

async function getPriceMap() {
  const res = await fetch(PRODUCTS_URL, {
    headers: { accept: "application/json" },
    cf: { cacheTtl: 120, cacheEverything: true }
  });
  if (!res.ok) throw new Error("products " + res.status);
  const map = new Map();
  for (const raw of listProducts(await res.json())) {
    const id = Number(raw.id || raw.productId || raw.product_id || raw.key || 0);
    const price = Number(raw.salePrice || raw.price || raw.promotionalPrice || raw.currentPrice || 0);
    if (id && price) map.set(id, price);
  }
  return map;
}

const round2 = (v) => Math.round(Number(v || 0) * 100) / 100;

function cleanToken(value) {
  const t = String(value || "").trim();
  return /^[A-Za-z0-9_-]{12,64}$/.test(t) ? t : "";
}

async function handleClaim(request, env, origin) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, reason: "bad_request", error: "Nieprawidłowe zapytanie." }, 400, origin);
  }

  const token = cleanToken(body.token);
  if (!token) return json({ ok: false, reason: "bad_request", error: "Brak identyfikatora klienta." }, 400, origin);

  let total = 0;
  const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter((v) => v > 0) : [];

  if (ids.length) {
    if (ids.length !== 2) return json({ ok: false, reason: "bad_request", error: "Wybierz dwa produkty." }, 400, origin);
    try {
      const prices = await getPriceMap();
      for (const id of ids) {
        const p = prices.get(id);
        if (!p) return json({ ok: false, reason: "product", error: "Ten produkt nie bierze udziału w promocji." }, 404, origin);
        total += p;
      }
    } catch (e) {
      total = Number(body.total || 0);
    }
  } else {
    total = Number(body.total || 0);
  }

  total = round2(total);

  if (!(total >= CODE_MIN_TOTAL)) {
    return json({
      ok: false,
      reason: "min_total",
      total,
      error: "Rabat " + DISCOUNT_PERCENT + "% obowiązuje dla zamówień od " + CODE_MIN_TOTAL + " zł."
    }, 200, origin);
  }

  const pool = env.CODE_POOL.get(env.CODE_POOL.idFromName("ck15"));
  const res = await pool.fetch("https://pool/claim", {
    method: "POST",
    body: JSON.stringify({ token })
  });
  const data = await res.json();

  if (!data.ok) {
    return json({
      ok: false,
      reason: data.reason || "pool_empty",
      error: "Kody rabatowe tej promocji zostały już wykorzystane."
    }, 200, origin);
  }

  return json({
    ok: true,
    code: data.code,
    reused: !!data.reused,
    remaining: data.remaining,
    total,
    saving: round2(total * DISCOUNT_PERCENT / 100),
    percent: DISCOUNT_PERCENT
  }, 200, origin);
}

/*
  Durable Object: jedna instancja pilnuje liczników wszystkich kodów.
  Wywołania są obsługiwane po kolei, więc dwóch klientów
  nie dostanie jednocześnie "ostatniego" wydania tego samego kodu.
*/
export class CodePool {
  constructor(state) {
    this.state = state;
    this.storage = state.storage;
  }

  async loadCounts() {
    const counts = (await this.storage.get("counts")) || {};
    let changed = false;
    for (const code of CK15_CODES) {
      if (!(code in counts)) {
        counts[code] = 0;
        changed = true;
      }
    }
    if (changed) await this.storage.put("counts", counts);
    return counts;
  }

  remaining(counts) {
    let left = 0;
    for (const code of CK15_CODES) left += Math.max(0, CODE_MAX_ISSUES - (counts[code] || 0));
    return left;
  }

  async claim(token) {
    const now = Date.now();
    const counts = await this.loadCounts();
    const key = "t:" + token;
    const held = await this.storage.get(key);

    if (held && held.exp > now && CK15_CODES.includes(held.code)) {
      return { ok: true, code: held.code, reused: true, remaining: this.remaining(counts) };
    }

    let best = null;
    for (const code of CK15_CODES) {
      const used = counts[code] || 0;
      if (used >= CODE_MAX_ISSUES) continue;
      if (best === null || used < (counts[best] || 0)) best = code;
    }

    if (!best) return { ok: false, reason: "pool_empty", remaining: 0 };

    counts[best] = (counts[best] || 0) + 1;
    await this.storage.put("counts", counts);
    await this.storage.put(key, { code: best, exp: now + TOKEN_TTL_MS });

    const log = (await this.storage.get("log")) || [];
    log.push({ code: best, ts: new Date(now).toISOString() });
    await this.storage.put("log", log.slice(-500));

    return { ok: true, code: best, reused: false, remaining: this.remaining(counts) };
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/claim") {
      const { token } = await request.json();
      return Response.json(await this.claim(token));
    }

    if (url.pathname === "/stats") {
      const counts = await this.loadCounts();
      const codes = CK15_CODES.map((code) => ({ code, issued: counts[code] || 0 }));
      return Response.json({
        ok: true,
        maxIssuesPerCode: CODE_MAX_ISSUES,
        codes: codes.length,
        remainingIssues: this.remaining(counts),
        fullyIssued: codes.filter((c) => c.issued >= CODE_MAX_ISSUES).length,
        list: codes,
        recent: ((await this.storage.get("log")) || []).slice(-50)
      });
    }

    return new Response("Not found", { status: 404 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin") || "";

    EXTRA_ORIGINS = String(env.EXTRA_ORIGINS || "")
      .split(",").map((v) => v.trim()).filter(Boolean);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (url.pathname === "/health") return new Response("ok");

    if (url.pathname === "/api/claim") {
      if (request.method !== "POST") return json({ ok: false, error: "Użyj POST." }, 405, origin);
      return handleClaim(request, env, origin);
    }

    if (url.pathname === "/admin/stats") {
      if (!env.ADMIN_KEY || url.searchParams.get("key") !== env.ADMIN_KEY) {
        return new Response("Forbidden", { status: 403 });
      }
      const pool = env.CODE_POOL.get(env.CODE_POOL.idFromName("ck15"));
      return pool.fetch("https://pool/stats");
    }

    return new Response("Not found", { status: 404 });
  }
};
