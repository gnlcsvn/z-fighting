/* Die Serie Z-Fighting: 15 Flaechen, Stand 2026-11-29. Quelle: zfighting/serie/serie.json und einstellungen.json.
   ids: Reihenfolge = Nummer in der Serie. Sobald ein Blatt existiert, die Reihenfolge nicht mehr aendern.
   sicht: Blick je Blatt in Grad (az, el). kipp: copy rotated je Blatt in Grad. Beides von Gian-Luca gewaehlt.
   geplottet: ids der Flaechen, deren Blatt es in echt gibt.
   papier: welche Seiten der Publikation es je Flaeche gibt (papier/<id>_a.jpg = Abbildung, _f.jpg = Formel).
   Die alte Auswahl mit 25 Flaechen liegt in auswahl_alte_25_2026-11-29.js.bak. */
window.AUSWAHL = {
  stand: "2026-11-29",
  ids: ["klein", "eversion", "lorenz", "boy_closed_bednorz", "klein_bottle_dumbbell", "enneper2", "scherk1", "helicoid", "dini", "superellipsoid", "cayley", "richmond", "trinoid", "togliatti", "sarti_dodecic"],
  geplottet: ["klein", "eversion", "lorenz", "boy_closed_bednorz", "klein_bottle_dumbbell", "enneper2", "scherk1", "helicoid", "dini", "superellipsoid", "cayley", "richmond", "trinoid", "togliatti", "sarti_dodecic"],   // Stand 2026-12-09: alle 15
  drucke: "drucke/",   // seit 2026-12-13 (Entwurf): Fotos der echten Blaetter fuer die Ansicht framed; leer lassen = wie bisher gezeichnet
  sicht: {
    klein: [5.2, 28.2],
    eversion: [192.6, 21.8],
    lorenz: [-46.9, -27.4],
    boy_closed_bednorz: [-110.5, 24.0],
    klein_bottle_dumbbell: [-144.6, -43.9],
    enneper2: [-24.9, 70.7],
    scherk1: [-209.7, 42.6],
    helicoid: [-91.0, 3.3],
    dini: [55.0, 44.0],
    superellipsoid: [-120.3, 31.6],
    cayley: [37.0, 21.0],
    richmond: [-141.0, 5.0],
    trinoid: [-58.6, 61.4],
    togliatti: [-152.6, 34.9],
    sarti_dodecic: [-90.0, 31.7]
  },
  kipp: { klein: 0.22, eversion: 0.04, lorenz: 0.17, boy_closed_bednorz: 0.09, klein_bottle_dumbbell: 0.11, enneper2: 0.22, scherk1: 0.09, helicoid: 0.25, dini: 0.22, superellipsoid: 0.11, cayley: 0.22, richmond: 0.13, trinoid: 0.08, togliatti: 0.15, sarti_dodecic: 0.1 },
  papier: { klein: ["a", "f"], eversion: ["a"], lorenz: ["a", "f"], boy_closed_bednorz: ["a", "f"], klein_bottle_dumbbell: ["a", "f"], enneper2: ["a", "f"], scherk1: ["a", "f"], helicoid: ["a", "f"], dini: ["a"], superellipsoid: ["a"], cayley: ["a", "f"], richmond: ["a"], trinoid: ["a", "f"], togliatti: ["a", "f"], sarti_dodecic: ["a", "f"] }
};
