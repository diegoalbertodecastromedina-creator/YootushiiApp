import { cp, mkdir, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, "www");
await mkdir(out, { recursive: true });
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (entry.isFile() && (/\\.(html|js|svg|webmanifest)$/.test(entry.name) || entry.name === "logo.svg")) {
    await cp(join(root, entry.name), join(out, entry.name));
  }
}
for (const dir of ["assets", "legacy-extraction", "locales"]) {
  if (existsSync(join(root, dir))) await cp(join(root, dir), join(out, dir), { recursive: true });
}
console.log("Web assets copied to www/");
