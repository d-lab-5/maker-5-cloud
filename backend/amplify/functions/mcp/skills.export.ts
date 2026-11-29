/**
 * Writes skills.generated.ts, the claude.ai skills the MCP server can hand
 * over as files, from skills/ at the repository's root. Run with
 * `npm run contract`; a test fails until it is.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { renderSkills } from "./skillFiles";

const here = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const root = here("../../../../skills/");
const files = readdirSync(root)
  .filter((name) => /^[a-z0-9-]+$/.test(name) && existsSync(`${root}${name}/SKILL.md`))
  .map((name) => ({ name, path: `${name}/SKILL.md`, content: readFileSync(`${root}${name}/SKILL.md`, "utf8") }));
writeFileSync(here("./skills.generated.ts"), renderSkills(files));
console.log(`wrote skills.generated.ts (${files.length} skills)`);
