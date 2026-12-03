/* Zwei Plakate an derselben Wand: Abspieler fuer die in Blender gerenderte Szene (plakate_blender/szene.py).
   Akt 1 "one after the other" (echte Welt), Akt 2 "at the same time" (virtuelle Welt), danach die Nahansicht:
   41 Bilder auf einem Bogen um die Plakate, Ziehen schaut von der Seite. Das Z-Fighting ist nach der Regel der Website gerechnet (szene.py, maske). Das letzte Bild von Akt 2 ist Nahbild 33, der Wechsel ist nahtlos.
   Baut sich in jedes <figure class="plakate">. Dateien in plakate/. */
(function () {
  "use strict";
  var N = 41, START = 32, PFAD = "plakate/";

  function Plakate(fig) {
    var buehne = document.createElement("div"); buehne.className = "buehne";
    var vid = document.createElement("video");
    vid.muted = true; vid.playsInline = true; vid.setAttribute("playsinline", ""); vid.preload = "auto";
    // Seit 2026-12-03 (Ladezeit): die sparsame AV1-Fassung, wo der Browser sie abspielen kann, sonst H.264. Akt 1 wird gleich beim
    // Laden der Seite geholt (die Szene steht weit oben), Akt 2, sobald Akt 1 laeuft: beim Hinscrollen ist nichts mehr zu warten.
    var av1 = false; try { av1 = vid.canPlayType('video/mp4; codecs="av01.0.08M.08"') !== ""; } catch (e) {}
    function datei(akt) { return PFAD + akt + (av1 ? ".av1.mp4" : ".mp4"); }
    var vor = {};                                                         // vorab geholte Akte
    function hole(akt) { if (vor[akt]) return; var v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.src = datei(akt); v.load(); vor[akt] = v; }
    var bild = document.createElement("img"); bild.alt = "The two posters up close, fighting for the same place."; bild.hidden = true; bild.draggable = false;
    buehne.append(vid, bild);
    var zeile = document.createElement("div"); zeile.className = "zeile";
    var wahl = document.createElement("div"); wahl.className = "ansicht";
    var hinweis = document.createElement("span"); hinweis.className = "leise";
    var akte = [["akt1", "one after the other"], ["akt2", "at the same time"]];
    var knoepfe = akte.map(function (a) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = a[1];
      b.addEventListener("click", function () { spiele(a[0]); });
      wahl.append(b); return b;
    });
    zeile.append(wahl, hinweis);
    fig.append(buehne, zeile);

    var bilder = [];                                                      // Nahbilder vorladen, sobald Akt 2 laeuft
    function lade() { if (bilder.length) return; for (var k = 1; k <= N; k++) { var i = new Image(); i.src = PFAD + "nah/" + ("000" + k).slice(-4) + ".webp"; bilder.push(i); } }
    var st = { akt: null, nah: false, k: START, zieht: null, pendel: 0, gestartet: false };

    function markiere() {
      knoepfe.forEach(function (b, i) { b.setAttribute("aria-pressed", akte[i][0] === st.akt ? "true" : "false"); });
      hinweis.textContent = st.nah ? "drag to look from the side" : "";
    }
    function spiele(akt) {
      st.akt = akt; st.nah = false; bild.hidden = true; vid.hidden = false;
      if (vid.getAttribute("data-akt") !== akt) { vid.src = datei(akt); vid.setAttribute("data-akt", akt); }
      vid.currentTime = 0;
      var p = vid.play(); if (p && p.catch) p.catch(function () {});
      if (akt === "akt1") hole("akt2");
      if (akt === "akt2") lade();
      markiere();
    }
    function zeigeNah(k) { st.k = Math.max(0, Math.min(N - 1, k)); bild.src = PFAD + "nah/" + ("000" + (Math.round(st.k) + 1)).slice(-4) + ".webp"; }
    vid.addEventListener("ended", function () {
      if (st.akt === "akt1") setTimeout(function () { if (st.akt === "akt1" && vid.ended) spiele("akt2"); }, 1200);
      else { st.nah = true; st.pendel = 0; zeigeNah(START); bild.hidden = false; vid.hidden = true; markiere(); }
    });
    vid.addEventListener("click", function () { if (vid.paused) vid.play(); else vid.pause(); });

    // Nahansicht: langsam hin und her, bis jemand zieht; Ziehen waehlt den Blick
    buehne.addEventListener("pointerdown", function (e) { if (!st.nah) return; st.zieht = [e.clientX, st.k]; buehne.setPointerCapture(e.pointerId); buehne.classList.add("zieht"); });
    buehne.addEventListener("pointermove", function (e) {
      if (!st.zieht) return;
      zeigeNah(st.zieht[1] - (e.clientX - st.zieht[0]) / buehne.clientWidth * N * 1.2);
    });
    function los() { st.zieht = null; buehne.classList.remove("zieht"); }
    buehne.addEventListener("pointerup", los); buehne.addEventListener("pointercancel", los);
    buehne.tabIndex = 0;
    buehne.addEventListener("keydown", function (e) {
      if (!st.nah) return;
      if (e.key === "ArrowLeft") zeigeNah(st.k + 1); else if (e.key === "ArrowRight") zeigeNah(st.k - 1); else return;
      e.preventDefault(); st.pendel = null;
    });
    var ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setInterval(function () {                                             // pendelt um den Startblick, solange niemand zieht
      if (!st.nah || st.zieht || st.pendel === null || ruhig || document.hidden) return;
      st.pendel += 0.06; zeigeNah(START - 9 + 9 * Math.cos(st.pendel));
    }, 100);
    buehne.addEventListener("pointerdown", function () { st.pendel = null; });

    // startet von selbst, wenn die Szene ins Bild kommt (stumm, darf deshalb ohne Klick laufen)
    if (window.IntersectionObserver) new IntersectionObserver(function (es) {
      if (es[0].isIntersecting && !st.gestartet) { st.gestartet = true; spiele("akt1"); }
    }, { threshold: 0.5 }).observe(buehne);
    else spiele("akt1");
    vid.src = datei("akt1"); vid.setAttribute("data-akt", "akt1");       // gleich holen, gespielt wird erst in Sichtweite
    vid.poster = PFAD + "nah/" + ("000" + (START + 1)).slice(-4) + ".webp";
    markiere();
  }

  var figs = document.querySelectorAll("figure.plakate");
  for (var i = 0; i < figs.length; i++) Plakate(figs[i]);
})();
