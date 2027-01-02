import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
for (const script of ["render-matchday-graphics.mjs", "render-match-records.mjs", "sync-player-season-stats.mjs", "generate-player-pages.mjs", "sync-club-totals.mjs"]) {
  execFileSync(process.execPath, [path.join(ROOT, "scripts", script), ...(check ? ["--check"] : [])],
    { cwd: ROOT, stdio: "inherit" });
}
// A corrected report must invalidate cached data even when its date stays the same.
const assets = ["players-data.js", "historical-stats.js", "match-center-data.js"];
const versions = new Map(await Promise.all(assets.map(async asset => [
  asset, createHash("sha256").update(await readFile(path.join(ROOT, asset))).digest("hex").slice(0, 16)
])));
const changed = [];
for (const file of ["index.html", "soupiska.html", "historie.html"]) {
  const original = await readFile(path.join(ROOT, file), "utf8");
  let next = original;
  for (const [asset, version] of versions) {
    const escaped = asset.replaceAll(".", "\\.");
    next = next.replace(new RegExp('(src=")' + escaped + '(?:\\?[^"]*)?(")', "g"),
      '$1' + asset + '?v=season-' + version + '$2');
  }
  if (next !== original) {
    changed.push(file);
    if (!check) await writeFile(path.join(ROOT, file), next, "utf8");
  }
}
if (check && changed.length) throw new Error("Zastaralé verze dat ve stránkách: " + changed.join(", "));
console.log(check ? "Zápisy, výsledkové grafiky, hráčské statistiky, profily, klubové žebříčky a úvodní klubová čísla jsou aktuální."
  : "Obnoveny zápisy, výsledkové grafiky, hráčské statistiky, profily, klubové žebříčky a úvodní klubová čísla.");
