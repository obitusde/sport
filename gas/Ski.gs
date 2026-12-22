/**
 * Ski.gs – Lifte, Abfahrten und Pausen aus der GPS-Spur eines Skitags erkennen
 * Version: 0.31.0 (2026-12-22)
 * Ab 0.31.0: Spalte „zeitspur“ (Spur alle 5 s mit Zeit, Höhe, Zustand) für die Wiedergabe; Testlauf skiZeitspurTest nur für den neuesten Skitag (SKI_VERSION bleibt 11, die anderen Tage folgen mit Version 12).
 * Ab 0.30.0 (Version 11): Neue Spalte „abschnitte“: nummerierte Lifte/Abfahrten mit Richtung und Pausen ab 20 min (Karte zeigt Nummern, Pfeile, Pausen); Diagnose loggt Pausen.
 * Ab 0.29.5: diagnoseSki(anzahl, datum): einzelner Tag, zeigt zusätzlich die Zeile aus dem Blatt Ski (Version, Zeiten).
 * Ab 0.29.4 (Version 10): Seilbahnen (schnell und steil bergauf, bis 14 m/s bei Steigung ab 1 m/s) werden als Lift erkannt; vorher galt für Lifte höchstens 7,5 m/s.
 * Ab 0.29.3 (Version 9): Ein Lift mit Gefälle (Höhe vorhanden) bleibt nur Lift (Gondel talwärts), wenn er sehr gleichmässig (CV ≤ 0.22) und gerade (≥ 0.98) ist; sonst Abfahrt (Ziehweg neben dem Lift).
 * Ab 0.29.2 (Version 8): Kurze Aufstiege (Tellerlift) zählen schon ab 25 s (vorher 60 s), wenn das Tempo nicht über 6,5 m/s steigt (sonst Schwung über eine Kuppe).
 * Ab 0.29.0 (Version 7): Höhe (4. Wert der Punkte aus der FIT-Datei, wenn vorhanden): Bergauf im Lifttempo ist Lift (auch ab 60 s und bei
 *   ruckelndem Tempo). Ein fast ebener Lift (gleichmässig, gerade, schneller als man fahren würde) bleibt Lift; die Mindestdauer 150 s gilt dafür weiter. Ohne Höhe (GPX/TCX) gilt
 *   die Erkennung wie bisher. Abgleich an zwei Skitagen (12.12. mit Garmin-Werten, 20.12. mit Höhen-Wahrheit): siehe PROJEKT.md.
 * Ab 0.28.0 (Version 6): Zusätzlich die Lift-Strecke je Skitag (Spalte lift_km, nach lifte_pfad); die App zeigt bei Ski die
 *   Strecke nur beim Skifahren als Distanz und die Lift-Strecke getrennt.
 * Ab 0.26.0 (Version 5): Mindestdauer eines Lifts 150 s statt 120 s (am Skitag 12.12. war ein 2-Minuten-Stück auf flacher Piste
 *   fälschlich Lift; der kürzeste echte Lift dauerte 2,9 min). Abgleich mit Garmin am 12.12.: Skizeit 92 min (Garmin 91), 19 Abfahrten
 *   (Garmin 19), Höchsttempo 77,6 km/h (Garmin 78), Liftzeit 107 min (Garmin 114).
 * Ab 0.25.0: Einstellungen der Erkennung als Objekt SKI_STANDARD (skiAnalysieren_ nimmt optional Überschreibungen);
 *   Testlauf skiTest (Wartung „Lifte testen“) probiert viele Einstellungen durch und loggt nur Zahlen.
 * Ab 0.24.0 (Version 4): Zweiter Durchgang mit längerem Fenster (±45 s, CV bis 0.7, Geradlinigkeit ab 0.93) für ruckelnde Lifte.
 *   Das Protokoll der Diagnose nennt jeden Abschnitt ab 60 s mit Art, Dauer, Tempo, Geradlinigkeit, Gleichmässigkeit und dem
 *   Grund, warum er (nicht) Lift ist.
 * Ab 0.23.0: Die Gleichmässigkeit (CV) wird nur über bewegte Intervalle gerechnet (Halt eines Lifts stört nicht mehr).
 * Ab 0.23.0 (Lifte besser erkennen, Version 3 im Blatt „Ski“): Sicher erkannte Lifte (ab SKI_LIFT_MIN_S) wachsen an
 *   beiden Enden um bis zu SKI_WEICH_S Sekunden, solange die Punkte „weich“ nach Lift aussehen (Tempo ab
 *   SKI_WEICH_MIN_MS, CV bis SKI_WEICH_CV, Geradlinigkeit ab SKI_WEICH_GERADE_KURZ im Fenster ±SKI_WEICH_FENSTER_S): Stationen und Abbremsen. Pausen bis
 *   SKI_FUELL_PAUSE_S zwischen zwei Lift-Abschnitten (Lift hält an) gehören zum Lift.
 *
 * Diagnose (diagnoseSki, App: Wartung „Skilifte erkennen“): lädt die Originaldatei der neuesten Skitage,
 * teilt die Spur nach Zeit in Abfahrt, Lift und Pause ein und loggt NUR Zahlen (Zeiten, Tempo,
 * Anzahl), keine Orte und keine Koordinaten.
 * Ab 0.19.0 wird das Ergebnis je Skitag im Blatt „Ski“ gespeichert (skiNachrechnen; sammeln()
 * rechnet neue Skitage mit, die Wartung „Ski nachrechnen“ holt ältere nach). Die App zeigt Skizeit,
 * Liftzeit, Pause, Abfahrten, Lifte und das Tempo nur auf Abfahrten; die Skiregel der Sportpunkte
 * nimmt die Skizeit (Lifte zählen nicht). Befund der Diagnose vom 15.12.: Garmins Bewegungszeit
 * enthält die Liftfahrten (Skifahren + Lift = Bewegungszeit auf 1–3 %).
 * Ab 0.21.0 steht zusätzlich der Weg der Lifte (Polyline, 15 m vereinfacht) im Blatt; die Karte der
 * Detailansicht zeichnet die Lifte in anderer Farbe über die Spur (Aktion „spur“ liefert „lifte“).
 * Ältere Tage (Version 1) werden von „Ski nachrechnen“ ergänzt.
 * Blatt „Ski“: activityId, start, status (ok | keine), ski_min, lift_min, pause_min, abfahrten, lifte,
 * ski_km, v_ski_kmh, v_max_kmh, version.
 *
 * Erkennung (nur Ort und Zeit der Punkte, keine Höhe; Lifte können auch abwärts fahren):
 *   Für jeden Punkt werden die Punkte im Zeitfenster ±SKI_FENSTER_S betrachtet:
 *   - mittleres Tempo unter SKI_PAUSE_MS: Pause (Stehen, Anstehen, Gehen),
 *   - Lift: mittleres Tempo zwischen SKI_LIFT_MIN_MS und SKI_LIFT_MAX_MS, gleichmässig
 *     (Variationskoeffizient der Tempi höchstens SKI_LIFT_CV) und fast geradlinig
 *     (Luftlinie / Weg mindestens SKI_LIFT_GERADE),
 *   - sonst Abfahrt (Skifahren).
 *   Danach: kurze Lücken zwischen Lift-Abschnitten werden Lift, Lift-Abschnitte unter
 *   SKI_LIFT_MIN_S zählen als Abfahrt. Lücken in der Aufzeichnung über SKI_LUECKE_S zählen als Pause.
 */

const SKI_FENSTER_S = 30;
const SKI_PAUSE_MS = 1.0;
const SKI_LIFT_MIN_MS = 1.2;
const SKI_LIFT_MAX_MS = 7.5;
const SKI_LIFT_CV = 0.25;
const SKI_LIFT_GERADE = 0.85;
const SKI_LIFT_MIN_S = 150;
const SKI_LUECKE_S = 15;
const SKI_FUELL_LUECKE_S = 25;   // Skifahren zwischen zwei Liften kürzer als das ist Lift
const SKI_FUELL_PAUSE_S = 120;   // Pause (Lift hält an) zwischen zwei Liften kürzer als das ist Lift
const SKI_LANG_FENSTER_S = 45;   // zweiter Durchgang: längeres Fenster …
const SKI_LANG_CV = 0.7;         // … mit lockererer Gleichmässigkeit …
const SKI_LANG_GERADE = 0.93;    // … aber strengerer Geradlinigkeit
const SKI_STEIG_MS = 0.45;       // Höhe: so schnell bergauf (m/s, über ±SKI_STEIG_FENSTER_S) im Lifttempo ist Lift
const SKI_STEIG_FENSTER_S = 15;
const SKI_STEIG_V_MIN = 1.7;     // Mindesttempo (m/s) für einen Aufstieg per Lift (schneller als Gehen/Tourenski)
const SKI_STEIG_GERADE = 0.75;
const SKI_STEIG_MIN_S = 25;      // Aufstieg per Lift zählt schon ab dieser Dauer (Tellerlift, Schlepplift, Zauberteppich)
const SKI_BERGAB_MS = -0.3;      // Lift mit Gefälle ab diesem Wert (m/s) muss sehr gleichmässig und gerade sein, sonst Abfahrt
const SKI_BERGAB_CV = 0.22;
const SKI_BERGAB_GERADE = 0.98;
const SKI_STEIG_V_MAX = 14;      // Seilbahn: bei starker Steigung (unten) darf der Aufstieg bis zu diesem Tempo (m/s) gehen
const SKI_STEIG_SCHNELL_MS = 1.0; // Steigung (m/s), ab der das höhere Tempo gilt (Skifahrer steigen nicht so schnell bergauf)
const SKI_STEIG_KURZ_VMAX = 6.5; // Kurze Aufstiege (< LIFT_MIN_S): Höchsttempo (m/s, 2,5-s-Mittel); schneller ist Schwung über eine Kuppe, kein Lift
const SKI_HALT_MS = 0.5;         // langsamer als das gilt als Halt (zählt nicht für die Gleichmässigkeit)
const SKI_WEICH_S = 60;          // so weit wächst ein sicherer Lift an jedem Ende
const SKI_WEICH_MIN_MS = 0.8;
const SKI_WEICH_CV = 0.5;
const SKI_WEICH_GERADE = 0.8;
const SKI_WEICH_GERADE_KURZ = 0.9;  // im kurzen Fenster (±8 s) strenger
const SKI_WEICH_FENSTER_S = 8;      // kurzes Fenster fürs Wachsen: näher an der Grenze Lift/Abfahrt
const SKI_ABFAHRT_MIN_S = 120;   // eine Abfahrt dauert mindestens so lange …
const SKI_ABFAHRT_MIN_KMH = 12;  // … und ist im Schnitt mindestens so schnell (sonst Flachstück/Schieben)
const SKI_TEMPO_MAX_MS = 35;     // schneller (126 km/h) von Punkt zu Punkt ist ein GPS-Sprung
const SKI_VERSION = 11;
const SKI_PAUSE_LANG_S = 1200;   // Pause für die Karte: Halt von mindestens 20 Minuten (kurzes Gehen dazwischen bis 90 s zählt mit)
const SKI_PAUSE_UNTERBRUCH_S = 90;
const SKI_ZEITSPUR_TAKT_S = 5;   // Wiedergabe: ein Punkt alle 5 Sekunden
const SKI_LIFT_TOLERANZ_M = 15;  // Vereinfachung des Lift-Wegs (Zellgrenze 50000 Zeichen)
const BLATT_SKI = 'Ski';
const SKI_SPALTEN = ['activityId', 'start', 'status', 'ski_min', 'lift_min', 'pause_min', 'abfahrten', 'lifte',
  'ski_km', 'v_ski_kmh', 'v_max_kmh', 'version', 'lifte_pfad', 'lift_km', 'abschnitte', 'zeitspur'];

/** Die Einstellungen der Erkennung als Objekt (Schlüssel = Name ohne SKI_); skiTest überschreibt einzelne. */
const SKI_STANDARD = {
  FENSTER_S: SKI_FENSTER_S,
  PAUSE_MS: SKI_PAUSE_MS,
  LIFT_MIN_MS: SKI_LIFT_MIN_MS,
  LIFT_MAX_MS: SKI_LIFT_MAX_MS,
  LIFT_CV: SKI_LIFT_CV,
  LIFT_GERADE: SKI_LIFT_GERADE,
  LIFT_MIN_S: SKI_LIFT_MIN_S,
  LUECKE_S: SKI_LUECKE_S,
  FUELL_LUECKE_S: SKI_FUELL_LUECKE_S,
  FUELL_PAUSE_S: SKI_FUELL_PAUSE_S,
  WEICH_S: SKI_WEICH_S,
  WEICH_MIN_MS: SKI_WEICH_MIN_MS,
  WEICH_CV: SKI_WEICH_CV,
  WEICH_GERADE: SKI_WEICH_GERADE,
  WEICH_GERADE_KURZ: SKI_WEICH_GERADE_KURZ,
  WEICH_FENSTER_S: SKI_WEICH_FENSTER_S,
  LANG_FENSTER_S: SKI_LANG_FENSTER_S,
  LANG_CV: SKI_LANG_CV,
  LANG_GERADE: SKI_LANG_GERADE,
  HALT_MS: SKI_HALT_MS,
  STEIG_MS: SKI_STEIG_MS,
  STEIG_FENSTER_S: SKI_STEIG_FENSTER_S,
  STEIG_V_MIN: SKI_STEIG_V_MIN,
  STEIG_GERADE: SKI_STEIG_GERADE,
  STEIG_MIN_S: SKI_STEIG_MIN_S,
  STEIG_KURZ_VMAX: SKI_STEIG_KURZ_VMAX,
  STEIG_V_MAX: SKI_STEIG_V_MAX,
  STEIG_SCHNELL_MS: SKI_STEIG_SCHNELL_MS,
  BERGAB_MS: SKI_BERGAB_MS,
  BERGAB_CV: SKI_BERGAB_CV,
  BERGAB_GERADE: SKI_BERGAB_GERADE,
  HOEHE: true,
  TEMPO_MAX_MS: SKI_TEMPO_MAX_MS
};

/**
 * Teilt eine Spur [[lat, lon, sekunden], …] in Abschnitte der Art 'ski', 'lift' oder 'pause'.
 * @return {{abschnitte: Array<{art: string, von: number, bis: number, weg: number}>, vmaxKmh: number}|null}
 */
function skiAnalysieren_(rohPunkte, opt) {
  const P = Object.assign({}, SKI_STANDARD, opt || {});
  const p = rohPunkte.filter(function (x) { return x[2] !== null && x[2] !== undefined; });
  if (p.length < 20) return null;
  const n = p.length;
  const t = p.map(function (x) { return x[2]; });
  // Summen entlang der Spur: Weg, Zeit und v² · dt (nur Intervalle ohne Lücke)
  const sumD = [0];
  const sumVV = [0];   // v² · dt nur über bewegte Intervalle (Halt eines Lifts zählt nicht für die Gleichmässigkeit)
  const sumTb = [0];   // Zeit der bewegten Intervalle
  const sumDb = [0];   // Weg der bewegten Intervalle
  const sumT = [0];
  for (let i = 1; i < n; i++) {
    const dt = t[i] - t[i - 1];
    let ok = dt > 0 && dt <= P.LUECKE_S;
    let d = ok ? spurAbstand_(p[i - 1], p[i]) : 0;
    if (ok && d / dt > P.TEMPO_MAX_MS) {
      ok = false; // GPS-Sprung: dieses Stück zählt weder für Weg noch für Zeit
      d = 0;
    }
    const v = ok ? d / dt : 0;
    sumD.push(sumD[i - 1] + d);
    const bewegt = ok && v >= P.HALT_MS;
    sumVV.push(sumVV[i - 1] + (bewegt ? v * v * dt : 0));
    sumTb.push(sumTb[i - 1] + (bewegt ? dt : 0));
    sumDb.push(sumDb[i - 1] + (bewegt ? d : 0));
    sumT.push(sumT[i - 1] + (ok ? dt : 0));
  }
  // Fenster [t - w, t + w] als Indexbereich (zwei Zeiger)
  const merkmale = function (halb, cvMax, geradeMin) {
    cvMax = cvMax === undefined ? P.LIFT_CV : cvMax;
    geradeMin = geradeMin === undefined ? P.LIFT_GERADE : geradeMin;
    const art = new Array(n);
    const tempo = new Array(n);
    const weich = new Array(n).fill(false);
    let lo = 0;
    let hi = 0;
    for (let i = 0; i < n; i++) {
      while (t[lo] < t[i] - halb) lo++;
      while (hi + 1 < n && t[hi + 1] <= t[i] + halb) hi++;
      const T = sumT[hi] - sumT[lo];
      const D = sumD[hi] - sumD[lo];
      if (T < halb * 0.5) {
        art[i] = 'pause';
        tempo[i] = 0;
        continue;
      }
      const mittel = D / T;
      const Tb = sumTb[hi] - sumTb[lo];
      const mittelB = Tb > 0 ? (sumDb[hi] - sumDb[lo]) / Tb : 0;
      const varianz = Tb > 0 ? Math.max(0, (sumVV[hi] - sumVV[lo]) / Tb - mittelB * mittelB) : 0;
      const cv = mittelB > 0 ? Math.sqrt(varianz) / mittelB : 0;
      const gerade = D > 0 ? spurAbstand_(p[lo], p[hi]) / D : 0;
      tempo[i] = mittel;
      weich[i] = mittel >= P.WEICH_MIN_MS && mittel <= P.LIFT_MAX_MS && cv <= P.WEICH_CV && gerade >= (halb < 15 ? P.WEICH_GERADE_KURZ : P.WEICH_GERADE);
      if (mittel < P.PAUSE_MS) art[i] = 'pause';
      else if (mittel >= P.LIFT_MIN_MS && mittel <= P.LIFT_MAX_MS && cv <= cvMax && gerade >= geradeMin) art[i] = 'lift';
      else art[i] = 'ski';
    }
    return { art: art, tempo: tempo, weich: weich };
  };
  const m = merkmale(P.FENSTER_S);
  // Zweiter Durchgang mit längerem Fenster (±P.LANG_FENSTER_S): glättet ruckelnde Lifte (Schlepplift, Gondel mit Halt);
  // nur sehr geradlinige Stücke, die der erste Durchgang als Abfahrt gewertet hat, werden Lift
  const lang = merkmale(P.LANG_FENSTER_S, P.LANG_CV, P.LANG_GERADE);
  for (let i = 0; i < n; i++) if (m.art[i] === 'ski' && lang.art[i] === 'lift') m.art[i] = 'lift';
  const weichKurz = merkmale(P.WEICH_FENSTER_S).weich;

  // Höhe (4. Wert der Punkte, wenn vorhanden): bergauf im Lifttempo ist Lift, auch wenn Tempo oder Richtung ruckeln
  let hoehe = null;
  if (P.HOEHE) {
    const hv = p.map(function (x) { return typeof x[3] === 'number' ? x[3] : null; });
    if (hv.filter(function (x) { return x !== null; }).length > n * 0.9) {
      for (let i = 0; i < n; i++) if (hv[i] === null) hv[i] = i > 0 ? hv[i - 1] : (hv.find(function (x) { return x !== null; }));
      hoehe = hv;
    }
  }
  const hoeheBei = function (zeit) {
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (t[mid] < zeit) lo = mid + 1; else hi = mid;
    }
    return hoehe[lo];
  };
  if (hoehe) {
    let lo = 0;
    let hi = 0;
    for (let i = 0; i < n; i++) {
      while (t[lo] < t[i] - P.STEIG_FENSTER_S) lo++;
      while (hi + 1 < n && t[hi + 1] <= t[i] + P.STEIG_FENSTER_S) hi++;
      const dt = t[hi] - t[lo];
      const T = sumT[hi] - sumT[lo];
      if (dt < P.STEIG_FENSTER_S * 0.66 || T <= 0 || m.art[i] === 'lift') continue;
      const D = sumD[hi] - sumD[lo];
      const v = D / T;
      const gerade = D > 0 ? spurAbstand_(p[lo], p[hi]) / D : 0;
      if ((hoehe[hi] - hoehe[lo]) / dt >= P.STEIG_MS && v >= P.STEIG_V_MIN && gerade >= P.STEIG_GERADE &&
          (v <= P.LIFT_MAX_MS || (v <= P.STEIG_V_MAX && (hoehe[hi] - hoehe[lo]) / dt >= P.STEIG_SCHNELL_MS))) m.art[i] = 'lift';
    }
  }

  // Sichere Lifte (Punkte-Läufe ab P.LIFT_MIN_S) wachsen an den Enden über „weiche“ Punkte (Station, Abbremsen)
  let lauf = 0;
  while (lauf < n) {
    if (m.art[lauf] !== 'lift') { lauf++; continue; }
    let ende = lauf;
    while (ende + 1 < n && m.art[ende + 1] === 'lift') ende++;
    if (t[ende] - t[lauf] >= P.LIFT_MIN_S) {
      for (let k = ende + 1; k < n && t[k] - t[ende] <= P.WEICH_S && m.art[k] !== 'lift' && weichKurz[k]; k++) m.art[k] = 'lift';
      for (let k = lauf - 1; k >= 0 && t[lauf] - t[k] <= P.WEICH_S && m.art[k] !== 'lift' && weichKurz[k]; k--) m.art[k] = 'lift';
    }
    while (ende + 1 < n && m.art[ende + 1] === 'lift') ende++;
    lauf = ende + 1;
  }

  // Intervalle (i-1 → i) mit Art des Punktes i; Lücken in der Aufzeichnung sind Pause
  const teile = [];
  for (let i = 1; i < n; i++) {
    const dt = t[i] - t[i - 1];
    if (dt <= 0) continue;
    const luecke = dt > P.LUECKE_S;
    teile.push({ art: luecke ? 'pause' : m.art[i], von: t[i - 1], bis: t[i], weg: luecke ? 0 : sumD[i] - sumD[i - 1] });
  }
  // Gleiche Arten zusammenfassen
  const zusammen = function (liste) {
    const aus = [];
    liste.forEach(function (x) {
      const l = aus[aus.length - 1];
      if (l && l.art === x.art) {
        l.bis = x.bis;
        l.weg += x.weg;
      } else {
        aus.push({ art: x.art, von: x.von, bis: x.bis, weg: x.weg });
      }
    });
    return aus;
  };
  let a = zusammen(teile);
  // Kurze Lücken zwischen zwei Lift-Abschnitten werden Lift
  a.forEach(function (x, i) {
    if (x.art !== 'lift' && i > 0 && i < a.length - 1 && a[i - 1].art === 'lift' && a[i + 1].art === 'lift' &&
        x.bis - x.von < (x.art === 'pause' ? P.FUELL_PAUSE_S : P.FUELL_LUECKE_S)) x.art = 'lift';
  });
  a = zusammen(a);
  // Zu kurze Lift-Abschnitte sind Abfahrt; mit Höhe zählt ein deutlicher Aufstieg schon ab P.STEIG_MIN_S
  const kurzTempo = merkmale(2.5);
  const steigung = function (x) { return hoehe && x.bis > x.von ? (hoeheBei(x.bis) - hoeheBei(x.von)) / (x.bis - x.von) : null; };
  a.forEach(function (x) {
    if (x.art !== 'lift') return;
    const dauerX = x.bis - x.von;
    const st = steigung(x);
    if (dauerX >= P.LIFT_MIN_S) return;
    let vKurz = 0;
    for (let i = 0; i < n; i++) if (t[i] >= x.von && t[i] <= x.bis && kurzTempo.tempo[i] > vKurz) vKurz = kurzTempo.tempo[i];
    if (!(st !== null && st >= P.STEIG_MS && dauerX >= P.STEIG_MIN_S && vKurz <= P.STEIG_KURZ_VMAX)) x.art = 'ski';
  });
  a = zusammen(a);

  // Höchstes Tempo auf Abfahrten: Mittel über 5 Sekunden (einzelne GPS-Ausreißer zählen nicht)
  const kurz = merkmale(2.5);
  let vmax = 0;
  const abfahrtsZeit = function (zeit) {
    for (let k = 0; k < a.length; k++) if (zeit >= a[k].von && zeit <= a[k].bis) return a[k].art === 'ski';
    return false;
  };
  for (let i = 0; i < n; i++) {
    if (kurz.tempo[i] > vmax && abfahrtsZeit(t[i])) vmax = kurz.tempo[i];
  }
  // Merkmale je Abschnitt (fürs Log): Tempo, Geradlinigkeit (Luftlinie / Weg), Gleichmässigkeit über bewegte Intervalle
  a.forEach(function (x) {
    let d = 0;
    let tb = 0;
    let db = 0;
    let vv = 0;
    let erster = null;
    let letzter = null;
    for (let i = 1; i < n; i++) {
      if (t[i] < x.von || t[i - 1] > x.bis) continue;
      const dt = t[i] - t[i - 1];
      if (dt <= 0 || dt > P.LUECKE_S) continue;
      const dd = spurAbstand_(p[i - 1], p[i]);
      if (dd / dt > P.TEMPO_MAX_MS) continue;
      d += dd;
      if (!erster) erster = p[i - 1];
      letzter = p[i];
      if (dd / dt >= P.HALT_MS) { tb += dt; db += dd; vv += (dd / dt) * (dd / dt) * dt; }
    }
    const mb = tb > 0 ? db / tb : 0;
    x.gerade = d > 0 && erster ? spurAbstand_(erster, letzter) / d : 0;
    x.cv = mb > 0 ? Math.sqrt(Math.max(0, vv / tb - mb * mb)) / mb : 0;
    x.bewegtAnteil = (x.bis - x.von) > 0 ? tb / (x.bis - x.von) : 0;
  });
  // Bergab "Lift" (Gondel talwärts) nur, wenn sehr gleichmässig und gerade; sonst ist es eine Abfahrt (Ziehweg, Schleichfahrt neben dem Lift)
  if (hoehe) {
    let geaendert = false;
    a.forEach(function (x) {
      const st = steigung(x);
      if (x.art === 'lift' && st !== null && st <= P.BERGAB_MS && (x.cv > P.BERGAB_CV || x.gerade < P.BERGAB_GERADE)) { x.art = 'ski'; geaendert = true; }
    });
    if (geaendert) {
      const m = [];
      a.forEach(function (x) {
        const l = m[m.length - 1];
        if (l && l.art === x.art) { l.bis = x.bis; l.weg += x.weg; } else m.push(x);
      });
      a = m;
    }
  }
  return { abschnitte: a, vmaxKmh: vmax * 3.6, punkte: p };
}

/** Lädt die Punkte [[lat, lon, sekunden], …] einer Aktivität aus der Originaldatei (FIT, sonst GPX/TCX). */
function skiPunkte_(id) {
  const antwort = garminAbruf_(PFAD_DATEI + id, null, { accept: '*/*', leise: true });
  if (antwort.getResponseCode() !== 200) throw new Error('HTTP ' + antwort.getResponseCode());
  let dateien;
  try {
    dateien = Utilities.unzip(antwort.getBlob().setContentType('application/zip'));
  } catch (e) {
    dateien = [antwort.getBlob()];
  }
  let punkte = [];
  dateien.forEach(function (d) {
    if (punkte.length) return;
    const bytes = d.getBytes();
    if (bytes.length > 12 && bytes[8] === 0x2e && bytes[9] === 0x46 && bytes[10] === 0x49 && bytes[11] === 0x54) {
      punkte = fitPunkte_(bytes);
    }
  });
  if (!punkte.length) {
    dateien.forEach(function (d) {
      if (punkte.length) return;
      try { punkte = xmlPunkte_(d.getDataAsString('UTF-8')).punkte; } catch (e) { /* keine GPX/TCX */ }
    });
  }
  return punkte;
}

/** Weg aller Lift-Abschnitte als Polyline-Text (Teile durch Leerzeichen getrennt); gekürzt auf die Zellgrenze. */
function skiLiftPfad_(r) {
  const teile = [];
  r.abschnitte.forEach(function (x) {
    if (x.art !== 'lift') return;
    const pkt = r.punkte.filter(function (q) { return q[2] >= x.von && q[2] <= x.bis; }).map(function (q) { return [q[0], q[1]]; });
    if (pkt.length >= 2) teile.push(pkt);
  });
  let toleranz = SKI_LIFT_TOLERANZ_M;
  let text = '';
  for (let versuch = 0; versuch < 4; versuch++) {
    text = teile.map(function (t) { return polylineKodieren_(vereinfachen_(t, toleranz)); }).join(' ');
    if (text.length <= 45000) break;
    toleranz *= 2.5;
  }
  return text.length <= 45000 ? text : '';
}

/** Abschnitte mit zusammengefassten Pausen: aufeinanderfolgende Pausen, dazwischen höchstens ein kurzes Stück (kein Lift), werden eine. */
function skiStuecke_(r) {
  const stuecke = [];
  r.abschnitte.forEach(function (x) {
    const n = stuecke.length;
    const l = stuecke[n - 1];
    const l2 = stuecke[n - 2];
    if (x.art === 'pause' && l && l.art === 'pause') { l.bis = x.bis; return; }
    if (x.art === 'pause' && l && l2 && l2.art === 'pause' && l.art !== 'lift' && l.bis - l.von <= SKI_PAUSE_UNTERBRUCH_S) {
      stuecke.pop();
      l2.bis = x.bis;
      return;
    }
    stuecke.push({ art: x.art, von: x.von, bis: x.bis, weg: x.weg });
  });
  return stuecke;
}

/** Zahl im Polyline-Format (5 Bit je Zeichen) */
function skiZahl_(v) {
  let x = v < 0 ? ~(v << 1) : (v << 1);
  let t = '';
  while (x >= 0x20) {
    t += String.fromCharCode((0x20 | (x & 0x1f)) + 63);
    x >>= 5;
  }
  return t + String.fromCharCode(x + 63);
}

/**
 * Spur mit Uhrzeit für die Wiedergabe in der App: „Startzeit(Unix)|“ und je Punkt (alle SKI_ZEITSPUR_TAKT_S Sekunden)
 * die Unterschiede zum Vorgänger: Breite und Länge (1e-5 Grad), Höhe (m), Sekunden, Zustand
 * (0 Skifahren, 1 Lift, 2 kurze Pause, 3 Pause ab 20 min). Leer, wenn zu groß für eine Zelle.
 */
function skiZeitspurText_(r) {
  const p = r.punkte;
  if (!p.length) return '';
  const stuecke = skiStuecke_(r);
  const unix = function (t) { return t < 1.5e9 ? t + 631065600 : t; };
  let k = 0;
  const zustand = function (zeit) {
    while (k < stuecke.length - 1 && zeit > stuecke[k].bis) k++;
    const x = stuecke[k];
    if (!x || x.art === 'ski') return 0;
    if (x.art === 'lift') return 1;
    return x.bis - x.von >= SKI_PAUSE_LANG_S ? 3 : 2;
  };
  let text = String(Math.round(unix(p[0][2]))) + '|';
  let la0 = 0;
  let lo0 = 0;
  let h0 = 0;
  let t0 = p[0][2];
  let letzte = -1e12;
  for (let i = 0; i < p.length; i++) {
    if (i !== p.length - 1 && p[i][2] - letzte < SKI_ZEITSPUR_TAKT_S) continue;
    const la = Math.round(p[i][0] * 1e5);
    const lo = Math.round(p[i][1] * 1e5);
    const h = typeof p[i][3] === 'number' ? Math.round(p[i][3]) : h0;
    text += skiZahl_(la - la0) + skiZahl_(lo - lo0) + skiZahl_(h - h0) + skiZahl_(Math.round(p[i][2] - t0)) + skiZahl_(zustand(p[i][2]));
    la0 = la;
    lo0 = lo;
    h0 = h;
    t0 = p[i][2];
    letzte = p[i][2];
  }
  return text.length <= 45000 ? text : '';
}

/**
 * Testlauf (Wartung „Zeitspur Testtag“): schreibt die Zeitspur NUR für den neuesten Skitag ins Blatt „Ski“ (Spalte zeitspur),
 * damit die Wiedergabe in der App ausprobiert werden kann, bevor alle Skitage neu gerechnet werden. Loggt nur Zahlen.
 */
function skiZeitspurTest() {
  const k = aktivitaetenKompakt_();
  const i = {};
  k.spalten.forEach(function (name, n) { i[name] = n; });
  const z = k.zeilen.filter(function (x) { return x[i.sportart] === 'ski' && x[i.gps] === true; })
    .sort(function (x, y) { return String(y[i.start]) < String(x[i.start]) ? -1 : 1; })[0];
  if (!z) { log_('Zeitspur-Test: kein Skitag mit GPS gefunden.'); return; }
  const t0 = Date.now();
  const r = skiAnalysieren_(skiPunkte_(z[i.id]));
  if (!r) { log_('Zeitspur-Test: zu wenige Punkte'); return; }
  const text = skiZeitspurText_(r);
  const blatt = skiBlatt_();
  const treffer = blatt.getRange(2, 1, Math.max(1, blatt.getLastRow() - 1), 1).createTextFinder(String(z[i.id])).matchEntireCell(true).findNext();
  if (!treffer) { log_('Zeitspur-Test: Skitag steht nicht im Blatt Ski (erst „Ski nachrechnen“)'); return; }
  blatt.getRange(treffer.getRow(), SKI_SPALTEN.indexOf('zeitspur') + 1).setValue(text);
  log_('Zeitspur-Test: Tag ' + String(z[i.start]).substring(0, 10) + ', ' + r.punkte.length + ' Punkte, Zeitspur ' + text.length + ' Zeichen' +
    (text ? '' : ' (zu groß, nicht gespeichert)') + ', ' + Math.round((Date.now() - t0) / 100) / 10 + ' s');
}

/**
 * Nummerierte Lifte und Abfahrten (Reihenfolge, Richtung) und Pausen ab 20 Minuten für die Karte als JSON-Text:
 * [[art, nummer, breite, länge, richtung in Grad (0 = Nord, im Uhrzeigersinn), von, bis (Unix-Sekunden)], …];
 * art: 'l' Lift, 's' Abfahrt, 'p' Pause (Nummer 0). Position = Mitte des Abschnitts. Gleiche Zählung wie skiZusammenfassung_.
 */
function skiAbschnitteListe_(r) {
  const p = r.punkte;
  const unix = function (t) { return t < 1.5e9 ? t + 631065600 : t; };   // FIT-Zeit zählt ab 1989
  const bei = function (zeit) {
    let lo = 0;
    let hi = p.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (p[m][2] < zeit) lo = m + 1; else hi = m;
    }
    return lo;
  };
  const aus = [];
  let nr = 0;
  const stuecke = skiStuecke_(r);
  stuecke.forEach(function (x) {
    const dauer = x.bis - x.von;
    let art = null;
    if (x.art === 'lift') art = 'l';
    else if (x.art === 'ski' && dauer >= SKI_ABFAHRT_MIN_S && x.weg / dauer * 3.6 >= SKI_ABFAHRT_MIN_KMH) art = 's';
    else if (x.art === 'pause' && dauer >= SKI_PAUSE_LANG_S) art = 'p';
    if (!art) return;
    const i0 = bei(x.von);
    const i1 = Math.max(i0, Math.min(p.length - 1, bei(x.bis)));
    const mitte = (x.von + x.bis) / 2;
    const im = Math.min(i1, Math.max(i0, bei(mitte)));
    let breite;
    let laenge;
    let richtung = 0;
    if (art === 'p') {
      let sb = 0;
      let sl = 0;
      for (let i = i0; i <= i1; i++) { sb += p[i][0]; sl += p[i][1]; }
      breite = sb / (i1 - i0 + 1);
      laenge = sl / (i1 - i0 + 1);
    } else {
      breite = p[im][0];
      laenge = p[im][1];
      const halb = art === 'l' ? 20 : 15;
      const a = Math.max(i0, bei(mitte - halb));
      const b = Math.min(i1, bei(mitte + halb));
      if (b > a) {
        const dx = (p[b][1] - p[a][1]) * Math.cos(breite * Math.PI / 180);
        const dy = p[b][0] - p[a][0];
        richtung = Math.round((Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360);
      }
      nr++;
    }
    aus.push([art, art === 'p' ? 0 : nr, Math.round(breite * 1e5) / 1e5, Math.round(laenge * 1e5) / 1e5, richtung, Math.round(unix(x.von)), Math.round(unix(x.bis))]);
  });
  return aus;
}

function skiAbschnitteText_(r) {
  const text = JSON.stringify(skiAbschnitteListe_(r));
  return text.length <= 45000 ? text : '';
}

/** Fasst die Abschnitte in Zahlen zusammen (Minuten, km/h, Anzahl). */
function skiZusammenfassung_(r) {
  const z = { skiS: 0, liftS: 0, pauseS: 0, skiM: 0, liftM: 0, lifte: [], abfahrten: [] };
  r.abschnitte.forEach(function (x) {
    const s = x.bis - x.von;
    if (x.art === 'ski') {
      z.skiS += s;
      z.skiM += x.weg;
      const kmhAbf = s > 0 ? x.weg / s * 3.6 : 0;
      if (s >= SKI_ABFAHRT_MIN_S && kmhAbf >= SKI_ABFAHRT_MIN_KMH) z.abfahrten.push({ s: s, kmh: kmhAbf });
    } else if (x.art === 'lift') {
      z.liftS += s;
      z.liftM += x.weg;
      z.lifte.push({ s: s, kmh: s > 0 ? x.weg / s * 3.6 : 0 });
    } else {
      z.pauseS += s;
    }
  });
  z.skiKmh = z.skiS > 0 ? z.skiM / z.skiS * 3.6 : 0;
  z.vmaxKmh = r.vmaxKmh;
  return z;
}

// ---------------------------------------------------------------------------
// Blatt „Ski“: je Skitag gespeichert
// ---------------------------------------------------------------------------

function skiBlatt_() {
  const ss = tabelle_();
  let b = ss.getSheetByName(BLATT_SKI);
  if (!b) {
    b = ss.insertSheet(BLATT_SKI);
    b.getRange('A:B').setNumberFormat('@');
    b.getRange(1, 1, 1, SKI_SPALTEN.length).setValues([SKI_SPALTEN]).setFontWeight('bold');
    b.setFrozenRows(1);
  } else if (b.getRange(1, 1, 1, SKI_SPALTEN.length).getValues()[0].join('|') !== SKI_SPALTEN.join('|')) {
    b.getRange(1, 1, 1, SKI_SPALTEN.length).setValues([SKI_SPALTEN]).setFontWeight('bold');
  }
  return b;
}

/** Gespeicherte Skitage als {activityId: {status, ski, lift, pause, abfahrten, lifte, km, vSki, vMax}}; leer ohne Blatt. */
function skiLesen_() {
  const b = tabelle_().getSheetByName(BLATT_SKI);
  const aus = {};
  if (!b || b.getLastRow() < 2) return aus;
  // Ohne die letzte Spalte (Lift-Weg): zu gross für die Übersicht
  const liftKm = b.getRange(2, 14, b.getLastRow() - 1, 1).getValues();
  b.getRange(2, 1, b.getLastRow() - 1, 12).getValues().forEach(function (z, n) {
    if (Number(z[11]) < 1) return;
    aus[String(z[0])] = { liftKm: liftKm[n][0], version: Number(z[11]), status: z[2], ski: z[3], lift: z[4], pause: z[5], abfahrten: z[6], lifte: z[7], km: z[8], vSki: z[9], vMax: z[10] };
  });
  return aus;
}

/**
 * Rechnet Skitage mit GPS nach, die noch nicht im Blatt „Ski“ stehen (neueste zuerst), bis die Zeit
 * um ist. Netzfehler werden beim nächsten Mal wiederholt, „keine Spur“ wird gemerkt.
 * @return {{berechnet: number, offen: number}}
 */
function skiNachrechnen(sekunden, maxAnzahl) {
  const t0 = Date.now();
  sekunden = sekunden || 240;
  maxAnzahl = maxAnzahl || 1000;
  const k = aktivitaetenKompakt_();
  const i = {};
  k.spalten.forEach(function (name, n) { i[name] = n; });
  const fertig = skiLesen_();
  const blatt = skiBlatt_();
  const zeilen = {};  // activityId -> Zeile im Blatt (ältere Version wird ersetzt)
  if (blatt.getLastRow() > 1) {
    blatt.getRange(2, 1, blatt.getLastRow() - 1, 1).getValues().forEach(function (z, n) { zeilen[String(z[0])] = n + 2; });
  }
  const offen = k.zeilen.filter(function (z) { return z[i.sportart] === 'ski' && z[i.gps] === true && !(fertig[String(z[i.id])] && Number(fertig[String(z[i.id])].version) >= SKI_VERSION); })
    .sort(function (x, y) { return String(y[i.start]) < String(x[i.start]) ? -1 : 1; });
  const neu = [];
  let ersetzt = 0;
  let versuche = 0;
  for (let n = 0; n < offen.length && versuche < maxAnzahl && Date.now() - t0 < sekunden * 1000; n++) {
    const z = offen[n];
    versuche++;
    let punkte;
    try {
      punkte = skiPunkte_(z[i.id]);
    } catch (e) {
      log_('Ski: Datei nicht geladen (' + e.message + '), später nochmal');
      continue;
    }
    const r = skiAnalysieren_(punkte);
    const tag = String(z[i.start]).substring(0, 10);
    if (!r) {
      const leer = [String(z[i.id]), tag, 'keine', '', '', '', '', '', '', '', '', SKI_VERSION, '', '', '', ''];
      if (zeilen[leer[0]]) { blatt.getRange(zeilen[leer[0]], 1, 1, SKI_SPALTEN.length).setValues([leer]); ersetzt++; } else neu.push(leer);
      continue;
    }
    const s = skiZusammenfassung_(r);
    const m1 = function (sek) { return Math.round(sek / 6) / 10; };
    const zeile = [String(z[i.id]), tag, 'ok', m1(s.skiS), m1(s.liftS), m1(s.pauseS), s.abfahrten.length, s.lifte.length,
      Math.round(s.skiM / 100) / 10, Math.round(s.skiKmh * 10) / 10, Math.round(s.vmaxKmh * 10) / 10, SKI_VERSION, skiLiftPfad_(r), Math.round(s.liftM / 100) / 10, skiAbschnitteText_(r), skiZeitspurText_(r)];
    if (zeilen[zeile[0]]) { blatt.getRange(zeilen[zeile[0]], 1, 1, SKI_SPALTEN.length).setValues([zeile]); ersetzt++; } else neu.push(zeile);
  }
  if (neu.length) {
    blatt.getRange(blatt.getLastRow() + 1, 1, neu.length, SKI_SPALTEN.length).setValues(neu);
  }
  const rest = offen.length - neu.length - ersetzt;
  log_('Ski: ' + (neu.length + ersetzt) + ' Skitage berechnet, offen ' + Math.max(0, rest) + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  return { berechnet: neu.length + ersetzt, offen: Math.max(0, rest) };
}

/** Diagnose: neueste Skitage analysieren und Zahlen loggen (keine Orte, nichts gespeichert). */
function diagnoseSki(anzahl, datum) {
  anzahl = anzahl || 3;
  log_('===== Diagnose Skilifte (' + (datum ? 'Tag ' + datum : 'neueste ' + anzahl + ' Skitage') + ') =====');
  const k = aktivitaetenKompakt_();
  const i = {};
  k.spalten.forEach(function (name, n) { i[name] = n; });
  const ski = k.zeilen.filter(function (z) { return z[i.sportart] === 'ski' && z[i.gps] === true; })
    .filter(function (z) { return !datum || String(z[i.start]).substring(0, 10) === datum; })
    .sort(function (x, y) { return String(y[i.start]) < String(x[i.start]) ? -1 : 1; })
    .slice(0, anzahl);
  if (datum && ski.length) {
    // Was steht im Blatt „Ski“ für diesen Tag (Version, Zeiten)? Zum Vergleich mit der frischen Berechnung unten
    const alt = skiLesen_()[String(ski[0][i.id])];
    log_('   Blatt Ski: ' + (alt ? 'Version ' + alt.version + ', Status ' + alt.status + ', Ski ' + alt.ski + ' min, Lift ' + alt.lift + ' min, Lifte ' + alt.lifte + ' (aktuell ist Version ' + SKI_VERSION + ')' : 'kein Eintrag'));
  }
  if (!ski.length) {
    log_('Keine Ski-Aktivität mit GPS gefunden.');
    return;
  }
  const min = function (s) { return String(Math.round(s / 60 * 10) / 10).replace('.', ','); };
  const kmh = function (v) { return String(Math.round(v * 10) / 10).replace('.', ','); };
  ski.forEach(function (z, n) {
    const t0 = Date.now();
    let punkte;
    try {
      punkte = skiPunkte_(z[i.id]);
    } catch (e) {
      log_((n + 1) + '. ' + String(z[i.start]).substring(0, 10) + ': Datei nicht geladen (' + e.message + ')');
      return;
    }
    const r = skiAnalysieren_(punkte);
    if (!r) {
      log_((n + 1) + '. ' + String(z[i.start]).substring(0, 10) + ': zu wenige Punkte mit Zeit (' + punkte.length + ')');
      return;
    }
    log_('   Höhe vorhanden bei ' + punkte.filter(function (q) { return typeof q[3] === 'number'; }).length + ' von ' + punkte.length + ' Punkten');
    const s = skiZusammenfassung_(r);
    log_((n + 1) + '. ' + String(z[i.start]).substring(0, 10) + ': ' + punkte.length + ' Punkte; Bewegungszeit laut Garmin ' +
      min((z[i.min] || 0) * 60) + ' min, Gesamtzeit ' + min((z[i.minGesamt] || 0) * 60) + ' min');
    log_('   Skifahren ' + min(s.skiS) + ' min (Ø ' + kmh(s.skiKmh) + ' km/h, max ' + kmh(s.vmaxKmh) + ' km/h, ' + s.abfahrten.length + ' Abfahrten) · ' +
      'Lift ' + min(s.liftS) + ' min (' + s.lifte.length + ' Fahrten) · Pause/Gehen ' + min(s.pauseS) + ' min');
    // Nummerierte Abschnitte und lange Pausen (für die Karte): nur Zählung, Uhrzeit und Dauer, keine Orte
    const liste = skiAbschnitteListe_(r);
    const uhr = function (sek) { return Utilities.formatDate(new Date(sek * 1000), Session.getScriptTimeZone(), 'HH:mm'); };
    log_('   Karte: ' + liste.filter(function (x) { return x[0] !== 'p'; }).length + ' nummerierte Abschnitte (Lifte und Abfahrten), Pausen ab ' + Math.round(SKI_PAUSE_LANG_S / 60) + ' min: ' +
      (liste.filter(function (x) { return x[0] === 'p'; }).map(function (x) { return uhr(x[5]) + '–' + uhr(x[6]) + ' (' + Math.round((x[6] - x[5]) / 60) + ' min)'; }).join(', ') || 'keine'));
    // Alle Abschnitte ab 60 s in Reihenfolge, damit man sieht, was Lift ist und was nicht (nur Zahlen, keine Orte)
    r.abschnitte.filter(function (x) { return x.bis - x.von >= 60; }).slice(0, 120).forEach(function (x, j) {
      const dauer = x.bis - x.von;
      const kmhA = dauer > 0 ? x.weg / dauer * 3.6 : 0;
      let grund = '';
      if (x.art === 'lift') grund = 'Lift';
      else if (x.art === 'pause') grund = 'Pause (Tempo unter ' + SKI_PAUSE_MS * 3.6 + ' km/h)';
      else {
        const gruende = [];
        const ms = x.weg / dauer;
        if (ms < SKI_LIFT_MIN_MS) gruende.push('zu langsam');
        if (ms > SKI_LIFT_MAX_MS) gruende.push('zu schnell');
        if (x.gerade < SKI_LIFT_GERADE) gruende.push('nicht gerade genug');
        if (x.cv > SKI_LIFT_CV) gruende.push('zu unregelmässig');
        grund = 'Skifahren' + (gruende.length ? ' (' + gruende.join(', ') + ')' : ' (alle Werte lifttauglich, aber Mischabschnitt)');
      }
      log_('   #' + (j + 1) + ' ' + x.art + ' ' + min(dauer) + ' min, Ø ' + kmh(kmhA) + ' km/h, gerade ' + String(Math.round(x.gerade * 100) / 100).replace('.', ',') +
        ', CV ' + String(Math.round(x.cv * 100) / 100).replace('.', ',') + ': ' + grund);
    });
    s.lifte.slice(0, 40).forEach(function (x, j) {
      log_('   Lift ' + (j + 1) + ': ' + min(x.s) + ' min, Ø ' + kmh(x.kmh) + ' km/h');
    });
    s.abfahrten.slice(0, 60).forEach(function (x, j) {
      log_('   Abfahrt ' + (j + 1) + ': ' + min(x.s) + ' min, Ø ' + kmh(x.kmh) + ' km/h');
    });
    log_('   (' + Math.round((Date.now() - t0) / 100) / 10 + ' s)');
    Utilities.sleep(150);
  });
}

/** Lift-Weg (Polyline-Text) eines Skitags für die Karte; leer, wenn (noch) nicht berechnet. */
function skiSpurZusatz_(id) {
  if (!/^\d+$/.test(String(id || ''))) throw new Error('ungültige id');
  const b = tabelle_().getSheetByName(BLATT_SKI);
  if (!b || b.getLastRow() < 2) return { lifte: '', abschnitte: '', zeitspur: '' };
  const treffer = b.getRange(2, 1, b.getLastRow() - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  if (!treffer) return { lifte: '', abschnitte: '', zeitspur: '' };
  const z = b.getRange(treffer.getRow(), 1, 1, SKI_SPALTEN.length).getValues()[0];
  const ok = Number(z[11]) >= 2;
  return { lifte: ok ? String(z[12] || '') : '', abschnitte: Number(z[11]) >= 11 ? String(z[14] || '') : '', zeitspur: String(z[15] || '') };
}

function skiLiftePfad_(id) {
  if (!/^\d+$/.test(String(id || ''))) throw new Error('ungültige id');
  const b = tabelle_().getSheetByName(BLATT_SKI);
  if (!b || b.getLastRow() < 2) return '';
  const treffer = b.getRange(2, 1, b.getLastRow() - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  if (!treffer) return '';
  const z = b.getRange(treffer.getRow(), 1, 1, SKI_SPALTEN.length).getValues()[0];
  return Number(z[11]) >= 2 ? String(z[12] || '') : '';
}

/**
 * Testlauf (Wartung „Lifte testen“): rechnet die neuesten Skitage mit vielen Einstellungen durch und loggt je
 * Einstellung NUR Zahlen (Lifte, Liftzeit, Skizeit, Abfahrten, Pause, Höchsttempo). Keine Orte, keine Koordinaten.
 * Die Dateien werden einmal geladen. Zum Auswerten: Protokoll kopieren und dem Entwickler geben.
 * Ab 0.25.0.
 */
function skiTest(anzahl, sekunden) {
  const t0 = Date.now();
  anzahl = anzahl || 3;
  sekunden = sekunden || 270;
  log_('===== Test Skilifte (neueste ' + anzahl + ' Skitage, Einstellungen vollständig durchprobiert) =====');
  const k = aktivitaetenKompakt_();
  const i = {};
  k.spalten.forEach(function (name, n) { i[name] = n; });
  const tage = k.zeilen.filter(function (z) { return z[i.sportart] === 'ski' && z[i.gps] === true; })
    .sort(function (x, y) { return String(y[i.start]) < String(x[i.start]) ? -1 : 1; })
    .slice(0, anzahl);
  const daten = [];
  tage.forEach(function (z, n) {
    try {
      const p = skiPunkte_(z[i.id]);
      daten.push({ nr: n + 1, p: p, bew: z[i.min], gesamt: z[i.minGesamt] });
      log_('Tag ' + (n + 1) + ': ' + p.length + ' Punkte, Bewegungszeit laut Garmin ' + Math.round(z[i.min] || 0) + ' min, Gesamtzeit ' + Math.round(z[i.minGesamt] || 0) + ' min');
    } catch (e) {
      log_('Tag ' + (n + 1) + ': Datei nicht geladen (' + e.message + ')');
    }
  });
  if (!daten.length) return;
  const m1 = function (sek) { return Math.round(sek / 6) / 10; };
  const varianten = [{ name: 'Standard', opt: {} }];
  [20, 30, 45].forEach(function (fenster) {
    [0.25, 0.4, 0.6].forEach(function (cv) {
      [0.8, 0.85, 0.9].forEach(function (gerade) {
        [60, 90, 120].forEach(function (minS) {
          [true, false].forEach(function (lang) {
            varianten.push({
              name: 'F' + fenster + ' CV' + cv + ' G' + gerade + ' M' + minS + (lang ? ' L+' : ' L-'),
              opt: { FENSTER_S: fenster, LIFT_CV: cv, LIFT_GERADE: gerade, LIFT_MIN_S: minS, LANG_GERADE: lang ? SKI_LANG_GERADE : 2 }
            });
          });
        });
      });
    });
  });
  log_('Format je Zeile: Einstellung | je Tag: Lifte/Liftzeit min/Skizeit min/Pause min/Abfahrten/Vmax km/h');
  let fertig = 0;
  for (let v = 0; v < varianten.length && Date.now() - t0 < sekunden * 1000; v++) {
    const teile = daten.map(function (d) {
      const r = skiAnalysieren_(d.p, varianten[v].opt);
      if (!r) return '-';
      const s = skiZusammenfassung_(r);
      return s.lifte.length + '/' + m1(s.liftS) + '/' + m1(s.skiS) + '/' + m1(s.pauseS) + '/' + s.abfahrten.length + '/' + Math.round(s.vmaxKmh);
    });
    log_(varianten[v].name + ' | ' + teile.join(' | '));
    fertig++;
  }
  log_('Fertig: ' + fertig + ' von ' + varianten.length + ' Einstellungen (' + Math.round((Date.now() - t0) / 1000) + ' s).');
}
