/* Die Seite der Publikation zum Werk: hinter der Quellenzeile steht "show paper". Ein Blatt kommt von unten hoch (nicht bis
   ganz oben, mit Schatten), zeigt nur die Seiten und scrollt in sich. Schliessen: am Griff nach unten ziehen, auf den Griff
   oder neben das Blatt tippen, Escape. Seit 2026-11-29, Entwurf.
   Braucht window.AUSWAHL.papier (auswahl.js) und die Bilder in papier/<id>_a.jpg (Abbildung), papier/<id>_f.jpg (Formel).
   Laeuft nach zf.js. Fehlen die Angaben, gibt es keinen Knopf. */
(function () {
  "use strict";
  var P = (window.AUSWAHL && window.AUSWAHL.papier) || {};
  var figs = document.querySelectorAll("figure.werk"); if (!figs.length) return;
  function el(tag, text, klasse) { var e = document.createElement(tag); if (text) e.textContent = text; if (klasse) e.className = klasse; return e; }

  var blatt = el("aside", "", "papier"), griff = el("button", "", "griff"), inhalt = el("div", "", "inhalt"), offen = null, knoepfe = [];
  blatt.id = "papier"; blatt.setAttribute("aria-label", "the paper"); blatt.setAttribute("aria-hidden", "true");
  griff.type = "button"; griff.setAttribute("aria-label", "close the paper"); griff.appendChild(el("i"));
  blatt.appendChild(griff); blatt.appendChild(inhalt); document.body.appendChild(blatt);

  function zu() {
    if (!offen) return; offen = null;
    blatt.style.transform = ""; blatt.classList.remove("offen"); blatt.setAttribute("aria-hidden", "true");
    knoepfe.forEach(function (k) { k.setAttribute("aria-expanded", "false"); });
  }
  function auf(id, knopf) {
    if (offen === id) return zu();
    inhalt.textContent = ""; inhalt.scrollTop = 0;
    P[id].forEach(function (x) {
      var f = el("figure"), img = el("img");
      img.src = "papier/" + id + "_" + x + ".webp"; img.alt = x === "a" ? "the page with the figure" : "the page with the formula";
      f.appendChild(img); inhalt.appendChild(f);
    });
    offen = id; blatt.style.transform = ""; blatt.classList.add("offen"); blatt.setAttribute("aria-hidden", "false");
    knoepfe.forEach(function (k) { k.setAttribute("aria-expanded", k === knopf ? "true" : "false"); });
  }

  Array.prototype.forEach.call(figs, function (fig) {
    var id = fig.getAttribute("data-form"); if (!P[id] || !P[id].length) return;
    var art = fig.closest("article"), q = art && (art.querySelector(".unten .quelle p:not(.stand)") || art.querySelector(".quelle p:not(.stand)")); if (!q) return;   // zf.js legt eine zweite, versteckte Kopie des Textes an (.lese)
    var k = el("button", "show paper", "zeig"); k.type = "button"; k.setAttribute("aria-controls", "papier"); k.setAttribute("aria-expanded", "false");
    k.addEventListener("click", function (e) { e.stopPropagation(); auf(id, k); });
    q.appendChild(document.createTextNode(" ")); q.appendChild(k); knoepfe.push(k);
  });
  document.addEventListener("click", function (e) { if (offen && !blatt.contains(e.target)) zu(); });   // Tippen neben das Blatt schliesst

  // nach unten wegschieben: am Griff ziehen; ein Tippen schliesst ebenfalls
  var y0 = null, dy = 0;
  griff.addEventListener("pointerdown", function (e) { y0 = e.clientY; dy = 0; blatt.classList.add("zieht"); try { griff.setPointerCapture(e.pointerId); } catch (x) {} });
  griff.addEventListener("pointermove", function (e) { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); blatt.style.transform = "translateY(" + dy + "px)"; });
  function los() { if (y0 == null) return; y0 = null; blatt.classList.remove("zieht"); if (dy > 70 || dy < 6) zu(); else blatt.style.transform = ""; }
  griff.addEventListener("pointerup", los); griff.addEventListener("pointercancel", los);
  griff.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zu(); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") zu(); });
  var main = document.querySelector("main");                              // beim Wechsel des Werks geht das Blatt zu
  var geladen = {};                                                        // die Seiten des gezeigten Werks schon im Hintergrund holen, damit das Blatt sofort da ist
  // Seit 2026-12-12 (Netz): erst wenn das Werk 1.5 s zu sehen ist und sein Bild hat. Vorher holte jeder Wechsel sofort beide Seiten
  // (zusammen 80 bis 280 KB), auch beim schnellen Durchblaettern, und beim Laden liefen sie neben den Skripten fuer das erste Bild.
  var vorabZeit = 0;
  function vorab() {
    var f = document.querySelector("main article:not([hidden]) figure.werk"), id = f && f.getAttribute("data-form");
    if (!id || geladen[id] || !P[id]) return;
    var w = (window.ZFWERKE || []).filter(function (x) { return x.name === id; })[0];
    if (w && w.fertig && !w.fertig()) { vorabZeit = setTimeout(vorab, 300); return; }   // Bild des Werks noch nicht da
    geladen[id] = true;
    P[id].forEach(function (x) { var i = new Image(); i.decoding = "async"; i.src = "papier/" + id + "_" + x + ".webp"; });
  }
  function spaeter() { clearTimeout(vorabZeit); vorabZeit = setTimeout(vorab, 1500); }
  if (main && window.MutationObserver) new MutationObserver(function () { zu(); spaeter(); }).observe(main, { attributes: true, attributeFilter: ["hidden"], subtree: true });
  spaeter();
})();
