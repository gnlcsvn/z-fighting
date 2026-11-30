/* Baut je ausgewaehlter Flaeche einen <article>. Laeuft vor zf.js.
   Braucht window.KANDIDATEN (flaechen.js, ohne Notizen) und window.AUSWAHL (auswahl.js).
   TEXTE seit 2026-11-27: kein beschreibender Satz mehr. Je Werk [Nachweis, Hinweis zur Formel]. Der Nachweis nennt ein
   Dokument, in dem man die Flaeche trifft (Seite geprueft), abgelegt in zfighting/quellen/belege/NN_<id>/. Der Hinweis nennt,
   woher die gezeichnete Formel stammt, wenn sie nicht im selben Dokument steht. Die alten Saetze liegen in
   werke_mit_saetzen_2026-11-24.js.bak und im Git-Repo. */
(function () {
  "use strict";
  var K = window.KANDIDATEN || [], A = window.AUSWAHL || { ids: [], sicht: {} }, nach = {}, main = document.querySelector("main");
  var platz = {};                                                     // About-Seite: nur einzelne Werke, je an <div data-werk="id">
  document.querySelectorAll("[data-werk]").forEach(function (z) { platz[z.getAttribute("data-werk")] = z; });
  var nurPlatz = Object.keys(platz).length > 0;
  var TEXTE = {   // seit 2026-11-29: je Werk die eine Publikation, die Abbildung und Formel druckt (zfighting/serie/serie.json)
    klein: ["G. Franzoni, The Klein bottle in its classical shape, 2009, fig. 1 and eq. 1."],
    eversion: ["A. Bednorz, W. Bednorz, Analytic sphere eversion using ruled surfaces, 2019, fig. 1 and eq. 1."],
    lorenz: ["E. N. Lorenz, Deterministic Nonperiodic Flow, J. Atmos. Sci. 20, 1963, fig. 2 and eqs. 25–27."],
    boy_closed_bednorz: ["A. Bednorz, W. Bednorz, Analytic sphere eversion using ruled surfaces, 2019, fig. 12 and eqs. 1, 7, 8."],
    klein_bottle_dumbbell: ["G. Franzoni, The Klein bottle in its classical shape, 2009, fig. 8 and eq. 3."],
    enneper2: ["H. Karcher, Construction of Minimal Surfaces, lecture notes, p. 19.a and section 2.1.3."],
    scherk1: ["H. Karcher, Construction of Minimal Surfaces, lecture notes, p. 27.a and section 2.3.2."],
    helicoid: ["W. Rossman, Mean curvature one surfaces in hyperbolic space, arXiv 0804.4198, fig. 8."],
    dini: ["D. Brander, Pseudospherical surfaces with singularities, arXiv 1502.04876, fig. 5."],
    superellipsoid: ["A. H. Barr, Superquadrics and Angle-Preserving Transformations, IEEE CG&A 1, 1981, fig. 7."],
    cayley: ["O. Labs, Weltrekord-Flächen, manuscript, 2008, fig. 8."],
    richmond: ["B. Odehnal, On Algebraic Minimal Surfaces, KoG 20, 2016, fig. 7 and eq. 31."],
    trinoid: ["W. Rossman, Mean curvature one surfaces in hyperbolic space, arXiv 0804.4198, fig. 10."],
    togliatti: ["O. Labs, Hypersurfaces with Many Singularities, dissertation, Mainz 2005, fig. 4.1 and eq. 4.8."],
    sarti_dodecic: ["A. Sarti, Pencils of symmetric surfaces in P3, arXiv math/0106080, 2001, p. 23."],
  };
  K.forEach(function (k) { nach[k.id] = k; });
  window.ZFFORMEN = {};
  function el(tag, text, klasse) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (klasse) e.className = klasse; return e; }
  function zwei(n) { return (n < 10 ? "0" : "") + n; }
  var nr = 0, gesamt = A.ids.filter(function (id) { return nach[id]; }).length;
  A.ids.forEach(function (id) {
    var k = nach[id]; if (!k) return;
    var s = (A.sicht && A.sicht[id]) || [k.az == null ? -60 : k.az, k.el == null ? 30 : k.el];
    window.ZFFORMEN[id] = { az: s[0], el: s[1], kandidat: k };
    var titel = k.name, da = (A.geplottet || []).indexOf(id) >= 0;
    var serie = zwei(++nr) + "/" + zwei(gesamt);
    var num = el("span", serie, "nr");                                   // Nummer in der Serie
    window.ZFFORMEN[id].serie = serie;
    num.setAttribute("aria-label", "number " + nr + " of " + gesamt);
    var art = el("article"), fig = el("figure", null, "werk"), cv = el("canvas"), cap = el("figcaption"), sch = el("span", null, "schalter");
    fig.setAttribute("data-form", id); cv.width = 600; cv.height = 600;
    cv.setAttribute("aria-label", k.name + " fighting its own copy. Drag to rotate.");
    [["3d", true, "3d"], ["plotter", false, "plotter"], ["rahmen", false, "framed"]].forEach(function (m) {
      var b = el("button", m[2]); b.type = "button"; b.setAttribute("data-modus", m[0]); b.setAttribute("aria-pressed", m[1] ? "true" : "false"); sch.appendChild(b);
    });
    var name = el("span", titel); name.title = titel;
    cap.appendChild(name); cap.appendChild(num); cap.appendChild(sch); fig.appendChild(cv); fig.appendChild(cap); art.appendChild(fig);
    var q = el("div", null, "quelle"), t = TEXTE[id];
    if (t) { q.appendChild(el("p", t[0])); if (t[1]) q.appendChild(el("p", t[1], "leise")); }
    var stand = el("p", null, "leise stand");                            // sagt, was das Quadrat heisst
    stand.appendChild(el("i", null, da ? "marke da" : "marke"));
    stand.appendChild(document.createTextNode(da ? "plotted" : "not plotted yet"));
    q.appendChild(stand);
    art.appendChild(q);
    if (!nurPlatz) main.appendChild(art); else if (platz[id]) platz[id].appendChild(art);
  });
})();
