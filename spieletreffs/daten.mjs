// Liest die Excel-Dateien aus daten/ und rechnet das ganze Jahr aus, nicht nur vier Monate.
import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
export const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lib = n => import(pathToFileURL(path.join(wurzel, "skripte/lib", n)).href);
const FARBEN = ["#c8402f", "#6a2c8f", "#2f78c0", "#12402a", "#f0b43a", "#0f7c80", "#7a4a22"];
export async function lade() {
  const { ladeDaten, leseBlatt, heuteBerlin } = await lib("daten.mjs"), { ladeSpieletreffs } = await lib("spieletreffs.mjs"), { ORTE, leseKoordinaten } = await lib("karte.mjs");
  const ordner = path.join(wurzel, "daten"), warnungen = [], heute = heuteBerlin(), datei = n => path.join(ordner, n);
  const { termine } = await ladeDaten({ ordner, heute });
  const orte = new Map((await leseBlatt(datei("termine.xlsx"), "Orte", [])).filter(z => z["Ort"]).map(z => [String(z["Ort"]).trim(), String(z["Adresse"] ?? "").trim()]));
  const [j, m] = heute.split("-").map(Number), jahr = j + (m === 12 ? 1 : 0); // im Dezember gehört schon das neue Jahr dazu
  const st = await ladeSpieletreffs({ blatt: (n, p = true) => leseBlatt(datei("spieletreffs.xlsx"), n, warnungen, p), heute, warnungen, eigeneTermine: termine, orte, monate: 12 - m + (jahr - j)*12 });
  // Jede Gruppe behält ihre Farbe (Reihenfolge im Blatt Clubs), gezeigt werden alle nach dem Alphabet: Die Seite ist neutral
  st.clubs.forEach((c, i) => { c.farbe = FARBEN[i % FARBEN.length]; }); st.clubs.sort((a, b) => a.name.localeCompare(b.name, "de"));
  // Mehrtägige eigene Termine: Das Enddatum steht nur in termine.xlsx
  const eigene = st.clubs.find(c => c.eigene);
  for (const t of st.termine) if (t.club.slug === eigene?.slug) t.bis = termine.find(x => x.datum === t.datum && x.art === t.treff)?.bis ?? null;
  const lage = new Map(Object.entries(ORTE)); for (const z of await leseBlatt(datei("spieletreffs.xlsx"), "Karte", [], false)) { const p = leseKoordinaten(z["Koordinaten"]); if (z["Ort"] && p) lage.set(String(z["Ort"]).trim(), p); }
  const { default: verein } = await import(pathToFileURL(path.join(wurzel, "src/_data/verein.js")).href);
  // Fotos der Website: nur die mit „Freigegeben: Ja“, Beschreibung und Bildunterschrift aus der Fotoliste
  const fotos = new Map((await leseBlatt(datei("fotos.xlsx"), "Fotos", [])).filter(z => String(z["Freigegeben"] ?? "").trim() === "Ja").map(z => [String(z["Datei"]).trim(), { alt: String(z["Beschreibung"] ?? ""), titel: String(z["Titel"] || z["Spiel"] || ""), text: String(z["Bildunterschrift"] ?? "") }]));
  return { st, lage, heute, jahr, warnungen, verein, fotos };
}
