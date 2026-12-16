/* z-fighting: alles vorab laden, damit nichts mehr wartet (nur Hauptseite und echt_test.html, nicht about/embed).
   Nach dem ersten fertigen Bild, im Leerlauf, holt dieses Skript der Reihe nach, vom gezeigten Werk nach aussen (0, +1, -1, +2, -2 ...):
     Stufe 1  Fensterfotos drucke/<id>.webp (Ansicht framed)
     Stufe 2  echt.js und echt/kern.js (das echte Blatt drehen); danach wird echt.js gestartet
     Stufe 3  je Werk die Daten von echt.js: <id>.js, _papier, _tinte, _proben
     Stufe 4  das grosse Blatt drucke/blatt/<id>.webp
     Stufe 5  die Seiten der Publikation papier/<id>_a.webp, _f.webp
   Rund 25 MB zusammen. Hoechstens zwei Abrufe gleichzeitig, mit niedriger Prioritaet (was die Seite selbst braucht, ueberholt sie).
   Gelesen und verworfen wird nur der Koerper: es bleibt der HTTP-Cache (und, wenn sw.js laeuft, der Cache des Service Workers); die
   spaeteren Abrufe der Seite haben dieselbe Adresse (samt ?v=-Stempel) und treffen ihn. Nichts wird dekodiert oder im Speicher gehalten.
   Daneben, in einer eigenen Spur: die Netze aller Werke im Leerlauf in den vorhandenen Workern vorrechnen (zf.js, ZFWERKE[i].vorab),
   und fuer das gezeigte Werk das echte Blatt vorbereiten, auch wenn framed noch nicht gewaehlt ist (echt.js, ZFECHT.vorlauf).
   Wechselt man das Werk, wird neu sortiert; kurz nach einer Bedienung ruht der Vorlader. Bei saveData tut er nichts, bei 2g/3g wartet er (dann
   bleibt es bei den Nachbarn, die zf.js und echt.js ohnehin holen). Ohne dieses Skript funktioniert die Seite genauso, nur mit Wartezeit.
   Der Service Worker (sw.js) wird hier angemeldet: nur auf https oder localhost, Fehler still. */
(function () {
  "use strict";
  var A = window.AUSWAHL, Z = window.ZFECHT || null;
  if (!A || !A.ids || !window.fetch) return;
  var ids = A.ids, n = ids.length;

  // ---------------------------------------------------------------- Service Worker fuer Wiederbesuche (siehe sw.js)
  try {
    var lokal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if ("serviceWorker" in navigator && (location.protocol === "https:" || lokal) && !window.ZFOHNESW)
      window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  } catch (e) {}

  // Datensparmodus: nichts. Langsame Verbindung (2g/3g laut Browser): warten und spaeter noch einmal schauen; Chrome schaetzt zu Beginn oft zu
  // schlecht, bis es Daten gesehen hat. ?vorab=an erzwingt den Lauf (zum Pruefen, wo der Browser immer "slow-2g" meldet).
  var erzwungen = /[?&]vorab=an\b/.test(location.search);
  function sparen() { var c = navigator.connection || {}; return !erzwungen && !!c.saveData; }
  function schwach() { var c = navigator.connection || {}; return !erzwungen && /^(slow-2g|2g|3g)$/.test(c.effectiveType || ""); }
  if (sparen() || window.ZFOHNEVORAB) return;

  var STEMPEL = Z && Z.quelle ? (Z.quelle.split("#")[0].split("?")[1] || "") : "";
  function adr(f) { var u = new URL(f, document.baseURI).href; return STEMPEL ? u + "?" + STEMPEL : u; }   // wie in echt.js
  var grob = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || (navigator.deviceMemory && navigator.deviceMemory <= 4);
  var NETZ_OBEN = grob ? 90e6 : 320e6;                                   // Netze im Rechner-Worker: zusammen rund 134 MB, davon sarti_dodecic 72 MB
  var SCHWER = { sarti_dodecic: 1 };                                     // am Telefon nur, wenn es ein Nachbar ist (das tut zf.js ohnehin)

  var cur = Math.max(0, ids.indexOf(decodeURIComponent((location.hash || "").slice(1))));
  var stand = 0, ruhe = 0, fertigAb = 0, laufen = 0, ende = false;
  var erledigt = {}, queue = [];

  function abstand(id) { var d = Math.abs(ids.indexOf(id) - cur); return Math.min(d, n - d) * 2 + (((ids.indexOf(id) - cur + n) % n) > n / 2 ? 1 : 0); }   // 0, +1, -1, +2, -2 ...
  function aufgaben() {
    var t = [];
    ids.forEach(function (id) { t.push({ s: 1, id: id, url: A.drucke + id + ".webp" }); });
    if (Z && Z.quelle) {
      t.push({ s: 2, id: null, url: Z.quelle }, { s: 2, id: null, url: adr("echt/kern.js") });
      ids.forEach(function (id) { [".js", "_papier.webp", "_tinte.webp", "_proben.webp"].forEach(function (e) { t.push({ s: 3, id: id, url: adr("echt/" + id + e) }); }); });
    }
    ids.forEach(function (id) { t.push({ s: 4, id: id, url: A.drucke + "blatt/" + id + ".webp" }); });
    ids.forEach(function (id) { (A.papier && A.papier[id] || []).forEach(function (x) { t.push({ s: 5, id: id, url: "papier/" + id + "_" + x + ".webp" }); }); });
    return t.filter(function (a) { return !erledigt[a.url]; });
  }
  function sortiere() {                                                  // Stufe zuerst, dann vom gezeigten Werk nach aussen
    var vorn = function (a) { return a.s === 2 || (a.s <= 3 && a.id === ids[cur]) ? 0 : 1; };   // zuerst alles, was das gezeigte Blatt zum Drehen braucht: sein Foto, echt.js, Kern, seine Daten
    queue.sort(function (a, b) { return vorn(a) - vorn(b) || a.s - b.s || (a.id ? abstand(a.id) : -1) - (b.id ? abstand(b.id) : -1); });
  }

  // ---------------------------------------------------------------- Abrufe
  function holen(a, fertig) {
    var ok = function () { erledigt[a.url] = 1; fertig(); };
    try {
      fetch(a.url, { priority: "low" }).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(ok, ok);   // gelesen und verworfen: nur der Cache behaelt es
    } catch (e) { ok(); }
  }
  function tick() {
    if (ende) return;
    var warte = ruhe - performance.now();
    if (warte > 0) return setTimeout(tick, warte + 20);
    if (sparen()) { ende = true; return; }
    if (schwach()) return void setTimeout(tick, 5000);
    while (laufen < 2 && queue.length) {
      var a = queue.shift();
      if (erledigt[a.url]) continue;
      laufen++;
      holen(a, function () { laufen--; if (a.s === 2 && a.url === Z.quelle) echtStarten(); tick(); });
    }
    if (!queue.length && !laufen) ende = true;
  }
  function gleich(f) { if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 300); }

  // ---------------------------------------------------------------- echt.js frueh starten und das gezeigte Blatt vorbereiten
  var echtDa = false;
  function echtStarten() {
    if (!Z || echtDa) return; echtDa = true;
    if (Z.lade) Z.lade(); vorlauf();                                      // ohne Pause: das gezeigte Blatt soll drehbereit sein, bevor jemand framed waehlt
  }
  var vorlaufZeit = 0;
  function vorlauf() {
    if (!Z || !echtDa) return;
    clearTimeout(vorlaufZeit);
    vorlaufZeit = setTimeout(function () { if (Z.an && Z.vorlauf) Z.vorlauf(ids[cur]); else if (!Z.an) vorlauf(); }, 60);   // erst wenn echt.js geladen ist
  }

  // ---------------------------------------------------------------- Netze aller Werke vorrechnen (eine Spur, immer nur ein Netz)
  var netzLauf = false;
  function netze() {
    if (netzLauf) return;
    var W = window.ZFWERKE; if (!W || !W.length || !W.netzBytes || W.netzBytes() < 0) return;     // ohne Worker rechnet zf.js selbst, nichts vorab
    netzLauf = true;
    var los = function () {
      if (sparen()) { netzLauf = false; return; }
      if (schwach()) return void setTimeout(los, 5000);
      if (performance.now() < ruhe) return void setTimeout(los, ruhe - performance.now() + 20);
      var rest = W.filter(function (w) { return !erledigt["netz:" + w.name] && !(grob && SCHWER[w.name] && abstand(w.name) > 2); });
      rest.sort(function (a, b) { return abstand(a.name) - abstand(b.name); });
      if (!rest.length || W.netzBytes() > NETZ_OBEN) { netzLauf = false; return; }
      var w = rest[0], t0 = performance.now();
      erledigt["netz:" + w.name] = 1;
      if (w.netzDa()) return void setTimeout(los, 0);
      w.vorab();
      (function warte() { if (w.netzDa() || performance.now() - t0 > 60000) setTimeout(los, 250); else setTimeout(warte, 120); })();
    };
    los();
  }

  // ---------------------------------------------------------------- Takt: von zf.js bei jedem Wechsel des Werks gemeldet
  function beruehrt() { ruhe = performance.now() + 700; }
  ["pointerdown", "keydown", "wheel"].forEach(function (e) { window.addEventListener(e, beruehrt, { passive: true, capture: true }); });
  window.ZFVORAB = {
    werk: function (name) {
      var k = ids.indexOf(name); if (k < 0 || k === cur) return;
      cur = k; ruhe = performance.now() + 300; sortiere(); vorlauf();
      if (ende && queue.length) { ende = false; tick(); }
    },
    zustand: function () { return { offen: queue.length, laufen: laufen, ende: ende, erledigt: Object.keys(erledigt).length }; }
  };

  function start() {
    queue = aufgaben(); sortiere();
    var W = window.ZFWERKE || [], w = null;
    W.forEach(function (x) { if (x.name === ids[cur]) w = x; });
    var los = function () { tick(); setTimeout(netze, 2500); };
    (function warte() { if (!w || !w.fertig || w.fertig()) setTimeout(los, 60); else setTimeout(warte, 50); })();   // gleich nach dem ersten Bild
  }
  if (document.readyState !== "loading") start(); else document.addEventListener("DOMContentLoaded", start);
})();
