// Erzeugt die Daten für topliste/boardgames.html aus den Partien des Spieleclubs.
// Spielzeit = Partien × maximale Spieldauer laut BGG (wie auf der Website und im Dashboard).
// Aufruf im Projektordner: .\.werkzeuge\node-v26.13.0-win-x64\node.exe topliste\boardgames-erzeugen.mjs
// Mit --web <Ordner> (beim Bau der Website): Seite als index.html und Daten in diesen Ordner, Cover von /assets/cover/.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ladeDaten, rangliste } from "../skripte/lib/daten.mjs";
import { webPfade } from "../skripte/lib/web-pfade.mjs";

const ORDNER = path.dirname(fileURLToPath(import.meta.url));
const webIndex = process.argv.indexOf("--web");
if (webIndex !== -1 && !process.argv[webIndex + 1]) throw new Error("Nach --web fehlt der Zielordner, z. B. _site/topliste");
const webZiel = webIndex === -1 ? null : path.resolve(process.argv[webIndex + 1]);
process.chdir(path.join(ORDNER, ".."));

const d = await ladeDaten();
// Alle Jahre mit Partien, damit ab Januar das neue Jahr von selbst dazukommt
const JAHRE = [...new Set(d.partien.map((p) => p.datum.slice(0, 4)))].sort();
const spiele = new Map(d.alleSpiele.map((s) => [s.schluessel, s]));
const dauer = (k) => spiele.get(k)?.bgg?.maxDauer ?? null;

const benutzt = new Set();
function eintrag(z) {
  const s = spiele.get(z.schluessel);
  benutzt.add(z.schluessel);
  return { name: s?.name ?? z.schluessel, partien: z.partien, minuten: z.spielzeit, cover: s?.bgg?.cover ? path.basename(s.bgg.cover) : null };
}
const top = (praefix, n) => rangliste(d.partien.filter((p) => p.datum.startsWith(praefix)), null, dauer).slice(0, n).map(eintrag);

const daten = { stand: d.heute, jahre: {}, monate: {}, quartale: {} };
for (const j of JAHRE) {
  const partien = d.partien.filter((p) => p.datum.startsWith(j));
  daten.jahre[j] = { top: top(j, 5), partien: partien.length, spiele: new Set(partien.map((p) => p.schluessel)).size };
  // Spiele des Quartals: Platz 1–3 je Quartal (wie im Dashboard)
  for (let q = 1; q <= 4; q++) {
    const monate = [1, 2, 3].map((x) => `${j}-${String((q - 1) * 3 + x).padStart(2, "0")}`);
    const liste = rangliste(d.partien.filter((p) => monate.includes(p.datum.slice(0, 7))), null, dauer).slice(0, 3).map(eintrag);
    if (liste.length) daten.quartale[`${j}-Q${q}`] = liste;
  }
  for (let m = 1; m <= 12; m++) {
    const schluessel = `${j}-${String(m).padStart(2, "0")}`;
    const [erster] = top(schluessel, 1);
    if (erster) daten.monate[schluessel] = erster;
  }
}

// Cover aus dem Website-Bestand neben die Seite legen (nur lokal, die Website hat sie schon unter /assets/cover/)
if (!webZiel) fs.mkdirSync(path.join(ORDNER, "cover"), { recursive: true });
for (const k of webZiel ? [] : benutzt) {
  const quelle = spiele.get(k)?.bgg?.cover;
  if (!quelle) continue;
  const von = path.join("src", quelle), nach = path.join(ORDNER, "cover", path.basename(quelle));
  if (fs.existsSync(von) && !fs.existsSync(nach)) fs.copyFileSync(von, nach);
}

const ausgabe = webZiel ?? ORDNER;
fs.mkdirSync(ausgabe, { recursive: true });
fs.writeFileSync(path.join(ausgabe, "boardgames-daten.js"),
  "// Erzeugt von topliste/boardgames-erzeugen.mjs, nicht von Hand ändern.\nwindow.DATEN = " + JSON.stringify(daten, null, 1) + ";\n");
if (webZiel) {
  const seite = fs.readFileSync(path.join(ORDNER, "boardgames.html"), "utf8");
  if (!seite.includes('src="cover/')) throw new Error('boardgames.html: Coverpfad src="cover/ nicht gefunden.');
  fs.writeFileSync(path.join(webZiel, "index.html"), webPfade(seite.replaceAll('src="cover/', 'src="../assets/cover/')));
}
console.log(`${webZiel ? "index.html und " : ""}boardgames-daten.js geschrieben, Stand ${d.heute}: ${Object.keys(daten.monate).length} Monate, ${Object.keys(daten.quartale).length} Quartale.`);
