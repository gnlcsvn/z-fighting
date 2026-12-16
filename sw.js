/* z-fighting: Service Worker fuer Wiederbesuche (angemeldet von vorab.js, nur Hauptseite, nur https oder localhost).
   Er laedt nichts im Voraus, er merkt sich nur, was die Seite holt (auch was vorab.js holt), und gibt es beim naechsten Mal sofort:
   - cache-first: Skripte und Stile mit ?v=-Stempel im Hauptordner (der Stempel macht jeden Stand eindeutig) und die Bilder und Daten in
     drucke/ (ohne voll/), echt/, papier/, und die Schrift in schrift/
   - network-first: die HTML-Seiten (index.html, about.html, embed.html); ohne Netz die zuletzt gesehene Fassung
   - alles andere (ar/, prints/, drucke/voll/, medien/, plakate/, game/, fremde Adressen) fasst er nicht an
   Jeder Bau (baue_artefakt.py) schreibt einen neuen STAND in diese Datei; dadurch installiert der Browser einen neuen Worker, und der
   loescht beim Aktivieren alle Caches anderer Staende. Bilder, die sich ohne neuen Bau aendern, kaemen deshalb nie an: nach jeder Aenderung
   neu bauen.
   Wieder loswerden (Kill-Switch): diese Datei durch die folgenden vier Zeilen ersetzen und veroeffentlichen. Beim naechsten Besuch
   meldet sich der Worker selbst ab und loescht alle Caches; vorab.js darf bleiben (es meldet sich nur an, wenn die Datei da ist).
     self.addEventListener("install", function () { self.skipWaiting(); });
     self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.map(function (c) { return caches.delete(c); })); })
       .then(function () { return self.registration.unregister(); })); });
   Ohne Service Worker (Safari privat, Fehler, abgeschaltet) funktioniert die Seite genau gleich, nur ohne diesen Cache. */
"use strict";
var STAND = "202612161012";                                         // baue_artefakt.py ersetzt dies bei jedem Bau
var NAME = "zf-" + STAND, BASIS = new URL(self.registration.scope).pathname;

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (c) { return c !== NAME && c.indexOf("zf-") === 0; }).map(function (c) { return caches.delete(c); })); })
    .then(function () { return self.clients.claim(); }));
});

function art(req) {                                                      // "fest" (cache-first), "html" (network-first) oder null (nicht anfassen)
  var u = new URL(req.url);
  if (u.origin !== location.origin || u.pathname.indexOf(BASIS) !== 0) return null;
  var rel = u.pathname.slice(BASIS.length);
  if (/^(ar|prints|medien|plakate|game|plakate_blender|eingang)\//.test(rel) || /^drucke\/voll\//.test(rel)) return null;
  if (/^(drucke|echt|papier)\/[\w\-\/]+\.(webp|js)$/.test(rel) && !/^echt\/pruef\.js$/.test(rel)) return "fest";
  if (/^[\w\-]+\.(js|css)$/.test(rel) && u.searchParams.has("v")) return "fest";
  if (/^schrift\/[\w\-]+\.woff2$/.test(rel)) return "fest";                // die Schrift (aendert sich nie; jeder Bau leert ohnehin den Cache)
  if (rel === "" || /^(index|about|embed)\.html$/.test(rel)) return "html";
  return null;
}
function ablegen(req, res) {
  if (res && res.status === 200 && res.type === "basic") { var k = res.clone(); caches.open(NAME).then(function (c) { return c.put(req, k); }).catch(function () {}); }
  return res;
}
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  var a = art(req); if (!a) return;
  if (a === "fest") {
    e.respondWith(caches.match(req).then(function (hit) { return hit || fetch(req).then(function (res) { return ablegen(req, res); }); }).catch(function () { return fetch(req); }));
  } else {
    e.respondWith(fetch(req).then(function (res) { return ablegen(req, res); }).catch(function () { return caches.match(req).then(function (hit) { return hit || Response.error(); }); }));
  }
});
