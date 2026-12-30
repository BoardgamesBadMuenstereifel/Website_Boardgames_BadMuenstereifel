const $ = (s, w = document) => w.querySelector(s), $$ = (s, w = document) => [...w.querySelectorAll(s)];
const D = JSON.parse($("#daten").textContent), brett = $("[data-brett]"), heute = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const MON = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"], WT = ["So","Mo","Di","Mi","Do","Fr","Sa"];
const alsTag = d => new Date(d + "T12:00:00"), iso = (j, m, t) => `${j}-${String(m).padStart(2, "0")}-${String(t).padStart(2, "0")}`;
const tagText = (d, o = { weekday: "long", day: "numeric", month: "long" }) => alsTag(d).toLocaleDateString("de-DE", { ...o, ...(d.slice(0, 4) !== heute.slice(0, 4) && d.slice(0, 4) !== String(D.jahr) ? { year: "numeric" } : {}) });
const vonBis = t => t.b ? `${alsTag(t.d).getDate()}. bis ${tagText(t.b, { day: "numeric", month: "long" })}` : tagText(t.d);
const el = (tag, klasse, text) => { const x = document.createElement(tag); if (klasse) x.className = klasse; if (text != null) x.textContent = text; return x; };
const T = D.termine.filter(t => (t.b || t.d) >= heute);

const wahl = { club: null, ort: null, kat: "" };
const passt = t => (wahl.club == null || t.c === wahl.club) && (!wahl.kat || t.kat.includes(wahl.kat));
const amTag = d => T.filter(t => t.d <= d && (t.b || t.d) >= d);

// ---------- Karte mit dem nächsten Termin ----------
function karte() {
  const f = n => $(`[data-f="${n}"]`), offen = T.filter(t => !t.x && passt(t)), hier = offen.filter(t => !wahl.ort || t.o === wahl.ort), t = hier.find(t => !t.s) || hier[0], extra = wahl.club != null || wahl.ort ? offen.find(x => x.s && x !== t && (!wahl.ort || x.o === wahl.ort || (!x.o && x.c === wahl.club))) : null;
  const c = t ? D.clubs[t.c] : wahl.club != null ? D.clubs[wahl.club] : null;
  $("[data-karte]").style.setProperty("--f", c ? c.farbe : "var(--gelb)");
  f("kopf").textContent = extra ? "Der nächste Brettspieltreff" : wahl.ort ? "Hier als Nächstes" : wahl.club != null ? "Der nächste Termin dieser Gruppe" : "Der nächste Termin in der Region";
  f("datum").textContent = t ? vonBis(t) : "Noch kein Termin"; f("club").textContent = c ? c.name : ""; f("ort").textContent = t ? t.ort : "";
  f("zeit").textContent = t ? t.zeit || "Uhrzeit folgt" : ""; f("kosten").textContent = t ? [t.k, t.a && !/anmeldung/i.test(t.k) && "nur mit Anmeldung"].filter(Boolean).join(", ") : "";
  f("extra").hidden = !(extra || t?.s); f("extra").textContent = t?.s ? D.extra[t.s].kurz : extra ? `Extra-Termin: ${D.extra[extra.s].kurz}. ${vonBis(extra)}${extra.zeit ? `, ${extra.zeit}` : ""}` : "";
  f("route").hidden = !t?.route; if (t?.route) f("route").href = t.route;
  f("alle").textContent = wahl.club != null ? "Alle Termine dieser Gruppe" : "Alle Termine im Jahr";
  return t;
}

// ---------- Jahresübersicht ----------
const J = $("[data-jahr]"), eng = matchMedia("(max-width:60rem)"); let offenerTag = null;
const start = heute.slice(0, 7), monate = []; for (let [j, m] = start.split("-").map(Number); j <= D.jahr; m === 12 ? (j++, m = 1) : m++) monate.push([j, m]);
{ const k = el("div", "jahr-kopf"); k.ariaHidden = "true"; k.append(el("span")); for (let i = 1; i <= 31; i++) k.append(el("i", "", i % 5 === 0 || i === 1 ? i : "")); J.append(k); }
monate.forEach(([j, m], n) => { const z = el("div", "jahr-monat" + (n > 3 ? " spaeter" : "")); z.append(el("h3", "", MON[m-1] + (j !== D.jahr ? ` ${j}` : "")));
  for (let i = 1; i <= new Date(j, m, 0).getDate(); i++) { const d = iso(j, m, i), da = amTag(d), w = alsTag(d).getDay(); const x = el(da.length && d >= heute ? "button" : "i", w % 6 ? "" : "we"); if (d < heute) x.classList.add("vorbei"); if (d === heute) x.classList.add("heute");
    if (x.tagName === "BUTTON") { x.type = "button"; x.dataset.tag = d; x.append(el("small", "", WT[w]), el("b", "", i)); x.setAttribute("aria-expanded", "false"); x.addEventListener("click", () => zeigTag(offenerTag === d ? null : d)); } z.append(x); }
  z.append(el("p", "leer", "Noch keine Termine")); J.append(z); });
function malen() { for (const x of $$("[data-tag]", J)) { const da = amTag(x.dataset.tag), p = da.filter(passt), gez = p.length ? p : da, cs = [...new Set(gez.map(t => t.c))], f = cs.map(c => D.clubs[c].farbe);
    x.classList.toggle("aus", !p.length); x.disabled = !p.length; x.classList.toggle("geteilt", f.length > 1); const ex = [...new Set(gez.map(t => t.s).filter(Boolean))]; x.classList.toggle("extra", gez.every(t => t.s)); x.classList.toggle("mit-extra", !!ex.length); x.dataset.extra = ex[0] ?? ""; x.classList.toggle("dunkel", f.length === 1 && f[0] === "#f0b43a"); x.classList.toggle("ausfall", gez.every(t => t.x));
    x.style.setProperty("--b", f.length > 1 ? `linear-gradient(120deg,${f.map((q, i) => `${q} ${i*100/f.length}% ${(i+1)*100/f.length}%`).join(",")})` : f[0]);
    const s = tagText(x.dataset.tag) + ": " + gez.map(t => `${D.clubs[t.c].name}, ${t.s ? `${D.extra[t.s].kurz}, ` : ""}${t.x ? "fällt aus" : t.zeit || "Uhrzeit folgt"}`).join("; "); x.title = s; x.setAttribute("aria-label", s); }
  $$(".jahr-monat", J).forEach(z => z.classList.toggle("ohne", !$("[data-tag]:not(.aus)", z))); }
function zeigTag(d) { $(".tag-info", J)?.remove(); $$("[data-tag]", J).forEach(x => x.setAttribute("aria-expanded", x.dataset.tag === d)); offenerTag = d; if (!d) return;
  const box = el("div", "tag-info"); box.append(el("h4", "", tagText(d))); const l = el("ul");
  for (const t of amTag(d).filter(passt)) { const li = el("li"); li.style.setProperty("--f", D.clubs[t.c].farbe); if (t.s) { li.className = "ist-extra"; li.append(el("p", "marke", D.extra[t.s].marke)); } li.append(el("b", "", D.clubs[t.c].name)); li.append(el("p", "", `${t.treff}, ${t.x ? "fällt aus" : t.zeit || "Uhrzeit folgt"}${t.b ? ` (${vonBis(t)})` : ""}`));
    if (!t.x) { const o = el("p", "", [t.on, t.adr].filter(Boolean).join(", ")); if (t.route) { const a = el("a", "", "Route"); a.href = t.route; a.rel = "noopener"; o.append(" ", a); } li.append(o); }
    const i = [t.x ? "" : t.k, !t.x && t.a && !/anmeldung/i.test(t.k) && "nur mit Anmeldung", t.s && D.extra[t.s].name === t.h ? "" : t.h].filter(Boolean).join(" · "); if (i) li.append(el("p", "leise", i));
    const an = !t.x && t.s && D.extra[t.s].anmelden; if (an) { const p = el("p", "", "Anmelden: "); an.forEach(([n, u], k) => { const a = el("a", "", n); a.href = u; a.rel = "noopener"; p.append(k ? " · " : "", a); }); li.append(p); }
    if (t.o && !t.x) { const b = el("button", "mehr", "Auf der Karte zeigen"); b.type = "button"; b.addEventListener("click", () => { waehle({ club: t.c, ort: t.o }); brett.scrollIntoView(); }); li.append(b); } l.append(li); }
  const zu = el("button", "zu", "Schließen"); zu.type = "button"; zu.addEventListener("click", () => { const x = $(`[data-tag="${d}"]`, J); zeigTag(null); x.focus(); }); box.append(l, zu); $(`[data-tag="${d}"]`, J).closest(".jahr-monat").after(box); }

// ---------- Filter: Karte, Jahr und Liste hängen zusammen ----------
function waehle(neu) { Object.assign(wahl, neu); const t = karte(); malen(); zeigTag(null);
  $$("[data-ort]").forEach(k => { const o = D.orte.find(o => o.key === k.dataset.ort), da = !wahl.kat || o.clubs.some(c => D.clubs[c].kat.includes(wahl.kat)); k.classList.toggle("aus", !da); k.setAttribute("aria-pressed", o.key === (wahl.ort || t?.o)); });
  $$(".filter [data-club]").forEach(k => k.setAttribute("aria-pressed", k.dataset.club === String(wahl.club ?? ""))); $$("[data-kat]").forEach(k => k.setAttribute("aria-pressed", k.dataset.kat === wahl.kat)); $("[data-kat-stand]").textContent = $(`[data-kat="${wahl.kat}"]`).textContent;
  $$(".treff").forEach(l => l.hidden = !!wahl.kat && !D.clubs[l.dataset.club].kat.includes(wahl.kat));
  brett.zeige?.(wahl.ort || t?.o, wahl.club == null ? [] : D.orte.filter(o => o.clubs.includes(wahl.club)).map(o => o.key)); }
const zumJahr = () => $("#jahr").scrollIntoView();
$$("[data-ort]").forEach(k => k.addEventListener("click", () => { const o = D.orte.find(o => o.key === k.dataset.ort); waehle({ ort: o.key, club: o.clubs.length === 1 ? o.clubs[0] : null, kat: "" }); }));
$$(".filter [data-club]").forEach(k => k.addEventListener("click", () => waehle({ club: k.dataset.club === "" ? null : +k.dataset.club, ort: null })));
$$("[data-kat]").forEach(k => k.addEventListener("click", () => waehle({ kat: k.dataset.kat, club: null, ort: null })));
$('[data-f="alle"]').addEventListener("click", zumJahr); $$("[data-wahl]").forEach(k => k.addEventListener("click", () => { waehle({ club: +k.dataset.wahl, ort: null, kat: "" }); zumJahr(); }));
$("[data-jahr-mehr]").addEventListener("click", ev => { J.classList.add("ganz"); ev.currentTarget.hidden = true; });

$$("[data-naechster]").forEach(p => { const t = T.find(t => t.c === +p.dataset.naechster && !t.x && !t.s); p.textContent = t ? `Nächster Termin: ${vonBis(t)}${t.zeit ? `, ${t.zeit}` : ""}` : "Noch kein Termin eingetragen"; });
$$("p[data-extra]").forEach(p => { const [c, a] = p.dataset.extra.split(" "), t = T.find(t => t.c === +c && !t.x && t.s === a); p.textContent = t ? `Nächster Termin: ${vonBis(t)}` : "Zurzeit kein Termin eingetragen"; });
{ // Ehrlich zeigen, wessen Termine noch nicht für das ganze Jahr feststehen
  const kurz = D.clubs.map((c, i) => { const l = T.filter(t => t.c === i && !t.x && !t.s).at(-1); return !l ? `${c.name} (noch keine)` : (l.b || l.d) < `${D.jahr}-10-01` ? `${c.name} (bis ${tagText(l.d, { day: "numeric", month: "long" })})` : null; }).filter(Boolean);
  if (kurz.length) $("[data-reicht]").textContent = `Noch nicht für das ganze Jahr eingetragen: ${kurz.join(", ")}.`; }
waehle({});
