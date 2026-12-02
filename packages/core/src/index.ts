/**
 * The package's only entry point.
 *
 * packages/site imports from "@dlab5/maker-5-core", never from a deep path into
 * dist/. Keeping one barrel means the internal file layout can change without
 * touching the site, and it is the list to read to see what this package is.
 */
export {
  mintId,
  isMintedId,
  mintTenantId,
  mintSpaceId,
  TENANT_ID_PREFIX,
  SPACE_ID_PREFIX,
} from "./identity.js";

export {
  ADMIN_GROUP,
  SPACE_ID,
  TENANT_ID,
  isMember,
  objectKeyForSpace,
  spacesOf,
  tenantCode,
  tenantsOf,
} from "./types.js";
export type { DeviceCodeInfo, EdgeSummary, Space, Tenant } from "./types.js";

export { assertSpace, isSpace, spaceProblems } from "./validate.js";

export {
  CATEGORY_CODES,
  CATEGORY_LIST,
  LEGACY_CATEGORIES,
  catalogue,
  categoryName,
  categoryOf,
  inCategory,
  inLab,
  labOf,
  LABS,
  subCategories,
  topCategories,
} from "./categories.js";
export type { Category, Lab } from "./categories.js";

export { CONNECTOR_LIST, connectorGroups, connectorName, connectorsIn, matchesConnector } from "./connectors.js";
export type { Connector } from "./connectors.js";

export { CHARACTERISTICS, SHEET_TEMPLATES, characteristicByIri, templateFor } from "./sheetTemplates.js";
export type { Characteristic, SheetTemplate } from "./sheetTemplates.js";
