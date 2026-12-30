// Baut die Seite /spieletreffs/ („Spieletreffs in der Region“) samt Bildern zum Teilen und Kalenderdateien.
// Aufruf nach dem Eleventy-Bau: node spieletreffs/bauen.mjs --web _site/spieletreffs
// Die Seite ist bewusst nirgends verlinkt, steht nicht in der Sitemap und ist für Suchmaschinen gesperrt (noindex).
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import nunjucks from "nunjucks"; import { lade } from "./daten.mjs";
const hier = path.dirname(fileURLToPath(import.meta.url)), arg = process.argv.indexOf("--web");
if (arg < 0 || !process.argv[arg + 1]) { console.error("Aufruf: node spieletreffs/bauen.mjs --web <Zielordner>"); process.exit(1); }
const aus = path.resolve(process.argv[arg + 1]), WURZEL = process.env.PFAD_PREFIX || "/", BASIS = `${WURZEL}spieletreffs/`, stand = Date.now().toString(36);
const { st, lage, heute, jahr, verein, fotos } = await lade();
const e = s => String(s ?? "").replace(/[&<>"]/g, z => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[z]);
const MEEPLE = "M50 4c10 0 17 7 17 16 0 6-3 10-6 13 12 3 36 9 36 21 0 7-6 9-13 9H70c1 9 14 24 14 32 0 3-2 5-6 5H60c-3 0-4-2-5-5l-5-14-5 14c-1 3-2 5-5 5H22c-4 0-6-2-6-5 0-8 13-23 14-32H16c-7 0-13-2-13-9 0-12 24-18 36-21-3-3-6-7-6-13C33 11 40 4 50 4Z";
const figur = i => `<svg class="figur" style="fill:${st.clubs[i].farbe}" viewBox="0 0 100 104" aria-hidden="true"><path d="${MEEPLE}"/></svg>`;
const BAU = { "Bad Münstereifel-Schönau": "kessel", "Mechernich-Lorbach": "halle", "Euskirchen-Wüschheim/Büllesheim": "halle2", Weilerswist: "kirche", "Mechernich-Firmenich": "zikkurat", Merzbach: "schaenke" };
const NAME = { "Bad Münstereifel-Schönau": ["Schönau", "Schönau"], "Euskirchen-Wüschheim/Büllesheim": ["Wüschheim/Büllesheim", "Wüschheim"] };

const WUERFEL = `<svg class="wuerfel" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="5"/><circle cx="7" cy="7" r="2.1"/><circle cx="17" cy="7" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="7" cy="17" r="2.1"/><circle cx="17" cy="17" r="2.1"/></svg>`;
const TURM = `<svg class="turm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1 4.5 8.5V23h15V8.5Z"/><circle cx="12" cy="12" r="4.6"/><path class="zeiger" d="M12 9v3.2l2 1.3"/></svg>`;
const ANMELDEN = [["WhatsApp", verein.whatsappDirekt], ["E-Mail", `mailto:${verein.mail}?subject=Anmeldung%20Blood%20on%20the%20Clocktower`]];
// Extra-Termine mit eigenen Regeln stehen überall getrennt von den normalen Brettspieltreffs, jeder mit eigenem Zeichen.
// Erkannt werden sie am Namen in der Spalte Treff.
const EXTRA = {
  schocken: { passt: /schocken/i, name: "Schocken", zeichen: WUERFEL, marke: "Schocken: kein normaler Brettspieltreff", kurz: "Schocken: ein Würfelspiel, kein normaler Brettspieltreff",
    legende: "<b>Schocken</b> bei WüBü: ein Würfelspiel, kein normaler Brettspieltreff", text: () => "<p>Hier wird das Würfelspiel Schocken gespielt. Das ist kein normaler Brettspieltreff.</p>" },
  clocktower: { passt: /social deduction|clocktower/i, name: "Blood on the Clocktower", zeichen: TURM, marke: "Blood on the Clocktower: 10 € Eintritt, nur mit Anmeldung", kurz: "Blood on the Clocktower (Social Deduction): 10 € Eintritt, nur mit Anmeldung",
    legende: "<b>Blood on the Clocktower</b> in Bad Münstereifel: Social Deduction, 10 € Eintritt, nur mit Anmeldung", text: t => `<p>Social Deduction für größere Gruppen: Wer lügt? Kein normaler Brettspieltreff.</p><p><b>${e(t.kosten)}</b></p><p>Anmelden: <a href="${ANMELDEN[0][1]}" rel="noopener">WhatsApp</a> · <a href="${ANMELDEN[1][1]}">E-Mail</a></p>`, anmelden: true },
};
const extraArt = name => Object.keys(EXTRA).find(k => EXTRA[k].passt.test(name ?? ""));
const nr = Object.fromEntries(st.clubs.map((c, i) => [c.slug, i]));
const termine = st.termine.map(t => ({ d: t.datum, ...(t.bis ? { b: t.bis } : {}), c: nr[t.club.slug], treff: t.treff, ...(extraArt(t.treff) ? { s: extraArt(t.treff) } : {}), zeit: t.zeit, o: lage.has(t.kalOrt) ? t.kalOrt : "", ort: t.ortZeile || "Ort folgt", on: t.adresse ? t.ort : t.ortZeile || "Ort folgt", adr: t.adresse, route: t.route, k: t.kosten, a: t.anmeldung, h: t.hinweis, x: t.ausfall, kat: t.kategorien.map(k => k.slug) }));
const orte = new Map();
const ort = (key, c) => { if (!lage.has(key)) return; const o = orte.get(key) ?? { key, lage: lage.get(key), bau: BAU[key] || "halle", clubs: [] }; if (!o.clubs.includes(c)) o.clubs.push(c); orte.set(key, o); };
// Auf die Karte kommen nur regelmäßige Treffpunkte. Einmalige Orte (Kloster Steinfeld, FH) stehen nur in der Jahresübersicht.
st.clubs.forEach((c, i) => c.treffs.forEach(t => { if (t.stadt && !t.ohneKarte) ort(t.stadt, i); })); termine.forEach(t => { if (!orte.has(t.o)) t.o = ""; });
const O = [...orte.values()].sort((a, b) => b.lage[0]-a.lage[0]);
const staedte = ["Euskirchen", "Zülpich", "Mechernich", "Bad Münstereifel"].filter(s => !orte.has(s)).map(name => ({ name, lage: lage.get(name) }));
const erster = termine.find(t => !t.x && !t.s && t.o);
const daten = { heute, jahr, start: erster?.o, clubs: st.clubs.map(c => ({ name: c.name, kurz: c.kurz, slug: c.slug, farbe: c.farbe, kat: c.alleKategorien.map(k => k.slug) })), orte: O, staedte, termine, extra: Object.fromEntries(Object.entries(EXTRA).map(([k, x]) => [k, { name: x.name, marke: x.marke, kurz: x.kurz, ...(x.anmelden ? { anmelden: ANMELDEN } : {}) }])) };
const namen = key => NAME[key] ?? [key.split("-").at(-1), key.split("-").at(-1)];
const kats = l => `<ul class="kats">${l.map(k => `<li>${e(k.kurz)}</li>`).join("")}</ul>`;

const treffKarte = (c, i) => `<li class="treff" data-club="${i}" id="treff-${c.slug}" style="--f:${c.farbe};--fs:${c.farbe === "#f0b43a" ? "#2b2530" : "#fffdf7"}"><h3>${figur(i)}<span>${e(c.name)}</span></h3><div class="t-inhalt">
<p class="t-orte">${e(c.orte.join(" · "))}</p>${kats(c.alleKategorien)}
<p class="t-naechster" data-naechster="${i}"></p>
${c.treffs.filter(t => extraArt(t.name)).map(t => { const a = extraArt(t.name), x = EXTRA[a]; return `<div class="t-extra"><h4>${x.zeichen}<span>Extra-Termine: ${x.name}</span></h4>${x.text(t)}<p>${e([t.rhythmus, t.zeit].filter(Boolean).join(", "))}</p><p data-extra="${i} ${a}"></p></div>`; }).join("")}
<details><summary>Mehr erfahren</summary>${c.treffOrte.length ? `<p><b>Wo genau:</b> ${e(c.treffOrte.join(" · "))}</p>` : ""}${c.beschreibung ? `<p>${e(c.beschreibung)}</p>` : ""}
<p><b>Kontakt:</b> ${c.telefon || c.mail ? [c.kontakt && e(c.kontakt), c.telefon && `<a href="tel:${e(c.telefonLink.replace(/\(.*$/, ""))}">${e(c.telefon)}</a>`, c.mail && `<a href="mailto:${e(c.mail)}">${e(c.mail)}</a>`].filter(Boolean).join(" · ") : "folgt"}</p>
${c.anzahlTermine ? `<p><a href="${BASIS}kalender/${c.slug}.ics" download>Termine in meinen Kalender</a></p>` : ""}${c.link ? `<p><a href="${e(c.link)}" rel="noopener">${e(c.linkText)} von ${e(c.name)}</a></p>` : ""}</details>
<button type="button" class="mehr" data-wahl="${i}">Termine im Jahr zeigen</button></div></li>`;

// Fotos von der Website, das erste groß
const FOTOS = ["everdell", "raum-rot-mitte", "catan", "spieleabend-dezember", "pergola"], BREITEN = [480, 800, 1200, 1600];
const foto = (n, i) => { const f = fotos.get(n); 
  return `<li><figure><img src="${WURZEL}assets/fotos/${n}-800.webp" srcset="${BREITEN.map(b => `${WURZEL}assets/fotos/${n}-${b}.webp ${b}w`).join(", ")}" sizes="(max-width:60rem) 82vw, ${i ? "22vw" : "45vw"}" width="1600" height="900" alt="${e(f.alt)}" loading="lazy" decoding="async"><figcaption><b>${e(f.titel)}</b> ${e(f.text)}</figcaption></figure></li>`; };

const TEXT = "Offene Spieletreffs zwischen Eifel und Zülpicher Börde: wo gespielt wird, wann das nächste Mal und was auf den Tisch kommt.";
const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Spieletreffs in der Region</title><meta name="description" content="${TEXT}"><meta property="og:type" content="website"><meta property="og:locale" content="de_DE"><meta property="og:title" content="Spieletreffs in der Region"><meta property="og:description" content="${TEXT}"><meta name="theme-color" content="#514859"><link rel="icon" href="${WURZEL}assets/logo/favicon-32.png" type="image/png" sizes="32x32"><link rel="stylesheet" href="${BASIS}stil.css?v=${stand}"></head><body>
<main>
<section class="held" data-brett aria-labelledby="h-start"><div class="held-text breit"><h1 id="h-start">Lust auf einen Spieleabend?</h1><p>Offene Spieletreffs zwischen Eifel und Zülpicher Börde. Tippe auf einen Ort, dann siehst du, wann dort das nächste Mal gespielt wird.</p></div>
<div class="held-brett"><canvas aria-hidden="true"></canvas><div class="orte" role="group" aria-label="Orte mit Spieletreffs">${staedte.map(s => `<span class="stadt" data-stadt="${e(s.name)}" aria-hidden="true">${e(s.name)}</span>`).join("")}${O.map(o => { const [l, k] = namen(o.key); return `<button type="button" data-ort="${e(o.key)}" aria-pressed="false" aria-label="${e(l)}, ${e(o.clubs.map(c => st.clubs[c].name).join(" und "))}: nächsten Termin zeigen">${o.clubs.map(figur).join("")}<span class="lang">${e(l)}</span><span class="kurz">${e(k)}</span></button>`; }).join("")}</div></div>
<div class="held-termin breit"><div class="karte" data-karte aria-live="polite"><p class="kt-kopf" data-f="kopf"></p><p class="kt-datum" data-f="datum"></p><p class="kt-ort"><b data-f="club"></b><span data-f="ort"></span></p><p class="kt-wie"><b data-f="zeit"></b><span data-f="kosten"></span></p><p class="kt-extra" data-f="extra" hidden></p><div class="kt-tun"><button type="button" class="knopf" data-f="alle"></button><a data-f="route" rel="noopener">Route</a></div></div></div></section>

<section class="einblick breit" aria-labelledby="h-einblick"><h2 id="h-einblick">So sieht ein Spieleabend aus</h2><p>Die Fotos stammen von Abenden der Boardgames Bad Münstereifel.</p><ul class="fotos" tabindex="0" aria-label="Fotos von Spieleabenden">${FOTOS.filter(n => fotos.has(n)).map(foto).join("")}</ul></section>

<section class="jahrteil breit" id="jahr" aria-labelledby="h-jahr"><h2 id="h-jahr">Das Spielejahr ${jahr}</h2>
<div class="filter" role="group" aria-label="Nach Spieletreff filtern"><button type="button" data-club="" aria-pressed="true">Alle Spieletreffs</button>${st.clubs.map((c, i) => `<button type="button" data-club="${i}" aria-pressed="false">${figur(i)}${e(c.kurz === "Sophien" ? "Sophiengemeinde Weilerswist" : c.kurz === "STM" || c.kurz === "BG BAM" ? c.name : c.kurz)}</button>`).join("")}</div>
<details class="spielart"><summary>Was möchtest du spielen? <span data-kat-stand>Alles</span></summary><div class="filter klein-filter" role="group" aria-label="Nach Spielart filtern"><button type="button" data-kat="" aria-pressed="true">Alles</button>${st.benutzteKategorien.map(k => `<button type="button" data-kat="${k.slug}" aria-pressed="false" title="${e(k.beschreibung)}">${e(k.kurz)}</button>`).join("")}</div></details>
${termine.some(t => t.s) ? `<ul class="legende"><li><i class="l-treff"></i><span><b>Brettspieltreff</b> in der Farbe der Gruppe</span></li>${Object.keys(EXTRA).filter(a => termine.some(t => t.s === a)).map(a => `<li><i class="l-extra" style="--f:${st.clubs[termine.find(t => t.s === a).c].farbe}">${EXTRA[a].zeichen}</i><span>${EXTRA[a].legende}</span></li>`).join("")}</ul>` : ""}
<div class="jahr" data-jahr></div><button type="button" class="knopf still jahr-mehr" data-jahr-mehr>Ganzes Jahr zeigen</button>
<p class="hinweis" data-reicht></p><p class="hinweis"><b>Alle Termine ohne Gewähr.</b> Stimm dich am besten vorher kurz mit dem Kontakt des Spieletreffs ab.</p></section>

<section class="treffs" aria-labelledby="h-treffs"><div class="breit"><h2 id="h-treffs">Die Spieletreffs</h2><p class="t-einleitung">Jede Gruppe hat ihre eigene Karte. Die Farbe ist dieselbe wie im Kalender.</p><ul>${st.clubs.map(treffKarte).join("")}</ul></div></section>
<section class="teilen breit" aria-labelledby="h-teilen"><h2 id="h-teilen">Zum Teilen</h2><p>Alle Spieletreffs und Termine eines Monats als Bilder für Instagram oder WhatsApp.</p>
<div class="streifen"><iframe src="${BASIS}bilder/" title="Vorschau der Bilder zum Teilen" aria-hidden="true" tabindex="-1" loading="lazy" scrolling="no"></iframe></div><p class="tun"><a class="knopf" href="${BASIS}bilder/">Bilder ansehen und herunterladen</a></p></section>
<section class="fehlt"><div class="breit"><h2>Euer Spieletreff fehlt?</h2><p>Wir nehmen gern jeden offenen Spieletreff aus der Region auf, egal ob Brettspiele, Karten, Rollenspiel oder Tabletop. Schreib uns, wann und wo ihr spielt und was bei euch auf den Tisch kommt.</p><p class="tun"><a class="knopf" href="${verein.whatsappDirekt}" rel="noopener">Per WhatsApp melden</a> <a href="mailto:${verein.mail}?subject=Spieletreff%20eintragen">Per E-Mail melden</a></p></div></section>
</main><footer class="fuss breit"><a href="${WURZEL}impressum/">Impressum</a> <a href="${WURZEL}datenschutz/">Datenschutz</a></footer><script type="application/json" id="daten">${JSON.stringify(daten).replace(/</g, "\\u003c")}</script><script src="${BASIS}brett.js?v=${stand}"></script><script src="${BASIS}seite.js?v=${stand}"></script></body></html>`;

fs.rmSync(aus, { recursive: true, force: true }); fs.cpSync(path.join(hier, "quelle"), aus, { recursive: true }); fs.mkdirSync(path.join(aus, "kalender"));
fs.writeFileSync(path.join(aus, "index.html"), html); st.clubs.forEach(c => { if (c.anzahlTermine) fs.writeFileSync(path.join(aus, "kalender", c.slug + ".ics"), c.ics); });
// Bilder zum Teilen. Als Vorschau im Rahmen erscheinen nur die Bilder.
const nj = new nunjucks.Environment(null, { autoescape: true }); nj.addFilter("url", u => WURZEL + u.slice(1)); nj.addFilter("jsonSicher", w => JSON.stringify(w).replace(/</g, "\\u003c"));
const vorlage = fs.readFileSync(path.join(hier, "bilder.njk"), "utf8").replace(/^---[\s\S]*?\n---\r?\n/, "");
const rahmen = `<style>.vorschau{--s:.2!important;overflow:hidden}.vorschau body{background:none;min-height:0}.vorschau :is(.leiste,.hinweis,.folie-nr,.knoepfe){display:none}.vorschau .folien{flex-wrap:nowrap;justify-content:flex-start;gap:16px;padding:0}.vorschau .folie-rahmen{box-shadow:none}</style><script>if (self !== top) document.documentElement.classList.add("vorschau")</script></head>`;
fs.mkdirSync(path.join(aus, "bilder")); fs.writeFileSync(path.join(aus, "bilder/index.html"), nj.renderString(vorlage, { daten: { heute, spieletreffs: st } }).replace("</head>", () => rahmen));
console.log(`Gebaut: ${st.clubs.length} Spieletreffs, ${O.length} Orte, ${termine.length} Termine`);
