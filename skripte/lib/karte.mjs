// Kleine Übersichtskarte der Spieletreffs: Wo in der Region gibt es Clubs?
// Ohne Kartendienst, also ohne Daten an Dritte: Die Seite kennt die Lage der Orte selbst (Liste unten, ergänzbar
// über das Blatt „Karte“ in spieletreffs.xlsx) und rechnet daraus Positionen in Prozent aus. Webseite und
// Instagram-Bild zeichnen die Karte aus denselben Daten.

// Breite und Länge der Ortsmitte (Grad). Die Orte mit Spieletreffs sind mit den Koordinaten aus Wikipedia geprüft (25.11.2026).
export const ORTE = {
  "Bad Münstereifel": [50.5531, 6.7661],
  Euskirchen: [50.6608, 6.7858],
  "Zülpich": [50.6921, 6.6471],
  Rheinbach: [50.6333, 6.9500],
  Swisttal: [50.6903, 6.9225],
  Mechernich: [50.5914, 6.6531],
  Weilerswist: [50.7525, 6.8378],
  Meckenheim: [50.6236, 7.0286],
  Kall: [50.5408, 6.5544],
  Nettersheim: [50.4931, 6.6292],
  Blankenheim: [50.4378, 6.6497],
  Schleiden: [50.5300, 6.4764],
  Hellenthal: [50.4914, 6.4342],
  Dahlem: [50.3864, 6.5486],
  Altenahr: [50.5156, 6.9822],
  "Bad Neuenahr-Ahrweiler": [50.5447, 7.1133],
  "Vettweiß": [50.7378, 6.5978],
  Nideggen: [50.6931, 6.4839],
  Erftstadt: [50.8100, 6.8100],
  "Düren": [50.8044, 6.4928],
  Bonn: [50.7374, 7.0982],
  "Köln": [50.9375, 6.9603],
};
// Graue Punkte zur Orientierung, wenn sie in den Ausschnitt passen und keinem Club-Ort zu nahe kommen
const UMGEBUNG = ["Weilerswist", "Meckenheim", "Kall", "Nettersheim", "Blankenheim", "Schleiden", "Altenahr", "Vettweiß",
  "Nideggen", "Erftstadt", "Bad Neuenahr-Ahrweiler", "Mechernich", "Euskirchen", "Zülpich", "Rheinbach", "Bad Münstereifel",
  "Düren", "Bonn", "Köln"];
// Größere Städte außerhalb des Ausschnitts: ein Pfeil am Rand zeigt die Richtung
const RICHTUNGEN = ["Köln", "Bonn", "Düren"];
// Landschaften als blasse Schrift im Hintergrund
const REGIONEN = [{ name: "Eifel", pos: [50.515, 6.88] }, { name: "Zülpicher Börde", pos: [50.725, 6.72] }];

const KM_PRO_GRAD = 111.32;
const rad = (g) => (g * Math.PI) / 180;
const rund = (n) => Math.round(n * 100) / 100;
const schluessel = (s) => String(s ?? "").toLowerCase().replace(/[‐-―]/g, "-").replace(/\s+/g, " ").trim();

export function entfernungKm([b1, l1], [b2, l2]) {
  const dy = (b1 - b2) * KM_PRO_GRAD;
  const dx = (l1 - l2) * KM_PRO_GRAD * Math.cos(rad((b1 + b2) / 2));
  return Math.hypot(dx, dy);
}

// „50.66130, 6.78730“ (so kopiert es Google Maps) oder „50,6613; 6,7873“
export function leseKoordinaten(text) {
  const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*[,;]\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(String(text ?? ""));
  if (!m) return null;
  const [b, l] = [m[1], m[2]].map((z) => Number(z.replace(",", ".")));
  return b >= 47 && b <= 56 && l >= 5 && l <= 16 ? [b, l] : null;
}

/**
 * @param {object} o
 * @param {object[]} o.clubs  Clubs mit Treffs (wie ladeSpieletreffs sie baut)
 * @param {Map<string, number[]>} [o.extra]  zusätzliche Orte vom Blatt „Karte“
 * @param {string[]} o.warnungen
 * @param {number[]} [o.verhaeltnis]  kleinstes und größtes Seitenverhältnis (Breite : Höhe)
 * @param {number} [o.zeichen]  geschätzte Breite eines Schriftzeichens in Prozent der Kartenbreite
 * @param {number} [o.zeile]  geschätzte Zeilenhöhe in Prozent der Kartenhöhe
 * @param {boolean} [o.kurz]  Kurznamen der Clubs statt der vollen Namen (für die kleine Handy-Karte)
 */
export function baueKarte({ clubs, extra = new Map(), warnungen, verhaeltnis = [1, 1.5], zeichen = 1.5, zeile = 4.4, kurz = false }) {
  const lage = new Map(Object.entries(ORTE).map(([n, p]) => [schluessel(n), p]));
  for (const [n, p] of extra) lage.set(schluessel(n), p);

  // Club-Orte: je Stadt alle Clubs, die dort einen Treff haben
  const orte = new Map();
  const fehlend = new Set();
  for (const c of clubs) {
    const anzahl = new Map();
    for (const t of c.treffs) if (t.stadt && !t.ohneKarte) anzahl.set(t.stadt, (anzahl.get(t.stadt) ?? 0) + 1);
    for (const stadt of anzahl.keys()) {
      const pos = lage.get(schluessel(stadt));
      if (!pos) { fehlend.add(stadt); continue; }
      const treffs = c.treffs.filter((t) => t.stadt === stadt);
      // Kurzfassung (Bild zum Teilen): bei Ortsteilen wie „Mechernich-Lorbach“ nur „Lorbach“
      const teile = /^([^-]+)-(.+)$/.exec(stadt);
      const anzeige = kurz && teile && lage.has(schluessel(teile[1])) ? teile[2] : stadt;
      const ort = orte.get(schluessel(stadt)) ?? { name: anzeige, stadt, pos, clubs: [] };
      // An jedem Ort steht nur der Clubname, auch am Nebenort (ohne den Namen des Treffs)
      const text = kurz ? c.kurz : c.name;
      const kats = [...new Set(treffs.flatMap((t) => t.kategorien.map((k) => k.slug)))];
      ort.clubs.push({ text, slug: c.slug, katSlugs: kats.join(" ") });
      orte.set(schluessel(stadt), ort);
    }
  }
  for (const stadt of fehlend) {
    warnungen.push(`spieletreffs.xlsx: Auf der Karte fehlt „${stadt}“, die Seite kennt die Lage des Orts nicht. Trag ihn auf dem Blatt Karte ein: Ort und Koordinaten, z. B. „50.66, 6.79“ (in Google Maps per Rechtsklick auf den Ort kopieren).`);
  }
  if (!orte.size) return null;
  const clubOrte = [...orte.values()];

  // Ausschnitt: alle Club-Orte mit etwa 8 km Rand, mindestens 25 km breit, Seitenverhältnis wie vorgegeben (Standard 1:1 bis 3:2)
  const breiten = clubOrte.map((o) => o.pos[0]), laengen = clubOrte.map((o) => o.pos[1]);
  let bMin = Math.min(...breiten) - 0.07, bMax = Math.max(...breiten) + 0.07;
  let lMin = Math.min(...laengen) - 0.11, lMax = Math.max(...laengen) + 0.11;
  const kos = Math.cos(rad((bMin + bMax) / 2));
  const kmBreit = () => (lMax - lMin) * KM_PRO_GRAD * kos, kmHoch = () => (bMax - bMin) * KM_PRO_GRAD;
  if (kmBreit() < 25) { const plus = (25 - kmBreit()) / 2 / (KM_PRO_GRAD * kos); lMin -= plus; lMax += plus; }
  const ziel = Math.min(Math.max(kmBreit() / kmHoch(), verhaeltnis[0]), verhaeltnis[1]);
  if (kmBreit() / kmHoch() < ziel) { const plus = (ziel * kmHoch() - kmBreit()) / 2 / (KM_PRO_GRAD * kos); lMin -= plus; lMax += plus; }
  else { const plus = (kmBreit() / ziel - kmHoch()) / 2 / KM_PRO_GRAD; bMin -= plus; bMax += plus; }

  const proz = ([b, l]) => ({ x: ((l - lMin) / (lMax - lMin)) * 100, y: ((bMax - b) / (bMax - bMin)) * 100 });
  const drin = (p, rand = 5) => p.x >= rand && p.x <= 100 - rand && p.y >= rand && p.y <= 100 - rand;
  const breite = 1000, hoehe = Math.round((breite * kmHoch()) / kmBreit());

  // Damit sich Beschriftungen nicht überdecken, merkt sich die Karte grob, wo schon Schrift steht
  // (geschätzt in Prozent der Kartenbreite bzw. -höhe)
  const ZEICHEN = zeichen, ZEILE = zeile;
  const belegt = [];
  const frei = (k) => k.x1 >= 0 && k.x2 <= 100 && k.y1 >= 0 && k.y2 <= 100
    && belegt.every((b) => k.x2 <= b.x1 || b.x2 <= k.x1 || k.y2 <= b.y1 || b.y2 <= k.y1);
  const neben = (p, seite, breit, hoch, oben) => (seite === "rechts"
    ? { x1: p.x - 1.5, x2: p.x + 2 + breit, y1: p.y - oben, y2: p.y - oben + hoch }
    : { x1: p.x - 2 - breit, x2: p.x + 1.5, y1: p.y - oben, y2: p.y - oben + hoch });
  const mittig = (p, breit, hoch) => ({ x1: p.x - breit / 2, x2: p.x + breit / 2, y1: p.y - hoch / 2, y2: p.y + hoch / 2 });

  // Club-Orte: Schild rechts neben dem Punkt, am rechten Rand oder wenn rechts schon etwas steht links.
  // Ist beides belegt, rückt das Schild um bis zu drei Zeilen nach oben oder unten (versatz in Zeilen).
  // Die Punkte selbst zählen auch als belegt, damit kein Schild einen anderen Punkt verdeckt.
  // Die Schilder werden in mehreren Reihenfolgen gesetzt (von Nord nach Süd, von West nach Ost …),
  // genommen wird die Fassung mit den wenigsten Überdeckungen und den kleinsten Verschiebungen.
  const punkte = clubOrte.map((o) => {
    const p = proz(o.pos), b = Math.max(1.5, ZEICHEN), h = Math.max(2, ZEILE * 0.5);
    return { x1: p.x - b, x2: p.x + b, y1: p.y - h, y2: p.y + h, ort: o };
  });
  const freiIn = (k, o, liste) => k.x1 >= 0 && k.x2 <= 100 && k.y1 >= 0 && k.y2 <= 100
    && liste.every((b) => b.ort === o || k.x2 <= b.x1 || b.x2 <= k.x1 || k.y2 <= b.y1 || b.y2 <= k.y1);
  const ueberdeckungIn = (k, o, liste) => liste.reduce((summe, b) => summe + (b.ort === o ? 0
    : Math.max(0, Math.min(k.x2, b.x2) - Math.max(k.x1, b.x1)) * Math.max(0, Math.min(k.y2, b.y2) - Math.max(k.y1, b.y1))), 0)
    + Math.max(0, -k.x1, k.x2 - 100) * 50 + Math.max(0, -k.y1, k.y2 - 100) * 50;
  const schild = (o) => {
    const p = proz(o.pos);
    // Mehrere Treffs an einem Ort: Zeile „2 Spieletreffs“ und ein Punkt vor jedem Club
    const mehrere = o.clubs.length > 1;
    const breit = Math.max(o.name.length, ...o.clubs.map((c) => (c.text.length + (mehrere ? 2 : 0)) * 0.8)) * ZEICHEN; // Clubzeile in kleinerer Schrift
    const hoch = (1.3 + o.clubs.length + (mehrere ? 0.8 : 0)) * ZEILE; // etwas Luft zum nächsten Schild
    const seiten = p.x > 66 ? ["links", "rechts"] : ["rechts", "links"];
    // Erst direkt neben dem Punkt, dann darüber oder darunter (mittig oder schräg: „oben-r“ beginnt am Punkt
    // und läuft nach rechts, „oben-l“ endet am Punkt), zuletzt um Zeilen verschoben
    const schraeg = ["oben", "unten", "oben-r", "oben-l", "unten-r", "unten-l"].map((seite) => ({ seite, versatz: 0 }));
    const versuche = [...seiten.map((seite) => ({ seite, versatz: 0 })), ...schraeg,
      ...[-1, 1, -2, 2, -3, 3].flatMap((versatz) => seiten.map((seite) => ({ seite, versatz })))];
    const kasten = (v) => {
      if (v.seite === "links" || v.seite === "rechts") return neben(p, v.seite, breit, hoch, ZEILE * (0.7 - v.versatz));
      const [lage, richtung] = v.seite.split("-");
      const x1 = richtung === "r" ? p.x - 1.5 : richtung === "l" ? p.x + 1.5 - breit : p.x - breit / 2;
      return lage === "oben" ? { x1, x2: x1 + breit, y1: p.y - 2.2 - hoch, y2: p.y - 2.2 } : { x1, x2: x1 + breit, y1: p.y + 2.2, y2: p.y + 2.2 + hoch };
    };
    return { versuche, kasten };
  };
  const setzeSchilder = (reihenfolge) => {
    const liste = [...punkte], wahlNach = new Map();
    let kosten = 0;
    for (const o of reihenfolge) {
      const { versuche, kasten } = schild(o);
      let wahl = versuche.find((v) => freiIn(kasten(v), o, liste));
      if (!wahl) {
        // Passt nirgends ganz: die Stelle mit der kleinsten Überdeckung
        const beste = versuche.map((v) => ({ v, d: ueberdeckungIn(kasten(v), o, liste) })).sort((a, b) => a.d - b.d)[0];
        wahl = beste.v;
        kosten += 100 + beste.d * 10;
      }
      kosten += Math.abs(wahl.versatz) + (wahl.seite === "links" || wahl.seite === "rechts" ? 0 : 0.5);
      liste.push(kasten(wahl));
      wahlNach.set(o, wahl);
    }
    return { kosten, liste, wahlNach };
  };
  const nach = (f) => [...clubOrte].sort((a, b) => f(proz(a.pos)) - f(proz(b.pos)));
  const fassungen = [clubOrte, [...clubOrte].reverse(), nach((p) => p.y), nach((p) => -p.y), nach((p) => p.x), nach((p) => -p.x)].map(setzeSchilder);
  const beste = fassungen.reduce((a, b) => (b.kosten < a.kosten ? b : a));
  belegt.push(...beste.liste);
  const orteAus = clubOrte.map((o) => {
    const p = proz(o.pos), wahl = beste.wahlNach.get(o);
    const katSlugs = [...new Set(o.clubs.flatMap((c) => c.katSlugs.split(" ")))].join(" ");
    return { name: o.name, stadt: o.stadt, ...rundePos(p), seite: wahl.seite, versatz: wahl.versatz, clubs: o.clubs, katSlugs };
  });
  // Nummern von Nord nach Süd, für die Handy-Karte mit Liste darunter
  [...orteAus].sort((a, b) => a.y - b.y || a.x - b.x).forEach((o, i) => { o.nr = i + 1; });

  const PFEILE = { n: "↑", s: "↓", w: "←", o: "→", nw: "↖", no: "↗", sw: "↙", so: "↘" };
  const richtungen = [];
  for (const name of RICHTUNGEN) {
    const p = proz(lage.get(schluessel(name)));
    if (p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100) continue;
    const seite = (p.y < 0 ? "n" : p.y > 100 ? "s" : "") + (p.x < 0 ? "w" : p.x > 100 ? "o" : "");
    const r = {
      text: seite.endsWith("o") ? `${name} ${PFEILE[seite]}` : `${PFEILE[seite]} ${name}`,
      x: rund(Math.min(Math.max(p.x, 3), 97)), y: rund(Math.min(Math.max(p.y, 4), 96)),
      seite: seite.endsWith("o") ? "rechts" : seite.endsWith("w") ? "links" : "mitte",
    };
    const breit = (name.length + 2) * ZEICHEN * 0.8;
    const k = r.seite === "mitte" ? mittig(r, breit, ZEILE) : neben(r, r.seite, breit, ZEILE, ZEILE / 2);
    if (!frei({ x1: Math.max(k.x1, 0), x2: Math.min(k.x2, 100), y1: Math.max(k.y1, 0), y2: Math.min(k.y2, 100) })) continue;
    belegt.push(k);
    richtungen.push(r);
  }

  const umgebung = [];
  for (const name of UMGEBUNG) {
    const pos = lage.get(schluessel(name));
    if (!pos || orte.has(schluessel(name))) continue;
    const p = proz(pos);
    if (!drin(p, 3)) continue;
    const seite = p.x > 80 ? "links" : "rechts";
    const k = neben(p, seite, name.length * ZEICHEN * 0.8, ZEILE * 0.8, ZEILE * 0.4);
    if (!frei(k)) continue;
    belegt.push(k);
    umgebung.push({ name, ...rundePos(p), seite });
  }

  const regionen = [];
  for (const r of REGIONEN) {
    const p = proz(r.pos);
    const k = mittig(p, r.name.length * ZEICHEN * 1.2, ZEILE);
    if (!drin(p, 8) || !frei(k)) continue;
    belegt.push(k);
    regionen.push({ name: r.name, ...rundePos(p) });
  }

  return { breite, hoehe, orte: orteAus, umgebung, richtungen, regionen };
}

function rundePos(p) { return { x: rund(p.x), y: rund(p.y) }; }
