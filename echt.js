/* z-fighting: das echte Blatt drehen (Ansicht framed). Uebernommen aus der Demo zfighting/demo_echt (Stand 2026-12-14), ohne Zoom,
   ohne die Schalter photo | model | old und turn | move, ohne die gemalte Fassung "old".
   Geladen wird es nur, wenn die Seite window.ZFECHT setzt (zurzeit nur echt_test.html), und erst, wenn framed gewaehlt ist (zf.js).
   - In der geplotteten Lage zeichnet zf.js wie bisher das Foto (drucke/<id>.webp); dieses Modul zeichnet nur, solange gedreht ist
     oder das Bild zwischen Modell und Foto ueberblendet.
   - Gedreht: Kern der Demo (echt/kern.js, Striche wie die Plotdateien, Passung A aufs Foto) im Rechenhelfer (Worker aus einem Blob,
     ohne Worker im Hauptablauf). Gemalt wird auf das Foto der Website: im Ausschnitt um das Motiv das leere Papier (echt/<id>_papier.webp),
     darauf die Striche, die noch genau wie geplottet liegen, aus der Tintenlage (echt/<id>_tinte.webp), alle anderen aus fotografierten
     Strichproben (echt/<id>_proben.webp, WebGL, ohne WebGL Canvas), dazu der Hof der Tinte.
   - Ziehen dreht (mit Schwung), Pfeiltasten drehen, Tippen ins Fenster oeffnet das grosse Blatt (druck.js), dort dreht Ziehen ebenfalls.
     Solange gedreht ist, wird die Zeile "plotted" unter der Quelle zum Knopf "turned · back to the print" (Rueckfahrt), im grossen
     Blatt steht derselbe Knopf neben den Links. reset in den Reglern faehrt ebenfalls zurueck. Wechsel der Ansicht oder des Werks:
     wieder die geplottete Lage.
   - Laden: zuerst das Foto (zf.js), dann Daten und Netz des gezeigten Blatts, im Leerlauf die der Nachbarn. Behalten werden hoechstens drei.
   Daten: echt/baue_echt.py. Messanzeige: Adresse mit ?mess. Pruefhilfen: window.ZFECHT.pruef. */
(function () {
  "use strict";
  var Z = window.ZFECHT; if (!Z || Z.an) return;
  var A = window.AUSWAHL || {}, PI = Math.PI, K = {};
  (window.KANDIDATEN || []).forEach(function (k) { K[k.id] = k; });
  var BILD = { x: 3.0, y: 4 + 4 / 15, b: 204, h: 4327 / 15 };       // Lage des Masters (und von drucke/blatt) auf dem Blatt in mm
  var FEN = { x: 10, y: 53.5, s: 190 };                                // Fenster des Passepartouts auf dem Blatt (= drucke/<id>.webp)
  var RAHMEN = { aussen: 330, wand: 18 };                              // wie zf.js (Wand 18 mm um den Rahmen)
  var RUHE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SELBST = (document.currentScript && document.currentScript.src) || "", STEMPEL = (SELBST.split("#")[0].split("?")[1] || "");
  function adr(f) { var u = new URL(f, document.baseURI).href; return STEMPEL ? u + "?" + STEMPEL : u; }
  var ids = A.ids || [];

  // ---------------------------------------------------------------- Zustand (eines fuer die ganze Seite: es ist immer nur ein Werk sichtbar)
  var OPT = {};                                                          // nur fuer Pruefungen: ohneStreifen, ohneProben
  var st = { id: null, rahmen: false, az: 0, el: 0, misch: 1, ziel: 1, vx: 0, vy: 0 }, heim = null, schmutz = false, lager = {};
  var gross = null;                                                     // offenes grosses Blatt: { cv, ctx, bild }
  var gedeckt = false, deckUhr = 0, zug = null, MESSE = { an: false };
  var EIN = null;                                                       // ZFECHT.einzeln: ein Blatt auf eigener Leinwand (About-Seite), siehe unten

  // ---------------------------------------------------------------- Daten eines Blatts
  var wartend = {};
  window.ZFECHTDATEN = function (d) { var f = wartend[d.id]; delete wartend[d.id]; if (f) f(d); };
  // Bild laden; gezeichnet wird ein ImageBitmap davon (ganz dekodiert). Gemessen: Ein <img> zeichnet Chrome je nach Vorgeschichte aus einer verkleinert
  // dekodierten Fassung (erst klein gezeichnet: Striche der Tintenlage blasser, Tinte im Mittel bis 0.5 % anders), danach aus der vollen; mit ImageBitmap
  // ist jedes Bild gleich. "da" erst, wenn es bereit ist, damit das erste Malen nicht darauf wartet.
  function bitmap(im, f) {
    if (!window.createImageBitmap) return f(im);
    createImageBitmap(im).then(f, function () { f(im); });
  }
  function lade(L, schl, src) {
    var im = new Image(); im.decoding = "async"; L[schl + "Img"] = im;
    im.onload = function () {
      if (im.onload === null) return;
      var weiter = function () { bitmap(im, function (b) { if (L[schl + "Img"] !== im) { if (b.close) b.close(); return; } L[schl] = b; L[schl + "Da"] = true; vorbereite(L); }); };
      if (im.decode) im.decode().then(weiter, weiter); else weiter();
    };
    im.onerror = function () { if (L[schl + "Img"] === im) L.fehler = true; };
    im.src = src; return im;
  }
  var BASIS = {};                                                       // Fotos der Website (Rahmen: drucke/<id>.webp, grosses Blatt: drucke/blatt/<id>.webp) als ImageBitmap
  function basis(im) {
    var k = im.src, b = BASIS[k];
    if (b) return b.bm || im;
    b = BASIS[k] = { bm: null }; bitmap(im, function (bm) { if (BASIS[k] === b) { b.bm = bm; } else if (bm.close) bm.close(); });
    return im;
  }
  function gibBasis(id) { Object.keys(BASIS).forEach(function (k) { if (k.indexOf("/" + id + ".webp") >= 0) { var b = BASIS[k]; delete BASIS[k]; if (b.bm && b.bm.close) b.bm.close(); } }); }
  function hole(id) {
    if (lager[id]) return lager[id];
    var L = lager[id] = { id: id, d: null, t0: performance.now() };
    var s = document.createElement("script"); s.async = true; s.src = adr("echt/" + id + ".js");
    wartend[id] = function (d) {
      L.d = d; L.lib = {};
      ["rot", "blau"].forEach(function (f) {
        var kl = {}, lang = [];
        d.proben[f].forEach(function (p) { var o = { n: p[0], x: p[1], y: p[2], w: p[3], o: p[4], c: p[5], l: p[6], d: p[7] || 0 }; (kl[o.n] = kl[o.n] || []).push(o); if (o.n >= 5) lang.push(o); });
        lang.sort(function (u, v) { return u.d - v.d; }); L.lib[f] = { kl: kl, lang: lang };
      });
      var sx = BILD.b / d.ganz[0], sy = BILD.h / d.ganz[1], k = d.kasten;   // Ausschnitt in mm auf dem Blatt
      L.P = { x: BILD.x + k[0] * sx, y: BILD.y + k[1] * sy, b: (k[2] - k[0]) * sx, h: (k[3] - k[1]) * sy };
      lade(L, "papier", adr("echt/" + id + "_papier.webp"));
      lade(L, "tl", adr("echt/" + id + "_tinte.webp"));
      lade(L, "atlas", adr("echt/" + id + "_proben.webp"));
      rechenhelferBlatt(L);
    };
    s.onerror = function () { L.fehler = true; };
    document.head.appendChild(s);
    return L;
  }
  function bilderDa(L) { return !!(L && L.d && L.papierDa && L.tlDa && L.atlasDa); }
  function fertig(L) { return !!(L && L.bereit); }                     // alles da und vorbereitet: ab jetzt dreht es
  function gib(L, schl) { var im = L[schl + "Img"], b = L[schl]; if (im) { im.onload = null; im.onerror = null; im.removeAttribute("src"); } if (b && b.close) b.close(); L[schl] = L[schl + "Img"] = null; L[schl + "Da"] = false; }
  function raeume() {                                                   // nur das gezeigte Blatt und seine Nachbarn behalten
    var behalte = {}, i = ids.indexOf(st.id), n = ids.length;
    if (i < 0) return; [0, 1, -1].forEach(function (k) { behalte[ids[(i + k + n) % n]] = true; });
    Object.keys(lager).forEach(function (id) {
      if (behalte[id]) return; var L = lager[id];
      GLP.vergiss(L); gib(L, "papier"); gib(L, "tl"); gib(L, "atlas"); gibBasis(id); if (AL === L) { AL = null; AIM = null; } delete wartend[id];
      delete lager[id];
    });
  }
  function nachbarn() {                                                 // im Leerlauf die Daten der Nachbarn holen
    if (EIN) return;                                                    // einzeln: nur dieses Blatt
    var i = ids.indexOf(st.id), n = ids.length; if (i < 0) return;
    var los = function () { if (!st.rahmen || ids[i] !== st.id) return; hole(ids[(i + 1) % n]); hole(ids[(i - 1 + n) % n]); };   // Nachbarn erst in framed: im Speicher haelt sonst nur das gezeigte Blatt
    if (window.requestIdleCallback) requestIdleCallback(los, { timeout: 1500 }); else setTimeout(los, 300);
  }
  function home(L) { return { az: L.d.az * PI / 180, el: L.d.el * PI / 180 }; }
  function netz(L) { if (!L.B) L.B = window.KERN.blatt(K[L.id], { az: L.d.az, el: L.d.el, copy_rotated: L.d.kr }); return L.B; }

  // ---------------------------------------------------------------- Rechenhelfer: KERN in einem Web Worker (Blob, laedt flaechen.js, netze.js, echt/kern.js).
  // Er haelt hoechstens drei Netze und rechnet die Striche je Blick; gemalt wird immer der neueste fertige Satz. Hoechstens eine Anfrage ist offen,
  // die neueste Ansicht gewinnt. Ohne Worker (oder bei Fehler) rechnet die Seite selbst.
  var RH = { w: null, ok: false, offen: false, fehler: null, blattOffen: false };
  function rechenhelfer() {
    if (RH.w || RH.fehler || Z.ohneWorker || !window.Worker) { if (!window.Worker) RH.fehler = "kein Worker"; return; }
    try {
      var urls = ["flaechen.js", "netze.js", "echt/kern.js"].map(function (f) { return JSON.stringify(adr(f)); }).join(",");
      var code = "self.window=self;importScripts(" + urls + ");var K={},B={},reihe=[];self.KANDIDATEN.forEach(function(k){K[k.id]=k;});" +
        "function netz(m){if(!B[m.nr]){B[m.nr]=self.KERN.blatt(K[m.id],m.ein);reihe.push(m.nr);if(reihe.length>3)delete B[reihe.shift()];}return B[m.nr];}" +
        "function F(a){return Float64Array.from(a);}" +
        "onmessage=function(e){var m=e.data,t=performance.now(),b=netz(m),t1=performance.now(),S=self.KERN.striche(b,m.az,m.el,m.ach),r=F(S.rot),u=F(S.blau);postMessage({typ:m.typ,nr:m.nr,ich:m.ich,az:m.az,el:m.el,rot:r,blau:u,ms:[t1-t,performance.now()-t1]},[r.buffer,u.buffer]);};" +
        "postMessage({typ:'da'});";
      var url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      RH.w = new Worker(url);
      RH.w.onmessage = function (e) {
        var m = e.data, L = null, i;
        if (m.typ === "da") { RH.ok = true; Object.keys(lager).forEach(function (id) { rechenhelferBlatt(lager[id]); }); return; }
        for (i in lager) if (lager[i].d && lager[i].d.nr === m.nr) L = lager[i];
        var S = { rot: m.rot, blau: m.blau, az: m.az, el: m.el, t: performance.now() };
        if (m.typ === "blatt") {
          if (L) { L.Sheim = S; if (!L.S) L.S = S; L.wB = true; L.netzMs = m.ms; vorbereite(L); }
          RH.blattOffen = false; Object.keys(lager).forEach(function (id) { rechenhelferBlatt(lager[id]); });
        } else {
          prot("antwort Netz " + m.ms[0].toFixed(0) + " Striche " + m.ms[1].toFixed(0), 3);
          var I0 = INST[m.ich]; if (I0) I0.offen = false; else RH.offen = false;
          RH.ms = m.ms[1]; if (RH.gefragt) RH.verzug = performance.now() - RH.gefragt;
          if (L && I0) { I0.S = S; if (I0 === EIN) { L.S = S; schmutz = true; } else I0.schmutz = true; lauf(); }
          else if (L) { L.S = S; schmutz = true; lauf(); }
          fordere();
        }
      };
      RH.w.onerror = function (e) { RH.fehler = String(e.message || e); RH.ok = false; RH.w = null; Object.keys(lager).forEach(function (id) { vorbereite(lager[id]); }); schmutz = true; lauf(); if (e.preventDefault) e.preventDefault(); };
    } catch (e) { RH.fehler = String(e); RH.ok = false; RH.w = null; }
  }
  function rechenhelferBlatt(L) {                                       // Netz im Helfer anlegen, Striche der geplotteten Lage holen (das gezeigte Blatt zuerst)
    if (!RH.ok || !L.d || L.wGefragt || RH.blattOffen) return;
    var cur = lager[st.id]; if (cur && cur !== L && cur.d && !cur.wGefragt) L = cur;
    var h = home(L); L.wGefragt = true; RH.blattOffen = true;
    RH.w.postMessage({ typ: "blatt", nr: L.d.nr, id: L.id, ein: { az: L.d.az, el: L.d.el, copy_rotated: L.d.kr }, az: h.az, el: h.el });
  }
  function fordere() {                                                   // neue Striche anfragen, wenn sich der Blick geaendert hat
    var L = lager[st.id];
    var O = EIN || RH;                                                   // einzeln: jede Leinwand hat ihre eigene Anfrage
    if (!RH.ok || O.offen || !L || !L.wB || (st.misch >= 1 && st.ziel !== 0)) return;
    if (L.S && L.S.az === st.az && L.S.el === st.el) return;
    O.offen = true; RH.gefragt = performance.now();
    RH.w.postMessage({ typ: "striche", nr: L.d.nr, id: L.id, ein: { az: L.d.az, el: L.d.el, copy_rotated: L.d.kr }, az: st.az, el: st.el, ich: EIN ? EIN.nr : -1, ach: EIN ? EIN.ach : null });
    prot("anfrage", 3);
  }
  function helferAn() { return RH.ok && !Z.ohneWorker; }

  // Vorbereiten im Leerlauf, sobald Bilder und Striche der geplotteten Lage da sind: Nachbarschaften (eigeneMenge) und einmal unsichtbar ein Modellbild
  // mit allen Strichen aus Proben (Sammelbild auf die Grafikkarte, Uebersetzung des Codes). Sonst stockt das erste gedrehte Bild.
  function vorbereite(L) {
    if (L.bereitet || !bilderDa(L) || (!L.Sheim && helferAn() && !RH.fehler) || L.id !== st.id || !(st.rahmen || st.vorab)) return;   // st.vorab: vorab.js laesst das gezeigte Blatt schon vor framed vorbereiten
    if (!L.Sheim && !helferAn() && !RH.fehler && RH.w) return;          // Helfer laeuft an: auf ihn warten
    L.bereitet = true;
    var los = function () {
      if (lager[L.id] !== L) return;
      var t0 = performance.now(); eigeneMenge(L); var t1 = performance.now();
      setTimeout(function () {
        if (lager[L.id] !== L || L.id !== st.id) { L.bereitet = false; return; }
        var lg = strichlage(L, helferAn() ? L.Sheim : null), c = document.createElement("canvas"), k = c.getContext("2d"), m = st.misch, R, i;
        ["rot", "blau"].forEach(function (f) { R = lg[f].roh; for (i = 6; i < R.length; i += 7) R[i] = 0; lg[f].eigen = 0; });
        var w = Math.max(300, rahmenBreite()); c.width = w; c.height = w; st.misch = 0;
        var q = w / (RAHMEN.aussen + 2 * RAHMEN.wand), f0 = RAHMEN.wand + (RAHMEN.aussen - FEN.s) / 2;
        try { maleBlatt(k, L, q, (f0 - FEN.x) * q, (f0 - FEN.y) * q, lg, { im: L.papier, x: L.P.x, y: L.P.y, b: L.P.b, h: L.P.h }); k.getImageData(0, 0, 1, 1); } finally { st.misch = m; }
        L.vorZeit = [+(t1 - t0).toFixed(1), +(performance.now() - t1).toFixed(1)];
        L.bereit = true; L.t1 = performance.now(); if (L.id === st.id) { zeigeStand(); nachbarn(); einzelnBereit(L); }
        alleSchmutz(); lauf();
      }, 30);
    };
    if (window.requestIdleCallback) requestIdleCallback(los, { timeout: 120 }); else setTimeout(los, 30);
  }

  // ---------------------------------------------------------------- eigene Striche (wie die Demo): In der geplotteten Lage hat jeder Strich im Foto seine Tinte.
  // Ein Strich bleibt "eigen" (seine Tinte kommt aus der Tintenlage), wenn er und alle seine Nachbarn aus der geplotteten Lage noch genau so da sind.
  var HK = [0, 0];
  function schluessel(a, b, c, d) {                                      // zwei 32-Bit-Hashes der Endpunkte (auf 0.01 mm, ohne Ruecksicht auf die Reihenfolge)
    var p = Math.round(a * 100), q = Math.round(b * 100), r = Math.round(c * 100), s = Math.round(d * 100), t, h1 = 0x1234567, h2 = 0x7654321;
    if (p > r || (p === r && q > s)) { t = p; p = r; r = t; t = q; q = s; s = t; }
    h1 = Math.imul(h1 ^ p, 0x9E3779B1); h1 ^= h1 >>> 15; h1 = Math.imul(h1 ^ q, 0x85EBCA6B); h1 ^= h1 >>> 13; h1 = Math.imul(h1 ^ r, 0xC2B2AE35); h1 ^= h1 >>> 16; h1 = Math.imul(h1 ^ s, 0x27D4EB2F); h1 ^= h1 >>> 15;
    h2 = Math.imul(h2 ^ s, 0x165667B1); h2 ^= h2 >>> 14; h2 = Math.imul(h2 ^ r, 0xD3A2646C); h2 ^= h2 >>> 12; h2 = Math.imul(h2 ^ q, 0xFD7046C5); h2 ^= h2 >>> 15; h2 = Math.imul(h2 ^ p, 0xB55A4F09); h2 ^= h2 >>> 13;
    HK[0] = h1; HK[1] = h2;
  }
  var RQ = 0.5, RA = 0.355, CK = 0.355, CQ = 0.5, STAMP = 0, ZUEGE = 6;  // Reichweite der Tintenlage eines Strichs quer / laengs; Nachbar = Reichweiten schneiden sich
  function eigeneMenge(L) {
    if (L.eigen) return L.eigen;
    var h = home(L), S = L.Sheim || window.KERN.striche(netz(L), h.az, h.el), E = {}, off = 0;
    ["rot", "blau"].forEach(function (f) {
      var s = S[f], A = L.d.A[f], n = s.length / 4, gr = 1, i, j, m, tab, h1, h2, r = new Float32Array(4 * n), x0, y0, x1, y1;
      while (gr < 2 * n + 8) gr <<= 1; tab = { k1: new Int32Array(gr), k2: new Int32Array(gr), id: new Int32Array(gr).fill(-1), mask: gr - 1 };
      for (i = 0, j = 0; i < s.length; i += 4, j++) {
        schluessel(s[i], s[i + 1], s[i + 2], s[i + 3]); h1 = HK[0]; h2 = HK[1]; m = h1 & tab.mask; while (tab.id[m] >= 0) m = (m + 1) & tab.mask; tab.k1[m] = h1; tab.k2[m] = h2; tab.id[m] = j;
        x0 = A[0][0] * s[i] + A[0][1] * s[i + 1] + A[0][2]; y0 = A[1][0] * s[i] + A[1][1] * s[i + 1] + A[1][2]; x1 = A[0][0] * s[i + 2] + A[0][1] * s[i + 3] + A[0][2]; y1 = A[1][0] * s[i + 2] + A[1][1] * s[i + 3] + A[1][2];
        r[4 * j] = Math.min(x0, x1); r[4 * j + 1] = Math.min(y0, y1); r[4 * j + 2] = Math.max(x0, x1); r[4 * j + 3] = Math.max(y0, y1);
      }
      E[f] = { tab: tab, r: r, n: n, off: off, stamp: new Int32Array(n) }; off += n;
    });
    var N = off, SU = new Float32Array(4 * N), BO = new Float32Array(4 * N), i, j, k, cx, cy, buckets = {}, lst, key, nb = [], offs = new Int32Array(N + 1), seen = new Int32Array(N).fill(-1), r, o;
    ["rot", "blau"].forEach(function (f) {
      var Ef = E[f], horiz = f === "blau", a1 = horiz ? RA : RQ, a2 = horiz ? RQ : RA, b1 = horiz ? CK : CQ, b2 = horiz ? CQ : CK;
      for (i = 0; i < Ef.n; i++) {
        o = 4 * (Ef.off + i); r = Ef.r;
        SU[o] = r[4 * i] - a1; SU[o + 1] = r[4 * i + 1] - a2; SU[o + 2] = r[4 * i + 2] + a1; SU[o + 3] = r[4 * i + 3] + a2;
        BO[o] = r[4 * i] - b1; BO[o + 1] = r[4 * i + 1] - b2; BO[o + 2] = r[4 * i + 2] + b1; BO[o + 3] = r[4 * i + 3] + b2;
      }
    });
    for (i = 0; i < N; i++) for (cx = Math.floor(BO[4 * i]); cx <= Math.floor(BO[4 * i + 2]); cx++) for (cy = Math.floor(BO[4 * i + 1]); cy <= Math.floor(BO[4 * i + 3]); cy++) { key = cx * 4096 + cy; (buckets[key] = buckets[key] || []).push(i); }
    for (i = 0; i < N; i++) {
      offs[i] = nb.length;
      for (cx = Math.floor(SU[4 * i]); cx <= Math.floor(SU[4 * i + 2]); cx++) for (cy = Math.floor(SU[4 * i + 1]); cy <= Math.floor(SU[4 * i + 3]); cy++) {
        lst = buckets[cx * 4096 + cy]; if (!lst) continue;
        for (k = 0; k < lst.length; k++) { j = lst[k]; if (j === i || seen[j] === i) continue; seen[j] = i;
          if (BO[4 * j] < SU[4 * i + 2] && BO[4 * j + 2] > SU[4 * i] && BO[4 * j + 1] < SU[4 * i + 3] && BO[4 * j + 3] > SU[4 * i + 1]) nb.push(j); }
      }
    }
    offs[N] = nb.length; E.nb = Int32Array.from(nb); E.offs = offs; E.N = N; E.e1 = new Uint8Array(N); E.pres = new Uint8Array(N);
    return L.eigen = E;
  }
  function finde(Ef, h1, h2) { var t = Ef.tab, m = h1 & t.mask, id; while ((id = t.id[m]) >= 0) { if (t.k1[m] === h1 && t.k2[m] === h2) return id; m = (m + 1) & t.mask; } return -1; }
  function bereinige(aus, EM) {
    var N = EM.N, pres = EM.pres, e1 = EM.e1, nb = EM.nb, offs = EM.offs, i, k, ok, rund, geaendert;
    ["rot", "blau"].forEach(function (f) { var E = EM[f], j; for (j = 0; j < E.n; j++) pres[E.off + j] = E.stamp[j] === STAMP ? 1 : 0; });
    for (i = 0; i < N; i++) { ok = pres[i]; for (k = offs[i]; ok && k < offs[i + 1]; k++) ok = pres[nb[k]]; e1[i] = ok; }
    for (rund = 0, geaendert = true; geaendert && rund < ZUEGE; rund++) {
      geaendert = false;
      for (i = 0; i < N; i++) if (e1[i]) { ok = 1; for (k = offs[i]; ok && k < offs[i + 1]; k++) ok = e1[nb[k]]; if (!ok) { e1[i] = 0; geaendert = true; } }
    }
    ["rot", "blau"].forEach(function (f) {
      var G = aus[f], R = G.roh, idx = G.ids, E = EM[f], n = 0, j;
      for (j = 0; j < idx.length; j++) { R[7 * j + 6] = idx[j] >= 0 && e1[E.off + idx[j]] ? 1 : 0; n += R[7 * j + 6]; }
      G.eigen = n;
    });
  }
  function hash(a, b) { var h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  // Striche fuer einen Blick in Blattkoordinaten (Passung A), in Fahrtrichtung: Ansatz, Absetzpunkt, Laengenklasse, Zufallszahl, eigen.
  // S = fertige Striche aus dem Rechenhelfer (mit S.az, S.el), sonst wird hier gerechnet (st.az, st.el).
  function strichlage(L, S, az, el) {
    var tk = MESSE.an ? performance.now() : 0, aus = {}, EM;
    if (S) { az = S.az; el = S.el; } else { if (az == null) { az = st.az; el = st.el; } S = window.KERN.striche(netz(L), az, el, EIN && EIN.ach); }
    if (MESSE.an) MESSE.kern = performance.now() - tk;
    EM = eigeneMenge(L); STAMP++;
    ["rot", "blau"].forEach(function (f) {
      var A = L.d.A[f], em = EM[f], s = S[f], id0, n4 = s.length / 4, idx = new Int32Array(n4), roh = new Float64Array(7 * n4), i, j, sv, nEigen = 0;
      var A00 = A[0][0], A01 = A[0][1], A02 = A[0][2], A10 = A[1][0], A11 = A[1][1], A12 = A[1][2];
      for (i = 0, j = 0; i < s.length; i += 4, j += 7) {
        sv = hash(Math.round(s[i + 2] * 9.1), Math.round(s[i + 3] * 9.1)) < 0.5;   // Fahrtrichtung: gedreht gibt es keine Wahrheit (wie die Demo)
        var n0 = A00 * s[i] + A01 * s[i + 1] + A02, m0 = A10 * s[i] + A11 * s[i + 1] + A12, n1 = A00 * s[i + 2] + A01 * s[i + 3] + A02, m1 = A10 * s[i + 2] + A11 * s[i + 3] + A12;
        var kl = Math.max(1, Math.round((Math.hypot(s[i + 2] - s[i], s[i + 3] - s[i + 1]) + 0.6) / 1.05)), hz = Math.floor(hash(Math.round(s[i] * 11.3) + (f === "rot" ? 501 : 0), Math.round(s[i + 1] * 11.3)) * 65536);
        schluessel(s[i], s[i + 1], s[i + 2], s[i + 3]); id0 = finde(em, HK[0], HK[1]); var eg = id0 >= 0 ? 1 : 0; nEigen += eg; idx[i / 4] = id0; if (eg) em.stamp[id0] = STAMP;
        if (!sv) { roh[j] = n1; roh[j + 1] = m1; roh[j + 2] = n0; roh[j + 3] = m0; } else { roh[j] = n0; roh[j + 1] = m0; roh[j + 2] = n1; roh[j + 3] = m1; }
        roh[j + 4] = kl; roh[j + 5] = hz; roh[j + 6] = eg;
      }
      aus[f] = { roh: roh, eigen: nEigen, alle: n4, ids: idx };
    });
    bereinige(aus, EM);
    aus.az = az; aus.el = el;
    return aus;
  }
  function lageFuer(L) {                                                 // Strichlage fuer das Bild: vom Rechenhelfer (neuester Satz, zwischengespeichert) oder selbst gerechnet
    if (!helferAn()) { if (L.lage && L.lage.az === st.az && L.lage.el === st.el && !L.lage.S) { if (MESSE.an) MESSE.kern = 0; return L.lage; } return (L.lage = strichlage(L)); }
    var S = L.S; if (!S) return null;
    if (L.lage && L.lage.S === S) { if (MESSE.an) MESSE.kern = 0; return L.lage; }
    var lg = strichlage(L, S); lg.S = S; L.lage = lg; return lg;
  }

  // ---------------------------------------------------------------- Proben (wie die Demo): jede Probe ein Rechteck aus dem Sammelbild, multipliziert aufs Papier.
  var HOF = { staerke: 0.05 }, HQ = 8, klein = [], AIM = null, AL = null, CODE = 0, AW = 0, AH = 0, SA = 0, CAND = [];
  function atlasKopien(L) {                                              // Sammelbild in vier Lagen (0, 180, 90, 270 Grad) fuer den Canvas-Weg
    if (AL === L) return;
    var b = L.atlas, W = b.width, Hh = b.height, c = [b], t = [null, [-1, 0, 0, -1, W, Hh], [0, 1, -1, 0, Hh, 0], [0, -1, 1, 0, 0, W]], i, k, g;
    for (i = 1; i < 4; i++) {
      k = document.createElement("canvas"); k.width = i === 1 ? W : Hh; k.height = i === 1 ? Hh : W; g = k.getContext("2d");
      g.setTransform(t[i][0], t[i][1], t[i][2], t[i][3], t[i][4], t[i][5]); g.imageSmoothingEnabled = false; g.drawImage(b, 0, 0); c.push(k);
    }
    AL = L; AIM = c; AW = W; AH = Hh;
  }
  var GQ = { globalAlpha: 1 };
  function stueck(ctx, sx, sy, srcx, srcy, srcw, du, duw, dv, dvh) {     // Quellrechteck im Sammelbild -> Zielrechteck in Strichkoordinaten (u entlang, v quer)
    if (ctx === GQ) { GLP.viereck(CODE, sx, sy, srcx, srcy, srcw, du, duw, dv, dvh, GQ.globalAlpha); return; }
    var im = AIM[CODE];
    if (CODE === 0) ctx.drawImage(im, srcx, srcy, srcw, 16, sx + du, sy + dv, duw, dvh);
    else if (CODE === 1) ctx.drawImage(im, AW - srcx - srcw, AH - srcy - 16, srcw, 16, sx - du - duw, sy - dv - dvh, duw, dvh);
    else if (CODE === 2) ctx.drawImage(im, AH - srcy - 16, srcx, 16, srcw, sx - dv - dvh, sy + du, dvh, duw);
    else ctx.drawImage(im, srcy, AW - srcx - srcw, 16, srcw, sx + dv, sy - du - duw, dvh, duw);
  }
  function kante(u) { return Math.round(SA + u) - SA; }
  function naht(ctx, sx, sy, p, srcx0, u0, u1, rein, raus, k, Hk, uQuelle) {
    var m0 = u0 + rein, m1 = u1 - raus, i, w, bild = 1 / k, y0 = -p.c * k, sw = rein >= 4 || raus >= 4 ? 2 : 1;
    if (rein > 0 || raus > 0) {
      for (i = 0; i < rein; i += sw) { w = Math.min(sw, rein - i); ctx.globalAlpha = (i + w / 2) / rein; stueck(ctx, sx, sy, srcx0 + (u0 + i - uQuelle) * bild, p.y, w * bild, u0 + i, w, y0, Hk); }
      for (i = 0; i < raus; i += sw) { w = Math.min(sw, raus - i); ctx.globalAlpha = 1 - (i + w / 2) / raus; stueck(ctx, sx, sy, srcx0 + (m1 + i - uQuelle) * bild, p.y, w * bild, m1 + i, w, y0, Hk); }
      ctx.globalAlpha = 1;
    }
    if (m1 > m0) stueck(ctx, sx, sy, srcx0 + (m0 - uQuelle) * bild, p.y, (m1 - m0) * bild, m0, m1 - m0, y0, Hk);
  }
  // WebGL fuer die Proben: dieselbe Rechnung wie maleProben, alle Vierecke in wenigen Zeichenaufrufen, multipliziert ueber die Mischfunktion.
  var GLP = (function () {
    var cv = document.createElement("canvas"), gl = null, prog = null, vb = null, ib = null, P = {}, daten = new Float32Array(9 * 4 * 4096), nq = 0, tx = null, txL = null, TW = 1, TH = 1, fehler = null, txMip = -1;
    var VS = "attribute vec2 p; attribute vec2 t; attribute float a; attribute vec4 r; uniform vec2 g; uniform vec2 tg; varying highp vec2 vt; varying highp vec4 vr; varying float va;" +
      "void main(){ gl_Position = vec4(p.x / g.x * 2.0 - 1.0, 1.0 - p.y / g.y * 2.0, 0.0, 1.0); vt = t / tg; vr = (r + vec4(0.5, 0.5, -0.5, -0.5)) / vec4(tg, tg); va = a; }";
    var FS = "precision highp float; uniform sampler2D s; uniform float kl; varying highp vec2 vt; varying highp vec4 vr; varying float va;" +
      "void main(){ vec2 u = kl > 0.5 ? clamp(vt, vr.xy, vr.zw) : vt; float m = step(1.5, va), al = va - 2.0 * m; vec3 c = texture2D(s, u, m > 0.5 ? -0.5 : -20.0).rgb; gl_FragColor = vec4(1.0 - al + al * c, 1.0); }";
    function shader(typ, q) { var h = gl.createShader(typ); gl.shaderSource(h, q); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; }
    function aufbau() {
      prog = gl.createProgram(); gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      ["p", "t", "a", "r"].forEach(function (n) { P[n] = gl.getAttribLocation(prog, n); }); ["g", "tg", "s", "kl"].forEach(function (n) { P[n] = gl.getUniformLocation(prog, n); });
      vb = gl.createBuffer(); ib = gl.createBuffer();
      var idx = new Uint16Array(6 * 16383), i; for (i = 0; i < 16383; i++) idx.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3], 6 * i);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      tx = null; txL = null;
    }
    function start() {
      if (gl || fehler) return !!gl;
      try {
        if (Z.ohneWebGL) { fehler = "abgeschaltet"; return false; }
        var o = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false };
        gl = cv.getContext("webgl", o) || cv.getContext("experimental-webgl", o);
        if (!gl) { fehler = "kein WebGL"; return false; }
        cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); tx = null; txL = null; alleSchmutz(); lauf(); });
        cv.addEventListener("webglcontextrestored", function () { try { aufbau(); } catch (e) { fehler = String(e); gl = null; } alleSchmutz(); lauf(); });
        aufbau(); return true;
      } catch (e) { fehler = String(e); gl = null; return false; }
    }
    function textur(L) {
      if (txL === L && tx) return true;
      if (tx) { gl.deleteTexture(tx); tx = null; txL = null; }
      var b = L.atlas; TW = 1; TH = 1; while (TW < b.width) TW *= 2; while (TH < b.height) TH *= 2;
      if (TW > gl.getParameter(gl.MAX_TEXTURE_SIZE) || TH > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return false;
      tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, b);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      txL = L; txMip = -1; return true;
    }
    // Wie Chrome im Canvas verkleinert (gemessen in der Demo): Lage 0 trilinear ueber Mipmaps mit Stufenverschiebung -0.5, Lagen 1 bis 3 bilinear.
    function filter(k) {
      var m = k < 0.999 ? 1 : 0; if (m === txMip) return; gl.bindTexture(gl.TEXTURE_2D, tx);
      if (m && !tx.mip) { gl.generateMipmap(gl.TEXTURE_2D); tx.mip = true; }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, m ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); txMip = m;
    }
    function viereck(code, sx, sy, srcx, srcy, srcw, du, duw, dv, dvh, a) {
      if (9 * 4 * (nq + 1) > daten.length) { var n2 = new Float32Array(daten.length * 2); n2.set(daten); daten = n2; }
      var o = 36 * nq, u0 = du, u1 = du + duw, v0 = dv, v1 = dv + dvh, t0 = srcx, t1 = srcx + srcw, w0 = srcy, w1 = srcy + 16, k, U, V, X, Y;
      for (k = 0; k < 4; k++) {
        U = k === 1 || k === 2 ? u1 : u0; V = k >= 2 ? v1 : v0;
        if (code === 0) { X = sx + U; Y = sy + V; } else if (code === 1) { X = sx - U; Y = sy - V; } else if (code === 2) { X = sx - V; Y = sy + U; } else { X = sx + V; Y = sy - U; }
        daten[o] = X; daten[o + 1] = Y; daten[o + 2] = k === 1 || k === 2 ? t1 : t0; daten[o + 3] = k >= 2 ? w1 : w0; daten[o + 4] = code === 0 ? a + 2 : a;
        daten[o + 5] = t0; daten[o + 6] = w0; daten[o + 7] = t1; daten[o + 8] = w1; o += 9;
      }
      nq++;
    }
    function male(L, q, ox, oy, lage, ohneEigen, tw, th) {                // Proben eines Blicks in ein weisses Feld tw x th; gibt die WebGL-Leinwand zurueck oder null
      if (!start() || gl.isContextLost() || !L.atlasDa || !textur(L)) return null;
      if (cv.width < tw || cv.height < th) { cv.width = Math.max(cv.width, tw); cv.height = Math.max(cv.height, th); }
      nq = 0; GQ.globalAlpha = 1; maleProben(GQ, L, q, ox, oy, lage, ohneEigen);
      gl.viewport(0, cv.height - th, tw, th); gl.disable(gl.BLEND); gl.clearColor(1, 1, 1, 1);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(0, cv.height - th, tw, th); gl.clear(gl.COLOR_BUFFER_BIT);
      if (nq) {
        gl.useProgram(prog); gl.uniform2f(P.g, tw, th); gl.uniform2f(P.tg, TW, TH); gl.uniform1i(P.s, 0); gl.uniform1f(P.kl, 0);
        gl.activeTexture(gl.TEXTURE0); filter(q / 15); gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO);
        gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, daten.subarray(0, 36 * nq), gl.STREAM_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
        ["p", "t", "a", "r"].forEach(function (n) { gl.enableVertexAttribArray(P[n]); });
        for (var b0 = 0; b0 < nq; b0 += 16383) {
          var m = Math.min(16383, nq - b0), off = b0 * 4 * 36;
          gl.vertexAttribPointer(P.p, 2, gl.FLOAT, false, 36, off); gl.vertexAttribPointer(P.t, 2, gl.FLOAT, false, 36, off + 8);
          gl.vertexAttribPointer(P.a, 1, gl.FLOAT, false, 36, off + 16); gl.vertexAttribPointer(P.r, 4, gl.FLOAT, false, 36, off + 20);
          gl.drawElements(gl.TRIANGLES, 6 * m, gl.UNSIGNED_SHORT, 0);
        }
        gl.disable(gl.BLEND);
      }
      gl.disable(gl.SCISSOR_TEST);
      return cv;
    }
    function vergiss(L) { if (gl && txL === L && tx) { gl.deleteTexture(tx); tx = null; txL = null; } }
    return { male: male, viereck: viereck, vergiss: vergiss, info: function () { return { gl: !!gl && !gl.isContextLost(), fehler: fehler }; }, gl: function () { return gl; } };
  })();
  function maleProben(ctx, L, q, ox, oy, lage, ohneEigen) {
    var k = q / 15, H = 16, eins = Math.abs(k - 1) < 1e-6, f, R, lib, i, j, sx, sy, ex, ey, n, hz, len, dx, dy, da, p, a, b, c, ua, ub, u0, u1, nl, LL, frei, t, v, Hk = H * k, ra, Wd, bd, dd, nc, cand = CAND, sh;
    if (ctx !== GQ) { atlasKopien(L); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; }
    for (f = 0; f < 2; f++) {
      R = lage[f ? "blau" : "rot"].roh; lib = L.lib[f ? "blau" : "rot"];
      for (i = 0; i < R.length; i += 7) {
        if (ohneEigen && R[i + 6]) continue;
        sx = ox + R[i] * q; sy = oy + R[i + 1] * q; ex = ox + R[i + 2] * q; ey = oy + R[i + 3] * q; n = R[i + 4]; hz = R[i + 5];
        len = Math.hypot(ex - sx, ey - sy) || 1;
        if (f) { dx = ex >= sx ? 1 : -1; dy = 0; CODE = dx > 0 ? 0 : 1; } else { dx = 0; dy = ey >= sy ? 1 : -1; CODE = dy > 0 ? 2 : 3; }
        da = lib.kl[n]; p = null;
        if (da) {
          bd = 1e9; for (j = 0; j < da.length; j++) { dd = Math.abs(da[j].l * k - len); if (dd < bd) bd = dd; }
          if (bd > 0.09 * q && lib.lang.length) da = null;
          else { nc = 0; for (j = 0; j < da.length; j++) if (Math.abs(da[j].l * k - len) <= bd + 0.5 * k) cand[nc++] = da[j]; p = cand[hz % nc]; }
        } else if (n < 5 || !lib.lang.length) { for (j = 1; j < 12 && !da; j++) da = lib.kl[n + j] || lib.kl[n - j]; if (!da) continue; p = da[hz % da.length]; }
        if (!da) p = lib.lang[hz % lib.lang.length];
        if (da) { sh = (len - p.l * k) / 2; if (sh > 0.1 * q) sh = 0.1 * q; else if (sh < -0.1 * q) sh = -0.1 * q; if (dy === 0) sx += dx * sh; else sy += dy * sh; }
        if (eins) {
          if (dy === 0) { sx = Math.round(sx - dx * p.o) + dx * p.o; sy = Math.round(sy - dx * p.c) + dx * p.c; }
          else { sx = Math.round(sx + dy * p.c) - dy * p.c; sy = Math.round(sy - dy * p.o) + dy * p.o; }
        }
        if (da) { stueck(ctx, sx, sy, p.x, p.y, p.w, -p.o * k, p.w * k, -p.c * k, Hk); continue; }
        SA = sx * dx + sy * dy; LL = lib.lang; nl = LL.length; ra = hz % nl; a = LL[ra]; b = LL[Math.max(0, Math.min(nl - 1, ra + ((hz >> 4) % 5) - 2))];
        Wd = k * 15 >= 6 ? Math.max(2, Math.round(0.27 * q)) : 0;
        ua = Math.min(len / 2, (a.l - 15) * k - Wd); ub = Math.min(len / 2, (b.l - 15) * k); u0 = kante(ua); u1 = kante(len - ub);
        naht(ctx, sx, sy, a, a.x, -a.o * k, u0 + Wd, 0, Wd, k, Hk, -a.o * k);
        for (j = 1; u1 - u0 > 0.5 && j < 60; j++) {
          c = LL[Math.max(0, Math.min(nl - 1, ra + ((hz + j * 7) % 5) - 2))]; frei = (c.l - 30) * k - Wd; t = Math.min(frei, u1 - u0); v = kante(u0 + t); if (u1 - v < 2) v = u1;
          naht(ctx, sx, sy, c, c.x + c.o + 15, u0, v + Wd, Wd, Wd, k, Hk, u0); u0 = v;
        }
        naht(ctx, sx, sy, b, b.x + b.o + b.l - ub / k, u1, len + (b.w - b.o - b.l) * k, Wd, 0, k, Hk, u1);
      }
    }
    if (ctx !== GQ) ctx.restore();
  }
  // eigene Striche: je Strich ein Rechteck um die Achse (quer RQ, an den Enden RA mm), darin die Tintenlage multipliziert aufs leere Papier
  var SR = [0, 0, 0, 0];
  function streifenRect(f, R, i, q, ox, oy, r) {
    var a = f ? RA : RQ, b = f ? RQ : RA, X0 = Math.min(R[i], R[i + 2]) - a, X1 = Math.max(R[i], R[i + 2]) + a, Y0 = Math.min(R[i + 1], R[i + 3]) - b, Y1 = Math.max(R[i + 1], R[i + 3]) + b;
    r[0] = Math.floor(ox + X0 * q); r[1] = Math.floor(oy + Y0 * q); r[2] = Math.ceil(ox + X1 * q); r[3] = Math.ceil(oy + Y1 * q);
  }
  function fotoStreifen(ctx, L, q, ox, oy, lage, px, py, pw, ph) {
    var f, R, i, cnt = 0;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.beginPath();
    for (f = 0; f < 2; f++) { R = lage[f ? "blau" : "rot"].roh; for (i = 0; i < R.length; i += 7) if (R[i + 6]) { streifenRect(f, R, i, q, ox, oy, SR); ctx.rect(SR[0], SR[1], SR[2] - SR[0], SR[3] - SR[1]); cnt++; } }
    if (cnt && !OPT.ohneStreifen) { ctx.clip(); ctx.globalCompositeOperation = "multiply"; ctx.drawImage(L.tl, px, py, pw, ph); }
    ctx.restore();
  }
  var tN = document.createElement("canvas"), cTN = tN.getContext("2d"), hl = document.createElement("canvas"), cH = hl.getContext("2d"), KB = [0, 0, 0, 0];
  function kasten(lage, q, ox, oy, cw, ch, rand) {                       // Kasten (Zielpunkte) um alle Striche, die nicht eigen sind
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, f, R, i, any = false;
    for (f = 0; f < 2; f++) { R = lage[f ? "blau" : "rot"].roh; for (i = 0; i < R.length; i += 7) if (!R[i + 6]) {
      any = true; x0 = Math.min(x0, R[i], R[i + 2]); x1 = Math.max(x1, R[i], R[i + 2]); y0 = Math.min(y0, R[i + 1], R[i + 3]); y1 = Math.max(y1, R[i + 1], R[i + 3]);
    } }
    if (!any) return null;
    x0 = Math.max(0, Math.floor(ox + x0 * q - rand)); y0 = Math.max(0, Math.floor(oy + y0 * q - rand)); x1 = Math.min(cw, Math.ceil(ox + x1 * q + rand)); y1 = Math.min(ch, Math.ceil(oy + y1 * q + rand));
    if (x1 <= x0 || y1 <= y0) return null;
    KB[0] = x0; KB[1] = y0; KB[2] = x1 - x0; KB[3] = y1 - y0; return KB;
  }
  // Blattinhalt malen: q = px je mm, (ox, oy) = wo die Blattecke (0, 0) liegt, B = das Foto der Website und seine Lage in mm ({ im, x, y, b, h }).
  function maleBlatt(ctx, L, q, ox, oy, lage, B) {
    var bx = ox + B.x * q, by = oy + B.y * q, bb = B.b * q, bh = B.h * q;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";   // die Leinwand des Rahmens kann aus 3d noch imageSmoothingEnabled = false haben (zf.js stellt es zurueck)
    var modell = st.misch < 1 && bilderDa(L) && !!lage;                  // ohne Strichlage (Rechenhelfer noch nicht fertig) bleibt das Foto
    if (modell) {
      if (lage.rot.eigen === lage.rot.alle && lage.blau.eigen === lage.blau.alle) { ctx.drawImage(B.im, bx, by, bb, bh); return; }   // geplottete Lage: das Modell ist das Foto
      var tp = MESSE.an ? performance.now() : 0, P = L.P, px = ox + P.x * q, py = oy + P.y * q, pw = P.b * q, ph = P.h * q;
      ctx.drawImage(B.im, bx, by, bb, bh);                                // ausserhalb des Ausschnitts ist das leere Papier das Foto
      ctx.drawImage(L.papier, px, py, pw, ph);
      if (MESSE.an) MESSE.papier = performance.now() - tp;
      fotoStreifen(ctx, L, q, ox, oy, lage, px, py, pw, ph);
      // Hof: der schwache Schein der Tinte reicht weiter als die 16 Punkte hohen Proben; stark geglaettete Kopie der Probenlage, 5 % darueber
      var nst = 0, qh = q; while (qh > 3.2 && nst < 5) { qh /= 2; nst++; }
      var kb = kasten(lage, q, ox, oy, ctx.canvas.width, ctx.canvas.height, 6 * Math.pow(2, nst) + 0.6 * q + 4);
      if (kb && !OPT.ohneProben) {
        var kx = kb[0], ky = kb[1], tw = kb[2], th = kb[3], quelle = tN, sw = tw, sh = th, qq = q, stufe = 0, kl, kc;
        if (tN.width < tw || tN.height < th) { tN.width = Math.max(tN.width, tw); tN.height = Math.max(tN.height, th); }
        cTN.setTransform(1, 0, 0, 1, 0, 0); cTN.globalCompositeOperation = "source-over"; cTN.globalAlpha = 1; cTN.fillStyle = "#fff"; cTN.fillRect(0, 0, tw, th);
        var tg = MESSE.an ? performance.now() : 0;
        if (q < HQ) {                                                      // aus der Ferne wie das Foto: erst bei 8 px/mm malen, dann als Ganzes verkleinern
          var s8 = HQ / q, hw = Math.ceil(tw * s8), hh = Math.ceil(th * s8), gq = GLP.male(L, HQ, (ox - kx) * s8, (oy - ky) * s8, lage, true, hw, hh);
          if (!gq) {
            if (hl.width < hw || hl.height < hh) { hl.width = Math.max(hl.width, hw); hl.height = Math.max(hl.height, hh); }
            cH.setTransform(1, 0, 0, 1, 0, 0); cH.globalCompositeOperation = "source-over"; cH.globalAlpha = 1; cH.fillStyle = "#fff"; cH.fillRect(0, 0, hw, hh);
            maleProben(cH, L, HQ, (ox - kx) * s8, (oy - ky) * s8, lage, true);
          }
          cTN.imageSmoothingEnabled = true; cTN.imageSmoothingQuality = "high"; cTN.drawImage(gq || hl, 0, 0, hw, hh, 0, 0, hw / s8, hh / s8);
        } else {
          var gd = GLP.male(L, q, ox - kx, oy - ky, lage, true, tw, th);
          if (gd) { cTN.globalCompositeOperation = "copy"; cTN.imageSmoothingEnabled = false; cTN.drawImage(gd, 0, 0, tw, th, 0, 0, tw, th); cTN.globalCompositeOperation = "source-over"; }
          else maleProben(cTN, L, q, ox - kx, oy - ky, lage, true);
        }
        if (MESSE.an) MESSE.proben = performance.now() - tg;
        var th0 = MESSE.an ? performance.now() : 0;
        while (qq > 3.2 && stufe < 5) {
          kl = klein[stufe] || (klein[stufe] = document.createElement("canvas")); var nw = Math.max(1, Math.ceil(sw / 2)), nh = Math.max(1, Math.ceil(sh / 2));
          if (kl.width < nw || kl.height < nh) { kl.width = Math.max(kl.width, nw); kl.height = Math.max(kl.height, nh); }
          kc = kl.getContext("2d"); kc.imageSmoothingEnabled = true; kc.globalCompositeOperation = "copy"; kc.drawImage(quelle, 0, 0, sw, sh, 0, 0, nw, nh);
          quelle = kl; sw = nw; sh = nh; qq /= 2; stufe++;
        }
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "multiply"; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
        ctx.globalAlpha = HOF.staerke; ctx.drawImage(quelle, 0, 0, sw, sh, kx, ky, sw * Math.pow(2, stufe), sh * Math.pow(2, stufe));
        ctx.globalAlpha = 1; ctx.drawImage(tN, 0, 0, tw, th, kx, ky, tw, th); ctx.restore(); if (MESSE.an) MESSE.hof = performance.now() - th0;
      }
    }
    if (st.misch > 0 || !modell) { ctx.globalAlpha = modell ? st.misch : 1; ctx.drawImage(B.im, bx, by, bb, bh); ctx.globalAlpha = 1; }
  }

  // ---------------------------------------------------------------- Rahmen (aus zf.js gerufen) und grosses Blatt
  function werk() { var W = window.ZFWERKE || [], i; for (i = 0; i < W.length; i++) if (W[i].name === st.id) return W[i]; return null; }
  function leinwand() { if (EIN) return EIN.cv; var f = document.querySelector('figure.werk[data-form="' + st.id + '"]'); return f && f.querySelector("canvas"); }
  function rahmenBreite() { var c = leinwand(); return c ? c.width : 600; }
  function daheim() { var L = lager[st.id]; if (!L || !L.d) return true; var h = home(L); return Math.abs(st.az - h.az) < 1e-6 && Math.abs(st.el - h.el) < 1e-6; }
  // zf.js zeichnet den Rahmen und ruft das im Fenster (Ausschnitt schon gesetzt): wx, wy = linke obere Ecke des Fensters, q = px je mm, foto = drucke/<id>.webp.
  // false: zf.js zeichnet wie bisher das Foto (geplottete Lage, oder Daten noch nicht da).
  function rahmen(ctx, name, q, wx, wy, fq, foto) {
    var L = lager[name];
    if (name !== st.id || !st.rahmen || st.misch >= 1 || !fertig(L)) return false;
    var t0 = MESSE.an ? performance.now() : 0, lage = lageFuer(L);
    maleBlatt(ctx, L, q, wx - FEN.x * q, wy - FEN.y * q, lage, { im: basis(foto), x: FEN.x, y: FEN.y, b: FEN.s, h: FEN.s });
    if (MESSE.an) MESSE.rahmen = performance.now() - t0;
    return true;
  }
  function maleGross() {
    var g = gross, L = lager[st.id]; if (!g) return;
    var zeig = st.misch < 1 && fertig(L);
    g.cv.style.visibility = zeig ? "visible" : "hidden";                   // geplottete Lage: das Bild darunter (wie bisher) ist zu sehen
    if (!zeig) return;
    var t0 = MESSE.an ? performance.now() : 0, c = g.ctx, q = g.cv.width / BILD.b;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; c.fillStyle = "#f3f2ed"; c.fillRect(0, 0, g.cv.width, g.cv.height);
    maleBlatt(c, L, q, -BILD.x * q, -BILD.y * q, lageFuer(L), { im: basis(g.bild), x: BILD.x, y: BILD.y, b: BILD.b, h: BILD.h });
    if (MESSE.an) MESSE.blatt = performance.now() - t0;
  }
  function male() {
    if (EIN) { maleEin(); return; }
    var w = werk();
    if (!gedeckt && w && w.echtMale) w.echtMale();
    if (gross) maleGross();
  }

  // ---------------------------------------------------------------- Takt: Rueckfahrt, Schwung, Ueberblenden. Laeuft nur, solange sich etwas tut.
  var laeuft = false, zuletzt = 0;
  function lauf() { if (laeuft) return; laeuft = true; zuletzt = performance.now(); requestAnimationFrame(takt); }
  function takt(t) {
    var dt = Math.min(50, t - zuletzt), tut = false, wartet, i; zuletzt = t;
    if (INST.length) {                                                   // einzeln: jede Leinwand kommt mit ihrem eigenen Zustand dran (tauschen, rechnen, malen)
      for (i = 0; i < INST.length; i++) { waehle(INST[i]); if (schritt(t, dt)) tut = true; }
      wartet = INST.some(function (I) { return I.offen || (I === EIN ? zug : I.zug); });
    } else { tut = schritt(t, dt); wartet = RH.offen || zug; }
    if (tut || wartet) requestAnimationFrame(takt); else laeuft = false;
  }
  function schritt(t, dt) {
    var tut = false;
    if (heim) {
      var u = heim.dauer ? Math.min(1, (t - heim.t0) / heim.dauer) : 1, w = 1 - Math.pow(1 - u, 3);
      st.az = heim.az0 + (heim.az1 - heim.az0) * w; st.el = heim.el0 + (heim.el1 - heim.el0) * w; schmutz = true; tut = true;
      if (u >= 1) { st.az = heim.az1; st.el = heim.el1; heim = null; st.ziel = 1; zeigeStand(); }
    } else if (Math.abs(st.vx) + Math.abs(st.vy) > 1e-5 && !zug) {      // Schwung nach dem Loslassen
      st.az += st.vx * dt; st.el = Math.max(-1.45, Math.min(1.45, st.el + st.vy * dt)); var r = Math.pow(0.996, dt); st.vx *= r; st.vy *= r;
      if (Math.abs(st.vx) + Math.abs(st.vy) < 2e-5) { st.vx = st.vy = 0; }
      schmutz = true; tut = true;
    } else if (EIN && EIN.auto && EIN.sicht && !zug && !document.hidden && fertig(lager[EIN.id])) {   // Selbstdrehung (einzeln), nur solange sichtbar
      EIN.acc += dt; tut = true; st.ziel = 0;
      if (EIN.acc >= EIN.minDt) { st.az += EIN.tempo * EIN.acc; EIN.acc = 0; schmutz = true; }
    }
    if (st.misch !== st.ziel && fertig(lager[st.id])) { var s = RUHE || st.ziel === 0 ? 1 : dt / 160;   /* zum Modell hin ohne Ueberblenden (beim Ziehen bliebe sonst das Foto als Schleier stehen), zum Foto zurueck weich: dort liegen beide gleich */ st.misch = st.ziel > st.misch ? Math.min(st.ziel, st.misch + s) : Math.max(st.ziel, st.misch - s); schmutz = true; tut = true; }
    fordere();
    if (schmutz) { schmutz = false; var tm = performance.now(); male(); if (ANZ) { prot("malen " + (performance.now() - tm).toFixed(0) + " misch " + st.misch.toFixed(1), 5); anzeige(t, performance.now() - tm); } tut = true; }
    return tut;
  }

  // ---------------------------------------------------------------- Bedienung
  var LADE = null;                                                       // Ladestrich, solange jemand zieht und die Daten noch fehlen
  function ladestrich(an) {
    var b = gross ? gross.el : (leinwand() && leinwand().parentNode);
    if (LADE && LADE !== b) LADE.classList.remove("rechnet");
    LADE = an ? b : null; if (b) b.classList.toggle("rechnet", !!an);
  }
  // Ziehen (Rahmen und grosses Blatt): k = Bogenmass je CSS-Pixel
  var RAST = 0;                                                          // im Rahmen: 3 s nach der letzten Beruehrung dreht das Blatt von selbst zurueck (nicht im grossen Blatt)
  function rast(an) { if (EIN && !EIN.rueck) return; clearTimeout(RAST); if (an) { var I0 = EIN; RAST = setTimeout(function () { if (I0) waehle(I0); if (!zug && !gross && st.rahmen && !heim && !daheim()) zurueck(); }, 3000); } }
  var PROT = { t0: 0, z: [], n: {} };                                   // Messanzeige: was nach dem Beruehren wann geschieht (ms seit dem Beruehren)
  function prot(was, max) { if (!PROT.t0) return; PROT.n[was.split(" ")[0]] = (PROT.n[was.split(" ")[0]] || 0) + 1; if (PROT.n[was.split(" ")[0]] > (max || 1) || PROT.z.length > 16) return; PROT.z.push(Math.round(performance.now() - PROT.t0) + " " + was); }
  function fasse(x, y) { if (ANZ) { PROT.t0 = performance.now(); PROT.z = []; PROT.n = {}; prot("beruehrt"); } rast(false); heim = null; st.vx = st.vy = 0; zug = { x: x, y: y, az: st.az, el: st.el, lx: x, ly: y, lt: performance.now(), los: false }; }
  function ziehe(x, y, k) {
    if (!zug) return;
    prot("zug");
    var L = lager[st.id];
    if (!fertig(L)) { ladestrich(true); zug.x = x; zug.y = y; zug.lx = x; zug.ly = y; return; }   // Daten fehlen: Foto bleibt, ab Bereitschaft dreht es von hier aus
    ladestrich(false);
    var t = performance.now(), dt = Math.max(1, t - zug.lt);
    if (st.ziel !== 0) { if (st.misch >= 1 && !heim) { var h = home(L); zug.az = h.az; zug.el = h.el; } st.ziel = 0; }   // vom Foto aus: Start in der geplotteten Lage
    st.az = zug.az - (x - zug.x) * k; st.el = Math.max(-1.45, Math.min(1.45, zug.el + (y - zug.y) * k));
    st.vx = Math.max(-0.004, Math.min(0.004, st.vx * 0.5 + 0.5 * (-(x - zug.lx) * k / dt))); st.vy = Math.max(-0.004, Math.min(0.004, st.vy * 0.5 + 0.5 * ((y - zug.ly) * k / dt)));
    zug.lx = x; zug.ly = y; zug.lt = t; zug.los = true;
    zeigeStand(); schmutz = true; lauf();
  }
  function lass() { var war = zug; zug = null; rast(true); ladestrich(false); if (war && performance.now() - war.lt > 80) st.vx = st.vy = 0; lauf(); return war; }
  function taste(key) {                                                  // Pfeiltasten wie in den anderen Ansichten (0.05 rad je Druck)
    var d = { ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[key];
    if (!d) return false;
    if (!fertig(lager[st.id])) return true;
    if (st.ziel !== 0 && st.misch >= 1 && !heim) { var h = home(lager[st.id]); st.az = h.az; st.el = h.el; }
    heim = null; st.vx = st.vy = 0; st.ziel = 0; st.az += d[0]; st.el = Math.max(-1.45, Math.min(1.45, st.el + d[1]));
    zeigeStand(); schmutz = true; lauf(); rast(true); return true;
  }
  function zurueck() {                                                   // Rueckfahrt in die geplottete Lage (animiert)
    var L = lager[st.id]; if (!L || !L.d) return;
    var h = home(L); st.vx = st.vy = 0; zug = null;
    if (daheim()) { st.ziel = 1; zeigeStand(); schmutz = true; lauf(); return; }
    var da = st.az - h.az; da -= Math.round(da / (2 * PI)) * 2 * PI;     // der kurze Weg
    heim = { t0: performance.now(), az0: h.az + da, el0: st.el, az1: h.az, el1: h.el, dauer: RUHE ? 0 : Math.min(900, 350 + 260 * Math.hypot(da, st.el - h.el)) };
    lauf();
  }
  function sofortHeim() {                                                // ohne Fahrt (Wechsel der Ansicht oder des Werks)
    var L = lager[st.id]; heim = null; zug = null; st.vx = st.vy = 0; st.misch = st.ziel = 1;
    if (L && L.d) { var h = home(L); st.az = h.az; st.el = h.el; }
    ladestrich(false);
  }
  // Rahmen: Ziehen dreht, Tippen ins Fenster oeffnet das grosse Blatt (druck.js)
  function anRahmen(cv) {
    if (cv.echtAn) return; cv.echtAn = true; cv.classList.add("echt");
    var p = null;
    cv.addEventListener("pointerdown", function (e) {
      if (e.button || !cv.hasAttribute("data-druck") || !st.rahmen) return;
      p = { id: e.pointerId, x: e.clientX, y: e.clientY, weg: 0 }; fasse(e.clientX, e.clientY);
      try { cv.setPointerCapture(e.pointerId); } catch (f) {}
    });
    cv.addEventListener("pointermove", function (e) {
      if (!p || e.pointerId !== p.id) return;
      p.weg = Math.max(p.weg, Math.hypot(e.clientX - p.x, e.clientY - p.y));
      if (p.weg <= 6 && !(zug && zug.los)) return;
      if (!zug.los && !zug.gestartet) { zug.gestartet = true; zug.x = zug.lx = e.clientX; zug.y = zug.ly = e.clientY; cv.classList.add("zieht"); }
      ziehe(e.clientX, e.clientY, 3.2 / (cv.clientWidth || 400));      // wie 3d und plotter
    });
    function ende(e) {
      if (!p || e.pointerId !== p.id) return; var war = p; p = null; cv.classList.remove("zieht"); lass();
      if (war.weg <= 6 && e.type === "pointerup") {                      // Tippen: im Fenster oeffnet es das Blatt
        var r = cv.getBoundingClientRect(), q = r.width / (RAHMEN.aussen + 2 * RAHMEN.wand), f = RAHMEN.wand + (RAHMEN.aussen - FEN.s) / 2;
        var x = (e.clientX - r.left) / q - f, y = (e.clientY - r.top) / q - f;
        if (x >= 0 && y >= 0 && x <= FEN.s && y <= FEN.s && window.ZFDRUCK) window.ZFDRUCK.oeffne(cv);
      }
    }
    cv.addEventListener("pointerup", ende); cv.addEventListener("pointercancel", ende);
    cv.addEventListener("keydown", function (e) { if (cv.hasAttribute("data-druck") && st.rahmen && taste(e.key)) e.preventDefault(); });
  }
  // Rueckfahrt-Knopf "turned · back to the print": nur noch im grossen Blatt (dort dreht nichts von selbst zurueck)
  var TEXT = "turned · back to the print";
  function zeigeStand() {
    if (EIN) return;                                                     // einzeln: keine Zeile, kein Knopf
    var art = document.querySelector('figure.werk[data-form="' + st.id + '"]'), z = art && art.closest("article"), p = z && z.querySelector(".stand");
    var gedreht = gedrehtJetzt();
    Array.prototype.forEach.call(document.querySelectorAll(".stand.echt-gedreht"), function (q) { if (q !== p || !gedreht) standZurueck(q); });
    if (false && p && gedreht && !p.classList.contains("echt-gedreht")) {   // im Rahmen abgeschaltet (2026-12-16): das Blatt dreht nach 3 s von selbst zurueck, die Zeile "plotted" bleibt stehen
      p.echtAlt = Array.prototype.slice.call(p.childNodes); p.classList.add("echt-gedreht");
      var m = document.createElement("i"); m.className = "marke";
      var b = document.createElement("button"); b.type = "button"; b.className = "zeig echt-zurueck"; b.textContent = TEXT;
      b.addEventListener("click", function () { zurueck(); var c = leinwand(); if (c) c.focus({ preventScroll: true }); });
      p.textContent = ""; p.appendChild(m); p.appendChild(b);
    }
    if (gross && gross.zeile) {                                          // grosses Blatt: die Zeile "plotted with ..." wird zum Knopf
      var hat = gross.knopf.parentNode === gross.zeile;
      if (gedreht && !hat) { gross.zeile.textContent = ""; gross.zeile.appendChild(gross.knopf); }
      else if (!gedreht && hat) { var fokus = document.activeElement === gross.knopf; gross.zeile.textContent = gross.text; if (fokus && gross.el) { var zu = gross.el.querySelector(".druck-zu"); if (zu) zu.focus({ preventScroll: true }); } }
    }
  }
  function gedrehtJetzt() { return st.rahmen && (st.ziel === 0 || !!heim); }   // ziel 0: das Modell ist gewaehlt (vom ersten Ziehen bis zum Ende der Rueckfahrt)
  function standZurueck(p) { p.classList.remove("echt-gedreht"); p.textContent = ""; (p.echtAlt || []).forEach(function (n) { p.appendChild(n); }); }

  // ---------------------------------------------------------------- von zf.js und druck.js
  var ladeStart = {};
  function melde(name, modus) {                                          // gezeigtes Werk und Ansicht
    var war = st.id, warR = st.rahmen;
    st.rahmen = modus === "rahmen";
    if (name !== war || !st.rahmen) { st.id = name; sofortHeim(); }
    if (st.rahmen && name) {
      Array.prototype.forEach.call(document.querySelectorAll("figure.werk canvas"), anRahmen);
      if (!ladeStart[name] || name !== war || !warR) ladeStart[name] = performance.now();
      var foto = new Image(), los = function () { if (st.id === name && st.rahmen) { basis(foto); var L = hole(name); raeume(); vorbereite(L); if (fertig(L)) nachbarn(); } };
      foto.onload = foto.onerror = los; foto.src = A.drucke + name + ".webp";   // das Foto des Rahmens zuerst (zf.js hat es schon angefordert)
      if (foto.complete) los();
    } else if (st.vorab && name) vorlaufSpaeter(name);
    zeigeStand(); if (st.rahmen || warR) { schmutz = true; lauf(); }
  }
  // vorab.js (ZFECHT.vorlauf): ist echt.js schon geladen, aber framed nicht gewaehlt, werden Daten und Vorbereitung des gezeigten Blatts im Leerlauf geholt, damit
  // das erste Ziehen sofort dreht. Erst 1.2 s nach dem Wechsel des Werks (beim schnellen Blaettern in 3d nicht jedes), nur das gezeigte Blatt.
  var VZ = 0, VERST = false;
  function vorlaufSpaeter(name) {
    clearTimeout(VZ);
    VZ = setTimeout(function () { if (st.id !== name || st.rahmen) return; var L = hole(name); raeume(); vorbereite(L); }, VERST ? 300 : 0); VERST = true;   // das erste Blatt sofort, beim Blaettern kurz warten
  }
  // druck.js: das grosse Blatt ist offen (cv = Leinwand ueber dem Bild, bild = drucke/blatt/<id>.webp, el = das Blatt-Element, knopf = Rueckfahrt) oder zu (null)
  function grossAuf(o) {
    clearTimeout(deckUhr);
    if (!o) { ladestrich(false); gross = null; gedeckt = false; schmutz = true; male(); zeigeStand(); return; }
    gross = { cv: o.cv, ctx: o.cv.getContext("2d"), bild: o.bild, el: o.el, knopf: o.knopf, zeile: o.zeile, text: o.zeile ? o.zeile.textContent : "" }; basis(o.bild);
    deckUhr = setTimeout(function () { if (gross) gedeckt = true; }, 650);   // ganz offen: der Rahmen dahinter wird nicht mehr gemalt
    maleGross(); zeigeStand();
  }
  function grossNeu() { if (gross) maleGross(); }                       // neue Groesse


  // ---------------------------------------------------------------- einzeln: ein oder zwei Leinwaende auf der About-Seite (nachtrag.js), ohne Zeile, Knopf und grosses Blatt.
  // modus "blatt": das ganze Blatt (Foto drucke/blatt/<id>.webp, A4), Selbstdrehung um die eigene Achse des Objekts (achse "z": der Winkel steht in st.az,
  //   siehe echt/kern.js), waagrechtes Ziehen dreht dieselbe Achse, kein Kippen, danach laeuft die Drehung weiter.
  // modus "rahmen": das gerahmte Blatt wie die Ansicht framed (Rahmen von zf.js ZFRAHMENGRUND), Ziehen dreht frei, 3 s nach dem Loslassen Rueckfahrt, Tippen tut nichts.
  // Jede Leinwand hat ihren eigenen Zustand (st, zug, heim, Striche, Anfrage an den Rechenhelfer); die Daten des Blatts (Bilder, Atlas, Netz) teilen sie.
  // Der Code unten arbeitet mit den Globalen st, zug, heim, schmutz: waehle(I) tauscht den Zustand der Leinwand ein, takt() kommt mit jeder der Reihe nach dran.
  // Beide laufen also gleichzeitig. Ein Eintrag (EIN) ist immer der gerade eingetauschte.
  var INST = [];
  function waehle(I) {
    if (EIN === I) return;
    if (EIN) { var L0 = lager[EIN.id]; EIN.zug = zug; EIN.heim = heim; EIN.schmutz = schmutz; if (L0) { EIN.S = L0.S; EIN.lage = L0.lage; } }
    EIN = I; st = I.st; zug = I.zug; heim = I.heim; schmutz = !!I.schmutz;
    var L = lager[I.id]; if (L) { L.S = I.S || L.Sheim || L.S; L.lage = I.lage || null; }
  }
  function rufe(I) { if (I === EIN) schmutz = true; else I.schmutz = true; lauf(); }
  function alleSchmutz() { schmutz = true; INST.forEach(function (I) { I.schmutz = true; }); }
  function einzelnBereit(L) {
    if (!INST.length) return;                                            // Hauptseite: nichts
    INST.forEach(function (I) { if (I.id !== L.id || I.st.misch < 1 || (I === EIN ? zug : I.zug)) return; var h = home(L); I.st.az = h.az; I.st.el = h.el; });
    alleSchmutz(); lauf();
  }
  function ruhe(I) {                                                     // Foto ohne Modell (nicht dran, oder Daten fehlen noch)
    if (!I.foto.complete || !I.foto.naturalWidth) return;
    var c = I.ctx, w = I.cv.width;
    if (I.modus === "rahmen") {
      if (!window.ZFRAHMENGRUND) return;
      var g = window.ZFRAHMENGRUND(c, w);
      c.save(); c.beginPath(); c.rect(g.mm(g.f0 + 0.7), g.mm(g.f0 + 0.9), g.fq - 0.7 * g.q, g.fq - 0.9 * g.q); c.clip(); c.imageSmoothingQuality = "high";
      c.drawImage(I.foto, g.mm(g.f0), g.mm(g.f0), g.fq, g.fq); c.restore();
    } else I.cv.style.visibility = "hidden";                             // das Foto im Bild darunter ist zu sehen
  }
  function maleEin() {
    var I = EIN, L = I && lager[I.id]; if (!I || !L) return;
    var zeig = st.misch < 1 && fertig(L), t0 = performance.now(), c = I.ctx, w = I.cv.width, q, g;
    if (I.modus === "blatt") {
      I.cv.style.visibility = zeig ? "visible" : "hidden";               // geplottete Lage: das Foto darunter ist zu sehen
      if (!zeig) return;
      q = w / BILD.b; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; c.fillStyle = "#f3f2ed"; c.fillRect(0, 0, w, I.cv.height);
      maleBlatt(c, L, q, -BILD.x * q, -BILD.y * q, lageFuer(L), { im: basis(I.foto), x: BILD.x, y: BILD.y, b: BILD.b, h: BILD.h });
    } else {
      if (!window.ZFRAHMENGRUND) return;
      g = window.ZFRAHMENGRUND(c, w);
      c.save(); c.beginPath(); c.rect(g.mm(g.f0 + 0.7), g.mm(g.f0 + 0.9), g.fq - 0.7 * g.q, g.fq - 0.9 * g.q); c.clip(); c.imageSmoothingQuality = "high";
      if (zeig) maleBlatt(c, L, g.q, g.mm(g.f0) - FEN.x * g.q, g.mm(g.f0) - FEN.y * g.q, lageFuer(L), { im: basis(I.foto), x: FEN.x, y: FEN.y, b: FEN.s, h: FEN.s });
      else c.drawImage(I.foto, g.mm(g.f0), g.mm(g.f0), g.fq, g.fq);
      c.restore();
    }
    I.malen.push(performance.now() - t0); if (I.malen.length > 600) I.malen.shift();
  }
  function einzeln(cv, id, o) {
    o = o || {};
    var rahmen = o.modus === "rahmen";
    var I = { nr: INST.length, cv: cv, ctx: cv.getContext("2d"), id: id, modus: rahmen ? "rahmen" : "blatt", auto: !!o.auto && !RUHE, ach: o.achse || null, rueck: rahmen,
      tempo: o.tempo || 2 * PI / 60000, minDt: o.fps ? 1000 / o.fps - 2 : 0, acc: 0, sicht: false, foto: new Image(), malen: [], zug: null, heim: null, S: null,
      st: { id: id, rahmen: true, az: 0, el: 0, misch: 1, ziel: 1, vx: 0, vy: 0 } };
    INST.push(I); if (!EIN) { EIN = I; st = I.st; }
    function groesse() {
      var w = Math.max(160, Math.min(rahmen ? 1800 : 1632, Math.round(cv.clientWidth * (window.devicePixelRatio || 1)))), h = rahmen ? w : Math.round(w * BILD.h / BILD.b);
      if (w === cv.width && h === cv.height) return;
      cv.width = w; cv.height = h; rufe(I);
    }
    groesse(); if (window.ResizeObserver) new ResizeObserver(groesse).observe(cv); else window.addEventListener("resize", groesse);
    I.foto.onload = I.foto.onerror = function () { basis(I.foto); ruhe(I); var L = hole(id); vorbereite(L); };
    I.foto.src = A.drucke + (rahmen ? "" : "blatt/") + id + ".webp"; if (I.foto.complete) I.foto.onload();
    var p = null;
    cv.classList.add("echt");
    function imFenster(x, y) {                                           // gerahmtes Blatt: nur das Blatt im Fenster des Passepartouts nimmt den Finger an
      if (!rahmen) return true;
      var r = cv.getBoundingClientRect(), q = r.width / (RAHMEN.aussen + 2 * RAHMEN.wand), f = RAHMEN.wand + (RAHMEN.aussen - FEN.s) / 2;
      x = (x - r.left) / q - f; y = (y - r.top) / q - f; return x >= 0 && y >= 0 && x <= FEN.s && y <= FEN.s;
    }
    if (rahmen) cv.addEventListener("touchstart", function (ev) { if (ev.touches.length === 1 && ev.cancelable && imFenster(ev.touches[0].clientX, ev.touches[0].clientY)) ev.preventDefault(); }, { passive: false });   // im Fenster scrollt die Seite nicht mit
    cv.addEventListener("pointerdown", function (ev) {
      if (ev.button || !rahmen || !imFenster(ev.clientX, ev.clientY)) return; waehle(I);   /* das A4-Blatt des Paars nimmt keine Beruehrung an, es dreht nur von selbst */ p = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, weg: 0 }; fasse(ev.clientX, ev.clientY);
      try { cv.setPointerCapture(ev.pointerId); } catch (f) {}
    });
    cv.addEventListener("pointermove", function (ev) {
      if (!p || ev.pointerId !== p.id) return; waehle(I);
      p.weg = Math.max(p.weg, Math.hypot(ev.clientX - p.x, ev.clientY - p.y));
      if (rahmen && p.weg <= 6 && !(zug && zug.los)) return;
      if (rahmen && zug && !zug.los && !zug.gestartet) { zug.gestartet = true; zug.x = zug.lx = ev.clientX; zug.y = zug.ly = ev.clientY; }
      cv.classList.add("zieht"); ziehe(ev.clientX, rahmen ? ev.clientY : p.y, 3.2 / (cv.clientWidth || 400));
    });
    function ende(ev) { if (!p || ev.pointerId !== p.id) return; p = null; cv.classList.remove("zieht"); waehle(I); lass(); }
    cv.addEventListener("pointerup", ende); cv.addEventListener("pointercancel", ende);
    I.api = {
      sicht: function (an) { I.sicht = !!an; if (an) I.acc = 0; rufe(I); },
      malZeiten: function (n) { var a = (n ? I.malen.slice(-n) : I.malen.slice()).sort(function (x, y) { return x - y; }), m = 0; a.forEach(function (v) { m += v; }); return a.length ? { n: a.length, mittel: +(m / a.length).toFixed(2), p95: +a[Math.floor(a.length * 0.95)].toFixed(2), max: +a[a.length - 1].toFixed(2) } : null; },
      inst: I, zustand: function () { return I === EIN ? st : I.st; }, aktiv: function () { return EIN === I; }, waehle: function () { waehle(I); }, lager: function () { return lager[id]; }
    };
    return I.api;
  }

  // ---------------------------------------------------------------- Messanzeige (?mess) und Pruefhilfen
  var ANZ = /[?&]mess/.test(location.search) && /^(localhost|127\.0\.0\.1|192\.168\.)/.test(location.hostname) ? { el: null, ab: [], ma: [], vor: 0, zeig: 0 } : null;   // Messanzeige (?mess) nur lokal, nie auf der echten Website
  function anzeige(t, ms) {
    if (!ANZ.el) { ANZ.el = document.body.appendChild(document.createElement("div")); ANZ.el.style.cssText = "position:fixed;left:4px;bottom:4px;z-index:90;font:11px/1.3 ui-monospace,monospace;background:rgba(255,255,255,0.85);color:#000;padding:4px 6px;pointer-events:none;white-space:pre"; }
    if (ANZ.vor && t - ANZ.vor < 500) ANZ.ab.push(t - ANZ.vor); ANZ.ma.push(ms); ANZ.vor = t; if (ANZ.ab.length > 120) ANZ.ab.shift(); if (ANZ.ma.length > 120) ANZ.ma.shift();
    if (t - ANZ.zeig < 400 && PROT.z.length > 12) return; ANZ.zeig = t;
    function w(a) { if (!a.length) return "-"; var b = a.slice().sort(function (x, y) { return x - y; }), m = 0; a.forEach(function (v) { m += v; }); return (m / a.length).toFixed(1) + " / " + b[Math.floor(b.length * 0.95)].toFixed(1) + " / " + b[b.length - 1].toFixed(1); }
    var gi = GLP.info(), L = lager[st.id];
    ANZ.el.textContent = "Bildabstand " + w(ANZ.ab) + " ms\nMalen      " + w(ANZ.ma) + " ms\nHelfer " + (helferAn() ? "Worker" : "synchron" + (RH.fehler ? " (" + RH.fehler.slice(0, 40) + ")" : "")) + "  Proben " + (gi.gl ? "WebGL" : "Canvas") +
      "\ndpr " + (window.devicePixelRatio || 1) + "  Rahmen " + rahmenBreite() + "  Blatt " + (gross ? gross.cv.width : 0) + (L && L.t1 ? "\ndrehbereit " + Math.round(L.t1) + " ms nach Seitenstart" : "") + (PROT.z.length ? "\n" + PROT.z.join("\n") : "");
  }
  // rendere: Bildpunkte eines Blicks wie auf dem Bildschirm (Leinwand der Grafikkarte, dann einmal ausgelesen).
  // art "rahmen": nur das Fenster (190 x 190 mm) mit drucke/<id>.webp darunter; "blatt": das ganze Blatt mit drucke/blatt/<id>.webp.
  function bildLaden(src) { return new Promise(function (ok, nein) { var im = new Image(); im.onload = function () { (im.decode ? im.decode() : Promise.resolve()).then(function () { ok(im); }, function () { ok(im); }); }; im.onerror = nein; im.src = src; }); }
  var FOTOS = {};
  function pruefBereit(id) {                                             // Pruefung: Daten und Fotos des Blatts laden und warten
    var L = hole(id);
    FOTOS[id] = FOTOS[id] || Promise.all([bildLaden(A.drucke + id + ".webp"), bildLaden(A.drucke + "blatt/" + id + ".webp")]);
    return FOTOS[id].then(function (f) { return Promise.all(f.map(function (im) { return new Promise(function (ok) { bitmap(im, ok); }); })); })
      .then(function (f) { return new Promise(function (ok) { (function p() { if (bilderDa(L)) ok(f); else setTimeout(p, 20); })(); }); });
  }
  var pruef = {
    st: st, rh: RH, lager: lager, opt: OPT, gl: function () { return GLP.info(); }, messe: MESSE,
    bereit: pruefBereit,
    rendere: function (id, q, az, el, art, fotos) {                      // az, el in rad (null: geplottete Lage); gibt { d, w, h, ms, eigen }
      var L = lager[id], h = home(L), alt = { id: st.id, misch: st.misch, az: st.az, el: st.el };
      if (az == null) { az = h.az; el = h.el; }
      st.id = id; st.misch = 0; st.az = az; st.el = el;
      var B = art === "rahmen" ? { im: fotos[0], x: FEN.x, y: FEN.y, b: FEN.s, h: FEN.s } : { im: fotos[1], x: BILD.x, y: BILD.y, b: BILD.b, h: BILD.h };
      var w = Math.round(B.b * q), hh = Math.round(B.h * q), c = document.createElement("canvas"), k = c.getContext("2d"); c.width = w; c.height = hh;
      var t0 = performance.now(), lage = strichlage(L, null, az, el);
      maleBlatt(k, L, q, -B.x * q, -B.y * q, lage, B);
      var r = document.createElement("canvas"), rk = r.getContext("2d", { willReadFrequently: true }); r.width = w; r.height = hh; rk.drawImage(c, 0, 0);
      var d = rk.getImageData(0, 0, w, hh).data, ms = performance.now() - t0;
      st.id = alt.id; st.misch = alt.misch; st.az = alt.az; st.el = alt.el;
      return { d: d, w: w, h: hh, ms: ms, eigen: [lage.rot.eigen, lage.rot.alle, lage.blau.eigen, lage.blau.alle] };
    },
    // Zeit je Bild auf der Seite fuer eine Ziehbewegung (n Bilder): Striche vorher im Helfer gerechnet (wie beim Ziehen, dort nebenher), dann je Bild
    // strichlage + Malen (Rahmen ueber zf.js, grosses Blatt), nur am Ende einmal 1x1 ausgelesen. Dazu das erste Bild mit Auslesen und die Zeit des Helfers.
    zeit: function (n, art) {
      n = n || 40; var L = lager[st.id], h = home(L), blicke = [], i;
      for (i = 0; i < n; i++) { var a = i < n / 2 ? 0.004 * (i + 1) : 0.002 * n + 0.03 * (i - n / 2); blicke.push([h.az + a, h.el + 0.15 * Math.sin(i / 6)]); }
      var S = [], tw = [];
      return blicke.reduce(function (pr, b) {
        return pr.then(function () { return new Promise(function (ok) {
          if (!helferAn()) { S.push(null); return ok(); }
          var t = performance.now(), alt = RH.w.onmessage;
          RH.w.onmessage = function (e) { var m = e.data; if (m.typ !== "pruef") return alt(e); tw.push(performance.now() - t); S.push({ rot: m.rot, blau: m.blau, az: m.az, el: m.el }); RH.w.onmessage = alt; ok(); };
          RH.w.postMessage({ typ: "pruef", nr: L.d.nr, id: L.id, ein: { az: L.d.az, el: L.d.el, copy_rotated: L.d.kr }, az: b[0], el: b[1] });
        }); });
      }, Promise.resolve()).then(function () {
        var w = werk(), cv = leinwand(), zeiten = [], alt = { az: st.az, el: st.el, misch: st.misch, ziel: st.ziel }, t0, k1 = cv.getContext("2d");
        st.misch = 0; st.ziel = 0; MESSE.an = true;
        var erst = performance.now(); st.az = blicke[0][0]; st.el = blicke[0][1]; L.S = S[0]; L.lage = null;
        if (art === "blatt") maleGross(); else w.echtMale();
        (art === "blatt" ? gross.ctx : k1).getImageData(0, 0, 1, 1); erst = performance.now() - erst;
        var tA = performance.now();
        for (i = 1; i < n; i++) {
          st.az = blicke[i][0]; st.el = blicke[i][1]; if (S[i]) L.S = S[i]; L.lage = null;
          t0 = performance.now(); if (art === "blatt") maleGross(); else w.echtMale(); zeiten.push(performance.now() - t0);
        }
        (art === "blatt" ? gross.ctx : k1).getImageData(0, 0, 1, 1); var durch = (performance.now() - tA) / (n - 1);
        MESSE.an = false; st.az = alt.az; st.el = alt.el; st.misch = alt.misch; st.ziel = alt.ziel; L.lage = null; schmutz = true; lauf();
        function stat(a) { var b = a.slice().sort(function (x, y) { return x - y; }), m = 0; a.forEach(function (v) { m += v; }); return [+(m / a.length).toFixed(2), +b[Math.floor(b.length * 0.95)].toFixed(2)]; }
        return { id: st.id, art: art || "rahmen", px: art === "blatt" ? gross.cv.width : cv.width, seite: stat(zeiten), durchsatz: +durch.toFixed(2), erstesBild: +erst.toFixed(1), helfer: tw.length ? stat(tw) : null };
      });
    },
    ladezeit: function (id) { var L = lager[id || st.id]; return L && L.t1 ? { bereitNachMs: Math.round(L.t1 - (ladeStart[L.id] || L.t0)), netzMs: L.netzMs, vorbereiten: L.vorZeit } : null; }
  };

  // ---------------------------------------------------------------- an
  rechenhelfer();
  var kern = document.createElement("script"); kern.src = adr("echt/kern.js");
  kern.onload = function () {
    Z.an = true;
    Z.melde = melde; Z.rahmen = rahmen; Z.zurueck = function () { if (st.rahmen) zurueck(); }; Z.gross = grossAuf; Z.grossNeu = grossNeu;
    Z.fasse = fasse; Z.ziehe = function (x, y, k) { if (zug && !zug.gestartet) { zug.gestartet = true; zug.x = zug.lx = x; zug.y = zug.ly = y; } ziehe(x, y, k); }; Z.lass = lass; Z.taste = taste; Z.TEXT = TEXT;
    Z.gedreht = gedrehtJetzt;
    Z.vorlauf = function () { st.vorab = true; if (!st.rahmen && st.id) vorlaufSpaeter(st.id); };
    Z.pruef = pruef; Z.einzeln = einzeln;
    if (Z.nachLaden) Z.nachLaden();
    if (Z.jetzt) melde(Z.jetzt.name, Z.jetzt.modus);
  };
  document.head.appendChild(kern);
})();
