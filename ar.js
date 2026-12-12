/* Knopf "ar" je Werk (seit 2026-12-12). Laeuft nach zf.js, braucht window.ZFAR (ar/liste.js, von ar/baue_ar.mjs).
   Zeigt das Werk in seiner Standardform als Modell im Raum: iOS/iPadOS mit AR Quick Look (ar/<id>.usdz), Android mit
   Scene Viewer (ar/<id>.glb). Am Rechner und wo es keinen Weg gibt, erscheint kein Knopf.

   Wege, Stand 2026-12 (Quellen: webkit.org/blog/8421, bugs.webkit.org 239135 und 240117, firefox-ios Issue 6963,
   developers.google.com/ar/develop/scene-viewer, model-viewer src/constants.ts und src/features/ar.ts):
   - iOS, a.relList.supports("ar") ist wahr: Safari und SFSafariViewController. <a rel="ar" href="....usdz"><img></a>
     anklicken oeffnet Quick Look direkt.
   - iOS, relList sagt nein: das ist jeder WKWebView (Chrome, Firefox, Edge, DuckDuckGo, In-App-Browser). WebKit meldet dort
     absichtlich "nein", auch wenn der Browser USDZ selbst an Quick Look gibt; eine Faehigkeitspruefung gibt es dafuer nicht.
     Deshalb hier ausnahmsweise eine Liste bekannter Browser (CriOS, FxiOS, EdgiOS, DuckDuckGo), die eine geladene .usdz
     selbst in Quick Look zeigen (Firefox seit Version 28, 2020). Derselbe Link, rel="ar" stoert dort nicht.
   - iOS sonst (Instagram, Facebook, Google-App, Brave, ...): Quick Look geht dort nicht oder nur zufaellig. Der Knopf
     erscheint, sagt aber ehrlich, dass AR in Safari aufgeht, statt einen Download anzustossen.
   - Android (ausser Meta Quest): Scene Viewer ueber intent:// mit mode=ar_preferred und S.browser_fallback_url.
     Chrome, Samsung Internet und andere Chromium-Browser kennen intent://; Firefox Android oeffnet intent:// nach Rueckfrage,
     seinen Rueckfall laedt er nicht immer. Fehlt die Google-App (Geraete ohne Google-Dienste), laedt Chrome die
     Rueckfall-Adresse: dieselbe Seite mit ?ar=0, dann steht ein Hinweis da und der Knopf bleibt fuer die Sitzung weg.
     Bleibt die Seite nach dem Tippen sichtbar und nichts passiert, erscheint nach 3 s derselbe Hinweis.
   Die Adresse des Modells ist absolut, aus location.href (online https, lokal http://<ip>:8765/; Scene Viewer will https).
   Laden: die Modelle (1 bis 9 MB) werden erst beim Tippen geholt, nie vorab. Ab dem Tippen zeigt der Knopf, dass geladen wird
   (Klasse laedt: ein Strich laeuft unter "ar", Breite bleibt), bis der Betrachter aufgeht (visibilitychange, pagehide, blur) oder
   nach LADEZEIT; weiteres Tippen solange nicht. Den Fortschritt eines rel="ar"-Links kann die Seite nicht beobachten (Quick Look
   holt die Datei selbst, die Seite bekommt kein Ereignis dafuer), deshalb eine unbestimmte Anzeige. */
(function () {
  "use strict";
  var L = window.ZFAR;
  if (!L || !L.ids || !L.ids.length || typeof document === "undefined") return;
  var nav = navigator, ua = nav.userAgent || "", hier = location.href.split("#")[0].split("?")[0];
  var probe = document.createElement("a");
  var relAR = !!(probe.relList && probe.relList.supports && probe.relList.supports("ar"));
  var ios = /iPhone|iPad|iPod/.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);   // iPadOS meldet sich als Mac
  var android = !ios && ((nav.userAgentData && nav.userAgentData.platform === "Android") || /Android/i.test(ua)) && !/OculusBrowser/.test(ua);
  var weg = ios ? (relAR || /CriOS\/|FxiOS\/|EdgiOS\/|DuckDuckGo\//.test(ua) ? "quicklook" : "safari") : android ? "sceneviewer" : "";
  var fehlt = false;                                                   // Scene Viewer liess sich in dieser Sitzung nicht oeffnen
  try {
    var such = new URLSearchParams(location.search);
    if (such.get("ar") === "0") { sessionStorage.setItem("zf-ar-fehlt", "1"); history.replaceState(null, "", hier + location.hash); fehlt = "neu"; }
    else if (sessionStorage.getItem("zf-ar-fehlt")) fehlt = true;
  } catch (e) {}
  if (!weg || (weg === "sceneviewer" && fehlt === true)) return;
  var TEXT = {
    safari: "ar opens in safari. open this page in safari, then tap ar.",
    fehlt: "no ar viewer found on this device. on android, ar needs the google app or google play services for ar."
  };

  var LADEZEIT = { quicklook: 20000, sceneviewer: 3000 };            // ms; Android: danach Hinweis, falls kein Betrachter kam
  function laden(b, ms) {                                             // -> false, wenn schon geladen wird
    if (b.classList.contains("laedt")) return false;
    b.classList.add("laedt"); b.setAttribute("aria-busy", "true"); b.setAttribute("aria-label", "loading model");
    var fertig = function () {
      b.classList.remove("laedt"); b.removeAttribute("aria-busy"); b.setAttribute("aria-label", "view in your space"); clearTimeout(zeit);
      document.removeEventListener("visibilitychange", sicht); window.removeEventListener("pagehide", fertig); window.removeEventListener("blur", fertig);
    };
    var sicht = function () { if (document.visibilityState === "hidden") fertig(); };
    var zeit = setTimeout(fertig, ms);
    document.addEventListener("visibilitychange", sicht); window.addEventListener("pagehide", fertig); window.addEventListener("blur", fertig);
    return true;
  }
  function hinweis(fig, text) {                                        // kurze Zeile ueber dem unteren Rand der Buehne
    var b = fig.querySelector(".buehne") || fig, h = b.querySelector(".arhinweis");
    if (!h) { h = document.createElement("p"); h.className = "arhinweis"; h.setAttribute("role", "status"); b.appendChild(h); h.addEventListener("click", function () { h.hidden = true; }); }
    h.textContent = text; h.hidden = false;
    clearTimeout(h.zeit); h.zeit = setTimeout(function () { h.hidden = true; }, 8000);
  }
  function quicklook(id) {                                            // wie Safari es verlangt: <a rel="ar"> mit genau einem <img>
    var a = document.createElement("a");
    a.setAttribute("rel", "ar");
    a.href = new URL("ar/" + id + ".usdz", hier).href;
    a.appendChild(document.createElement("img"));
    a.style.display = "none"; document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); }, 0);
  }
  function sceneviewer(id, fig) {
    var form = window.ZFFORMEN && window.ZFFORMEN[id], titel = form && form.kandidat ? form.kandidat.name : id;
    var datei = new URL("ar/" + id + ".glb", hier).href, zurueck = hier + "?ar=0#" + id;
    var adresse = "intent://arvr.google.com/scene-viewer/1.0?file=" + encodeURIComponent(datei) + "&mode=ar_preferred&title=" + encodeURIComponent(titel) +
      "#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=" + encodeURIComponent(zurueck) + ";end;";
    var fort = false, merke = function () { fort = true; };
    document.addEventListener("visibilitychange", merke, { once: true }); window.addEventListener("pagehide", merke, { once: true }); window.addEventListener("blur", merke, { once: true });
    setTimeout(function () {
      document.removeEventListener("visibilitychange", merke); window.removeEventListener("pagehide", merke); window.removeEventListener("blur", merke);
      if (!fort && document.visibilityState === "visible") hinweis(fig, TEXT.fehlt);
    }, 3000);
    location.href = adresse;
  }

  var figs = document.querySelectorAll("figure.werk[data-form]");
  for (var i = 0; i < figs.length; i++) (function (fig) {
    var id = fig.getAttribute("data-form"), leiste = fig.querySelector(".schalter");
    if (L.ids.indexOf(id) < 0 || !leiste) return;
    if (fehlt === "neu") { if (location.hash === "#" + id) hinweis(fig, TEXT.fehlt); return; }   // eben vom Rueckfall zurueck: kein Knopf mehr
    var b = document.createElement("button");
    b.type = "button"; b.className = "ar"; b.textContent = "ar";
    b.setAttribute("aria-label", "view in your space");
    b.addEventListener("click", function () {
      if (weg === "safari") return hinweis(fig, TEXT.safari);
      if (!laden(b, LADEZEIT[weg])) return;                           // laedt schon: doppeltes Tippen ignorieren
      if (weg === "quicklook") quicklook(id); else sceneviewer(id, fig);
    });
    var auf = leiste.querySelector(".auf");
    leiste.insertBefore(b, auf || null);
  })(figs[i]);
})();
