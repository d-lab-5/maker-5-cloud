/**
 * Connectors (ADR-0029 in maker-5-shared), from the ontology's m5:Connectors
 * (connectors.generated.ts, written by backend/scripts/sync-ontology.mjs):
 * groups, then the connectors in each, named in en/de/fr with the words
 * people search by. The backend's materials-shared/connectors.ts checks an
 * article's codes against the same list.
 */
import { CONNECTOR_LIST, type Connector } from "./connectors.generated.js";

export { CONNECTOR_LIST };
export type { Connector };

export const connectorGroups = (): Connector[] => CONNECTOR_LIST.filter((c) => !c.group);
export const connectorsIn = (group: string): Connector[] => CONNECTOR_LIST.filter((c) => c.group === group);
export const connectorName = (code: string, lang = "en"): string => {
  const c = CONNECTOR_LIST.find((x) => x.code === code);
  return c ? c.label[lang] ?? c.label.en ?? code : code;
};
/** Every word typed is in its names (any language), its code, its aliases or its group's name. */
export function matchesConnector(c: Connector, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const g = c.group ? CONNECTOR_LIST.find((x) => x.code === c.group) : undefined;
  const text = [c.code, ...Object.values(c.label), c.words ?? "", ...(g ? Object.values(g.label) : [])].join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}
