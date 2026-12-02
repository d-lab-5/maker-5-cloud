// The scene symbols (ADR-0036 in maker-5-shared): favicon-style outline icons
// for what no norm covers, chosen from Tabler Icons (MIT, tabler.io/icons),
// sorted into subcategories with names in en/de/fr. Writes scenes.json with
// each icon's strokes as one SVG path on a 24-unit grid.
//
//   node packages/site/symbols/scenes.mjs <@tabler/icons package>/icons/outline
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

// [tabler name, en, de, fr]
const SCENES = {
  christmas: [
    ["christmas-tree", "Christmas tree", "Weihnachtsbaum", "Sapin de Noël"], ["christmas-ball", "Bauble", "Christbaumkugel", "Boule de Noël"],
    ["gift", "Gift", "Geschenk", "Cadeau"], ["snowflake", "Snowflake", "Schneeflocke", "Flocon"], ["snowman", "Snowman", "Schneemann", "Bonhomme de neige"],
    ["candle", "Candle", "Kerze", "Bougie"], ["bell", "Bell", "Glocke", "Cloche"], ["star", "Star", "Stern", "Étoile"],
    ["stars", "Stars", "Sterne", "Étoiles"], ["deer", "Reindeer", "Rentier", "Renne"], ["sparkles", "Sparkles", "Funkeln", "Étincelles"]],
  celebration: [
    ["cake", "Cake", "Kuchen", "Gâteau"], ["balloon", "Balloon", "Luftballon", "Ballon"], ["confetti", "Confetti", "Konfetti", "Confettis"],
    ["glass-full", "Glass", "Glas", "Verre"], ["hearts", "Hearts", "Herzen", "Cœurs"], ["music", "Music", "Musik", "Musique"],
    ["gift-card", "Gift card", "Gutschein", "Carte cadeau"]],
  wellness: [
    ["massage", "Massage", "Massage", "Massage"], ["yoga", "Yoga", "Yoga", "Yoga"], ["leaf", "Leaf", "Blatt", "Feuille"],
    ["flower", "Flower", "Blume", "Fleur"], ["droplets", "Drops", "Tropfen", "Gouttes"], ["bath", "Bath", "Bad", "Bain"],
    ["heart-handshake", "Care", "Fürsorge", "Soin"], ["moon-stars", "Night", "Nacht", "Nuit"], ["sun-low", "Soft light", "Sanftes Licht", "Lumière douce"]],
  cozy: [
    ["flame", "Fire", "Feuer", "Feu"], ["mug", "Mug", "Becher", "Tasse"], ["coffee", "Coffee", "Kaffee", "Café"], ["teapot", "Teapot", "Teekanne", "Théière"],
    ["armchair", "Armchair", "Sessel", "Fauteuil"], ["sofa", "Sofa", "Sofa", "Canapé"], ["bed", "Bed", "Bett", "Lit"], ["lamp", "Lamp", "Lampe", "Lampe"],
    ["book", "Book", "Buch", "Livre"], ["moon", "Moon", "Mond", "Lune"], ["cloud-rain", "Rain", "Regen", "Pluie"]],
  home: [
    ["home", "Home", "Zuhause", "Maison"], ["building-cottage", "Cottage", "Häuschen", "Chalet"], ["door", "Door", "Tür", "Porte"],
    ["window", "Window", "Fenster", "Fenêtre"], ["bulb", "Bulb", "Glühbirne", "Ampoule"], ["plug", "Plug", "Stecker", "Fiche"],
    ["key", "Key", "Schlüssel", "Clé"], ["lock", "Lock", "Schloss", "Cadenas"], ["trash", "Bin", "Mülleimer", "Poubelle"],
    ["recycle", "Recycling", "Recycling", "Recyclage"], ["wash-machine", "Washing machine", "Waschmaschine", "Lave-linge"],
    ["tools-kitchen-2", "Kitchen", "Küche", "Cuisine"], ["car", "Car", "Auto", "Voiture"], ["bike", "Bike", "Fahrrad", "Vélo"],
    ["garden-cart", "Garden", "Garten", "Jardin"], ["plant-2", "Plant", "Pflanze", "Plante"], ["trees", "Trees", "Bäume", "Arbres"],
    ["paw", "Pet", "Haustier", "Animal"], ["baby-carriage", "Baby", "Baby", "Bébé"]],
  workshop: [
    ["hammer", "Hammer", "Hammer", "Marteau"], ["tool", "Spanner", "Schraubenschlüssel", "Clé plate"], ["tools", "Tools", "Werkzeug", "Outils"],
    ["axe", "Axe", "Axt", "Hache"], ["ruler-measure", "Measure", "Messen", "Mesure"], ["ruler-2", "Ruler", "Lineal", "Règle"],
    ["brush", "Brush", "Pinsel", "Pinceau"], ["paint", "Paint roller", "Farbroller", "Rouleau"], ["bucket", "Bucket", "Eimer", "Seau"]],
  water: [
    ["droplet", "Water", "Wasser", "Eau"], ["droplet-half-2", "Hot water", "Warmwasser", "Eau chaude"], ["temperature", "Temperature", "Temperatur", "Température"],
    ["toilet-paper", "Toilet", "Toilette", "Toilettes"], ["wave-sine", "Waves", "Wellen", "Vagues"]],
  safety: [
    ["alert-triangle", "Warning", "Warnung", "Attention"], ["bolt", "Electricity", "Strom", "Électricité"], ["plug-x", "Unplug", "Ausstecken", "Débrancher"],
    ["fire-extinguisher", "Fire extinguisher", "Feuerlöscher", "Extincteur"], ["first-aid-kit", "First aid", "Erste Hilfe", "Premiers secours"],
    ["shield-check", "Checked", "Geprüft", "Vérifié"], ["info-circle", "Information", "Hinweis", "Information"], ["temperature-plus", "Hot", "Heiß", "Chaud"]],
  weather: [
    ["sun", "Sun", "Sonne", "Soleil"], ["cloud", "Cloud", "Wolke", "Nuage"], ["cloud-snow", "Snow", "Schnee", "Neige"],
    ["wind", "Wind", "Wind", "Vent"], ["umbrella", "Umbrella", "Regenschirm", "Parapluie"], ["temperature-snow", "Frost", "Frost", "Gel"]],
};

const dir = process.argv[2];
if (!dir) { console.error("usage: scenes.mjs <icons/outline folder>"); process.exit(2); }
const attrs = (s) => Object.fromEntries([...s.matchAll(/([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const f = (x) => Number(x);
function toPath(svg) {
  const d = [];
  for (const m of svg.matchAll(/<(path|circle|ellipse|rect|line|polyline|polygon)\b([^>]*)\/?>/g)) {
    const a = attrs(m[2]);
    if (a.stroke === "none") continue;                       // Tabler's invisible 24×24 frame
    switch (m[1]) {
      case "path": d.push(a.d); break;
      case "circle": { const [cx, cy, r] = [f(a.cx), f(a.cy), f(a.r)]; d.push(`M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`); break; }
      case "ellipse": { const [cx, cy, rx, ry] = [f(a.cx), f(a.cy), f(a.rx), f(a.ry)]; d.push(`M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`); break; }
      case "rect": {
        const [x, y, w, h] = [f(a.x ?? 0), f(a.y ?? 0), f(a.width), f(a.height)], r = Math.min(f(a.rx ?? a.ry ?? 0), w / 2, h / 2);
        d.push(r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`
          : `M${x} ${y}h${w}v${h}h${-w}z`); break;
      }
      case "line": d.push(`M${a.x1} ${a.y1}L${a.x2} ${a.y2}`); break;
      case "polyline": case "polygon": d.push(`M${a.points.trim().replace(/\s+/g, " ")}${m[1] === "polygon" ? "z" : ""}`); break;
    }
  }
  return d.join("").replace(/\s+/g, " ").trim();
}
const out = [];
for (const [sub, list] of Object.entries(SCENES)) {
  for (const [icon, en, de, fr] of list) {
    const svg = readFileSync(join(dir, `${icon}.svg`), "utf8");
    out.push({ id: `scene/${sub}/${icon}`, sub, name: { en, de, fr }, d: toPath(svg) });
  }
}
const target = fileURLToPath(new URL("./scenes.json", import.meta.url));
writeFileSync(target, JSON.stringify({ source: "Tabler Icons 3.31.0 (MIT), tabler.io/icons", symbols: out }, null, 1) + "\n");
console.log(`${out.length} scene symbols -> scenes.json`);
