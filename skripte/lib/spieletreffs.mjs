// Spieletreffs in der Region: liest daten/spieletreffs.xlsx und rechnet die konkreten Termine aus.
// Regelmäßige Treffs stehen mit ihrem Rhythmus in der Liste („Jeden 2. und 4. Dienstag“), daraus entstehen die Termine.
// Einzeltermine kommen dazu oder sagen einen Termin ab. Die Termine unseres Clubs kommen aus termine.xlsx.
import { leseDatum, leseUhrzeit, datumTeile, zeitText, namensSchluessel, slug } from "./daten.mjs";
import { baueKarte, leseKoordinaten, ORTE } from "./karte.mjs";

const MONATE_LANG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WOCHENTAGE = { sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonnabend: 6 };
const WOCHENTAG_NAMEN = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const ORDNUNGSZAHLEN = {
  erste: 1, ersten: 1, zweite: 2, zweiten: 2, dritte: 3, dritten: 3, vierte: 4, vierten: 4, "fünfte": 5, "fünften": 5,
  letzte: -1, letzten: -1, vorletzte: -2, vorletzten: -2,
};
const ZAHLWOERTER = { zwei: 2, drei: 3, vier: 4 };

// Farben der Kategorien (Blatt Kategorien, Spalte Farbe). Die Schriftfarbe auf dem Etikett wählt die Seite selbst
// (dunkel oder weiß, je nachdem, was besser lesbar ist). Die Farbe ist nie die einzige Information: Der Name steht immer dabei.
export const KATEGORIE_FARBEN = {
  gelb: "#f2c230", orange: "#e8772e", pink: "#c2335f", rosa: "#f2a7c3", "grün": "#2e7d3a", hellgruen: "#8cc265",
  blau: "#2b6cb0", hellblau: "#86c5ec", anthrazit: "#34303b", braun: "#8a5a2b", rot: "#a63a30", petrol: "#0f766e",
  "türkis": "#33b5c4", oliv: "#6b7a1f", violett: "#7c3aed", lila: "#6b3fa0", grau: "#5f6670",
};
const FARB_SCHREIBWEISEN = { gruen: "grün", tuerkis: "türkis", "hellgrün": "hellgruen" };


const ja = (wert) => /^(ja|x|1|true)$/i.test(String(wert ?? "").trim());
const text = (wert) => String(wert ?? "").trim();
const leer = (wert) => wert === null || wert === undefined || String(wert).trim() === "";
// „Kinder 6-10 Jahre“ und „Kinder 6–10 Jahre“ sind dieselbe Kategorie
const katSchluessel = (name) => namensSchluessel(name).replace(/[‐-―]/g, "-");
const liste = (wert) => text(wert).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);

function relLeuchtkraft(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// Dunkle Schrift (Tinte) oder Weiß, je nachdem, welche mehr Kontrast hat
export function schriftFarbe(hex) {
  const l = relLeuchtkraft(hex);
  const zuWeiss = 1.05 / (l + 0.05);
  const zuTinte = (l + 0.05) / (relLeuchtkraft("#2b2530") + 0.05);
  return zuTinte > zuWeiss ? "#2b2530" : "#ffffff";
}

// ---------- Rhythmus lesen ----------
// Versteht z. B.: „Jeden Dienstag“, „Dienstags“, „Jeden Dienstag und Donnerstag“, „Jeden 2. und 4. Dienstag“,
// „Jeden ersten Sonntag im Monat“, „Jeden letzten Freitag“, „Alle 2 Wochen mittwochs ab 06.01.2027“,
// „Mittwochs in geraden Kalenderwochen, November bis März“.
// Zusätze wie „ab 10.01.2027“ und „bis 30.06.2027“ grenzen den Zeitraum ein. Eine Uhrzeit im Text wird ignoriert
// (sie steht in der Spalte Uhrzeit). Gibt { regel } oder { fehler } zurück.
export function leseRhythmus(eingabe) {
  const original = text(eingabe);
  if (!original) return { fehler: "Der Rhythmus fehlt." };
  let t = ` ${original.toLowerCase().replace(/\s+/g, " ")} `;
  let ab = null, bis = null;
  t = t.replace(/\b(?:ab|seit)\s+(?:dem\s+)?(\d{1,2}\.\d{1,2}\.\d{2,4})/, (_, d) => { ab = leseDatum(d) ?? "ungültig"; return " "; });
  t = t.replace(/\bbis\s+(?:zum\s+)?(\d{1,2}\.\d{1,2}\.\d{2,4})/, (_, d) => { bis = leseDatum(d) ?? "ungültig"; return " "; });
  if (ab === "ungültig" || bis === "ungültig") return { fehler: "Das Datum nach „ab“ oder „bis“ ist ungültig." };
  // Monate wie „November bis März“ oder „April bis Oktober“ (auch über den Jahreswechsel)
  const MONATS_NAMEN = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
  let monate = null;
  const monatsMuster = MONATS_NAMEN.join("|");
  t = t.replace(new RegExp(String.raw`\b(${monatsMuster})\s+bis\s+(${monatsMuster})\b`), (_, a, b) => {
    const von = MONATS_NAMEN.indexOf(a) + 1, zu = MONATS_NAMEN.indexOf(b) + 1;
    monate = [];
    for (let m = von; ; m = (m % 12) + 1) { monate.push(m); if (m === zu) break; }
    return " ";
  });
  // „in geraden Kalenderwochen“, „ungerade KW“
  let paritaet = null;
  t = t.replace(/\b(un)?geraden?\s+(?:kalenderwochen?|kw|wochen?)\b/, (_, un) => { paritaet = un ? 1 : 0; return " "; });
  // Uhrzeiten wie „19 Uhr“, „ab 19:30“, „von 15 bis 18 Uhr“
  t = t.replace(/\b(?:ab|um|von)?\s*\d{1,2}(?:[:.]\d{2})?\s*(?:uhr|h)\b/g, " ").replace(/\b(?:ab|um|von|bis)\s+\d{1,2}[:.]\d{2}\b/g, " ");
  t = t.replace(/\(.*?\)/g, " ");

  const tage = [];
  for (const m of t.matchAll(/\b(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)(?:s|en)?\b/g)) {
    const tag = WOCHENTAGE[m[1]];
    if (!tage.includes(tag)) tage.push(tag);
  }
  if (!tage.length) return { fehler: "Im Rhythmus steht kein Wochentag (z. B. „Jeden Dienstag“)." };

  // Alle 2 Wochen, 14-tägig, zweiwöchentlich, jede zweite Woche
  let intervall = 1;
  const alle = /\balle\s+(\d|zwei|drei|vier)\s+wochen\b/.exec(t);
  if (alle) intervall = Number(alle[1]) || ZAHLWOERTER[alle[1]];
  else if (/\b(?:14-?tägig|vierzehntägig|zweiwöchentlich|jede\s+zweite\s+woche)\b/.test(t)) intervall = 2;
  t = t.replace(/\balle\s+\S+\s+wochen\b|\bjede\s+zweite\s+woche\b/g, " ");

  const nummern = [];
  for (const m of t.matchAll(/\b([1-5])\.(?=\s|,|$)|\b(erste|ersten|zweite|zweiten|dritte|dritten|vierte|vierten|fünfte|fünften|vorletzte|vorletzten|letzte|letzten)\b/g)) {
    const n = m[1] ? Number(m[1]) : ORDNUNGSZAHLEN[m[2]];
    if (!nummern.includes(n)) nummern.push(n);
  }

  if (nummern.length) {
    if (intervall > 1) return { fehler: "„Alle … Wochen“ und „1., 2. …“ passen nicht zusammen." };
    return { regel: { art: "monat", tage, nummern: nummern.sort((a, b) => (a < 0) - (b < 0) || a - b), ab, bis, monate, paritaet } };
  }
  // „1× im Monat samstags“ oder „monatlich“ ohne Angabe, welcher Samstag
  if (/monat|1\s*[x×]|einmal|zweimal|2\s*[x×]|unregelmäßig|nach absprache/.test(t)) {
    return { fehler: "Es ist nicht klar, an welchen Tagen im Monat. Schreib z. B. „Jeden 1. und 3. Samstag“ oder trag die Termine als Einzeltermine ein." };
  }
  // „alle 2 Wochen (gerade KW)“: die Kalenderwoche legt die Wochen fest
  if (paritaet != null) intervall = 1;
  if (intervall > 1 && !ab) return { fehler: `Bei „alle ${intervall} Wochen“ fehlt der erste Termin, z. B. „ab 06.01.2027“.` };
  return { regel: { art: "woche", tage, intervall, ab, bis, monate, paritaet } };
}

const isoTag = (d) => d.toISOString().slice(0, 10);
const plusTage = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return isoTag(d); };

// Kalenderwoche nach ISO 8601 (Woche mit dem ersten Donnerstag ist Woche 1)
export function kalenderwoche(iso) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const jan4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - jan4) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
}

// Alle Tage zwischen von und bis (jeweils einschließlich), die zur Regel passen
export function tageAusRegel(regel, von, bis) {
  const start = regel.ab && regel.ab > von ? regel.ab : von;
  const ende = regel.bis && regel.bis < bis ? regel.bis : bis;
  const tage = [];
  // Für „alle 2 Wochen“: die Woche (ab Montag) des ersten Termins zählt als Woche 0
  const montag = (iso) => plusTage(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
  const ankerMontag = regel.art === "woche" && regel.intervall > 1 ? montag(regel.ab) : null;
  for (let iso = start; iso <= ende; iso = plusTage(iso, 1)) {
    const d = new Date(iso + "T12:00:00Z");
    if (!regel.tage.includes(d.getUTCDay())) continue;
    if (regel.monate && !regel.monate.includes(d.getUTCMonth() + 1)) continue;
    if (regel.paritaet != null && kalenderwoche(iso) % 2 !== regel.paritaet) continue;
    if (regel.art === "woche") {
      if (ankerMontag) {
        const wochen = Math.round((Date.parse(montag(iso)) - Date.parse(ankerMontag)) / (7 * 86400000));
        if (wochen % regel.intervall !== 0) continue;
      }
    } else {
      const tag = d.getUTCDate();
      const tageImMonat = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      const vonVorn = Math.ceil(tag / 7);
      const vonHinten = -Math.ceil((tageImMonat - tag + 1) / 7);
      if (!regel.nummern.includes(vonVorn) && !regel.nummern.includes(vonHinten)) continue;
    }
    tage.push(iso);
  }
  return tage;
}

// „15–20 Uhr“ oder nur „15 Uhr“
// Mit offenem Ende: „18 Uhr – Open End“
const zeitSpanne = (von, bis, offen = false) => (!von ? "" : bis ? `${zeitText(von).replace(/ Uhr$/, "")}–${zeitText(bis)}` : offen ? `${zeitText(von)} – Open End` : zeitText(von));
// „Open End“ in der Spalte „Bis“
const istOffen = (wert) => /^\s*open[\s-]*end\s*$/i.test(String(wert ?? ""));
// Für die Route reicht die Stadt: „53881 Euskirchen-Wüschheim/Büllesheim“ → „53881 Euskirchen“ (findet OpenStreetMap sicher)
const routenAdresse = (adr) => adr.replace(/(\b\d{5}\s+)([^,-]+)-[^,]+$/, (ganz, plz, stadt) => (ORTE[stadt.trim()] ? plz + stadt.trim() : ganz));
// Telefonnummer für tel:-Links: „02445 852174“ → „+492445852174“
const telefonLink = (nr) => { const z = nr.replace(/[^\d+]/g, ""); return z.startsWith("+") ? z : z.startsWith("0") ? "+49" + z.slice(1) : z; };

// „53879 Euskirchen“ aus der Adresse, sonst der Ort
function stadtAus(adresse, ort) {
  const m = /\b\d{5}\s+([^,]+)$/.exec(adresse ?? "");
  return m ? m[1].trim() : (ort ?? "");
}

// Text, wenn der Ort eines eigenen Termins noch nicht feststeht
const ORT_OFFEN = "Ort noch unbekannt";

// Erster Tag des Monats, n Monate nach dem Monat von iso
function monatsAnfang(iso, n) {
  const [j, m] = iso.split("-").map(Number);
  return isoTag(new Date(Date.UTC(j, m - 1 + n, 1, 12)));
}

/**
 * @param {object} o
 * @param {(blatt: string, pflicht?: boolean) => Promise<object[]>} o.blatt  liest ein Blatt aus spieletreffs.xlsx
 * @param {string} o.heute  YYYY-MM-DD
 * @param {string[]} o.warnungen
 * @param {object[]} o.eigeneTermine  unsere Termine aus termine.xlsx (wie ladeDaten sie liefert)
 * @param {Map<string,string>} o.orte  Ort -> Adresse aus termine.xlsx (Blatt Orte)
 * @param {number} [o.monate]  wie viele Monate nach dem laufenden noch berechnet werden
 */
export async function ladeSpieletreffs({ blatt, heute, warnungen, eigeneTermine = [], orte = new Map(), monate = 3 }) {
  const wo = (b, z) => `spieletreffs.xlsx, Blatt ${b}, Zeile ${z._zeile}`;
  const bis = plusTage(monatsAnfang(heute, monate + 1), -1);

  // Kategorien
  const kategorien = [];
  const katNach = new Map();
  for (const z of await blatt("Kategorien")) {
    const name = text(z["Kategorie"]);
    if (!name) continue;
    const farbText = text(z["Farbe"]).toLowerCase();
    const farbName = FARB_SCHREIBWEISEN[farbText] ?? farbText;
    let farbe = KATEGORIE_FARBEN[farbName];
    if (!farbe && /^#[0-9a-f]{6}$/i.test(farbText)) farbe = farbText;
    if (!farbe) {
      warnungen.push(`${wo("Kategorien", z)}: Die Farbe „${z["Farbe"] ?? ""}“ kennt die Seite nicht. Erlaubt sind: ${Object.keys(KATEGORIE_FARBEN).map((f) => f[0].toUpperCase() + f.slice(1)).join(", ")}.`);
      farbe = KATEGORIE_FARBEN.grau;
    }
    const kat = {
      name, kurz: text(z["Kurz"]) || name, beschreibung: text(z["Beschreibung"]),
      farbe, schrift: schriftFarbe(farbe), slug: slug(text(z["Kurz"]) || name),
    };
    kategorien.push(kat);
    katNach.set(katSchluessel(name), kat);
    katNach.set(katSchluessel(kat.kurz), kat);
  }
  const leseKategorien = (wert, stelle) => {
    const gefunden = [];
    for (const n of liste(wert)) {
      const k = katNach.get(katSchluessel(n));
      if (!k) warnungen.push(`${stelle}: Die Kategorie „${n}“ steht nicht auf dem Blatt Kategorien.`);
      else if (!gefunden.includes(k)) gefunden.push(k);
    }
    // Immer in der Reihenfolge des Blatts Kategorien, damit die Farben überall gleich angeordnet sind
    return gefunden.sort((a, b) => kategorien.indexOf(a) - kategorien.indexOf(b));
  };

  // Clubs
  const clubs = [];
  const clubNach = new Map();
  // „Ausblenden: Ja“: Der Club bleibt mit allen Angaben in der Excel-Datei, erscheint aber nirgends auf der Seite
  const ausgeblendet = new Set();
  for (const z of await blatt("Clubs")) {
    const name = text(z["Club"]);
    if (!name) { warnungen.push(`${wo("Clubs", z)}: Der Name des Clubs fehlt.`); continue; }
    if (ja(z["Ausblenden"])) { ausgeblendet.add(namensSchluessel(name)); continue; }
    if (clubNach.has(namensSchluessel(name))) { warnungen.push(`${wo("Clubs", z)}: „${name}“ steht doppelt in der Liste.`); continue; }
    const club = {
      name, kurz: text(z["Kurzname"]) || name, slug: slug(name),
      kategorien: leseKategorien(z["Kategorien"], wo("Clubs", z)),
      beschreibung: text(z["Beschreibung"]), link: text(z["Link"]),
      linkText: /instagram\.com/i.test(text(z["Link"])) ? "Instagram" : /facebook\.com/i.test(text(z["Link"])) ? "Facebook" : "Website",
      kontakt: text(z["Kontakt"]), telefon: text(z["Telefon"]), telefonLink: telefonLink(text(z["Telefon"])), mail: text(z["E-Mail"]),
      eigene: ja(z["Termine von der Website"]), beispiel: ja(z["Beispiel"]),
      treffs: [],
    };
    // Alle Termine sind ohne Gewähr; damit Besucher vorher nachfragen können, braucht jedes Spieletreffen einen Kontakt
    if (!club.telefon && !club.mail) warnungen.push(`${wo("Clubs", z)}: Bei „${name}“ fehlt ein Kontakt (Telefon oder E-Mail). Besucher sollen Termine vorher abstimmen können.`);
    clubs.push(club);
    clubNach.set(namensSchluessel(name), club);
  }
  const findeClub = (wert, stelle) => {
    const c = clubNach.get(namensSchluessel(wert));
    if (!c && !ausgeblendet.has(namensSchluessel(wert))) warnungen.push(`${stelle}: Den Club „${text(wert)}“ gibt es auf dem Blatt Clubs nicht.`);
    return c;
  };

  const ortInfo = (ort, adresse) => {
    const adr = adresse || orte.get(ort) || "";
    const stadt = stadtAus(adr, ort);
    // „Kupferkessel, Schönau · Bad Münstereifel“, aber nicht „Gemeindesaal, Euskirchen · Euskirchen“
    const ortZeile = !ort ? "" : stadt && !ort.includes(stadt) ? `${ort} · ${stadt}` : ort;
    return { ort, adresse: adr, stadt, ortZeile, route: adr ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(routenAdresse(adr))}` : "" };
  };

  // Regelmäßige Treffs
  for (const z of await blatt("Treffs")) {
    const stelle = wo("Treffs", z);
    const club = findeClub(z["Club"], stelle);
    if (!club) continue;
    const name = text(z["Treff"]) || "Spieletreff";
    const uhrzeit = leer(z["Uhrzeit"]) ? null : leseUhrzeit(z["Uhrzeit"]);
    if (!leer(z["Uhrzeit"]) && !uhrzeit) warnungen.push(`${stelle}: Die Uhrzeit „${z["Uhrzeit"]}“ ist ungültig.`);
    const offenesEnde = istOffen(z["Bis"]);
    const endzeit = leer(z["Bis"]) || offenesEnde ? null : leseUhrzeit(z["Bis"]);
    if (!leer(z["Bis"]) && !offenesEnde && !endzeit) warnungen.push(`${stelle}: Die Uhrzeit bei „Bis“ („${z["Bis"]}“) ist ungültig. Erlaubt sind z. B. „22:00“ oder „Open End“.`);
    const kats = leer(z["Kategorien"]) ? club.kategorien : leseKategorien(z["Kategorien"], stelle);
    const treff = {
      name, schluessel: namensSchluessel(name), rhythmus: text(z["Rhythmus"]), uhrzeit, endzeit, offenesEnde, zeit: zeitSpanne(uhrzeit, endzeit, offenesEnde),
      ...ortInfo(text(z["Ort"]), text(z["Adresse"])),
      kategorien: kats, kosten: text(z["Kosten"]), anmeldung: ja(z["Anmeldung"]), hinweis: text(z["Hinweis"]),
      // „Auf Karte: Nein“: Treff ohne Punkt auf der Karte (z. B. wechselnder oder ungenauer Ort)
      ohneKarte: /^nein$/i.test(text(z["Auf Karte"])),
      regel: null,
    };
    // Bei unserem Club kommen die Termine aus termine.xlsx, der Rhythmus ist nur Beschreibung
    // „Termine folgen“: Der Treff steht schon in der Clubliste, Termine gibt es noch keine (keine Warnung)
    if (!club.eigene && !/^(?:termine\s+)?(?:folgen|folgt|noch offen)\b/i.test(treff.rhythmus)) {
      const r = leseRhythmus(treff.rhythmus);
      // Gemeldet wird erst nach den Einzelterminen: Stehen dort Termine für den Treff, ist alles in Ordnung
      if (r.fehler) treff.rhythmusFehler = `${stelle}: Rhythmus „${treff.rhythmus}“ nicht verstanden. ${r.fehler} Der Treff steht in der Liste, aber ohne Termine.`;
      else treff.regel = r.regel;
    }
    club.treffs.push(treff);
  }

  // Termine sammeln
  const termine = [];
  const neuerTermin = (club, treff, datum, o = {}) => {
    const uhrzeit = o.uhrzeit !== undefined ? o.uhrzeit : treff?.uhrzeit ?? null;
    // Ende: aus dem Einzeltermin, sonst vom Treff (aber nicht, wenn der Einzeltermin eine andere Anfangszeit hat)
    const gleicheZeit = o.uhrzeit === undefined || o.uhrzeit === treff?.uhrzeit;
    const endzeit = o.endzeit !== undefined ? o.endzeit : !gleicheZeit ? null : treff?.endzeit ?? null;
    // Open End gilt nur, wenn der Termin nichts anderes sagt (kein eigenes Ende, keine andere Anfangszeit)
    const offenesEnde = !endzeit && o.endzeit === undefined && !!treff?.offenesEnde && gleicheZeit;
    const ortTeile = o.ortOffen ? { ort: "", adresse: "", stadt: "", ortZeile: ORT_OFFEN, route: "" } : o.ort ? ortInfo(o.ort, o.adresse) : treff ? { ort: treff.ort, adresse: treff.adresse, stadt: treff.stadt, ortZeile: treff.ortZeile, route: treff.route } : ortInfo("", "");
    const kats = o.kategorien?.length ? o.kategorien : treff?.kategorien?.length ? treff.kategorien : club.kategorien;
    // Ort für den Kalender: beim passenden Treff dessen Ort (z. B. „Mechernich-Lorbach“), sonst die Stadt des Termins
    const kalOrt = o.ortOffen ? ORT_OFFEN : (treff && ortTeile.ort === treff.ort && treff.stadt) || ortTeile.stadt || ortTeile.ort || club.kurz;
    return {
      datum, teile: datumTeile(datum), uhrzeit, endzeit, offenesEnde, zeit: zeitSpanne(uhrzeit, endzeit, offenesEnde),
      kalOrt,
      club: { name: club.name, kurz: club.kurz, slug: club.slug, beispiel: club.beispiel },
      treff: o.treffName ?? treff?.name ?? "", ...ortTeile,
      kategorien: kats, katSlugs: kats.map((k) => k.slug).join(" "),
      streifen: farbStreifen(kats),
      kosten: o.kosten ?? treff?.kosten ?? "", anmeldung: o.anmeldung ?? treff?.anmeldung ?? false,
      hinweis: o.hinweis ?? treff?.hinweis ?? "", ausfall: false,
    };
  };
  for (const club of clubs) {
    for (const treff of club.treffs) {
      if (!treff.regel) continue;
      for (const datum of tageAusRegel(treff.regel, heute, bis)) termine.push(neuerTermin(club, treff, datum));
    }
  }
  // Unser Club: Termine von der Website. Der Treff gehört dazu, wenn er so heißt wie die Terminart (z. B. „Spieleabend“).
  for (const club of clubs.filter((c) => c.eigene)) {
    for (const t of eigeneTermine) {
      if (t.datum > bis) continue;
      const treff = club.treffs.find((x) => x.schluessel === namensSchluessel(t.art));
      termine.push(neuerTermin(club, treff, t.datum, {
        treffName: t.art, uhrzeit: t.uhrzeit, ort: t.ort, adresse: t.adresse,
        // Leerer Ort in termine.xlsx heißt: steht noch nicht fest. Nicht den üblichen Ort des Treffs annehmen.
        ortOffen: !t.ort,
        // Kosten: zuerst aus spieletreffs.xlsx (dort genauer, z. B. „10 €“), sonst von der Website
        kosten: treff?.kosten || t.kostenText, anmeldung: t.anmeldung, hinweis: t.hinweis,
      }));
    }
  }

  // Einzeltermine: zusätzliche Termine, geänderte Termine und Ausfälle
  for (const z of await blatt("Einzeltermine", false)) {
    const stelle = wo("Einzeltermine", z);
    const club = findeClub(z["Club"], stelle);
    if (!club) continue;
    const datum = leseDatum(z["Datum"]);
    if (!datum) { warnungen.push(`${stelle}: Das Datum „${z["Datum"] ?? ""}“ ist ungültig.`); continue; }
    if (datum < heute || datum > bis) continue;
    const treffName = text(z["Treff"]);
    const treff = treffName ? club.treffs.find((x) => x.schluessel === namensSchluessel(treffName)) : null;
    // Termine aus dem Rhythmus an diesem Tag (ohne Treff-Angabe: alle Treffs des Clubs an diesem Tag)
    const passende = termine.filter((t) => t.club.slug === club.slug && t.datum === datum && (!treffName || namensSchluessel(t.treff) === namensSchluessel(treffName)));
    if (ja(z["Fällt aus"])) {
      if (!passende.length) warnungen.push(`${stelle}: Am ${datumTeile(datum).lang} gibt es keinen Termin von „${club.name}“${treffName ? ` (${treffName})` : ""}, der ausfallen könnte.`);
      for (const t of passende) { t.ausfall = true; if (!leer(z["Hinweis"])) t.hinweis = text(z["Hinweis"]); }
      continue;
    }
    const uhrzeit = leer(z["Uhrzeit"]) ? undefined : leseUhrzeit(z["Uhrzeit"]);
    if (uhrzeit === null) warnungen.push(`${stelle}: Die Uhrzeit „${z["Uhrzeit"]}“ ist ungültig.`);
    const endzeit = leer(z["Bis"]) ? undefined : leseUhrzeit(z["Bis"]);
    if (endzeit === null) warnungen.push(`${stelle}: Die Uhrzeit bei „Bis“ („${z["Bis"]}“) ist ungültig.`);
    const o = {
      treffName: treffName || undefined, uhrzeit: uhrzeit ?? undefined, endzeit: endzeit ?? undefined,
      ort: text(z["Ort"]) || undefined, adresse: text(z["Adresse"]) || undefined,
      kategorien: leer(z["Kategorien"]) ? null : leseKategorien(z["Kategorien"], stelle),
      hinweis: leer(z["Hinweis"]) ? undefined : text(z["Hinweis"]),
    };
    // Gleicher Treff am gleichen Tag: Der Einzeltermin ändert den regelmäßigen Termin (z. B. andere Uhrzeit)
    if (treffName && passende.length) {
      const neu = neuerTermin(club, treff, datum, { ...o, treffName: passende[0].treff });
      termine.splice(termine.indexOf(passende[0]), 1, neu);
    } else {
      termine.push(neuerTermin(club, treff, datum, o));
    }
  }

  // Treffs mit unklarem Rhythmus: unproblematisch, solange Einzeltermine eingetragen sind (z. B. „Unregelmäßig, meist donnerstags“)
  for (const club of clubs) {
    for (const treff of club.treffs) {
      if (!treff.rhythmusFehler) continue;
      const hatTermine = termine.some((t) => t.club.slug === club.slug && namensSchluessel(t.treff) === treff.schluessel);
      if (!hatTermine) warnungen.push(treff.rhythmusFehler);
    }
  }

  termine.sort((a, b) => a.datum.localeCompare(b.datum) || (a.uhrzeit ?? "99").localeCompare(b.uhrzeit ?? "99") || a.club.name.localeCompare(b.club.name, "de"));

  // Nach Monat und Tag gruppiert, für die Seite und die Instagram-Bilder
  const monateListe = [];
  for (let n = 0; n <= monate; n++) {
    const anfang = monatsAnfang(heute, n);
    const [j, m] = anfang.split("-").map(Number);
    const schluessel = anfang.slice(0, 7);
    const imMonat = termine.filter((t) => t.datum.startsWith(schluessel));
    const tage = [];
    for (const t of imMonat) {
      if (tage.at(-1)?.datum !== t.datum) tage.push({ datum: t.datum, teile: t.teile, termine: [] });
      tage.at(-1).termine.push(t);
    }
    // Kalenderblatt: leere Felder vor dem 1. (Woche beginnt am Montag), dann jeder Tag mit seinen Terminen
    const anzahlTage = new Date(Date.UTC(j, m, 0)).getUTCDate();
    const versatz = (new Date(Date.UTC(j, m - 1, 1)).getUTCDay() + 6) % 7;
    const kalender = Array.from({ length: anzahlTage }, (_, i) => {
      const datum = `${schluessel}-${String(i + 1).padStart(2, "0")}`;
      return { zahl: i + 1, datum, wochenende: (versatz + i) % 7 > 4, termine: imMonat.filter((t) => t.datum === datum) };
    });
    monateListe.push({
      schluessel, name: `${MONATE_LANG[m - 1]} ${j}`, monatName: MONATE_LANG[m - 1], jahr: j,
      laufend: n === 0, termine: imMonat, tage, versatz, kalender,
      anzahl: imMonat.filter((t) => !t.ausfall).length,
    });
  }

  // Für die Clubliste: Rhythmus als ganzer Satz und die Orte des Clubs
  for (const club of clubs) {
    club.orte = [...new Set(club.treffs.filter((t) => !t.ohneKarte).map((t) => t.stadt).filter(Boolean))];
    // Treffpunkte ohne angehängte Stadt („Gemeindesaal, Euskirchen“ → „Gemeindesaal“), für die Instagram-Bilder
    club.treffOrte = [...new Set(club.treffs.map((t) => (t.stadt && t.ort.endsWith(`, ${t.stadt}`) ? t.ort.slice(0, -(t.stadt.length + 2)) : t.ort)).filter(Boolean))];
    for (const t of club.treffs) { t.streifen = farbStreifen(t.kategorien); t.katSlugs = t.kategorien.map((k) => k.slug).join(" "); }
    // Kategorien des Clubs insgesamt: eigene plus die aller Treffs
    club.alleKategorien = kategorien.filter((k) => club.kategorien.includes(k) || club.treffs.some((t) => t.kategorien.includes(k)));
    club.katSlugs = club.alleKategorien.map((k) => k.slug).join(" ");
    if (!club.treffs.length) warnungen.push(`spieletreffs.xlsx: „${club.name}“ hat noch keinen Treff auf dem Blatt Treffs.`);
  }
  const benutzt = kategorien.filter((k) => clubs.some((c) => c.alleKategorien.includes(k)) || termine.some((t) => t.kategorien.includes(k)));

  // Karte: Lage weiterer Orte vom Blatt „Karte“ (freiwillig)
  const extraOrte = new Map();
  for (const z of await blatt("Karte", false)) {
    const ort = text(z["Ort"]);
    if (!ort) continue;
    const pos = leseKoordinaten(z["Koordinaten"]);
    if (!pos) { warnungen.push(`${wo("Karte", z)}: Die Koordinaten „${z["Koordinaten"] ?? ""}“ für „${ort}“ versteht die Seite nicht. Schreib sie wie „50.66, 6.79“.`); continue; }
    extraOrte.set(ort, pos);
  }
  // Bild zum Teilen: Kurznamen und etwas kleinere Schrift, das Bild ist fast quadratisch
  const karte = baueKarte({ clubs, extra: extraOrte, warnungen, kurz: true, verhaeltnis: [1, 1.05], zeichen: 1.65, zeile: 3.2 });
  // Breite Fassung für die Webseite am PC (über die ganze Breite, Schrift dort verhältnismäßig kleiner)
  const karteBreit = karte && baueKarte({ clubs, extra: extraOrte, warnungen: [], verhaeltnis: [1.6, 1.6], zeichen: 0.9, zeile: 3 });
  // Handy: nummerierte Punkte, die Namen stehen in einer Liste unter der Karte
  const karteHandy = karte && baueKarte({ clubs, extra: extraOrte, warnungen: [], verhaeltnis: [1, 1.2], zeichen: 2.1, zeile: 5.8 });

  // Kalenderdatei (.ics) je Spieletreffen: die Termine der nächsten Monate zum Übernehmen in den eigenen Kalender
  for (const c of clubs) {
    const eigene = termine.filter((t) => t.club.slug === c.slug && !t.ausfall);
    c.anzahlTermine = eigene.length;
    c.ics = kalenderDatei(c, eigene);
  }

  // Filter nach Orten: Orte der Spieletreffen und der Termine, alphabetisch. Jedes Element trägt den Schlüssel seines Orts.
  // Ortsteile zählen beim Filter zu ihrer Stadt: „Mechernich-Lorbach“ → Mechernich
  const filterName = (name) => { const m = /^([^-]+)-(.+)$/.exec(name ?? ""); return m && ORTE[m[1]] ? m[1] : name; };
  const ortSlug = (name) => slug(filterName(name));
  for (const t of termine) t.ortSlug = t.kalOrt === ORT_OFFEN ? "" : ortSlug(t.kalOrt);
  for (const c of clubs) c.ortSlugs = c.orte.map(ortSlug).join(" ");
  for (const k of [karte, karteBreit, karteHandy]) for (const o of k?.orte ?? []) o.ortSlug = ortSlug(o.stadt);
  const filterOrte = [...new Set([...clubs.flatMap((c) => c.orte), ...termine.map((t) => t.kalOrt).filter((o) => o !== ORT_OFFEN)].map(filterName))]
    .filter(Boolean).sort((a, b) => a.localeCompare(b, "de")).map((name) => ({ name, slug: ortSlug(name) }));

  return {
    kategorien, benutzteKategorien: benutzt, clubs, termine, monate: monateListe, bis,
    karte, karteBreit, karteHandy, filterOrte,
    orte: [...new Set(clubs.flatMap((c) => c.orte))],
    wochentage: WOCHENTAG_NAMEN,
  };
}

// Senkrechter Farbstreifen aus allen Kategorien, z. B. für Grün/Blau/Anthrazit drei gleich hohe Abschnitte
export function farbStreifen(kats) {
  if (!kats.length) return "var(--aubergine)";
  if (kats.length === 1) return kats[0].farbe;
  const teil = 100 / kats.length;
  return `linear-gradient(to bottom, ${kats.map((k, i) => `${k.farbe} ${(i * teil).toFixed(1)}% ${((i + 1) * teil).toFixed(1)}%`).join(", ")})`;
}

// ---------- Kalenderdatei (iCalendar) ----------
// Text für iCalendar: Backslash, Komma, Semikolon und Zeilenumbrüche maskieren, lange Zeilen falten
const icsText = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsFalten = (zeile) => {
  const teile = [];
  for (let i = 0; i < zeile.length; i += 73) teile.push((i ? " " : "") + zeile.slice(i, i + 73));
  return teile.join("\r\n");
};
const icsZeit = (datum, uhrzeit) => `${datum.replace(/-/g, "")}T${uhrzeit.replace(":", "")}00`;
const plusStunden = (uhrzeit, h) => { const [s, m] = uhrzeit.split(":").map(Number); return `${String(Math.min(s + h, 23)).padStart(2, "0")}:${String(m).padStart(2, "0")}`; };
function kalenderDatei(club, termine) {
  const jetzt = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const zeilen = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Spieletreffs in der Region//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(club.name)}`, "X-WR-TIMEZONE:Europe/Berlin",
    "BEGIN:VTIMEZONE", "TZID:Europe/Berlin",
    "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
    "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
    "END:VTIMEZONE",
  ];
  for (const t of termine) {
    const beschreibung = [t.kosten, t.anmeldung ? "nur mit Anmeldung" : "", t.hinweis, "Alle Termine ohne Gewähr, bitte vorher beim Spieletreffen nachfragen."].filter(Boolean).join(" · ");
    zeilen.push("BEGIN:VEVENT", `UID:${club.slug}-${t.datum}-${slug(t.treff || "treff")}@spieletreffs-in-der-region`, `DTSTAMP:${jetzt}`);
    if (t.uhrzeit) {
      zeilen.push(`DTSTART;TZID=Europe/Berlin:${icsZeit(t.datum, t.uhrzeit)}`, `DTEND;TZID=Europe/Berlin:${icsZeit(t.datum, t.endzeit || plusStunden(t.uhrzeit, 3))}`);
    } else {
      // Ohne Uhrzeit: ganztägig
      const folgetag = plusTage(t.datum, 1);
      zeilen.push(`DTSTART;VALUE=DATE:${t.datum.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${folgetag.replace(/-/g, "")}`);
    }
    zeilen.push(`SUMMARY:${icsText(`${t.treff || "Spieletreff"}: ${club.name}`)}`);
    if (t.ortZeile || t.adresse) zeilen.push(`LOCATION:${icsText([t.ortZeile, t.adresse].filter(Boolean).join(", "))}`);
    zeilen.push(`DESCRIPTION:${icsText(beschreibung)}`, "END:VEVENT");
  }
  zeilen.push("END:VCALENDAR");
  return zeilen.map(icsFalten).join("\r\n") + "\r\n";
}
