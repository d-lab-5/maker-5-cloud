/**
 * More about a connector than its card says (ADR-0029 in maker-5-shared):
 * its standard, what it carries, and its pins, for the details a tap opens on
 * /connectors/. Pin numbers are the standard's; where the drawing marks them
 * (connectorFaces.ts, `pins`), they are the same. Signal names are the
 * standards' own and are not translated; the notes are.
 *
 * Only what is sure is here: a connector without an entry shows its card's
 * text and nothing invented.
 */

type L = { en: string; de: string; fr: string };
export interface Detail {
  /** the standard or the usual name of the layout */
  std?: string;
  /** volts, amps, speed: what it is rated for */
  rating?: string;
  /** [pin, signal], in the standard's order */
  pins?: Array<[string, string]>;
  note?: L;
}

const usb2: Array<[string, string]> = [["1", "VBUS +5 V"], ["2", "D−"], ["3", "D+"], ["4", "GND"]];
const usbOtg: Array<[string, string]> = [["1", "VBUS +5 V"], ["2", "D−"], ["3", "D+"], ["4", "ID"], ["5", "GND"]];
const iso7816: Array<[string, string]> = [
  ["C1", "VCC"], ["C2", "RST (reset)"], ["C3", "CLK (clock)"], ["C4", "AUX1 (USB D+ on some; often absent)"],
  ["C5", "GND"], ["C6", "VPP / SWP (NFC on SIMs)"], ["C7", "I/O (data)"], ["C8", "AUX2 (USB D− on some; often absent)"],
];
const mainsEU = "230 V ~ 50 Hz";
const ms: Array<[string, string]> = [
  ["1", "VSS (GND)"], ["2", "BS (bus state)"], ["3", "DATA1 (PRO)"], ["4", "SDIO / DATA0"], ["5", "DATA2 (PRO)"],
  ["6", "INS (card inserted)"], ["7", "DATA3 (PRO)"], ["8", "SCLK"], ["9", "VCC"], ["10", "VSS (GND)"],
];
const sim: Detail = {
  std: "ISO/IEC 7816-2, ETSI TS 102 221", rating: "1.8 / 3 / 5 V classes",
  pins: iso7816,
  note: {
    en: "A SIM is a smart card cut down: the same contacts, less plastic. Adapters take a smaller SIM into a larger slot.",
    de: "Eine SIM ist eine verkleinerte Chipkarte: dieselben Kontakte, weniger Plastik. Adapter bringen eine kleinere SIM in einen größeren Schacht.",
    fr: "Une SIM est une carte à puce réduite : les mêmes contacts, moins de plastique. Un adaptateur met une petite SIM dans une fente plus grande.",
  },
};

export const DETAILS: Record<string, Detail> = {
  // ---- USB ----
  "usb-a": { std: "USB 2.0 (USB 3 adds pins 5–9)", rating: "5 V, 0.5 A (USB 2), 0.9 A (USB 3)", pins: [...usb2,
    ["5", "SSRX− (USB 3)"], ["6", "SSRX+ (USB 3)"], ["7", "GND_DRAIN (USB 3)"], ["8", "SSTX− (USB 3)"], ["9", "SSTX+ (USB 3)"]] },
  "usb-b": { std: "USB 2.0", pins: usb2 },
  "usb-mini-b": { std: "USB 2.0", pins: usbOtg },
  "usb-micro-b": { std: "USB 2.0", pins: usbOtg },
  "usb-c": { std: "USB Type-C, 24 pins, reversible", rating: "5 V 3 A; with USB PD up to 20 V 5 A (48 V with EPR)", pins: [
    ["A1 B1 A12 B12", "GND"], ["A4 B4 A9 B9", "VBUS"], ["A5", "CC1"], ["B5", "CC2 (VCONN)"], ["A6 B6", "D+"], ["A7 B7", "D−"],
    ["A8", "SBU1"], ["B8", "SBU2"], ["A2 A3", "TX1+ TX1−"], ["B11 B10", "RX1+ RX1−"], ["B2 B3", "TX2+ TX2−"], ["A11 A10", "RX2+ RX2−"]],
    note: {
      en: "The CC pins tell which way round it is and how much power may flow; a charge-only cable leaves out the fast pairs.",
      de: "Die CC-Pins sagen, wie herum er steckt und wie viel Strom fließen darf; ein reines Ladekabel lässt die schnellen Paare weg.",
      fr: "Les broches CC disent dans quel sens elle est branchée et quel courant peut passer ; un câble de charge seule omet les paires rapides.",
    } },
  // ---- video ----
  hdmi: { std: "HDMI type A, 19 pins", pins: [
    ["1", "TMDS Data2+"], ["2", "TMDS Data2 shield"], ["3", "TMDS Data2−"], ["4", "TMDS Data1+"], ["5", "TMDS Data1 shield"],
    ["6", "TMDS Data1−"], ["7", "TMDS Data0+"], ["8", "TMDS Data0 shield"], ["9", "TMDS Data0−"], ["10", "TMDS Clock+"],
    ["11", "TMDS Clock shield"], ["12", "TMDS Clock−"], ["13", "CEC"], ["14", "Utility / HEAC+"], ["15", "SCL (DDC)"],
    ["16", "SDA (DDC)"], ["17", "DDC/CEC ground"], ["18", "+5 V"], ["19", "Hot plug detect"]] },
  displayport: { std: "DisplayPort, 20 pins", pins: [
    ["1", "ML Lane 0+"], ["2", "GND"], ["3", "ML Lane 0−"], ["4", "ML Lane 1+"], ["5", "GND"], ["6", "ML Lane 1−"],
    ["7", "ML Lane 2+"], ["8", "GND"], ["9", "ML Lane 2−"], ["10", "ML Lane 3+"], ["11", "GND"], ["12", "ML Lane 3−"],
    ["13", "CONFIG1"], ["14", "CONFIG2"], ["15", "AUX+"], ["16", "GND"], ["17", "AUX−"], ["18", "Hot plug detect"],
    ["19", "DP_PWR return"], ["20", "DP_PWR +3.3 V"]] },
  vga: { std: "DE-15 (VESA DDC)", pins: [
    ["1", "Red"], ["2", "Green"], ["3", "Blue"], ["4", "ID2 / reserved"], ["5", "GND"], ["6", "Red return"], ["7", "Green return"],
    ["8", "Blue return"], ["9", "+5 V (DDC)"], ["10", "GND (sync)"], ["11", "ID0"], ["12", "SDA (DDC)"], ["13", "HSync"],
    ["14", "VSync"], ["15", "SCL (DDC)"]] },
  "s-video": { std: "Mini-DIN 4", pins: [["1", "GND (Y)"], ["2", "GND (C)"], ["3", "Y (luminance)"], ["4", "C (chrominance)"]] },
  // ---- audio ----
  "jack-35-trs": { std: "TRS, stereo", pins: [["Tip", "Left"], ["Ring", "Right"], ["Sleeve", "Ground"]] },
  "jack-35-trrs": { std: "TRRS, CTIA (AHJ)", pins: [["Tip", "Left"], ["Ring 1", "Right"], ["Ring 2", "Ground"], ["Sleeve", "Microphone"]],
    note: {
      en: "Older Nokia and Sony phones used OMTP: ground and microphone swapped. A headset of the other kind sounds hollow.",
      de: "Ältere Nokia- und Sony-Telefone nutzten OMTP: Masse und Mikrofon vertauscht. Ein Headset der anderen Art klingt hohl.",
      fr: "Les anciens Nokia et Sony utilisaient OMTP : masse et micro inversés. Un casque de l’autre norme sonne creux.",
    } },
  "xlr-3": { std: "IEC 61076-2-103, AES14", pins: [["1", "Ground / shield"], ["2", "Hot (+)"], ["3", "Cold (−)"]] },
  "din-midi": { std: "MIDI 1.0, DIN 5 (180°)", rating: "5 mA current loop", pins: [["4", "Current source (+5 V via 220 Ω)"], ["5", "Current sink (data)"], ["2", "Shield (OUT only)"], ["1, 3", "Not used"]] },
  rca: { std: "RCA (cinch)", pins: [["Centre", "Signal"], ["Shell", "Ground"]],
    note: {
      en: "Colours: white or black left audio, red right audio, yellow composite video.",
      de: "Farben: weiß oder schwarz linkes Audio, rot rechtes Audio, gelb Composite-Video.",
      fr: "Couleurs : blanc ou noir audio gauche, rouge audio droite, jaune vidéo composite.",
    } },
  "rca-video": { std: "RCA (cinch), composite video (CVBS)", rating: "1 V peak to peak, 75 Ω", pins: [["Centre", "Composite video"], ["Shell", "Ground"]],
    note: {
      en: "The same plug as audio RCA: a red or white cable carries video too, a little worse.",
      de: "Derselbe Stecker wie Audio-Cinch: ein rotes oder weißes Kabel überträgt auch Video, etwas schlechter.",
      fr: "La même fiche que le RCA audio : un câble rouge ou blanc transporte aussi la vidéo, un peu moins bien.",
    } },
  "av-cvbs": { std: "RCA (cinch), composite video (CVBS) and stereo audio", rating: "Video 1 V peak to peak, 75 Ω; audio line level",
    pins: [["Yellow", "Composite video"], ["White", "Audio left"], ["Red", "Audio right"]],
    note: {
      en: "Component video (YPbPr) uses green, blue and red: there red is video, not audio. A 3.5 mm AV jack on a camera or box is the same three signals on one plug, wired differently by maker.",
      de: "Component-Video (YPbPr) nutzt grün, blau und rot: dort ist rot Video, nicht Audio. Eine 3,5-mm-AV-Buchse an Kamera oder Box führt dieselben drei Signale auf einem Stecker, je nach Hersteller anders belegt.",
      fr: "La vidéo composante (YPbPr) utilise vert, bleu et rouge : le rouge y est de la vidéo, pas du son. Une prise AV 3,5 mm sur une caméra ou un boîtier porte les trois mêmes signaux sur une seule fiche, câblés différemment selon le fabricant.",
    } },
  // ---- mains ----
  schuko: { std: "CEE 7/3 socket, CEE 7/4 plug (type F)", rating: `${mainsEU}, 16 A`, pins: [["L/N", "Live or neutral: it turns both ways"], ["PE", "Earth, by the two clips"]],
    note: {
      en: "Not polarised. A plug with clips only (CEE 7/4) has no hole for the French earth pin and so does not go into a French socket; take a hybrid CEE 7/7 cable or an adapter.",
      de: "Nicht gepolt. Ein Stecker nur mit Bügeln (CEE 7/4) hat kein Loch für den französischen Erdstift und passt nicht in eine französische Steckdose; ein Kabel mit Hybrid-Stecker CEE 7/7 oder ein Adapter hilft.",
      fr: "Non polarisée. Une fiche à contacts latéraux seuls (CEE 7/4) n’a pas de trou pour la broche de terre française et n’entre pas dans une prise française ; prenez un câble hybride CEE 7/7 ou un adaptateur.",
    } },
  "french-e": { std: "CEE 7/5 socket, CEE 7/6 plug (type E); France, Belgium, Poland, Czechia, Slovakia", rating: `${mainsEU}, 16 A`, pins: [["L/N", "Live and neutral"], ["PE", "Earth: the socket's pin, the plug's hole"]],
    note: {
      en: "The earth pin makes it go in one way only. A French-only plug (CEE 7/6) has no clips and does not go into a German socket; take a hybrid CEE 7/7 cable or an adapter.",
      de: "Der Erdstift lässt ihn nur in einer Richtung hinein. Ein rein französischer Stecker (CEE 7/6) hat keine Bügel und passt nicht in eine deutsche Steckdose; ein Kabel mit Hybrid-Stecker CEE 7/7 oder ein Adapter hilft.",
      fr: "La broche de terre ne laisse entrer la fiche que dans un sens. Une fiche française seule (CEE 7/6) n’a pas de contacts latéraux et n’entre pas dans une prise allemande ; prenez un câble hybride CEE 7/7 ou un adaptateur.",
    } },
  "cee-7-7": { std: "CEE 7/7, fits type E and F", rating: `${mainsEU}, 16 A`, pins: [["L/N", "Live and neutral"], ["PE", "Earth: clips for German sockets, the hole for the French pin"]] },
  "cee-7-17": { std: "CEE 7/17, class II", rating: `${mainsEU}, 16 A`, pins: [["L/N", "Live and neutral; no earth"]] },
  euro: { std: "CEE 7/16 (type C), class II", rating: `${mainsEU}, 2.5 A`, pins: [["L/N", "Live and neutral; no earth"]] },
  "uk-bs1363": { std: "BS 1363 (type G)", rating: "230 V, fused 3, 5 or 13 A", pins: [["L", "Live (fused)"], ["N", "Neutral"], ["E", "Earth, the long top pin"]] },
  "us-nema-1-15": { std: "NEMA 1-15 (type A)", rating: "120 V, 15 A", pins: [["Narrow", "Live (hot)"], ["Wide", "Neutral"]] },
  "us-nema-5-15": { std: "NEMA 5-15 (type B)", rating: "120 V, 15 A", pins: [["Narrow", "Live (hot)"], ["Wide", "Neutral"], ["Round", "Earth"]] },
  "iec-c5": { std: "IEC 60320 C5 / C6", rating: "250 V, 2.5 A, earthed", pins: [["L", "Live"], ["N", "Neutral"], ["E", "Earth"]] },
  "iec-c7": { std: "IEC 60320 C7 / C8", rating: "250 V, 2.5 A, no earth", pins: [["L/N", "Live and neutral"]] },
  "iec-c13": { std: "IEC 60320 C13 / C14", rating: "250 V, 10 A, 70 °C", pins: [["L", "Live"], ["N", "Neutral"], ["E", "Earth, the middle one"]] },
  "iec-c15": { std: "IEC 60320 C15 / C16", rating: "250 V, 10 A, 120 °C (kettles)", pins: [["L", "Live"], ["N", "Neutral"], ["E", "Earth"]] },
  "ac-bare-2": { std: "Flexible cable, 2 cores (e.g. H03VVH2-F, H05VV-F), colours IEC 60445", rating: "230 V", pins: [["Brown", "L, live"], ["Blue", "N, neutral"]],
    note: { en: "Two cores and no earth: only for double-insulated devices (class II, the square in a square). Mains: wire it in a terminal, never twisted and taped, and only if you are allowed to. Older or foreign cables may use other colours: check with a tester.", de: "Zwei Adern ohne Schutzleiter: nur für schutzisolierte Geräte (Klasse II, das Quadrat im Quadrat). Netzspannung: in einer Klemme anschließen, nie verdrillt und geklebt, und nur wer es darf. Ältere oder ausländische Kabel haben andere Farben: mit einem Prüfer nachmessen.", fr: "Deux conducteurs sans terre : seulement pour les appareils à double isolation (classe II, le carré dans le carré). Secteur : raccorder dans un bornier, jamais torsadé et scotché, et seulement si vous y êtes habilité. Les câbles anciens ou étrangers ont d’autres couleurs : vérifier au testeur." } },
  "ac-bare-3": { std: "Flexible cable, 3 cores (e.g. H05VV-F 3G), colours IEC 60445", rating: "230 V", pins: [["Brown", "L, live"], ["Blue", "N, neutral"], ["Green-yellow", "PE, earth"]],
    note: { en: "Mains: wire it in a terminal, never twisted and taped, and only if you are allowed to. Older or foreign cables may use other colours: check with a tester.", de: "Netzspannung: in einer Klemme anschließen, nie verdrillt und geklebt, und nur wer es darf. Ältere oder ausländische Kabel haben andere Farben: mit einem Prüfer nachmessen.", fr: "Secteur : raccorder dans un bornier, jamais torsadé et scotché, et seulement si vous y êtes habilité. Les câbles anciens ou étrangers ont d’autres couleurs : vérifier au testeur." } },
  "ac-screw-2": { std: "Screw terminal for mains", rating: "230 V; the wire size and current are marked on it", pins: [["L", "Live (brown)"], ["N", "Neutral (blue)"]],
    note: { en: "Only for double-insulated devices. Fine-stranded wire takes a ferrule.", de: "Nur für schutzisolierte Geräte. Feindrähtige Litze bekommt eine Aderendhülse.", fr: "Seulement pour les appareils à double isolation. Un fil souple reçoit un embout." } },
  "ac-screw-3": { std: "Screw terminal for mains", rating: "230 V; the wire size and current are marked on it", pins: [["L", "Live (brown)"], ["N", "Neutral (blue)"], ["PE", "Earth (green-yellow), marked ⏚"]],
    note: { en: "Earth is connected first and left a little longer. Fine-stranded wire takes a ferrule.", de: "Der Schutzleiter wird zuerst angeschlossen und etwas länger gelassen. Feindrähtige Litze bekommt eine Aderendhülse.", fr: "La terre se raccorde en premier et reste un peu plus longue. Un fil souple reçoit un embout." } },
  // ---- lamp bases ----
  e27: { std: "IEC 60061 E27", rating: "Mains, 230 V",
    note: { en: "E26 from America screws in too, but its bulbs are made for 120 V.", de: "E26 aus Amerika lässt sich auch eindrehen, seine Lampen sind aber für 120 V gebaut.", fr: "L’E26 américain se visse aussi, mais ses ampoules sont faites pour 120 V." } },
  e14: { std: "IEC 60061 E14", rating: "Mains, 230 V" },
  e40: { std: "IEC 60061 E40", rating: "Mains, 230 V" },
  b22d: { std: "IEC 60061 B22d", rating: "Mains, 230 V",
    note: { en: "The base of most bulbs in France and Belgium until the 2000s; adapters to E27 exist.", de: "Bis in die 2000er der Sockel der meisten Lampen in Frankreich und Belgien; Adapter auf E27 gibt es.", fr: "Le culot de la plupart des ampoules en France et en Belgique jusqu’aux années 2000 ; des adaptateurs vers E27 existent." } },
  b15d: { std: "IEC 60061 B15d", rating: "Mains or 12 V, as marked" },
  gu10: { std: "IEC 60061 GU10", rating: "Mains, 230 V",
    note: { en: "Looks like GU5.3 but takes 230 V: never swap them.", de: "Sieht aus wie GU5.3, nimmt aber 230 V: niemals vertauschen.", fr: "Ressemble au GU5.3 mais prend 230 V : ne jamais les échanger." } },
  "gu5-3": { std: "IEC 60061 GU5.3 (MR16)", rating: "12 V, from a transformer",
    note: { en: "An LED in place of a halogen may flicker on an old electronic transformer: it needs a minimum load.", de: "Eine LED statt Halogen kann an einem alten elektronischen Trafo flackern: er braucht eine Mindestlast.", fr: "Une LED à la place d’un halogène peut clignoter sur un ancien transformateur électronique : il lui faut une charge minimale." } },
  g9: { std: "IEC 60061 G9", rating: "Mains, 230 V" },
  g4: { std: "IEC 60061 G4", rating: "12 V" },
  "gy6-35": { std: "IEC 60061 GY6.35", rating: "12 V (some 24 V)" },
  r7s: { std: "IEC 60061 R7s", rating: "Mains, 230 V",
    note: { en: "Lengths differ: 78 mm and 118 mm do not stand in for each other. Do not touch a halogen rod with bare fingers.", de: "Die Längen unterscheiden sich: 78 mm und 118 mm vertreten einander nicht. Einen Halogenstab nicht mit bloßen Fingern berühren.", fr: "Les longueurs diffèrent : 78 mm et 118 mm ne se remplacent pas. Ne pas toucher un crayon halogène à mains nues." } },
  g13: { std: "IEC 60061 G13 (T8)", rating: "Mains, through the fitting",
    note: { en: "An LED tube in a fluorescent fitting may need the starter swapped or the ballast bypassed: follow the tube’s instructions.", de: "Eine LED-Röhre in einer Leuchtstoffleuchte braucht womöglich einen anderen Starter oder eine Überbrückung des Vorschaltgeräts: der Anleitung der Röhre folgen.", fr: "Un tube LED dans un luminaire fluorescent peut demander de changer le starter ou de ponter le ballast : suivre la notice du tube." } },
  "iec-c19": { std: "IEC 60320 C19 / C20", rating: "250 V, 16 A", pins: [["L", "Live"], ["N", "Neutral"], ["E", "Earth"]] },
  // ---- DC ----
  "car-socket": { std: "ISO 4165 / DIN ISO 4165", rating: "12 V (24 V in lorries), 10–15 A", pins: [["Centre", "+12 V"], ["Side", "GND"]] },
  // ---- inside a PC ----
  "molex-4": { std: "Molex 8981 (peripheral)", pins: [["1", "+12 V (yellow)"], ["2", "GND (black)"], ["3", "GND (black)"], ["4", "+5 V (red)"]] },
  "sata-power": { std: "SATA power, 15 pins", pins: [["1–3", "+3.3 V"], ["4–6", "GND"], ["7–9", "+5 V"], ["10", "GND"], ["11", "Staggered spin-up / activity"], ["12", "GND"], ["13–15", "+12 V"]] },
  "sata-data": { std: "SATA data, 7 pins", pins: [["1", "GND"], ["2", "A+"], ["3", "A−"], ["4", "GND"], ["5", "B−"], ["6", "B+"], ["7", "GND"]] },
  "fan-4": { std: "4-pin PWM fan (Intel)", pins: [["1", "GND (black)"], ["2", "+12 V"], ["3", "Tach (speed out)"], ["4", "PWM (control in)"]] },
  "eps-8": { std: "EPS12V, 8 pins", pins: [["1–4", "GND"], ["5–8", "+12 V"]] },
  // ---- network ----
  rj45: { std: "8P8C, wired T568B", rating: "Ethernet 10 Mbit/s – 10 Gbit/s; PoE up to 90 W", pins: [
    ["1", "TX+ / BI_DA+ (white-orange)"], ["2", "TX− / BI_DA− (orange)"], ["3", "RX+ / BI_DB+ (white-green)"], ["4", "BI_DC+ (blue)"],
    ["5", "BI_DC− (white-blue)"], ["6", "RX− / BI_DB− (green)"], ["7", "BI_DD+ (white-brown)"], ["8", "BI_DD− (brown)"]],
    note: {
      en: "10/100 Mbit/s uses pins 1, 2, 3 and 6; gigabit all four pairs. T568A swaps the orange and green pairs.",
      de: "10/100 Mbit/s nutzt die Pins 1, 2, 3 und 6; Gigabit alle vier Paare. T568A tauscht das orange und das grüne Paar.",
      fr: "10/100 Mbit/s utilise les broches 1, 2, 3 et 6 ; le gigabit les quatre paires. T568A échange les paires orange et verte.",
    } },
  rj11: { std: "6P4C / 6P2C", pins: [["3, 4", "Line 1 (tip, ring)"], ["2, 5", "Line 2"]] },
  // ---- on a board ----
  grove: { std: "Seeed Grove, 2 mm, 4 pins", pins: [["1", "SIG / SCL (yellow)"], ["2", "SIG / SDA (white)"], ["3", "VCC (red)"], ["4", "GND (black)"]] },
  // ---- cards ----
  sd: { std: "SD Association; MMC fits the slot", rating: "2.7–3.6 V; UHS-I signals at 1.8 V", pins: [
    ["1", "CD / DAT3 (SPI: CS)"], ["2", "CMD (SPI: DI, MOSI)"], ["3", "VSS1 (GND)"], ["4", "VDD"], ["5", "CLK (SPI: SCLK)"],
    ["6", "VSS2 (GND)"], ["7", "DAT0 (SPI: DO, MISO)"], ["8", "DAT1"], ["9", "DAT2"]],
    note: {
      en: "Pin 9 sits at the bevelled corner, next to pin 1. An MMC has pins 1–7 only and works in an SD slot.",
      de: "Pin 9 liegt an der abgeschrägten Ecke, neben Pin 1. Eine MMC hat nur die Pins 1–7 und läuft in einem SD-Schacht.",
      fr: "La broche 9 est au coin biseauté, à côté de la broche 1. Une MMC n’a que les broches 1 à 7 et fonctionne dans une fente SD.",
    } },
  microsd: { std: "SD Association (TransFlash)", rating: "2.7–3.6 V", pins: [
    ["1", "DAT2"], ["2", "CD / DAT3 (SPI: CS)"], ["3", "CMD (SPI: DI, MOSI)"], ["4", "VDD"], ["5", "CLK (SPI: SCLK)"],
    ["6", "VSS (GND)"], ["7", "DAT0 (SPI: DO, MISO)"], ["8", "DAT1"]],
    note: {
      en: "In an SD adapter it works in any SD/MMC slot.",
      de: "In einem SD-Adapter läuft sie in jedem SD/MMC-Schacht.",
      fr: "Dans un adaptateur SD, elle fonctionne dans toute fente SD/MMC.",
    } },
  "memory-stick": { std: "Sony Memory Stick, MS PRO", rating: "3.3 V", pins: ms,
    note: {
      en: "The first Memory Stick talks over SDIO alone; MS PRO uses DATA0–3 for 4-bit transfers.",
      de: "Der erste Memory Stick spricht nur über SDIO; MS PRO nutzt DATA0–3 für 4-Bit-Übertragung.",
      fr: "Le premier Memory Stick ne parle que par SDIO ; le MS PRO utilise DATA0–3 en 4 bits.",
    } },
  "ms-duo": { std: "Sony Memory Stick Duo, PRO Duo", rating: "3.3 V", pins: ms },
  xd: { std: "xD-Picture Card (Olympus, Fujifilm)", rating: "3.3 V",
    note: {
      en: "18 contacts carrying a plain NAND flash bus: 8 data lines, CLE, ALE, WE, RE, CE, R/B, WP, card detect and power. Some readers marked 'X-Memory' mean this slot.",
      de: "18 Kontakte mit einem einfachen NAND-Flash-Bus: 8 Datenleitungen, CLE, ALE, WE, RE, CE, R/B, WP, Kartenerkennung und Versorgung. Manche Leser mit „X-Memory“ meinen diesen Schacht.",
      fr: "18 contacts portant un simple bus flash NAND : 8 lignes de données, CLE, ALE, WE, RE, CE, R/B, WP, détection de carte et alimentation. Certains lecteurs marqués « X-Memory » désignent cette fente.",
    } },
  cf: { std: "CompactFlash (CFA), type I and II", rating: "3.3 or 5 V", pins: [["1, 50", "GND"], ["13, 38", "VCC"], ["D00–D15", "Data"], ["A00–A10", "Address"]],
    note: {
      en: "50 pins in two rows of 25. In True IDE mode it is an IDE disk: a passive adapter puts it on a 40-pin IDE port.",
      de: "50 Pins in zwei Reihen zu 25. Im True-IDE-Modus ist sie eine IDE-Platte: ein passiver Adapter bringt sie an einen 40-poligen IDE-Port.",
      fr: "50 broches en deux rangées de 25. En mode True IDE c’est un disque IDE : un adaptateur passif la met sur un port IDE 40 broches.",
    } },
  "smart-card": { std: "ISO/IEC 7816-1/-2/-3, ID-1", rating: "1.8 / 3 / 5 V classes", pins: iso7816,
    note: {
      en: "C1–C4 run down the left of the pad, C5–C8 down the right, as drawn. A contactless card has no pad and talks over NFC (ISO 14443).",
      de: "C1–C4 liegen links auf dem Kontaktfeld, C5–C8 rechts, wie gezeichnet. Eine kontaktlose Karte hat kein Feld und spricht über NFC (ISO 14443).",
      fr: "C1–C4 descendent à gauche de la plage, C5–C8 à droite, comme dessiné. Une carte sans contact n’a pas de plage et parle par NFC (ISO 14443).",
    } },
  sim, "micro-sim": sim, "nano-sim": sim,
  "ikea-led-24v": { rating: "24 V DC; a driver feeds lights up to its wattage",
    note: {
      en: "The drivers: ANSLUTA 19 W (up to 6 lights), TRÅDFRI 10 W (3 outputs) and TRÅDFRI 30 W, dimmable from an IKEA remote or hub. Add up the watts of the lights; over the driver's rating they flicker or it fails. Older IKEA lights (DIODER and the like) ran on 12 V with other plugs and do not fit.",
      de: "Die Treiber: ANSLUTA 19 W (bis 6 Leuchten), TRÅDFRI 10 W (3 Ausgänge) und TRÅDFRI 30 W, dimmbar über eine IKEA-Fernbedienung oder den Hub. Die Watt der Leuchten zusammenzählen; über der Leistung des Treibers flackern sie oder er fällt aus. Ältere IKEA-Leuchten (DIODER und ähnliche) liefen mit 12 V und anderen Steckern und passen nicht.",
      fr: "Les drivers : ANSLUTA 19 W (jusqu’à 6 luminaires), TRÅDFRI 10 W (3 sorties) et TRÅDFRI 30 W, gradable par une télécommande ou la passerelle IKEA. Additionner les watts des luminaires ; au-delà de la puissance du driver, ils clignotent ou il lâche. Les anciens luminaires IKEA (DIODER et autres) étaient en 12 V avec d’autres fiches et n’y vont pas.",
    } },
  // batteries: nominal voltages per chemistry; sizes are not interchangeable even where they fit
  aa: { std: "IEC LR6 (alkaline), HR6 (NiMH), FR6 (lithium)", rating: "1.5 V alkaline and lithium, 1.2 V NiMH" },
  aaa: { std: "IEC LR03, HR03, FR03", rating: "1.5 V alkaline and lithium, 1.2 V NiMH" },
  c: { std: "IEC LR14, HR14", rating: "1.5 V alkaline, 1.2 V NiMH" },
  d: { std: "IEC LR20, HR20", rating: "1.5 V alkaline, 1.2 V NiMH" },
  "9v": { std: "IEC 6LR61 (alkaline), 6F22 (zinc-carbon); PP3", rating: "9 V alkaline, 8.4 V NiMH",
    pins: [["Round stud", "+"], ["Hexagonal stud", "−"]] },
  "4-5v": { std: "IEC 3LR12", rating: "4.5 V", pins: [["Short tab", "+"], ["Long tab", "−"]] },
  "18650": { rating: "3.6–3.7 V Li-ion, 4.2 V charged" },
  "21700": { rating: "3.6–3.7 V Li-ion, 4.2 V charged" },
  "26650": { rating: "3.6–3.7 V Li-ion, 3.2 V LiFePO4" },
  "14500": { rating: "3.6–3.7 V Li-ion (3.2 V LiFePO4)",
    note: {
      en: "The size of an AA, more than twice its voltage: in a device made for AA cells it can destroy the electronics.",
      de: "So groß wie eine AA-Zelle, aber mehr als die doppelte Spannung: In einem Gerät für AA-Zellen kann sie die Elektronik zerstören.",
      fr: "La taille d’une AA, plus du double de sa tension : dans un appareil prévu pour des piles AA, elle peut détruire l’électronique.",
    } },
  "16340": { std: "CR123A (lithium, 3 V); 16340 / RCR123A (Li-ion, 3.7 V)", rating: "3 V or 3.7 V",
    note: {
      en: "Both share the size; a rechargeable 16340 gives more than a CR123A. Check what the device allows.",
      de: "Beide haben dieselbe Größe; ein aufladbarer 16340 liefert mehr als eine CR123A. Prüfen, was das Gerät verträgt.",
      fr: "Les deux ont la même taille ; une 16340 rechargeable donne plus qu’une CR123A. Vérifier ce que l’appareil accepte.",
    } },
  cr2032: { std: "IEC CR2032", rating: "3 V lithium" },
  cr2025: { std: "IEC CR2025", rating: "3 V lithium",
    note: {
      en: "It goes into a CR2032 holder but sits loose: contact may come and go.",
      de: "Sie passt in eine CR2032-Halterung, sitzt dort aber lose: Der Kontakt kann aussetzen.",
      fr: "Elle entre dans un support CR2032 mais a du jeu : le contact peut se perdre.",
    } },
  cr2016: { std: "IEC CR2016", rating: "3 V lithium" },
  cr2450: { std: "IEC CR2450", rating: "3 V lithium" },
  cr1220: { std: "IEC CR1220", rating: "3 V lithium" },
  lr44: { std: "IEC LR44 (alkaline), SR44 (silver oxide); AG13, A76, 357", rating: "1.5 V (1.55 V silver oxide)" },
  "ikea-driver-cord": { rating: mainsEU,
    note: {
      en: "Only for the driver's mains inlet. Some countries ship the driver without it (the ANSLUTA power cord is then sold separately); others include one.",
      de: "Nur für den Netzeingang des Treibers. In manchen Ländern kommt der Treiber ohne (das ANSLUTA-Netzkabel wird dann extra verkauft), in anderen liegt eines bei.",
      fr: "Seulement pour l’entrée secteur du driver. Dans certains pays le driver est livré sans (le cordon ANSLUTA est alors vendu à part) ; dans d’autres, il est inclus.",
    } },
};
