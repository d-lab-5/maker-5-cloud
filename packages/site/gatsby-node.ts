import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32 } from "node:zlib";
import type { GatsbyNode } from "gatsby";

/**
 * `node:` builtins are left as runtime requires, for the SSR bundle only.
 *
 * The HTML renderer runs in Node, so bundling them is neither necessary nor
 * possible — webpack fails outright with "Reading from node:sqlite is not
 * handled by plugins". They reach the module graph through a transitive
 * dependency of aws-amplify that guards its use at runtime, which webpack
 * cannot see.
 */
export const onCreateWebpackConfig: GatsbyNode["onCreateWebpackConfig"] = ({
  stage,
  actions,
}) => {
  if (stage !== "build-html" && stage !== "develop-html") return;

  actions.setWebpackConfig({
    externals: [
      (
        { request }: { request?: string },
        callback: (err?: unknown, result?: string) => void
      ) =>
        request?.startsWith("node:")
          ? callback(undefined, `commonjs ${request}`)
          : callback(),
    ],
  });
};

/**
 * Space routes are client-only.
 *
 * A space's content is authenticated per-Cognito-group data living in S3,
 * so there is nothing to statically render and no build-time list of ids to
 * render it from. `matchPath` lets Gatsby serve /w/<id>/... from a single
 * page component that reads the id at runtime.
 *
 * This has a consequence OUTSIDE this repository: no file exists at
 * /w/<id>/, so Amplify Hosting needs an explicit 200 rewrite ahead of its
 * catch-all. See constraint 11 in the dlab5-cloud-template skill. Adding another client-only route
 * here means adding another hosting rule there.
 */
export const onCreatePage: GatsbyNode["onCreatePage"] = async ({
  page,
  actions,
}) => {
  if (page.path === "/w/") {
    actions.deletePage(page);
    actions.createPage({ ...page, matchPath: "/w/*" });
  }
  // A code's card (ADR-0009 in maker-5-shared): labels print /T/<code> in
  // capitals (the QR's alphanumeric mode), tags carry /t/<code>. Two hosting
  // rewrites to /t/index.html (200) go with these; without them the 404
  // page sends /t/<code> and /T/<code> to /t/?c=<code>.
  if (page.path === "/t/") {
    actions.deletePage(page);
    actions.createPage({ ...page, matchPath: "/t/*" });
    actions.createPage({ ...page, path: "/T/", matchPath: "/T/*" });
  }
};

export const onPreBootstrap: GatsbyNode["onPreBootstrap"] = ({ reporter }) => {
  writeSkills(reporter);
};

/**
 * The claude.ai skills, zipped for upload (ADR-0025 in maker-5-shared): `skills/<name>/` in
 * the repository becomes `/skills/<name>.zip`, the folder with its SKILL.md,
 * which is what claude.ai takes. Built, never kept, like the catalogue: the
 * repository's folder is the one source.
 *
 * A stored (uncompressed) zip, written here: a few kilobytes of text do not
 * need a dependency.
 */
function writeSkills(reporter: { warn: (m: string) => void }) {
  const from = join(__dirname, "..", "..", "skills");
  const to = join(__dirname, "static", "skills");
  try {
    if (!existsSync(from)) return;
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from)) {
      if (!/^[a-z0-9-]+$/.test(name)) continue;
      const dir = join(from, name);
      const files = readdirSync(dir).filter((f) => /^[A-Za-z0-9._-]+$/.test(f) && f.endsWith(".md"));
      if (!files.includes("SKILL.md")) continue;
      writeFileSync(
        join(to, `${name}.zip`),
        storedZip(files.map((f) => ({ path: `${name}/${f}`, data: readFileSync(join(dir, f)) })))
      );
    }
  } catch (err) {
    reporter.warn(`Could not pack the claude.ai skills: ${(err as Error).message}`);
  }
}

/** A zip of the files as they are (method 0), with a fixed date so a build is repeatable. */
function storedZip(files: { path: string; data: Buffer }[]): Buffer {
  const DOS_TIME = 0;
  const DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1;
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.path, "utf8");
    const sum = crc32(f.data) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(sum, 14);
    local.writeUInt32LE(f.data.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(sum, 16);
    central.writeUInt32LE(f.data.length, 20);
    central.writeUInt32LE(f.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, f.data);
    centrals.push(central, name);
    offset += local.length + name.length + f.data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

