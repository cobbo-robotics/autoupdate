/*
  COBBO - Worker "cobbo-kreator": panel promocji stałych + pule kodów rabatowych.

  Strona kreatora leży jako plik statyczny w repo autoupdate: public/kreator-zestawow.html.
  Moduł koszykowy: public/duet15-cart.js. Oba czytają konfigurację z /api/config.

  GET  /api/config      -> aktualne ustawienia promocji (publiczne, czytają je kreatory i koszyk):
                           { duet: {percent, name, prefix, legacyPrefixes},
                             cart: {percent, prefix, minTotal, legacyPrefixes} }
  POST /api/claim       -> wydaje kod z aktualnej puli rabatu na cały koszyk (np. CK15)
                           body JSON: { token, ids?: [A, B], total?: number }
                           Odpowiedź: { ok, code, total, saving, percent, remaining }
                           albo { ok:false, reason: "min_total" | "pool_empty" | ..., error }
  GET  /api/products    -> lista produktów kreatora (pośrednik do cobbo-promo-products, bez CORS)
  GET  /api/duet-code   -> losowy kod z aktualnej puli DUET (dla Workera cobbo-duet15):
                           { ok, code, percent, prefix, name }
  GET  /admin           -> panel (hasło = sekret ADMIN_KEY)
  GET  /admin/api/state -> konfiguracja + stan pul (nagłówek X-Admin-Key)
  POST /admin/api/config-> zapis konfiguracji
  POST /admin/api/codes -> dopisanie kodów do puli { prefix, codes: [...] }
  GET  /admin/stats?key=ADMIN_KEY -> stan aktualnej puli (stary adres, zostaje)
  GET  /health          -> "ok"

  PULE KODÓW (Durable Object CodePool, jedna instancja na prefiks, np. "ck15", "ck05"):
    - każdy kod wydawany najwyżej cart.maxIssues razy (w Sky-Shop ma tyle użyć),
    - ten sam klient (token w localStorage) przez TOKEN_TTL_MS dostaje
      ten sam kod i NIE zużywa kolejnego wydania,
    - wydawane są najpierw kody najmniej używane.
    Uwaga: Worker liczy WYDANIA, a nie faktyczne użycia w zamówieniach.

  KONFIGURACJA: ta sama klasa Durable Object, instancja "settings".
*/

import { CK15_CODES, CODE_MAX_ISSUES, CODE_MIN_TOTAL } from "./codes.js";
import { ADMIN_HTML } from "./admin.js";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const PRODUCTS_URL = "https://cobbo-promo-products.biuro-technology.workers.dev/products";
const ALLOWED_ORIGINS = ["https://cobbo.pl", "https://www.cobbo.pl"];

const DEFAULT_CONFIG = {
  duet: { percent: 20, name: "DUET20", prefix: "D20", legacyPrefixes: ["D15"] },
  cart: { percent: 15, prefix: "CK15", minTotal: CODE_MIN_TOTAL, maxIssues: CODE_MAX_ISSUES, legacyPrefixes: [] },
  pools: ["CK15"],
  duetPools: ["D20"],
  updatedAt: null,
  history: []
};

// Kody wpisane tutaj trafiają do swoich pul automatycznie.
// D20 = kody DUET20 przeniesione z Workera cobbo-duet15 (wielokrotnego użytku).
const D20_CODES = ["D20-0164C17BC0","D20-05CE520BD1","D20-15C52D34FC","D20-1B98687E9F","D20-2845FA1A55","D20-30C40F88F4","D20-4561C5AAB2","D20-4E59D269F8","D20-4EE684CA02","D20-610D4ADA0B","D20-6B882F3867","D20-6E1A2590C5","D20-75104E1BB6","D20-77DF872E4E","D20-7960672FB0","D20-85D8AE151B","D20-9C976BAA90","D20-9E976497C9","D20-AD66A2A472","D20-B24F86FE75","D20-B49AA41801","D20-B5EDB277FA","D20-C5FA9864CA","D20-C7CF9F7AFF","D20-D339E9CB5A","D20-E2393931E2","D20-EF7016C1C6","D20-F9E5F90CDF","D20-FCC46E67D1","D20-FF33CAF54D"];
const SEED_CODES = { CK15: CK15_CODES, D20: D20_CODES };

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

function json(data, status, origin, extra) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...corsHeaders(origin),
      ...(extra || {})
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

async function fetchProducts(env) {
  if (env && env.PRODUCTS) {
    return env.PRODUCTS.fetch(new Request(PRODUCTS_URL, { headers: { accept: "application/json" } }));
  }
  return fetch(PRODUCTS_URL, {
    headers: { accept: "application/json" },
    cf: { cacheTtl: 120, cacheEverything: true }
  });
}

async function getPriceMap(env) {
  const res = await fetchProducts(env);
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

function cleanPrefix(value) {
  const p = String(value || "").trim().toUpperCase();
  return /^[A-Z0-9]{2,10}$/.test(p) ? p : "";
}

/* ---------- dostęp do Durable Objects ---------- */

function settingsStub(env) {
  return env.CODE_POOL.get(env.CODE_POOL.idFromName("settings"));
}

function poolStub(env, prefix) {
  return env.CODE_POOL.get(env.CODE_POOL.idFromName(prefix.toLowerCase()));
}

async function getConfig(env) {
  const res = await settingsStub(env).fetch("https://do/config-get");
  return res.json();
}

async function poolCall(env, prefix, path, body) {
  const res = await poolStub(env, prefix).fetch("https://do/" + path, {
    method: "POST",
    body: JSON.stringify({ ...(body || {}), seed: SEED_CODES[prefix] || [] })
  });
  return res.json();
}

function publicConfig(cfg) {
  return {
    ok: true,
    duet: {
      percent: cfg.duet.percent,
      name: cfg.duet.name,
      prefix: cfg.duet.prefix,
      legacyPrefixes: cfg.duet.legacyPrefixes
    },
    cart: {
      percent: cfg.cart.percent,
      prefix: cfg.cart.prefix,
      minTotal: cfg.cart.minTotal,
      legacyPrefixes: cfg.cart.legacyPrefixes
    },
    updatedAt: cfg.updatedAt
  };
}

/* ---------- wydawanie kodu ---------- */

async function handleClaim(request, env, origin) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, reason: "bad_request", error: "Nieprawidłowe zapytanie." }, 400, origin);
  }

  const token = cleanToken(body.token);
  if (!token) return json({ ok: false, reason: "bad_request", error: "Brak identyfikatora klienta." }, 400, origin);

  const cfg = await getConfig(env);
  const percent = cfg.cart.percent;
  const minTotal = cfg.cart.minTotal;

  let total = 0;
  const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter((v) => v > 0) : [];

  if (ids.length) {
    if (ids.length !== 2) return json({ ok: false, reason: "bad_request", error: "Wybierz dwa produkty." }, 400, origin);
    try {
      const prices = await getPriceMap(env);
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

  if (!(total >= minTotal)) {
    return json({
      ok: false,
      reason: "min_total",
      total,
      percent,
      error: "Rabat " + percent + "% obowiązuje dla zamówień od " + minTotal + " zł."
    }, 200, origin);
  }

  const data = await poolCall(env, cfg.cart.prefix, "claim", { token, maxIssues: cfg.cart.maxIssues });

  if (!data.ok) {
    return json({
      ok: false,
      reason: data.reason || "pool_empty",
      percent,
      error: "Kody rabatowe tej promocji zostały już wykorzystane."
    }, 200, origin);
  }

  return json({
    ok: true,
    code: data.code,
    reused: !!data.reused,
    remaining: data.remaining,
    total,
    saving: round2(total * percent / 100),
    percent
  }, 200, origin);
}

/* ---------- panel ---------- */

function isAdmin(request, env, url) {
  const key = request.headers.get("x-admin-key") || (url && url.searchParams.get("key")) || "";
  return !!env.ADMIN_KEY && key === env.ADMIN_KEY;
}

async function adminState(env) {
  const cfg = await getConfig(env);
  const prefixes = Array.from(new Set([cfg.cart.prefix].concat(cfg.pools || [], cfg.cart.legacyPrefixes || [])));
  const pools = [];
  for (const prefix of prefixes) {
    const s = await poolCall(env, prefix, "stats", { maxIssues: cfg.cart.maxIssues });
    pools.push({
      prefix,
      current: prefix === cfg.cart.prefix,
      codes: s.codes,
      remainingIssues: s.remainingIssues,
      fullyIssued: s.fullyIssued,
      recent: (s.recent || []).slice(-10)
    });
  }
  const duetPrefixes = Array.from(new Set([cfg.duet.prefix].concat(cfg.duetPools || [], cfg.duet.legacyPrefixes || [])))
    .filter((p) => p !== "D15");
  const duetPools = [];
  for (const prefix of duetPrefixes) {
    const s = await poolCall(env, prefix, "stats", { maxIssues: 1000000 });
    duetPools.push({ prefix, current: prefix === cfg.duet.prefix, codes: s.codes });
  }
  return { ok: true, config: cfg, pools, duetPools };
}

function int(v, min, max) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

async function handleSaveConfig(request, env) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: "Nieprawidłowe dane." }, 400);
  }

  const cfg = await getConfig(env);
  const d = body.duet || {};
  const c = body.cart || {};

  const duet = {
    percent: int(d.percent, 1, 60),
    name: String(d.name || "").trim().slice(0, 30),
    prefix: cleanPrefix(d.prefix)
  };
  const cart = {
    percent: int(c.percent, 1, 60),
    prefix: cleanPrefix(c.prefix),
    minTotal: int(c.minTotal, 0, 100000),
    maxIssues: int(c.maxIssues, 1, 1000)
  };

  const errors = [];
  if (duet.percent === null) errors.push("Rabat DUET: podaj liczbę 1-60.");
  if (!duet.name) errors.push("Podaj nazwę promocji DUET.");
  if (!duet.prefix) errors.push("Prefiks kodów DUET: 2-10 liter/cyfr, np. D10.");
  if (cart.percent === null) errors.push("Rabat na koszyk: podaj liczbę 1-60.");
  if (!cart.prefix) errors.push("Prefiks kodów koszyka: 2-10 liter/cyfr, np. CK05.");
  if (cart.minTotal === null) errors.push("Próg koszyka: podaj kwotę.");
  if (cart.maxIssues === null) errors.push("Liczba użyć kodu: podaj liczbę.");
  if (cart.prefix && duet.prefix && (cart.prefix.startsWith(duet.prefix) || duet.prefix.startsWith(cart.prefix))) {
    errors.push("Prefiksy DUET i koszyka nie mogą się na siebie nakładać.");
  }
  if (errors.length) return json({ ok: false, error: errors.join(" ") }, 400);

  // Pula nowego prefiksu musi mieć wolne kody, inaczej klienci nie dostaną rabatu.
  const s = await poolCall(env, cart.prefix, "stats", { maxIssues: cart.maxIssues });
  if (!(s.remainingIssues > 0) && !body.force) {
    return json({
      ok: false,
      needCodes: true,
      error: "Pula " + cart.prefix + " nie ma wolnych kodów. Najpierw wklej kody " + cart.prefix + "-... z Sky-Shop."
    }, 409);
  }

  const sd = await poolCall(env, duet.prefix, "stats", { maxIssues: 1000000 });
  if (!(sd.codes > 0) && !body.force) {
    return json({
      ok: false,
      needCodes: true,
      error: "Pula DUET " + duet.prefix + " jest pusta. Najpierw wklej kody " + duet.prefix + "-... z Sky-Shop."
    }, 409);
  }

  const legacy = (list, oldPrefix, current) =>
    Array.from(new Set((list || []).concat(oldPrefix && oldPrefix !== current ? [oldPrefix] : [])))
      .filter((p) => p && p !== current);

  const next = {
    duet: { ...duet, legacyPrefixes: legacy(cfg.duet.legacyPrefixes, cfg.duet.prefix, duet.prefix) },
    cart: { ...cart, legacyPrefixes: legacy(cfg.cart.legacyPrefixes, cfg.cart.prefix, cart.prefix) },
    pools: Array.from(new Set((cfg.pools || []).concat([cart.prefix]))),
    duetPools: Array.from(new Set((cfg.duetPools || []).concat([duet.prefix]))),
    updatedAt: new Date().toISOString(),
    history: (cfg.history || []).concat([{
      ts: new Date().toISOString(),
      duet: duet.percent + "% " + duet.name + " (" + duet.prefix + ")",
      cart: cart.percent + "% od " + cart.minTotal + " zł (" + cart.prefix + ")"
    }]).slice(-30)
  };

  await settingsStub(env).fetch("https://do/config-put", { method: "POST", body: JSON.stringify(next) });
  return json({ ok: true, config: next });
}

async function handleAddCodes(request, env) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: "Nieprawidłowe dane." }, 400);
  }
  const prefix = cleanPrefix(body.prefix);
  if (!prefix) return json({ ok: false, error: "Podaj prefiks puli, np. CK05." }, 400);

  const codes = Array.from(new Set((Array.isArray(body.codes) ? body.codes : [])
    .map((v) => String(v || "").trim().toUpperCase())
    .filter((v) => /^[A-Z0-9]+-[A-Z0-9-]+$/.test(v) && v.startsWith(prefix + "-"))));

  if (!codes.length) return json({ ok: false, error: "Nie znalazłem kodów zaczynających się od " + prefix + "-." }, 400);

  const res = await poolCall(env, prefix, body.replace ? "replace" : "add", { codes });

  const listKey = body.kind === "duet" ? "duetPools" : "pools";
  const cfg = await getConfig(env);
  if (!(cfg[listKey] || []).includes(prefix)) {
    cfg[listKey] = (cfg[listKey] || []).concat([prefix]);
    await settingsStub(env).fetch("https://do/config-put", { method: "POST", body: JSON.stringify(cfg) });
  }

  return json({ ok: true, added: res.added, total: res.total });
}

/*
  Durable Object: jedna instancja na pulę (prefiks) + instancja "settings".
  Wywołania są obsługiwane po kolei, więc dwóch klientów
  nie dostanie jednocześnie "ostatniego" wydania tego samego kodu.
*/
export class CodePool {
  constructor(state) {
    this.state = state;
    this.storage = state.storage;
  }

  /* --- konfiguracja (instancja "settings") --- */

  async getConfig() {
    const saved = (await this.storage.get("config")) || {};
    return {
      ...DEFAULT_CONFIG,
      ...saved,
      duet: { ...DEFAULT_CONFIG.duet, ...(saved.duet || {}) },
      cart: { ...DEFAULT_CONFIG.cart, ...(saved.cart || {}) },
      duetPools: saved.duetPools || DEFAULT_CONFIG.duetPools
    };
  }

  /* --- pula kodów --- */

  async loadPool(seed) {
    const counts = (await this.storage.get("counts")) || {};
    // Pule sprzed panelu trzymały kody tylko w "counts".
    let codes = (await this.storage.get("codes")) || Object.keys(counts);
    let changed = false;
    for (const code of seed || []) {
      if (!codes.includes(code)) {
        codes = codes.concat([code]);
        changed = true;
      }
    }
    for (const code of codes) {
      if (!(code in counts)) {
        counts[code] = 0;
        changed = true;
      }
    }
    if (changed) {
      await this.storage.put("codes", codes);
      await this.storage.put("counts", counts);
    }
    return { codes, counts };
  }

  remaining(codes, counts, maxIssues) {
    let left = 0;
    for (const code of codes) left += Math.max(0, maxIssues - (counts[code] || 0));
    return left;
  }

  async claim(token, maxIssues, seed) {
    const now = Date.now();
    const { codes, counts } = await this.loadPool(seed);
    const key = "t:" + token;
    const held = await this.storage.get(key);

    if (held && held.exp > now && codes.includes(held.code)) {
      return { ok: true, code: held.code, reused: true, remaining: this.remaining(codes, counts, maxIssues) };
    }

    let best = null;
    for (const code of codes) {
      const used = counts[code] || 0;
      if (used >= maxIssues) continue;
      if (best === null || used < (counts[best] || 0)) best = code;
    }

    if (!best) return { ok: false, reason: "pool_empty", remaining: 0 };

    counts[best] = (counts[best] || 0) + 1;
    await this.storage.put("counts", counts);
    await this.storage.put(key, { code: best, exp: now + TOKEN_TTL_MS });

    const log = (await this.storage.get("log")) || [];
    log.push({ code: best, ts: new Date(now).toISOString() });
    await this.storage.put("log", log.slice(-500));

    return { ok: true, code: best, reused: false, remaining: this.remaining(codes, counts, maxIssues) };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
    const maxIssues = Number(body.maxIssues) || CODE_MAX_ISSUES;

    if (url.pathname === "/config-get") {
      return Response.json(await this.getConfig());
    }

    if (url.pathname === "/config-put") {
      await this.storage.put("config", body);
      return Response.json({ ok: true });
    }

    if (url.pathname === "/claim") {
      return Response.json(await this.claim(body.token, maxIssues, body.seed));
    }

    if (url.pathname === "/add") {
      const { codes, counts } = await this.loadPool(body.seed);
      const fresh = (body.codes || []).filter((c) => !codes.includes(c));
      const all = codes.concat(fresh);
      for (const c of fresh) counts[c] = 0;
      await this.storage.put("codes", all);
      await this.storage.put("counts", counts);
      return Response.json({ ok: true, added: fresh.length, total: all.length });
    }

    if (url.pathname === "/replace") {
      // Podmiana całej puli: nowe kody z licznikami 0, stare (i zapamiętane tokeny) usunięte.
      // Uwaga: pule D20 i CK15 mają kody wpisane w Workerze - te wrócą przy kolejnym odczycie.
      const codes = Array.from(new Set(body.codes || []));
      await this.storage.deleteAll();
      const counts = {};
      for (const c of codes) counts[c] = 0;
      await this.storage.put("codes", codes);
      await this.storage.put("counts", counts);
      return Response.json({ ok: true, added: codes.length, total: codes.length, replaced: true });
    }

    if (url.pathname === "/random") {
      const { codes } = await this.loadPool(body.seed);
      if (!codes.length) return Response.json({ ok: false, reason: "pool_empty" });
      const r = new Uint32Array(1);
      crypto.getRandomValues(r);
      return Response.json({ ok: true, code: codes[r[0] % codes.length], codes: codes.length });
    }

    if (url.pathname === "/stats") {
      const { codes, counts } = await this.loadPool(body.seed);
      const list = codes.map((code) => ({ code, issued: counts[code] || 0 }));
      return Response.json({
        ok: true,
        maxIssuesPerCode: maxIssues,
        codes: list.length,
        remainingIssues: this.remaining(codes, counts, maxIssues),
        fullyIssued: list.filter((c) => c.issued >= maxIssues).length,
        list,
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

    if (url.pathname === "/api/config") {
      const cfg = await getConfig(env);
      return new Response(JSON.stringify(publicConfig(cfg)), {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=30",
          "access-control-allow-origin": "*"
        }
      });
    }

    if (url.pathname === "/api/products") {
      // Pośrednik dla kreatora zestawów: lista produktów bez problemów z CORS.
      try {
        const res = await fetchProducts(env);
        const text = await res.text();
        return new Response(text, {
          status: res.status,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=60",
            "access-control-allow-origin": "*"
          }
        });
      } catch (e) {
        return json({ ok: false, error: "Brak listy produktów." }, 502);
      }
    }

    if (url.pathname === "/api/duet-code") {
      const cfg = await getConfig(env);
      const r = await poolCall(env, cfg.duet.prefix, "random", {});
      return new Response(JSON.stringify({
        ok: !!r.ok,
        code: r.code || null,
        percent: cfg.duet.percent,
        prefix: cfg.duet.prefix,
        name: cfg.duet.name,
        error: r.ok ? undefined : "Pula kodów DUET jest pusta."
      }), {
        status: r.ok ? 200 : 503,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" }
      });
    }

    if (url.pathname === "/api/claim") {
      if (request.method !== "POST") return json({ ok: false, error: "Użyj POST." }, 405, origin);
      return handleClaim(request, env, origin);
    }

    if (url.pathname === "/admin" || url.pathname === "/admin/") {
      return new Response(ADMIN_HTML, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-robots-tag": "noindex"
        }
      });
    }

    if (url.pathname.startsWith("/admin/")) {
      if (!isAdmin(request, env, url.pathname === "/admin/stats" ? url : null)) {
        return json({ ok: false, error: "Złe hasło." }, 403);
      }

      if (url.pathname === "/admin/stats") {
        const cfg = await getConfig(env);
        const s = await poolCall(env, cfg.cart.prefix, "stats", { maxIssues: cfg.cart.maxIssues });
        return json({ prefix: cfg.cart.prefix, ...s });
      }
      if (url.pathname === "/admin/api/state") return json(await adminState(env));
      if (url.pathname === "/admin/api/config" && request.method === "POST") return handleSaveConfig(request, env);
      if (url.pathname === "/admin/api/codes" && request.method === "POST") return handleAddCodes(request, env);
    }

    return new Response("Not found", { status: 404 });
  }
};
