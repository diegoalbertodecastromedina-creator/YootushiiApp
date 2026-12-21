import { cp, mkdir, readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const out = join(root, "www");
await mkdir(out, { recursive: true });
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (entry.isFile() && (/\.(html|js|svg|webmanifest)$/.test(entry.name) || entry.name === "logo.svg")) {
    await cp(join(root, entry.name), join(out, entry.name));
  }
}
for (const dir of ["assets", "legacy-extraction", "locales", "data"]) {
  if (existsSync(join(root, dir))) await cp(join(root, dir), join(out, dir), { recursive: true });
}
const dictionaryPath = join(out, "data", "diccionario-wayuunaiki.json");
const dictionary = JSON.parse(await readFile(dictionaryPath, "utf8"));
if (!Array.isArray(dictionary.expresiones) || dictionary.expresiones.length === 0 ||
    dictionary.total !== dictionary.expresiones.length) {
  throw new Error("El catálogo Wayuunaiki no se copió correctamente o su total no coincide.");
}
console.log("Wayuunaiki dictionary packaged:", dictionary.expresiones.length, "entries");
execFileSync("npx", ["esbuild", "native-contacts-entry.js", "--bundle", "--format=iife", "--outfile=www/native-contacts.js"], { stdio: "inherit" });
execFileSync("npx", ["esbuild", "native-push-entry.js", "--bundle", "--format=iife", "--outfile=www/native-push.js"], { stdio: "inherit" });
console.log("Web assets and native bridge copied to www/");
