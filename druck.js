/* z-fighting: das echte Blatt gross.
   In der Ansicht framed liegt das Foto des Blatts im Rahmen (zf.js, Merkmal data-druck am Canvas). Ein Tippen darauf holt das
   ganze Blatt aus dem Rahmen: es waechst vom Fenster des Passepartouts auf Bildschirmgroesse. Tippen aufs Blatt geht nah heran
   (ziehen verschiebt, zwei Finger oder Rad aendern die Groesse); Tippen daneben, das x, Escape oder Wegziehen legt es zurueck.
   Enter auf dem Canvas oeffnet es ebenfalls. Unten stehen Name, Material und Links zur vollen Aufloesung (prints/ im Repo, TIFF
   in der Release "prints").
   Bilder: drucke/blatt/<id>.webp (ganzes Blatt, 1400 px), drucke/voll/<id>.webp (3060 px, erst beim Herangehen).
   Mit echt.js (nur wenn die Seite window.ZFECHT setzt, zurzeit echt_test.html, und erst wenn es geladen ist): kein Zoom, kein Wegziehen; Ziehen auf
   dem Blatt dreht die Figur (echt.js malt in eine Leinwand ueber dem Bild, solange gedreht ist), Tippen daneben, das x oder Escape schliesst,
   solange gedreht ist, steht statt "plotted with an AxiDraw V3" der Knopf zur Rueckfahrt (gleich lang, die Bildunterschrift bleibt gleich hoch). Das Tippen auf den Rahmen erkennt dann echt.js und ruft ZFDRUCK.oeffne. */
(function () {
  "use strict";
  var A = window.AUSWAHL;
  if (!A || !A.drucke) return;
  var BL = 204, BH = 288.4667;                                         // Ausschnitt des Masters in mm
  var F = { l: 7 / BL, t: (53.5 - 4.2667) / BH, w: 190 / BL, h: 190 / BH };   // Fenster des Passepartouts im Master
  var RUHE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var DAUER = RUHE ? 0 : 560, vorrat = {}, offen = null;
  var ECHT = window.ZFECHT || null;
  function echt() { return ECHT && ECHT.an ? ECHT : null; }

  function lade(id) { if (!vorrat[id]) { vorrat[id] = new Image(); vorrat[id].decoding = "async"; vorrat[id].src = A.drucke + "blatt/" + id + ".webp"; } return vorrat[id]; }
  function fenster(cv) { var r = cv.getBoundingClientRect(), q = r.width / 366; return { x: r.left + 88 * q, y: r.top + 88 * q, s: 190 * q }; }
  function idVon(cv) { var f = cv.closest("[data-form]"); return f && f.getAttribute("data-form"); }

  document.addEventListener("zfdruck", function (e) { var id = idVon(e.target); if (id) lade(id); });

  var tipp = null;
  document.addEventListener("pointerdown", function (e) {
    tipp = null;
    var cv = e.target;
    if (offen || !cv || cv.tagName !== "CANVAS" || !cv.hasAttribute("data-druck")) return;
    if (echt()) return;                                                // echt.js: Ziehen dreht, das Tippen erkennt echt.js
    var f = fenster(cv);
    if (e.clientX < f.x || e.clientY < f.y || e.clientX > f.x + f.s || e.clientY > f.y + f.s) return;
    tipp = { x: e.clientX, y: e.clientY, cv: cv }; lade(idVon(cv));
  }, true);
  document.addEventListener("pointerup", function (e) {
    var t = tipp; tipp = null;
    if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 6 || !t.cv.hasAttribute("data-druck")) return;
    oeffne(t.cv);
  }, true);
  document.addEventListener("keydown", function (e) {
    if (offen && e.key === "Escape") { e.preventDefault(); schliesse(); return; }
    if (offen && offen.echt && echt() && echt().taste(e.key)) { e.preventDefault(); return; }   // Pfeiltasten drehen
    var cv = e.target;
    if (!offen && e.key === "Enter" && cv && cv.tagName === "CANVAS" && cv.hasAttribute("data-druck")) { e.preventDefault(); oeffne(cv, true); }   // ohne preventDefault drueckt dasselbe Enter gleich das x, das den Fokus bekommt
  });
  window.addEventListener("hashchange", function () { if (offen) schliesse(true); });
  if (ECHT) window.ZFDRUCK = { oeffne: function (cv) { if (!offen) oeffne(cv); } };   // fuer echt.js (Tippen auf den Rahmen)

  function oeffne(cv, tasten) {
    var id = idVon(cv), bild = lade(id);
    if (!bild.complete || !bild.naturalWidth) { bild.addEventListener("load", function () { if (!offen && cv.hasAttribute("data-druck")) oeffne(cv, tasten); }, { once: true }); return; }
    var el = document.createElement("div"); el.className = "druck"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "print");
    var img = document.createElement("img"); img.alt = ""; img.draggable = false; img.src = bild.src;
    var zu = document.createElement("button"); zu.type = "button"; zu.className = "druck-zu"; zu.textContent = "\u00d7"; zu.setAttribute("aria-label", "close");
    var nr = (A.ids || []).indexOf(id) + 1, datei = (nr < 10 ? "0" : "") + nr + "_" + id, fuss = document.createElement("p"); fuss.className = "druck-fuss";
    var form = window.ZFFORMEN && window.ZFFORMEN[id], zeile = function (klasse, text) { var e = document.createElement("span"); e.className = klasse; e.textContent = text; fuss.appendChild(e); return e; };
    zeile("druck-name", (form && form.serie ? form.serie + "  " : "") + (form && form.kandidat ? form.kandidat.name : id));   // Bildunterschrift: Name, Material, Geraet
    zeile("", "Pigma Micron 03 on Hahnem\u00fchle Bristol, 250 g/m\u00b2, A4");
    var geraet = zeile("", "plotted with an AxiDraw V3");
    var voll = nr ? zeile("druck-voll", "full resolution:") : null;
    if (voll) voll.insertAdjacentHTML("beforeend", '<a href="prints/' + datei + '.jpg" target="_blank" rel="noopener">jpg, 10 MB</a> <a href="https://github.com/gnlcsvn/z-fighting/releases/download/prints/' + datei + '.tif" rel="noopener">tiff, 67 MB</a>');
    var E = echt(), ecv = null, knopf = null;
    if (E) {                                                           // echt.js: Leinwand ueber dem Bild; solange gedreht ist, steht statt "plotted with ..." der Knopf zur Rueckfahrt
      el.classList.add("echt"); ecv = document.createElement("canvas"); ecv.className = "druck-echt"; ecv.setAttribute("aria-hidden", "true"); ecv.style.visibility = "hidden";
      knopf = document.createElement("button"); knopf.type = "button"; knopf.className = "druck-zurueck"; knopf.textContent = E.TEXT;
      knopf.addEventListener("click", function () { E.zurueck(); });
    }
    el.appendChild(img); if (ecv) el.appendChild(ecv); el.appendChild(zu); el.appendChild(fuss); document.body.appendChild(el);
    offen = { el: el, img: img, cv: cv, id: id, s: 1, x: 0, y: 0, nah: false, voll: false, zug: null, zeiger: {}, zuletzt: tasten ? cv : null, echt: ecv, bild: bild };
    masse(); stelle(start(), false);
    if (E) E.gross({ cv: ecv, bild: bild, el: el, knopf: knopf, zeile: geraet });
    img.getBoundingClientRect();                                       // Anfangslage festhalten, dann gleiten
    el.classList.add("da"); stelle({ s: 1, x: 0, y: 0, klipp: 0 }, true);
    zu.addEventListener("click", function () { schliesse(); });
    el.addEventListener("pointerdown", unten); el.addEventListener("pointermove", bewegt);
    el.addEventListener("pointerup", oben); el.addEventListener("pointercancel", oben);
    el.addEventListener("wheel", rad, { passive: false });
    window.addEventListener("resize", neuMasse);
    if (tasten) zu.focus({ preventScroll: true });
  }

  // Grundlage: das Blatt eingepasst (W x H bei L, T). s, x, y beziehen sich darauf.
  function masse() {
    var z = offen, vw = window.innerWidth, vh = window.innerHeight, m = vw < 640 ? 10 : 28, oben = vw < 640 ? 44 : 28, unten = (z.el.querySelector(".druck-fuss").offsetHeight || 40) + 6;   // unten steht die Bildunterschrift
    z.H = Math.min(vh - oben - unten, (vw - 2 * m) / (BL / BH)); z.W = z.H * BL / BH;
    z.L = (vw - z.W) / 2; z.T = oben + (vh - oben - unten - z.H) / 2;
    z.img.style.width = z.W + "px"; z.img.style.height = z.H + "px"; z.img.style.left = z.L + "px"; z.img.style.top = z.T + "px";
    z.max = Math.max(2, Math.min(3060 / z.W, 6));
    if (z.echt) {                                                      // Leinwand von echt.js: gleiche Lage, hoechstens 8 px/mm (so fein sind Papier und Tinte)
      var b = Math.min(1632, Math.round(z.W * Math.min(window.devicePixelRatio || 1, 3)));
      if (z.echt.width !== b) { z.echt.width = b; z.echt.height = Math.round(b * BH / BL); }
      z.echt.style.width = z.W + "px"; z.echt.style.height = z.H + "px"; z.echt.style.left = z.L + "px"; z.echt.style.top = z.T + "px";
    }
  }
  function neuMasse() { if (!offen) return; masse(); stelle(klemme({ s: offen.s, x: offen.x, y: offen.y, klipp: 0 }), false); if (offen.echt && echt()) echt().grossNeu(); }
  function start() {                                                   // Lage, in der das Fenster des Blatts genau auf dem Fenster im Rahmen liegt
    var z = offen, f = fenster(z.cv), s = f.s / (F.w * z.W);
    return { s: s, x: f.x - F.l * z.W * s - z.L, y: f.y - F.t * z.H * s - z.T, klipp: 1 };
  }
  function stelle(p, gleiten) {
    var z = offen;
    z.s = p.s; z.x = p.x; z.y = p.y;
    z.img.style.transition = gleiten && DAUER ? "transform " + DAUER + "ms cubic-bezier(.2,.75,.15,1), clip-path " + DAUER + "ms cubic-bezier(.2,.75,.15,1)" : "none";
    z.img.style.transform = "translate(" + p.x + "px," + p.y + "px) scale(" + p.s + ")";
    var k = p.klipp;
    z.img.style.clipPath = "inset(" + (F.t * 100 * k) + "% " + ((1 - F.l - F.w) * 100 * k) + "% " + ((1 - F.t - F.h) * 100 * k) + "% " + (F.l * 100 * k) + "%)";
    if (z.echt) { z.echt.style.transition = z.img.style.transition; z.echt.style.transform = z.img.style.transform; z.echt.style.clipPath = z.img.style.clipPath; }
  }
  function klemme(p) {                                                 // das Blatt bleibt im Bild: mittig, solange es kleiner ist, sonst bis an den Rand
    var z = offen, vw = window.innerWidth, vh = window.innerHeight, w = z.W * p.s, h = z.H * p.s;
    p.s = Math.max(1, Math.min(z.max, p.s)); w = z.W * p.s; h = z.H * p.s;
    if (p.s <= 1.001) { p.s = 1; p.x = 0; p.y = 0; return p; }
    p.x = w <= vw ? (vw - w) / 2 - z.L : Math.min(-z.L, Math.max(vw - w - z.L, p.x));
    p.y = h <= vh ? (vh - h) / 2 - z.T : Math.min(-z.T, Math.max(vh - h - z.T, p.y));
    return p;
  }
  function um(px, py, s) {                                             // neue Groesse s, der Punkt (px, py) des Bildschirms bleibt stehen
    var z = offen, u = (px - z.L - z.x) / z.s, v = (py - z.T - z.y) / z.s;
    return klemme({ s: s, x: px - z.L - u * s, y: py - z.T - v * s, klipp: 0 });
  }
  function voll() {                                                    // die volle Aufloesung erst, wenn jemand herangeht
    var z = offen; if (z.voll) return; z.voll = true;
    var g = new Image(); g.src = A.drucke + "voll/" + z.id + ".webp";
    var fertig = function () { if (offen === z) z.img.src = g.src; };
    if (g.decode) g.decode().then(fertig, fertig); else g.onload = fertig;
  }
  function nah(an, px, py) {
    var z = offen; z.nah = an; z.el.classList.toggle("nah", an);
    if (an) { voll(); stelle(um(px, py, Math.min(z.max, Math.max(2.6, 1400 / z.W))), true); } else stelle({ s: 1, x: 0, y: 0, klipp: 0 }, true);
  }

  // Zeiger: ein Finger oder die Maus zieht, zwei Finger aendern die Groesse, ein Tippen wechselt nah und ganz oder schliesst
  function unten(e) {
    var z = offen; if (!z || e.target.closest("a, button")) return;
    z.zeiger[e.pointerId] = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, aufBlatt: e.target === z.img || (!!z.echt && e.target === z.echt) };
    z.el.setPointerCapture(e.pointerId); z.weg = 0; e.preventDefault();
    if (z.echt && echt() && Object.keys(z.zeiger).length === 1 && z.zeiger[e.pointerId].aufBlatt) echt().fasse(e.clientX, e.clientY);
  }
  function bewegt(e) {
    var z = offen, p = z && z.zeiger[e.pointerId]; if (!p) return;
    if (z.echt && echt()) {                                            // echt.js: ein Finger auf dem Blatt dreht, sonst nichts (kein Zoom, kein Wegziehen)
      z.weg = Math.max(z.weg || 0, Math.hypot(e.clientX - p.x0, e.clientY - p.y0));
      if (Object.keys(z.zeiger).length === 1 && p.aufBlatt && z.weg > 6) echt().ziehe(e.clientX, e.clientY, 3.2 * BL / (366 * z.W));   // gleich viel Drehung je Motivbreite wie im Rahmen
      p.x = e.clientX; p.y = e.clientY; return;
    }
    var ids = Object.keys(z.zeiger), dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (ids.length === 2) {
      var o = z.zeiger[ids[0] == e.pointerId ? ids[1] : ids[0]], d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (d0 > 0) { stelle(um((e.clientX + o.x) / 2, (e.clientY + o.y) / 2, z.s * d1 / d0), false); z.nah = z.s > 1.001; z.el.classList.toggle("nah", z.nah); if (z.nah) voll(); }
      z.weg = 99;
    } else if (z.s > 1.001 && !z.zug) { stelle(klemme({ s: z.s, x: z.x + dx, y: z.y + dy, klipp: 0 }), false); }
    else {                                                             // das ganze Blatt wegziehen: es folgt dem Finger, wird etwas kleiner, der Grund gibt die Seite frei
      var tx = e.clientX - p.x0, ty = e.clientY - p.y0, d = Math.hypot(tx, ty);
      if (z.zug || d > 6) {
        z.zug = d; var k = 1 - Math.min(0.22, d / 1400);
        stelle({ s: k, x: tx + (1 - k) * z.W / 2, y: ty + (1 - k) * z.H / 2, klipp: 0 }, false);
        z.el.style.transition = "none"; z.el.style.background = "rgba(225,224,219," + Math.max(0.25, 1 - d / 420) + ")";
      }
    }
    z.weg = Math.max(z.weg || 0, Math.hypot(e.clientX - p.x0, e.clientY - p.y0));
    p.x = e.clientX; p.y = e.clientY;
  }
  function oben(e) {
    var z = offen, p = z && z.zeiger[e.pointerId]; if (!p) return;
    delete z.zeiger[e.pointerId];
    if (z.echt && echt()) {                                            // echt.js: Tippen neben das Blatt schliesst, Tippen aufs Blatt tut nichts
      if (p.aufBlatt) echt().lass();
      if (!Object.keys(z.zeiger).length && e.type !== "pointercancel" && z.weg <= 6 && !p.aufBlatt) schliesse();
      return;
    }
    if (z.zug != null && !Object.keys(z.zeiger).length) {              // losgelassen: weit genug gezogen legt es zurueck in den Rahmen, sonst federt es in die Mitte
      var weit = z.zug > Math.min(110, window.innerHeight * 0.14) && e.type !== "pointercancel"; z.zug = null;
      z.el.style.transition = ""; z.el.style.background = "";
      if (weit) schliesse(); else stelle({ s: 1, x: 0, y: 0, klipp: 0 }, true);
      return;
    }
    if (Object.keys(z.zeiger).length || e.type === "pointercancel" || z.weg > 6) return;
    if (p.aufBlatt) nah(!z.nah, e.clientX, e.clientY); else schliesse();
  }
  function rad(e) {
    var z = offen; if (!z) return; e.preventDefault();
    if (z.echt && echt()) return;                                      // echt.js: kein Zoom
    if (e.ctrlKey || z.s <= 1.001 && !e.deltaX) { stelle(um(e.clientX, e.clientY, z.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0035))), false); }
    else stelle(klemme({ s: z.s, x: z.x - e.deltaX, y: z.y - e.deltaY, klipp: 0 }), false);
    z.nah = z.s > 1.001; z.el.classList.toggle("nah", z.nah); if (z.nah) voll();
  }

  function schliesse(sofort) {
    var z = offen; if (!z) return; offen = null;
    window.removeEventListener("resize", neuMasse);
    if (z.echt && echt()) echt().gross(null);                          // der Rahmen dahinter zeigt dieselbe Drehung, bevor das Blatt zurueckgleitet
    var weg = function () { if (z.el.parentNode) z.el.parentNode.removeChild(z.el); if (z.zuletzt && z.zuletzt.focus) z.zuletzt.focus({ preventScroll: true }); };
    var zurueck = !sofort && z.cv.isConnected && z.cv.clientWidth && z.cv.hasAttribute("data-druck");
    z.el.classList.remove("da", "nah"); z.el.classList.add("geht");
    var E = z.echt && echt();                                          // echt.js: liegt das Blatt wieder im Rahmen, dreht es sich in die geplottete Lage zurueck
    if (!zurueck || !DAUER) { weg(); if (E) E.zurueck(); return; }
    offen = z; stelle(start(), true); offen = null;                    // zurueck ins Fenster des Rahmens
    setTimeout(function () { weg(); if (E) E.zurueck(); }, DAUER + 40);
  }
})();
