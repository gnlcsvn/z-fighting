// Rechenkern der Demo: dieselbe Rechnung wie serie/baue_plot.mjs (Stand 2026-12-13), nur dass Zoom und Lage des Motivs
// in der geplotteten Ansicht einmal bestimmt und dann festgehalten werden, damit die Figur beim Drehen an Ort bleibt.
(function () {
  var NEAR = 6, FAR = 400, GRAD = 1, TOL = 4e-3, DIST = 75.6, RADIUS = 23.5, PI = Math.PI, BITS = 16;
  var MM = { fenster: 190, px: 1.05, motiv: 160 }, FX = 10, FY = 53.5, N1 = 160, N2 = 216, RAND = 0.30;
  function drehe(V, achse, grad) {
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
  function kamera(n, zoom, az, el) {                                   // Kameraparameter, Ausdruecke wie bisher in projiziere()
    var ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    var ex = DIST * ce * ca, ey = DIST * ce * sa, ez = DIST * se, fx = -ce * ca, fy = -ce * sa, fz = -se;
    var rx = fy, ry = -fx, rl = Math.hypot(rx, ry); rx /= rl; ry /= rl;
    var ux = ry * fz, uy = -rx * fz, uz = rx * fy - ry * fx;
    var F = (zoom || 1) * (n / 2 - 1.5) * Math.sqrt(DIST * DIST - RADIUS * RADIUS) / RADIUS;
    return { ex: ex, ey: ey, ez: ez, fx: fx, fy: fy, fz: fz, rx: rx, ry: ry, ux: ux, uy: uy, uz: uz, F: F, v: false, dr: 0, du: 0, df: 0 };
  }
  // Drehpunkt: gedreht wird um die Mitte c des Koerpers (Begrenzungsquader aller Netzpunkte, Original und Kopie), nicht um den Ursprung.
  // p_cam = R p - (R c - R_home c): der Punkt c bleibt im Kameraraum dort, wo er in der geplotteten Lage ist. In der geplotteten Lage
  // (az, el gleich) ist der Zusatz null und v bleibt false: dann rechnet projiziere() genau wie vorher.
  function kameraUm(n, zoom, az, el, c, haz, hel) {
    var cam = kamera(n, zoom, az, el);
    if (!c || (az === haz && el === hel)) return cam;
    var h = kamera(n, zoom, haz, hel), qx = c[0] - cam.ex, qy = c[1] - cam.ey, qz = c[2] - cam.ez, hx = c[0] - h.ex, hy = c[1] - h.ey, hz = c[2] - h.ez;
    cam.dr = (qx * cam.rx + qy * cam.ry) - (hx * h.rx + hy * h.ry);
    cam.du = (qx * cam.ux + qy * cam.uy + qz * cam.uz) - (hx * h.ux + hy * h.uy + hz * h.uz);
    cam.df = (qx * cam.fx + qy * cam.fy + qz * cam.fz) - (hx * h.fx + hy * h.fy + hz * h.fz);
    cam.v = true; return cam;
  }
  function mitte(O, K) {                                               // Mitte des Begrenzungsquaders aller Netzpunkte
    var lo = [1e300, 1e300, 1e300], hi = [-1e300, -1e300, -1e300], i, k;
    [O.u, K.u].forEach(function (U) { for (i = 0; i < U.length; i += 3) for (k = 0; k < 3; k++) { if (U[i + k] < lo[k]) lo[k] = U[i + k]; if (U[i + k] > hi[k]) hi[k] = U[i + k]; } });
    return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  }
  // Ein Netz (Dreieckssuppe, 9 Zahlen je Dreieck) in gleiche Ecken zusammenlegen: u = verschiedene Ecken, i = Nummer je Dreiecksecke.
  // Gleich heisst bitgleich, jede Ecke wird also fuer jede Ansicht genau so projiziert wie vorher, nur einmal statt rund sechsmal.
  function vorbereite(V) {
    var nv = V.length / 3, gr = 1, i, j, h, m, u32 = new Uint32Array(V.buffer, V.byteOffset, V.length * 2), uU;
    while (gr < nv * 2) gr <<= 1;
    var tab = new Int32Array(gr).fill(-1), U = new Float64Array(V.length), idx = new Int32Array(nv), nu = 0, msk = gr - 1; uU = new Uint32Array(U.buffer);
    for (i = 0; i < nv; i++) {
      var a = u32[6 * i], b = u32[6 * i + 1], c = u32[6 * i + 2], d = u32[6 * i + 3], e = u32[6 * i + 4], f = u32[6 * i + 5];
      h = Math.imul(a, 0x9E3779B1) ^ Math.imul(b + 0x7F4A7C15, 0x85EBCA6B) ^ Math.imul(c, 0xC2B2AE35) ^ Math.imul(d + 0x165667B1, 0x27D4EB2F) ^ Math.imul(e, 0x9E3779B1) ^ Math.imul(f + 0x2545F491, 0x85EBCA6B);
      h = (h ^ (h >>> 15)) & msk;
      for (;;) {
        j = tab[h];
        if (j < 0) { tab[h] = nu; U[3 * nu] = V[3 * i]; U[3 * nu + 1] = V[3 * i + 1]; U[3 * nu + 2] = V[3 * i + 2]; idx[i] = nu++; break; }
        if (uU[6 * j] === a && uU[6 * j + 1] === b && uU[6 * j + 2] === c && uU[6 * j + 3] === d && uU[6 * j + 4] === e && uU[6 * j + 5] === f) { idx[i] = j; break; }
        h = (h + 1) & msk;
      }
    }
    for (i = 0; i < nv; i++) idx[i] *= 3;                                // Nummern gleich mal drei: Anfang der Ecke in p
    return { u: U.slice(0, 3 * nu), nu: nu, i: idx, p: new Float64Array(3 * nu) };   // i: Anfang (Nummer mal 3) der Ecke in p, je Dreiecksecke
  }
  function projiziere(M, n, cam) {                                     // x, y, 1/z je verschiedener Ecke, Ausdruecke wie in der frueheren Fassung
    var dr = cam.dr, du = cam.du, df = cam.df, um = cam.v;
    var U = M.u, out = M.p, ex = cam.ex, ey = cam.ey, ez = cam.ez, fx = cam.fx, fy = cam.fy, fz = cam.fz, rx = cam.rx, ry = cam.ry, ux = cam.ux, uy = cam.uy, uz = cam.uz, F = cam.F, m = n / 2;
    for (var i = 0, o = 0; o < U.length; i++, o += 3) {
      var qx = U[o] - ex, qy = U[o + 1] - ey, qz = U[o + 2] - ez, z = qx * fx + qy * fy + qz * fz;
      if (um) { z -= df; out[o] = m + F * (qx * rx + qy * ry - dr) / z; out[o + 1] = m - F * (qx * ux + qy * uy + qz * uz - du) / z; out[o + 2] = 1 / z; continue; }
      out[o] = m + F * (qx * rx + qy * ry) / z; out[o + 1] = m - F * (qx * ux + qy * uy + qz * uz) / z; out[o + 2] = 1 / z;
    }
  }
  // Rasterer. Rechnet je Pixel dieselben Ausdruecke wie die frueheren zwei Durchgaenge (Stand vor 2026-12-13, pruef/kern_vor_tempo.js), spart aber drumherum:
  // Durchgang 1 (hoechste Tiefe je Pixel) sammelt zugleich alle Treffer (Pixel, w, Tiefenwert) in wiederverwendeten Puffern, Durchgang 2 geht nur noch
  // diese Treffer in derselben Reihenfolge durch. Die Begrenzung eines Dreiecks reicht nur bis zu den Pixelmitten (Rand 1e-6), Dreiecke ohne Pixelmitte
  // fallen vor jeder weiteren Rechnung heraus (bei Sarti rund 90 %). Die Konstanten fuer Durchgang 2 werden erst beim ersten Treffer eines Dreiecks gebildet.
  var H = { cap: 0, k: null, w: null, v: null };
  function wachse() {
    var c = H.cap ? H.cap * 2 : 1 << 18, k = new Int32Array(c), w = new Float64Array(c), v = new Float64Array(c);
    if (H.cap) { k.set(H.k); w.set(H.w); v.set(H.v); }
    H.cap = c; H.k = k; H.w = w; H.v = v;
  }
  var EPS = 1e-6;
  // Durchgang 1 fuer einen Koerper, haengt Treffer ab Nummer nh an, gibt die neue Anzahl zurueck
  function sammle(M, n, P, nh) {
    var C = (Math.pow(2, BITS) - 1) / (1 / NEAR - 1 / FAR), q = Math.pow(2, GRAD), wmax = P.wmax;
    if (!H.cap) wachse();
    var hk = H.k, hw = H.w, hv = H.v, cap = H.cap;
    var I = M.i, PP = M.p;
    for (var t = 0; t < I.length; t += 3) {
      var ia = I[t], ib = I[t + 1], ic = I[t + 2];
      var ax = PP[ia], bx = PP[ib], cx = PP[ic];
      var mnx = Math.min(Math.min(ax, bx), cx), mxx = Math.max(Math.max(ax, bx), cx);
      var x0 = Math.max(0, Math.ceil(mnx - 0.5 - EPS)), x1 = Math.min(n - 1, Math.floor(mxx - 0.5 + EPS));
      if (x1 < x0) continue;
      var ay = PP[ia + 1], by = PP[ib + 1], cy = PP[ic + 1];
      var mny = Math.min(Math.min(ay, by), cy), mxy = Math.max(Math.max(ay, by), cy);
      var y0 = Math.max(0, Math.ceil(mny - 0.5 - EPS)), y1 = Math.min(n - 1, Math.floor(mxy - 0.5 + EPS));
      if (y1 < y0) continue;
      var fl = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(fl) < 1e-9) continue;
      var gx = 0, gy = 0, GX = 0, GY = 0, WA = 0, apx = 0, apy = 0, fertig = false, inv = 1 / fl, bax = bx - ax, bay = by - ay, cax = cx - ax, cay = cy - ay;
      // Pixel zeilenweise wie bisher, aber in einer einzigen Schleife (die meisten Dreiecke haben nur ein bis zwei Pixelmitten)
      var i = x0, j = y0, py = j + 0.5, pyay = py - ay, jn = j * n, rest = (x1 - x0 + 1) * (y1 - y0 + 1);
      while (rest-- > 0) {
        var px = i + 0.5, pxax = px - ax;
        var e1 = (bax * pyay - pxax * bay) * inv, e2 = (pxax * cay - cax * pyay) * inv;
        if (((e1 < 0) | (e2 < 0) | (e1 + e2 > 1)) === 0) {
          var k = jn + i;
          if (!fertig) {                                                // erster Treffer: Tiefenverlauf (gx, gy) und Konstanten fuer Durchgang 2
            fertig = true;
            var aw = PP[ia + 2], bw = PP[ib + 2], cw = PP[ic + 2];
            gx = ((bw - aw) * (cy - ay) - (cw - aw) * (by - ay)) / fl; gy = ((cw - aw) * (bx - ax) - (bw - aw) * (cx - ax)) / fl;
            GX = -gx * C; GY = -gy * C; apx = Math.round(ax); apy = Math.round(ay);
            WA = Math.round(((1 / NEAR - aw) * C + GX * (apx - ax) + GY * (apy - ay)) * q) / q;
            GX = Math.round(GX * q) / q; GY = Math.round(GY * q) / q;
          }
          var w = aw + gx * (px - ax) + gy * (py - ay);
          if (w > wmax[k]) wmax[k] = w;
          if (nh === cap) { wachse(); hk = H.k; hw = H.w; hv = H.v; cap = H.cap; }
          hk[nh] = k; hw[nh] = w; hv[nh] = Math.floor(WA + GX * (px - apx) + GY * (py - apy)); nh++;
        }
        if (++i > x1) { i = x0; j++; py = j + 0.5; pyay = py - ay; jn = j * n; }
      }
    }
    return nh;
  }
  function raster2(O, Kp, n, P, cam) {
    projiziere(O, n, cam); projiziere(Kp, n, cam);
    var grenze = 1 / (1 + TOL), nh0 = sammle(O, n, P, 0), nh = sammle(Kp, n, P, nh0), hk = H.k, hw = H.w, hv = H.v, wmax = P.wmax, best = P.best, team = P.team;
    for (var h = 0; h < nh; h++) {
      var k = hk[h];
      if (hw[h] > wmax[k] * grenze && hv[h] < best[k]) { best[k] = hv[h]; team[k] = h < nh0 ? 1 : 2; }
    }
  }
  var puffer = {};
  function rechne(O, Kp, n, zoom, az, el, c, haz, hel) {
    var P = puffer[n] || (puffer[n] = { wmax: new Float64Array(n * n), best: new Float64Array(n * n), team: new Uint8Array(n * n) });
    P.wmax.fill(0); P.best.fill(Infinity); P.team.fill(0);
    raster2(O, Kp, n, P, kameraUm(n, zoom, az, el, c, haz, hel));
    return P.team;
  }
  function kasten(team, n) {
    var x0 = n, x1 = -1, y0 = n, y1 = -1;
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) if (team[j * n + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    return x1 < 0 ? null : { x0: x0, x1: x1, y0: y0, y1: y1, b: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  // Ein Blatt vorbereiten: Netze, Zoom und Lage wie in der Plotdatei
  function blatt(kandidat, ein) {
    var az = ein.az * PI / 180, el = ein.el * PI / 180;
    var O = vorbereite(window.ZFNETZ(kandidat, false, 1)), Kp = vorbereite(drehe(window.ZFNETZ(kandidat, true, 1), [0.3, 1, 0.6], ein.copy_rotated));
    var k = kasten(rechne(O, Kp, N1, 1, az, el), N1);
    var zoom = Math.min((MM.motiv - 2) / k.b, (MM.motiv - 10) / k.h) * (N1 / 2 - 1.5) / (N2 / 2 - 1.5);
    k = kasten(rechne(O, Kp, N2, zoom, az, el), N2);
    var c = MM.px;
    return { O: O, K: Kp, c: mitte(O, Kp), zoom: zoom, az: az, el: el, X: FX + (MM.fenster - k.b * c) / 2 - k.x0 * c, Y: FY + (MM.fenster - k.h * c) / 2 - k.y0 * c };
  }
  // Striche in mm (hochkant) fuer einen Blick: {rot: Float32Array [x0,y0,x1,y1,...], blau: ...}, rot senkrecht, blau waagrecht
  // Drehung der Netzpunkte um die z-Achse der Welt (bei der Schraubenflaeche ihre eigene Achse), th im Bogenmass; Ausgabe wie vorbereite (eigene u, gleiche Zuordnung)
  function dreheZ(M, th) {
    var c = Math.cos(th), s = Math.sin(th), U = M.u, V = new Float64Array(U.length), o;
    for (o = 0; o < U.length; o += 3) { V[o] = c * U[o] - s * U[o + 1]; V[o + 1] = s * U[o] + c * U[o + 1]; V[o + 2] = U[o + 2]; }
    var R = {}, k; for (k in M) R[k] = M[k]; R.u = V; return R;
  }
  // achse "z": az ist dann home-az plus Drehwinkel th des Objekts um seine z-Achse, el wird ignoriert; bei th = 0 genau die geplottete Lage (derselbe Weg wie ohne achse).
  function striche(B, az, el, achse) {
    var O = B.O, K = B.K, c0 = B.c;
    if (achse === "z" && az !== B.az) { var th = az - B.az; O = dreheZ(B.O, th); K = dreheZ(B.K, th); az = B.az; el = B.el; }
    else if (achse === "z") { el = B.el; }
    var team = rechne(O, K, N2, B.zoom, az, el, B.c, B.az, B.el), n = N2, c = MM.px, X = B.X, Y = B.Y, rot = [], blau = [], i, j, a, an;
    for (i = 0; i < n; i++) for (a = -1, j = 0; j <= n; j++) {
      an = j < n && team[j * n + i] === 2; if (an && a < 0) a = j;
      if (!an && a >= 0) { rot.push(X + (i + 0.5) * c, Y + a * c + RAND, X + (i + 0.5) * c, Y + j * c - RAND); a = -1; }
    }
    for (j = 0; j < n; j++) for (a = -1, i = 0; i <= n; i++) {
      an = i < n && team[j * n + i] === 1; if (an && a < 0) a = i;
      if (!an && a >= 0) { blau.push(X + a * c + RAND, Y + (j + 0.5) * c, X + i * c - RAND, Y + (j + 0.5) * c); a = -1; }
    }
    return { rot: rot, blau: blau };
  }
  window.KERN = { blatt: blatt, striche: striche, MM: MM };
})();
