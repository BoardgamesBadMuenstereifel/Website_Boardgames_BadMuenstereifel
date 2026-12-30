// Die Seiten in topliste/ funktionieren auch direkt aus dem Ordner. Für die Website zeigen Schriften und html2canvas
// auf die Dateien, die eleventy.config.js nach /assets/ kopiert. So lädt keine Seite etwas von fremden Servern.
export function webPfade(seite) {
  const fertig = seite
    .replaceAll(/\.\.\/node_modules\/@fontsource\/[^/]+\/files\//g, "../assets/schriften/")
    .replaceAll("../node_modules/html2canvas/dist/", "../assets/");
  if (fertig.includes("node_modules")) throw new Error("Seite verweist noch auf node_modules.");
  return fertig;
}
