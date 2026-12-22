/**
 * karte.js – Ansicht „Karte“ (Heatmap aller Spuren) und Spur in der Detailansicht
 * Version: 0.31.2 (2026-12-22)
 * Ab 0.31.2: Tempo 40×, 80×, 120×; lange Pausen werden nicht übersprungen, sondern dauern höchstens 5 s (Uhrzeit läuft schnell, Dauer in der Anzeige).
 * Ab 0.31.1: Tempo nur 40× und 80× (Voreinstellung 40×), kleinere Knöpfe, Uhrzeit und km/h groß, Knopf „Folgen“ immer sichtbar (an/aus), Spur/Lifte/Pfeile beim Abspielen ausgeblendet.
 * Ab 0.31.0: Skitag: Wiedergabe mit Zeitleiste, Tempo (2× bis 40×), Folgen der Karte; Lift 3× so schnell, lange Pausen übersprungen (Spalte zeitspur).
 *   Nummern entfernt; Richtungspfeile in festem Abstand auf allen Spuren der Detailkarte (Ebene „Richtungspfeile“).
 * Ab 0.30.1: Fehler behoben: die Hilfsfunktion uhrzeit überschrieb die gleichnamige Funktion in app.js (Karte zeigte „d.getHours is not a function“); jetzt skiUhrzeit.
 * Ab 0.30.0: Grundkarte „Satellit“ (Esri weltweit, darüber swisstopo-Luftbild in der Schweiz); Skitage: nummerierte Lifte und Abfahrten mit
 *   Richtungspfeil und Marker für Pausen ab 20 min (Server: Spalte abschnitte), je als Ebene der Kartenauswahl, Größe nach Zoomstufe.
 * Ab 0.21.0: Bei Skitagen zeichnet die Detailkarte die Lifte (Server: Ski.gs) in Orange, gestrichelt, über die Spur.
 *
 * - Grundkarte: graue Landeskarte von swisstopo (WMTS, Web-Mercator), etwas blasser, damit
 *   die Spuren vorne stehen; umschaltbar auf die farbige Landeskarte oder OpenStreetMap.
 *   Auf hochauflösenden Bildschirmen werden swisstopo-Kacheln der nächsten Zoomstufe in
 *   halber Größe gezeigt (schärfer, Schrift nicht übergroß).
 * - Ebene „Wanderwege (Schweiz)“ von swisstopo: zeigt alle offiziellen Wanderwege. Zusammen
 *   mit den eigenen Spuren sieht man, wo man noch nicht gewandert ist.
 * - Ab 0.18.0: Ebene „Pisten & Lifte“ (OpenSnowMap, OpenStreetMap-Daten, weltweit) für Ski und die große Karte;
 *   Voreinstellung bei Ski eingeschaltet.
 * - Spuren: grobe Polylines (30 m) aller Aktivitäten von der Web-App (Aktion „spuren“).
 *   Eine Spur kann aus mehreren Teilen bestehen (Leerzeichen dazwischen), wenn der Filter
 *   in Spuren.gs eine Zugfahrt oder einen GPS-Sprung herausgeschnitten hat.
 * - Heatmap nach Häufigkeit: Ein Raster von 30 m (Web-Mercator) zählt, wie viele
 *   verschiedene Aktivitäten durch jedes Feld gehen (die nächsten Nachbarfelder zählen mit,
 *   weil das GPS jedes Mal etwas daneben liegt). Danach richtet sich die Linie: 1× dünn, 2–4× mittel,
 *   ab 5× dick. Alle Linien haben einen weißen Rand. Antippen zeigt alle Aktivitäten an
 *   dieser Stelle.
 * - Detailansicht: feine Spur (5 m) einer Aktivität (Aktion „spur“) mit Start und Ziel.
 * - Vollbild für beide Karten (Zurück-Taste schließt es).
 * - Ab 0.11.0: Angetippte Spuren werden gelb markiert (in der Liste des Popups lässt sich eine
 *   einzelne wählen); das Popup zeigt Höhenmeter auf und ab. Weit herausgezoomt werden die
 *   Linien breiter und jede Spur bekommt einen Punkt, damit man sieht, wo man war.
 * - Ab 0.12.0: Filter „Nur Touren“ (touren.js), im Popup ein Knopf zur Tour. Die Spuren werden
 *   beim Start aus dem Zwischenspeicher gelesen (für die Touren), vom Netz erst beim Öffnen
 *   der Karte oder einer Tour.
 * - Ab 0.13.0: Kartenwahl (grau, farbig, OpenStreetMap) auch auf der Detail- und der
 *   Tour-Karte; die Wahl gilt für alle Karten und bleibt gespeichert. Liegt eine Spur nicht
 *   ganz in der Schweiz, beginnen Detail- und Tour-Karte mit OpenStreetMap (swisstopo zeigt
 *   außerhalb nichts).
 * - Ab 0.14.0: Fotos (Fotoschatz, fotos.js) auf Detail- und Tour-Karte; ab 0.14.2 mit eigenem
 *   Knopf „Fotos an/aus“ statt in der Ebenen-Auswahl.
 * - Ab 0.14.1: feineSpurHolen() für Detail- und Tour-Karte (die Tour-Karte zeigt zuerst die
 *   groben und ersetzt sie durch die feinen Spuren).
 * - Ab 0.15.0: Karte je Sportart auf Detail- und Tour-Karte. Rad: Ebene „Velorouten“ (Schweiz:
 *   Veloland von swisstopo/ASTRA, sonst Waymarked Trails) bzw. außerhalb der Schweiz die Velokarte
 *   CyclOSM; Wandern: Ebene „Wanderwege“ (Schweiz: swisstopo, sonst Waymarked Trails). Die Wahl
 *   wird je Sportart und je „Schweiz / Ausland“ gespeichert. Neue Grundkarte „Velokarte“.
 * - Ab 0.16.0: Die Karte in der Detailansicht erscheint auch bei Aktivitäten, die „nicht zählen“
 *   (unrealistisch), mit der gefilterten Spur. Die Heatmap lässt sie weiterhin aus.
 * - Die Spuren werden beim Öffnen der Karte neu geladen (zuerst aus dem Cache gezeigt).
 * Leaflet 1.9.4 wird erst beim ersten Öffnen einer Karte von cdnjs geladen (mit SRI-Prüfsumme).
 * Nutzt Funktionen und Konstanten aus app.js (wird vor app.js geladen, aber erst später aufgerufen).
 */
'use strict';

const LEAFLET = {
  js: { url: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js', sri: 'sha512-BwHfrr4c9kmRkLw6iXFdzcdWV/PGkVgiIyIWLLlTSXzWQzxuSg4DiQUCpauz/EWjgk5TYQqX/kvn9pG1NpYfqg==' },
  css: { url: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css', sri: 'sha512-Zcn6bjR/8RZbLEpLIeOwNtzREBAJnUKESxces60Mpoj+2okopSAcSUIUOseddDm0cxnGQzxIR7vJgsLZbdLE3w==' }
};
const KACHELN = {
  swisstopo: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
  swisstopoGrau: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/3857/{z}/{x}/{y}.jpeg',
  wanderwege: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swisstlm3d-wanderwege/default/current/3857/{z}/{x}/{y}.png',
  velorouten: 'https://wmts.geo.admin.ch/1.0.0/ch.astra.veloland/default/current/3857/{z}/{x}/{y}.png',
  wanderwegeWelt: 'https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png',
  veloroutenWelt: 'https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png',
  osm: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  velo: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
  pisten: 'https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png',
  satEsri: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  satCH: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg'
};
/** Voreinstellung der Detail- und Tour-Karte je Sportart, in der Schweiz (ch) und sonst (welt). */
const KARTE_JE_SPORTART = {
  rad: { ch: { grund: 'grau', velorouten: true }, welt: { grund: 'velo' } },
  wandern: { ch: { grund: 'grau', wanderwege: true }, welt: { grund: 'osm', wanderwege: true } },
  ski: { ch: { grund: 'grau', pisten: true }, welt: { grund: 'osm', pisten: true } }
};
const KARTE_SPORTARTEN = ['wandern', 'rad', 'ski', 'laufen'];
/** Kräftigere Linienfarben als in der übrigen App, damit die Spuren auf der Karte auffallen. */
const LINIEN_FARBE = { wandern: '#0f7a33', rad: '#1650c7', ski: '#5b2fc4', laufen: '#d63c12' };
/** Linienbreite je Häufigkeitsstufe (1×, 2–4×, ab 5×). */
const LINIEN_BREITE = { 1: 2.5, 2: 4, 3: 6.5 };
const HEAT_ZELLE = 30;      // Rastergröße in Web-Mercator-Metern (in der Schweiz ca. 21 m)
const HEAT_SCHRITT = 20;    // Abstand der Stichproben entlang der Linie
const HEAT_STUECK = 150;    // längere Abschnitte werden für die Einfärbung unterteilt
const DATEN_CACHE = 'sport-daten';
const RETINA = (window.devicePixelRatio || 1) >= 1.5;
const MARKIERUNG_FARBE = '#ffc400';
/** Ab dieser Zoomstufe und kleiner bekommt jede Spur einen Punkt. */
const PUNKTE_BIS_ZOOM = 11;

/** Linien werden beim Herauszoomen breiter, damit sie sichtbar bleiben. */
function breitenFaktor(zoom) {
  return zoom <= 7 ? 2.4 : zoom <= 8 ? 2.1 : zoom <= 9 ? 1.8 : zoom <= 10 ? 1.55 : zoom <= 11 ? 1.3 : zoom <= 12 ? 1.15 : 1;
}

const karteZustand = {
  filter: { wandern: true, rad: true, ski: true, laufen: false },
  nurTouren: false,
  jahr: 'alle',
  grundkarte: (() => { try { return localStorage.getItem('sport.grundkarte') || 'grau'; } catch (e) { return 'grau'; } })(),
  wanderwege: false,
  velorouten: false,
  pisten: false,
  sicht: null,        // {mitte, zoom} der letzten Ansicht
  spuren: null,       // [{id, sportart, jahr, datum, pfad, teile}]
  offen: null,        // Aktivitäten, deren Spur noch geladen oder neu berechnet wird
  laedt: false,
  veraltet: false,    // true: beim nächsten Zeichnen neu laden
  fehler: null,
  karte: null,        // Leaflet-Karte der Ansicht „Karte“
  detailKarte: null,
  tourKarte: null,
  vollbild: null,     // null, 'karte' oder 'detail'
  feineSpuren: new Map(),
  heat: null,         // {schluessel, linien, spuren}
  ebenen: [],         // [{ebene, breite}] Linien der Heatmap, Breite wird je Zoom angepasst
  punkte: null,       // Ebene mit einem Punkt je Spur (weit herausgezoomt)
  markierung: null,   // Ebene mit den gelb markierten Spuren
  markierungPopup: null,
  wiedergabe: null     // laufende Wiedergabe der Detailkarte (stop)
};

let leafletVersprechen = null;

function leafletLaden() {
  if (window.L) return Promise.resolve();
  if (!leafletVersprechen) {
    leafletVersprechen = new Promise((ok, fehler) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = LEAFLET.css.url;
      css.integrity = LEAFLET.css.sri;
      css.crossOrigin = 'anonymous';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = LEAFLET.js.url;
      js.integrity = LEAFLET.js.sri;
      js.crossOrigin = 'anonymous';
      js.onload = () => ok();
      js.onerror = () => {
        leafletVersprechen = null;
        fehler(new Error('Kartenbibliothek konnte nicht geladen werden (offline?).'));
      };
      document.head.appendChild(js);
    });
  }
  return leafletVersprechen;
}

/** Google-Polyline (Präzision 1e-5) → [[lat, lon], …] */
function polylineDekodieren(text) {
  const punkte = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const zahl = () => {
    let ergebnis = 0;
    let verschiebung = 0;
    let b;
    do {
      b = text.charCodeAt(i++) - 63;
      ergebnis |= (b & 0x1f) << verschiebung;
      verschiebung += 5;
    } while (b >= 0x20);
    return (ergebnis & 1) ? ~(ergebnis >> 1) : (ergebnis >> 1);
  };
  while (i < text.length) {
    lat += zahl();
    lon += zahl();
    punkte.push([lat / 1e5, lon / 1e5]);
  }
  return punkte;
}

/** Mehrteilige Spur (Polylines durch Leerzeichen getrennt) → [[[lat, lon], …], …] */
function spurTeile(pfad) {
  return String(pfad || '').split(' ').filter(Boolean).map(polylineDekodieren).filter(t => t.length >= 2);
}

/** Kachel-Ebene; swisstopo auf hochauflösenden Bildschirmen schärfer (halbe Kachelgröße). */
function kachelEbene(url, optionen) {
  const o = Object.assign({ maxNativeZoom: 18, maxZoom: 19 }, optionen);
  if (RETINA && url.indexOf('geo.admin.ch') >= 0) Object.assign(o, { tileSize: 128, zoomOffset: 1, maxNativeZoom: 17 });
  return L.tileLayer(url, o);
}

/** Liegen die Grenzen (ungefähr) ganz in der Schweiz? */
function inDerSchweiz(grenzen) {
  return grenzen && grenzen.isValid() && grenzen.getSouth() >= 45.75 && grenzen.getNorth() <= 47.9 &&
    grenzen.getWest() >= 5.85 && grenzen.getEast() <= 10.6;
}

/** Gespeicherte Kartenwahl einer Sportart, sonst die Voreinstellung. */
function karteWahl(sportart, schweiz) {
  const bereich = schweiz ? 'ch' : 'welt';
  const vor = (KARTE_JE_SPORTART[sportart] || {})[bereich] || { grund: schweiz ? karteZustand.grundkarte : 'osm' };
  let gespeichert = null;
  try { gespeichert = JSON.parse(localStorage.getItem('sport.karte.' + sportart + '.' + bereich) || 'null'); } catch (e) { /* egal */ }
  return Object.assign({ grund: 'grau', wanderwege: false, velorouten: false, pisten: false }, vor, gespeichert || {});
}

/**
 * Grundkarten (grau, farbig, OSM, Velokarte) und Ebenen Wanderwege und Velorouten mit Auswahl
 * oben rechts. Ohne sportart (große Karte) gilt die gemeinsame Wahl, sonst die der Sportart
 * (karteWahl). schweiz: false = Spur nicht ganz in der Schweiz (ohne Landeskarte, Ebenen von
 * Waymarked Trails). deckkraft: wie stark die Landeskarte grau erscheint.
 */
function kartenEbenen(karte, optionen) {
  const { sportart, deckkraft } = optionen;
  const schweiz = optionen.schweiz !== false;
  const grundkarten = {};
  if (schweiz) {
    grundkarten.grau = kachelEbene(KACHELN.swisstopoGrau, { opacity: deckkraft || 0.6, attribution: '© swisstopo' });
    grundkarten.farbe = kachelEbene(KACHELN.swisstopo, { opacity: 0.75, attribution: '© swisstopo' });
  }
  grundkarten.osm = kachelEbene(KACHELN.osm, { maxNativeZoom: 19, opacity: 0.75, attribution: '© OpenStreetMap-Mitwirkende' });
  grundkarten.velo = kachelEbene(KACHELN.velo, { maxNativeZoom: 19, opacity: 0.8, subdomains: 'abc', attribution: 'CyclOSM · © OpenStreetMap-Mitwirkende' });
  // Satellit: Esri überall, darüber das schärfere swisstopo-Luftbild (außerhalb der Schweiz leer)
  grundkarten.sat = L.layerGroup([
    kachelEbene(KACHELN.satEsri, { maxNativeZoom: 19, attribution: 'Bild © Esri, Maxar, Earthstar Geographics' }),
    kachelEbene(KACHELN.satCH, { attribution: 'Luftbild © swisstopo' })
  ]);
  const namen = { grau: 'Landeskarte grau', farbe: 'Landeskarte farbig', osm: 'OpenStreetMap', velo: 'Velokarte', sat: 'Satellit' };
  const welt = { maxNativeZoom: 17, opacity: 0.85, attribution: '© waymarkedtrails.org, OpenStreetMap-Mitwirkende' };
  const zusatz = {
    wanderwege: schweiz ? kachelEbene(KACHELN.wanderwege, { opacity: 0.9, attribution: 'Wanderwege © swisstopo' }) : kachelEbene(KACHELN.wanderwegeWelt, welt),
    velorouten: schweiz ? kachelEbene(KACHELN.velorouten, { opacity: 0.9, attribution: 'Velorouten © swisstopo, ASTRA' }) : kachelEbene(KACHELN.veloroutenWelt, welt)
  };
  // Pisten und Lifte nur bei Ski und auf der großen Karte
  if (!sportart || sportart === 'ski') {
    zusatz.pisten = kachelEbene(KACHELN.pisten, { maxNativeZoom: 18, opacity: 0.9, attribution: 'Pisten © OpenSnowMap.org, OpenStreetMap-Mitwirkende' });
  }
  const wahl = sportart ? karteWahl(sportart, schweiz)
    : { grund: karteZustand.grundkarte, wanderwege: karteZustand.wanderwege, velorouten: karteZustand.velorouten, pisten: karteZustand.pisten };
  (grundkarten[wahl.grund] || grundkarten.grau || grundkarten.osm).addTo(karte);
  Object.keys(zusatz).forEach(k => { if (wahl[k]) zusatz[k].addTo(karte); });
  const zusatzNamen = sportart ? { wanderwege: 'Wanderwege', velorouten: 'Velorouten', pisten: 'Pisten & Lifte' } : { wanderwege: 'Wanderwege (Schweiz)', velorouten: 'Velorouten (Schweiz)', pisten: 'Pisten & Lifte' };
  L.control.layers(
    Object.fromEntries(Object.keys(grundkarten).map(k => [namen[k], grundkarten[k]])),
    Object.assign(Object.fromEntries(Object.keys(zusatz).map(k => [zusatzNamen[k], zusatz[k]])), optionen.extra || {})
  ).addTo(karte);
  const merken = () => {
    if (!sportart) {
      try { localStorage.setItem('sport.grundkarte', karteZustand.grundkarte); } catch (err) { /* egal */ }
      return;
    }
    try { localStorage.setItem('sport.karte.' + sportart + '.' + (schweiz ? 'ch' : 'welt'), JSON.stringify(wahl)); } catch (err) { /* egal */ }
  };
  karte.on('baselayerchange', e => {
    wahl.grund = Object.keys(grundkarten).find(k => grundkarten[k] === e.layer) || 'osm';
    if (!sportart) karteZustand.grundkarte = wahl.grund;
    merken();
  });
  const ebeneSetzen = (e, an) => {
    const k = Object.keys(zusatz).find(x => zusatz[x] === e.layer);
    if (!k) return;
    wahl[k] = an;
    if (!sportart) karteZustand[k] = an;
    merken();
  };
  karte.on('overlayadd', e => ebeneSetzen(e, true));
  karte.on('overlayremove', e => ebeneSetzen(e, false));
}

// ---------------------------------------------------------------------------
// Daten
// ---------------------------------------------------------------------------

function spurenAuspacken(daten) {
  karteZustand.offen = typeof daten.offen === 'number' ? daten.offen : null;
  karteZustand.spuren = (daten.spuren || []).map(z => ({
    id: z[0], sportart: z[1], datum: z[2], jahr: Number(String(z[2]).slice(0, 4)), pfad: z[3], teile: null
  }));
}

/**
 * Lädt die Spuren: zuerst aus dem Zwischenspeicher, dann vom Netz.
 * @param {boolean} erzwingen auch laden, wenn schon Spuren da sind
 * @param {boolean} nurCache nur aus dem Zwischenspeicher (vom Netz nur, wenn dort nichts liegt)
 */
async function spurenLaden(erzwingen, nurCache) {
  if (karteZustand.laedt || (karteZustand.spuren && !erzwingen)) return;
  karteZustand.laedt = true;
  karteZustand.fehler = null;
  // Zuerst aus dem Cache (schnell, offline)
  if (!karteZustand.spuren) {
    try {
      const cache = await caches.open(DATEN_CACHE);
      const r = await cache.match('spuren.json');
      if (r) {
        spurenAuspacken(await r.json());
        if (nurCache) {
          karteZustand.laedt = false;
          spurenGeladen();
          return;
        }
        spurenGeladen();
      }
    } catch (e) { /* kein Cache verfügbar */ }
  }
  try {
    const daten = await api('spuren');
    spurenAuspacken(daten);
    try {
      const cache = await caches.open(DATEN_CACHE);
      await cache.put('spuren.json', new Response(JSON.stringify({ spuren: daten.spuren, offen: daten.offen })));
    } catch (e) { /* nicht schlimm */ }
  } catch (e) {
    karteZustand.fehler = e.message;
  } finally {
    karteZustand.laedt = false;
    spurenGeladen();
  }
}

/** Nach dem Laden der Spuren die Ansichten neu zeichnen, die sie brauchen. */
function spurenGeladen() {
  const a = zustand.ansicht;
  if (a === 'karte' || a === 'tour' || a === 'detail' || a === 'erfolge' || a === 'woche' || a === 'historie') zeichnen();
}

function gefilterteSpuren() {
  const touren = karteZustand.nurTouren ? tourenErgebnis() : null;
  return (karteZustand.spuren || []).filter(s =>
    karteZustand.filter[s.sportart] && (karteZustand.jahr === 'alle' || s.jahr === Number(karteZustand.jahr)) &&
    (!touren || touren.proAktivitaet.has(s.id)));
}

// ---------------------------------------------------------------------------
// Heatmap nach Häufigkeit
// ---------------------------------------------------------------------------

const MERC = 6378137;
function mercator(p) {
  return [p[1] * Math.PI / 180 * MERC, Math.log(Math.tan(Math.PI / 4 + p[0] * Math.PI / 360)) * MERC];
}
/**
 * Schlüssel eines Rasterfelds als kleine Ganzzahl (schnell in einer Map). Er wiederholt sich
 * alle ca. 1000 km; zwei so weit entfernte Felder teilen sich den Zähler, was praktisch
 * nie sichtbar ist.
 */
function zellSchluessel(xi, yi) {
  return ((xi & 0x7fff) << 16) | (yi & 0xffff);
}

/**
 * Zählt pro Rasterfeld die verschiedenen Spuren und teilt jede Spur in Stücke mit einer
 * Häufigkeitsstufe. Ergebnis: linien[stufe][sportart] = [[[lat, lon], …], …].
 */
function heatBerechnen(liste) {
  const zaehler = new Map(); // Schlüssel → Anzahl * 65536 + letzte Spur
  const projiziert = liste.map((s, t) => {
    if (!s.teile) s.teile = spurTeile(s.pfad);
    const marke = t % 65536;
    return s.teile.map(teil => {
      const m = teil.map(mercator);
      let letzter = -1;
      for (let i = 1; i < m.length; i++) {
        const ax = m[i - 1][0];
        const ay = m[i - 1][1];
        const dx = m[i][0] - ax;
        const dy = m[i][1] - ay;
        const n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / HEAT_SCHRITT));
        for (let k = 0; k <= n; k++) {
          const key = zellSchluessel(Math.floor((ax + dx * k / n) / HEAT_ZELLE), Math.floor((ay + dy * k / n) / HEAT_ZELLE));
          if (key === letzter) continue;
          letzter = key;
          const v = zaehler.get(key);
          if (v === undefined) zaehler.set(key, 65536 + marke);
          else if (v % 65536 !== marke) zaehler.set(key, (Math.floor(v / 65536) + 1) * 65536 + marke);
        }
      }
      return m;
    });
  });
  // Höchste Anzahl im Feld und in den drei Nachbarfeldern, die dem Punkt am nächsten liegen
  // (deckt etwa ±15 m GPS-Abweichung ab). Ergebnisse je Feld und Viertel zwischengespeichert.
  const merker = [new Map(), new Map(), new Map(), new Map()];
  const anzahl = (x, y) => {
    const fx = x / HEAT_ZELLE;
    const fy = y / HEAT_ZELLE;
    const xi = Math.floor(fx);
    const yi = Math.floor(fy);
    const nx = fx - xi < 0.5 ? -1 : 1;
    const ny = fy - yi < 0.5 ? -1 : 1;
    const key = zellSchluessel(xi, yi);
    const m = merker[(nx > 0 ? 1 : 0) + (ny > 0 ? 2 : 0)];
    const gemerkt = m.get(key);
    if (gemerkt !== undefined) return gemerkt;
    let max = 0;
    [key, zellSchluessel(xi + nx, yi), zellSchluessel(xi, yi + ny), zellSchluessel(xi + nx, yi + ny)].forEach(k => {
      const v = zaehler.get(k);
      if (v !== undefined && v >= (max + 1) * 65536) max = Math.floor(v / 65536);
    });
    m.set(key, max);
    return max;
  };
  const stufe = c => c >= 5 ? 3 : c >= 2 ? 2 : 1;
  const linien = { 1: {}, 2: {}, 3: {} };
  liste.forEach((s, t) => {
    s.teile.forEach((teil, nr) => {
      const m = projiziert[t][nr];
      let aktuell = null;
      let stufeAktuell = 0;
      const abschliessen = () => {
        if (aktuell && aktuell.length >= 2) {
          (linien[stufeAktuell][s.sportart] = linien[stufeAktuell][s.sportart] || []).push(aktuell);
        }
      };
      for (let i = 1; i < teil.length; i++) {
        const a = teil[i - 1];
        const b = teil[i];
        const ma = m[i - 1];
        const mb = m[i];
        const ex = mb[0] - ma[0];
        const ey = mb[1] - ma[1];
        const laenge = Math.sqrt(ex * ex + ey * ey); // Math.hypot ist deutlich langsamer
        const stuecke = Math.max(1, Math.ceil(laenge / HEAT_STUECK));
        for (let k = 0; k < stuecke; k++) {
          const f0 = k / stuecke;
          const f1 = (k + 1) / stuecke;
          const fm = (f0 + f1) / 2;
          const st = stufe(anzahl(ma[0] + (mb[0] - ma[0]) * fm, ma[1] + (mb[1] - ma[1]) * fm));
          const p0 = k === 0 ? a : [a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0];
          const p1 = k === stuecke - 1 ? b : [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1];
          if (st !== stufeAktuell) {
            abschliessen();
            aktuell = [p0];
            stufeAktuell = st;
          }
          aktuell.push(p1);
        }
      }
      abschliessen();
    });
  });
  return linien;
}

function heatHolen(liste) {
  const schluessel = liste.length + ':' + liste.reduce((n, s) => n + s.pfad.length, 0) + ':' +
    KARTE_SPORTARTEN.map(sa => karteZustand.filter[sa] ? 1 : 0).join('') + ':' + karteZustand.jahr + ':' + karteZustand.nurTouren;
  if (!karteZustand.heat || karteZustand.heat.schluessel !== schluessel || karteZustand.heat.spuren !== karteZustand.spuren) {
    karteZustand.heat = { schluessel, spuren: karteZustand.spuren, linien: heatBerechnen(liste) };
  }
  return karteZustand.heat.linien;
}

// ---------------------------------------------------------------------------
// Vollbild
// ---------------------------------------------------------------------------

function karteVollbild(welche) {
  if (karteZustand.vollbild) {
    history.back(); // popstate in app.js schließt das Vollbild
    return;
  }
  karteZustand.vollbild = welche;
  history.pushState({ vollbild: welche }, '');
  zeichnen();
}

const SYMBOL_VOLLBILD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const SYMBOL_VOLLBILD_AUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';

/** Leaflet-Knopf für Vollbild (unter den Zoom-Knöpfen). */
function vollbildKnopf(welche) {
  const Knopf = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const rahmen = L.DomUtil.create('div', 'leaflet-bar');
      const knopf = L.DomUtil.create('a', 'vollbild-knopf', rahmen);
      const an = karteZustand.vollbild === welche;
      knopf.href = '#';
      knopf.setAttribute('role', 'button');
      knopf.setAttribute('aria-label', an ? 'Vollbild beenden' : 'Vollbild');
      knopf.title = an ? 'Vollbild beenden' : 'Vollbild';
      knopf.innerHTML = an ? SYMBOL_VOLLBILD_AUS : SYMBOL_VOLLBILD;
      L.DomEvent.disableClickPropagation(rahmen);
      L.DomEvent.on(knopf, 'click', ev => {
        L.DomEvent.stop(ev);
        karteVollbild(welche);
      });
      return rahmen;
    }
  });
  return new Knopf();
}

function vollbildAnwenden(flaeche, welche) {
  const an = karteZustand.vollbild === welche;
  flaeche.classList.toggle('vollbild', an);
  document.body.classList.toggle('vollbild-aktiv', !!karteZustand.vollbild);
}

// ---------------------------------------------------------------------------
// Ansicht „Karte“
// ---------------------------------------------------------------------------

function ansichtKarte() {
  if ((!karteZustand.spuren || karteZustand.veraltet) && !karteZustand.laedt) {
    karteZustand.veraltet = false;
    spurenLaden(!!karteZustand.spuren);
  }
  const jahre = Array.from(new Set((karteZustand.spuren || []).map(s => s.jahr))).sort((a, b) => b - a);
  const liste = gefilterteSpuren();
  const proId = new Map(zustand.aktivitaeten.map(a => [a.id, a]));
  const kmSumme = liste.reduce((s, x) => s + ((proId.get(x.id) || {}).km || 0), 0);

  let info;
  if (karteZustand.fehler && !karteZustand.spuren) info = `<span class="hinweis-fehler">${esc(karteZustand.fehler)}</span>`;
  else if (!karteZustand.spuren) info = 'Lade Spuren …';
  else info = `<b>${liste.length}</b> ${liste.length === 1 ? 'Spur' : 'Spuren'} · ${km(kmSumme)}` +
    (karteZustand.offen ? ` · <span class="leise">${karteZustand.offen} werden noch geladen oder bereinigt</span>` : '') +
    (karteZustand.laedt ? ' · <span class="leise">aktualisiere …</span>' : '');

  return `<div class="titel-zeile"><h1>Karte</h1>${HILFE_KNOPF}</div>
    <div class="filter-reihe">
      ${KARTE_SPORTARTEN.map(sa => `<button type="button" class="chip ${karteZustand.filter[sa] ? 'an' : ''}" style="--farbe: var(--${sa})"
        data-aktion="karte-filter" data-sportart="${sa}" aria-pressed="${karteZustand.filter[sa]}">${SPORT_NAME[sa]}</button>`).join('')}
      <button type="button" class="chip ${karteZustand.nurTouren ? 'an' : ''}" style="--farbe: var(--text-2)"
        data-aktion="karte-touren" aria-pressed="${karteZustand.nurTouren}">Nur Touren</button>
      <select data-karte="jahr" aria-label="Jahr">
        <option value="alle" ${karteZustand.jahr === 'alle' ? 'selected' : ''}>Alle Jahre</option>
        ${jahre.map(j => `<option value="${j}" ${String(karteZustand.jahr) === String(j) ? 'selected' : ''}>${j}</option>`).join('')}
      </select>
    </div>
    <div id="karte" class="karte-flaeche" role="region" aria-label="Karte mit deinen Spuren"></div>
    <p class="karte-info">${info}</p>
    <div class="legende-linien" aria-hidden="true">
      <span><i style="height:${LINIEN_BREITE[1]}px"></i>1×</span>
      <span><i style="height:${LINIEN_BREITE[2]}px"></i>2–4×</span>
      <span><i style="height:${LINIEN_BREITE[3]}px"></i>5× und öfter</span>
    </div>
    <p class="leise klein-text">Je öfter du eine Strecke gegangen oder gefahren bist, desto dicker die Linie. Oben rechts lassen sich die <b>Wanderwege der Schweiz</b> einblenden: So siehst du, wo du noch nicht gewandert bist. Linie antippen für Details.</p>`;
}

/** Wird nach jedem Zeichnen der Ansicht „Karte“ aufgerufen. */
async function karteNachZeichnen() {
  const flaeche = document.getElementById('karte');
  if (!flaeche) return;
  vollbildAnwenden(flaeche, 'karte');
  try {
    await leafletLaden();
  } catch (e) {
    flaeche.innerHTML = `<p class="leer">${esc(e.message)}</p>`;
    return;
  }
  if (!document.body.contains(flaeche)) return; // inzwischen neu gezeichnet
  if (karteZustand.karte) {
    karteZustand.karte.remove();
    karteZustand.karte = null;
  }
  const karte = L.map(flaeche, { preferCanvas: true, maxZoom: 19 }); // ganze Zoomstufen: keine hellen Kachelkanten
  karteZustand.karte = karte;
  kartenEbenen(karte, { deckkraft: 0.6 });
  vollbildKnopf('karte').addTo(karte);

  // Grenzen je Spur für Antippen und Zoom
  const liste = gefilterteSpuren();
  const grenzen = L.latLngBounds([]);
  liste.forEach(s => {
    if (!s.teile) s.teile = spurTeile(s.pfad);
    if (!s.grenzen) {
      s.grenzen = L.latLngBounds([]);
      s.teile.forEach(t => s.grenzen.extend(L.latLngBounds(t)));
    }
    if (s.grenzen.isValid()) grenzen.extend(s.grenzen);
  });

  karte.on('click', e => karteAngetippt(karte, liste, e));
  const vollbildVerlassen = () => {
    if (karteZustand.vollbild) {
      karteZustand.vollbild = null;
      document.body.classList.remove('vollbild-aktiv');
      history.replaceState(null, '');
    }
  };
  karte.on('popupopen', e => {
    e.popup.getElement().querySelectorAll('.popup-knopf').forEach(knopf => {
      knopf.addEventListener('click', () => {
        vollbildVerlassen();
        detailOeffnen(knopf.dataset.id);
      });
    });
    e.popup.getElement().querySelectorAll('.popup-tour').forEach(knopf => {
      knopf.addEventListener('click', ev => {
        ev.stopPropagation();
        vollbildVerlassen();
        tourOeffnen(knopf.dataset.tour);
      });
    });
  });
  if (karteZustand.sicht) karte.setView(karteZustand.sicht.mitte, karteZustand.sicht.zoom);
  else if (grenzen.isValid()) karte.fitBounds(grenzen, { padding: [16, 16] });
  else karte.setView([46.8, 8.2], 8); // Schweiz
  karte.on('moveend', () => { karteZustand.sicht = { mitte: karte.getCenter(), zoom: karte.getZoom() }; });

  // Linien erst nach dem ersten Bild berechnen, damit die Karte sofort erscheint.
  // Pro Stufe zuerst der weiße Rand, dann die Farbe; dicke Linien obenauf.
  setTimeout(() => {
    if (karteZustand.karte !== karte) return;
    const zeichner = L.canvas({ padding: 0.5 });
    const linien = heatHolen(liste);
    const faktor = breitenFaktor(karte.getZoom());
    karteZustand.ebenen = [];
    [1, 2, 3].forEach(st => {
      const alle = [].concat(...Object.values(linien[st]));
      if (!alle.length) return;
      const rand = L.polyline(alle, { renderer: zeichner, color: '#fff', weight: (LINIEN_BREITE[st] + 3) * faktor, opacity: 0.95, interactive: false, lineCap: 'round', lineJoin: 'round' }).addTo(karte);
      karteZustand.ebenen.push({ ebene: rand, breite: LINIEN_BREITE[st] + 3 });
      Object.keys(linien[st]).forEach(sa => {
        const linie = L.polyline(linien[st][sa], { renderer: zeichner, color: LINIEN_FARBE[sa] || '#555', weight: LINIEN_BREITE[st] * faktor, opacity: 1, interactive: false, lineCap: 'round', lineJoin: 'round' }).addTo(karte);
        karteZustand.ebenen.push({ ebene: linie, breite: LINIEN_BREITE[st] });
      });
    });
    // Ein Punkt je Spur (Mitte der Strecke), nur weit herausgezoomt
    karteZustand.punkte = L.layerGroup(liste.filter(sp => sp.teile.length).map(sp => {
      const teil = sp.teile.reduce((a, b) => (b.length > a.length ? b : a));
      return L.circleMarker(teil[Math.floor(teil.length / 2)], {
        renderer: zeichner, radius: 4.5, color: '#fff', weight: 1.5, fillColor: LINIEN_FARBE[sp.sportart] || '#555', fillOpacity: 1, interactive: false
      });
    }));
    const zoomAnpassen = () => {
      const f = breitenFaktor(karte.getZoom());
      karteZustand.ebenen.forEach(x => x.ebene.setStyle({ weight: x.breite * f }));
      const zeigen = karte.getZoom() <= PUNKTE_BIS_ZOOM;
      if (zeigen && !karte.hasLayer(karteZustand.punkte)) karteZustand.punkte.addTo(karte);
      if (!zeigen && karte.hasLayer(karteZustand.punkte)) karte.removeLayer(karteZustand.punkte);
      if (karteZustand.markierung) karteZustand.markierung.eachLayer(l => l.bringToFront());
    };
    zoomAnpassen();
    karte.on('zoomend', zoomAnpassen);
  }, 30);
}

/** Markiert Spuren gelb (über allen anderen Linien); leere Liste entfernt die Markierung. */
function spurenMarkieren(karte, spuren) {
  if (karteZustand.markierung) {
    karte.removeLayer(karteZustand.markierung);
    karteZustand.markierung = null;
  }
  if (!spuren.length) return;
  const f = breitenFaktor(karte.getZoom());
  const ebenen = [];
  spuren.forEach(sp => {
    ebenen.push(L.polyline(sp.teile, { color: '#2b2100', weight: 9 * f, opacity: 0.75, interactive: false, lineCap: 'round', lineJoin: 'round' }));
    ebenen.push(L.polyline(sp.teile, { color: MARKIERUNG_FARBE, weight: 5 * f, opacity: 1, interactive: false, lineCap: 'round', lineJoin: 'round' }));
  });
  karteZustand.markierung = L.layerGroup(ebenen).addTo(karte);
}

/** Zeigt alle Aktivitäten, deren Spur nahe am angetippten Punkt liegt. */
function karteAngetippt(karte, liste, e) {
  const toleranz = 14; // Pixel
  const p = karte.latLngToLayerPoint(e.latlng);
  const ecke = karte.layerPointToLatLng(p.add([toleranz, toleranz]));
  const dLat = Math.abs(ecke.lat - e.latlng.lat);
  const dLon = Math.abs(ecke.lng - e.latlng.lng);
  const treffer = [];
  liste.forEach(s => {
    const g = s.grenzen;
    if (!g || !g.isValid() || e.latlng.lat < g.getSouth() - dLat || e.latlng.lat > g.getNorth() + dLat ||
      e.latlng.lng < g.getWest() - dLon || e.latlng.lng > g.getEast() + dLon) return;
    const nah = s.teile.some(t => {
      let vorher = karte.latLngToLayerPoint(t[0]);
      for (let i = 1; i < t.length; i++) {
        const jetzt = karte.latLngToLayerPoint(t[i]);
        if (L.LineUtil.pointToSegmentDistance(p, vorher, jetzt) <= toleranz) return true;
        vorher = jetzt;
      }
      return false;
    });
    if (nah) treffer.push(s);
  });
  if (!treffer.length) {
    spurenMarkieren(karte, []);
    return;
  }
  treffer.sort((a, b) => (a.datum < b.datum ? 1 : -1));
  const proId = new Map(zustand.aktivitaeten.map(a => [a.id, a]));
  const max = 20;
  const zeilen = treffer.slice(0, max).map(s => {
    const a = proId.get(s.id) || {};
    const hoehe = a.hm || a.hmAb ? `<br><span class="leise">↑ ${zahlFormat0.format(a.hm || 0)} m${typeof a.hmAb === 'number' ? ' · ↓ ' + zahlFormat0.format(a.hmAb) + ' m' : ''}</span>` : '';
    return `<li class="popup-eintrag" data-id="${esc(s.id)}"><b>${esc(a.name || SPORT_NAME[s.sportart])}</b><br>
      <span class="leise">${esc(datumLang(lokalesDatum(s.datum)))}${a.km ? ' · ' + km(a.km) : ''}${a.min ? ' · ' + dauer(a.min) : ''}</span>${hoehe}
      ${tourPopupZeile(s.id)}
      <button type="button" class="knopf klein popup-knopf" data-id="${esc(s.id)}">Details</button></li>`;
  }).join('');
  const popup = L.popup({ maxWidth: 290 })
    .setLatLng(e.latlng)
    .setContent(`${treffer.length > 1 ? `<b>Hier warst du ${treffer.length}×</b><br><span class="leise klein-text">Antippen markiert eine einzelne Route.</span>` : ''}<ul class="popup-liste">${zeilen}</ul>` +
      (treffer.length > max ? `<span class="leise">und ${treffer.length - max} weitere</span>` : ''))
    .openOn(karte);
  // Erst nach openOn markieren: Das Schließen des alten Popups entfernt sonst die neue Markierung
  karteZustand.markierungPopup = popup;
  spurenMarkieren(karte, treffer);
  const element = popup.getElement();
  if (element) {
    element.querySelectorAll('.popup-eintrag').forEach(li => {
      li.addEventListener('click', ev => {
        if (ev.target.closest('.popup-knopf, .popup-tour')) return;
        const sp = treffer.find(x => x.id === li.dataset.id);
        if (!sp) return;
        element.querySelectorAll('.popup-eintrag').forEach(x => x.classList.toggle('gewaehlt', x === li));
        spurenMarkieren(karte, [sp]);
      });
    });
  }
  popup.on('remove', () => {
    if (karteZustand.markierungPopup !== popup) return;
    karteZustand.markierungPopup = null;
    spurenMarkieren(karte, []);
  });
}

// ---------------------------------------------------------------------------
// Skitag: Nummern, Richtungspfeile und Pausen
// ---------------------------------------------------------------------------

/** Abschnitte [[art, nummer, breite, länge, richtung, von, bis], …] aus dem Server-Text; leer bei Fehler. */
function skiAbschnitteLesen(text) {
  try {
    const liste = JSON.parse(text || '[]');
    return Array.isArray(liste) ? liste.filter(a => Array.isArray(a) && a.length >= 7) : [];
  } catch (e) { return []; }
}

const SKI_FARBE_LIFT = '#e8590c';
const SKI_FARBE_ABFAHRT = '#5f3dc4';

function skiUhrzeit(sek) {
  return new Date(sek * 1000).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
}

/** Marker einer Pause: Uhrzeit von–bis und Dauer; die Stelle liegt auf der Karte. */
function skiPauseMarker(a) {
  const min = Math.round((a[6] - a[5]) / 60);
  const html = `<div class="ski-pause">${skiUhrzeit(a[5])}–${skiUhrzeit(a[6])}<br>Pause ${min} min</div>`;
  return L.marker([a[2], a[3]], {
    icon: L.divIcon({ className: 'ski-pause-icon', html, iconSize: [96, 34], iconAnchor: [48, 17] }),
    zIndexOffset: -1000, keyboard: false
  });
}

/** Ebene mit den Pausen-Schildern; bei kleiner Zoomstufe etwas kleiner. */
function skiAbschnittEbenen(karte, abschnitte) {
  const pausen = L.layerGroup(abschnitte.filter(a => a[0] === 'p').map(skiPauseMarker));
  const groesse = () => {
    const z = karte.getZoom();
    const c = karte.getContainer().classList;
    ['ski-z0', 'ski-z2', 'ski-z3'].forEach(k => c.remove(k));
    c.add(z >= 13 ? 'ski-z0' : z >= 12 ? 'ski-z2' : 'ski-z3');
  };
  karte.on('zoomend', groesse);
  return { pausen, groesse };
}

// ---------------------------------------------------------------------------
// Richtungspfeile entlang der Spuren (Detailkarte, alle Sportarten)
// ---------------------------------------------------------------------------

const PFEIL_ABSTAND_PX = 150;
const PFEIL_MAX = 700;

function pfeilIcon(farbe, winkel) {
  return L.divIcon({ className: 'spur-pfeil-icon', html: `<i style="--f:${farbe};transform:rotate(${Math.round(winkel)}deg)"></i>`, iconSize: [20, 20], iconAnchor: [10, 10] });
}

/**
 * Ebene mit Pfeilen in festem Abstand auf dem Bildschirm (wird beim Zoomen neu berechnet).
 * gruppen: [{teile: [[[lat, lon], …], …], farbe}]
 */
function richtungsPfeile(karte, gruppen) {
  const ebene = L.layerGroup();
  const zeichnen = () => {
    ebene.clearLayers();
    let n = 0;
    gruppen.forEach(g => g.teile.forEach(teil => {
      let rest = PFEIL_ABSTAND_PX / 2;
      let vor = karte.latLngToLayerPoint(teil[0]);
      for (let i = 1; i < teil.length; i++) {
        const q = karte.latLngToLayerPoint(teil[i]);
        const laenge = vor.distanceTo(q);
        if (laenge === 0) continue;
        let pos = 0;
        while (rest <= laenge - pos && n < PFEIL_MAX) {
          pos += rest;
          rest = PFEIL_ABSTAND_PX;
          const f = pos / laenge;
          const p = L.point(vor.x + (q.x - vor.x) * f, vor.y + (q.y - vor.y) * f);
          const winkel = Math.atan2(q.x - vor.x, -(q.y - vor.y)) * 180 / Math.PI;
          ebene.addLayer(L.marker(karte.layerPointToLatLng(p), { icon: pfeilIcon(g.farbe, winkel), interactive: false, keyboard: false }));
          n++;
        }
        rest -= laenge - pos;
        vor = q;
      }
    }));
  };
  karte.on('zoomend', zeichnen);
  return { ebene, zeichnen };
}

// ---------------------------------------------------------------------------
// Wiedergabe eines Skitags (Spur mit Uhrzeit vom Server, Spalte zeitspur)
// ---------------------------------------------------------------------------

/** Zustände der Zeitspur: 0 Skifahren, 1 Lift, 2 kurze Pause, 3 Pause ab 20 min (läuft in der Wiedergabe nur wenige Sekunden). */
const WG_GEWICHT = { 0: 1, 1: 1 / 3, 2: 1 / 3 };
const WG_TEMPOS = [40, 80, 120];
const WG_PAUSE_S = 5;      // eine lange Pause dauert in der Wiedergabe höchstens so viele Sekunden (egal wie lang sie war)
const WG_PAUSE_U = 200;    // so viel Platz (in Wiedergabe-Einheiten) belegt sie auf der Zeitleiste

/** Text „Startzeit|…“ → {t, la, lo, h, st} (je Punkt); null bei Fehler. */
function zeitspurLesen(text) {
  const k = String(text || '').indexOf('|');
  if (k < 0) return null;
  const s = text.slice(k + 1);
  let i = 0;
  const zahl = () => {
    let r = 0;
    let sh = 0;
    let b;
    do { b = s.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20 && i <= s.length);
    return (r & 1) ? ~(r >> 1) : (r >> 1);
  };
  const z = { t: [], la: [], lo: [], h: [], st: [] };
  let la = 0;
  let lo = 0;
  let h = 0;
  let t = Number(text.slice(0, k));
  while (i < s.length) {
    la += zahl(); lo += zahl(); h += zahl(); t += zahl();
    z.la.push(la / 1e5); z.lo.push(lo / 1e5); z.h.push(h); z.t.push(t); z.st.push(zahl());
  }
  return z.t.length >= 2 ? z : null;
}

/** Abstand in Metern (kleine Strecken) */
function wgMeter(la1, lo1, la2, lo2) {
  const dx = (lo2 - lo1) * 111320 * Math.cos((la1 + la2) / 2 * Math.PI / 180);
  const dy = (la2 - la1) * 110540;
  return Math.hypot(dx, dy);
}

/**
 * Bedienleiste (in der Karte) mit Abspielen, Zeitleiste, Tempo und Folgen; ein Punkt läuft über die Spur, die Karte
 * folgt in der gewählten Zoomstufe. Lift und kurze Pausen laufen 3× so schnell wie das Skifahren, lange Pausen dauern höchstens
 * WG_PAUSE_S Sekunden (die Uhrzeit läuft dabei schnell, die Dauer steht in der Anzeige).
 * statisch: Ebenen (Spur, Lifte, Pfeile), die beim Abspielen ausgeblendet werden; nur die gezogene Spur bleibt.
 * @return {{stop: function}}
 */
function wiedergabeEinbauen(karte, z, statisch) {
  const n = z.t.length;
  // Länge jeder langen Pause in echten Sekunden (für alle ihre Punkte)
  const pauseSek = new Array(n).fill(0);
  for (let i = 0; i < n - 1;) {
    if (z.st[i] !== 3) { i++; continue; }
    let j = i;
    while (j < n - 1 && z.st[j] === 3) j++;
    const dauer = z.t[j] - z.t[i];
    for (let k = i; k <= j; k++) pauseSek[k] = dauer;
    i = j;
  }
  const U = [0];
  for (let i = 0; i < n - 1; i++) {
    const dt = z.t[i + 1] - z.t[i];
    U.push(U[i] + (z.st[i] === 3 ? (pauseSek[i] > 0 ? WG_PAUSE_U * dt / pauseSek[i] : 0) : dt * (WG_GEWICHT[z.st[i]] === undefined ? 1 : WG_GEWICHT[z.st[i]])));
  }
  const umax = U[n - 1];
  // Läufe gleicher Art (Skifahren / Lift) für die gezogene Spur
  const laeufe = [];
  for (let i = 0; i < n; i++) {
    const art = z.st[i] === 0 ? 0 : z.st[i] === 1 ? 1 : -1;
    if (art < 0) continue;
    const l = laeufe[laeufe.length - 1];
    if (l && l.art === art && l.bis === i - 1) { l.bis = i; } else laeufe.push({ art, von: i, bis: i });
  }
  const hatHoehe = z.h.some(x => x !== 0);
  let u = 0;
  let spielt = false;
  let tempo = 40;
  let folgen = true;
  let letzt = 0;
  let aktIndex = -1;
  let stopp = false;

  const skiLinie = L.polyline([], { color: SKI_FARBE_ABFAHRT, weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(karte);
  const liftLinie = L.polyline([], { color: SKI_FARBE_LIFT, weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(karte);
  const kopf = L.marker([z.la[0], z.lo[0]], {
    icon: L.divIcon({ className: 'wg-kopf-icon', html: '<div class="wg-kopf"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }),
    zIndexOffset: 2000, interactive: false, keyboard: false
  }).addTo(karte);

  const leiste = L.control({ position: 'bottomleft' });
  leiste.onAdd = () => {
    const d = L.DomUtil.create('div', 'wg');
    d.innerHTML = `<div class="wg-zeile"><button type="button" class="wg-play" aria-label="Abspielen">▶</button>
      <input type="range" class="wg-regler" min="0" max="1000" step="1" value="0" aria-label="Zeitleiste"></div>
      <div class="wg-zeile"><span class="wg-gross wg-zeit">--:--</span><span class="wg-gross wg-kmh">0 km/h</span>
      <span class="wg-tempo">${WG_TEMPOS.map(t => `<button type="button" data-tempo="${t}">${t}×</button>`).join('')}</span>
      <button type="button" class="wg-folgen aktiv">Folgen</button></div>
      <div class="wg-info">Bereit</div>`;
    L.DomEvent.disableClickPropagation(d);
    L.DomEvent.disableScrollPropagation(d);
    return d;
  };
  leiste.addTo(karte);
  const el = leiste.getContainer();
  const knopf = el.querySelector('.wg-play');
  const regler = el.querySelector('.wg-regler');
  const zeitAnzeige = el.querySelector('.wg-zeit');
  const kmhAnzeige = el.querySelector('.wg-kmh');
  const info = el.querySelector('.wg-info');
  const folgenKnopf = el.querySelector('.wg-folgen');
  const tempoKnoepfe = Array.from(el.querySelectorAll('[data-tempo]'));
  const folgenSetzen = an => { folgen = an; folgenKnopf.classList.toggle('aktiv', an); };
  const tempoZeigen = () => tempoKnoepfe.forEach(b => b.classList.toggle('aktiv', Number(b.dataset.tempo) === tempo));
  tempoZeigen();

  /** Größtes i mit U[i] <= wert (bei Sprüngen über Pausen landet man danach). */
  const indexBei = wert => {
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (U[m] <= wert) lo = m; else hi = m - 1;
    }
    return lo;
  };

  const spurZeichnen = i => {
    const ski = [];
    const lift = [];
    laeufe.forEach(l => {
      if (l.von > i) return;
      const teil = [];
      for (let j = l.von; j <= Math.min(l.bis, i); j++) teil.push([z.la[j], z.lo[j]]);
      if (teil.length >= 2) (l.art === 0 ? ski : lift).push(teil);
    });
    skiLinie.setLatLngs(ski);
    liftLinie.setLatLngs(lift);
  };

  const anzeigen = (vonRegler) => {
    const i = indexBei(u);
    const j = Math.min(n - 1, i + 1);
    const f = U[j] > U[i] ? (u - U[i]) / (U[j] - U[i]) : 0;
    const la = z.la[i] + (z.la[j] - z.la[i]) * f;
    const lo = z.lo[i] + (z.lo[j] - z.lo[i]) * f;
    const zeit = z.t[i] + (z.t[j] - z.t[i]) * f;
    kopf.setLatLng([la, lo]);
    if (i !== aktIndex) {
      aktIndex = i;
      spurZeichnen(i);
    }
    if (folgen) karte.setView([la, lo], karte.getZoom(), { animate: false });
    // Tempo aus den Nachbarpunkten (ca. 3 Messpunkte, glättet das Rauschen)
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 2);
    const dt = z.t[b] - z.t[a];
    const v = dt > 0 ? wgMeter(z.la[a], z.lo[a], z.la[b], z.lo[b]) / dt * 3.6 : 0;
    const zustand = ['Skifahren', 'Lift', 'Pause', 'Pause'][z.st[i]] || '';
    let text = z.st[i] === 3 ? 'Pause ' + Math.round(pauseSek[i] / 60) + ' min' : zustand + (hatHoehe ? ' · ' + Math.round(z.h[i]) + ' m' : '');
    info.textContent = text;
    zeitAnzeige.textContent = skiUhrzeit(zeit);
    kmhAnzeige.textContent = (z.st[i] >= 2 ? 0 : Math.round(v)) + ' km/h';
    if (!vonRegler) regler.value = umax > 0 ? Math.round(u / umax * 1000) : 0;
  };

  const schritt = ts => {
    if (stopp || !spielt) return;
    const dt = Math.min(0.2, (ts - letzt) / 1000);
    letzt = ts;
    const rate = z.st[indexBei(u)] === 3 ? WG_PAUSE_U / WG_PAUSE_S : tempo;   // lange Pause: feste kurze Dauer
    u = Math.min(umax, u + dt * rate);
    anzeigen(false);
    if (u >= umax) { statischZeigen(true); spielt = false; knopf.textContent = '▶'; return; }
    requestAnimationFrame(schritt);
  };
  // Beim Abspielen nur die gezogene Spur zeigen: Spur, Lifte und Pfeile ausblenden, beim Anhalten wieder einblenden
  let ausgeblendet = [];
  const statischZeigen = an => {
    if (!an) {
      ausgeblendet = (statisch || []).filter(e => karte.hasLayer(e));
      ausgeblendet.forEach(e => karte.removeLayer(e));
    } else {
      ausgeblendet.forEach(e => e.addTo(karte));
      ausgeblendet = [];
      skiLinie.bringToFront();
      liftLinie.bringToFront();
    }
  };
  const spielenSetzen = an => {
    if (an && u >= umax) { u = 0; aktIndex = -1; }
    if (an !== spielt) statischZeigen(!an);
    spielt = an;
    knopf.textContent = an ? '❚❚' : '▶';
    if (an) { letzt = performance.now(); requestAnimationFrame(schritt); }
  };

  knopf.addEventListener('click', () => spielenSetzen(!spielt));
  regler.addEventListener('input', () => {
    u = Number(regler.value) / 1000 * umax;
    folgenSetzen(true);
    anzeigen(true);
  });
  tempoKnoepfe.forEach(b => b.addEventListener('click', () => { tempo = Number(b.dataset.tempo); tempoZeigen(); }));
  folgenKnopf.addEventListener('click', () => { folgenSetzen(!folgen); if (folgen) anzeigen(true); });
  karte.on('dragstart', () => folgenSetzen(false));
  anzeigen(false);
  return { stop: () => { stopp = true; spielt = false; } };
}

// ---------------------------------------------------------------------------
// Spur in der Detailansicht
// ---------------------------------------------------------------------------

function detailSpurHtml(a) {
  if (!a.gps || KARTE_SPORTARTEN.indexOf(a.sportart) < 0) return '';
  return `<section class="karte karte-detail-rahmen"><div id="detail-karte" class="detail-karte" role="region" aria-label="Spur dieser Aktivität"></div></section>
    <p id="detail-karte-hinweis" class="leise klein-text detail-karte-hinweis"></p>`;
}

/** Feine Spur (5 m) einer Aktivität: {fein, entferntKm} oder null; einmal je Sitzung geladen. */
async function feineSpurHolen(id) {
  let spur = karteZustand.feineSpuren.get(id);
  if (spur === undefined) {
    const d = await api('spur', { id: id });
    spur = d.fein ? { fein: d.fein, entferntKm: d.entferntKm, lifte: d.lifte || '', abschnitte: d.abschnitte || '', zeitspur: d.zeitspur || '' } : null;
    karteZustand.feineSpuren.set(id, spur);
  }
  return spur;
}

async function detailKarteNachZeichnen(id) {
  const flaeche = document.getElementById('detail-karte');
  if (!flaeche) return;
  vollbildAnwenden(flaeche, 'detail');
  try {
    await leafletLaden();
    const spur = await feineSpurHolen(id);
    if (!document.body.contains(flaeche)) return;
    if (!spur) {
      flaeche.innerHTML = '<p class="leer">Die Spur ist noch nicht geladen. Sie wird im Hintergrund nachgeholt.</p>';
      flaeche.classList.add('leer-karte');
      return;
    }
    if (karteZustand.detailKarte) karteZustand.detailKarte.remove();
    const a = zustand.aktivitaeten.find(x => x.id === id) || {};
    const teile = spurTeile(spur.fein);
    if (!teile.length) return;
    const karte = L.map(flaeche, { scrollWheelZoom: false, maxZoom: 19 });
    karteZustand.detailKarte = karte;
    const abschnitte = a.sportart === 'ski' ? skiAbschnitteLesen(spur.abschnitte) : [];
    const skiEbenen = abschnitte.length ? skiAbschnittEbenen(karte, abschnitte) : null;
    const zeitspur = a.sportart === 'ski' ? zeitspurLesen(spur.zeitspur) : null;
    // Pfeile: bei Ski mit Zeitspur nach Lift/Skifahren eingefärbt, sonst entlang der Spur (und der Lifte)
    const lifteTeile = a.sportart === 'ski' && spur.lifte ? spurTeile(spur.lifte) : [];
    let pfeilGruppen;
    if (zeitspur) {
      pfeilGruppen = [{ teile: [], farbe: SKI_FARBE_ABFAHRT }, { teile: [], farbe: SKI_FARBE_LIFT }];
      let teil = [];
      let art = -1;
      zeitspur.t.forEach((x, i) => {
        const neuArt = zeitspur.st[i] === 0 ? 0 : zeitspur.st[i] === 1 ? 1 : -1;
        if (neuArt !== art) {
          if (teil.length >= 2 && art >= 0) pfeilGruppen[art].teile.push(teil);
          teil = [];
          art = neuArt;
        }
        if (art >= 0) teil.push([zeitspur.la[i], zeitspur.lo[i]]);
      });
      if (teil.length >= 2 && art >= 0) pfeilGruppen[art].teile.push(teil);
    } else {
      pfeilGruppen = [{ teile, farbe: LINIEN_FARBE[a.sportart] || LINIEN_FARBE.wandern }];
      if (lifteTeile.length) pfeilGruppen.push({ teile: lifteTeile, farbe: SKI_FARBE_LIFT });
    }
    const pfeile = richtungsPfeile(karte, pfeilGruppen);
    const extra = { 'Richtungspfeile': pfeile.ebene };
    if (skiEbenen) extra['Pausen (ab 20 min)'] = skiEbenen.pausen;
    kartenEbenen(karte, { sportart: a.sportart || 'andere', schweiz: inDerSchweiz(L.latLngBounds([].concat(...teile))), deckkraft: 0.7, extra });
    vollbildKnopf('detail').addTo(karte);
    if (fotosZustand.fotos) fotoEbene(karte, aktivitaetFotos(a));
    const spurRand = L.polyline(teile, { color: '#fff', weight: 8, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(karte);
    const linie = L.polyline(teile, { color: LINIEN_FARBE[a.sportart] || LINIEN_FARBE.wandern, weight: 4.5, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(karte);
    // Lifte (Ski): andere Farbe, gestrichelt, damit man sie von den Abfahrten unterscheidet
    const lifte = a.sportart === 'ski' && spur.lifte ? spurTeile(spur.lifte) : [];
    const liftRand = lifte.length ? L.polyline(lifte, { color: '#fff', weight: 7, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(karte) : null;
    const liftLinie = lifte.length ? L.polyline(lifte, { color: '#e8590c', weight: 4, opacity: 1, dashArray: '2 7', lineCap: 'round', lineJoin: 'round' }).addTo(karte) : null;
    const start = teile[0][0];
    const letztes = teile[teile.length - 1];
    L.circleMarker(start, { radius: 7, color: '#fff', weight: 2, fillColor: '#2f9e63', fillOpacity: 1 }).bindTooltip('Start').addTo(karte);
    L.circleMarker(letztes[letztes.length - 1], { radius: 7, color: '#fff', weight: 2, fillColor: '#c23b3b', fillOpacity: 1 }).bindTooltip('Ziel').addTo(karte);
    karte.fitBounds(linie.getBounds(), { padding: [20, 20] });
    pfeile.ebene.addTo(karte);
    pfeile.zeichnen();
    if (skiEbenen) {
      skiEbenen.pausen.addTo(karte);
      skiEbenen.groesse();
    }
    if (karteZustand.wiedergabe) { karteZustand.wiedergabe.stop(); karteZustand.wiedergabe = null; }
    if (zeitspur) karteZustand.wiedergabe = wiedergabeEinbauen(karte, zeitspur, [spurRand, linie, liftRand, liftLinie, pfeile.ebene].filter(Boolean));
    const hinweis = document.getElementById('detail-karte-hinweis');
    const zeilen = [];
    if (lifte.length) zeilen.push('Orange gestrichelt: Lifte (' + lifte.length + ' Fahrten).');
    zeilen.push('Pfeile zeigen die Fahrtrichtung.');
    if (zeitspur) zeilen.push('Wiedergabe: Lift 3× so schnell wie Skifahren, lange Pausen dauern nur wenige Sekunden.');
    if (spur.entferntKm >= 0.1) zeilen.push('Bereinigt: ' + km(spur.entferntKm) + ' mit unrealistischem Tempo oder GPS-Sprüngen ausgeblendet (z. B. Zug).');
    if (hinweis) hinweis.textContent = zeilen.join(' ');
  } catch (e) {
    if (document.body.contains(flaeche)) flaeche.innerHTML = `<p class="leer">${esc(e.message)}</p>`;
  }
}
