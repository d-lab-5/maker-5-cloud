/**
 * What the maker5 MCP server offers claude.ai (ADR-0025 in maker-5-shared):
 * its tools, by group, shown on the connector card in Settings.
 *
 * Kept by hand, and held to the server: backend/amplify/functions/mcp/
 * scope.test.ts fails when a tool is added to or removed from TOOLS and not
 * here, or the other way round.
 */
export interface ScopeTool {
  name: string;
  what: string;
  /** Adds something that waits for a person: an expected line, a proposed article, a shop's number. */
  writes?: boolean;
}

export const MCP_SCOPE: { group: string; tools: ScopeTool[] }[] = [
  { group: "Start", tools: [
    { name: "hello", what: "Greets you (\"maker5 hello\")" },
    { name: "setup", what: "Walks through the skill and Gmail (\"maker5 setup\")" },
    { name: "organisations", what: "The organisations whose stock you read" },
  ] },
  { group: "Read", tools: [
    { name: "catalogue", what: "The categories" },
    { name: "stock", what: "Articles, with on hand, reserved and free" },
    { name: "article", what: "One article: units, codes, history" },
    { name: "boxes", what: "Boxes, cabinets and drawers" },
    { name: "resolve_code", what: "What a label or barcode points at" },
    { name: "orders", what: "Order lines expected" },
    { name: "check_order", what: "An order mail's lines against the stock, writing nothing" },
    { name: "whats_this", what: "What waits in the intake to be identified" },
    { name: "look_at_item", what: "An intake item with its photos" },
    { name: "connectors", what: "The connectors, to pick from by name in any language" },
    { name: "datasheet_template", what: "The fields a category's datasheet asks for" },
  ] },
  { group: "Add, for you to confirm on the site", tools: [
    { name: "add_order", what: "An order's lines, as expected until you check them in", writes: true },
    { name: "link_shop_number", what: "A shop's number on a part we have", writes: true },
    { name: "propose_articles", what: "New articles, until an admin accepts them", writes: true },
    { name: "propose_datasheet", what: "An article's datasheet, until an admin accepts it", writes: true },
    { name: "identify_item", what: "What an intake item is, until an admin checks it in", writes: true },
    { name: "set_connectors", what: "An article's connectors (admins, with two-step sign-in)", writes: true },
    { name: "link_units", what: "That one thing powers, connects or serves another", writes: true },
  ] },
  { group: "Your labels", tools: [
    { name: "label_folders", what: "Your label folders and the labels in them" },
    { name: "label_symbols", what: "The NF C 15-100 and scene symbols a label can show" },
    { name: "make_label", what: "A new label in one of your folders", writes: true },
    { name: "queue_labels", what: "Your labels into your print queue; you print it", writes: true },
  ] },
];
