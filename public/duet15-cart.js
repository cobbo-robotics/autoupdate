(function () {
  "use strict";

  /*
  ============================================================
  COBBO DUET15 - MODUŁ KOSZYKOWY v9.5 (WYBÓR: DUET20 ALBO -15% NA KOSZYK)
  ============================================================

  MECHANIZM:

  Klient ma pierwszy zwykły produkt DUET15 w koszyku.

  W karuzeli wybiera drugi produkt.

  Worker /promo15/prepare:
    synchronizuje kopię PROMO pierwszego produktu 1:1,
    zwraca losowy kod D20...

  Drugi produkt dodajemy jako zwykły sourceId.

  Pierwszy produkt podmieniamy sourceId -> promoId.

  Losowy kod rabatowy jest automatycznie stosowany w Sky-Shop.

  Kod działa wyłącznie na kategorię produktów PROMO.

  NOWOŚĆ v9 - ODPORNE WYKRYWANIE ID KOSZYKA:

    4 źródła: ukryte pole, scope AngularJS, zapytania sklepu
    do API koszyka, zapamiętane ID z poprzedniego odczytu,
    każde ID spoza formularza weryfikowane przez API,
    ponawianie do 6 s zamiast natychmiastowego błędu,
    wyszukiwanie ID w tle już przy wyświetleniu karuzeli,
    jednorazowe automatyczne przeładowanie i wznowienie,
    diagnostyka w konsoli + zdarzenie "error_cart_id".

  v9.11 (2026-12-15): ochrona limitu CPU Workera — przy wstrzymanym
    DUET albo po błędzie Workera nie wołamy /promo15/prices
    (wcześniej koszyk pytał co 2,5 s, ~1000 przekroczeń CPU/dobę).
  v9.10 (2026-12-14): tryb awaryjny cen. Gdy Worker nie ma cen
    (Sky-Shop blokuje go HTTP 429), ceny pobiera przeglądarka
    z publicznego API sklepu; pokazujemy wtedy tylko rabat
    na cały koszyk (DUET wymaga /promo15/prepare).
  NOWOŚĆ v9.1:

    5. źródło ID koszyka: UUID z ciasteczek, localStorage,
    sessionStorage i z kodu strony /cart pobranej w tle
    (jak w cobbo-cart-bridge.js, ale z weryfikacją produktów),
    obsługa wyboru z kreatora DUET15 na podstronie,
    komunikat, gdy wybór z kreatora nie może zostać
    aktywowany, bo w koszyku są inne produkty,
    miniatura COBBO i6.

  NOWOŚĆ v9.2:

    rabat podniesiony z 15% do 20%,
    procent i nazwa promocji widoczna dla klienta
    w stałych DISCOUNT_PERCENT i PROMO_NAME.

  NOWOŚĆ v9.3:

    nowa pula kodów Sky-Shop DUET20 z prefiksem D20- (20%),
    stare kody D15 są rozpoznawane jako kody promocji:
    moduł je zdejmuje i wstawia aktualny kod D20.

  NOWOŚĆ v9.4 - WYBÓR RABATU:

    po kliknięciu "Dobierz" klient widzi dwie karty
    z wyliczoną oszczędnością:
      A) -20% na pierwszy produkt (dotychczasowy DUET20),
      B) -15% na cały koszyk (kod CK15 z puli w Workerze
         kreatora zestawów; każdy kod wydawany najwyżej 2 razy,
         ten sam klient dostaje ten sam kod).
    Koszyk zmienia się dopiero po wyborze karty.
    Kod CK15 jest zdejmowany, gdy w koszyku zostaje
    jedna sztuka jednego produktu.

  NOWOŚĆ v9.5 - CZYTELNIEJSZY WYBÓR:

    nagłówek "oszczędź do X zł" (najlepsza para),
    dwa kafelki rabatu od razu nad karuzelą
    (domyślnie korzystniejszy), na każdej karcie
    kwota oszczędności dla wybranego rabatu,
    "Dobierz" od razu uruchamia wybraną opcję.
    Przy -15% karty poniżej progu 800 zł są wyłączone
    z informacją, ile brakuje.

  UWAGA: ten skrypt NIE liczy rabatu.
    - promoPrice (cena po rabacie) przychodzi z Workera
      /promo15/prices,
    - faktyczny rabat w koszyku daje kod D20-... w Sky-Shop.
    Oba miejsca muszą być ustawione na 20%.
  ============================================================
  */

  /*
  Procent rabatu pokazywany klientowi.
  MUSI być zgodny z kodem D20 w Sky-Shop i promoPrice z Workera.
  */

  var DISCOUNT_PERCENT = 20;

  /*
  Nazwa promocji widoczna dla klienta w koszyku.
  Wewnętrzne nazwy (ścieżki /promo15,
  klucze storage, statystyki "duet15") zostają bez zmian.
  */

  var PROMO_NAME = "DUET20";

  var WORKER =
    "https://cobbo-duet15.biuro-technology.workers.dev";

  var PRICES_URL =
    WORKER + "/promo15/prices";

  var PREPARE_URL =
    WORKER + "/promo15/prepare";

  var CODE_URL =
    WORKER + "/promo15/code";

  var ROOT_ID =
    "cobbo-cart-duet15-v3";

  var STYLE_ID =
    "cobbo-cart-duet15-v3-style";

  /*
  Prefiks aktualnych kodów promocji (pula DUET20 w Sky-Shop).
  */

  var DUET_CODE_PREFIX =
    "D20";

  /*
  v9.4: opcja B - rabat na cały koszyk (pula kodów CK15
  w Workerze kreatora zestawów). Procent MUSI być zgodny z kodami
  CK15 w Sky-Shop i DISCOUNT_PERCENT w Workerze cobbo-kreator.
  */

  var CART_DISCOUNT_PERCENT = 15;

  var CART_CODE_PREFIX =
    "CK15";

  var CART_CODE_URL =
    "https://cobbo-kreator.biuro-technology.workers.dev/api/claim";

  var CART_TOKEN_STORAGE_KEY =
    "cobbo_ck15_token";

  /*
  Próg kodów CK15 w Sky-Shop ("Powyżej ceny zamówienia").
  */

  var CART_CODE_MIN_TOTAL = 800;

  /*
  Prefiksy starych kodów (15%). Takie kody moduł zdejmuje
  z koszyka i podmienia na aktualny kod D20.
  */

  var LEGACY_CODE_PREFIXES = [
    "D15"
  ];

  /*
  v9.6: stare prefiksy rabatu na cały koszyk (np. CK15 po przejściu
  na CK05). Moduł traktuje je jak swoje kody, żeby móc je zdjąć.
  */

  var CART_LEGACY_PREFIXES = [];

  var KREATOR_PRODUCTS_URL =
    "https://cobbo-promo-products.biuro-technology.workers.dev/products";

  var PROMO_CONFIG_URL =
    "https://cobbo-kreator.biuro-technology.workers.dev/api/config";

  var CART_ID_STORAGE_KEY =
    "cobbo_duet15_cart_id";

  var PENDING_STORAGE_KEY =
    "cobbo_duet15_pending";

  /*
  ============================================================
  MINIATURY
  ============================================================
  */

  var META = {

    "lf90": {
      shortName: "Robot sprzątający COBBO LF90 PRIME",
      image:
        "https://cobbo.pl/images/cobbo/7000-8000/Robot-odkurzajaco-mopujacy-COBBO-LF90-PRIME_%5B7023%5D_480.jpg"
    },

    "gt1": {
      shortName: "Mop elektryczny COBBO Aquelo",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/aquelo-clean.webp"
    },

    "gt2": {
      shortName: "Mop elektryczny COBBO Aquelo PRO",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/aquelo-pro-clean.webp"
    },

    "smartfry360": {
      shortName: "Frytkownica beztłuszczowa SMART FRY 360 AI",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/min-airfry.webp"
    },

    "k1": {
      shortName: "Kuweta samo-opróżniająca K1",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/k1-clean.webp"
    },

    "k2": {
      shortName: "Kuweta samo-opróżniająca K2",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/k2-clean.webp"
    },

    "ultra-steam-uv": {
      shortName: "Odkurzacz pionowy ULTRA STEAM UV",
      image:
        "https://cobbo.pl/images/cobbo/4000-5000/Odkurzacz-pionowy-z-funkcja-pary-COBBO-ULTRA-STEAM-UV_%5B4577%5D_480.jpg"
    },

    "g7": {
      shortName: "Odkurzacz pionowy COBBO G7",
      image:
        "https://cobbo.pl/images/cobbo/4000-5000/Odkurzacz-pionowy-bezprzewodowy-COBBO-G7_%5B4357%5D_480.jpg"
    },

    "g7-pro": {
      shortName: "Odkurzacz pionowy ze stacją COBBO G7 PRO",
      image:
        "https://cobbo.pl/images/cobbo/4000-5000/Odkurzacz-pionowy-bezprzewodowy-COBBO-G7-PRO_%5B4358%5D_480.jpg"
    },

    "m5-vapor": {
      shortName: "Odkurzacz piorący M5 VAPOR+",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/vapor-clean.webp"
    },

    "steam-compact": {
      shortName: "Prasowalnica parowa Steam One COMPACT 32”",
      image:
        "https://cobbo.pl/create_size_image.php?img=images/cobbo/6000-7000/Prasowalnica-parowa-COBBO-Steam-One-COMPACT-32-15_[6609]_600.jpg"
    },

    "steam-pro": {
      shortName: "Prasowalnica parowa Steam One PRO 40”",
      image:
        "https://cobbo.pl/create_size_image.php?img=images/cobbo/6000-7000/Prasowalnica-parowa-COBBO-Steam-One-PRO-40-15_[6616]_600.jpg"
    },

    "e6-pro": {
      shortName: "Robot do mycia okien COBBO e6 PRO",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/min-gwarancja2.png"
    },

    "e6-slim": {
      shortName: "Robot do mycia okien OBBO e6 Slim",
      image:
        "https://cobbo.pl/images/cobbo/3000-4000/Robot-do-mycia-okien-COBBO-e6-slim_%5B3646%5D_480.jpg"
    },

    "i5": {
      shortName: "Robot do mycia okien COBBO i5",
      image:
        "https://cobbo.pl/images/cobbo/2000-3000/Robot-do-mycia-okien-COBBO-i5_%5B2513%5D_480.jpg"
    },

    "i6": {
      shortName: "Robot do mycia okien ze stacją COBBO i6",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/172853127140517af577e.jpg"
    },

    "q6": {
      shortName: "Robot do mycia okien COBBO Q6",
      image:
        "https://cobbo.pl/images/cobbo/4000-5000/Robot-do-mycia-okien-COBBO-Q6_%5B4554%5D_480.jpg"
    },

    "q6-pro": {
      shortName: "Robot do mycia okien COBBO Q6 PRO",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/min1(1).png"
    },

    "7-black-pro": {
      shortName: "Robot kuchenny COBBO 7 Black PRO",
      image:
        "https://cobbo.pl/images/cobbo/5000-6000/Robot-kuchenny-COBBO-7-Black-PRO_%5B5596%5D_480.jpg"
    },

    "7-smart-i": {
      shortName: "Robot kuchenny COBBO 7 Smart-i",
      image:
        "https://cobbo.pl/images/cobbo/5000-6000/Robot-kuchenny-COBBO-7-Smart-i_%5B5701%5D_480.jpg"
    },

    "pro28-elite": {
      shortName: "Robot sprzątajacy PRO 28 ELITE",
      image:
        "https://cobbo.pl/images/cobbo/6000-7000/Robot-odkurzajaco-mopujacy-COBBO-PRO-28-ELITE_%5B6214%5D_480.jpg"
    },

    "h7": {
      shortName: "Suszarka jonizująca H7 AI Plasma Silk",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/h7-clean.webp"
    },

    "d9": {
      shortName: "Suszarko-lokówka D9 SUPREME 9w1",
      image:
        "https://cobbo.pl/images/cobbo/6000-7000/Suszarka-wielofunkcyjna-9w1-COBBO-D9-SUPREME_%5B6277%5D_480.jpg"
    },

    "s4": {
      shortName: "Prostownica powietrzna S4 ProAir",
      image:
        "https://cobbo.pl/upload/cobbo/images/czyste-min/min-s4-clean.webp"
    },

    "TP7": {
      shortName: "Robot kuchenny COBBO 7",
      image:
        "https://cobbo.pl/create_size_image.php?img=images/cobbo/1000-2000/Robot-kuchenny-COBBO-7_[1778]_600.jpg"
    }

  };

  /*
  ============================================================
  DOSTĘP DO GŁÓWNEJ STRONY KOSZYKA
  ============================================================
  */

  var PW;
  var PD;

  try {

    PW = window.parent;
    PD = PW.document;

  } catch (error) {

    console.error(
      "DUET15: brak dostępu do parent document.",
      error
    );

    return;

  }

  /*
  Iframe jest wyłącznie loaderem.
  */

  try {

    if (window.frameElement) {

      window.frameElement.style.cssText =
        "display:none!important;" +
        "width:0!important;" +
        "height:0!important;" +
        "min-height:0!important;" +
        "border:0!important;" +
        "margin:0!important;" +
        "padding:0!important;";

    }

  } catch (error) {}

  /*
  Fetch wykonujemy z kontekstu cobbo.pl.
  */

  var SHOP_FETCH =
    typeof PW.fetch === "function"
      ? PW.fetch.bind(PW)
      : fetch;

  var products = [];
  var sourceById = {};
  var promoById = {};

  var refreshBusy = false;
  var actionBusy = false;
  var repairBusy = false;
  var rollbackBusy = false;
  var refreshTimer = null;

  var knownCartId = "";
  var networkCartId = "";
  var cartIdWarmupBusy = false;

  /*
  ============================================================
  ANONIMOWE STATYSTYKI MODUŁU
  ============================================================
  */

  var STATS_URL =
    "https://cobbo-module-stats.biuro-technology.workers.dev/track";

  function trackModuleEvent(
    moduleName,
    eventName,
    sourceProductId,
    targetProductId
  ) {

    var payload =
      JSON.stringify({
        module: moduleName,
        event: eventName,
        sourceProductId: Number(sourceProductId || 0),
        targetProductId: Number(targetProductId || 0)
      });


    /*
    sendBeacon nie blokuje działania koszyka i ma największą
    szansę dotrzeć również tuż przed przeładowaniem strony.
    */

    try {

      if (
        PW.navigator &&
        typeof PW.navigator.sendBeacon === "function"
      ) {

        var blob =
          new Blob(
            [payload],
            { type: "text/plain;charset=UTF-8" }
          );

        if (PW.navigator.sendBeacon(STATS_URL, blob)) {
          return;
        }

      }

    } catch (error) {}


    /*
    Fallback.
    */

    try {

      fetch(
        STATS_URL,
        {
          method: "POST",
          mode: "cors",
          cache: "no-store",
          keepalive: true,
          headers: {
            "Content-Type": "text/plain;charset=UTF-8"
          },
          body: payload
        }
      ).catch(function () {});

    } catch (error) {}

  }

  /*
  ============================================================
  HELPERY
  ============================================================
  */

  function money(value) {

    return Number(value).toLocaleString(
      "pl-PL",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }
    ) + " zł";

  }

  function escapeHtml(value) {

    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  }

  function delay(ms) {

    return new Promise(
      function (resolve) {
        setTimeout(resolve, ms);
      }
    );

  }

  async function waitFor(condition, timeout, interval) {

    timeout = Number(timeout || 7000);
    interval = Number(interval || 120);

    var start = Date.now();

    while (Date.now() - start < timeout) {

      try {

        if (condition()) {
          return true;
        }

      } catch (error) {}

      await delay(interval);

    }

    return false;

  }

  async function workerJSON(url, options) {

    var response =
      await fetch(url, options || {});

    var text =
      await response.text();

    var data;

    try {

      data = JSON.parse(text);

    } catch (error) {

      throw new Error(
        "Worker zwrócił nieprawidłową odpowiedź."
      );

    }

    if (
      !response.ok ||
      !data ||
      data.ok === false
    ) {

      console.error(
        "DUET15 Worker error:",
        response.status,
        data
      );

      throw new Error(
        data && data.error
          ? data.error
          : "Błąd połączenia z Workerem."
      );

    }

    return data;

  }

  function shortName(product) {

    var meta = META[product.key] || {};

    return (
      meta.shortName ||
      product.name ||
      "Produkt COBBO"
    );

  }

  function imageOf(product) {

    var meta = META[product.key] || {};

    return meta.image || "";

  }

  /*
  ============================================================
  v9.10: TRYB AWARYJNY CEN (gdy Worker DUET nie ma cen)

  Worker DUET pobiera ceny z API Sky-Shop. Gdy Sky-Shop blokuje
  Workera (HTTP 429), ceny pobiera przeglądarka klienta przez
  publiczne API sklepu (proxy_public_api /products/ID).
  W tym trybie pokazujemy tylko opcję "-X% na cały koszyk",
  bo DUET (/promo15/prepare) też wymaga API Sky-Shop.
  ============================================================
  */

  var duetOffline = false;

  /*
  2026-12-15: DUET (-X% na pierwszy produkt) WSTRZYMANY do czasu
  odblokowania API przez Sky-Shop. Moduł pokazuje tylko rabat
  na cały koszyk. Aby przywrócić DUET: DUET_PAUSED = false.
  */
  var DUET_PAUSED = true;

  /*
  v9.11: ochrona limitu CPU Workera. Po błędzie /promo15/prices
  nie pytamy Workera przez 15 min (sessionStorage, cała sesja klienta),
  a nieudane pobranie cen ponawiamy najwyżej raz na minutę.
  */
  var PRICES_BACKOFF_KEY = "cobbo_duet_prices_backoff";
  var PRICES_BACKOFF_MS = 15 * 60 * 1000;
  var pricesRetryAt = 0;

  function pricesBackoffActive() {
    try {
      return Number(PW.sessionStorage.getItem(PRICES_BACKOFF_KEY) || 0) > Date.now();
    } catch (error) {
      return false;
    }
  }

  function setPricesBackoff() {
    try {
      PW.sessionStorage.setItem(PRICES_BACKOFF_KEY, String(Date.now() + PRICES_BACKOFF_MS));
    } catch (error) {}
  }

  var FALLBACK_PAIRS = [
    ["s4", 592, 732], ["smartfry360", 630, 706], ["k1", 548, 707],
    ["k2", 549, 708], ["ultra-steam-uv", 482, 684], ["g7", 451, 710],
    ["g7-pro", 452, 711], ["m5-vapor", 490, 712], ["steam-compact", 547, 713],
    ["steam-pro", 546, 714], ["e5", 317, 715], ["e6-pro", 559, 716],
    ["e6-slim", 349, 717], ["i5", 255, 718], ["i6", 628, 746],
    ["q6", 419, 683], ["q6-pro", 634, 720], ["7-black-pro", 575, 721],
    ["TP7", 162, 733], ["7-smart-i", 411, 722], ["pro28-elite", 622, 724],
    ["h7", 545, 725], ["d9", 553, 726], ["gt1", 738, 755],
    ["gt2", 739, 756], ["lf90", 658, 775]
  ];

  var FALLBACK_CACHE_KEY = "cobbo_duet_fb_prices_v1";
  var FALLBACK_CACHE_MS = 30 * 60 * 1000;

  function readFallbackCache() {
    try {
      var raw = PW.sessionStorage.getItem(FALLBACK_CACHE_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if (data && Date.now() - data.t < FALLBACK_CACHE_MS && data.prices) {
        return data.prices;
      }
    } catch (error) {}
    return {};
  }

  function writeFallbackCache(prices) {
    try {
      PW.sessionStorage.setItem(
        FALLBACK_CACHE_KEY,
        JSON.stringify({ t: Date.now(), prices: prices })
      );
    } catch (error) {}
  }

  async function fetchPublicPrice(id) {
    var response =
      await SHOP_FETCH(
        "https://cobbo.pl/proxy_public_api?endpoint=/sky2/api-public/products/" + Number(id),
        {
          method: "GET",
          credentials: "include",
          headers: { "Accept": "application/json", "lang": "pl" }
        }
      );

    if (!response.ok) {
      return null;
    }

    var data = await response.json();
    var gross = Number(data && data.price && data.price.gross);

    return Number.isFinite(gross) && gross > 0 ? gross : null;
  }

  async function loadFallbackProducts() {
    var pairs = FALLBACK_PAIRS.map(function (pair) {
      return { key: pair[0], sourceId: pair[1], promoId: pair[2], name: "" };
    });

    /*
    v9.11: lista par wyłącznie z FALLBACK_PAIRS — bez dodatkowego
    zapytania do Workera (każde jego wywołanie zużywa limit CPU).
    */

    var prices = readFallbackCache();
    var missing = pairs.filter(function (pair) { return !prices[pair.sourceId]; });

    for (var i = 0; i < missing.length; i += 6) {
      await Promise.all(
        missing.slice(i, i + 6).map(async function (pair) {
          try {
            var price = await fetchPublicPrice(pair.sourceId);
            if (price) {
              prices[pair.sourceId] = price;
            }
          } catch (error) {}
        })
      );
    }

    writeFallbackCache(prices);

    return pairs
      .filter(function (pair) { return prices[pair.sourceId]; })
      .map(function (pair) {
        var regular = prices[pair.sourceId];
        return {
          key: pair.key,
          name: pair.name,
          sourceId: pair.sourceId,
          promoId: pair.promoId,
          regularPrice: regular,
          promoPrice: Math.round(regular * (100 - DISCOUNT_PERCENT)) / 100
        };
      });
  }

  function buildIndexes() {

    sourceById = {};
    promoById = {};

    products.forEach(
      function (product) {
        sourceById[Number(product.sourceId)] = product;
        promoById[Number(product.promoId)] = product;
      }
    );

  }

  /*
  ============================================================
  STYLE
  ============================================================
  */

  function installStyles() {

    if (PD.getElementById(STYLE_ID)) {
      return;
    }

    var style =
      PD.createElement("style");

    style.id = STYLE_ID;

    style.textContent = `

      #${ROOT_ID},
      #${ROOT_ID} * {
        box-sizing: border-box;
        font-family:
          SF Pro Display,
          -apple-system,
          BlinkMacSystemFont,
          "Segoe UI",
          Arial,
          sans-serif !important;
      }

      #${ROOT_ID} {
        width: 100%;
        margin: 22px 0 27px;
        color: #111;
      }

      #${ROOT_ID} .duet15-box {
        width: 100%;
        padding: 20px 22px 21px;
        overflow: hidden;
        border: 1px solid #e2e5e9;
        border-radius: 20px;
        background:
          linear-gradient(
            135deg,
            #ffffff 0%,
            #fff7f8 100%
          );
        box-shadow:
          0 10px 28px
          rgba(15,23,42,.06);
      }

      #${ROOT_ID} .duet15-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
        margin-bottom: 14px;
      }

      #${ROOT_ID} .duet15-title {
        margin: 0;
        color: #111;
        font-size: 30px;
        line-height: 1.1;
        font-weight: 850;
        letter-spacing: -.5px;
      }

      #${ROOT_ID} .duet15-title strong {
        color: #e30613;
        font-size: 40px;
        font-weight: 900;
        letter-spacing: -.8px;
        white-space: nowrap;
      }

      #${ROOT_ID} .duet15-sub {
        margin: 9px 0 0;
        color: #24272c;
        font-size: 15px;
        line-height: 1.4;
        font-weight: 700;
      }

      #${ROOT_ID} .duet15-discount-value {
        display: inline-block;
        margin: 0 2px;
        color: #e30613;
        font-size: 18px;
        line-height: 1;
        font-weight: 900;
        letter-spacing: -.2px;
      }

      #${ROOT_ID} .duet15-benefit {
        display: inline-flex;
        margin-top: 7px;
        padding: 5px 9px;
        border-radius: 999px;
        background: #fff0f1;
        color: #bd0611;
        font-size: 11px;
        line-height: 1.1;
        font-weight: 800;
      }

      #${ROOT_ID} .duet15-nav {
        display: flex;
        flex: 0 0 auto;
        gap: 7px;
      }

      #${ROOT_ID} .duet15-arrow {
        width: 40px;
        height: 40px;
        padding: 0;
        border: 1px solid #d9dde3;
        border-radius: 999px;
        background: #fff;
        color: #111;
        font-size: 23px;
        line-height: 1;
        cursor: pointer;
      }

      #${ROOT_ID} .duet15-track {
        display: flex;
        gap: 11px;
        width: 100%;
        overflow-x: auto;
        padding: 2px 1px 5px;
        scroll-snap-type: x mandatory;
        scroll-behavior: smooth;
        overscroll-behavior-x: contain;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }

      #${ROOT_ID}
      .duet15-track::-webkit-scrollbar {
        display: none;
      }

      #${ROOT_ID} .duet15-card {
        flex: 0 0 176px;
        overflow: hidden;
        border: 1px solid #e1e4e8;
        border-radius: 16px;
        background: #fff;
        scroll-snap-align: start;
      }

      #${ROOT_ID} .duet15-image {
        width: 100%;
        aspect-ratio: 1 / 1;
        overflow: hidden;
        background: #f5f6f8;
      }

      #${ROOT_ID} .duet15-image img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
      }

      #${ROOT_ID} .duet15-fallback {
        display: none;
        width: 100%;
        height: 100%;
        padding: 15px;
        align-items: center;
        justify-content: center;
        color: #777f89;
        font-size: 12px;
        font-weight: 800;
        text-align: center;
      }

      #${ROOT_ID} .duet15-content {
        padding: 11px;
      }

      #${ROOT_ID} .duet15-name {
        min-height: 34px;
        overflow: hidden;
        color: #1d2127;
        font-size: 12.5px;
        line-height: 1.28;
        font-weight: 750;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
      }

      #${ROOT_ID} .duet15-price {
        margin-top: 8px;
        color: #111;
        font-size: 16px;
        line-height: 1;
        font-weight: 850;
      }

      #${ROOT_ID} .duet15-add {
        width: 100%;
        min-height: 36px;
        margin-top: 9px;
        padding: 0 10px;
        border: 0;
        border-radius: 999px;
        background: #111;
        color: #fff;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
      }

      #${ROOT_ID} .duet15-add:hover {
        opacity: .9;
      }

      #${ROOT_ID} .duet15-add:disabled {
        opacity: .45;
        cursor: wait;
      }

      #${ROOT_ID} .duet15-modes {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin: 4px 0 14px;
      }

      #${ROOT_ID} .duet15-mode {
        position: relative;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border: 1.5px solid #e1e4e8;
        border-radius: 14px;
        background: #fff;
        color: #111;
        text-align: left;
        font: inherit;
        cursor: pointer;
        transition: border-color .15s, box-shadow .15s;
      }

      #${ROOT_ID} .duet15-mode:hover {
        border-color: #c4c9d0;
      }

      #${ROOT_ID} .duet15-mode[aria-checked="true"] {
        border-color: #e30613;
        background: #fff7f7;
        box-shadow: 0 6px 16px rgba(227, 6, 19, .12);
      }

      #${ROOT_ID} .duet15-mode-radio {
        flex: 0 0 18px;
        width: 18px;
        height: 18px;
        margin-top: 1px;
        border: 2px solid #c4c9d0;
        border-radius: 999px;
        background: #fff;
      }

      #${ROOT_ID} .duet15-mode[aria-checked="true"] .duet15-mode-radio {
        border-color: #e30613;
        box-shadow: inset 0 0 0 3px #fff;
        background: #e30613;
      }

      #${ROOT_ID} .duet15-mode-body {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
      }

      #${ROOT_ID} .duet15-mode-title {
        color: #111;
        font-size: 14px;
        line-height: 1.2;
        font-weight: 850;
      }

      #${ROOT_ID} .duet15-mode-sub {
        color: #555d67;
        font-size: 11.5px;
        line-height: 1.3;
        font-weight: 600;
      }

      #${ROOT_ID} .duet15-mode-badge {
        position: absolute;
        top: -9px;
        right: 10px;
        padding: 3px 8px;
        border-radius: 999px;
        background: #e30613;
        color: #fff;
        font-size: 10px;
        font-weight: 800;
        text-transform: uppercase;
      }

      #${ROOT_ID} .duet15-save {
        margin-top: 7px;
        color: #e30613;
        font-size: 12px;
        line-height: 1.2;
        font-weight: 800;
      }

      #${ROOT_ID} .duet15-save span {
        display: block;
        font-size: 11.5px;
        font-weight: 750;
      }

      #${ROOT_ID} .duet15-save strong {
        display: block;
        margin-top: 1px;
        font-size: 18px;
        line-height: 1.1;
        font-weight: 900;
        letter-spacing: -.3px;
        white-space: nowrap;
      }

      #${ROOT_ID} .duet15-save[data-off="1"] {
        color: #8a9098;
        font-weight: 700;
      }

      @media (max-width: 600px) {
        #${ROOT_ID} .duet15-modes {
          grid-template-columns: 1fr;
        }
      }

      #${ROOT_ID} .duet15-card[data-selected="1"] {
        outline: 3px solid #e30613;
        outline-offset: -3px;
      }

      #${ROOT_ID} .duet15-choice {
        display: none;
        margin-top: 12px;
        padding: 12px;
        border: 1px solid rgba(227, 6, 19, .25);
        border-radius: 14px;
        background: #fff7f7;
      }

      #${ROOT_ID} .duet15-choice[data-show="1"] {
        display: block;
      }

      #${ROOT_ID} .duet15-choice-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 10px;
        color: #111;
        font-size: 12.5px;
        line-height: 1.3;
      }

      #${ROOT_ID} .duet15-choice-cancel {
        flex: 0 0 auto;
        border: 0;
        background: transparent;
        color: #555d67;
        font-size: 11.5px;
        font-weight: 700;
        text-decoration: underline;
        cursor: pointer;
      }

      #${ROOT_ID} .duet15-choice-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }

      #${ROOT_ID} .duet15-choice-card {
        position: relative;
        padding: 12px;
        border: 1px solid #e4e7ec;
        border-radius: 12px;
        background: #fff;
      }

      #${ROOT_ID} .duet15-choice-card[data-best="1"] {
        border-color: #e30613;
        box-shadow: 0 6px 16px rgba(227, 6, 19, .12);
      }

      #${ROOT_ID} .duet15-choice-card[data-disabled="1"] {
        opacity: .55;
      }

      #${ROOT_ID} .duet15-choice-badge {
        position: absolute;
        top: -9px;
        right: 10px;
        padding: 3px 8px;
        border-radius: 999px;
        background: #e30613;
        color: #fff;
        font-size: 10px;
        font-weight: 800;
        text-transform: uppercase;
      }

      #${ROOT_ID} .duet15-choice-title {
        color: #111;
        font-size: 13.5px;
        line-height: 1.25;
        font-weight: 850;
      }

      #${ROOT_ID} .duet15-choice-save {
        margin-top: 5px;
        color: #e30613;
        font-size: 17px;
        line-height: 1.1;
        font-weight: 850;
      }

      #${ROOT_ID} .duet15-choice-note {
        margin-top: 4px;
        color: #787f88;
        font-size: 11px;
        line-height: 1.3;
      }

      #${ROOT_ID} .duet15-choice-btn {
        width: 100%;
        min-height: 36px;
        margin-top: 10px;
        border: 0;
        border-radius: 999px;
        background: #111;
        color: #fff;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
      }

      #${ROOT_ID} .duet15-choice-card[data-best="1"] .duet15-choice-btn {
        background: #e30613;
      }

      #${ROOT_ID} .duet15-choice-btn:disabled {
        opacity: .45;
        cursor: not-allowed;
      }

      @media (max-width: 520px) {
        #${ROOT_ID} .duet15-choice-grid {
          grid-template-columns: 1fr;
        }
      }

      #${ROOT_ID} .duet15-rule {
        margin-top: 9px;
        color: #787f88;
        font-size: 10.5px;
        line-height: 1.35;
      }

      #${ROOT_ID} .duet15-status {
        display: none;
        margin-top: 10px;
        padding: 9px 11px;
        border-radius: 10px;
        background: #f5f6f8;
        color: #555d67;
        font-size: 11.5px;
        line-height: 1.35;
        font-weight: 650;
      }

      #${ROOT_ID}
      .duet15-status[data-show="1"] {
        display: block;
      }

      #${ROOT_ID}
      .duet15-status[data-error="1"] {
        background: #fff0f0;
        color: #a30000;
      }

      #${ROOT_ID} .duet15-active {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
        width: 100%;
        padding: 15px 18px;
        border: 1px solid #cfe7d3;
        border-radius: 16px;
        background: #f3fbf4;
        box-shadow: 0 7px 20px rgba(22, 101, 52, .06);
      }

      #${ROOT_ID} .duet15-active-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }

      #${ROOT_ID} .duet15-active-check {
        display: flex;
        flex: 0 0 34px;
        width: 34px;
        height: 34px;
        align-items: center;
        justify-content: center;
        border-radius: 999px;
        background: #257a32;
        color: #fff;
        font-size: 18px;
        line-height: 1;
        font-weight: 900;
      }

      #${ROOT_ID} .duet15-active-label {
        margin: 0 0 3px;
        color: #257a32;
        font-size: 11px;
        line-height: 1.1;
        font-weight: 850;
        text-transform: uppercase;
        letter-spacing: .45px;
      }

      #${ROOT_ID} .duet15-active-product {
        color: #171a1f;
        font-size: 15px;
        line-height: 1.28;
        font-weight: 800;
      }

      #${ROOT_ID} .duet15-active-prices {
        display: flex;
        align-items: baseline;
        justify-content: flex-end;
        gap: 8px;
        flex: 0 0 auto;
        white-space: nowrap;
      }

      #${ROOT_ID} .duet15-active-old {
        color: #8a9098;
        font-size: 12px;
        font-weight: 650;
        text-decoration: line-through;
      }

      #${ROOT_ID} .duet15-active-new {
        color: #257a32;
        font-size: 20px;
        line-height: 1;
        font-weight: 900;
      }

      #${ROOT_ID} .duet15-active-save {
        margin-left: 3px;
        color: #257a32;
        font-size: 12px;
        font-weight: 800;
      }


      @media (max-width: 767px) {

        #${ROOT_ID} {
          margin: 16px 0 21px;
        }

        #${ROOT_ID} .duet15-box {
          padding: 16px 14px 17px;
          border-radius: 17px;
        }

        #${ROOT_ID} .duet15-title {
          font-size: 22px;
        }

        #${ROOT_ID} .duet15-title strong {
          font-size: 29px;
        }

        #${ROOT_ID} .duet15-sub {
          margin-top: 8px;
          font-size: 13px;
        }

        #${ROOT_ID} .duet15-discount-value {
          font-size: 16px;
        }

        #${ROOT_ID} .duet15-nav {
          display: none;
        }

        #${ROOT_ID} .duet15-track {
          margin-right: -14px;
          padding-right: 14px;
        }

        #${ROOT_ID} .duet15-card {
          flex-basis: 146px;
        }

        #${ROOT_ID} .duet15-content {
          padding: 9px;
        }

        #${ROOT_ID} .duet15-name {
          min-height: 31px;
          font-size: 11.5px;
        }

        #${ROOT_ID} .duet15-price {
          font-size: 14px;
        }

        #${ROOT_ID} .duet15-active {
          align-items: flex-start;
          flex-direction: column;
          gap: 10px;
          padding: 13px 14px;
        }

        #${ROOT_ID} .duet15-active-product {
          font-size: 13px;
        }

        #${ROOT_ID} .duet15-active-prices {
          width: 100%;
          justify-content: flex-start;
        }

        #${ROOT_ID} .duet15-active-new {
          font-size: 18px;
        }

      }

    `;

    PD.head.appendChild(style);

  }

  /*
  ============================================================
  ROOT MODUŁU
  ============================================================
  */

  function removeModule() {

    var existing =
      PD.getElementById(ROOT_ID);

    if (existing) {
      existing.remove();
    }

  }

  function createModuleRoot() {

    var existing =
      PD.getElementById(ROOT_ID);

    if (existing) {
      return existing;
    }

    var list =
      PD.querySelector(".cart-products-list-container");

    if (!list) {
      return null;
    }

    var root =
      PD.createElement("div");

    root.id = ROOT_ID;

    list.insertAdjacentElement("afterend", root);

    return root;

  }

  function setStatus(text, isError) {

    var root =
      PD.getElementById(ROOT_ID);

    if (!root) {
      return;
    }

    var status =
      root.querySelector(".duet15-status");

    if (!status) {
      return;
    }

    status.textContent = text || "";

    status.setAttribute("data-show", text ? "1" : "0");
    status.setAttribute("data-error", isError ? "1" : "0");

  }

  /*
  ============================================================
  ODCZYT PRODUKTÓW Z DOM KOSZYKA
  ============================================================
  */

  function readCartLines() {

    var nodes =
      Array.prototype.slice.call(
        PD.querySelectorAll(
          ".cart-item__products-wrapper > li.cart-item__products"
        )
      );

    return nodes.map(
      function (node) {

        var scope = null;
        var cartItem = null;
        var productId = null;
        var quantity = 1;


        /*
        Próba przez AngularJS.
        */

        try {

          if (
            PW.angular &&
            typeof PW.angular.element === "function"
          ) {

            scope =
              PW.angular.element(node).scope();

            if (scope && scope.cartItem) {

              cartItem = scope.cartItem;

              productId =
                Number(
                  (
                    cartItem.product &&
                    (
                      cartItem.product.id ||
                      cartItem.product.productId ||
                      cartItem.product.product_id
                    )
                  ) ||
                  cartItem.productId ||
                  cartItem.product_id
                );

              quantity =
                Number(cartItem.quantity || 1);

            }

          }

        } catch (error) {}


        /*
        Fallback: ID z URL produktu, np. -p634
        */

        if (!productId) {

          var links =
            node.querySelectorAll("a[href]");

          for (var i = 0; i < links.length; i++) {

            var href =
              links[i].getAttribute("href") || "";

            var match =
              href.match(/-p(\d+)(?:$|[?#])/i);

            if (match && match[1]) {
              productId = Number(match[1]);
              break;
            }

          }

        }


        /*
        Fallback quantity.
        */

        try {

          var input =
            node.querySelector('input[type="number"]');

          if (input && Number(input.value) > 0) {
            quantity = Number(input.value);
          }

        } catch (error) {}


        return {
          node: node,
          scope: scope,
          cartItem: cartItem,
          productId: Number(productId) || null,
          quantity: Number(quantity || 1)
        };

      }
    );

  }

  /*
  ============================================================
  ID PRODUKTÓW Z ODPOWIEDZI API KOSZYKA
  ============================================================
  */

  function extractAllProductIds(data) {

    var ids = [];

    function add(value) {

      var id = Number(parseInt(value, 10));

      if (!Number.isFinite(id)) {
        return;
      }

      if (ids.indexOf(id) === -1) {
        ids.push(id);
      }

    }

    function walk(node) {

      if (!node) {
        return;
      }

      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }

      if (typeof node !== "object") {
        return;
      }

      Object.keys(node).forEach(
        function (key) {

          var value = node[key];
          var lower = key.toLowerCase();

          if (
            lower === "productid" ||
            lower === "product_id" ||
            lower === "id_product" ||
            lower === "product_id_product"
          ) {
            add(value);
          }

          if (
            lower === "product" &&
            value &&
            typeof value === "object"
          ) {
            add(
              value.id ||
              value.productId ||
              value.product_id
            );
          }

          walk(value);

        }
      );

    }

    walk(data);

    return ids;

  }

  /*
  ============================================================
  ID KOSZYKA - ODPORNE WYKRYWANIE (v9)
  ============================================================
  */

  function cleanCartId(value) {

    var v =
      String(value == null ? "" : value).trim();

    if (
      !v ||
      /^(0|null|undefined|false)$/i.test(v) ||
      v.indexOf("{{") !== -1
    ) {
      return "";
    }

    return /^[A-Za-z0-9_-]{1,100}$/.test(v) ? v : "";

  }

  function cartIdFromUrl(url) {

    var text = String(url || "");

    try {
      text = decodeURIComponent(text);
    } catch (error) {}

    var match =
      text.match(
        /\/carts\/(?:bulk\/)?([A-Za-z0-9_-]+)(?=[\/?&#]|$)/i
      );

    if (!match || /^bulk$/i.test(match[1])) {
      return "";
    }

    return cleanCartId(match[1]);

  }

  /*
  Źródło 1: ukryte pole w formularzu.
  */

  function cartIdFromDom() {

    var el =
      PD.querySelector(
        '#orderForm input[name="cart_id"], ' +
        'input[name="cart_id"], ' +
        'input[name="cartId"], ' +
        '[data-cart-id]'
      );

    if (!el) {
      return "";
    }

    return cleanCartId(
      el.value ||
      el.getAttribute("value") ||
      el.getAttribute("data-cart-id")
    );

  }

  /*
  Źródło 2: scope AngularJS Sky-Shop.
  */

  function cartIdFromAngular() {

    if (
      !PW.angular ||
      typeof PW.angular.element !== "function"
    ) {
      return "";
    }

    var selectors = [
      ".discount-input-wrapper",
      ".cart-item__products-wrapper",
      "#orderForm",
      "[ng-controller]",
      "body"
    ];

    var fields = [
      "id",
      "cartId",
      "cart_id",
      "uuid",
      "hash",
      "token"
    ];

    for (var s = 0; s < selectors.length; s++) {

      var el = PD.querySelector(selectors[s]);

      if (!el) {
        continue;
      }

      var scope = null;

      try {
        scope = PW.angular.element(el).scope();
      } catch (error) {}

      var guard = 0;

      while (scope && guard++ < 20) {

        var candidates = [
          scope.cartId,
          scope.cart_id,
          scope.data && scope.data.cartId,
          scope.data && scope.data.cartSelected,
          scope.cartSelected,
          scope.cart
        ];

        for (var c = 0; c < candidates.length; c++) {

          var cand = candidates[c];

          if (cand && typeof cand === "object") {

            for (var f = 0; f < fields.length; f++) {

              var fromObject =
                cleanCartId(cand[fields[f]]);

              if (fromObject) {
                return fromObject;
              }

            }

          } else {

            var fromValue = cleanCartId(cand);

            if (fromValue) {
              return fromValue;
            }

          }

        }

        scope = scope.$parent;

      }

    }

    return "";

  }

  /*
  Źródło 3: zapytania, które sam sklep wysyła do API koszyka.
  Działa również dla zapytań sprzed załadowania iframe'a.
  */

  function startCartIdSniffer() {

    try {

      var perf = PW.performance;

      if (!perf) {
        return;
      }

      if (typeof perf.setResourceTimingBufferSize === "function") {
        perf.setResourceTimingBufferSize(1000);
      }

      perf.getEntriesByType("resource").forEach(
        function (entry) {

          var id = cartIdFromUrl(entry.name);

          if (id) {
            networkCartId = id;
          }

        }
      );

      if (typeof PW.PerformanceObserver === "function") {

        new PW.PerformanceObserver(
          function (list) {

            list.getEntries().forEach(
              function (entry) {

                var id = cartIdFromUrl(entry.name);

                if (id) {
                  networkCartId = id;
                }

              }
            );

          }
        ).observe({
          type: "resource",
          buffered: true
        });

      }

    } catch (error) {}

  }

  /*
  Źródło 4: ID zapamiętane z poprzedniego udanego odczytu.
  */

  function readStoredCartId() {

    try {
      return cleanCartId(
        PW.sessionStorage.getItem(CART_ID_STORAGE_KEY)
      );
    } catch (error) {
      return "";
    }

  }

  function rememberCartId(id) {

    knownCartId = id;

    try {
      PW.sessionStorage.setItem(CART_ID_STORAGE_KEY, id);
    } catch (error) {}

  }

  /*
  Weryfikacja: API musi zwrócić koszyk zawierający
  produkty widoczne na stronie.
  */

  /*
  Źródło 5: każde UUID z ciasteczek, storage i kodu strony /cart.
  Kandydaci z tego źródła są przyjmowani tylko w trybie ścisłym:
  koszyk z API musi zawierać produkt widoczny na stronie.
  */

  var UUID_RE =
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/ig;

  var cartPageUuidsPromise = null;

  function uuidsFromText(text) {

    return String(text || "").match(UUID_RE) || [];

  }

  function uuidCandidatesLocal() {

    var found = [];

    function add(text) {
      uuidsFromText(text).forEach(
        function (id) {
          if (found.indexOf(id) === -1) {
            found.push(id);
          }
        }
      );
    }

    try {
      add(decodeURIComponent(PD.cookie || ""));
    } catch (error) {}

    [PW.localStorage, PW.sessionStorage].forEach(
      function (storage) {
        try {
          for (var i = 0; i < storage.length; i++) {
            var key = storage.key(i);
            add(key + " " + storage.getItem(key));
          }
        } catch (error) {}
      }
    );

    return found;

  }

  function uuidCandidatesFromCartPage() {

    if (!cartPageUuidsPromise) {

      cartPageUuidsPromise =
        SHOP_FETCH(
          "https://cobbo.pl/cart",
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: {
              "Accept": "text/html,application/xhtml+xml,*/*;q=0.8"
            }
          }
        )
          .then(function (response) { return response.text(); })
          .then(function (html) { return uuidsFromText(html); })
          .catch(function () { return []; });

    }

    return cartPageUuidsPromise;

  }

  async function cartIdMatchesCart(cartId, strict) {

    try {

      var response =
        await SHOP_FETCH(
          "https://cobbo.pl/proxy_public_api?endpoint=" +
          "/sky2/api-public/carts/bulk/" +
          encodeURIComponent(cartId),
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: {
              "Accept": "application/json, text/plain, */*",
              "lang": "pl"
            }
          }
        );

      if (!response.ok) {
        return false;
      }

      var data = await response.json();

      var apiIds = extractAllProductIds(data);

      var domIds =
        readCartLines()
          .map(function (line) { return line.productId; })
          .filter(Boolean);

      if (!domIds.length) {
        return !strict;
      }

      return domIds.some(
        function (id) {
          return apiIds.indexOf(Number(id)) !== -1;
        }
      );

    } catch (error) {

      return false;

    }

  }

  /*
  Szybki odczyt synchroniczny.
  */

  function getCartId() {

    var fromDom = cartIdFromDom();

    if (fromDom) {
      knownCartId = fromDom;
      return fromDom;
    }

    return knownCartId;

  }

  /*
  Pełne wykrywanie z ponawianiem.
  */

  async function resolveCartId(timeout) {

    timeout = Number(timeout || 6000);

    var start = Date.now();
    var tested = {};

    while (Date.now() - start < timeout) {

      var fromDom = cartIdFromDom();

      if (fromDom) {
        rememberCartId(fromDom);
        return fromDom;
      }

      var list = [
        knownCartId,
        cartIdFromAngular(),
        networkCartId,
        readStoredCartId()
      ];

      for (var i = 0; i < list.length; i++) {

        var id = list[i];

        if (!id || tested[id]) {
          continue;
        }

        tested[id] = true;

        if (await cartIdMatchesCart(id, false)) {
          rememberCartId(id);
          return id;
        }

      }


      /*
      Źródło 5 (tryb ścisły).
      */

      var uuidList =
        uuidCandidatesLocal().concat(
          await uuidCandidatesFromCartPage()
        );

      for (var u = 0; u < uuidList.length && u < 25; u++) {

        var uuid = uuidList[u];

        if (tested[uuid]) {
          continue;
        }

        tested[uuid] = true;

        if (await cartIdMatchesCart(uuid, true)) {
          rememberCartId(uuid);
          return uuid;
        }

      }

      await delay(250);

    }

    return "";

  }

  /*
  Wyszukiwanie ID w tle, zanim klient kliknie "Dobierz".
  */

  function warmUpCartId() {

    if (cartIdWarmupBusy || getCartId()) {
      return;
    }

    cartIdWarmupBusy = true;

    resolveCartId(4000)
      .catch(function () {})
      .then(function () {
        cartIdWarmupBusy = false;
      });

  }

  function cartIdDiagnostics() {

    var lines = [];

    try {
      lines = readCartLines();
    } catch (error) {}

    return {
      hasCartIdInput: !!PD.querySelector('input[name="cart_id"]'),
      hasOrderForm: !!PD.getElementById("orderForm"),
      hasAngular: !!PW.angular,
      angularId: cartIdFromAngular(),
      networkId: networkCartId,
      storedId: readStoredCartId(),
      cartLines: lines.length,
      userAgent: PW.navigator ? PW.navigator.userAgent : ""
    };

  }

  /*
  Automatyczne wznowienie po przeładowaniu (jednorazowe).
  */

  function savePending(firstKey, secondKey, mode) {

    try {

      PW.sessionStorage.setItem(
        PENDING_STORAGE_KEY,
        JSON.stringify({
          firstKey: firstKey,
          secondKey: secondKey,
          mode: mode || "duet",
          ts: Date.now()
        })
      );

      return true;

    } catch (error) {

      return false;

    }

  }

  /*
  Podgląd bez usuwania (dla komunikatu o innych produktach).
  */

  function peekPending() {

    try {

      var raw =
        PW.sessionStorage.getItem(PENDING_STORAGE_KEY);

      if (!raw) {
        return null;
      }

      var pending = JSON.parse(raw);

      if (!pending || Date.now() - pending.ts > 90000) {
        return null;
      }

      return pending;

    } catch (error) {

      return null;

    }

  }

  function clearPending() {

    try {
      PW.sessionStorage.removeItem(PENDING_STORAGE_KEY);
    } catch (error) {}

  }

  function takePending(firstKey) {

    try {

      var raw =
        PW.sessionStorage.getItem(PENDING_STORAGE_KEY);

      if (!raw) {
        return null;
      }

      PW.sessionStorage.removeItem(PENDING_STORAGE_KEY);

      var pending = JSON.parse(raw);

      if (
        !pending ||
        Date.now() - pending.ts > 90000 ||
        pending.firstKey !== firstKey
      ) {
        return null;
      }

      return pending;

    } catch (error) {

      return null;

    }

  }

  /*
  ============================================================
  ODCZYT KOSZYKA Z API
  ============================================================
  */

  async function getCartData() {

    var cartId =
      getCartId() ||
      await resolveCartId(2000);

    if (!cartId) {
      return null;
    }

    var url =
      "https://cobbo.pl/proxy_public_api?endpoint=" +
      "/sky2/api-public/carts/bulk/" +
      encodeURIComponent(cartId);

    var response =
      await SHOP_FETCH(
        url,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: {
            "Accept": "application/json, text/plain, */*",
            "lang": "pl"
          }
        }
      );

    if (!response.ok) {
      return null;
    }

    try {
      return await response.json();
    } catch (error) {
      return null;
    }

  }

  async function cartHasProduct(productId) {

    var data = await getCartData();

    if (!data) {
      return false;
    }

    return extractAllProductIds(data)
      .indexOf(Number(productId)) !== -1;

  }

  async function waitForCartProduct(productId, shouldExist) {

    var start = Date.now();

    while (Date.now() - start < 8000) {

      var exists =
        await cartHasProduct(productId);

      if (exists === shouldExist) {
        return true;
      }

      await delay(180);

    }

    return false;

  }

  /*
  ============================================================
  DODAWANIE PRODUKTU
  ============================================================
  */

  async function addProductToCart(cartId, productId, quantity) {

    var url =
      "https://cobbo.pl/proxy_public_api?endpoint=" +
      "/sky2/api-public/carts/" +
      encodeURIComponent(cartId) +
      "/items";

    var response =
      await SHOP_FETCH(
        url,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json;charset=UTF-8",
            "Accept": "application/json, text/plain, */*",
            "lang": "pl"
          },
          body: JSON.stringify({
            productId: Number(productId),
            quantity: Number(quantity || 1),
            parameters: []
          })
        }
      );

    var responseText =
      await response.text();

    console.log(
      "DUET15 addProduct:",
      {
        productId: productId,
        http: response.status,
        response: responseText
      }
    );

    if (!response.ok) {

      throw new Error(
        "Sky-Shop nie dodał produktu ID " +
        productId +
        ". HTTP " +
        response.status +
        "."
      );

    }

    var confirmed =
      await waitForCartProduct(productId, true);

    if (!confirmed) {

      throw new Error(
        "Produkt ID " +
        productId +
        " nie pojawił się w koszyku."
      );

    }

  }

  /*
  ============================================================
  USUNIĘCIE CAŁEJ POZYCJI
  ============================================================
  */

  async function removeWholeCartLine(line, productId) {

    if (!line || !line.node) {
      throw new Error(
        "Nie znaleziono pozycji do usunięcia."
      );
    }

    var removeButton =
      line.node.querySelector("[data-remove-list-item]");

    if (!removeButton) {
      throw new Error(
        "Nie znaleziono przycisku usuwania produktu."
      );
    }

    removeButton.click();

    var removedFromDom =
      await waitFor(
        function () {
          return !PD.body.contains(line.node);
        },
        9000,
        120
      );

    if (!removedFromDom) {
      throw new Error(
        "Sky-Shop nie usunął pozycji PROMO."
      );
    }

    var removedFromApi =
      await waitForCartProduct(productId, false);

    if (!removedFromApi) {
      throw new Error(
        "Pozycja PROMO nadal znajduje się w koszyku."
      );
    }

    await delay(450);

  }

  /*
  ============================================================
  COFNIĘCIE PROMO -> PRODUKT ZWYKŁY

  Gdy klient usunie drugi produkt:
    zdejmujemy kod promocji (D20 lub stary D15),
    dodajemy sourceId,
    usuwamy promoId,
    odświeżamy koszyk.
  ============================================================
  */

  async function rollbackPromoToSource(promoLines) {

    if (rollbackBusy) {
      return;
    }

    rollbackBusy = true;

    try {

      if (isDuetCode(getActiveDiscountCode())) {
        await removeDiscountCode();
      }

      if (isDuetCode(getActiveDiscountCode())) {
        throw new Error(
          "Kod DUET15 nadal jest aktywny."
        );
      }

      var cartId =
        await resolveCartId(6000);

      if (!cartId) {

        console.warn(
          "DUET15 rollback: brak ID koszyka",
          cartIdDiagnostics()
        );

        throw new Error(
          "Nie znaleziono ID koszyka."
        );

      }

      for (var i = 0; i < promoLines.length; i++) {

        var line = promoLines[i];

        var product =
          promoById[Number(line.productId)];

        if (!product) {
          continue;
        }

        var quantity =
          Math.max(1, Number(line.quantity || 1));

        /*
        Najpierw wraca zwykły produkt.
        Jeśli już jest w koszyku, zwiększy się jego ilość.
        */

        await addProductToCart(
          cartId,
          product.sourceId,
          quantity
        );

        /*
        Dopiero potem usuwamy techniczną kopię PROMO.
        */

        await removeWholeCartLine(
          line,
          product.promoId
        );

      }

      await delay(500);

      PW.location.reload();

    } catch (error) {

      console.error("DUET15 rollback:", error);

      /*
      W razie błędu najważniejsze jest to,
      że kod promocji został już zdjęty.
      */

      removeModule();

      rollbackBusy = false;

    }

  }

  /*
  ============================================================
  PREPARE
  ============================================================
  */

  async function preparePromotion(firstProduct) {

    var data =
      await workerJSON(
        PREPARE_URL,
        {
          method: "POST",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          },
          body: JSON.stringify({
            key: firstProduct.key
          })
        }
      );

    if (!data.code) {
      throw new Error(
        "Worker nie zwrócił kodu rabatowego."
      );
    }

    /*
    v9.3: przyjmujemy tylko aktualny kod D20.
    Jeśli Worker nadal wydaje stare kody D15, przerywamy,
    żeby klient nie zobaczył 20%, a dostał 15%.
    */

    if (!isCurrentDuetCode(data.code)) {

      console.error(
        "DUET15: Worker zwrócił kod spoza puli " +
        DUET_CODE_PREFIX + ":",
        data.code
      );

      throw new Error(
        "Promocja jest chwilowo niedostępna. Spróbuj ponownie za kilka minut."
      );

    }

    console.log(
      "DUET15 prepared:",
      {
        key: firstProduct.key,
        promoId: firstProduct.promoId,
        code: data.code
      }
    );

    return data;

  }

  /*
  ============================================================
  USUWANIE JEDNEJ SZTUKI ZWYKŁEGO PIERWSZEGO PRODUKTU
  ============================================================
  */

  async function removeOneNormalUnit(line, sourceId) {

    if (!line || !line.node) {
      throw new Error(
        "Nie znaleziono pierwszego produktu w koszyku."
      );
    }


    /*
    Jeśli quantity > 1, zmniejszamy zwykłą pozycję o 1.
    */

    if (Number(line.quantity) > 1) {

      var input =
        line.node.querySelector('input[type="number"]');

      var decrement =
        line.node.querySelector(".button-decrement");

      if (!input || !decrement) {
        throw new Error(
          "Nie udało się zmniejszyć ilości pierwszego produktu."
        );
      }

      var before =
        Number(input.value || line.quantity);

      decrement.click();

      var changed =
        await waitFor(
          function () {
            return (
              !PD.body.contains(line.node) ||
              Number(input.value) <= before - 1
            );
          },
          8000,
          120
        );

      if (!changed) {
        throw new Error(
          "Sky-Shop nie potwierdził zmniejszenia ilości."
        );
      }

      await delay(500);

      return;

    }


    /*
    Quantity = 1:
    używamy natywnego przycisku Usuń Sky-Shop.
    */

    var removeButton =
      line.node.querySelector("[data-remove-list-item]");

    if (!removeButton) {
      throw new Error(
        "Nie znaleziono przycisku usuwania produktu."
      );
    }

    removeButton.click();

    var removedFromDom =
      await waitFor(
        function () {
          return !PD.body.contains(line.node);
        },
        9000,
        120
      );

    if (!removedFromDom) {
      throw new Error(
        "Sky-Shop nie usunął zwykłej wersji pierwszego produktu."
      );
    }

    var removedFromApi =
      await waitForCartProduct(sourceId, false);

    if (!removedFromApi) {
      throw new Error(
        "Zwykła wersja pierwszego produktu nadal jest w koszyku."
      );
    }

    await delay(450);

  }

  /*
  ============================================================
  KOD RABATOWY SKY-SHOP
  ============================================================
  */

  function findDiscountScope() {

    var wrapper =
      PD.querySelector(".discount-input-wrapper");

    if (!wrapper || !PW.angular) {
      return null;
    }

    var scope = null;

    try {
      scope = PW.angular.element(wrapper).scope();
    } catch (error) {
      scope = null;
    }


    /*
    Funkcja może znajdować się na rodzicu.
    */

    var guard = 0;

    while (scope && guard < 15) {

      if (typeof scope.changeDiscountCodeCart === "function") {
        return scope;
      }

      scope = scope.$parent;
      guard++;

    }

    return null;

  }

  function getActiveDiscountCode() {

    var scope = findDiscountScope();

    try {

      return String(
        (
          scope &&
          scope.data &&
          scope.data.cartSelected &&
          scope.data.cartSelected.discountCode &&
          scope.data.cartSelected.discountCode.name
        ) ||
        ""
      ).trim();

    } catch (error) {

      return "";

    }

  }

  function hasPrefix(code, prefix) {

    return String(code || "")
      .trim()
      .toUpperCase()
      .indexOf(prefix) === 0;

  }

  /*
  Aktualny kod promocji (D20-..., 20%).
  */

  function isCurrentDuetCode(code) {

    return hasPrefix(code, DUET_CODE_PREFIX);

  }

  /*
  Stary kod D15 (15%) - rozpoznajemy go, żeby go zdjąć.
  */

  function isLegacyDuetCode(code) {

    return LEGACY_CODE_PREFIXES.some(
      function (prefix) {
        return hasPrefix(code, prefix);
      }
    );

  }

  /*
  Dowolny kod tej promocji (aktualny lub stary).
  Używane przy zdejmowaniu kodu i przy sprawdzaniu,
  czy klient nie ma innego, obcego kodu.
  */

  function isDuetCode(code) {

    return isCurrentDuetCode(code) || isLegacyDuetCode(code);

  }

  /*
  v9.4: kod -15% na cały koszyk (CK15-...).
  */

  function isCartCode(code) {

    return hasPrefix(code, CART_CODE_PREFIX) || isLegacyCartCode(code);

  }

  function isLegacyCartCode(code) {

    return CART_LEGACY_PREFIXES.some(
      function (prefix) {
        return hasPrefix(code, prefix);
      }
    );

  }

  /*
  v9.4: dowolny kod, którym zarządza moduł
  (DUET20, stary D15 albo CK15).
  */

  function isModuleCode(code) {

    return isDuetCode(code) || isCartCode(code);

  }

  /*
  Fallback przez input + kliknięcie "Zastosuj".
  */

  async function applyCodeByInput(code) {

    var input =
      PD.querySelector(
        '.discount-input-wrapper input[ng-model="data.cartCurrentDiscountCode"], ' +
        '.discount-input-wrapper input[type="text"]'
      );

    var button =
      PD.querySelector(".discount-input-wrapper button");

    if (!input || !button) {
      return false;
    }

    input.value = code;

    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));

    await delay(150);

    button.click();

    return true;

  }

  async function applyDiscountCode(code) {

    code = String(code || "").trim();

    if (!code) {
      throw new Error("Brak kodu rabatowego.");
    }


    /*
    Czekamy aż Sky-Shop zakończy przeładowanie koszyka
    po podmianie produktu.
    */

    await waitFor(
      function () {
        return !!PD.querySelector(".discount-input-wrapper");
      },
      8000,
      120
    );

    var existing = getActiveDiscountCode();

    if (
      existing &&
      existing.toUpperCase() === code.toUpperCase()
    ) {
      return;
    }

    if (existing && !isModuleCode(existing)) {
      throw new Error(
        "W koszyku jest już aktywny inny kod rabatowy."
      );
    }

    var scope = findDiscountScope();


    /*
    Metoda 1:
    bezpośrednio przez funkcję Angular Sky-Shop.
    */

    if (
      scope &&
      typeof scope.changeDiscountCodeCart === "function"
    ) {

      try {

        if (scope.data) {
          scope.data.cartCurrentDiscountCode = code;
        }

        if (typeof scope.$evalAsync === "function") {

          scope.$evalAsync(
            function () {
              scope.changeDiscountCodeCart(code);
            }
          );

        } else {

          scope.changeDiscountCodeCart(code);

        }

        var applied =
          await waitFor(
            function () {
              return (
                getActiveDiscountCode().toUpperCase() ===
                code.toUpperCase()
              );
            },
            8000,
            160
          );

        if (applied) {

          console.log(
            "DUET15: kod zastosowany przez Angular:",
            code
          );

          return;

        }

      } catch (error) {

        console.warn(
          "DUET15 Angular code apply failed:",
          error
        );

      }

    }


    /*
    Metoda 2:
    fizyczne wpisanie do pola i kliknięcie.
    */

    var clicked =
      await applyCodeByInput(code);

    if (clicked) {

      var appliedFallback =
        await waitFor(
          function () {
            return (
              getActiveDiscountCode().toUpperCase() ===
              code.toUpperCase()
            );
          },
          8000,
          160
        );

      if (appliedFallback) {

        console.log(
          "DUET15: kod zastosowany przez input:",
          code
        );

        return;

      }

    }

    throw new Error(
      "Produkty zostały przygotowane, ale Sky-Shop nie zastosował kodu rabatowego."
    );

  }

  /*
  ============================================================
  AUTOMATYCZNE USUNIĘCIE KODU DUET15
  ============================================================
  */

  async function removeDiscountCode() {

    var existing = getActiveDiscountCode();

    if (!existing || !isModuleCode(existing)) {
      return true;
    }

    var scope = findDiscountScope();


    /*
    Metoda 1:
    natywna funkcja AngularJS Sky-Shop.
    */

    if (
      scope &&
      typeof scope.changeDiscountCodeCart === "function"
    ) {

      try {

        if (typeof scope.$evalAsync === "function") {

          scope.$evalAsync(
            function () {
              scope.changeDiscountCodeCart("");
            }
          );

        } else {

          scope.changeDiscountCodeCart("");

        }

        var removed =
          await waitFor(
            function () {
              return !isModuleCode(getActiveDiscountCode());
            },
            8000,
            160
          );

        if (removed) {

          console.log(
            "DUET15: kod usunięty automatycznie:",
            existing
          );

          return true;

        }

      } catch (error) {

        console.warn(
          "DUET15 remove code Angular failed:",
          error
        );

      }

    }


    /*
    Metoda 2:
    kliknięcie natywnego przycisku "Usuń".
    */

    var button =
      PD.querySelector(".discount-input-wrapper button");

    if (button) {

      try {

        button.click();

        var removedFallback =
          await waitFor(
            function () {
              return !isModuleCode(getActiveDiscountCode());
            },
            8000,
            160
          );

        if (removedFallback) {

          console.log(
            "DUET15: kod usunięty przez przycisk:",
            existing
          );

          return true;

        }

      } catch (error) {

        console.warn(
          "DUET15 remove code button failed:",
          error
        );

      }

    }

    throw new Error(
      "Nie udało się automatycznie usunąć kodu DUET15."
    );

  }

  /*
  ============================================================
  AUTO-NAPRAWA KODU

  Jeżeli po przeładowaniu:
    jest produkt PROMO,
    jest również drugi zwykły produkt DUET15,
    nie ma aktywnego kodu D20,
  moduł sam spróbuje ponownie zastosować losowy kod.
  ============================================================
  */

  async function repairPromoCodeIfNeeded(lines) {

    if (repairBusy || actionBusy) {
      return;
    }

    var promoLines =
      lines.filter(
        function (line) {
          return !!promoById[Number(line.productId)];
        }
      );

    var normalLines =
      lines.filter(
        function (line) {
          return !!sourceById[Number(line.productId)];
        }
      );

    if (!promoLines.length || !normalLines.length) {
      return;
    }

    var activeCode = getActiveDiscountCode();


    /*
    Kod DUET15 już jest.
    */

    if (isDuetCode(activeCode)) {
      return;
    }


    /*
    Jeżeli klient ma inny kod, nie nadpisujemy go automatycznie.
    */

    if (activeCode) {
      return;
    }

    repairBusy = true;

    try {

      var codeData =
        await workerJSON(
          CODE_URL,
          {
            method: "GET",
            cache: "no-store",
            headers: {
              "Accept": "application/json"
            }
          }
        );

      if (
        codeData.code &&
        isCurrentDuetCode(codeData.code)
      ) {

        await applyDiscountCode(codeData.code);

      } else if (codeData.code) {

        console.error(
          "DUET15 auto-repair: Worker zwrócił kod spoza puli " +
          DUET_CODE_PREFIX + ":",
          codeData.code
        );

      }

    } catch (error) {

      console.warn("DUET15 auto-repair:", error);

    } finally {

      repairBusy = false;

    }

  }

  /*
  ============================================================
  PASEK AKTYWNEJ PROMOCJI
  ============================================================
  */

  function renderActivePromotion(promoProduct) {

    installStyles();

    var root = createModuleRoot();

    if (!root || !promoProduct) {
      return;
    }

    var saving =
      Number(promoProduct.regularPrice) -
      Number(promoProduct.promoPrice);

    var activeSignature =
      "active|" +
      promoProduct.key +
      "|" +
      promoProduct.regularPrice +
      "|" +
      promoProduct.promoPrice;


    /*
    Jeżeli pasek aktywnej promocji już jest poprawny,
    nie przebudowujemy DOM co 2,5 sekundy.
    */

    if (
      root.getAttribute("data-duet-signature") ===
      activeSignature
    ) {
      return;
    }

    root.setAttribute("data-duet-mode", "active");
    root.setAttribute("data-duet-signature", activeSignature);

    root.innerHTML =

      '<div class="duet15-active">' +

        '<div class="duet15-active-left">' +

          '<div class="duet15-active-check">' +
            '✓' +
          '</div>' +

          '<div>' +

            '<div class="duet15-active-label">' +
              'Promocja ' + PROMO_NAME + ' aktywna' +
            '</div>' +

            '<div class="duet15-active-product">' +
              escapeHtml(shortName(promoProduct)) +
              ' otrzymuje ' + DISCOUNT_PERCENT + '% rabatu' +
            '</div>' +

          '</div>' +

        '</div>' +

        '<div class="duet15-active-prices">' +

          '<span class="duet15-active-old">' +
            money(promoProduct.regularPrice) +
          '</span>' +

          '<span class="duet15-active-new">' +
            money(promoProduct.promoPrice) +
          '</span>' +

          '<span class="duet15-active-save">' +
            'oszczędzasz ' +
            money(saving) +
          '</span>' +

        '</div>' +

      '</div>';

  }

  /*
  ============================================================
  KOMUNIKAT (np. wybór z kreatora przy innych produktach)
  ============================================================
  */

  function renderNotice(text) {

    installStyles();

    var root = createModuleRoot();

    if (!root) {
      return;
    }

    root.setAttribute("data-duet-mode", "notice");
    root.setAttribute("data-duet-signature", "notice");

    root.innerHTML =
      '<div class="duet15-box">' +
        '<div class="duet15-status" data-show="1" data-error="1" style="margin-top:0">' +
          escapeHtml(text) +
        '</div>' +
      '</div>';

  }

  /*
  ============================================================
  RENDER KARUZELI
  ============================================================
  */

  /*
  v9.5: wybrana opcja rabatu ("duet" albo "cart").
  null = automatycznie ta, która daje większą maksymalną oszczędność.
  */

  var chosenMode = null;

  function cartTotalFor(firstProduct, secondProduct, quantity) {

    return roundMoney(
      Number(firstProduct.regularPrice) * quantity +
      Number(secondProduct.regularPrice)
    );

  }

  function render(firstProduct, candidates) {

    installStyles();

    var root = createModuleRoot();

    if (!root) {
      return;
    }

    /*
    Szukamy ID koszyka w tle, zanim klient kliknie.
    */

    warmUpCartId();

    var quantity = firstLineQuantity(firstProduct);

    var duetSaving =
      (duetOffline || DUET_PAUSED)
        ? 0
        : roundMoney(
            Number(firstProduct.regularPrice) -
            Number(firstProduct.promoPrice)
          );


    /*
    v9.5: oszczędność dla każdego kandydata w obu opcjach.
    */

    var rows =
      candidates.map(
        function (product) {

          var total =
            cartTotalFor(firstProduct, product, quantity);

          var cartOk =
            total >= CART_CODE_MIN_TOTAL;

          return {
            product: product,
            total: total,
            cartOk: cartOk,
            cartSaving: cartOk
              ? roundMoney(total * CART_DISCOUNT_PERCENT / 100)
              : 0,
            missing: cartOk
              ? 0
              : roundMoney(CART_CODE_MIN_TOTAL - total)
          };

        }
      );

    var maxCartSaving =
      rows.reduce(
        function (max, row) {
          return Math.max(max, row.cartSaving);
        },
        0
      );

    var maxSaving =
      Math.max(duetSaving, maxCartSaving);

    var someBelowMin =
      rows.some(
        function (row) {
          return !row.cartOk;
        }
      );

    var mode =
      (duetOffline || DUET_PAUSED)
        ? "cart"
        : chosenMode ||
          (maxCartSaving > duetSaving ? "cart" : "duet");


    /*
    Jeśli zawartość karuzeli się nie zmieniła, NIE robimy
    ponownie root.innerHTML - inaczej scrollLeft wraca do 0.
    */

    var carouselSignature =
      "carousel95|" +
      mode +
      "|" +
      quantity +
      "|" +
      firstProduct.key +
      "|" +
      firstProduct.regularPrice +
      "|" +
      firstProduct.promoPrice +
      "|" +
      candidates
        .map(
          function (product) {
            return product.key + ":" + product.regularPrice;
          }
        )
        .join(",");

    if (
      root.getAttribute("data-duet-signature") ===
      carouselSignature
    ) {
      return;
    }


    /*
    Jeżeli zawartość się zmieniła, zachowujemy scrollLeft.
    */

    var previousTrack =
      root.querySelector(".duet15-track");

    var previousScrollLeft =
      previousTrack ? previousTrack.scrollLeft : 0;

    root.setAttribute("data-duet-mode", "carousel");
    root.setAttribute("data-duet-signature", carouselSignature);

    var cards =
      rows
        .map(
          function (row) {

            var product = row.product;
            var name = shortName(product);
            var image = imageOf(product);

            var saving =
              mode === "cart" ? row.cartSaving : duetSaving;

            var blocked =
              mode === "cart" && !row.cartOk;

            var badge =
              blocked
                ? '<div class="duet15-save" data-off="1">' +
                    'brakuje ' + money(row.missing) + ' do -' + CART_DISCOUNT_PERCENT + '%' +
                  '</div>'
                : '<div class="duet15-save">' +
                    '<span>oszczędzasz</span>' +
                    '<strong>' + money(saving) + '</strong>' +
                  '</div>';

            return (

              '<article class="duet15-card">' +

                '<div class="duet15-image">' +

                  (
                    image
                      ? '<img src="' +
                        escapeHtml(image) +
                        '" alt="' +
                        escapeHtml(name) +
                        '" loading="lazy">'
                      : ''
                  ) +

                  '<div class="duet15-fallback">' +
                    escapeHtml(name) +
                  '</div>' +

                '</div>' +

                '<div class="duet15-content">' +

                  '<div class="duet15-name">' +
                    escapeHtml(name) +
                  '</div>' +

                  '<div class="duet15-price">' +
                    money(product.regularPrice) +
                  '</div>' +

                  badge +

                  '<button class="duet15-add" type="button" data-key="' +
                    escapeHtml(product.key) +
                  '"' + (blocked ? ' disabled data-blocked="1"' : '') + '>' +
                    'Dobierz' +
                  '</button>' +

                '</div>' +

              '</article>'

            );

          }
        )
        .join("");

    var duetBest = duetSaving >= maxCartSaving;

    var modeTiles = (duetOffline || DUET_PAUSED) ? '' :

      '<div class="duet15-modes" role="radiogroup" aria-label="Wybierz rabat">' +

        '<button class="duet15-mode" type="button" role="radio" data-mode="duet"' +
          ' aria-checked="' + (mode === "duet" ? "true" : "false") + '">' +
          '<span class="duet15-mode-radio" aria-hidden="true"></span>' +
          '<span class="duet15-mode-body">' +
            '<span class="duet15-mode-title">-' + DISCOUNT_PERCENT + '% na ' +
              escapeHtml(shortName(firstProduct)) +
            '</span>' +
            '<span class="duet15-mode-sub">oszczędzasz ' + money(duetSaving) +
              ', drugie urządzenie w zwykłej cenie</span>' +
          '</span>' +
          (duetBest ? '<span class="duet15-mode-badge">Korzystniej</span>' : '') +
        '</button>' +

        '<button class="duet15-mode" type="button" role="radio" data-mode="cart"' +
          ' aria-checked="' + (mode === "cart" ? "true" : "false") + '">' +
          '<span class="duet15-mode-radio" aria-hidden="true"></span>' +
          '<span class="duet15-mode-body">' +
            '<span class="duet15-mode-title">-' + CART_DISCOUNT_PERCENT + '% na cały koszyk</span>' +
            '<span class="duet15-mode-sub">' +
              (maxCartSaving > 0
                ? 'oszczędzasz do ' + money(maxCartSaving) +
                  (someBelowMin ? ', dla koszyka od ' + money(CART_CODE_MIN_TOTAL) : '')
                : 'dla koszyka od ' + money(CART_CODE_MIN_TOTAL)) +
            '</span>' +
          '</span>' +
          (!duetBest ? '<span class="duet15-mode-badge">Korzystniej</span>' : '') +
        '</button>' +

      '</div>';

    root.innerHTML =

      '<section class="duet15-box">' +

        '<div class="duet15-head">' +

          '<div>' +

            '<h3 class="duet15-title">' +
              'Dobierz drugie urządzenie i oszczędź do <strong>' + money(maxSaving) + '</strong>' +
            '</h3>' +

            '<p class="duet15-sub">' +
              'Wybierz rabat, a potem drugie urządzenie. Rabat naliczymy automatycznie.' +
            '</p>' +

          '</div>' +

          '<div class="duet15-nav">' +

            '<button class="duet15-arrow" type="button" data-dir="-1" aria-label="Poprzednie produkty">' +
              '‹' +
            '</button>' +

            '<button class="duet15-arrow" type="button" data-dir="1" aria-label="Następne produkty">' +
              '›' +
            '</button>' +

          '</div>' +

        '</div>' +

        modeTiles +

        '<div class="duet15-track">' +
          cards +
        '</div>' +

        '<div class="duet15-rule">' +
          'Promocja nie łączy się z innymi kodami rabatowymi.' +
        '</div>' +

        '<div class="duet15-status"></div>' +

      '</section>';

    var track =
      root.querySelector(".duet15-track");

    if (track && previousScrollLeft > 0) {

      PW.requestAnimationFrame(
        function () {
          track.scrollLeft = previousScrollLeft;
        }
      );

    }

    Array.prototype.forEach.call(
      root.querySelectorAll(".duet15-arrow"),
      function (button) {

        button.addEventListener(
          "click",
          function () {

            var direction =
              Number(button.getAttribute("data-dir")) || 1;

            track.scrollBy({
              left:
                direction *
                Math.max(320, track.clientWidth * .72),
              behavior: "smooth"
            });

          }
        );

      }
    );

    Array.prototype.forEach.call(
      root.querySelectorAll(".duet15-mode"),
      function (button) {

        button.addEventListener(
          "click",
          function () {

            if (actionBusy) {
              return;
            }

            var newMode = button.getAttribute("data-mode");

            if (newMode === mode) {
              return;
            }

            chosenMode = newMode;

            trackModuleEvent(
              "duet15",
              newMode === "cart" ? "mode_cart15" : "mode_duet20",
              firstProduct.sourceId,
              0
            );

            render(firstProduct, candidates);

          }
        );

      }
    );

    Array.prototype.forEach.call(
      root.querySelectorAll(".duet15-add"),
      function (button) {

        button.addEventListener(
          "click",
          function () {

            var key = button.getAttribute("data-key");

            var secondProduct =
              products.find(
                function (product) {
                  return product.key === key;
                }
              );

            trackModuleEvent(
              "duet15",
              mode === "cart" ? "choice_cart15" : "choice_duet20",
              firstProduct.sourceId,
              secondProduct ? secondProduct.sourceId : 0
            );

            if (mode === "cart") {
              activateCartDiscount(firstProduct, key, button, false);
            } else {
              activatePromotion(firstProduct, key, button, false);
            }

          }
        );

      }
    );

    Array.prototype.forEach.call(
      root.querySelectorAll(".duet15-image img"),
      function (image) {

        image.addEventListener(
          "error",
          function () {

            image.style.display = "none";

            var fallback =
              image.parentElement.querySelector(".duet15-fallback");

            if (fallback) {
              fallback.style.display = "flex";
            }

          }
        );

      }
    );


    /*
    Wznowienie po automatycznym przeładowaniu
    (albo wybór z kreatora DUET20 na podstronie).
    */

    var pending = takePending(firstProduct.key);

    if (pending) {

      var pendingButton = null;

      Array.prototype.forEach.call(
        root.querySelectorAll(".duet15-add"),
        function (button) {
          if (button.getAttribute("data-key") === pending.secondKey) {
            pendingButton = button;
          }
        }
      );

      if (pendingButton) {

        setTimeout(
          function () {
            if (pending.mode === "cart") {
              activateCartDiscount(
                firstProduct,
                pending.secondKey,
                pendingButton,
                true
              );
            } else {
              activatePromotion(
                firstProduct,
                pending.secondKey,
                pendingButton,
                true
              );
            }
          },
          600
        );

      }

    }

  }

  /*
  ============================================================
  v9.4: WYBÓR RABATU (DUET20 ALBO -15% NA KOSZYK)
  ============================================================
  */

  function roundMoney(value) {

    return Math.round(Number(value || 0) * 100) / 100;

  }

  function firstLineQuantity(firstProduct) {

    var lines = readCartLines();

    for (var i = 0; i < lines.length; i++) {
      if (Number(lines[i].productId) === Number(firstProduct.sourceId)) {
        return Math.max(1, Number(lines[i].quantity) || 1);
      }
    }

    return 1;

  }

  /*
  Identyfikator klienta dla puli CK15: ten sam klient dostaje
  ten sam kod i nie zużywa kolejnego wydania.
  */

  function cartCodeToken() {

    var token = "";

    try {
      token = PW.localStorage.getItem(CART_TOKEN_STORAGE_KEY) || "";
    } catch (error) {}

    if (!/^[A-Za-z0-9_-]{12,64}$/.test(token)) {

      token =
        "c" + Date.now().toString(36) +
        Math.random().toString(36).slice(2, 12);

      try {
        PW.localStorage.setItem(CART_TOKEN_STORAGE_KEY, token);
      } catch (error) {}

    }

    return token;

  }

  /*
  Opcja B: drugi produkt w zwykłej cenie + kod CK15
  na cały koszyk. Pierwszy produkt zostaje zwykły (bez PROMO).
  */

  async function activateCartDiscount(
    firstProductAtRender,
    secondKey,
    clickedButton,
    fromResume
  ) {

    if (actionBusy) {
      return;
    }

    actionBusy = true;

    var buttons =
      PD.querySelectorAll(
        "#" + ROOT_ID + " .duet15-add, #" + ROOT_ID + " .duet15-choice-btn"
      );

    Array.prototype.forEach.call(
      buttons,
      function (button) {
        button.disabled = true;
      }
    );

    var clickedLabel = clickedButton.textContent;

    clickedButton.textContent = "Dodaję...";

    try {

      var currentDiscountCode =
        getActiveDiscountCode();

      if (
        currentDiscountCode &&
        !isModuleCode(currentDiscountCode)
      ) {
        throw new Error(
          "Usuń obecny kod rabatowy, aby skorzystać z rabatu -" + CART_DISCOUNT_PERCENT + "%."
        );
      }

      var lines = readCartLines();

      var normalLines =
        lines.filter(
          function (line) {
            return !!sourceById[Number(line.productId)];
          }
        );

      var promoLines =
        lines.filter(
          function (line) {
            return !!promoById[Number(line.productId)];
          }
        );

      if (
        promoLines.length !== 0 ||
        normalLines.length !== 1
      ) {
        throw new Error(
          "Zawartość koszyka uległa zmianie. Odśwież stronę."
        );
      }

      var firstLine = normalLines[0];

      var firstProduct =
        sourceById[Number(firstLine.productId)];

      var secondProduct =
        products.find(
          function (product) {
            return product.key === secondKey;
          }
        );

      if (!firstProduct || !secondProduct) {
        throw new Error(
          "Nie udało się odczytać wybranych produktów."
        );
      }

      if (firstProduct.key === secondProduct.key) {
        throw new Error("Wybierz inny produkt.");
      }

      if (!fromResume) {
        trackModuleEvent(
          "duet15",
          "cart15_click",
          firstProduct.sourceId,
          secondProduct.sourceId
        );
      }

      var total =
        roundMoney(
          Number(firstProduct.regularPrice) *
            Math.max(1, Number(firstLine.quantity) || 1) +
          Number(secondProduct.regularPrice)
        );


      /*
      Kod pobieramy PRZED zmianą koszyka, żeby nie dodawać
      produktu, jeśli kodu nie ma.
      */

      setStatus("Przygotowuję rabat -" + CART_DISCOUNT_PERCENT + "%...", false);

      var codeData =
        await workerJSON(
          CART_CODE_URL,
          {
            method: "POST",
            cache: "no-store",
            headers: {
              "Accept": "application/json",
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              token: cartCodeToken(),
              total: total
            })
          }
        );

      var discountCode =
        String(codeData.code || "").trim();

      if (!discountCode || !isCartCode(discountCode)) {
        throw new Error(
          "Brak kodu -" + CART_DISCOUNT_PERCENT + "% dla wartości koszyka " + money(total) + "."
        );
      }

      setStatus("Sprawdzam koszyk...", false);

      var cartId =
        await resolveCartId(6000);

      if (!cartId) {

        console.warn(
          "DUET15 (-15%): brak ID koszyka",
          cartIdDiagnostics()
        );

        trackModuleEvent(
          "duet15",
          "cart15_error_cart_id",
          firstProduct.sourceId,
          secondProduct.sourceId
        );

        if (
          !fromResume &&
          savePending(firstProduct.key, secondProduct.key, "cart")
        ) {

          setStatus(
            "Odświeżam koszyk i ponawiam...",
            false
          );

          await delay(400);

          PW.location.reload();

          return;

        }

        throw new Error(
          "Nie udało się odczytać koszyka. Odśwież stronę i spróbuj ponownie."
        );

      }

      setStatus("Dodaję wybrany produkt...", false);

      await addProductToCart(
        cartId,
        secondProduct.sourceId
      );

      await delay(650);

      setStatus("Naliczam " + CART_DISCOUNT_PERCENT + "% rabatu na cały koszyk...", false);

      await applyDiscountCode(discountCode);

      trackModuleEvent(
        "duet15",
        "cart15_success",
        firstProduct.sourceId,
        secondProduct.sourceId
      );

      setStatus(
        "Gotowe. " + CART_DISCOUNT_PERCENT + "% rabatu zostało naliczone na cały koszyk.",
        false
      );

      await delay(650);

      PW.location.reload();

    } catch (error) {

      console.error(
        "COBBO DUET15 (-15%) activation:",
        error
      );

      setStatus(
        error.message ||
        "Nie udało się naliczyć rabatu.",
        true
      );

      Array.prototype.forEach.call(
        buttons,
        function (button) {
          button.disabled = button.hasAttribute("data-blocked");
        }
      );

      clickedButton.textContent = clickedLabel;

      actionBusy = false;

    }

  }

  /*
  ============================================================
  AKTYWACJA PROMOCJI
  ============================================================
  */

  async function activatePromotion(
    firstProductAtRender,
    secondKey,
    clickedButton,
    fromResume
  ) {

    if (actionBusy) {
      return;
    }

    actionBusy = true;

    var buttons =
      PD.querySelectorAll(
        "#" + ROOT_ID + " .duet15-add, #" + ROOT_ID + " .duet15-choice-btn"
      );

    Array.prototype.forEach.call(
      buttons,
      function (button) {
        button.disabled = true;
      }
    );

    var clickedLabel = clickedButton.textContent;

    clickedButton.textContent = "Dodaję...";

    try {

      var currentDiscountCode =
        getActiveDiscountCode();

      if (
        currentDiscountCode &&
        !isModuleCode(currentDiscountCode)
      ) {
        throw new Error(
          "Usuń obecny kod rabatowy, aby skorzystać z promocji " + PROMO_NAME + "."
        );
      }

      var lines = readCartLines();

      var normalLines =
        lines.filter(
          function (line) {
            return !!sourceById[Number(line.productId)];
          }
        );

      var promoLines =
        lines.filter(
          function (line) {
            return !!promoById[Number(line.productId)];
          }
        );

      var firstLine = null;
      var firstProduct = null;
      var firstAlreadyPromo = false;


      /*
      A) zwykły pierwszy produkt
      */

      if (
        promoLines.length === 0 &&
        normalLines.length === 1
      ) {

        firstLine = normalLines[0];
        firstProduct = sourceById[Number(firstLine.productId)];

      }

      /*
      B) pierwszy produkt jest już kopią PROMO,
         ale kod został zdjęty po wcześniejszym
         usunięciu drugiego produktu.
      */

      else if (
        promoLines.length === 1 &&
        normalLines.length === 0
      ) {

        firstLine = promoLines[0];
        firstProduct = promoById[Number(firstLine.productId)];
        firstAlreadyPromo = true;

      }

      else {

        throw new Error(
          "Zawartość koszyka uległa zmianie. Odśwież stronę."
        );

      }

      var secondProduct =
        products.find(
          function (product) {
            return product.key === secondKey;
          }
        );

      if (!firstProduct || !secondProduct) {
        throw new Error(
          "Nie udało się odczytać wybranych produktów."
        );
      }

      if (firstProduct.key === secondProduct.key) {
        throw new Error("Wybierz inny produkt.");
      }

      if (!fromResume) {
        trackModuleEvent(
          "duet15",
          "click",
          firstProduct.sourceId,
          secondProduct.sourceId
        );
      }


      /*
      ID koszyka - odporne wykrywanie (v9).
      */

      setStatus("Sprawdzam koszyk...", false);

      var cartId =
        await resolveCartId(6000);

      if (!cartId) {

        console.warn(
          "DUET15: brak ID koszyka",
          cartIdDiagnostics()
        );

        trackModuleEvent(
          "duet15",
          "error_cart_id",
          firstProduct.sourceId,
          secondProduct.sourceId
        );


        /*
        Pierwsza porażka: zapamiętujemy wybór,
        przeładowujemy koszyk i ponawiamy automatycznie.
        */

        if (
          !fromResume &&
          savePending(firstProduct.key, secondProduct.key, "duet")
        ) {

          setStatus(
            "Odświeżam koszyk i ponawiam...",
            false
          );

          await delay(400);

          PW.location.reload();

          return;

        }

        throw new Error(
          "Nie udało się odczytać koszyka. Odśwież stronę i spróbuj ponownie."
        );

      }

      setStatus("Przygotowuję promocję...", false);

      var prepared =
        await preparePromotion(firstProduct);

      var discountCode = prepared.code;


      /*
      Dodajemy drugi produkt w normalnej cenie.
      */

      setStatus("Dodaję wybrany produkt...", false);

      await addProductToCart(
        cartId,
        secondProduct.sourceId
      );


      /*
      Jeśli pierwszy produkt nie jest jeszcze kopią PROMO,
      podmieniamy sourceId na promoId.
      */

      if (!firstAlreadyPromo) {

        setStatus(
          "Przygotowuję rabat na pierwszy produkt...",
          false
        );

        await addProductToCart(
          cartId,
          firstProduct.promoId
        );

        setStatus(
          "Aktualizuję pierwszy produkt...",
          false
        );

        await removeOneNormalUnit(
          firstLine,
          firstProduct.sourceId
        );

        await delay(650);

      }


      /*
      Stosujemy losowy kod D20.
      */

      setStatus("Naliczam " + DISCOUNT_PERCENT + "% rabatu...", false);

      await applyDiscountCode(discountCode);

      trackModuleEvent(
        "duet15",
        "success",
        firstProduct.sourceId,
        secondProduct.sourceId
      );

      setStatus(
        "Gotowe. " + DISCOUNT_PERCENT + "% rabatu zostało naliczone na pierwszy produkt.",
        false
      );

      await delay(650);

      PW.location.reload();

    } catch (error) {

      console.error(
        "COBBO DUET15 activation:",
        error
      );

      setStatus(
        error.message ||
        "Nie udało się aktywować promocji.",
        true
      );

      Array.prototype.forEach.call(
        buttons,
        function (button) {
          button.disabled = false;
        }
      );

      clickedButton.textContent = clickedLabel;

      actionBusy = false;

    }

  }

  /*
  ============================================================
  REFRESH
  ============================================================
  */

  /*
  v9.7: lista urządzeń kreatora zestawów (cobbo-promo-products).
  Uzupełnia listę DUET przy liczeniu urządzeń w koszyku.
  */

  var kreatorDeviceIds = null;
  var kreatorDevicesLoading = false;

  function loadKreatorDevices() {

    if (kreatorDeviceIds || kreatorDevicesLoading) return;

    kreatorDevicesLoading = true;

    fetch(KREATOR_PRODUCTS_URL, { credentials: "omit" })
      .then(function (res) { return res.json(); })
      .then(function (payload) {

        var list =
          Array.isArray(payload) ? payload :
          Array.isArray(payload && payload.products) ? payload.products :
          Array.isArray(payload && payload.data) ? payload.data :
          (payload && payload.products && typeof payload.products === "object") ? Object.keys(payload.products).map(function (k) { return payload.products[k]; }) :
          [];

        var ids = {};

        list.forEach(function (raw) {
          var id = Number(raw && (raw.id || raw.productId || raw.product_id));
          if (id && raw.active !== false && raw.promo20Active !== false) ids[id] = true;
        });

        kreatorDeviceIds = ids;

      })
      .catch(function () {
        /*
        v9.11: Worker niedostępny — pusta lista na 10 min zamiast
        ponawiania co 2,5 s (limit CPU Workera).
        */
        kreatorDeviceIds = {};
        setTimeout(function () { kreatorDeviceIds = null; }, 10 * 60 * 1000);
      })
      .then(function () { kreatorDevicesLoading = false; });

  }

  function isDeviceLine(line) {

    var id = Number(line.productId);

    return !!(
      sourceById[id] ||
      promoById[id] ||
      (kreatorDeviceIds && kreatorDeviceIds[id])
    );

  }

  function countDevices(lines) {

    var known = products.length || kreatorDeviceIds;

    return lines.reduce(
      function (sum, line) {
        // Bez żadnej listy urządzeń liczymy wszystkie pozycje (jak w v9.4).
        if (known && !isDeviceLine(line)) return sum;
        return sum + Math.max(1, Number(line.quantity) || 1);
      },
      0
    );

  }

  /*
  v9.7: w podsumowaniu koszyka zamiast kodu (np. CK15-94266FEE8E)
  pokazujemy nazwę rabatu, żeby kodu nie dało się łatwo przepisać.
  */

  function maskDiscountCode(code) {

    if (!code || !isModuleCode(code)) return;

    var label = isCartCode(code)
      ? "Rabat zestawowy -" + CART_DISCOUNT_PERCENT + "%"
      : PROMO_NAME + " -" + DISCOUNT_PERCENT + "%";

    var root = PD.body;

    if (!root || !PD.createTreeWalker) return;

    var walker = PD.createTreeWalker(root, 4, null);
    var hits = [];
    var node;

    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.indexOf(code) !== -1) {
        var parent = node.parentNode;
        if (parent && /^(SCRIPT|STYLE|TEXTAREA)$/i.test(parent.nodeName)) continue;
        if (parent && parent.closest && parent.closest("#" + ROOT_ID)) continue;
        hits.push(node);
      }
    }

    hits.forEach(function (textNode) {
      textNode.nodeValue = textNode.nodeValue.split(code).join(label);
    });

    maskCouponInputs(code, label);

  }

  /*
  v9.8: pole "Mam kupon rabatowy" pokazuje kod jako placeholder
  albo wartość pola. Placeholder podmieniamy, a wartość zasłaniamy
  nakładką z nazwą rabatu (wartości nie ruszamy, bo używa jej Sky-Shop).
  */

  var MASK_STYLE_ID = "cobbo-duet15-mask-style";

  function ensureMaskStyle() {

    if (PD.getElementById(MASK_STYLE_ID)) return;

    var style = PD.createElement("style");
    style.id = MASK_STYLE_ID;
    style.textContent =
      "input[data-cobbo-masked]{color:transparent!important;-webkit-text-fill-color:transparent!important;}" +
      "input[data-cobbo-masked]::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important;}" +
      ".cobbo-code-mask{position:absolute;display:flex;align-items:center;pointer-events:none;" +
      "padding:0 10px;font-size:14px;font-weight:600;color:#111;white-space:nowrap;overflow:hidden;z-index:2;box-sizing:border-box;}";
    PD.head.appendChild(style);

  }

  function maskCouponInputs(code, label) {

    var upper = String(code).toUpperCase();

    Array.prototype.forEach.call(PD.querySelectorAll("input"), function (input) {

      var value = String(input.value || "").trim().toUpperCase();
      var placeholder = String(input.getAttribute("placeholder") || "").trim().toUpperCase();

      if (value !== upper && placeholder !== upper) return;

      ensureMaskStyle();
      input.setAttribute("data-cobbo-masked", "1");

      var parent = input.parentNode;
      if (!parent) return;

      if (PW.getComputedStyle(parent).position === "static") {
        parent.style.position = "relative";
      }

      var mask = parent.querySelector(":scope > .cobbo-code-mask");

      if (!mask) {
        mask = PD.createElement("span");
        mask.className = "cobbo-code-mask";
        parent.appendChild(mask);
      }

      mask.textContent = label;
      mask.style.left = input.offsetLeft + "px";
      mask.style.top = input.offsetTop + "px";
      mask.style.width = input.offsetWidth + "px";
      mask.style.height = input.offsetHeight + "px";

    });

  }

  /*
  v9.9: osobny, szybki strażnik (co 150 ms) - zasłania pole kuponu
  zaraz po tym, jak Sky-Shop wpisze kod, bez czekania na odświeżenie modułu.
  */

  function codeLabel(code) {
    return isCartCode(code)
      ? "Rabat zestawowy -" + CART_DISCOUNT_PERCENT + "%"
      : PROMO_NAME + " -" + DISCOUNT_PERCENT + "%";
  }

  function startMaskWatcher() {

    ensureMaskStyle();

    setInterval(function () {
      try {
        Array.prototype.forEach.call(PD.querySelectorAll("input"), function (input) {
          var shown = String(input.value || input.getAttribute("placeholder") || "").trim();
          if (shown && isModuleCode(shown)) {
            maskCouponInputs(shown, codeLabel(shown));
          }
        });
      } catch (e) {}
    }, 150);

  }

  function unmaskCouponInputs(activeCode) {

    var upper = String(activeCode || "").toUpperCase();

    Array.prototype.forEach.call(PD.querySelectorAll("input[data-cobbo-masked]"), function (input) {

      var value = String(input.value || "").trim().toUpperCase();
      var placeholder = String(input.getAttribute("placeholder") || "").trim().toUpperCase();

      if (upper && (value === upper || placeholder === upper)) return;
      if (isModuleCode(value) || isModuleCode(placeholder)) return;

      input.removeAttribute("data-cobbo-masked");

      var mask = input.parentNode && input.parentNode.querySelector(":scope > .cobbo-code-mask");
      if (mask) mask.parentNode.removeChild(mask);

    });

  }

  async function refreshModule() {

    if (refreshBusy || actionBusy || rollbackBusy) {
      return;
    }

    refreshBusy = true;

    try {

      if (!products.length && Date.now() < pricesRetryAt) {
        /*
        v9.11: po nieudanej próbie nie pytamy ponownie co 2,5 s.
        */
      } else if (!products.length && (DUET_PAUSED || pricesBackoffActive())) {
        /*
        v9.11: DUET wstrzymany albo Worker niedawno zawiódł —
        w ogóle nie wołamy Workera, ceny z publicznego API sklepu.
        */
        try {
          products = await loadFallbackProducts();
          duetOffline = true;
          buildIndexes();
        } catch (fallbackError) {
          console.warn("DUET15: tryb awaryjny nieudany.", fallbackError);
        }

        if (!products.length) {
          pricesRetryAt = Date.now() + 60000;
        }
      } else if (!products.length) {
        /*
        v9.7: gdy Worker DUET nie odpowiada, i tak sprawdzamy
        kod rabatu na cały koszyk (niżej), zamiast przerywać.
        */
        try {

        var data =
          await workerJSON(
            PRICES_URL,
            {
              method: "GET",
              cache: "no-store",
              headers: {
                "Accept": "application/json"
              }
            }
          );

        products = (data.products || []).slice();

        buildIndexes();

        } catch (pricesError) {
          console.warn("DUET15: brak cen z Workera.", pricesError);

          setPricesBackoff();

          try {
            products = await loadFallbackProducts();
            duetOffline = products.length > 0;
            buildIndexes();
            console.warn(
              "DUET15: tryb awaryjny - ceny z publicznego API sklepu (" +
              products.length + " produktów), tylko rabat na cały koszyk."
            );
          } catch (fallbackError) {
            console.warn("DUET15: tryb awaryjny nieudany.", fallbackError);
          }

          if (!products.length) {
            pricesRetryAt = Date.now() + 60000;
          }
        }
      }

      var lines = readCartLines();


      /*
      Pusty koszyk.
      */

      if (!lines.length) {

        if (isModuleCode(getActiveDiscountCode())) {
          await removeDiscountCode();
        }

        removeModule();

        return;

      }

      var promoLines =
        lines.filter(
          function (line) {
            return !!promoById[Number(line.productId)];
          }
        );

      var normalLines =
        lines.filter(
          function (line) {
            return !!sourceById[Number(line.productId)];
          }
        );

      var activeCode = getActiveDiscountCode();

      loadKreatorDevices();

      try {
        unmaskCouponInputs(isModuleCode(activeCode) ? activeCode : "");
        maskDiscountCode(activeCode);
      } catch (maskError) {}


      /*
      ========================================================
      ZABEZPIECZENIE

      DUET15 jest poprawne tylko gdy:
      1. istnieje dokładnie jedna pozycja PROMO,
      2. jej ilość wynosi 1,
      3. w koszyku jest przynajmniej jeden INNY
         produkt z puli DUET15.
      ========================================================
      */

      var currentPromoProduct =
        promoLines.length === 1
          ? promoById[Number(promoLines[0].productId)]
          : null;

      var qualifyingSecondLines =
        normalLines.filter(
          function (line) {

            var product =
              sourceById[Number(line.productId)];

            return (
              product &&
              currentPromoProduct &&
              product.key !== currentPromoProduct.key
            );

          }
        );

      var validPromoPair =
        promoLines.length === 1 &&
        Number(promoLines[0].quantity) === 1 &&
        qualifyingSecondLines.length >= 1;


      /*
      Jeśli istnieje kopia PROMO, ale warunki promocji
      przestały być spełnione, cofamy ją do sourceId.
      */

      if (promoLines.length && !validPromoPair) {

        console.log(
          "DUET15: brak drugiego produktu. Cofam PROMO do zwykłej wersji."
        );

        await rollbackPromoToSource(promoLines);

        return;

      }


      /*
      Aktywna promocja: PROMO + drugi produkt.
      */

      if (validPromoPair) {

        var activePromoProduct =
          promoById[Number(promoLines[0].productId)];

        /*
        v9.3: stary kod D15 (15%) w koszyku zdejmujemy,
        a w jego miejsce auto-naprawa wstawia aktualny kod D20.
        */

        if (isLegacyDuetCode(activeCode)) {

          console.log(
            "DUET15: stary kod " + activeCode + " - podmieniam na aktualny."
          );

          await removeDiscountCode();

          activeCode = getActiveDiscountCode();

        }

        if (!activeCode) {

          await repairPromoCodeIfNeeded(lines);

          await delay(300);

          activeCode = getActiveDiscountCode();

        }

        if (isCurrentDuetCode(activeCode)) {

          renderActivePromotion(activePromoProduct);

          return;

        }


        /*
        Inny aktywny kod: nie nadpisujemy go.
        */

        removeModule();

        return;

      }


      /*
      Standardowy start:
      dokładnie jeden zwykły produkt z promocji.
      */

      /*
      v9.4: aktywny kod -15% na cały koszyk.
      Zostawiamy go, dopóki w koszyku są co najmniej
      2 sztuki produktów. Przy jednej sztuce zdejmujemy go
      (rabat dotyczy zestawu, nie pojedynczego produktu).
      */

      if (isCartCode(activeCode)) {

        /*
        v9.7: liczymy tylko URZĄDZENIA (produkty z listy promocji
        DUET albo kreatora zestawów). Akcesoria, płyny i gratisy
        nie liczą się do "2 urządzeń".
        */
        var totalQuantity = countDevices(lines);

        if (totalQuantity >= 2) {
          removeModule();
          return;
        }

        console.log(
          "DUET15: w koszyku została jedna sztuka - zdejmuję kod " + activeCode + "."
        );

        await removeDiscountCode();

        activeCode = getActiveDiscountCode();

      }

      if (
        promoLines.length === 0 &&
        normalLines.length === 1
      ) {

        if (isDuetCode(activeCode)) {
          await removeDiscountCode();
        }

        var firstProduct =
          sourceById[Number(normalLines[0].productId)];

        /*
        Lista META działa jak biała lista: produkt bez wpisu
        w META (np. usunięty e5) nie pojawia się w module.
        */
        if (!firstProduct || !META[firstProduct.key]) {
          removeModule();
          return;
        }

        var candidates =
          products
            .filter(
              function (product) {
                return (
                  product.key !== firstProduct.key &&
                  !!META[product.key]
                );
              }
            )
            .sort(
              function (a, b) {
                return (
                  Number(a.regularPrice) -
                  Number(b.regularPrice)
                );
              }
            );

        render(firstProduct, candidates);

        return;

      }


      /*
      Bardziej złożony koszyk: nie ingerujemy.

      Wyjątek: klient przyszedł z kreatora DUET15,
      ale w koszyku są inne produkty - wyjaśniamy dlaczego
      rabat nie został naliczony.
      */

      var pendingFromCreator = peekPending();

      if (
        pendingFromCreator &&
        pendingFromCreator.source === "creator" &&
        promoLines.length === 0
      ) {

        var pendingFirst =
          products.find(
            function (product) {
              return product.key === pendingFromCreator.firstKey;
            }
          );

        renderNotice(
          "Nie mogliśmy naliczyć rabatu " + PROMO_NAME + ", bo w koszyku są też inne produkty. " +
          "Zostaw w koszyku tylko " +
          (pendingFirst ? shortName(pendingFirst) : "wybrane urządzenie") +
          ", a zestaw dobierzesz w module poniżej listy produktów."
        );

        trackModuleEvent(
          "duet15",
          "creator_blocked",
          pendingFirst ? pendingFirst.sourceId : 0,
          0
        );

        clearPending();

        return;

      }

      if (
        PD.getElementById(ROOT_ID) &&
        PD.getElementById(ROOT_ID).getAttribute("data-duet-mode") === "notice"
      ) {
        return;
      }

      removeModule();

    } catch (error) {

      console.error("COBBO DUET15 refresh:", error);

      removeModule();

    } finally {

      refreshBusy = false;

    }

  }

  /*
  ============================================================
  OBSERVER
  ============================================================
  */

  function scheduleRefresh() {

    clearTimeout(refreshTimer);

    refreshTimer =
      setTimeout(refreshModule, 450);

  }

  function startObserver() {

    var target =
      PD.querySelector(".cart-item__products-wrapper");

    if (!target) {
      return;
    }

    var observer =
      new MutationObserver(scheduleRefresh);

    observer.observe(
      target,
      {
        childList: true,
        subtree: true
      }
    );

  }

  /*
  ============================================================
  START
  ============================================================
  */

  /*
  v9.6: procenty, nazwa i prefiksy kodów z panelu promocji
  (Worker cobbo-kreator, /admin). Gdy panel nie odpowie w 2,5 s,
  zostają wartości wpisane na górze pliku.
  */

  function applyPromoConfig(cfg) {

    if (!cfg || !cfg.duet || !cfg.cart) return;

    var duetPercent = Number(cfg.duet.percent);
    var cartPercent = Number(cfg.cart.percent);

    if (duetPercent > 0) DISCOUNT_PERCENT = duetPercent;
    if (cfg.duet.name) PROMO_NAME = String(cfg.duet.name);
    if (cfg.duet.prefix) DUET_CODE_PREFIX = String(cfg.duet.prefix).toUpperCase();

    LEGACY_CODE_PREFIXES =
      (Array.isArray(cfg.duet.legacyPrefixes) ? cfg.duet.legacyPrefixes : [])
        .concat(["D15"])
        .map(function (p) { return String(p).toUpperCase(); })
        .filter(function (p) { return p && p !== DUET_CODE_PREFIX; });

    if (cartPercent > 0) CART_DISCOUNT_PERCENT = cartPercent;
    if (cfg.cart.prefix) CART_CODE_PREFIX = String(cfg.cart.prefix).toUpperCase();
    if (Number(cfg.cart.minTotal) >= 0) CART_CODE_MIN_TOTAL = Number(cfg.cart.minTotal);

    CART_LEGACY_PREFIXES =
      (Array.isArray(cfg.cart.legacyPrefixes) ? cfg.cart.legacyPrefixes : [])
        .map(function (p) { return String(p).toUpperCase(); })
        .filter(function (p) { return p && p !== CART_CODE_PREFIX; });

  }

  function loadPromoConfig() {

    return new Promise(function (resolve) {

      var done = false;

      function finish() {
        if (done) return;
        done = true;
        resolve();
      }

      setTimeout(finish, 2500);

      try {

        fetch(PROMO_CONFIG_URL, { credentials: "omit" })
          .then(function (res) { return res.json(); })
          .then(function (cfg) {
            if (!done) applyPromoConfig(cfg);
            finish();
          })
          .catch(finish);

      } catch (e) {
        finish();
      }

    });

  }

  startCartIdSniffer();

  startMaskWatcher();

  loadPromoConfig().then(function () {

    refreshModule();

    startObserver();

    /*
    Co 2,5 s sprawdzamy, czy warunki DUET15 nadal są spełnione.
    */

    setInterval(scheduleRefresh, 2500);

  });

})();
