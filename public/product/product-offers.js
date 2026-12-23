(function () {
  "use strict";

  /* =========================================================
     COBBO PRODUCT OFFERS
     PayU + Gwarancja / Święta + -10% + -15%

     Na czas promocji świątecznej kafelek "DOKUP GWARANCJĘ"
     jest zastąpiony kafelkiem "Wybierz prezent do 990 zł"
     (CONFIG.christmas). Dane gwarancji zostają w CONFIG,
     wystarczy przełączyć CONFIG.christmas.active na false,
     a CONFIG.showWarranty na true.
  ========================================================= */


  /* =========================================================
     KONFIGURACJA
  ========================================================= */

  const CONFIG = {

    /* PROMOCJA ŚWIĄTECZNA: kafelek zamiast gwarancji.
       Po świętach: active: false i showWarranty: true. */
    christmas: {
      active: true,
      url: "https://cobbo.pl/news/n/1749/Regulaminy-promocji-Swiateczne-Prezenty",
      top: "Dodaj produkt do koszyka",
      main: "WYBIERZ PREZENT",
      value: "DO 990 ZŁ",
      /* 23.12: czwarty kafelek „+6 mies. gwarancji” dla zamówień 23.12 12:00 – 29.12 00:00 (tylko urządzenia);
         znika sam 29.12.2026 o 00:00. 575 (COBBO 7 BLACK PRO) – noże zamiast gwarancji. */
      bonus: {
        start: "2026-12-23T12:00:00+01:00",
        end: "2026-12-29T00:00:00+01:00",
        discount: "+6 MIES.",
        main: "GWARANCJI",
        sub: "Tylko do 28 grudnia!",
        ghost: "+6",
        byId: { 575: { discount: "+ NOŻE", main: "TYTANOWE", sub: "Tylko do 28 grudnia!", ghost: "+" } },
        deviceIds: [162, 255, 349, 411, 419, 451, 452, 490, 545, 546, 547, 548, 549, 553, 559, 575, 592, 622, 628, 630, 634, 641, 658, 738, 739]
      }
    },

    /* 2026-12-15: kafelek DUET (-X% na pierwszy produkt) ukryty do czasu
       odblokowania API przez Sky-Shop. Przywrócenie: showDuet: true. */
    showDuet: false,

    /* Kafelek "DOKUP GWARANCJĘ" (dane w warrantyByProductId niżej). */
    showWarranty: false,

    payu: {
      posId: "4149561",
      key: "e1"
    },

    promo10Url:
      "https://cobbo.pl/news/n/1527/Regulamin-promocji-1-1-20",

    promo15Url:
      "https://cobbo.pl/news/n/1633/Regulamin-promocji-15-na-pierwszy-produkt",

    warrantyByProductId: {

      /* FRYTKOWNICE */
      630:
        "https://cobbo.pl/Frytkownice-beztluszczowe-c333",

      /* SUSZARKI */
      545:
        "https://cobbo.pl/Suszarki-do-wlosow-c304",

      553:
        "https://cobbo.pl/Suszarki-do-wlosow-c304",

      /* KUWETY */
      548:
        "https://cobbo.pl/Kuwety-dla-zwierzat-c302",

      549:
        "https://cobbo.pl/Kuwety-dla-zwierzat-c302",

      /* ODKURZACZE */
      490:
        "https://cobbo.pl/Odkurzacze-pionowe-c301",

      482:
        "https://cobbo.pl/Odkurzacze-pionowe-c301",

      451:
        "https://cobbo.pl/Odkurzacze-pionowe-c301",

      452:
        "https://cobbo.pl/Odkurzacze-pionowe-c301",

      /* PRASOWALNICE */
      546:
        "https://cobbo.pl/Prasowalnice-parowe-c303",

      547:
        "https://cobbo.pl/Prasowalnice-parowe-c303",

      /* ROBOTY DO OKIEN */
      255:
        "https://cobbo.pl/Roboty-do-okien-c298",

      317:
        "https://cobbo.pl/Roboty-do-okien-c298",

      349:
        "https://cobbo.pl/Roboty-do-okien-c298",

      559:
        "https://cobbo.pl/Roboty-do-okien-c298",

      419:
        "https://cobbo.pl/Roboty-do-okien-c298",
      628:
        "https://cobbo.pl/Roboty-do-okien-c298",

      634:
        "https://cobbo.pl/Roboty-do-okien-c298",

      /* ROBOTY SPRZĄTAJĄCE */
      352:
        "https://cobbo.pl/PRO-28-3D-ULTRA-c334",

      622:
        "https://cobbo.pl/PRO-28-ELITE-c335",

      /* LF90 PRIME – brak osobnej kategorii gwarancji,
         link do gwarancji 3 lata (dostępne też:
         2 LATA p765, 1 ROK p764) */
      658:
        "https://cobbo.pl/Dodatkowa-gwarancja-COBBO-3-LATA-Robot-sprzatajacy-LF90-PRIME-p766",

      /* ROBOTY KUCHENNE */
      411:
        "https://cobbo.pl/Roboty-kuchenne-c299",

      575:
        "https://cobbo.pl/Roboty-kuchenne-c299"
    }
  };


  /* =========================================================
     STAŁE
  ========================================================= */

  const GRID_ID =
    "cobbo-product-offers";

  const STYLE_ID =
    "cobbo-product-offers-styles";

  const PAYU_SCRIPT =
    "https://static.payu.com/res/v2/widget-mini-installments.js";


  let payuLoadPromise =
    null;

  let currentPayUPrice =
    null;


  /* =========================================================
     POMOCNICZE
  ========================================================= */

  function normalizeText(text) {

    return String(text || "")
      .toLowerCase()
      .replace(/[–—-]/g, " ")
      .replace(/[()+]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }


  /* =========================================================
     ID PRODUKTU
  ========================================================= */

  function getProductId() {

    let match;


    /* 1. ID z URL */

    match =
      window.location.pathname.match(
        /-p(\d+)(?:\/|$)/i
      );

    if (match) {

      return parseInt(
        match[1],
        10
      );
    }


    /* 2. Canonical */

    const canonical =
      document.querySelector(
        'link[rel="canonical"]'
      );

    if (
      canonical &&
      canonical.href
    ) {

      match =
        canonical.href.match(
          /-p(\d+)(?:\/|$)/i
        );

      if (match) {

        return parseInt(
          match[1],
          10
        );
      }
    }


    /* 3. Dane HTML SkyShop */

    const selectors = [

      "[data-product-id]",

      "[data-productid]",

      "[data-id-product]",

      'input[name="product_id"]',

      'input[name="productId"]'

    ];


    for (
      const selector
      of selectors
    ) {

      const element =
        document.querySelector(
          selector
        );

      if (!element) {
        continue;
      }


      const value =

        element.getAttribute(
          "data-product-id"
        )

        ||

        element.getAttribute(
          "data-productid"
        )

        ||

        element.getAttribute(
          "data-id-product"
        )

        ||

        element.value;


      if (
        value &&
        /^\d+$/.test(
          String(value)
        )
      ) {

        return parseInt(
          value,
          10
        );
      }
    }


    /* 4. Fallback po nazwie produktu */

    const h1 =
      document.querySelector("h1");

    const title =
      normalizeText(
        h1
          ? h1.textContent
          : document.title
      );


    const PRODUCT_NAME_MAP = [

      {
        names: [
          "q6 pro"
        ],
        id: 634
      },

      {
        names: [
          "q6"
        ],
        id: 419
      },

      {
        names: [
          "e6 pro"
        ],
        id: 559
      },

      {
        names: [
          "e6 slim",
          "e6"
        ],
        id: 349
      },

      {
        names: [
          "e5"
        ],
        id: 317
      },

      {
        names: [
          "i5"
        ],
        id: 255
      },

      {
        names: [
          "g7 pro"
        ],
        id: 452
      },

      {
        names: [
          "g7"
        ],
        id: 451
      },

      {
        names: [
          "7 black pro",
          "black pro"
        ],
        id: 575
      },

      {
        names: [
          "7 smart i",
          "smart i"
        ],
        id: 411
      },

      {
        names: [
          "pro 28 3d ultra"
        ],
        id: 352
      },

      {
        names: [
          "pro 28 elite",
          "elite 2026"
        ],
        id: 622
      },

      {
        names: [
          "lf90 prime",
          "lf90"
        ],
        id: 658
      },

      {
        names: [
          "m5 vapor",
          "vapor m5"
        ],
        id: 490
      },

      {
        names: [
          "ultra steam uv"
        ],
        id: 482
      },

      {
        names: [
          "steam one pro 40",
          "prasowalnica 40"
        ],
        id: 546
      },

      {
        names: [
          "steam one compact",
          "compact 32",
          "prasowalnica 32"
        ],
        id: 547
      },

      {
        names: [
          "kuweta k1",
          "cobbo k1"
        ],
        id: 548
      },

      {
        names: [
          "kuweta k2",
          "cobbo k2"
        ],
        id: 549
      },

      {
        names: [
          "d9 supreme",
          "cobbo d9"
        ],
        id: 553
      },

      {
        names: [
          "smart fry 360",
          "smartfry 360",
          "smart fry"
        ],
        id: 630
      }

    ];


    for (
      const product
      of PRODUCT_NAME_MAP
    ) {

      for (
        const name
        of product.names
      ) {

        if (
          title.includes(
            normalizeText(name)
          )
        ) {

          return product.id;
        }
      }
    }


    console.warn(
      "COBBO Offers: nie rozpoznano ID produktu.",
      {
        pathname:
          window.location.pathname,

        title:
          title
      }
    );


    return null;
  }


  /* =========================================================
     LINK GWARANCJI
  ========================================================= */

  function getWarrantyUrl() {

    const productId =
      getProductId();


    if (!productId) {
      return null;
    }


    return (
      CONFIG.warrantyByProductId[
        productId
      ]

      ||

      null
    );
  }


  /* =========================================================
     CSS
  ========================================================= */

  function injectStyles() {

    if (
      document.getElementById(
        STYLE_ID
      )
    ) {
      return;
    }


    const style =
      document.createElement(
        "style"
      );


    style.id =
      STYLE_ID;


    style.textContent = `

      /* ==========================================
         RESET
      ========================================== */

      #${GRID_ID},
      #${GRID_ID} * {

        box-sizing:
          border-box;
      }


      /* ==========================================
         GRID
      ========================================== */

      #${GRID_ID} {

        width:
          100%;

        display:
          grid;

        grid-template-columns:
          repeat(
            2,
            minmax(0, 1fr)
          );

        gap:
          10px;

        margin:
          12px 0 15px;

        font-family:
          "SF Pro Display",
          -apple-system,
          BlinkMacSystemFont,
          "Segoe UI",
          Arial,
          sans-serif;
      }


      /* ==========================================
         KAFELKI
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-card {

        position:
          relative;

        display:
          flex;

        flex-direction:
          column;

        justify-content:
          flex-end;

        width:
          100%;

        min-width:
          0;

        height:
          118px;

        min-height:
          118px;

        padding:
          16px 15px 15px;

        overflow:
          hidden;

        border-radius:
          16px;

        border:
          1px solid
          rgba(
            255,
            255,
            255,
            .16
          );

        color:
          #ffffff !important;

        text-decoration:
          none !important;

        box-shadow:
          0 6px 16px
          rgba(
            0,
            0,
            0,
            .15
          );

        transition:
          transform .22s ease,
          box-shadow .22s ease;
      }


      /* ==========================================
         BLASK PO NAJECHANIU (wszystkie kafelki)
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-card::after {

        content: "";
        position: absolute;
        top: 0;
        bottom: 0;
        left: -60%;
        width: 50%;
        z-index: 3;
        pointer-events: none;
        background: linear-gradient(
          105deg,
          rgba(255, 255, 255, 0) 0%,
          rgba(255, 255, 255, .26) 50%,
          rgba(255, 255, 255, 0) 100%
        );
        transform: skewX(-18deg);
        opacity: 0;
      }


      @media (hover: hover) {

        #${GRID_ID}
        a.cobbo-offer-card:hover,

        #${GRID_ID}
        .cobbo-offer-payu:hover {

          transform:
            translateY(-3px) scale(1.03);

          box-shadow:
            0 12px 26px rgba(0, 0, 0, .22),
            0 0 0 1px rgba(240, 201, 77, .35);
        }


        #${GRID_ID}
        .cobbo-offer-card:hover::after {

          opacity: 1;
          animation: cobboOfferShine .75s ease forwards;
        }


        #${GRID_ID}
        .cobbo-offer-card:hover .cobbo-offer-ghost {

          transform: scale(1.08) rotate(-4deg);
        }
      }


      #${GRID_ID}
      .cobbo-offer-card:active {

        transform: scale(.98);
      }


      @keyframes cobboOfferShine {
        from { left: -60%; }
        to { left: 130%; }
      }


      /* ==========================================
         ZŁOTA LINIA
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-card::before {

        content:
          "";

        position:
          absolute;

        top:
          14px;

        left:
          15px;

        width:
          39px;

        height:
          3px;

        border-radius:
          999px;

        background:
          #f0c94d;

        z-index:
          5;
      }


      /* ==========================================
         DUŻY SYMBOL W TLE
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-ghost {

        position:
          absolute;

        right:
          -7px;

        bottom:
          -20px;

        z-index:
          1;

        pointer-events:
          none;

        user-select:
          none;

        font-size:
          82px;

        font-weight:
          900;

        line-height:
          1;

        letter-spacing:
          -5px;

        color:
          rgba(
            255,
            255,
            255,
            .10
          );

        transition:
          transform .35s ease;
      }


      /* ==========================================
         CONTENT
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-content {

        position:
          relative;

        z-index:
          4;

        display:
          block;

        width:
          100%;

        min-width:
          0;
      }


      /* ==========================================
         STANDARDOWY TYTUŁ
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-main {

        display:
          block;

        margin:
          0;

        padding:
          0;

        color:
          #ffffff;

        font-size:
          20px;

        font-weight:
          900;

        line-height:
          .98;

        letter-spacing:
          -.6px;

        text-transform:
          uppercase;
      }


      /* ==========================================
         -10% / -15%
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-discount {

        display:
          inline-block;

        margin-right:
          3px;

        color:
          #ffffff;

        font-size:
          29px;

        font-weight:
          900;

        line-height:
          .9;

        letter-spacing:
          -1.2px;

        vertical-align:
          baseline;
      }


      #${GRID_ID}
      .cobbo-offer-main-text {

        display:
          inline;

        color:
          #ffffff;

        font-size:
          19px;

        font-weight:
          900;

        line-height:
          1;

        letter-spacing:
          -.6px;

        text-transform:
          uppercase;
      }


      /* ==========================================
         PODPIS
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-sub {

        display:
          block;

        margin-top:
          7px;

        color:
          rgba(
            255,
            255,
            255,
            .94
          );

        font-size:
          13px;

        font-weight:
          600;

        line-height:
          1.12;
      }


      /* ==========================================
         PAYU KAFEL
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-payu {

        background:
          linear-gradient(
            135deg,
            #2c4a3f 0%,
            #1b3029 100%
          );

        cursor:
          pointer;
      }


      /* ==========================================
         PAYU SLOT
      ========================================== */

      #${GRID_ID}
      #cobbo-payu-slot {

        position:
          relative;

        z-index:
          5;

        display:
          block;

        width:
          100%;

        min-width:
          0;

        min-height:
          49px;
      }


      /* ==========================================
         GŁÓWNY KONTENER PAYU
      ========================================== */

      #${GRID_ID}
      #cobbo-payu-slot
      .payu-mini-installments-widget {

        position:
          relative !important;

        display:
          block !important;

        width:
          100% !important;

        max-width:
          none !important;

        height:
          auto !important;

        min-height:
          0 !important;

        max-height:
          none !important;

        margin:
          0 !important;

        padding:
          0 !important;

        overflow:
          visible !important;

        background:
          transparent !important;

        border:
          0 !important;

        border-radius:
          0 !important;

        box-shadow:
          none !important;

        color:
          #ffffff !important;

        font-family:
          "SF Pro Display",
          -apple-system,
          BlinkMacSystemFont,
          "Segoe UI",
          Arial,
          sans-serif
          !important;
      }


      /* ==========================================
         USUWAMY ORYGINALNE DEKORACJE PAYU
      ========================================== */

      #${GRID_ID}
      #cobbo-payu-slot
      .payu-mini-installments-widget::before,

      #${GRID_ID}
      #cobbo-payu-slot
      .payu-mini-installments-widget::after {

        content:
          none !important;

        display:
          none !important;
      }


      /* ==========================================
         LINK PAYU
      ========================================== */

      #${GRID_ID}
      #cobbo-payu-slot
      .payu-mini-installments-widget a {

        position:
          relative !important;

        z-index:
          6 !important;

        display:
          block !important;

        width:
          100% !important;

        max-width:
          none !important;

        margin:
          0 !important;

        padding:
          0 !important;

        color:
          #ffffff !important;

        text-decoration:
          none !important;

        font-family:
          inherit !important;
      }


      /* ==========================================
         PAYU LABEL
         "Rata 0% już od:"
      ========================================== */

      #${GRID_ID}
      #cobbo-payu-slot
      .payu-mini-installments-widget-label {

        display:
          block !important;

        width:
          max-content !important;

        max-width:
          100% !important;

        margin:
          0 0 6px 0 !important;

        padding:
          0 !important;

        color:
          #ffffff !important;

        font-size:
          14px !important;

        font-weight:
          600 !important;

        line-height:
          1.1 !important;

        letter-spacing:
          0 !important;

        white-space:
          nowrap !important;

        font-family:
          inherit !important;
      }


      /* ==========================================
         DWUKROPEK PAYU
         PayU tworzy go osobno.
         Chowamy go całkowicie.
      ========================================== */

      #${GRID_ID}
      #cobbo-payu-slot
      .payu-mini-installments-widget-separator {

        display:
          none !important;

        visibility:
          hidden !important;

        width:
          0 !important;

        height:
          0 !important;

        margin:
          0 !important;

        padding:
          0 !important;

        overflow:
          hidden !important;
      }


      /* ==========================================
         KWOTA RATY
      ========================================== */

      #${GRID_ID}
      #cobbo-payu-slot
      .payu-mini-installments-widget-amount {

        display:
          block !important;

        margin:
          0 !important;

        padding:
          0 !important;

        color:
          #ffffff !important;

        font-size:
          31px !important;

        font-weight:
          900 !important;

        line-height:
          .95 !important;

        letter-spacing:
          -1px !important;

        white-space:
          nowrap !important;

        font-family:
          inherit !important;
      }


      /* ==========================================
         PAYU PLACEHOLDER
      ========================================== */

      #${GRID_ID}
      .cobbo-payu-loading-label {

        display:
          block;

        margin:
          0 0 6px 0;

        color:
          #ffffff;

        font-size:
          14px;

        font-weight:
          600;

        line-height:
          1.1;

        white-space:
          nowrap;
      }


      #${GRID_ID}
      .cobbo-payu-loading-amount {

        display:
          block;

        margin:
          0;

        color:
          #ffffff;

        font-size:
          31px;

        font-weight:
          900;

        line-height:
          .95;

        letter-spacing:
          -1px;
      }


      /* ==========================================
         GWARANCJA
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-warranty {

        background:
          linear-gradient(
            135deg,
            #213577 0%,
            #111a3d 100%
          );

        cursor:
          pointer;
      }


      /* ==========================================
         -10%
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-promo10 {

        background:
          linear-gradient(
            135deg,
            #3a4150 0%,
            #22272f 100%
          );

        cursor:
          pointer;
      }


      /* ==========================================
         -15%
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-promo15 {

        background:
          linear-gradient(
            135deg,
            #32322f 0%,
            #171714 100%
          );

        border-color:
          rgba(
            240,
            201,
            77,
            .34
          );

        cursor:
          pointer;
      }


      #${GRID_ID}
      .cobbo-offer-promo15::before {

        background:
          linear-gradient(
            90deg,
            #f0c94d,
            #ffe991
          );
      }


      #${GRID_ID}
      .cobbo-offer-promo15
      .cobbo-offer-ghost {

        color:
          rgba(
            240,
            201,
            77,
            .13
          );
      }


      /* ==========================================
         ŚWIĘTA (kafelek zamiast gwarancji)
      ========================================== */

      #${GRID_ID}
      .cobbo-offer-xmas {

        background:
          radial-gradient(
            circle at 85% 15%,
            rgba(255, 214, 120, .38) 0%,
            rgba(255, 214, 120, 0) 48%
          ),
          linear-gradient(
            135deg,
            #d41c34 0%,
            #a3132a 55%,
            #7a0f20 100%
          );

        border:
          2px solid #e9c46a;

        box-shadow:
          0 0 0 3px rgba(233, 196, 106, .22),
          0 10px 26px rgba(196, 20, 45, .38);

        animation:
          cobboXmasGlow 2.6s ease-in-out infinite;

        cursor:
          pointer;
      }


      @keyframes cobboXmasGlow {
        0%, 100% {
          box-shadow:
            0 0 0 3px rgba(233, 196, 106, .22),
            0 10px 26px rgba(196, 20, 45, .38);
        }
        50% {
          box-shadow:
            0 0 0 5px rgba(233, 196, 106, .38),
            0 12px 32px rgba(196, 20, 45, .55);
        }
      }


      @media (prefers-reduced-motion: reduce) {
        #${GRID_ID} .cobbo-offer-xmas { animation: none; }
      }


      #${GRID_ID}
      .cobbo-offer-xmas::before {

        background:
          repeating-linear-gradient(
            -45deg,
            #c9a44c 0 5px,
            #1f4a3a 5px 10px
          );
      }


      #${GRID_ID}
      .cobbo-offer-xmas .cobbo-offer-ghost {

        right: 2px;
        bottom: -12px;
        font-size: 0;
        line-height: 0;
        letter-spacing: 0;
        color: rgba(233, 205, 126, .30);
        animation: cobboStarIdle 3.2s ease-in-out infinite;
      }


      #${GRID_ID}
      .cobbo-xmas-top {

        display: block;
        margin: 0 0 5px;
        color: #f3e6c4;
        font-size: 12.5px;
        font-weight: 600;
        line-height: 1.15;
      }


      #${GRID_ID}
      .cobbo-xmas-main {

        display: block;
        color: #ffffff;
        font-size: 18px;
        font-weight: 900;
        line-height: 1;
        letter-spacing: -.5px;
        text-transform: uppercase;
      }


      #${GRID_ID}
      .cobbo-xmas-value {

        display: block;
        margin-top: 3px;
        color: #e9cd7e;
        font-size: 25px;
        font-weight: 900;
        line-height: .95;
        letter-spacing: -1px;
        text-transform: uppercase;
      }


      /* 23–28.12: kafelek dodatkowej gwarancji */
      #${GRID_ID}
      .cobbo-offer-bonus {

        background:
          linear-gradient(
            135deg,
            #f3dc98 0%,
            #d3ae55 100%
          );

        cursor:
          pointer;
      }

      #${GRID_ID}
      .cobbo-offer-bonus .cobbo-offer-discount {
        color: #8c2331;
      }

      #${GRID_ID}
      .cobbo-offer-bonus .cobbo-offer-main-text,
      #${GRID_ID}
      .cobbo-offer-bonus .cobbo-offer-sub {
        color: #143327;
      }

      #${GRID_ID}
      .cobbo-offer-bonus .cobbo-offer-ghost {
        color: rgba(20, 51, 39, .12);
      }

      #${GRID_ID}
      .cobbo-offer-bonus::before {
        background: #8c2331;
      }


      /* gwiazdka i śnieg */

      #${GRID_ID}
      .cobbo-xmas-star {

        position: absolute;
        top: 9px;
        right: 12px;
        z-index: 5;
        width: 14px;
        height: 14px;
        pointer-events: none;
        background: #f0d48a;
        clip-path: polygon(50% 0, 61% 38%, 100% 50%, 61% 62%, 50% 100%, 39% 62%, 0 50%, 39% 38%);
        filter: drop-shadow(0 0 4px rgba(255, 228, 150, .9));
        opacity: .75;
        animation: cobboTwinkle 2.6s ease-in-out infinite;
      }


      #${GRID_ID}
      .cobbo-xmas-snow {

        position: absolute;
        inset: 0;
        z-index: 2;
        overflow: hidden;
        pointer-events: none;
        opacity: 0;
        transition: opacity .3s ease;
      }


      #${GRID_ID}
      .cobbo-xmas-snow i {

        position: absolute;
        top: -8px;
        display: block;
        border-radius: 50%;
        background: rgba(255, 255, 255, .9);
        animation-name: cobboSnow;
        animation-timing-function: linear;
        animation-iteration-count: infinite;
        animation-play-state: paused;
      }


      @media (hover: hover) {

        #${GRID_ID}
        .cobbo-offer-xmas:hover .cobbo-xmas-snow {

          opacity: 1;
        }


        #${GRID_ID}
        .cobbo-offer-xmas:hover .cobbo-xmas-snow i {

          animation-play-state: running;
        }


        #${GRID_ID}
        .cobbo-offer-xmas:hover .cobbo-xmas-star {

          animation: cobboTwinkleHover .9s ease-in-out infinite;
        }
      }


      @keyframes cobboSnow {
        0% { transform: translate3d(0, 0, 0); }
        50% { transform: translate3d(6px, 70px, 0); }
        100% { transform: translate3d(-4px, 140px, 0); }
      }

      @keyframes cobboTwinkle {
        0%, 100% { transform: scale(.85) rotate(0deg); opacity: .55; }
        50% { transform: scale(1.1) rotate(20deg); opacity: 1; }
      }

      @keyframes cobboTwinkleHover {
        0%, 100% { transform: scale(1) rotate(0deg); opacity: .9; }
        50% { transform: scale(1.5) rotate(45deg); opacity: 1; }
      }

      @keyframes cobboStarIdle {
        0%, 100% { opacity: .75; }
        50% { opacity: 1; }
      }


      @media (prefers-reduced-motion: reduce) {

        #${GRID_ID} .cobbo-offer-card,
        #${GRID_ID} .cobbo-offer-card::after,
        #${GRID_ID} .cobbo-offer-ghost,
        #${GRID_ID} .cobbo-xmas-star,
        #${GRID_ID} .cobbo-xmas-snow i {

          animation: none !important;
          transition: none !important;
        }
      }


      @media (max-width: 480px) {

        #${GRID_ID}
        .cobbo-xmas-top {
          font-size: 10.5px;
          letter-spacing: -.1px;
          white-space: nowrap;
          margin-bottom: 4px;
        }

        #${GRID_ID}
        .cobbo-xmas-main {
          font-size: 15.5px;
        }

        #${GRID_ID}
        .cobbo-xmas-value {
          font-size: 22px;
        }

      }


      @media (max-width: 350px) {

        #${GRID_ID}
        .cobbo-xmas-main {
          font-size: 14px;
        }

        #${GRID_ID}
        .cobbo-xmas-value {
          font-size: 19px;
        }
      }


      /* ==========================================
         MOBILE
      ========================================== */

      @media (max-width: 480px) {

        #${GRID_ID} {

          gap:
            8px;
        }


        #${GRID_ID}
        .cobbo-offer-card {

          height:
            114px;

          min-height:
            114px;

          padding:
            15px 12px 13px;
        }


        #${GRID_ID}
        .cobbo-offer-card::before {

          left:
            12px;

          width:
            36px;
        }


        #${GRID_ID}
        .cobbo-offer-main {

          font-size:
            18px;
        }


        #${GRID_ID}
        .cobbo-offer-discount {

          font-size:
            26px;
        }


        #${GRID_ID}
        .cobbo-offer-main-text {

          font-size:
            17px;
        }


        #${GRID_ID}
        .cobbo-offer-sub {

          margin-top:
            6px;

          font-size:
            12px;
        }


        #${GRID_ID}
        #cobbo-payu-slot
        .payu-mini-installments-widget-label {

          font-size:
            13px !important;

          margin-bottom:
            5px !important;
        }


        #${GRID_ID}
        #cobbo-payu-slot
        .payu-mini-installments-widget-amount {

          font-size:
            29px !important;
        }


        #${GRID_ID}
        .cobbo-payu-loading-label {

          font-size:
            13px;
        }


        #${GRID_ID}
        .cobbo-payu-loading-amount {

          font-size:
            29px;
        }


        #${GRID_ID}
        .cobbo-offer-ghost {

          font-size:
            76px;
        }
      }


      /* ==========================================
         MAŁE EKRANY
      ========================================== */

      @media (max-width: 350px) {

        #${GRID_ID} {

          gap:
            7px;
        }


        #${GRID_ID}
        .cobbo-offer-card {

          height:
            110px;

          min-height:
            110px;

          padding:
            14px 10px 12px;
        }


        #${GRID_ID}
        .cobbo-offer-main {

          font-size:
            16px;
        }


        #${GRID_ID}
        .cobbo-offer-discount {

          font-size:
            23px;
        }


        #${GRID_ID}
        .cobbo-offer-main-text {

          font-size:
            15px;
        }


        #${GRID_ID}
        .cobbo-offer-sub {

          font-size:
            11px;
        }


        #${GRID_ID}
        #cobbo-payu-slot
        .payu-mini-installments-widget-label {

          font-size:
            12px !important;
        }


        #${GRID_ID}
        #cobbo-payu-slot
        .payu-mini-installments-widget-amount {

          font-size:
            26px !important;
        }


        #${GRID_ID}
        .cobbo-payu-loading-label {

          font-size:
            12px;
        }


        #${GRID_ID}
        .cobbo-payu-loading-amount {

          font-size:
            26px;
        }
      }

    `;


    document.head.appendChild(
      style
    );
  }


  /* =========================================================
     CENA PRODUKTU
  ========================================================= */

  function findPriceElement() {

    return (

      document.querySelector(
        ".product-price .price-special .core_cardPriceSpecial[data-price]"
      )

      ||

      document.querySelector(
        ".product-price .price-special .core_priceFormat[data-price]"
      )

      ||

      document.querySelector(
        ".product-price [data-price]"
      )

    );
  }


  function getProductPrice() {

    const element =
      findPriceElement();


    if (!element) {
      return null;
    }


    const raw =
      element.getAttribute(
        "data-price"
      );


    if (!raw) {
      return null;
    }


    const price =
      parseFloat(

        String(raw)
          .trim()
          .replace(/\s/g, "")
          .replace(",", ".")

      );


    if (
      !Number.isFinite(price)
    ) {

      return null;
    }


    return price;
  }


  /* =========================================================
     TWORZENIE KARTY
  ========================================================= */

  function createCard({

    className,

    url,

    main,

    discount,

    sub,

    ghost

  }) {

    const card =
      document.createElement(
        url
          ? "a"
          : "div"
      );


    card.className =
      "cobbo-offer-card " +
      className;


    if (url) {

      card.href =
        url;
    }


    const ghostElement =
      document.createElement(
        "span"
      );


    ghostElement.className =
      "cobbo-offer-ghost";


    ghostElement.textContent =
      ghost;


    const content =
      document.createElement(
        "span"
      );


    content.className =
      "cobbo-offer-content";


    const mainElement =
      document.createElement(
        "span"
      );


    mainElement.className =
      "cobbo-offer-main";


    if (discount) {

      const discountElement =
        document.createElement(
          "span"
        );


      discountElement.className =
        "cobbo-offer-discount";


      discountElement.textContent =
        discount;


      const mainTextElement =
        document.createElement(
          "span"
        );


      mainTextElement.className =
        "cobbo-offer-main-text";


      mainTextElement.textContent =
        main;


      mainElement.appendChild(
        discountElement
      );


      mainElement.appendChild(
        document.createTextNode(
          " "
        )
      );


      mainElement.appendChild(
        mainTextElement
      );

    } else {

      mainElement.textContent =
        main;
    }


    const subElement =
      document.createElement(
        "span"
      );


    subElement.className =
      "cobbo-offer-sub";


    subElement.textContent =
      sub;


    content.appendChild(
      mainElement
    );


    content.appendChild(
      subElement
    );


    card.appendChild(
      ghostElement
    );


    card.appendChild(
      content
    );


    return card;
  }


  /* =========================================================
     KAFELEK ŚWIĄTECZNY
  ========================================================= */

  function createChristmasCard() {

    const x = CONFIG.christmas;

    const card = document.createElement("a");
    card.className = "cobbo-offer-card cobbo-offer-xmas";
    card.href = x.url;

    const snow = document.createElement("span");
    snow.className = "cobbo-xmas-snow";

    /* płatki: [left %, rozmiar px, czas s, opóźnienie s] */
    const flakes = [
      [6, 3, 3.4, 0], [16, 2, 2.8, 1.1], [27, 4, 4.2, .4],
      [38, 2, 3.1, 1.7], [49, 3, 3.8, .2], [58, 2, 2.6, 1.3],
      [67, 4, 4.4, .8], [76, 2, 3.0, .1], [85, 3, 3.6, 1.5],
      [93, 2, 2.9, .6], [22, 2, 3.3, 2.0], [71, 3, 3.9, 2.2]
    ];

    flakes.forEach(function (f) {
      const i = document.createElement("i");
      i.style.left = f[0] + "%";
      i.style.width = f[1] + "px";
      i.style.height = f[1] + "px";
      i.style.animationDuration = f[2] + "s";
      i.style.animationDelay = "-" + f[3] + "s";
      snow.appendChild(i);
    });

    const star = document.createElement("span");
    star.className = "cobbo-xmas-star";

    const ghost = document.createElement("span");
    ghost.className = "cobbo-offer-ghost";
    /* duży prezent w tle (SVG, kolor z CSS) */
    ghost.innerHTML =
      '<svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true" fill="currentColor">' +
      '<path d="M8 26h48v10H8z"/>' +
      '<path d="M11 38h42v22H11z"/>' +
      '<path d="M29 26h6v34h-6z" fill="rgba(0,0,0,.18)"/>' +
      '<path d="M32 25c-3-8-13-14-17-9-3 4 2 9 17 9zm0 0c3-8 13-14 17-9 3 4-2 9-17 9z"/>' +
      '</svg>';

    const content = document.createElement("span");
    content.className = "cobbo-offer-content";

    const top = document.createElement("span");
    top.className = "cobbo-xmas-top";
    top.textContent = x.top;

    const main = document.createElement("span");
    main.className = "cobbo-xmas-main";
    main.textContent = x.main;

    const value = document.createElement("span");
    value.className = "cobbo-xmas-value";
    value.textContent = x.value;

    content.appendChild(top);
    content.appendChild(main);
    content.appendChild(value);

    card.appendChild(snow);
    card.appendChild(ghost);
    card.appendChild(star);
    card.appendChild(content);

    return card;
  }


  /* =========================================================
     GRID
  ========================================================= */

  function buildGrid() {

    if (
      document.getElementById(
        GRID_ID
      )
    ) {
      return;
    }


    const priceElement =
      findPriceElement();


    if (!priceElement) {
      return;
    }


    const productPrice =
      priceElement.closest(
        ".product-price"
      );


    if (!productPrice) {
      return;
    }


    const grid =
      document.createElement(
        "div"
      );


    grid.id =
      GRID_ID;


    /* =====================================
       PAYU
    ===================================== */

    const payuCard =
      document.createElement(
        "div"
      );


    payuCard.id =
      "cobbo-payu-card";


    payuCard.className =
      "cobbo-offer-card cobbo-offer-payu";


    payuCard.innerHTML = `

      <span
        class="cobbo-offer-ghost"
      >
        0%
      </span>

      <div
        class="cobbo-offer-content"
      >

        <div
          id="cobbo-payu-slot"
        >

          <span
            class="cobbo-payu-loading-label"
          >
            Rata 0% już od:
          </span>

          <span
            class="cobbo-payu-loading-amount"
          >
            ...
          </span>

        </div>

      </div>

    `;


    /* =====================================
       GWARANCJA
    ===================================== */

    const warrantyUrl =
      CONFIG.showWarranty
        ? getWarrantyUrl()
        : null;


    let warrantyCard =
      null;


    if (
      CONFIG.christmas &&
      CONFIG.christmas.active
    ) {

      warrantyCard =
        createChristmasCard();

    } else if (warrantyUrl) {

      warrantyCard =
        createCard({

          className:
            "cobbo-offer-warranty",

          url:
            warrantyUrl,

          main:
            "DOKUP GWARANCJĘ",

          sub:
            "Dodatkowa ochrona urządzenia",

          ghost:
            "+"

        });
    }


    /* =====================================
       -10%
    ===================================== */

    const promo10Card =
      createCard({

        className:
          "cobbo-offer-promo10",

        url:
          CONFIG.promo10Url,

        discount:
          "-" + PROMO.cart + "%",

        main:
          "NA KOSZYK",

        sub:
          "Dobierz drugi produkt",

        ghost:
          "1+1"

      });


    /* =====================================
       -15%
    ===================================== */

    const promo15Card =
      createCard({

        className:
          "cobbo-offer-promo15",

        url:
          CONFIG.promo15Url,

        discount:
          "-" + PROMO.duet + "%",

        main:
          "NA TEN PRODUKT",

        sub:
          "przy dwóch dowolnych urządzeniach",

        ghost:
          PROMO.duet + "%"

      });


    /* =====================================
       KOLEJNOŚĆ
    ===================================== */

    grid.appendChild(
      payuCard
    );


    if (warrantyCard) {

      grid.appendChild(
        warrantyCard
      );
    }


    grid.appendChild(
      promo10Card
    );


    /* 23–28.12: dodatkowa gwarancja (urządzenia), znika sama 29.12 00:00 */
    const bx = CONFIG.christmas && CONFIG.christmas.active && CONFIG.christmas.bonus;
    const bnow = Date.now();
    const bpid = getProductId();
    if (bx && bnow >= Date.parse(bx.start) && bnow < Date.parse(bx.end) && bx.deviceIds.indexOf(bpid) !== -1) {
      const t = (bx.byId && bx.byId[bpid]) || bx;
      grid.appendChild(
        createCard({
          className: "cobbo-offer-bonus",
          url: CONFIG.christmas.url,
          discount: t.discount,
          main: t.main,
          sub: t.sub,
          ghost: t.ghost
        })
      );
    }


    if (CONFIG.showDuet) {
      grid.appendChild(
        promo15Card
      );
    }


    productPrice.insertAdjacentElement(
      "afterend",
      grid
    );
  }


  /* =========================================================
     ŁADOWANIE PAYU
  ========================================================= */

  function loadPayU() {

    if (
      window.OpenPayU &&
      window.OpenPayU.Installments
    ) {

      return Promise.resolve();
    }


    if (payuLoadPromise) {

      return payuLoadPromise;
    }


    payuLoadPromise =
      new Promise(
        function (
          resolve,
          reject
        ) {

          const existing =
            document.querySelector(
              'script[src="' +
              PAYU_SCRIPT +
              '"]'
            );


          if (existing) {

            if (
              window.OpenPayU &&
              window.OpenPayU.Installments
            ) {

              resolve();

              return;
            }


            existing.addEventListener(
              "load",
              resolve,
              {
                once: true
              }
            );


            existing.addEventListener(
              "error",
              reject,
              {
                once: true
              }
            );


            return;
          }


          const script =
            document.createElement(
              "script"
            );


          script.src =
            PAYU_SCRIPT;


          script.async =
            true;


          script.setAttribute(
            "data-cobbo-payu",
            "true"
          );


          script.onload =
            resolve;


          script.onerror =
            function () {

              reject(
                new Error(
                  "Nie udało się załadować PayU."
                )
              );
            };


          document.head.appendChild(
            script
          );
        }
      );


    return payuLoadPromise;
  }


  /* =========================================================
     POPRAWKA TEKSTU PAYU
  ========================================================= */

  function fixPayULabel() {

    const slot =
      document.getElementById(
        "cobbo-payu-slot"
      );


    if (!slot) {
      return;
    }


    const label =
      slot.querySelector(
        ".payu-mini-installments-widget-label"
      );


    const separator =
      slot.querySelector(
        ".payu-mini-installments-widget-separator"
      );


    if (separator) {

      separator.style.setProperty(
        "display",
        "none",
        "important"
      );


      separator.style.setProperty(
        "visibility",
        "hidden",
        "important"
      );
    }


    if (label) {

      /*
        Wpisujemy dwukropek bezpośrednio
        do labela, dzięki czemu nie może
        przeskoczyć do nowej linii.
      */

      label.textContent =
        "Rata 0% już od:";


      label.style.setProperty(
        "white-space",
        "nowrap",
        "important"
      );


      label.style.setProperty(
        "display",
        "block",
        "important"
      );
    }
  }


  /* =========================================================
     KLIKALNY CAŁY PAYU CARD
  ========================================================= */

  function activatePayUCard() {

    const card =
      document.getElementById(
        "cobbo-payu-card"
      );


    const slot =
      document.getElementById(
        "cobbo-payu-slot"
      );


    if (
      !card ||
      !slot
    ) {
      return;
    }


    const payuLink =
      slot.querySelector(
        "a"
      );


    if (!payuLink) {
      return;
    }


    card.setAttribute(
      "role",
      "button"
    );


    card.setAttribute(
      "tabindex",
      "0"
    );


    card.onclick =
      function (event) {

        /*
          Jeżeli klient kliknął już
          bezpośrednio w link PayU,
          nie robimy nic dodatkowego.
        */

        if (
          event.target.closest("a")
        ) {

          return;
        }


        payuLink.click();
      };


    card.onkeydown =
      function (event) {

        if (
          event.key === "Enter" ||
          event.key === " "
        ) {

          event.preventDefault();

          payuLink.click();
        }
      };
  }


  /* =========================================================
     UKRYWANIE PAYU
  ========================================================= */

  function hidePayUCard() {

    const card =
      document.getElementById(
        "cobbo-payu-card"
      );


    if (card) {

      card.style.display =
        "none";
    }
  }


  /* =========================================================
     RENDER PAYU
  ========================================================= */

  function renderPayU() {

    const price =
      getProductPrice();


    const slot =
      document.getElementById(
        "cobbo-payu-slot"
      );


    const card =
      document.getElementById(
        "cobbo-payu-card"
      );


    if (
      !price ||
      !slot ||
      !card
    ) {
      return;
    }


    /*
      Nie renderujemy ponownie
      dla tej samej ceny.
    */

    if (
      currentPayUPrice === price &&
      slot.querySelector(
        ".payu-mini-installments-widget"
      )
    ) {

      return;
    }


    currentPayUPrice =
      price;


    card.style.display =
      "flex";


    card.onclick =
      null;


    card.onkeydown =
      null;


    slot.innerHTML = `

      <span
        class="cobbo-payu-loading-label"
      >
        Rata 0% już od:
      </span>

      <span
        class="cobbo-payu-loading-amount"
      >
        ...
      </span>

    `;


    loadPayU()

      .then(
        function () {

          if (
            !window.OpenPayU ||
            !window.OpenPayU.Installments
          ) {

            throw new Error(
              "OpenPayU.Installments niedostępne."
            );
          }


          slot.innerHTML =
            "";


          return (
            window
              .OpenPayU
              .Installments
              .miniInstallment(

                "#cobbo-payu-slot",

                {

                  creditAmount:
                    price,

                  posId:
                    CONFIG.payu.posId,

                  key:
                    CONFIG.payu.key,

                  showLongDescription:
                    true

                }

              )
          );
        }
      )


      .then(
        function (result) {

          if (
            result &&
            result.isWidgetAvailable === false
          ) {

            hidePayUCard();

            return;
          }


          /*
            Poprawiamy tekst natychmiast.
          */

          fixPayULabel();


          /*
            PayU czasami modyfikuje DOM
            chwilę po utworzeniu widgetu.
          */

          setTimeout(
            fixPayULabel,
            50
          );


          setTimeout(
            fixPayULabel,
            150
          );


          setTimeout(
            fixPayULabel,
            400
          );


          /*
            Uaktywniamy kliknięcie
            całego zielonego kafelka.
          */

          setTimeout(
            activatePayUCard,
            50
          );


          setTimeout(
            activatePayUCard,
            200
          );
        }
      )


      .catch(
        function (error) {

          console.error(
            "COBBO PayU:",
            error
          );


          hidePayUCard();
        }
      );
  }


  /* =========================================================
     USUWANIE STAREGO KODU / WIDGETÓW
     NA CZAS MIGRACJI
  ========================================================= */

  function removeLegacyWidgets() {

    /* STARE PAYU */

    const oldPayuWidgets =
      document.querySelectorAll(
        ".payu-mini-installments-widget"
      );


    oldPayuWidgets.forEach(
      function (widget) {

        if (
          widget.closest(
            "#" + GRID_ID
          )
        ) {

          return;
        }


        const installment =
          widget.closest(
            "#installment-mini"
          );


        if (installment) {

          const wrapper =
            installment.parentElement;


          if (
            wrapper &&
            wrapper.tagName === "P"
          ) {

            wrapper.remove();

          } else {

            installment.remove();
          }


          return;
        }


        widget.remove();
      }
    );


    /* STARA GWARANCJA */

    const oldWarranty =
      document.getElementById(
        "cobbo-warranty-container"
      );


    if (
      oldWarranty &&
      !oldWarranty.closest(
        "#" + GRID_ID
      )
    ) {

      const wrapper =
        oldWarranty.closest("p");


      if (wrapper) {

        wrapper.remove();

      } else {

        oldWarranty.remove();
      }
    }


    /* STARE 1+1 */

    const oldBundle =
      document.getElementById(
        "cobbo-bundle-container"
      );


    if (
      oldBundle &&
      !oldBundle.closest(
        "#" + GRID_ID
      )
    ) {

      const wrapper =
        oldBundle.closest("p");


      if (wrapper) {

        wrapper.remove();

      } else {

        oldBundle.remove();
      }
    }
  }


  /* =========================================================
     OBSERWOWANIE CENY
  ========================================================= */

  function observePrice() {

    const productPrice =
      document.querySelector(
        ".product-price"
      );


    if (!productPrice) {
      return;
    }


    let timeout =
      null;


    const observer =
      new MutationObserver(
        function () {

          clearTimeout(
            timeout
          );


          timeout =
            setTimeout(
              function () {

                const newPrice =
                  getProductPrice();


                if (
                  newPrice &&
                  newPrice !==
                    currentPayUPrice
                ) {

                  currentPayUPrice =
                    null;


                  renderPayU();
                }

              },
              180
            );
        }
      );


    observer.observe(
      productPrice,
      {

        subtree:
          true,

        childList:
          true,

        characterData:
          true,

        attributes:
          true,

        attributeFilter: [
          "data-price"
        ]

      }
    );
  }


  /* =========================================================
     CZYSZCZENIE STARYCH WIDGETÓW PRZEZ KILKA SEKUND
  ========================================================= */

  function cleanupLegacyForMoment() {

    let attempts =
      0;


    const timer =
      setInterval(
        function () {

          attempts++;


          removeLegacyWidgets();


          if (
            attempts >= 20
          ) {

            clearInterval(
              timer
            );
          }

        },
        300
      );
  }


  /* =========================================================
     PROCENTY PROMOCJI Z PANELU (cobbo-kreator /admin)
     promo10 = rabat na cały koszyk (kreator zestawów),
     promo15 = DUET na pierwszy produkt.
  ========================================================= */

  const PROMO_CONFIG_URL =
    "https://cobbo-kreator.biuro-technology.workers.dev/api/config";

  const PROMO = { duet: 20, cart: 15 };

  function applyPromoLabels() {

    document.querySelectorAll(".cobbo-offer-promo10 .cobbo-offer-discount").forEach(function (el) {
      el.textContent = "-" + PROMO.cart + "%";
    });

    document.querySelectorAll(".cobbo-offer-promo15 .cobbo-offer-discount").forEach(function (el) {
      el.textContent = "-" + PROMO.duet + "%";
    });

    document.querySelectorAll(".cobbo-offer-promo15 .cobbo-offer-ghost").forEach(function (el) {
      el.textContent = PROMO.duet + "%";
    });
  }

  function loadPromoConfig() {

    if (!window.fetch) return;

    fetch(PROMO_CONFIG_URL)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data && data.duet && Number(data.duet.percent) > 0) PROMO.duet = Number(data.duet.percent);
        if (data && data.cart && Number(data.cart.percent) > 0) PROMO.cart = Number(data.cart.percent);
        applyPromoLabels();
      })
      .catch(function () {});
  }


  /* =========================================================
     INIT
  ========================================================= */

  function init() {

    injectStyles();


    loadPromoConfig();


    removeLegacyWidgets();


    let attempts =
      0;


    const timer =
      setInterval(
        function () {

          attempts++;


          const priceElement =
            findPriceElement();


          if (priceElement) {

            clearInterval(
              timer
            );


            removeLegacyWidgets();


            buildGrid();


            renderPayU();


            observePrice();


            cleanupLegacyForMoment();


            return;
          }


          if (
            attempts >= 40
          ) {

            clearInterval(
              timer
            );
          }

        },
        250
      );
  }


  /* =========================================================
     START
  ========================================================= */

  if (
    document.readyState ===
    "loading"
  ) {

    document.addEventListener(
      "DOMContentLoaded",
      init
    );

  } else {

    init();
  }

})();
