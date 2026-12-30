import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import writeExcelFile from "write-excel-file/node";
import { leseRhythmus, tageAusRegel, schriftFarbe, kalenderwoche } from "../skripte/lib/spieletreffs.mjs";
import { ladeDaten } from "../skripte/lib/daten.mjs";
import { baueKarte, leseKoordinaten, entfernungKm, ORTE } from "../skripte/lib/karte.mjs";

const tage = (text, von = "2026-12-01", bis = "2027-01-31") => {
  const r = leseRhythmus(text);
  assert.ok(r.regel, `„${text}“ nicht verstanden: ${r.fehler}`);
  return tageAusRegel(r.regel, von, bis);
};

test("Rhythmus: n-ter Wochentag im Monat", () => {
  assert.deepEqual(tage("Jeden 2. und 4. Dienstag"), ["2026-12-08", "2026-12-22", "2027-01-12", "2027-01-26"]);
  assert.deepEqual(tage("Jeden ersten Sonntag im Monat"), ["2026-12-06", "2027-01-03"]);
  assert.deepEqual(tage("Jeden letzten Samstag"), ["2026-12-26", "2027-01-30"]);
  assert.deepEqual(tage("Jeden 1., 3. und letzten Freitag", "2027-01-01", "2027-01-31"), ["2027-01-01", "2027-01-15", "2027-01-29"]);
});

test("Rhythmus: wöchentlich, mehrere Tage, Uhrzeit im Text", () => {
  assert.deepEqual(tage("Jeden Mittwoch, 16:30 Uhr", "2026-12-01", "2026-12-20"), ["2026-12-02", "2026-12-09", "2026-12-16"]);
  assert.deepEqual(tage("Dienstags und donnerstags", "2026-12-01", "2026-12-10"), ["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10"]);
});

test("Rhythmus: alle 2 Wochen ab einem Datum, ab/bis grenzen ein", () => {
  assert.deepEqual(tage("Alle 2 Wochen mittwochs ab 02.12.2026", "2026-11-01", "2027-01-10"), ["2026-12-02", "2026-12-16", "2026-12-30"]);
  assert.deepEqual(tage("14-tägig freitags ab 08.01.2027", "2026-12-01", "2027-01-31"), ["2027-01-08", "2027-01-22"]);
  assert.deepEqual(tage("Jeden 1. Samstag ab 10.01.2027 bis 28.02.2027", "2026-12-01", "2027-04-30"), ["2027-02-06"]);
});

test("Rhythmus: gerade/ungerade Kalenderwochen und Monate", () => {
  assert.equal(kalenderwoche("2026-11-25"), 48);
  assert.equal(kalenderwoche("2027-01-01"), 53, "2026 hat 53 Wochen");
  const winter = leseRhythmus("Mittwochs in geraden Kalenderwochen, November bis März").regel;
  assert.deepEqual(tageAusRegel(winter, "2026-11-25", "2027-04-30"), ["2026-11-25", "2026-12-09", "2026-12-23", "2027-01-13", "2027-01-27", "2027-02-10", "2027-02-24", "2027-03-10", "2027-03-24"]);
  const sommer = leseRhythmus("Mittwochs in geraden Kalenderwochen, April bis Oktober").regel;
  assert.deepEqual(tageAusRegel(sommer, "2027-03-01", "2027-04-30"), ["2027-04-07", "2027-04-21"]);
  assert.ok(leseRhythmus("alle 2 Wochen mittwochs (ungerade KW)").regel, "Mit Kalenderwoche braucht „alle 2 Wochen“ kein Startdatum");
});

test("Rhythmus: Unklares ergibt eine verständliche Fehlermeldung", () => {
  assert.match(leseRhythmus("1× im Monat samstags").fehler, /an welchen Tagen im Monat/);
  assert.match(leseRhythmus("Alle 2 Wochen dienstags").fehler, /fehlt der erste Termin/);
  assert.match(leseRhythmus("monatlich").fehler, /kein Wochentag/);
  assert.match(leseRhythmus("").fehler, /fehlt/);
});

test("Etiketten: dunkle Schrift auf hellen, weiße auf dunklen Farben", () => {
  assert.equal(schriftFarbe("#f2c230"), "#2b2530");
  assert.equal(schriftFarbe("#2b6cb0"), "#ffffff");
});

const tabelle = (sheet, zeilen) => ({ sheet, data: zeilen.map((z) => z.map((value) => (value === null ? null : { value }))) });

test("Spieletreffs: Rhythmus, eigene Termine, Einzeltermine, Ausfall, Änderung und Warnungen", async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "treffs-test-"));
  await writeExcelFile([tabelle("Spiele", [["Spiel", "BGG-ID", "Sammlung", "Kategorie", "Neu", "Im Verkauf"]])]).toFile(path.join(ordner, "spiele.xlsx"));
  await writeExcelFile([tabelle("Partien", [["Datum", "Spiel"]])]).toFile(path.join(ordner, "partien.xlsx"));
  await writeExcelFile([
    tabelle("Termine", [["Datum", "Bis", "Uhrzeit", "Ort", "Art", "Hinweis"], ["02.12.2026", null, "18:00", "Kessel", "Spieleabend", null], ["27.02.2027", null, null, null, "Spieleabend", null]]),
    tabelle("Orte", [["Ort", "Adresse"], ["Kessel", "Weg 1, 53902 Bad Münstereifel"]]),
  ]).toFile(path.join(ordner, "termine.xlsx"));
  await writeExcelFile([
    tabelle("Kategorien", [["Kategorie", "Kurz", "Farbe", "Beschreibung"], ["Klassiker", null, "Braun", null], ["Familienspiele", "Familie", "Grün", null], ["Quatsch", null, "Regenbogen", null]]),
    tabelle("Clubs", [["Club", "Kurzname", "Kategorien", "Beschreibung", "Link", "Termine von der Website", "Beispiel", "Ausblenden"],
      ["Wir", null, "Familie", null, null, "Ja", null], ["Karten", null, "Klassiker", null, null, null, "Ja", null], ["Pause", null, "Familie", null, null, null, null, "Ja"]]),
    tabelle("Treffs", [["Club", "Treff", "Rhythmus", "Uhrzeit", "Bis", "Ort", "Adresse", "Kategorien", "Kosten", "Anmeldung", "Hinweis"],
      ["Wir", "Spieleabend", "2× im Monat", "18:00", "Open End", "Kessel", null, null, "kostenlos", null, null],
      ["Karten", "Skat", "Jeden 1. und 3. Donnerstag", "19:00", null, "Saal", "Gasse 2, 53909 Zülpich", null, null, null, null],
      ["Karten", "Doko", "ab und zu", null, null, "Saal", null, "Schach", null, null, null],
      ["Karten", "Runde", "Unregelmäßig, meist donnerstags", null, null, "Saal", null, null, null, null, null],
      ["Karten", "Neu", "Termine folgen", null, null, "Saal", null, null, null, null, null],
      ["Pause", "Abend", "Jeden Freitag", "19:00", null, "Haus", "Weg 3, 53879 Euskirchen", null, null, null, null]]),
    tabelle("Einzeltermine", [["Club", "Datum", "Uhrzeit", "Treff", "Ort", "Adresse", "Kategorien", "Hinweis", "Fällt aus"],
      ["Karten", "17.12.2026", null, "Skat", null, null, null, "Weihnachten", "Ja"],
      ["Karten", "07.01.2027", "20:00", "Skat", null, null, null, null, null],
      ["Karten", "10.12.2026", "18:30", "Runde", null, null, null, null, null],
      ["Pause", "08.01.2027", "19:00", "Extra", null, null, null, null, null],
      ["Unbekannt", "07.01.2027", null, null, null, null, null, null, null]]),
  ]).toFile(path.join(ordner, "spieletreffs.xlsx"));

  const d = await ladeDaten({ ordner, heute: "2026-12-01" });
  const st = d.spieletreffs;
  const text = d.warnungen.join("\n");
  assert.match(text, /Farbe „Regenbogen“/);
  assert.deepEqual(st.kategorien.map((k) => k.name), ["Klassiker", "Familienspiele", "Quatsch"], "Reihenfolge wie im Blatt");
  assert.match(text, /Kategorie „Schach“/);
  assert.match(text, /Rhythmus „ab und zu“ nicht verstanden/);
  assert.match(text, /Club „Unbekannt“/);
  assert.doesNotMatch(text, /Pause/, "Ausgeblendete Clubs lösen keine Warnungen aus");
  assert.deepEqual(st.clubs.map((c) => c.name), ["Wir", "Karten"], "Ausgeblendete Clubs fehlen auf der Seite");
  assert.ok(!st.termine.some((t) => t.club.name === "Pause"));
  assert.ok(!st.filterOrte.some((o) => o.name === "Euskirchen"));
  assert.match(text, /fehlt ein Kontakt/, "Jedes Spieletreffen braucht Telefon oder E-Mail");
  const ics = st.clubs.find((c) => c.name === "Karten").ics;
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"), "Zeilenenden CRLF");
  assert.ok(ics.includes("DTSTART;TZID=Europe/Berlin:20261203T190000"));
  assert.doesNotMatch(ics, /20261217/, "Ausgefallene Termine stehen nicht in der Kalenderdatei");
  assert.doesNotMatch(text, /2× im Monat/, "Der Rhythmus unseres Clubs ist nur Beschreibung");
  assert.doesNotMatch(text, /Unregelmäßig/, "Unklarer Rhythmus ist in Ordnung, wenn Einzeltermine eingetragen sind");
  assert.doesNotMatch(text, /Termine folgen/, "„Termine folgen“: Treff ohne Termine, ohne Warnung");

  const kurz = st.termine.filter((t) => t.datum <= "2027-01-31").map((t) => `${t.datum} ${t.club.name} ${t.treff} ${t.uhrzeit}${t.ausfall ? " aus" : ""}`);
  assert.deepEqual(kurz, [
    "2026-12-02 Wir Spieleabend 18:00",
    "2026-12-03 Karten Skat 19:00",
    "2026-12-10 Karten Runde 18:30",
    "2026-12-17 Karten Skat 19:00 aus",
    "2027-01-07 Karten Skat 20:00",
    "2027-01-21 Karten Skat 19:00",
  ]);
  const wir = st.termine[0];
  assert.equal(wir.adresse, "Weg 1, 53902 Bad Münstereifel");
  assert.equal(wir.ortZeile, "Kessel · Bad Münstereifel");
  assert.equal(wir.zeit, "18 Uhr – Open End", "„Open End“ in der Spalte Bis");
  assert.equal(st.termine.find((t) => t.treff === "Skat").zeit, "19 Uhr");
  assert.equal(wir.kalOrt, "Bad Münstereifel", "Im Kalender steht der Ort");
  assert.equal(st.termine.find((t) => t.treff === "Skat").kalOrt, "Zülpich");
  assert.deepEqual(wir.kategorien.map((k) => k.kurz), ["Familie"]);
  const offen = st.termine.find((t) => t.datum === "2027-02-27");
  assert.equal(offen.ortZeile, "Ort noch unbekannt", "Ohne Ort in termine.xlsx nicht den üblichen Ort annehmen");
  assert.equal(offen.kalOrt, "Ort noch unbekannt");
  assert.equal(offen.adresse + offen.route + offen.ortSlug, "");
  assert.ok(!st.filterOrte.some((o) => /unbekannt/.test(o.name)), "Kein Filterknopf für unbekannte Orte");
  assert.equal(st.monate[0].name, "Dezember 2026");
  assert.equal(st.monate[0].anzahl, 3, "Ausfälle zählen nicht mit");
  // Kalenderblatt Dezember 2026: der 1. ist ein Dienstag, also ein leeres Feld davor
  assert.equal(st.monate[0].versatz, 1);
  assert.equal(st.monate[0].kalender.length, 31);
  assert.deepEqual(st.monate[0].kalender[2].termine.map((t) => `${t.datum} ${t.treff}`), ["2026-12-03 Skat"]);
  assert.equal(st.monate[0].kalender[4].wochenende, true, "5.12.2026 ist ein Samstag");
  assert.equal(st.clubs.find((c) => c.name === "Karten").beispiel, true);
  assert.deepEqual(st.karte.orte.map((o) => o.name).sort(), ["Bad Münstereifel", "Zülpich"]);
});

test("Karte: Koordinaten lesen und Entfernungen", () => {
  assert.deepEqual(leseKoordinaten("50.66130, 6.78730"), [50.6613, 6.7873]);
  assert.deepEqual(leseKoordinaten("50,6613; 6,7873"), [50.6613, 6.7873]);
  assert.equal(leseKoordinaten("Euskirchen"), null);
  assert.equal(leseKoordinaten("10, 200"), null);
  const km = entfernungKm(ORTE["Bad Münstereifel"], ORTE.Euskirchen);
  assert.ok(km > 10 && km < 14, `Bad Münstereifel bis Euskirchen: ${km} km`);
});

test("Karte: Club-Orte, Nebenorte, Orte vom Blatt Karte und unbekannte Orte", () => {
  const treff = (name, stadt) => ({ name, stadt, kategorien: [{ slug: "familie" }] });
  const warnungen = [];
  const clubs = [
      { name: "Wir aus Bad Münstereifel", kurz: "Wir", slug: "wir", eigene: true, treffs: [treff("Abend", "Bad Münstereifel"), treff("Quiz", "Bad Münstereifel"), treff("Samstag", "Mechernich")] },
      { name: "Andere", kurz: "Andere", slug: "andere", treffs: [treff("Runde", "Zülpich")] },
      { name: "Fern", kurz: "Fern", slug: "fern", treffs: [treff("Treff", "Hintertupfingen")] },
      { name: "Neu", kurz: "Neu", slug: "neu", treffs: [treff("Treff", "Kommern")] },
  ];
  const extra = new Map([["Kommern", [50.6167, 6.65]]]);
  const k = baueKarte({ clubs, extra, warnungen });
  assert.ok(!("ringe" in k), "Keine Entfernungskreise: Die Karte zeigt nur, wo gespielt wird");
  assert.deepEqual(k.orte.map((o) => o.name).sort(), ["Bad Münstereifel", "Kommern", "Mechernich", "Zülpich"]);
  assert.equal(k.orte.find((o) => o.name === "Bad Münstereifel").clubs[0].text, "Wir aus Bad Münstereifel", "Voller Name des Clubs");
  assert.equal(k.orte.find((o) => o.name === "Mechernich").clubs[0].text, "Wir aus Bad Münstereifel", "Auch am Nebenort nur der Clubname");
  assert.ok(k.orte.every((o) => o.x > 0 && o.x < 100 && o.y > 0 && o.y < 100));
  assert.ok(k.orte.every((o) => [-3, -2, -1, 0, 1, 2, 3].includes(o.versatz) && ["links", "rechts", "oben", "unten", "oben-r", "oben-l", "unten-r", "unten-l"].includes(o.seite)));
  // Handy-Fassung: Kurznamen und das gewünschte Seitenverhältnis
  const handy = baueKarte({ clubs, extra, warnungen: [], verhaeltnis: [1, 1.2], kurz: true });
  assert.equal(handy.orte.find((o) => o.name === "Mechernich").clubs[0].text, "Wir");
  // Kurzfassung: Ortsteile nur mit ihrem eigenen Namen
  const mitOrtsteil = baueKarte({ clubs: [{ name: "Dorf", kurz: "Dorf", slug: "dorf", treffs: [treff("Runde", "Mechernich-Lorbach")] }], extra: new Map([["Mechernich-Lorbach", [50.58, 6.7]]]), warnungen: [], kurz: true });
  assert.equal(mitOrtsteil.orte[0].name, "Lorbach");
  assert.ok(handy.breite / handy.hoehe >= 0.99 && handy.breite / handy.hoehe <= 1.21);
  assert.match(warnungen.join("\n"), /fehlt „Hintertupfingen“/);
  // „Auf Karte: Nein“: Der Treff bekommt keinen Punkt
  const ohne = baueKarte({ clubs: [{ name: "Dorf", kurz: "Dorf", slug: "dorf", treffs: [treff("Runde", "Zülpich"), { ...treff("Sonder", "Kall"), ohneKarte: true }] }], extra: new Map(), warnungen: [] });
  assert.deepEqual(ohne.orte.map((o) => o.name), ["Zülpich"]);
});
