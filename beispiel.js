/* About-Seite: das eingebettete Werk zeigt gleich seine Regler (Knopf "controls" einmal druecken). Laeuft nach zf.js. */
(function () {
  "use strict";
  document.querySelectorAll("[data-werk] .auf").forEach(function (b) { if (b.getAttribute("aria-expanded") !== "true") b.click(); });
})();
