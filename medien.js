/* About-Seite (seit 2026-12-03, Ladezeit): stumme Videos (data-auto) laden erst, wenn sie in die Naehe des Bildschirms kommen,
   laufen, solange sie zu sehen sind, und halten sonst an. Bis dahin steht ihr Standbild (poster). Ohne dieses Skript
   bleiben sie Standbilder. Mit "weniger Bewegung" starten sie nicht von selbst, sondern zeigen ihre Bedienleiste. */
(function () {
  "use strict";
  var vs = document.querySelectorAll("video[data-auto]"); if (!vs.length) return;
  var ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function start(v) { v.muted = true; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  if (ruhig || !window.IntersectionObserver) { for (var i = 0; i < vs.length; i++) { if (ruhig) vs[i].controls = true; else start(vs[i]); } return; }
  var nah = new IntersectionObserver(function (es) {                    // 600 px vor dem Bildschirm: Daten holen
    es.forEach(function (e) { if (e.isIntersecting) { e.target.preload = "auto"; e.target.load(); nah.unobserve(e.target); } });
  }, { rootMargin: "600px 0px" });
  var da = new IntersectionObserver(function (es) {                     // zu sehen: laufen, sonst anhalten
    es.forEach(function (e) { if (e.isIntersecting) start(e.target); else e.target.pause(); });
  }, { threshold: 0.2 });
  for (var k = 0; k < vs.length; k++) { nah.observe(vs[k]); da.observe(vs[k]); }
})();
