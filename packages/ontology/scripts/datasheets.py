# Writes packages/ontology/tbox/maker-5-datasheets.ttl from the tables below (ADR-0031):
#   python3 packages/ontology/scripts/datasheets.py packages/ontology/tbox/maker-5-datasheets.ttl
import sys
B = "brick:"
# code: (en, de, fr, kind, unitCode, unitText, match, choicesFrom)
C = {
 "length": ("Length","Länge","Longueur","number","MMT",None,None,None),
 "width": ("Width","Breite","Largeur","number","MMT",None,None,None),
 "height": ("Height","Höhe","Hauteur","number","MMT",None,None,None),
 "weight": ("Weight","Gewicht","Poids","number","GRM",None,None,None),
 "operating-temperature": ("Operating temperature","Betriebstemperatur","Température de fonctionnement","range","CEL",None,None,None),
 "input-voltage": ("Input voltage","Eingangsspannung","Tension d’entrée","range","VLT",None,("exact","ratedVoltageInput"),None),
 "input-current": ("Input current","Eingangsstrom","Courant d’entrée","number","AMP",None,("exact","ratedMaximumCurrentInput"),None),
 "input-power": ("Power","Leistung","Puissance","number","WTT",None,("exact","ratedPowerInput"),None),
 "output-voltage": ("Output voltage","Ausgangsspannung","Tension de sortie","range","VLT",None,("exact","ratedVoltageOutput"),None),
 "output-current": ("Output current (max)","Ausgangsstrom (max.)","Courant de sortie (max.)","number","AMP",None,("exact","ratedMaximumCurrentOutput"),None),
 "output-power": ("Output power","Ausgangsleistung","Puissance de sortie","number","WTT",None,("exact","ratedPowerOutput"),None),
 "current-type": ("Current","Stromart","Type de courant","choice",None,None,("exact","currentFlowType"),"CurrentTypes"),
 "efficiency": ("Efficiency","Wirkungsgrad","Rendement","number","P1",None,None,None),
 "chemistry": ("Chemistry","Chemie","Chimie","choice",None,None,None,"BatteryChemistries"),
 "nominal-voltage": ("Nominal voltage","Nennspannung","Tension nominale","number","VLT",None,("close","ratedVoltageOutput"),None),
 "capacity": ("Capacity","Kapazität","Capacité","number","E09",None,None,None),
 "discharge-current": ("Discharge current (max)","Entladestrom (max.)","Courant de décharge (max.)","number","AMP",None,("close","ratedMaximumCurrentOutput"),None),
 "rechargeable": ("Rechargeable","Wiederaufladbar","Rechargeable","yesno",None,None,None,None),
 "cell-size": ("Size","Baugröße","Format","choice",None,None,None,"BatterySizes"),
 "storage-capacity": ("Capacity","Kapazität","Capacité","number","E34",None,None,None),
 "interface": ("Interface","Schnittstelle","Interface","text",None,None,None,None),
 "read-speed": ("Read speed","Lesegeschwindigkeit","Vitesse de lecture","number",None,"MB/s",None,None),
 "write-speed": ("Write speed","Schreibgeschwindigkeit","Vitesse d’écriture","number",None,"MB/s",None,None),
 "speed-class": ("Speed class","Geschwindigkeitsklasse","Classe de vitesse","choice",None,None,None,"SpeedClasses"),
 "core": ("Processor","Prozessor","Processeur","text",None,None,None,None),
 "clock": ("Clock","Takt","Fréquence","number","MHZ",None,None,None),
 "ram": ("RAM","Arbeitsspeicher","Mémoire vive","text",None,None,None,None),
 "flash": ("Flash","Flash-Speicher","Mémoire flash","text",None,None,None,None),
 "logic-level": ("Logic level","Logikpegel","Niveau logique","number","VLT",None,None,None),
 "gpio-count": ("GPIO pins","GPIO-Pins","Broches GPIO","number","C62",None,None,None),
 "radio": ("Radio","Funk","Radio","text",None,None,None,None),
 "measured-quantity": ("Measures","Misst","Mesure","text",None,None,None,None),
 "measuring-range": ("Measuring range","Messbereich","Plage de mesure","text",None,None,None,None),
 "accuracy": ("Accuracy","Genauigkeit","Précision","text",None,None,None,None),
 "speed": ("Speed","Drehzahl","Vitesse de rotation","number","M46",None,None,None),
 "torque": ("Torque","Drehmoment","Couple","number","NU",None,None,None),
 "servo-speed": ("Time per 60°","Zeit pro 60°","Temps pour 60°","number","SEC",None,None,None),
 "rotation-angle": ("Rotation angle","Drehwinkel","Angle de rotation","number","DD",None,None,None),
 "coil-voltage": ("Coil voltage","Spulenspannung","Tension de bobine","number","VLT",None,None,None),
 "contact-rating": ("Contact rating","Kontaktbelastbarkeit","Pouvoir de coupure","text",None,None,None,None),
 "contact-form": ("Contacts","Kontakte","Contacts","choice",None,None,None,"ContactForms"),
 "luminous-flux": ("Luminous flux","Lichtstrom","Flux lumineux","number","LUM",None,("exact","ratedLuminousFlux"),None),
 "colour-temperature": ("Colour temperature","Farbtemperatur","Température de couleur","number","KEL",None,("exact","ratedCorrelatedColorTemperature"),None),
 "lamp-base": ("Base","Sockel","Culot","choice",None,None,None,"Connector-lamp"),
 "diagonal": ("Diagonal","Diagonale","Diagonale","number","INH",None,None,None),
 "resolution": ("Resolution","Auflösung","Résolution","text",None,None,None,None),
 "driver": ("Driver","Treiber","Pilote","text",None,None,None,None),
 "value": ("Value","Wert","Valeur","text",None,None,None,None),
 "tolerance": ("Tolerance","Toleranz","Tolérance","number","P1",None,None,None),
 "rating": ("Rating","Belastbarkeit","Valeur nominale","text",None,None,None,None),
 "package": ("Package","Bauform","Boîtier","text",None,None,None,None),
 "cable-length": ("Cable length","Kabellänge","Longueur de câble","number","MTR",None,None,None),
 "cross-section": ("Conductor cross-section","Leiterquerschnitt","Section du conducteur","number","MMK",None,None,None),
 "material": ("Material","Material","Matériau","choice",None,None,None,"FilamentMaterials"),
 "filament-diameter": ("Diameter","Durchmesser","Diamètre","number","MMT",None,None,None),
 "wifi-standard": ("Wi-Fi standard","WLAN-Standard","Norme Wi-Fi","choice",None,None,None,"WifiStandards"),
 "wifi-bands": ("Wi-Fi bands","WLAN-Frequenzbänder","Bandes Wi-Fi","choice",None,None,None,"WifiBands"),
 "link-speed": ("Maximum speed","Maximale Datenrate","Débit maximal","number",None,"Mbit/s",None,None),
 "ethernet-ports": ("Ethernet ports","Ethernet-Anschlüsse","Ports Ethernet","number","C62",None,None,None),
 "chipset": ("Chipset","Chipsatz","Chipset","text",None,None,None,None),
 "switch-channels": ("Channels","Kanäle","Canaux","number","C62",None,None,None),
 "max-load": ("Maximum load","Maximale Last","Charge maximale","number","WTT",None,("close","ratedPowerOutput"),None),
 "power-metering": ("Measures power","Misst Leistung","Mesure la puissance","yesno",None,None,None,None),
 "fan-size": ("Frame size","Baugröße","Taille du cadre","number","MMT",None,None,None),
 "airflow": ("Airflow","Luftstrom","Débit d’air","number",None,"m³/h",None,None),
 "noise": ("Noise","Geräusch","Bruit","number",None,"dB(A)",None,None),
 "ip-rating": ("Protection (IP)","Schutzart (IP)","Indice de protection (IP)","choice",None,None,None,"IpRatings"),
 "bearing": ("Bearing","Lager","Roulement","choice",None,None,None,"FanBearings"),
 "pwm": ("Speed control (PWM)","Drehzahlregelung (PWM)","Régulation de vitesse (PWM)","yesno",None,None,None,None),
 "linux-driver": ("Works on Linux without an extra driver","Läuft unter Linux ohne zusätzlichen Treiber","Fonctionne sous Linux sans pilote supplémentaire","yesno",None,None,None,None),
 "connection": ("Connection","Verbindung","Connexion","choice",None,None,None,"PeripheralConnections"),
 "usb-id": ("USB ID (vendor:product)","USB-ID (Hersteller:Produkt)","ID USB (fabricant:produit)","text",None,None,None,None),
 "battery-holder": ("Takes batteries","Nimmt Batterien","Piles utilisées","choice",None,None,None,"BatterySizes"),
 "dpi": ("Sensor resolution","Sensorauflösung","Résolution du capteur","number",None,"dpi",None,None),
 "button-count": ("Buttons","Tasten","Boutons","number","C62",None,None,None),
 "layout": ("Layout","Tastenbelegung","Disposition","choice",None,None,None,"KeyboardLayouts"),
 "numeric-keypad": ("Numeric keypad","Ziffernblock","Pavé numérique","yesno",None,None,None,None),
 "active-area": ("Active area","Aktive Fläche","Surface active","text",None,None,None,None),
 "pressure-levels": ("Pressure levels","Druckstufen","Niveaux de pression","number","C62",None,None,None),
 "express-keys": ("Express keys","Express-Tasten","Touches express","number","C62",None,None,None),
 "touch": ("Touch input","Touch-Eingabe","Saisie tactile","yesno",None,None,None,None),
 "frame-rate": ("Frame rate","Bildrate","Fréquence d’images","number",None,"fps",None,None),
 "microphone": ("Microphone","Mikrofon","Microphone","yesno",None,None,None,None),
 "noise-cancelling": ("Noise cancelling","Geräuschunterdrückung","Réduction de bruit","yesno",None,None,None,None),
 "port-count": ("Ports","Anschlüsse","Ports","number","C62",None,None,None),
 "pd-power": ("Power Delivery","Power Delivery","Power Delivery","number","WTT",None,None,None),
 "print-technology": ("Print technology","Drucktechnik","Technologie d’impression","choice",None,None,None,"PrintTechnologies"),
 "rated-current": ("Rated current","Bemessungsstrom","Courant assigné","number","AMP",None,None,None),
 "poles": ("Poles","Pole","Pôles","number","C62",None,None,None),
 "trip-curve": ("Tripping curve","Auslösecharakteristik","Courbe de déclenchement","choice",None,None,None,"TripCurves"),
 "breaking-capacity": ("Breaking capacity","Schaltvermögen","Pouvoir de coupure","text",None,None,None,None),
 "rcd-type": ("RCD type","FI-Typ","Type de différentiel","choice",None,None,None,"RcdTypes"),
 "sensitivity": ("Rated residual current","Bemessungsfehlerstrom","Sensibilité","number","4K",None,None,None),
 "mounting": ("Mounting","Montage","Pose","choice",None,None,None,"Mountings"),
 "conductor-count": ("Conductors","Adern","Conducteurs","number","C62",None,None,None),
 "wire-type": ("Cable type","Leitungstyp","Type de câble","text",None,None,None,None),
 "pipe-material": ("Material","Werkstoff","Matériau","choice",None,None,None,"PipeMaterials"),
 "pipe-size": ("Nominal size","Nennweite","Diamètre nominal","number",None,"DN",None,None),
 "thread": ("Thread","Gewinde","Filetage","text",None,None,None,None),
 "joint": ("Joint","Verbindung","Raccordement","choice",None,None,None,"PipeJoints"),
 "outer-diameter": ("Outer diameter","Außendurchmesser","Diamètre extérieur","number","MMT",None,None,None),
 "wall-thickness": ("Wall thickness","Wandstärke","Épaisseur de paroi","number","MMT",None,None,None),
 "max-pressure": ("Maximum pressure","Maximaler Druck","Pression maximale","number","BAR",None,None,None),
 "wood": ("Wood or board","Holz oder Platte","Bois ou panneau","choice",None,None,None,"WoodMaterials"),
 "thickness": ("Thickness","Dicke","Épaisseur","number","MMT",None,None,None),
 "section": ("Cross-section (W × H)","Querschnitt (B × H)","Section (l × h)","text",None,None,None,None),
}
CH = {
 "CurrentTypes": (("Current types","Stromarten","Types de courant"), [("ac","AC","Wechselstrom","Alternatif"),("dc","DC","Gleichstrom","Continu")]),
 "BatteryChemistries": (("Battery chemistries","Batteriechemien","Chimies de batterie"), [
   ("alkaline","Alkaline","Alkali-Mangan","Alcaline"),("zinc-carbon","Zinc-carbon","Zink-Kohle","Saline"),
   ("nimh","NiMH","NiMH","NiMH"),("nicd","NiCd","NiCd","NiCd"),("li-ion","Li-ion","Li-Ion","Li-ion"),("lipo","LiPo","LiPo","LiPo"),
   ("lifepo4","LiFePO4","LiFePO4","LiFePO4"),("lithium","Lithium (primary)","Lithium (nicht aufladbar)","Lithium (non rechargeable)"),
   ("silver-oxide","Silver oxide","Silberoxid","Oxyde d’argent"),("lead-acid","Lead-acid","Blei-Säure","Plomb-acide")]),
 "SpeedClasses": (("Memory card speed classes","Geschwindigkeitsklassen von Speicherkarten","Classes de vitesse des cartes mémoire"), [
   ("class-4","Class 4","Class 4","Classe 4"),("class-10","Class 10","Class 10","Classe 10"),("u1","UHS U1","UHS U1","UHS U1"),("u3","UHS U3","UHS U3","UHS U3"),
   ("v30","V30","V30","V30"),("v60","V60","V60","V60"),("a1","A1","A1","A1"),("a2","A2","A2","A2")]),
 "ContactForms": (("Relay contact forms","Relais-Kontaktformen","Formes de contact de relais"), [
   ("spst-no","1 normally open (SPST-NO)","1 Schließer (SPST-NO)","1 contact NO (SPST-NO)"),("spdt","1 changeover (SPDT)","1 Wechsler (SPDT)","1 inverseur (SPDT)"),
   ("dpdt","2 changeover (DPDT)","2 Wechsler (DPDT)","2 inverseurs (DPDT)")]),
 "WifiStandards": (("Wi-Fi standards","WLAN-Standards","Normes Wi-Fi"), [
   ("802-11g","802.11b/g (Wi-Fi 3)","802.11b/g (Wi-Fi 3)","802.11b/g (Wi-Fi 3)"),("802-11n","802.11n (Wi-Fi 4)","802.11n (Wi-Fi 4)","802.11n (Wi-Fi 4)"),
   ("802-11ac","802.11ac (Wi-Fi 5)","802.11ac (Wi-Fi 5)","802.11ac (Wi-Fi 5)"),("802-11ax","802.11ax (Wi-Fi 6)","802.11ax (Wi-Fi 6)","802.11ax (Wi-Fi 6)"),
   ("802-11ax-6e","802.11ax (Wi-Fi 6E)","802.11ax (Wi-Fi 6E)","802.11ax (Wi-Fi 6E)"),("802-11be","802.11be (Wi-Fi 7)","802.11be (Wi-Fi 7)","802.11be (Wi-Fi 7)")]),
 "WifiBands": (("Wi-Fi bands","WLAN-Frequenzbänder","Bandes Wi-Fi"), [
   ("2-4ghz","2.4 GHz","2,4 GHz","2,4 GHz"),("dual","2.4 and 5 GHz","2,4 und 5 GHz","2,4 et 5 GHz"),("tri","2.4, 5 and 6 GHz","2,4, 5 und 6 GHz","2,4, 5 et 6 GHz")]),
 "IpRatings": (("IP protection classes (IEC 60529)","IP-Schutzarten (IEC 60529)","Indices de protection IP (CEI 60529)"), [
   ("ip20","IP20","IP20","IP20"),("ipx4","IPX4","IPX4","IPX4"),("ip44","IP44","IP44","IP44"),("ip54","IP54","IP54","IP54"),("ip55","IP55","IP55","IP55"),
   ("ip65","IP65","IP65","IP65"),("ip66","IP66","IP66","IP66"),("ip67","IP67","IP67","IP67"),("ip68","IP68","IP68","IP68")]),
 "FanBearings": (("Fan bearings","Lüfterlager","Roulements de ventilateur"), [
   ("sleeve","Sleeve","Gleitlager","Palier lisse"),("ball","Ball","Kugellager","Roulement à billes"),
   ("fluid","Fluid dynamic / hydraulic","Fluid-dynamisch / hydraulisch","Fluide dynamique / hydraulique"),("magnetic","Magnetic","Magnetlager","Magnétique")]),
 "FilamentMaterials": (("Filament materials","Filamentmaterialien","Matériaux de filament"), [
   ("pla","PLA","PLA","PLA"),("petg","PETG","PETG","PETG"),("abs","ABS","ABS","ABS"),("asa","ASA","ASA","ASA"),("tpu","TPU","TPU","TPU"),("nylon","Nylon (PA)","Nylon (PA)","Nylon (PA)")]),
 "PeripheralConnections": (("Peripheral connections","Verbindungen von Peripheriegeräten","Connexions des périphériques"), [
   ("usb","Wired (USB)","Kabel (USB)","Filaire (USB)"),("receiver","2.4 GHz receiver","2,4-GHz-Empfänger","Récepteur 2,4 GHz"),
   ("bluetooth","Bluetooth","Bluetooth","Bluetooth"),("wired-wireless","Wired and wireless","Kabel und kabellos","Filaire et sans fil")]),
 "KeyboardLayouts": (("Keyboard layouts","Tastaturbelegungen","Dispositions de clavier"), [
   ("de-qwertz","German (QWERTZ)","Deutsch (QWERTZ)","Allemand (QWERTZ)"),("ch-qwertz","Swiss (QWERTZ)","Schweiz (QWERTZ)","Suisse (QWERTZ)"),
   ("fr-azerty","French (AZERTY)","Französisch (AZERTY)","Français (AZERTY)"),("be-azerty","Belgian (AZERTY)","Belgisch (AZERTY)","Belge (AZERTY)"),
   ("us-qwerty","US (QWERTY)","US (QWERTY)","États-Unis (QWERTY)"),("uk-qwerty","UK (QWERTY)","UK (QWERTY)","Royaume-Uni (QWERTY)")]),
 "TripCurves": (("Tripping curves","Auslösecharakteristiken","Courbes de déclenchement"), [
   ("b","B","B","B"),("c","C","C","C"),("d","D","D","D")]),
 "RcdTypes": (("RCD types (IEC 61008)","FI-Typen (IEC 61008)","Types de différentiels (CEI 61008)"), [
   ("ac","AC","AC","AC"),("a","A","A","A"),("f","F","F","F"),("b","B","B","B")]),
 "Mountings": (("Mountings","Montagearten","Types de pose"), [
   ("flush","Flush","Unterputz","Encastré"),("surface","Surface","Aufputz","En saillie"),("din-rail","DIN rail","Hutschiene","Rail DIN")]),
 "PipeMaterials": (("Pipe and fitting materials","Rohr- und Fittingwerkstoffe","Matériaux de tubes et raccords"), [
   ("copper","Copper","Kupfer","Cuivre"),("brass","Brass","Messing","Laiton"),("stainless","Stainless steel","Edelstahl","Inox"),
   ("galvanised","Galvanised steel","Verzinkter Stahl","Acier galvanisé"),("pvc","PVC","PVC","PVC"),("pe","PE","PE","PE"),
   ("pex","PEX","PEX","PER (PEX)"),("multilayer","Multilayer","Mehrschichtverbund","Multicouche"),("pp","PP","PP","PP")]),
 "PipeJoints": (("Pipe joints","Rohrverbindungen","Raccordements"), [
   ("thread","Threaded","Gewinde","Fileté"),("press","Press","Press","À sertir"),("compression","Compression","Klemmring","À compression"),
   ("solder","Soldered","Gelötet","À souder"),("push-fit","Push-fit","Steck","Instantané"),("glue","Glued","Geklebt","À coller")]),
 "WoodMaterials": (("Woods and boards","Hölzer und Platten","Bois et panneaux"), [
   ("spruce","Spruce","Fichte","Épicéa"),("pine","Pine","Kiefer","Pin"),("larch","Larch","Lärche","Mélèze"),("douglas","Douglas fir","Douglasie","Douglas"),
   ("oak","Oak","Eiche","Chêne"),("beech","Beech","Buche","Hêtre"),("birch","Birch","Birke","Bouleau"),("poplar","Poplar","Pappel","Peuplier"),
   ("plywood","Plywood","Sperrholz","Contreplaqué"),("mdf","MDF","MDF","MDF"),("osb","OSB","OSB","OSB"),("chipboard","Chipboard","Spanplatte","Aggloméré")]),
 "PrintTechnologies": (("Print technologies","Drucktechniken","Technologies d’impression"), [
   ("inkjet","Inkjet","Tintenstrahl","Jet d’encre"),("laser","Laser","Laser","Laser"),("thermal","Thermal","Thermo","Thermique")]),
}
T = [  # (template name, category IRI or None for every article, asks)
 ("General", None, ["length","width","height","weight","operating-temperature"]),
 ("PowerSupplies","CategoryPowerSupplies",["input-voltage","output-voltage","output-current","output-power","current-type","efficiency"]),
 ("PowerConverters","CategoryPowerConverters",["input-voltage","output-voltage","output-current","efficiency"]),
 ("PowerBatteries","CategoryPowerBatteries",["cell-size","chemistry","nominal-voltage","capacity","discharge-current","rechargeable"]),
 ("ControllersStorage","CategoryControllersStorage",["storage-capacity","interface","read-speed","write-speed","speed-class"]),
 ("ControllersMcu","CategoryControllersMcu",["core","clock","ram","flash","input-voltage","logic-level","gpio-count","radio"]),
 ("ControllersSbc","CategoryControllersSbc",["core","clock","ram","flash","input-voltage","logic-level","gpio-count","radio"]),
 ("Sensors","CategorySensors",["measured-quantity","measuring-range","accuracy","input-voltage","interface"]),
 ("ActuatorsMotors","CategoryActuatorsMotors",["input-voltage","input-current","speed","torque"]),
 ("ActuatorsServos","CategoryActuatorsServos",["input-voltage","torque","servo-speed","rotation-angle"]),
 ("ActuatorsRelays","CategoryActuatorsRelays",["coil-voltage","contact-rating","contact-form"]),
 ("MediaLights","CategoryMediaLights",["luminous-flux","colour-temperature","input-power","input-voltage","lamp-base"]),
 ("MediaDisplays","CategoryMediaDisplays",["diagonal","resolution","driver","interface","input-voltage"]),
 ("ComponentsPassives","CategoryComponentsPassives",["value","tolerance","rating","package"]),
 ("CablesCables","CategoryCablesCables",["cable-length","cross-section"]),
 ("ConsumablesFilament","CategoryConsumablesFilament",["material","filament-diameter"]),
 ("ActuatorsSwitches","CategoryActuatorsSwitches",["switch-channels","input-voltage","contact-rating","max-load","radio","power-metering"]),
 ("ActuatorsFans","CategoryActuatorsFans",["current-type","input-voltage","input-current","input-power","fan-size","airflow","speed","noise","ip-rating","bearing","pwm"]),
 ("CommunicationNetworking","CategoryCommunicationNetworking",["interface","wifi-standard","wifi-bands","link-speed","ethernet-ports","chipset","linux-driver"]),
 ("Peripherals","CategoryPeripherals",["connection","interface","usb-id","battery-holder","linux-driver"]),
 ("PeripheralsMice","CategoryPeripheralsMice",["dpi","button-count"]),
 ("PeripheralsKeyboards","CategoryPeripheralsKeyboards",["layout","numeric-keypad"]),
 ("PeripheralsPenTablets","CategoryPeripheralsPenTablets",["active-area","pressure-levels","express-keys","touch"]),
 ("PeripheralsWebcams","CategoryPeripheralsWebcams",["resolution","frame-rate","microphone"]),
 ("PeripheralsHeadsets","CategoryPeripheralsHeadsets",["microphone","noise-cancelling"]),
 ("PeripheralsHubsDocks","CategoryPeripheralsHubsDocks",["port-count","pd-power","ethernet-ports"]),
 ("PeripheralsPrinters","CategoryPeripheralsPrinters",["print-technology","resolution"]),
 ("Installation","CategoryInstallation",["rated-current","poles","mounting","ip-rating"]),
 ("InstallationProtection","CategoryInstallationProtection",["trip-curve","breaking-capacity","rcd-type","sensitivity"]),
 ("InstallationWire","CategoryInstallationWire",["wire-type","conductor-count","cross-section","cable-length"]),
 ("Plumbing","CategoryPlumbing",["pipe-material","pipe-size","thread","joint","max-pressure"]),
 ("PlumbingPipes","CategoryPlumbingPipes",["outer-diameter","wall-thickness"]),
 ("Woodwork","CategoryWoodwork",["wood"]),
 ("WoodworkPanels","CategoryWoodworkPanels",["thickness"]),
 ("WoodworkTimber","CategoryWoodworkTimber",["section"]),
 ("WoodworkHardware","CategoryWoodworkHardware",["thread"]),
]
q = lambda s: '"' + s.replace('"','\\"') + '"'
o = ["""# The datasheet templates of Maker-5 (ADR-0031 in maker-5-shared).
#
# A characteristic is what a datasheet value means: its name in three
# languages, its UN/CEFACT unit, the kind of value, and where Brick says the
# same thing, skos:exactMatch (or closeMatch) the Brick EntityProperty. A
# template names the characteristics a category asks for, in order; an
# article's form is the general template, then its top category's, then its
# subcategory's. A datasheet value carries its characteristic as
# schema:propertyID. Values with no characteristic stay as they are.

@prefix m5: <https://maker-5.cloud/ontology#> .
@prefix brick: <https://brickschema.org/schema/Brick#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

m5:Characteristic a owl:Class ;
    rdfs:subClassOf skos:Concept ;
    rdfs:label "Characteristic"@en , "Merkmal"@de , "Caractéristique"@fr ;
    rdfs:comment "What a datasheet value means, the same for every article that has it."@en .

m5:Characteristics a skos:ConceptScheme ;
    skos:prefLabel "Datasheet characteristics"@en , "Datenblattmerkmale"@de , "Caractéristiques de fiche technique"@fr .

m5:unitCode a owl:DatatypeProperty ; rdfs:domain m5:Characteristic ; rdfs:range xsd:string ;
    rdfs:label "unit code"@en , "Einheitencode"@de , "code d'unité"@fr ;
    rdfs:comment "The UN/CEFACT Recommendation 20 code of its unit, as a value's schema:unitCode carries it."@en .
m5:unitText a owl:DatatypeProperty ; rdfs:domain m5:Characteristic ; rdfs:range xsd:string ;
    rdfs:label "unit text"@en , "Einheitentext"@de , "texte d'unité"@fr ;
    rdfs:comment "A unit as written, where UN/CEFACT has no code for it (MB/s)."@en .
m5:valueKind a owl:DatatypeProperty ; rdfs:domain m5:Characteristic ; rdfs:range xsd:string ;
    rdfs:label "kind of value"@en , "Art des Werts"@de , "type de valeur"@fr ;
    rdfs:comment "number, range (a min–max or one value), text, choice or yesno."@en .
m5:choicesFrom a owl:ObjectProperty ; rdfs:domain m5:Characteristic ;
    rdfs:label "choices from"@en , "Auswahl aus"@de , "choix parmi"@fr ;
    rdfs:comment "A concept scheme whose concepts are the choices, or a concept whose narrower concepts are."@en .

m5:SheetTemplate a owl:Class ;
    rdfs:label "Datasheet template"@en , "Datenblattvorlage"@de , "Modèle de fiche technique"@fr ;
    rdfs:comment "The characteristics a category's datasheet asks for. One with no m5:forCategory is every article's."@en .
m5:forCategory a owl:ObjectProperty , owl:FunctionalProperty ; rdfs:domain m5:SheetTemplate ; rdfs:range skos:Concept ;
    rdfs:label "for category"@en , "für Kategorie"@de , "pour la catégorie"@fr .
m5:asks a owl:ObjectProperty , owl:FunctionalProperty ; rdfs:domain m5:SheetTemplate ; rdfs:range rdf:List ;
    rdfs:label "asks"@en , "fragt"@de , "demande"@fr ;
    rdfs:comment "Its characteristics, in the order the form shows them."@en .
""".replace("rdfs:range rdf:List","rdfs:range <http://www.w3.org/1999/02/22-rdf-syntax-ns#List>"),
 "# ---- Characteristics -----------------------------------------------------\n"]
for code,(en,de,fr,kind,uc,ut,match,cf) in C.items():
    lines=[f"m5:Char-{code} a m5:Characteristic ; skos:inScheme m5:Characteristics ;",
           f"    skos:notation {q(code)} ;",
           f"    skos:prefLabel {q(en)}@en , {q(de)}@de , {q(fr)}@fr ;",
           f"    m5:valueKind {q(kind)}"]
    if uc: lines[-1]+=" ;"; lines.append(f"    m5:unitCode {q(uc)}")
    if ut: lines[-1]+=" ;"; lines.append(f"    m5:unitText {q(ut)}")
    if cf: lines[-1]+=" ;"; lines.append(f"    m5:choicesFrom m5:{cf}")
    if match: lines[-1]+=" ;"; lines.append(f"    skos:{match[0]}Match brick:{match[1]}")
    o.append("\n".join(lines)+" .\n")
o.append("# ---- Choices -------------------------------------------------------------\n")
for scheme,((en,de,fr),items) in CH.items():
    o.append(f"m5:{scheme} a skos:ConceptScheme ;\n    skos:prefLabel {q(en)}@en , {q(de)}@de , {q(fr)}@fr .\n")
    for code,e,d,f in items:
        o.append(f"m5:{scheme}-{code} a skos:Concept ; skos:inScheme m5:{scheme} ; skos:topConceptOf m5:{scheme} ;\n    skos:notation {q(code)} ;\n    skos:prefLabel {q(e)}@en , {q(d)}@de , {q(f)}@fr .\n")
o.append("""m5:BatterySizes a skos:Collection ;
    skos:prefLabel "Battery sizes"@en , "Batteriegrößen"@de , "Formats de piles"@fr ;
    rdfs:comment "The cell sizes of the battery connectors (m5:Connector-battery), without the leads of packs."@en ;
    skos:member """ + " , ".join("m5:Connector-"+c for c in ["aa","aaa","c","d","9v","4-5v","18650","21700","26650","14500","16340","cr2032","cr2025","cr2016","cr2450","cr1220","lr44"]) + """ .
""")
o.append("# ---- Templates -----------------------------------------------------------\n")
for name,cat,asks in T:
    lst=" ".join(f"m5:Char-{a}" for a in asks)
    for a in asks: assert a in C, a
    o.append(f"m5:Sheet{name} a m5:SheetTemplate ;" + (f"\n    m5:forCategory m5:{cat} ;" if cat else "") + f"\n    m5:asks ( {lst} ) .\n")
open(sys.argv[1],"w").write("\n".join(o))
