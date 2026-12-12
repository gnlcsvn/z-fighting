/* Rechner-Worker fuer zf.js (seit 2026-12-12): Netze und Bilder ausserhalb des Hauptablaufs, damit die Seite beim Wechsel zu
   einer grossen Flaeche (sarti_dodecic: rund 275 000 Dreiecke je Koerper) und beim Drehen nicht stockt.
   Laedt dieselben Dateien wie die Seite (flaechen.js, netze.js, zf.js; dieselbe Rechnung, also dieselben Zahlen) mit
   demselben ?v=-Stempel. zf.js startet zwei davon:
   - "bild": rechnet Bilder (Auftrag "bild") und haelt die Netze der zuletzt gezeigten Werke, hoechstens OBEN Bytes; das
     zuletzt gebrauchte Netz bleibt immer. Netze, die es abgibt, meldet es ("weg").
   - "bau": rechnet nur Netze im Voraus (Auftrag "bau") und gibt sie ab; zf.js reicht sie an "bild" weiter ("netz").
   Faellt etwas aus, meldet der Worker "fehler" und zf.js rechnet wieder im Hauptablauf.
   Seit 2026-12-12 (Netz) steht diese Datei auch als <script> in den Seiten: dort tut sie nichts, der Browser holt sie nur
   gleich mit den anderen Skripten, und der Worker findet sie dann im Cache (sonst kostet sie vor dem ersten Bild eine
   Runde uebers Netz, mit Slow 4G rund 0.6 s). */
if (typeof importScripts === "function") self.window = self;           // flaechen.js und netze.js haengen sich an window
(function () {
  "use strict";
  if (typeof importScripts !== "function") return;                     // auf der Seite geladen: nichts tun
  var stempel = self.location.search || "";
  importScripts("flaechen.js" + stempel, "netze.js" + stempel, "zf.js" + stempel);
  var K = self.ZFKERN, nach = {}, NETZE = new Map(), OBEN = 480e6;
  (self.KANDIDATEN || []).forEach(function (k) { nach[k.id] = k; });
  function schl(a) { return a.id + "|" + a.quelle + "|" + a.fein; }
  function form(a) { return a.quelle === "k" ? { kandidat: nach[a.id] } : K.FORMEN[a.id]; }
  function baue(a) {                                                   // wie lokal() in zf.js
    var f = form(a), M = { O: K.netz(f, false, a.fein), K0: K.netz(f, true, a.fein), K: null, NORM: [null, null], kipp: null, hub: null };
    M.NORM[0] = K.normalen(M.O);
    return M;
  }
  function kopie(M, kipp, hub) {
    if (M.kipp === kipp && M.hub === hub && M.K) return;
    M.K = K.kopie(M.K0, kipp, hub); M.NORM[1] = K.normalen(M.K); M.kipp = kipp; M.hub = hub;
  }
  function bytes(M) { return M.O.byteLength + M.K0.byteLength + (M.K ? M.K.byteLength : 0) + M.NORM[0].byteLength + (M.NORM[1] ? M.NORM[1].byteLength : 0); }
  function merke(key, M) {                                             // zuletzt gebraucht ans Ende; vorne wird abgegeben
    NETZE.delete(key); NETZE.set(key, M);
    var summe = 0; NETZE.forEach(function (x) { summe += bytes(x); });
    var weg = [];
    NETZE.forEach(function (x, k) { if (summe > OBEN && k !== key) { summe -= bytes(x); weg.push(k); } });
    weg.forEach(function (k) { NETZE.delete(k); self.postMessage({ art: "weg", key: k }); });
  }
  self.onmessage = function (ev) {
    var m = ev.data, M, a;
    try {
      if (m.art === "oben") OBEN = m.bytes;
      else if (m.art === "bau") {
        a = m.wie; M = baue(a); kopie(M, a.kipp, a.hub);
        self.postMessage({ art: "netz", key: m.key, M: M }, [M.O.buffer, M.K0.buffer, M.K.buffer, M.NORM[0].buffer, M.NORM[1].buffer]);
      } else if (m.art === "netz") merke(m.key, m.M);
      else if (m.art === "bild") {
        a = m.a; var key = schl(a);
        M = NETZE.get(key) || baue(a);
        kopie(M, a.kipp, a.hub); merke(key, M);
        var e = K.ergebnis(M, a);
        self.postMessage({ art: "bild", nr: m.nr, key: key, e: e }, e.rgba ? [e.rgba.buffer] : e.team ? [e.team.buffer] : []);
      }
    } catch (x) { self.postMessage({ art: "fehler", nr: m.nr, text: String((x && x.message) || x) }); }
  };
  self.postMessage({ art: "bereit" });
})();
