/* About-Seite: das eingebettete Werk zeigt gleich seine Regler (Knopf "controls" einmal druecken) und bietet nur 3d und plotter an (kein framed). Laeuft nach zf.js. */
(function () {
  "use strict";
  document.querySelectorAll('[data-werk] [data-modus="rahmen"]').forEach(function (b) { b.remove(); });
  document.querySelectorAll("[data-werk] .auf").forEach(function (b) { if (b.getAttribute("aria-expanded") !== "true") b.click(); });
})();
