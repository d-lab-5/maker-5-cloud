// Maker-5's profile of the shared inventory (@dlab5/inventory, ADR-0030 in
// maker-5-shared): its label host and families, DigitalHome.Cloud's labels
// as foreign, its categories, connectors and datasheet templates from the ontology, its
// workspaces, and its SHACL check. Every file here imports it first, so the
// module is configured before a function uses it.
import { configure } from "@dlab5/inventory/profile";
import { CATEGORY_LIST } from "./categories.generated";
import { CONNECTOR_LIST } from "./connectors.generated";
import { CHARACTERISTICS, SHEET_TEMPLATES } from "./sheetTemplates.generated";
import { getSpace, spacesOfTenant } from "../shared/spaces";
import { activeAt, edgeSeen } from "../graph-shared/activity";
import { validateAbox } from "../graph-shared/validate";

export const MAKER5 = configure({
  labelHost: "MAKER5.CLOUD",
  ownUrl: /^https?:\/\/(?:[a-z0-9-]+\.)*(?:maker5\.cloud|maker-5\.cloud|amplifyapp\.com)\/t\/([0-9a-z]{6})\/?$/i,
  // DigitalHome.Cloud's labels: a device to import from there (ADR-0030); Maker-5 prints DHC on its own dhc family too
  foreign: [{ system: "dhc", url: /^https?:\/\/(?:[a-z0-9-]+\.)*digitalhome\.cloud\/t\/([0-9a-z]{6})\/?$/i }],
  families: [{ code: "m5", mark: "M5" }, { code: "dhc", mark: "DHC" }],
  categories: CATEGORY_LIST.map((c) => ({ code: c.code, top: c.top, label: c.label as Record<string, string> })),
  legacyCategories: {
    compute: "controllers/sbc", storage: "controllers/storage", electronic: "components", mechanical: "mechanical",
    cable: "cables", consumable: "consumables", tool: "tools", other: "other",
  },
  rooms: false,
  connectors: CONNECTOR_LIST as never,
  // datasheet templates (ADR-0031): what each category's datasheet asks for
  characteristics: CHARACTERISTICS,
  sheetTemplates: SHEET_TEMPLATES,
  spaces: {
    get: getSpace,
    ofTenant: spacesOfTenant,
    seen: async (t) => Object.fromEntries(Object.entries(await edgeSeen(t)).filter(([, v]) => v)) as Record<string, string>,
    active: (at, now) => activeAt(at, now),
  },
  validateSheet: validateAbox,
});
