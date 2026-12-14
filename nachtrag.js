/* About-Seite, Nachtrag: am Ende zwei Stuecke mit dem echten Blatt (Zeilen "[echt <id>]" und "[rahmen <id>]" in about.md).
   [echt]: das Paar, links das Foto des ganzen Blatts (A4), rechts dasselbe mit einer Leinwand darueber; die Leinwand dreht das Objekt um seine eigene Achse.
   [rahmen]: das gerahmte Blatt wie die Ansicht framed der Hauptseite, Ziehen dreht frei, nach 3 s Rueckfahrt.
   Nichts laedt, bis eines der beiden in die Naehe des Bildschirms kommt; dann holt dieses Skript echt.js (ZFECHT.einzeln). Bis dahin steht das Foto da
   (beim Rahmen von hier gemalt). Mit "weniger Bewegung" dreht beim Paar nichts von selbst, Ziehen geht trotzdem. Setzt window.ZFECHT erst jetzt: zf.js der Seite
   hat es schon gelesen (damals leer) und bleibt unberuehrt. Voraussetzung: flaechen.js, netze.js, auswahl.js, zf.js (ZFRAHMENGRUND) sind geladen. */
(function () {
  "use strict";
  var paar = document.querySelector("[data-echt]"), rahmen = document.querySelector("[data-echtrahmen]");
  if (!window.IntersectionObserver || !(paar || rahmen)) return;
  var SELBST = (document.currentScript && document.currentScript.src) || "", STEMPEL = SELBST.split("#")[0].split("?")[1] || "";
  var geholt = false, api = {}, sicht = { paar: false, rahmen: false };
  var rcv = rahmen && rahmen.querySelector("canvas"), rid = rahmen && rahmen.getAttribute("data-echtrahmen");
  // Platzhalter des Rahmens: Rahmen und Foto, sobald das Foto da ist (echt.js malt dasselbe Bild, sobald es laeuft)
  function platz() {
    if (!rcv || !window.ZFRAHMENGRUND || api.rahmen) return;
    var w = Math.max(160, Math.min(1800, Math.round(rcv.clientWidth * (window.devicePixelRatio || 1)))), im = new Image();
    im.onload = function () {
      if (api.rahmen) return;
      rcv.width = rcv.height = w; var c = rcv.getContext("2d"), g = window.ZFRAHMENGRUND(c, w);
      c.save(); c.beginPath(); c.rect(g.mm(g.f0 + 0.7), g.mm(g.f0 + 0.9), g.fq - 0.7 * g.q, g.fq - 0.9 * g.q); c.clip(); c.imageSmoothingQuality = "high";
      c.drawImage(im, g.mm(g.f0), g.mm(g.f0), g.fq, g.fq); c.restore();
    };
    im.src = "drucke/" + rid + ".webp";
  }
  function holen() {
    if (geholt) return; geholt = true;
    window.ZFECHT = { ohneWorker: /[?&]ohneworker/.test(location.search), quelle: "echt.js" + (STEMPEL ? "?" + STEMPEL : ""), nachLaden: function () {
      var Z = window.ZFECHT;
      if (paar) { api.paar = Z.einzeln(paar.querySelector("canvas"), paar.getAttribute("data-echt"), { modus: "blatt", auto: true, achse: "z", tempo: 2 * Math.PI / 60000, fps: 30 }); api.paar.sicht(sicht.paar); }
      if (rahmen) { api.rahmen = Z.einzeln(rcv, rid, { modus: "rahmen" }); api.rahmen.sicht(sicht.rahmen); }
      window.NACHTRAG = api;                                             // fuer Pruefungen
    } };
    var s = document.createElement("script"); s.src = window.ZFECHT.quelle; s.async = true; document.head.appendChild(s);
  }
  var nah = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { nah.unobserve(e.target); if (e.target === rahmen) platz(); holen(); } }); }, { rootMargin: "700px 0px" });
  function sehen(el, k) { new IntersectionObserver(function (es) { sicht[k] = es[0].isIntersecting; if (api[k]) api[k].sicht(sicht[k]); }, { threshold: 0.25 }).observe(el); }
  // Rahmen am Telefon: beginnt der Finger im Fenster (dem Blatt), scrollt die Seite nicht mit, der Finger dreht frei; auf Rahmen und Passepartout scrollt sie weiter
  if (rcv) rcv.addEventListener("touchstart", function (e) {
    var r = rcv.getBoundingClientRect(), p = e.touches[0], x = (p.clientX - r.left) / r.width, y = (p.clientY - r.top) / r.height, a = 70 / 330, b = 260 / 330;
    if (e.touches.length === 1 && x >= a && x <= b && y >= a && y <= b && e.cancelable) e.preventDefault();
  }, { passive: false });
  [paar, rahmen].forEach(function (el) { if (el) nah.observe(el); });
  if (paar) sehen(paar, "paar"); if (rahmen) sehen(rahmen, "rahmen");
})();
