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
    ["stars", "Stars", "Sterne", "Étoiles"], ["deer", "Reindeer", "Rentier", "Renne"], ["gift-off", "Unwrapped", "Ausgepackt", "Déballé"], ["bow", "Bow", "Schleife", "Nœud"], ["sparkles", "Sparkles", "Funkeln", "Étincelles"]],
  celebration: [
    ["cake", "Cake", "Kuchen", "Gâteau"], ["balloon", "Balloon", "Luftballon", "Ballon"], ["confetti", "Confetti", "Konfetti", "Confettis"],
    ["glass-full", "Glass", "Glas", "Verre"], ["hearts", "Hearts", "Herzen", "Cœurs"], ["music", "Music", "Musik", "Musique"],
    ["gift-card", "Gift card", "Gutschein", "Carte cadeau"], ["cake-roll", "Pastry", "Gebäck", "Pâtisserie"], ["ice-cream-2", "Dessert", "Nachtisch", "Dessert"], ["confetti-off", "After the party", "Nach der Feier", "Après la fête"]],
  wellness: [
    ["massage", "Massage", "Massage", "Massage"], ["yoga", "Yoga", "Yoga", "Yoga"], ["leaf", "Leaf", "Blatt", "Feuille"],
    ["flower", "Flower", "Blume", "Fleur"], ["droplets", "Drops", "Tropfen", "Gouttes"], ["bath", "Bath", "Bad", "Bain"],
    ["heart-handshake", "Care", "Fürsorge", "Soin"], ["moon-stars", "Night", "Nacht", "Nuit"], ["sun-low", "Soft light", "Sanftes Licht", "Lumière douce"], ["leaf-2", "Herbs", "Kräuter", "Herbes"], ["bucket-droplet", "Sauna bucket", "Saunakübel", "Seau de sauna"], ["heart", "Love", "Liebe", "Amour"]],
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
    ["toilet-paper", "Toilet", "Toilette", "Toilettes"], ["wave-sine", "Waves", "Wellen", "Vagues"], ["bath", "Bathtub", "Badewanne", "Baignoire"], ["bucket", "Bucket", "Eimer", "Seau"], ["fountain", "Tap water", "Leitungswasser", "Eau du robinet"]],
  safety: [
    ["alert-triangle", "Warning", "Warnung", "Attention"], ["bolt", "Electricity", "Strom", "Électricité"], ["plug-x", "Unplug", "Ausstecken", "Débrancher"],
    ["fire-extinguisher", "Fire extinguisher", "Feuerlöscher", "Extincteur"], ["first-aid-kit", "First aid", "Erste Hilfe", "Premiers secours"],
    ["shield-check", "Checked", "Geprüft", "Vérifié"], ["info-circle", "Information", "Hinweis", "Information"], ["temperature-plus", "Hot", "Heiß", "Chaud"]],
  easter: [
    ["egg", "Egg", "Ei", "Œuf"], ["egg-cracked", "Cracked egg", "Aufgeschlagenes Ei", "Œuf cassé"], ["carrot", "Carrot", "Karotte", "Carotte"],
    ["flower", "Flower", "Blume", "Fleur"], ["butterfly", "Butterfly", "Schmetterling", "Papillon"], ["feather", "Feather", "Feder", "Plume"],
    ["basket", "Basket", "Korb", "Panier"], ["seedling", "Spring", "Frühling", "Printemps"]],
  halloween: [
    ["pumpkin-scary", "Pumpkin", "Kürbis", "Citrouille"], ["ghost-2", "Ghost", "Gespenst", "Fantôme"], ["bat", "Bat", "Fledermaus", "Chauve-souris"],
    ["candy", "Sweets", "Süßigkeiten", "Bonbons"], ["mask", "Mask", "Maske", "Masque"], ["masks-theater", "Carnival", "Fasching", "Carnaval"],
    ["spider", "Spider", "Spinne", "Araignée"], ["skull", "Skull", "Totenkopf", "Crâne"]],
  kitchen: [
    ["tools-kitchen", "Cutlery", "Besteck", "Couverts"], ["chef-hat", "Cooking", "Kochen", "Cuisine"], ["fridge", "Fridge", "Kühlschrank", "Réfrigérateur"],
    ["microwave", "Microwave", "Mikrowelle", "Micro-ondes"], ["cooker", "Pot", "Kochtopf", "Casserole"], ["grill", "Barbecue", "Grill", "Barbecue"],
    ["bowl", "Bowl", "Schüssel", "Bol"], ["bowl-chopsticks", "Noodles", "Nudeln", "Nouilles"], ["salt", "Salt", "Salz", "Sel"],
    ["bottle", "Bottle", "Flasche", "Bouteille"], ["cup", "Cup", "Tasse", "Tasse"], ["glass-champagne", "Champagne", "Sekt", "Champagne"],
    ["glass-cocktail", "Cocktail", "Cocktail", "Cocktail"], ["beer", "Beer", "Bier", "Bière"], ["cookie", "Biscuits", "Kekse", "Biscuits"],
    ["pizza", "Pizza", "Pizza", "Pizza"], ["apple", "Fruit", "Obst", "Fruits"], ["lemon", "Lemon", "Zitrone", "Citron"],
    ["wheat", "Flour & grain", "Mehl & Getreide", "Farine & céréales"], ["egg-fried", "Breakfast", "Frühstück", "Petit-déjeuner"]],
  garden: [
    ["plant", "Plant", "Pflanze", "Plante"], ["seedling", "Seedling", "Setzling", "Semis"], ["tree", "Tree", "Baum", "Arbre"],
    ["leaf-2", "Leaves", "Laub", "Feuilles"], ["shovel", "Shovel", "Schaufel", "Pelle"], ["garden-cart", "Wheelbarrow", "Schubkarre", "Brouette"],
    ["fence", "Fence", "Zaun", "Clôture"], ["fountain", "Fountain", "Brunnen", "Fontaine"], ["pool", "Pool", "Pool", "Piscine"],
    ["mushroom", "Mushroom", "Pilz", "Champignon"], ["tractor", "Tractor", "Traktor", "Tracteur"], ["sun-high", "Summer", "Sommer", "Été"]],
  children: [
    ["horse-toy", "Toy", "Spielzeug", "Jouet"], ["lego", "Bricks", "Bausteine", "Briques"], ["puzzle", "Puzzle", "Puzzle", "Puzzle"],
    ["mood-kid", "Child", "Kind", "Enfant"], ["baby-bottle", "Baby bottle", "Babyflasche", "Biberon"], ["baby-carriage", "Pram", "Kinderwagen", "Poussette"],
    ["device-gamepad-2", "Games", "Spiele", "Jeux"], ["balloon", "Party", "Party", "Fête"], ["ice-cream", "Ice cream", "Eis", "Glace"]],
  storage: [
    ["box", "Box", "Kiste", "Boîte"], ["package", "Parcel", "Paket", "Colis"], ["archive", "Archive", "Archiv", "Archives"],
    ["folder", "Folder", "Ordner", "Dossier"], ["files", "Papers", "Unterlagen", "Papiers"], ["books", "Books", "Bücher", "Livres"],
    ["shirt", "Clothes", "Kleidung", "Vêtements"], ["jacket", "Jacket", "Jacke", "Veste"], ["shoe", "Shoes", "Schuhe", "Chaussures"],
    ["sock", "Socks", "Socken", "Chaussettes"], ["hanger", "Hanger", "Kleiderbügel", "Cintre"], ["ironing", "Ironing", "Bügeln", "Repassage"],
    ["wash", "Washing", "Wäsche", "Lessive"], ["vacuum-cleaner", "Vacuum cleaner", "Staubsauger", "Aspirateur"], ["needle-thread", "Sewing", "Nähen", "Couture"],
    ["scissors", "Scissors", "Schere", "Ciseaux"], ["pencil", "Pencil", "Stift", "Crayon"], ["printer", "Printer", "Drucker", "Imprimante"]],
  sport: [
    ["ball-football", "Football", "Fußball", "Football"], ["ball-basketball", "Basketball", "Basketball", "Basket"], ["ball-tennis", "Tennis", "Tennis", "Tennis"],
    ["barbell", "Weights", "Hanteln", "Haltères"], ["run", "Running", "Laufen", "Course"], ["swimming", "Swimming", "Schwimmen", "Natation"],
    ["trekking", "Hiking", "Wandern", "Randonnée"], ["bike", "Cycling", "Radfahren", "Vélo"], ["bowling", "Bowling", "Kegeln", "Bowling"]],
  travel: [
    ["luggage", "Luggage", "Gepäck", "Bagages"], ["backpack", "Backpack", "Rucksack", "Sac à dos"], ["plane", "Flight", "Flug", "Avion"],
    ["map", "Map", "Karte", "Carte"], ["compass", "Compass", "Kompass", "Boussole"], ["tent", "Tent", "Zelt", "Tente"],
    ["campfire", "Campfire", "Lagerfeuer", "Feu de camp"], ["mountain", "Mountains", "Berge", "Montagne"], ["beach", "Beach", "Strand", "Plage"],
    ["sailboat", "Boat", "Boot", "Bateau"], ["anchor", "Anchor", "Anker", "Ancre"], ["camera", "Camera", "Kamera", "Appareil photo"]],
  media: [
    ["device-tv", "TV", "Fernseher", "Télévision"], ["device-speaker", "Speaker", "Lautsprecher", "Enceinte"], ["headphones", "Headphones", "Kopfhörer", "Casque"],
    ["piano", "Piano", "Klavier", "Piano"], ["microphone-2", "Microphone", "Mikrofon", "Micro"], ["photo", "Photos", "Fotos", "Photos"],
    ["wifi", "Wi-Fi", "WLAN", "Wi-Fi"], ["router", "Router", "Router", "Routeur"]],
  animals: [
    ["dog", "Dog", "Hund", "Chien"], ["cat", "Cat", "Katze", "Chat"], ["fish", "Fish", "Fisch", "Poisson"], ["paw", "Pet food", "Tierfutter", "Nourriture animale"],
    ["butterfly", "Butterfly", "Schmetterling", "Papillon"], ["feather", "Bird", "Vogel", "Oiseau"]],
  health: [
    ["first-aid-kit", "First aid", "Erste Hilfe", "Premiers secours"], ["pill", "Medicine", "Medikamente", "Médicaments"], ["medicine-syrup", "Syrup", "Sirup", "Sirop"],
    ["stethoscope", "Doctor", "Arzt", "Médecin"], ["heart-rate-monitor", "Heart rate", "Puls", "Pouls"], ["heartbeat", "Health", "Gesundheit", "Santé"],
    ["ribbon-health", "Care", "Pflege", "Soins"]],
  ventilation: [
    ["propeller", "Fan", "Lüfter", "Ventilateur"], ["propeller-off", "Fan off", "Lüfter aus", "Ventilateur arrêté"], ["wind", "Air flow", "Luftstrom", "Flux d'air"],
    ["wind-off", "No draught", "Kein Luftzug", "Pas de courant d'air"], ["air-conditioning", "Air conditioning", "Klimaanlage", "Climatisation"],
    ["air-conditioning-disabled", "Air conditioning off", "Klimaanlage aus", "Climatisation arrêtée"], ["window", "Air the room", "Lüften", "Aérer"],
    ["filter", "Filter", "Filter", "Filtre"], ["filter-cog", "Change the filter", "Filter wechseln", "Changer le filtre"], ["droplets", "Humidity", "Luftfeuchte", "Humidité"],
    ["mist", "Steam", "Dampf", "Vapeur"], ["cloud-fog", "Damp air", "Feuchte Luft", "Air humide"], ["haze", "Exhaust", "Abluft", "Air extrait"],
    ["sun-wind", "Fresh air", "Frischluft", "Air frais"], ["recycle", "Heat recovery", "Wärmerückgewinnung", "Récupération de chaleur"],
    ["temperature", "Temperature", "Temperatur", "Température"], ["snowflake", "Cooling", "Kühlen", "Refroidir"], ["temperature-sun", "Heating", "Heizen", "Chauffer"],
    ["alarm-smoke", "Smoke alarm", "Rauchmelder", "Détecteur de fumée"], ["gauge", "Air quality", "Luftqualität", "Qualité de l'air"],
    ["windsock", "Outside air", "Außenluft", "Air extérieur"], ["windmill", "Ventilator", "Ventilator", "Ventilateur de plafond"]],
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

// The friendly twins of the NF C 15-100 symbols (ADR-0036): one favicon-style
// icon for each technical symbol, with its names, for labels people read at a
// glance. [nfc15100 id, tabler name]
const FRIENDLY = [
  ["agcp", "home-bolt"], ["ddr-30-ac", "shield-bolt"], ["ddr-30-a", "shield-bolt"], ["ddr-30-f", "shield-bolt"], ["ddr-30-b", "shield-bolt"],
  ["ddr-300-ac", "shield-half"], ["ddr-300-a", "shield-half"], ["mcb", "bolt-off"], ["spd", "bolt"], ["contactor", "arrows-exchange"],
  ["telerupteur", "repeat"], ["transfo-tbt", "transform"],
  ["socket-16a", "outlet"], ["socket-20a", "outlet"], ["socket-32a", "plug-connected"], ["socket-special", "plug"], ["socket-rj45", "network"],
  ["socket-tv", "device-tv"], ["junction-box", "box"], ["earth-bar", "circuit-ground"],
  ["light-ceiling", "bulb"], ["light-wall", "lamp-2"], ["light-recessed", "brightness"], ["light-spot", "lamp"], ["emergency-light", "door-exit"],
  ["switch-simple", "toggle-left"], ["switch-2way", "arrows-right-left"], ["switch-double", "square-toggle-horizontal"], ["dimmer", "brightness-up"],
  ["push-button", "hand-click"], ["motion-sensor", "walk"],
  ["water-heater", "droplet-bolt"], ["vmc", "propeller"], ["roller-shutter", "layout-rows"], ["oven", "chef-hat"], ["hob", "flame"],
  ["washing-machine", "wash-machine"], ["dishwasher", "tools-kitchen"], ["motor", "engine"], ["bell", "bell-ringing"],
  ["meter", "gauge"], ["comm-panel", "router"], ["earth-rod", "circuit-ground-digital"], ["equipotential", "link"],
  ["circuit-end", "circle-x"], ["box-heating", "temperature-plus"], ["box-irve", "charging-pile"],
];
const norm = JSON.parse(readFileSync(fileURLToPath(new URL("./nfc15100.json", import.meta.url)), "utf8")).symbols;
const twins = FRIENDLY.map(([id, icon]) => {
  const n = norm.find((x) => x.id === `nfc15100/${id}`);
  if (!n) throw new Error(`no nfc15100/${id}`);
  return { id: `friendly/${id}`, sub: n.sub, twin: n.id, name: n.name, d: toPath(readFileSync(join(dir, `${icon}.svg`), "utf8")) };
});
if (twins.length !== norm.length) throw new Error(`${norm.length} NF C 15-100 symbols, ${twins.length} twins`);
writeFileSync(fileURLToPath(new URL("./friendly.json", import.meta.url)),
  JSON.stringify({ source: "Tabler Icons 3.31.0 (MIT), tabler.io/icons", symbols: twins }, null, 1) + "\n");
console.log(`${twins.length} friendly twins -> friendly.json`);
