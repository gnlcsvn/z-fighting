/* z-fighting im Browser.
   Dieselbe Rechnung wie in zfighting/plot3d_farbe/zfighting_formen.py, nur als Rasterer statt mit Strahlen:
   - Das Bild ist ein grobes Raster aus n x n Bildpunkten.
   - Pro Dreieck: 1/Tiefe ist ueber den Schirm linear. Genau gerechnet wird sie nur am Anker (erste Ecke,
     auf ganze Bildpunkte gerastet), von dort mit gerundeter Steigung fortgeschrieben und abgeschnitten.
   - Pro Bildpunkt treten alle Flaechen an, die fast so nah sind wie die vorderste. Es gewinnt der kleinste
     gerundete Wert, bei Gleichstand das Original.
   - Zwei Ansichten derselben Rechnung:
       3d       flach schattierte Flaechen in groben Bildpunkten, wie auf einem alten Bildschirm
       plotter  Laeufe als Striche: Original blau waagrecht, Kopie rot senkrecht. Keine Konturen.
   Jedes <figure class="werk" data-form="..."> auf der Seite wird ein eigenes Werk. Die Formeln der Flaechen
   stehen in FORMEN und entsprechen den Formeln, die auf der Seite abgedruckt sind. */
(function () {
  "use strict";
  var BLAU = "#2d3c96", ROT = "#d7463c", FARBE = [[45, 60, 150], [215, 70, 60]], PAPIER = [251, 250, 247];
  var NEAR = 6, FAR = 400, GRAD = 1, TOL = 4e-3, DIST = 75.6, RADIUS = 23.5, GROESSE = 22;
  var alle = { bits: 16, kipp: 0.22, n: 140, hub: 0, fein: 1, kopie: true };   // gemeinsame Regler
  var MM = { rahmen: 330, profil: 8, fenster: 190, px: 1.05, motiv: 160, schrift: 2.6, stift: 0.33, rand: 11 };   // gerahmtes Blatt, mm
  var GLYPHEN = {                                                      // Strichschrift der Signatur (zfighting_signatur.py)
    S: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3], [3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]],
    A: [[[0, 0], [0, 4], [2, 6], [4, 4], [4, 0]], [[0, 2.5], [4, 2.5]]],
    V: [[[0, 6], [2, 0], [4, 6]]], I: [[[0, 0], [0, 6]]], N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
    O: [[[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]]],
    "1": [[[1, 5], [2, 6], [2, 0]]],
    "2": [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [0, 0], [4, 0]]],
    "3": [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [1.5, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]],
    "4": [[[3, 0], [3, 6], [0, 2], [4, 2]]],
    "5": [[[4, 6], [0, 6], [0, 3.3], [3, 3.3], [4, 2.3], [4, 1], [3, 0], [1, 0], [0, 1]]],
    "6": [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.3], [3, 3.3], [0, 3.3]]],
    "7": [[[0, 6], [4, 6], [1.5, 0]]],
    "8": [[[1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3]]],
    "9": [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 3.7], [1, 2.7], [4, 2.7]]],
    "/": [[[0, -0.6], [3.4, 6.6]]]
  };
  GLYPHEN["0"] = GLYPHEN.O;
  var BREITE = { I: 0, "/": 3.4, "1": 2.6 }, SPERRUNG = 1.7;            // wie zfighting_signatur.py
  function schriftbreite(text) { var b = 0; text.split("").forEach(function (z) { b += (BREITE[z] == null ? 4 : BREITE[z]) + SPERRUNG; }); return b - SPERRUNG; }
  var HUB = 12;                                                        // groesster Hub der Kopie (Radius des Koerpers: GROESSE)
  var PI = Math.PI;

  // ---------------------------------------------------------------- Flaechen (u, v in 0..1 -> Punkt)
  var FORMEN = {
    moebius: { nu: 90, nv: 10, az: -60, el: 35, f: function (a, b) {     // Gray 1997, 14.3
      var t = 2 * PI * a, s = b - 0.5, r = 1 + s * Math.cos(t / 2);
      return [r * Math.cos(t), r * Math.sin(t), s * Math.sin(t / 2)];
    } },
    klein: { nu: 96, nv: 22, az: -60, el: 37, f: function (a, b) {       // Gray 1997, 14.5 (Achter-Form), a = 3
      var u = 2 * PI * a, v = 2 * PI * b, r = 3 + Math.cos(u / 2) * Math.sin(v) - Math.sin(u / 2) * Math.sin(2 * v);
      return [r * Math.cos(u), r * Math.sin(u), Math.sin(u / 2) * Math.sin(v) + Math.cos(u / 2) * Math.sin(2 * v)];
    } },
    boy: { nu: 30, nv: 96, az: -60, el: 55, f: function (a, b) {         // Bryant-Kusner, w = a e^(2 pi i b)
      var w = [a * Math.cos(2 * PI * b), a * Math.sin(2 * PI * b)];
      var w2 = mal(w, w), w3 = mal(w2, w), w4 = mal(w2, w2), w6 = mal(w3, w3);
      var d = [w6[0] + Math.sqrt(5) * w3[0] - 1, w6[1] + Math.sqrt(5) * w3[1]];
      var g1 = -1.5 * durch(mal(w, [1 - w4[0], -w4[1]]), d)[1];
      var g2 = -1.5 * durch(mal(w, [1 + w4[0], w4[1]]), d)[0];
      var g3 = durch([1 + w6[0], w6[1]], d)[1] - 0.5, g = g1 * g1 + g2 * g2 + g3 * g3;
      return [g1 / g, g2 / g, g3 / g];
    } }
  };
  function mal(p, q) { return [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]]; }
  function durch(p, q) { var n = q[0] * q[0] + q[1] * q[1]; return [(p[0] * q[0] + p[1] * q[1]) / n, (p[1] * q[0] - p[0] * q[1]) / n]; }

  function netz(form, wechsel, fein) {                                 // Dreiecke als flache Liste, auf GROESSE normiert
    if (form.kandidat) return window.ZFNETZ(form.kandidat, wechsel, fein);   // Flaeche aus der Auswahl (netze.js), nur im Artefakt
    var nu = form.nu * fein, nv = form.nv * fein, P = [], T = [], i, j, k;
    for (i = 0; i <= nu; i++) for (j = 0; j <= nv; j++) P.push(form.f(i / nu, j / nv));
    var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (i = 0; i < P.length; i++) for (k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i][k]); hi[k] = Math.max(hi[k], P[i][k]); }
    var c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], rm = 0;
    for (i = 0; i < P.length; i++) rm = Math.max(rm, Math.hypot(P[i][0] - c[0], P[i][1] - c[1], P[i][2] - c[2]));
    function p(i, j) { return P[i * (nv + 1) + j]; }
    for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) {
      var a = p(i, j), b = p(i + 1, j), cc = p(i + 1, j + 1), d = p(i, j + 1);
      if (wechsel && (i + j) % 2) T.push(b, cc, d, b, d, a); else T.push(a, b, cc, a, cc, d);
    }
    var out = new Float64Array(T.length * 3), s = GROESSE / rm;
    for (i = 0; i < T.length; i++) for (k = 0; k < 3; k++) out[3 * i + k] = (T[i][k] - c[k]) * s;
    return out;
  }
  function drehe(V, achse, grad) {                                     // Rodrigues
    var a = grad * PI / 180, l = Math.hypot(achse[0], achse[1], achse[2]);
    var x = achse[0] / l, y = achse[1] / l, z = achse[2] / l, c = Math.cos(a), s = Math.sin(a), C = 1 - c;
    var R = [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
    var out = new Float64Array(V.length);
    for (var i = 0; i < V.length; i += 3) {
      out[i] = R[0] * V[i] + R[1] * V[i + 1] + R[2] * V[i + 2];
      out[i + 1] = R[3] * V[i] + R[4] * V[i + 1] + R[5] * V[i + 2];
      out[i + 2] = R[6] * V[i] + R[7] * V[i + 1] + R[8] * V[i + 2];
    }
    return out;
  }
  function normalen(V) {                                               // eine Normale je Dreieck
    var N = new Float32Array(V.length / 3);
    for (var t = 0; t < V.length; t += 9) {
      var ux = V[t + 3] - V[t], uy = V[t + 4] - V[t + 1], uz = V[t + 5] - V[t + 2], vx = V[t + 6] - V[t], vy = V[t + 7] - V[t + 1], vz = V[t + 8] - V[t + 2];
      var x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
      N[t / 3] = x / l; N[t / 3 + 1] = y / l; N[t / 3 + 2] = z / l;
    }
    return N;
  }

  // ---------------------------------------------------------------- Rechnung je Bild (seit 2026-12-12 ohne Bezug zum Werk,
  // damit sie auch im Rechner-Worker laeuft, zfrechner.js). Ergebnis Zahl fuer Zahl wie vorher: dieselben Formeln in derselben
  // Reihenfolge; neu ist nur, dass Felder wiederverwendet werden und Durchgang 2 nur die Bildpunkte besucht, die Durchgang 1
  // getroffen hat (dieselbe Pruefung auf dieselben Zahlen, also dieselben Bildpunkte in derselben Reihenfolge).
  function kopie(K0, kipp, hub) {                                      // Kopie: verdreht und entlang der Drehachse (z) angehoben
    var K = drehe(K0, [0.3, 1, 0.6], kipp);
    var h = HUB * hub * hub / 1e4;
    if (h) for (var q = 2; q < K.length; q += 3) K[q] += h;
    return K;
  }
  function projiziere(V, n, zoom, az, el, out) {                       // -> out: x, y in Bildpunkten, w = 1/Tiefe; gibt das Licht zurueck
    var ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    var ex = DIST * ce * ca, ey = DIST * ce * sa, ez = DIST * se;
    var fx = -ce * ca, fy = -ce * sa, fz = -se;
    var rx = fy, ry = -fx, rl = Math.hypot(rx, ry); rx /= rl; ry /= rl;               // rechts = f x (0,0,1)
    var ux = ry * fz, uy = -rx * fz, uz = rx * fy - ry * fx;                          // oben = r x f
    var F = (zoom || 1) * (n / 2 - 1.5) * Math.sqrt(DIST * DIST - RADIUS * RADIUS) / RADIUS;
    var lx = -fx + 0.55 * ux - 0.45 * rx, ly = -fy + 0.55 * uy - 0.45 * ry, lz = -fz + 0.55 * uz, ll = Math.hypot(lx, ly, lz);
    for (var i = 0; i < V.length; i += 3) {
      var qx = V[i] - ex, qy = V[i + 1] - ey, qz = V[i + 2] - ez, z = qx * fx + qy * fy + qz * fz;
      out[i] = n / 2 + F * (qx * rx + qy * ry) / z;
      out[i + 1] = n / 2 - F * (qx * ux + qy * uy + qz * uz) / z;
      out[i + 2] = 1 / z;
    }
    return [lx / ll, ly / ll, lz / ll];                                // Licht von links oben hinter der Kamera
  }
  function mehr(a) { var b = new Int32Array(a.length * 2); b.set(a); return b; }
  // Durchgang 1: vorderste Tiefe je Bildpunkt. H merkt sich je Dreieck die getroffenen Bildpunkte (H.k) und je Dreieck mit
  // Treffern [Anfang im Feld S, Zahl der Treffer] (H.t).
  function raster1(S, n, wmax, H) {
    var nk = 0, nt = 0, hk = H.k, ht = H.t;
    for (var t = 0; t < S.length; t += 9) {
      var ax = S[t], ay = S[t + 1], aw = S[t + 2], bx = S[t + 3], by = S[t + 4], bw = S[t + 5], cx = S[t + 6], cy = S[t + 7], cw = S[t + 8];
      var fl = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(fl) < 1e-9) continue;
      var x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx)));
      var y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(n - 1, Math.floor(Math.max(ay, by, cy)));
      if (x1 < x0 || y1 < y0) continue;
      var gx = ((bw - aw) * (cy - ay) - (cw - aw) * (by - ay)) / fl, gy = ((cw - aw) * (bx - ax) - (bw - aw) * (cx - ax)) / fl;
      var inv = 1 / fl, z = 0;
      for (var j = y0; j <= y1; j++) {
        var py = j + 0.5;
        for (var i = x0; i <= x1; i++) {
          var px = i + 0.5;
          var e1 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) * inv, e2 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) * inv;
          if (e1 < 0 || e2 < 0 || e1 + e2 > 1) continue;
          var w = aw + gx * (px - ax) + gy * (py - ay), k = j * n + i;
          if (w > wmax[k]) wmax[k] = w;
          if (nk === hk.length) hk = H.k = mehr(hk);
          hk[nk++] = k; z++;
        }
      }
      if (z) { if (nt + 2 > ht.length) ht = H.t = mehr(ht); ht[nt++] = t; ht[nt++] = z; }
    }
    H.nt = nt;
  }
  // Durchgang 2: was die Karte in den Puffer schreibt, nur an den Treffern aus Durchgang 1
  function raster2(S, n, bits, P, H, wer) {
    var C = (Math.pow(2, bits) - 1) / (1 / NEAR - 1 / FAR), q = Math.pow(2, GRAD), grenze = 1 / (1 + TOL);
    var wmax = P.wmax, best = P.best, team = P.team, drei = P.drei, hk = H.k, ht = H.t, p = 0;
    for (var m = 0; m < H.nt; m += 2) {
      var t = ht[m], e = p + ht[m + 1];
      var ax = S[t], ay = S[t + 1], aw = S[t + 2], bx = S[t + 3], by = S[t + 4], bw = S[t + 5], cx = S[t + 6], cy = S[t + 7], cw = S[t + 8];
      var fl = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      var gx = ((bw - aw) * (cy - ay) - (cw - aw) * (by - ay)) / fl, gy = ((cw - aw) * (bx - ax) - (bw - aw) * (cx - ax)) / fl;
      var GX = -gx * C, GY = -gy * C, apx = Math.round(ax), apy = Math.round(ay);
      var WA = Math.round(((1 / NEAR - aw) * C + GX * (apx - ax) + GY * (apy - ay)) * q) / q;
      GX = Math.round(GX * q) / q; GY = Math.round(GY * q) / q;
      for (; p < e; p++) {
        var k = hk[p], i = k % n, j = (k - i) / n, px = i + 0.5, py = j + 0.5;
        var w = aw + gx * (px - ax) + gy * (py - ay);
        if (w > wmax[k] * grenze) {
          var val = Math.floor(WA + GX * (px - apx) + GY * (py - apy));
          if (val < best[k]) { best[k] = val; team[k] = wer; drei[k] = t / 9; }
        }
      }
    }
  }
  var PLATZ = { p0: null, p1: null, h0: null, h1: null, n: {} };       // Felder, die von Bild zu Bild bleiben (je Ablauf einmal)
  function puffer(n) {                                                 // je Rastergroesse eigene Felder, hoechstens drei Groessen (framed braucht zwei feste)
    if (PLATZ.n[n]) return PLATZ.n[n];
    var alt = Object.keys(PLATZ.n); if (alt.length >= 3) delete PLATZ.n[alt[0]];
    return (PLATZ.n[n] = { wmax: new Float64Array(n * n), best: new Float64Array(n * n), team: new Uint8Array(n * n), drei: new Int32Array(n * n) });
  }
  function feld64(alt, laenge) { return alt && alt.length === laenge ? alt : new Float64Array(laenge); }
  // Ein Bild rechnen. M: { O: Original, K: Kopie }, a: { az, el, bits, kopie }. -> { P: Puffer (team, drei, ...), licht }
  function rechneBild(M, a, n, zoom) {
    var P = puffer(n);
    if (!PLATZ.h0) { PLATZ.h0 = { k: new Int32Array(1 << 16), t: new Int32Array(1 << 14), nt: 0 }; PLATZ.h1 = { k: new Int32Array(1 << 16), t: new Int32Array(1 << 14), nt: 0 }; }
    P.wmax.fill(0); P.best.fill(Infinity); P.team.fill(0);
    var p0 = PLATZ.p0 = feld64(PLATZ.p0, M.O.length), licht = projiziere(M.O, n, zoom, a.az, a.el, p0), p1 = null;
    if (a.kopie) { p1 = PLATZ.p1 = feld64(PLATZ.p1, M.K.length); licht = projiziere(M.K, n, zoom, a.az, a.el, p1); }
    raster1(p0, n, P.wmax, PLATZ.h0); if (p1) raster1(p1, n, P.wmax, PLATZ.h1);
    raster2(p0, n, a.bits, P, PLATZ.h0, 1); if (p1) raster2(p1, n, a.bits, P, PLATZ.h1, 2);   // Original zuerst: es gewinnt den Gleichstand
    return { P: P, licht: licht };
  }
  function faerbe(team, drei, NORM, licht, n, d) {                     // 3d: grobe Bildpunkte, flach schattiert -> RGBA in d
    for (var k = 0, o = 0; k < n * n; k++, o += 4) {
      var w = team[k];
      if (!w) { d[o + 3] = 0; continue; }
      var N = NORM[w - 1], q = drei[k] * 3, f = FARBE[w - 1];
      var h = Math.abs(N[q] * licht[0] + N[q + 1] * licht[1] + N[q + 2] * licht[2]);
      h = Math.round(h * 5) / 5;                                       // sechs Helligkeitsstufen
      var m = 0.28 + 0.72 * h;
      d[o] = f[0] * m + PAPIER[0] * (1 - m) * 0.55; d[o + 1] = f[1] * m + PAPIER[1] * (1 - m) * 0.55; d[o + 2] = f[2] * m + PAPIER[2] * (1 - m) * 0.55;
      d[o + 3] = 255;
    }
  }
  function kasten(team, n) {
    var x0 = n, x1 = -1, y0 = n, y1 = -1;
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) if (team[j * n + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    return x1 < 0 ? null : { x0: x0, x1: x1, y0: y0, y1: y1, b: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  var RAHMEN_N1 = 160, RAHMEN_N2 = 216;
  // Alles, was ein Bild braucht, aus den Netzen eines Werks. M: { O, K, NORM: [N0, N1] }, a: Auftrag (modus, az, el, n, bits, kopie).
  // -> 3d: { rgba }, plotter: { team }, rahmen: { team, k } (team im Raster RAHMEN_N2, k = Kasten oder null). team und rgba sind
  // eigene Felder (kopiert), damit der Worker sie abgeben kann.
  function ergebnis(M, a, rgba) {
    var r, n = a.n;
    if (a.modus === "rahmen") {
      var N1 = RAHMEN_N1, N2 = RAHMEN_N2;
      r = rechneBild(M, a, N1, 1); var k = kasten(r.P.team, N1); if (!k) return { k: null };
      var zoom = Math.min((MM.motiv - 2) / k.b, (MM.motiv - 10) / k.h);
      r = rechneBild(M, a, N2, zoom * (N1 / 2 - 1.5) / (N2 / 2 - 1.5)); k = kasten(r.P.team, N2); if (!k) return { k: null };
      return { team: r.P.team.slice(), k: k };
    }
    r = rechneBild(M, a, n, 1);
    if (a.modus === "3d") { rgba = rgba && rgba.length === n * n * 4 ? rgba : new Uint8ClampedArray(n * n * 4); faerbe(r.P.team, r.P.drei, M.NORM, r.licht, n, rgba); return { rgba: rgba }; }
    return { team: r.P.team.slice() };
  }
  var KERN = { FORMEN: FORMEN, netz: netz, drehe: drehe, normalen: normalen, kopie: kopie, ergebnis: ergebnis, GROESSE: GROESSE, KIPP: alle.kipp };

  // Ohne Browser (node, z. B. serie/baue_plot.mjs): nur Formen und Netz herausgeben, nichts zeichnen.
  // Im Worker (zfrechner.js, kein document, kein module): die Rechnung als self.ZFKERN.
  if (typeof document === "undefined") { if (typeof module !== "undefined" && module.exports) module.exports = { FORMEN: FORMEN, netz: netz, drehe: drehe, GROESSE: GROESSE, KIPP: alle.kipp }; else if (typeof self !== "undefined") self.ZFKERN = KERN; return; }

  // ---------------------------------------------------------------- Regler (je Werk ein Feld, alle zeigen dieselben Werte)
  var START = { bits: 16, kipp: 0.22, n: 140, hub: 0, fein: 1, kopie: true };
  var REGLER = [
    ["bits", "depth buffer", 9, 20, 1, function (v) { return v + " bit"; }],
    ["kipp", "copy rotated", 0, 0.8, 0.01, function (v) { return v.toFixed(2) + "°"; }],
    ["hub", "copy lifted", 0, 100, 1, function (v) { return (HUB * v * v / 1e4 / (2 * GROESSE) * 100).toFixed(1) + " %"; }],
    ["n", "grid", 60, 600, 10, function (v) { return v + " px"; }],
    ["fein", "mesh", 1, 4, 1, function (v) { return v + "×"; }]
  ];
  var felder = [], unten = "", lagen = [], masse = [];                              // unten: "" Text zum Werk, "regler"
  function neu() { felder.forEach(function (f) { f(); }); werke.forEach(function (w) { w.bild(); }); }
  function el(tag, text, klasse) { var e = document.createElement(tag); if (text) e.textContent = text; if (klasse) e.className = klasse; return e; }
  function feld(fig, nr) {
    var leiste = fig.querySelector(".schalter"), cv = fig.querySelector("canvas"); if (!leiste || !cv) return;
    var buehne = el("div", "", "buehne"); cv.parentNode.insertBefore(buehne, cv); buehne.appendChild(cv);
    var bereich = el("div", "", "unten"), box = el("div", "", "regler"), teile = [];
    var art = fig.closest("article"), text = art && art.querySelector(".quelle");
    var mehr = null, lese = null;
    if (text) {
      bereich.appendChild(text);
      mehr = el("button", "more", "mehr"); mehr.type = "button"; mehr.hidden = true; bereich.appendChild(mehr);
      lese = el("div", "", "lese"); lese.hidden = true;                 // der ganze Text, ueber Bild und Bildzeile geschoben
      var zu = el("button", "close", "zu"), ganz = el("div", "", "quelle"); zu.type = "button"; ganz.innerHTML = text.innerHTML;
      lese.appendChild(zu); lese.appendChild(ganz); fig.appendChild(lese);
      mehr.addEventListener("click", function () { lese.hidden = false; zu.focus(); });
      zu.addEventListener("click", function () { lese.hidden = true; mehr.focus(); });
      lese.addEventListener("keydown", function (e) { if (e.key === "Escape") zu.click(); });
    }
    var messe = function () {                                          // passt der Text in den unteren Bereich?
      if (!mehr) return;
      var lang = unten === "" && text.scrollHeight > text.clientHeight + 2;
      mehr.hidden = !lang; bereich.classList.toggle("lang", lang);
    };
    masse.push(messe);
    box.id = "regler" + nr;
    var ansicht = el("span", "", "ansicht"), modi = leiste.querySelectorAll("[data-modus]");      // 3d | plotter als ein Umschalter
    ansicht.setAttribute("role", "group"); ansicht.setAttribute("aria-label", "view");
    for (var m = 0; m < modi.length; m++) ansicht.appendChild(modi[m]);
    leiste.appendChild(ansicht);
    var auf = el("button", "controls", "auf"); auf.type = "button"; auf.setAttribute("aria-controls", box.id);
    auf.addEventListener("click", function () { unten = unten === "regler" ? "" : "regler"; lagen.forEach(function (l) { l(); }); });
    leiste.appendChild(auf);
    REGLER.forEach(function (r) {
      var lab = el("label"), kopf = el("span", "", "kopf"), wert = el("output"), inp = el("input");
      kopf.appendChild(el("span", r[1])); kopf.appendChild(wert);
      inp.type = "range"; inp.min = r[2]; inp.max = r[3]; inp.step = r[4];
      inp.addEventListener("input", function () { alle[r[0]] = parseFloat(inp.value); neu(); });
      lab.appendChild(kopf); lab.appendChild(inp); box.appendChild(lab);
      teile.push(function () { var t = r[5](alle[r[0]]); inp.value = alle[r[0]]; wert.textContent = t; inp.setAttribute("aria-valuetext", t); });
    });
    var zeile = el("div", "", "zeile"), kop = el("button"), zur = el("button", "reset");
    kop.type = "button"; zur.type = "button";
    kop.addEventListener("click", function () { alle.kopie = !alle.kopie; neu(); });
    zur.addEventListener("click", function () { for (var k in START) alle[k] = START[k]; var kp = window.AUSWAHL && window.AUSWAHL.kipp && window.AUSWAHL.kipp[fig.getAttribute("data-form")]; if (kp != null) alle.kipp = kp; werke.forEach(function (w) { w.heim(); }); neu(); });   // auch der Blick geht auf die Standardansicht
    teile.push(function () { kop.textContent = alle.kopie ? "copy on" : "copy off"; kop.setAttribute("aria-pressed", alle.kopie ? "true" : "false"); });
    zeile.appendChild(kop); zeile.appendChild(zur); box.appendChild(zeile);
    bereich.appendChild(box); fig.appendChild(bereich);
    var lage = function () {
      if (text) text.hidden = unten !== "";
      box.hidden = unten !== "regler";
      auf.setAttribute("aria-expanded", unten === "regler" ? "true" : "false");
      bereich.classList.toggle("text", unten === ""); if (lese && unten !== "") lese.hidden = true;
      messe();
    };
    lagen.push(lage); lage();
    var gleich = function () { teile.forEach(function (t) { t(); }); };
    felder.push(gleich); gleich();
  }

  // ---------------------------------------------------------------- Rechner (seit 2026-12-12)
  // Die Rechnung laeuft in zwei Workern (zfrechner.js), damit Bedienung und Seite nie auf sie warten: "bild" rechnet die Bilder
  // und haelt die Netze der zuletzt gezeigten Werke (hoechstens OBEN Bytes, das gezeigte Werk immer), "bau" rechnet die Netze
  // der Nachbarn im Voraus und gibt sie ueber den Hauptablauf an "bild" weiter (abgegeben, nicht kopiert). Geht kein Worker
  // (file://, Artefakt-Rahmen, Fehler beim Laden oder Rechnen), rechnet alles wie bisher im Hauptablauf (RECHNER = null).
  var EIGEN = (document.currentScript && document.currentScript.src) || "";
  var RECHNER = null, werke = [];
  function schl(a) { return a.id + "|" + a.quelle + "|" + a.fein; }
  function ohneRechner() {                                             // Rueckfall: ab jetzt alles im Hauptablauf
    if (!RECHNER) return;
    var r = RECHNER; RECHNER = null; r.ende();
    werke.forEach(function (w) { w.neustart(); });
  }
  function Rechner() {
    if (!window.Worker || !EIGEN || window.ZFOHNEWORKER) return null;
    var stempel = EIGEN.split("#")[0].split("?")[1], adresse;
    try { adresse = new URL("zfrechner.js" + (stempel ? "?" + stempel : ""), EIGEN).href; } catch (e) { return null; }
    var bild, bau = null, bereit = false, nr = 0, rueck = {}, fertig = {}, unterwegs = {}, warten = {};
    try { bild = new Worker(adresse); } catch (e) { return null; }
    try { bau = new Worker(adresse); } catch (e) { bau = null; }
    var weiter = function (key) { var l = warten[key] || []; delete warten[key]; l.forEach(function (f) { f(); }); };
    var ohneBau = function () { if (!bau) return; bau.terminate(); bau = null; var l = Object.keys(warten); unterwegs = {}; l.forEach(weiter); };
    var grob = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    bild.postMessage({ art: "oben", bytes: grob ? 160e6 : 480e6 });    // Telefon: rund zwei grosse Flaechen und ein paar kleine
    bild.onmessage = function (ev) {
      var m = ev.data;
      if (m.art === "bereit") bereit = true;
      else if (m.art === "weg") delete fertig[m.key];
      else if (m.art === "fehler") ohneRechner();
      else if (m.art === "bild") { var f = rueck[m.nr]; delete rueck[m.nr]; fertig[m.key] = true; if (f) f(m.e); }
    };
    bild.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); ohneRechner(); };
    var stumm = setTimeout(function () { if (!bereit) ohneRechner(); }, 15000);   // meldet sich der Worker gar nicht: Rueckfall
    if (bau) {
      bau.onmessage = function (ev) {
        var m = ev.data;
        if (m.art === "fehler") return ohneBau();
        if (m.art !== "netz" || !unterwegs[m.key]) return;
        delete unterwegs[m.key];
        var M = m.M;
        bild.postMessage({ art: "netz", key: m.key, M: M }, [M.O.buffer, M.K0.buffer, M.K.buffer, M.NORM[0].buffer, M.NORM[1].buffer]);
        fertig[m.key] = true; weiter(m.key);
      };
      bau.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); ohneBau(); };
    }
    return {
      hat: function (a) { return !!fertig[schl(a)]; },
      bild: function (a, f) {                                          // f(ergebnis) sobald das Bild gerechnet ist
        var key = schl(a), ich = this;
        if (unterwegs[key]) { (warten[key] = warten[key] || []).push(function () { ich.bild(a, f); }); return; }   // "bau" rechnet dieses Netz schon
        rueck[++nr] = f; bild.postMessage({ art: "bild", nr: nr, a: a });
      },
      vorab: function (a) {                                            // Netze eines anderen Werks im Voraus
        var key = schl(a); if (!bau || fertig[key] || unterwegs[key]) return;
        unterwegs[key] = true; bau.postMessage({ art: "bau", key: key, wie: a });
      },
      ende: function () { clearTimeout(stumm); bild.terminate(); if (bau) bau.terminate(); }
    };
  }

  // ---------------------------------------------------------------- ein Werk
  function Werk(fig) {
    var name = fig.getAttribute("data-form"), form = (window.ZFFORMEN && window.ZFFORMEN[name]) || FORMEN[name], cv = fig.querySelector("canvas");
    if (!form || !cv || !cv.getContext) return;
    var ctx = cv.getContext("2d"), buehne = null;
    var AZ0 = form.az * PI / 180, EL0 = form.el * PI / 180;
    var st = { az: AZ0, el: EL0, auto: true, modus: "3d", sichtbar: true };
    var M = null, kippAlt = null, hubAlt = null, feinAlt = null, rgbaAlt = null;   // Netze im Hauptablauf, nur ohne Worker

    function auftrag(kipp) {                                           // alles, wovon ein Bild abhaengt
      return { id: name, quelle: form.kandidat ? "k" : "f", modus: st.modus, az: st.az, el: st.el, n: alle.n, bits: alle.bits,
        kipp: kipp == null ? alle.kipp : kipp, hub: alle.hub, fein: alle.fein, kopie: alle.kopie };
    }
    function lokal(a) {                                                // der bisherige Weg im Hauptablauf
      if (feinAlt !== a.fein) {                                        // feineres Netz: mehr und kleinere Dreiecke
        M = { O: netz(form, false, a.fein), K0: netz(form, true, a.fein), K: null, NORM: [null, null] };
        M.NORM[0] = normalen(M.O); feinAlt = a.fein; kippAlt = null;
      }
      if (kippAlt !== a.kipp || hubAlt !== a.hub) { M.K = kopie(M.K0, a.kipp, a.hub); M.NORM[1] = normalen(M.K); kippAlt = a.kipp; hubAlt = a.hub; }
      var e = ergebnis(M, a, rgbaAlt); if (e.rgba) rgbaAlt = e.rgba;
      return e;
    }

    var klein = document.createElement("canvas"), kctx = klein.getContext("2d");
    function zeichne3d(rgba, n) {                                      // grobe Bildpunkte, flach schattiert (Farben: faerbe)
      if (klein.width !== n) { klein.width = n; klein.height = n; }
      kctx.putImageData(new ImageData(rgba, n, n), 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(klein, 0, 0, cv.width, cv.height);
    }
    // Das Blatt gerahmt, wie zfighting/plot3d_farbe/zfighting_bild.py (hoch) und wie im Kandidaten-Werkzeug. Masse in mm:
    // Rahmen 330, Profil 8, Fenster 190, Bildpunkt 1.05; Motiv mittig im Fenster, hoechstens 158 x 150; SAVINO fest links unten.
    // Gerechnet wird in ergebnis (zwei feste Raster, RAHMEN_N1 und RAHMEN_N2), hier nur gezeichnet.
    // Foto des echten Blatts (drucke/<id>.webp = das Fenster 190 x 190 mm aus dem Master). Geladen erst, wenn framed es braucht.
    var foto = null, fotoDa = false;
    function wieGeplottet() {
      var A = window.AUSWAHL, kp = A && A.kipp && A.kipp[name];
      return !!(A && A.drucke && A.geplottet && A.geplottet.indexOf(name) >= 0);   // seit 2026-12-13: framed zeigt nur noch das echte Blatt, Blick und Regler wirken dort nicht
    }
    function druck() {
      if (!foto) { foto = new Image(); foto.onload = function () { fotoDa = true; gemalt = null; bild(); }; foto.src = window.AUSWAHL.drucke + name + ".webp"; }
      return fotoDa;
    }
    function zeichneRahmen(team, k) {
      var B = cv.width, wand = 18, q = B / (MM.rahmen + 2 * wand), o = wand * q, i, j, a, an;
      function mm(v) { return o + v * q; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.shadowColor = "transparent"; ctx.globalAlpha = 1;
      ctx.fillStyle = "#e1e0db"; ctx.fillRect(0, 0, B, B);
      ctx.save(); ctx.shadowColor = "rgba(40,38,30,0.32)"; ctx.shadowBlur = 9 * q; ctx.shadowOffsetX = 2 * q; ctx.shadowOffsetY = 5 * q;
      ctx.fillStyle = "#1e1e20"; ctx.fillRect(mm(0), mm(0), MM.rahmen * q, MM.rahmen * q); ctx.restore();
      ctx.fillStyle = "#f9f8f4"; ctx.fillRect(mm(MM.profil), mm(MM.profil), (MM.rahmen - 2 * MM.profil) * q, (MM.rahmen - 2 * MM.profil) * q);
      var f0 = (MM.rahmen - MM.fenster) / 2, fq = MM.fenster * q;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(mm(f0 - 1.4), mm(f0 - 1.4), fq + 2.8 * q, fq + 2.8 * q);  // Schraegschnitt
      ctx.fillStyle = "#cfcdc6"; ctx.fillRect(mm(f0), mm(f0), fq, fq);                                  // Schatten der Kante
      ctx.fillStyle = "#f3f2ed"; ctx.fillRect(mm(f0 + 0.7), mm(f0 + 0.9), fq - 0.7 * q, fq - 0.9 * q);  // Blatt
      if (wieGeplottet() && druck()) {                                 // seit 2026-12-13: steht alles wie geplottet, liegt das Foto des echten Blatts im Fenster
        ctx.save(); ctx.beginPath(); ctx.rect(mm(f0 + 0.7), mm(f0 + 0.9), fq - 0.7 * q, fq - 0.9 * q); ctx.clip();
        ctx.imageSmoothingQuality = "high"; ctx.drawImage(foto, mm(f0), mm(f0), fq, fq); ctx.restore();
        return;
      }
      if (!k) return;
      var N2 = RAHMEN_N2;
      var px = MM.px, x0 = f0 + (MM.fenster - k.b * px) / 2, y0 = f0 + (MM.fenster - k.h * px) / 2, c = px * q;
      ctx.save(); ctx.beginPath(); ctx.rect(mm(f0), mm(f0), fq, fq); ctx.clip();
      ctx.lineWidth = Math.max(0.55, MM.stift * q); ctx.lineCap = "butt"; ctx.globalAlpha = 0.92;
      var X = mm(x0) - k.x0 * c, Y = mm(y0) - k.y0 * c;
      ctx.strokeStyle = ROT; ctx.beginPath();                                                           // erst Rot, dann Blau, wie am Plotter
      for (i = k.x0; i <= k.x1; i++) for (a = -1, j = k.y0; j <= k.y1 + 1; j++) {
        an = j <= k.y1 && team[j * N2 + i] === 2; if (an && a < 0) a = j;
        if (!an && a >= 0) { ctx.moveTo(X + (i + 0.5) * c, Y + a * c + c * 0.14); ctx.lineTo(X + (i + 0.5) * c, Y + j * c - c * 0.14); a = -1; }
      }
      ctx.stroke(); ctx.strokeStyle = BLAU; ctx.beginPath();
      for (j = k.y0; j <= k.y1; j++) for (a = -1, i = k.x0; i <= k.x1 + 1; i++) {
        an = i <= k.x1 && team[j * N2 + i] === 1; if (an && a < 0) a = i;
        if (!an && a >= 0) { ctx.moveTo(X + a * c + c * 0.14, Y + (j + 0.5) * c); ctx.lineTo(X + i * c - c * 0.14, Y + (j + 0.5) * c); a = -1; }
      }
      ctx.stroke();
      var e = MM.schrift / 6, sx = f0 + MM.rand, grund = f0 + MM.fenster - MM.rand;                     // Signatur
      ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.beginPath();
      function schreibe(text, x) {
        text.split("").forEach(function (z) {
          (GLYPHEN[z] || []).forEach(function (zug) { zug.forEach(function (p, n) { ctx[n ? "lineTo" : "moveTo"](mm(x + p[0] * e), mm(grund - p[1] * e)); }); });
          x += ((BREITE[z] == null ? 4 : BREITE[z]) + SPERRUNG) * e;
        });
      }
      schreibe("SAVINO", sx);
      if (form.serie) schreibe(form.serie, f0 + MM.fenster - MM.rand - schriftbreite(form.serie) * e);   // Nummer in der Serie, rechts unten
      ctx.stroke(); ctx.restore();
    }
    function zeichneStriche(team, n) {                                 // plotter: Laeufe als Striche
      var B = cv.width, c = B / n, i, j, a, an;
      ctx.clearRect(0, 0, B, B);
      ctx.lineWidth = Math.max(1, c * 0.3); ctx.lineCap = "butt";
      ctx.strokeStyle = BLAU; ctx.beginPath();
      for (j = 0; j < n; j++) {
        a = -1;
        for (i = 0; i <= n; i++) {
          an = i < n && team[j * n + i] === 1;
          if (an && a < 0) a = i;
          if (!an && a >= 0) { ctx.moveTo(a * c + c * 0.14, (j + 0.5) * c); ctx.lineTo(i * c - c * 0.14, (j + 0.5) * c); a = -1; }
        }
      }
      ctx.stroke();
      ctx.strokeStyle = ROT; ctx.beginPath();
      for (i = 0; i < n; i++) {
        a = -1;
        for (j = 0; j <= n; j++) {
          an = j < n && team[j * n + i] === 2;
          if (an && a < 0) a = j;
          if (!an && a >= 0) { ctx.moveTo((i + 0.5) * c, a * c + c * 0.14); ctx.lineTo((i + 0.5) * c, j * c - c * 0.14); a = -1; }
        }
      }
      ctx.stroke();
    }
    function zeichne(e, a) {
      if (a.modus === "rahmen") zeichneRahmen(e.team, e.k); else if (a.modus === "3d") zeichne3d(e.rgba, a.n); else zeichneStriche(e.team, a.n);
      var zeigt = a.modus === "rahmen" && fotoDa && wieGeplottet();     // druck.js oeffnet das Blatt gross, solange das Foto im Rahmen liegt
      if (zeigt !== cv.hasAttribute("data-druck")) { if (zeigt) { cv.setAttribute("data-druck", ""); cv.dispatchEvent(new CustomEvent("zfdruck", { bubbles: true })); } else cv.removeAttribute("data-druck"); }
    }
    // Ein Bild je Anzeigetakt. Hat sich seit dem letzten Bild nichts geaendert (Blick, Regler, Ansicht, Groesse), bleibt es stehen.
    // Mit Worker: hoechstens ein Auftrag zur Zeit; was sich waehrenddessen aendert, kommt mit dem naechsten Auftrag.
    var offen = false, laeuft = false, gemalt = null, hinweis = 0;
    function lage(a) { return [a.modus, a.az, a.el, a.n, a.bits, a.kipp, a.hub, a.fein, a.kopie, cv.width, fotoDa].join(" "); }
    function bild() { if (offen || !cv.clientWidth) return; offen = true; requestAnimationFrame(male); }
    function male() {
      offen = false;
      if (!cv.clientWidth) return;                                     // inzwischen verborgen: kommt beim Zeigen wieder dran
      var a = auftrag(), s = lage(a);
      if (s === gemalt) return;
      if (!RECHNER) { zeichne(lokal(a), a); gemalt = s; return; }
      if (laeuft) return;                                              // das laufende Bild ruft male wieder auf
      laeuft = true;
      if (!RECHNER.hat(a) && buehne) { clearTimeout(hinweis); hinweis = setTimeout(function () { buehne.classList.add("rechnet"); }, 400); }   // Netz wird erst gerechnet
      RECHNER.bild(a, function (e) {
        laeuft = false; clearTimeout(hinweis); if (buehne) buehne.classList.remove("rechnet");
        if (a.modus === st.modus) { zeichne(e, a); gemalt = lage(a); }
        if (!offen) male();
      });
    }
    function groesse() {
      var rahmen = st.modus === "rahmen", b = Math.round(cv.clientWidth * Math.min(window.devicePixelRatio || 1, rahmen ? 3 : 2));
      if (b <= 0) return;                                              // verstecktes Werk
      cv.style.imageRendering = rahmen ? "auto" : "";
      if (cv.width !== b) { cv.width = b; cv.height = b; gemalt = null; }   // neue Groesse leert die Leinwand
      bild();
    }

    // Bedienung
    var zieh = null;
    cv.addEventListener("pointerdown", function (e) {
      if (st.modus === "rahmen") return;                               // das gerahmte Blatt dreht nicht
      zieh = { x: e.clientX, y: e.clientY, az: st.az, el: st.el }; st.auto = false;
      cv.setPointerCapture(e.pointerId); cv.classList.add("zieht");
    });
    cv.addEventListener("pointermove", function (e) {
      if (!zieh) return;
      if (st.modus === "rahmen" && !zieh.los) { if (Math.hypot(e.clientX - zieh.x, e.clientY - zieh.y) < 7) return; zieh.los = true; }   // ein Tippen aufs gerahmte Blatt dreht nicht
      var k = 3.2 / cv.clientWidth;
      st.az = zieh.az - (e.clientX - zieh.x) * k;
      st.el = Math.max(-1.45, Math.min(1.45, zieh.el + (e.clientY - zieh.y) * k));
      bild();
    });
    function los() { if (zieh) st.auto = st.modus !== "rahmen"; zieh = null; cv.classList.remove("zieht"); }      // nach dem Loslassen dreht es weiter
    cv.addEventListener("pointerup", los); cv.addEventListener("pointercancel", los);
    cv.tabIndex = 0;
    cv.addEventListener("keydown", function (e) {
      var d = { ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
      if (!d || st.modus === "rahmen") return;
      e.preventDefault(); st.az += d[0]; st.el = Math.max(-1.45, Math.min(1.45, st.el + d[1])); bild();
    });
    var knoepfe = fig.querySelectorAll("[data-modus]");
    function modus(m) {
      if (m === "rahmen") { st.az = AZ0; st.el = EL0; st.auto = false; } else if (st.modus === "rahmen") st.auto = true;   // das gerahmte Blatt steht in der Standardansicht still
      st.modus = m;
      for (var i = 0; i < knoepfe.length; i++) knoepfe[i].setAttribute("aria-pressed", knoepfe[i].getAttribute("data-modus") === m ? "true" : "false");
      groesse(); bild();
    }
    for (var b = 0; b < knoepfe.length; b++) knoepfe[b].addEventListener("click", function () { var m = this.getAttribute("data-modus"); werke.forEach(function (w) { w.modus(m); }); });   // die Ansicht gilt fuer alle Werke
    feld(fig, werke.length);
    if (cv.parentNode && cv.parentNode.classList.contains("buehne")) buehne = cv.parentNode;
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { st.sichtbar = es[0].isIntersecting; }, { rootMargin: "100px" }).observe(cv);

    if (window.ResizeObserver) new ResizeObserver(groesse).observe(cv);          // die Buehne passt sich dem Fenster an
    werke.push({ name: name,                                            // name, blick, setze: fuer das Abgleich-Werkzeug (zfighting/quellen/baue_abbildungen.py)
      blick: function () { return [st.az * 180 / PI, st.el * 180 / PI]; },
      setze: function (az, el, merken) { if (merken) { AZ0 = az * PI / 180; EL0 = el * PI / 180; } st.az = az * PI / 180; st.el = el * PI / 180; st.auto = false; bild(); },
      dreht: function (an) { if (an == null) return st.auto; st.auto = !!an; },
      bild: bild, groesse: groesse, modus: modus, heim: function () { st.az = AZ0; st.el = EL0; st.auto = st.modus !== "rahmen"; }, schritt: function () { if (st.auto && st.sichtbar) { st.az += 0.006; bild(); } },
      // seit 2026-12-12: Rechner-Worker
      neustart: function () { laeuft = false; gemalt = null; clearTimeout(hinweis); if (buehne) buehne.classList.remove("rechnet"); bild(); },   // Rueckfall in den Hauptablauf
      vorab: function () { if (!RECHNER) return; var kp = window.AUSWAHL && window.AUSWAHL.kipp && window.AUSWAHL.kipp[name]; RECHNER.vorab(auftrag(kp)); },   // mit dem copy rotated, das das Werk beim Zeigen bekommt
      fertig: function () { return gemalt !== null && !laeuft && !offen; },
      bereit: function () { return new Promise(function (r) { (function p() { if (!offen && !laeuft && (!cv.clientWidth || lage(auftrag()) === gemalt)) r(); else setTimeout(p, 10); })(); }); } });   // fuer Pruefungen: das Bild zum jetzigen Stand ist gezeichnet
    groesse();
  }

  var figs = document.querySelectorAll("figure.werk[data-form]");
  if (figs.length) RECHNER = Rechner();
  for (var i = 0; i < figs.length; i++) Werk(figs[i]);
  function ziffer() {                                                  // Hoehe der Ziffern in ganzen Pixeln -> Kantenlaenge des Quadrats (.marke)
    try {
      var st = getComputedStyle(document.body), c = document.createElement("canvas").getContext("2d");
      c.font = st.fontSize + " " + st.fontFamily;
      var h = Math.round(c.measureText("0").actualBoundingBoxAscent);
      if (h > 4) document.documentElement.style.setProperty("--ziffer", h + "px");
    } catch (e) {}
  }
  function messeAlle() { ziffer(); masse.forEach(function (m) { m(); }); }
  window.addEventListener("resize", function () { werke.forEach(function (w) { w.groesse(); }); messeAlle(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(messeAlle);

  window.ZFWERKE = werke;
  window.ZFKERN = KERN;                                                // die Rechnung ohne Werk (Pruefung Worker gegen Hauptablauf)
  KERN.mitWorker = function () { return !!RECHNER; };                // rechnet die Seite gerade im Worker?
  window.ZFSTELL = function (w) { for (var k in w) if (k in alle) alle[k] = w[k]; neu(); return alle; };   // Regler von aussen setzen (embed_loop.html, seit 2026-12-03)
  // ---------------------------------------------------------------- ein Werk zur Zeit, Wechsel mit Pfeilen, Adresse #name
  var blaetter = [];
  for (i = 0; i < figs.length; i++) {
    var art = figs[i].closest("article"), kopf = figs[i].querySelector("figcaption > span");
    if (art && kopf) blaetter.push({ art: art, name: figs[i].getAttribute("data-form"), titel: kopf.textContent, kopf: kopf });
  }
  var zuletztWerk = -1;
  function zeige(k, fokus) {
    k = (k + blaetter.length) % blaetter.length;
    blaetter.forEach(function (b, j) { b.art.hidden = j !== k; });
    var kp = window.AUSWAHL && window.AUSWAHL.kipp && window.AUSWAHL.kipp[blaetter[k].name];   // seit 2026-11-29: jedes Werk bringt sein copy rotated mit, der Regler bleibt offen
    if (kp != null && zuletztWerk !== k) { alle.kipp = kp; felder.forEach(function (f) { f(); }); }
    zuletztWerk = k;
    werke.forEach(function (w) { w.groesse(); }); messeAlle();
    if (fokus) { var kn = blaetter[k].art.querySelectorAll(".wahl button")[fokus > 0 ? 1 : 0]; if (kn) kn.focus(); }
    try { if (location.hash !== "#" + blaetter[k].name) history.replaceState(null, "", "#" + blaetter[k].name); } catch (e) {}
    vorab(k);
  }
  // Netze der Nachbarn im Voraus (seit 2026-12-12): erst wenn das gezeigte Werk sein Bild hat, dann das naechste und das vorige.
  var vorabZeit = 0;
  function werkNamens(n) { for (var j = 0; j < werke.length; j++) if (werke[j].name === n) return werke[j]; return null; }
  function vorab(k) {
    clearTimeout(vorabZeit);
    if (!RECHNER || blaetter.length < 2) return;
    var w = werkNamens(blaetter[k].name), n = blaetter.length;
    (function warte() {
      vorabZeit = setTimeout(function () {
        if (!RECHNER) return;
        if (w && !w.fertig()) return warte();
        [1, -1].forEach(function (r) { var x = werkNamens(blaetter[(k + r + n) % n].name); if (x && x !== w) x.vorab(); });
      }, 800);
    })();
  }
  function ausAdresse() {
    var k = 0; blaetter.forEach(function (b, j) { if ("#" + b.name === location.hash) k = j; });
    zeige(k, 0);
  }
  if (blaetter.length > 1) {
    blaetter.forEach(function (b, k) {
      var wahl = el("span", "", "wahl"), n = blaetter.length;
      [[-1, "←"], [1, "→"]].forEach(function (r) {
        var kn = el("button", r[1]); kn.type = "button";
        kn.setAttribute("aria-label", "show " + blaetter[(k + r[0] + n) % n].titel);
        kn.addEventListener("click", function () { zeige(k + r[0], r[0]); });
        wahl.appendChild(kn);
      });
      var nr = b.kopf.parentNode.querySelector(".nr");
      b.kopf.parentNode.insertBefore(wahl, b.kopf); wahl.appendChild(b.kopf); if (nr) wahl.appendChild(nr);
    });
    window.addEventListener("hashchange", ausAdresse);
    ausAdresse();
  } else if (blaetter.length === 1) {                                // ein einzelnes Werk (About-Seite): sein copy rotated, ohne Adresse
    var kp1 = window.AUSWAHL && window.AUSWAHL.kipp && window.AUSWAHL.kipp[blaetter[0].name];
    if (kp1 != null) { alle.kipp = kp1; neu(); }
  }

  // Langsame Drehung in einzelnen Schritten (rund acht Bilder pro Sekunde). Pausiert beim Ziehen und ausserhalb des Sichtfelds.
  var ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!ruhig) setInterval(function () { if (!document.hidden) werke.forEach(function (w) { w.schritt(); }); }, 125);
})();
