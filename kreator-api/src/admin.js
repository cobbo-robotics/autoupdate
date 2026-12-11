// Panel promocji stałych COBBO (serwowany pod /admin). W treści nie używać backticków ani dolara z klamrą.
export const ADMIN_HTML = String.raw`<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>COBBO - panel promocji stałych</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #f4f5f7; color: #111; }
  main { max-width: 860px; margin: 0 auto; padding: 24px 16px 60px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  h2 { font-size: 18px; margin: 0 0 12px; }
  .muted { color: #667085; font-size: 13px; }
  .card { background: #fff; border: 1px solid #e4e7ec; border-radius: 14px; padding: 18px; margin-top: 16px; }
  .row { display: flex; gap: 12px; flex-wrap: wrap; }
  .row > label { flex: 1 1 150px; }
  label { display: block; font-size: 13px; font-weight: 600; color: #344054; }
  input, textarea { width: 100%; margin-top: 4px; padding: 9px 10px; border: 1px solid #d0d5dd; border-radius: 9px; font: inherit; }
  textarea { min-height: 110px; font-family: ui-monospace, Menlo, monospace; font-size: 13px; }
  button { border: 0; border-radius: 9px; padding: 10px 16px; font: inherit; font-weight: 700; cursor: pointer; background: #111; color: #fff; }
  button.light { background: #fff; color: #111; border: 1px solid #d0d5dd; }
  button.red { background: #e30613; }
  .presets { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
  .preset { text-align: left; background: #fff; color: #111; border: 2px solid #e4e7ec; padding: 12px 14px; }
  .preset strong { display: block; font-size: 16px; }
  .preset span { font-weight: 400; font-size: 13px; color: #667085; }
  .preset.on { border-color: #e30613; background: #fff5f5; }
  .now { display: flex; gap: 12px; flex-wrap: wrap; }
  .big { flex: 1 1 200px; background: #fff5f5; border-radius: 12px; padding: 12px 14px; }
  .big b { font-size: 28px; color: #e30613; display: block; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  td, th { padding: 7px 6px; border-bottom: 1px solid #eef0f3; text-align: left; }
  .tag { display: inline-block; padding: 1px 8px; border-radius: 20px; background: #e30613; color: #fff; font-size: 12px; font-weight: 700; }
  .msg { margin-top: 12px; padding: 10px 12px; border-radius: 9px; display: none; }
  .msg.ok { display: block; background: #ecfdf3; color: #05603a; }
  .msg.err { display: block; background: #fef3f2; color: #b42318; }
  .warn { background: #fffaeb; border: 1px solid #fedf89; color: #7a2e0e; border-radius: 10px; padding: 10px 12px; font-size: 13px; margin-top: 12px; }
  ol { padding-left: 20px; margin: 6px 0 0; }
  #app { display: none; }
</style>
</head>
<body>
<main>
  <h1>Panel promocji stałych</h1>
  <div class="muted">Zmiany działają na stronie w ciągu około minuty (koszyk, kreator zestawów, pełny kreator DUET).</div>

  <div class="card" id="login">
    <h2>Logowanie</h2>
    <div class="row">
      <label>Hasło (sekret ADMIN_KEY)<input id="key" type="password" autocomplete="current-password"></label>
    </div>
    <p><button id="loginBtn">Zaloguj</button></p>
    <div class="msg" id="loginMsg"></div>
  </div>

  <div id="app">
    <div class="card">
      <h2>Teraz na stronie</h2>
      <div class="now">
        <div class="big"><span id="nowDuetName"></span><b id="nowDuet"></b><span class="muted">na pierwszy produkt, kody <span id="nowDuetPrefix"></span></span></div>
        <div class="big"><span>Cały koszyk</span><b id="nowCart"></b><span class="muted">od <span id="nowMin"></span> zł, kody <span id="nowCartPrefix"></span></span></div>
      </div>
      <div class="muted" id="nowUpdated" style="margin-top:8px"></div>
    </div>

    <div class="card">
      <h2>1. Wybierz poziom</h2>
      <div class="presets" id="presets"></div>
      <div class="muted" style="margin-top:8px">Kliknięcie wypełnia pola poniżej. Na stronie nic się nie zmienia, dopóki nie klikniesz „Zapisz i włącz”.</div>
    </div>

    <div class="card">
      <h2>2. Ustawienia</h2>
      <div class="row">
        <label>Rabat DUET na 1. produkt (%)<input id="duetPercent" type="number" min="1" max="60"></label>
        <label>Nazwa promocji DUET<input id="duetName" maxlength="30"></label>
        <label>Prefiks kodów DUET<input id="duetPrefix" maxlength="10"></label>
      </div>
      <div class="row" style="margin-top:12px">
        <label>Rabat na cały koszyk (%)<input id="cartPercent" type="number" min="1" max="60"></label>
        <label>Od kwoty koszyka (zł)<input id="cartMin" type="number" min="0"></label>
        <label>Prefiks kodów koszyka<input id="cartPrefix" maxlength="10"></label>
        <label>Użyć jednego kodu<input id="cartMax" type="number" min="1"></label>
      </div>
      <div class="warn">
        Kody muszą już istnieć w Sky-Shop z tym samym procentem:
        <ol>
          <li>DUET: kody z prefiksem DUET (np. D10-...), rabat jak wyżej, tylko kategoria PROMO, bez łączenia.</li>
          <li>Koszyk: kody z prefiksem koszyka (np. CK05-...), rabat jak wyżej, „powyżej ceny zamówienia” = próg, liczba użyć jak wyżej.</li>
          <li>Oba rodzaje kodów wklej niżej w punkcie 3, zanim klikniesz „Zapisz i włącz”.</li>
        </ol>
      </div>
      <p style="margin-top:14px"><button class="red" id="saveBtn">Zapisz i włącz</button></p>
      <div class="msg" id="saveMsg"></div>
    </div>

    <div class="card">
      <h2>3. Kody rabatowe z Sky-Shop</h2>
      <div class="muted" style="margin-bottom:6px">DUET (na pierwszy produkt, kody wielokrotnego użytku, losowane)</div>
      <table id="duetPools"><thead><tr><th>Pula</th><th>Kodów</th></tr></thead><tbody></tbody></table>
      <div class="muted" style="margin:14px 0 6px">Cały koszyk (każdy kod wydawany tyle razy, ile ma użyć)</div>
      <table id="pools"><thead><tr><th>Pula</th><th>Kodów</th><th>Wolnych wydań</th><th>Wyczerpanych kodów</th></tr></thead><tbody></tbody></table>
      <div class="row" style="margin-top:14px">
        <label style="flex:0 1 220px">Rodzaj kodów<select id="addKind" style="width:100%;margin-top:4px;padding:9px 10px;border:1px solid #d0d5dd;border-radius:9px;font:inherit"><option value="duet">DUET (pierwszy produkt)</option><option value="cart" selected>Cały koszyk</option></select></label>
        <label style="flex:0 1 160px">Prefiks puli<input id="addPrefix" maxlength="10" placeholder="CK05"></label>
      </div>
      <label style="margin-top:10px">Wklej kody (z eksportu Sky-Shop, CSV albo jeden pod drugim)<textarea id="addCodes" placeholder="CK05-1A2B3C4D5E&#10;CK05-..."></textarea></label>
      <label style="display:flex;gap:8px;align-items:center;font-weight:400;margin-top:10px"><input type="checkbox" id="addReplace" style="width:auto;margin:0"> Zastąp wszystkie kody w tej puli (stare kody i liczniki zostaną usunięte)</label>
      <p><button id="addBtn">Dodaj kody do puli</button> <span class="muted" id="addCount"></span></p>
      <div class="msg" id="addMsg"></div>
    </div>

    <div class="card">
      <h2>Historia zmian</h2>
      <table id="history"><tbody></tbody></table>
    </div>
  </div>
</main>

<script>
(function () {
  var PRESETS = [
    { id: "high", title: "-20% / -15%", note: "DUET20 na 1. produkt, -15% na koszyk (D20, CK15)",
      duet: { percent: 20, name: "DUET20", prefix: "D20" }, cart: { percent: 15, prefix: "CK15", minTotal: 800, maxIssues: 2 } },
    { id: "low", title: "-10% / -5%", note: "DUET10 na 1. produkt, -5% na koszyk (D10, CK05)",
      duet: { percent: 10, name: "DUET10", prefix: "D10" }, cart: { percent: 5, prefix: "CK05", minTotal: 800, maxIssues: 2 } }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var key = "";
  try { key = localStorage.getItem("cobbo_admin_key") || ""; } catch (e) {}
  var state = null;

  function show(el, text, ok) {
    el.className = "msg " + (ok ? "ok" : "err");
    el.textContent = text;
  }

  function api(path, body) {
    return fetch(path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", "x-admin-key": key },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().then(function (data) { data._status = res.status; return data; });
    });
  }

  function fill(cfg) {
    $("duetPercent").value = cfg.duet.percent;
    $("duetName").value = cfg.duet.name;
    $("duetPrefix").value = cfg.duet.prefix;
    $("cartPercent").value = cfg.cart.percent;
    $("cartMin").value = cfg.cart.minTotal;
    $("cartPrefix").value = cfg.cart.prefix;
    $("cartMax").value = cfg.cart.maxIssues;
    markPreset();
  }

  function form() {
    return {
      duet: { percent: Number($("duetPercent").value), name: $("duetName").value.trim(), prefix: $("duetPrefix").value.trim().toUpperCase() },
      cart: { percent: Number($("cartPercent").value), minTotal: Number($("cartMin").value), prefix: $("cartPrefix").value.trim().toUpperCase(), maxIssues: Number($("cartMax").value) }
    };
  }

  function markPreset() {
    var f = form();
    Array.prototype.forEach.call(document.querySelectorAll(".preset"), function (btn) {
      var p = PRESETS[Number(btn.getAttribute("data-i"))];
      var on = p.duet.percent === f.duet.percent && p.cart.percent === f.cart.percent && p.cart.prefix === f.cart.prefix && p.duet.prefix === f.duet.prefix;
      btn.className = "preset" + (on ? " on" : "");
    });
  }

  function render() {
    var cfg = state.config;
    $("nowDuetName").textContent = cfg.duet.name;
    $("nowDuet").textContent = "-" + cfg.duet.percent + "%";
    $("nowDuetPrefix").textContent = cfg.duet.prefix + "-...";
    $("nowCart").textContent = "-" + cfg.cart.percent + "%";
    $("nowMin").textContent = cfg.cart.minTotal;
    $("nowCartPrefix").textContent = cfg.cart.prefix + "-...";
    $("nowUpdated").textContent = cfg.updatedAt ? "Ostatnia zmiana: " + new Date(cfg.updatedAt).toLocaleString("pl-PL") : "Ustawienia domyślne (jeszcze nic nie zapisano w panelu).";

    var db = $("duetPools").querySelector("tbody");
    db.innerHTML = "";
    (state.duetPools || []).forEach(function (p) {
      var tr = document.createElement("tr");
      tr.innerHTML = "<td><b></b> </td><td></td>";
      tr.children[0].firstChild.textContent = p.prefix;
      if (p.current) tr.children[0].insertAdjacentHTML("beforeend", '<span class="tag">aktywna</span>');
      tr.children[1].textContent = p.codes;
      db.appendChild(tr);
    });

    var tb = $("pools").querySelector("tbody");
    tb.innerHTML = "";
    state.pools.forEach(function (p) {
      var tr = document.createElement("tr");
      tr.innerHTML = "<td><b></b> </td><td></td><td></td><td></td>";
      tr.children[0].firstChild.textContent = p.prefix;
      if (p.current) tr.children[0].insertAdjacentHTML("beforeend", '<span class="tag">aktywna</span>');
      tr.children[1].textContent = p.codes;
      tr.children[2].textContent = p.remainingIssues;
      tr.children[3].textContent = p.fullyIssued;
      tb.appendChild(tr);
    });

    var hb = $("history").querySelector("tbody");
    hb.innerHTML = "";
    (cfg.history || []).slice().reverse().forEach(function (h) {
      var tr = document.createElement("tr");
      tr.innerHTML = "<td class='muted'></td><td></td><td></td>";
      tr.children[0].textContent = new Date(h.ts).toLocaleString("pl-PL");
      tr.children[1].textContent = h.duet;
      tr.children[2].textContent = h.cart;
      hb.appendChild(tr);
    });
    if (!(cfg.history || []).length) hb.innerHTML = "<tr><td class='muted'>Brak zmian.</td></tr>";
  }

  function load(first) {
    return api("/admin/api/state").then(function (data) {
      if (data._status === 403) {
        $("app").style.display = "none";
        $("login").style.display = "block";
        if (!first) show($("loginMsg"), "Złe hasło.", false);
        return;
      }
      state = data;
      $("login").style.display = "none";
      $("app").style.display = "block";
      if (first || !$("duetPercent").value) fill(data.config);
      if (!$("addPrefix").value) $("addPrefix").value = data.config.cart.prefix;
      render();
    });
  }

  PRESETS.forEach(function (p, i) {
    var b = document.createElement("button");
    b.className = "preset";
    b.setAttribute("data-i", i);
    b.innerHTML = "<strong></strong><span></span>";
    b.firstChild.textContent = p.title;
    b.lastChild.textContent = p.note;
    b.onclick = function () {
      fill({ duet: p.duet, cart: p.cart });
      $("addPrefix").value = $("addKind").value === "duet" ? p.duet.prefix : p.cart.prefix;
      $("saveMsg").className = "msg";
    };
    $("presets").appendChild(b);
  });

  ["duetPercent", "duetPrefix", "cartPercent", "cartPrefix"].forEach(function (id) { $(id).addEventListener("input", markPreset); });

  $("loginBtn").onclick = function () {
    key = $("key").value.trim();
    try { localStorage.setItem("cobbo_admin_key", key); } catch (e) {}
    load(true).then(function () { if (state) $("loginMsg").className = "msg"; });
  };
  $("key").addEventListener("keydown", function (e) { if (e.key === "Enter") $("loginBtn").click(); });

  $("saveBtn").onclick = function () {
    var f = form();
    var text = "Włączyć na stronie: " + f.duet.name + " -" + f.duet.percent + "% (kody " + f.duet.prefix + ") oraz -" + f.cart.percent + "% na koszyk od " + f.cart.minTotal + " zł (kody " + f.cart.prefix + ")?";
    if (!window.confirm(text)) return;
    $("saveBtn").disabled = true;
    api("/admin/api/config", f).then(function (data) {
      $("saveBtn").disabled = false;
      if (!data.ok) {
        show($("saveMsg"), data.error || "Nie udało się zapisać.", false);
        if (data.needCodes) {
          var duetMissing = data.error.indexOf("DUET") !== -1;
          $("addKind").value = duetMissing ? "duet" : "cart";
          $("addPrefix").value = duetMissing ? f.duet.prefix : f.cart.prefix;
        }
        return;
      }
      show($("saveMsg"), "Zapisane. Strona przełączy się w ciągu około minuty.", true);
      load(false);
    }).catch(function () {
      $("saveBtn").disabled = false;
      show($("saveMsg"), "Brak połączenia z Workerem.", false);
    });
  };

  function parseCodes() {
    var prefix = $("addPrefix").value.trim().toUpperCase();
    var found = ($("addCodes").value.toUpperCase().match(/[A-Z0-9]+-[A-Z0-9-]+/g) || []).filter(function (c) {
      return c.indexOf(prefix + "-") === 0;
    });
    return { kind: $("addKind").value, prefix: prefix, codes: found.filter(function (c, i) { return found.indexOf(c) === i; }) };
  }

  function updateCount() {
    var p = parseCodes();
    $("addCount").textContent = p.prefix ? "Znaleziono kodów " + p.prefix + ": " + p.codes.length : "";
  }
  $("addCodes").addEventListener("input", updateCount);
  $("addPrefix").addEventListener("input", updateCount);
  $("addKind").addEventListener("change", function () {
    var f = form();
    $("addPrefix").value = $("addKind").value === "duet" ? f.duet.prefix : f.cart.prefix;
    updateCount();
  });

  $("addBtn").onclick = function () {
    var p = parseCodes();
    if (!p.codes.length) { show($("addMsg"), "Nie znalazłem kodów zaczynających się od " + (p.prefix || "?") + "-.", false); return; }
    p.replace = $("addReplace").checked;
    if (p.replace && !window.confirm("Usunąć WSZYSTKIE obecne kody z puli " + p.prefix + " i zastąpić je " + p.codes.length + " nowymi?")) return;
    $("addBtn").disabled = true;
    api("/admin/api/codes", p).then(function (data) {
      $("addBtn").disabled = false;
      if (!data.ok) { show($("addMsg"), data.error || "Nie udało się dodać kodów.", false); return; }
      show($("addMsg"), (p.replace ? "Pula " + p.prefix + " zastąpiona. " : "Dodano nowych kodów: " + data.added + ". ") + "W puli " + p.prefix + " jest teraz " + data.total + ".", true);
      $("addReplace").checked = false;
      $("addCodes").value = "";
      updateCount();
      load(false);
    }).catch(function () {
      $("addBtn").disabled = false;
      show($("addMsg"), "Brak połączenia z Workerem.", false);
    });
  };

  if (key) { $("key").value = key; load(true); }
})();
</script>
</body>
</html>`;
