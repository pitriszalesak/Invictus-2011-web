import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");
const read = file => fs.readFile(path.join(ROOT, file), "utf8");
const records = JSON.parse(await read("data/match-records-2026-27.json"));
const scope = { window: {} };
vm.runInNewContext(await read("season-archive-data.js"), scope);
const archive = scope.window.SEASON_ARCHIVE_DATA;
const foundedYear = 2011;
const seasonStart = Number(records.season.split("/")[0]);
if (!Number.isInteger(seasonStart) || seasonStart < foundedYear) throw new Error("Neplatná sezona.");
const historical = [], seen = new Set();
for (const season of archive.seasons) {
  // The current season is supplied only by match reports, never by both sources.
  if (Number(season.season.split("/")[0]) >= seasonStart) continue;
  for (const competition of season.competitions) {
    const match = competition.record.match(/(\d+) Z[\s\S]*?(\d+):(\d+)/);
    if (!match) continue; // Missing older records are not estimated.
    const key = season.season + ":" + competition.key;
    if (seen.has(key)) throw new Error("Duplicitní historická bilance: " + key);
    seen.add(key);
    historical.push({ season: season.season, competition: competition.key,
      matches: Number(match[1]), goalsFor: Number(match[2]) });
  }
}
let currentGoals = 0;
const ids = new Set();
for (const match of records.matches) {
  if (!match.id || ids.has(match.id)) throw new Error("Duplicitní nebo chybějící ID utkání.");
  ids.add(match.id);
  if ([match.home.id, match.away.id].filter(id => id === "invictus-2011").length !== 1) throw new Error(match.id);
  const own = match.home.id === "invictus-2011" ? "home" : "away";
  if (!Number.isInteger(match.score[own]) || match.score[own] < 0) throw new Error(match.id);
  currentGoals += match.score[own];
}
const historicalMatches = historical.reduce((n, r) => n + r.matches, 0);
const historicalGoals = historical.reduce((n, r) => n + r.goalsFor, 0);
const totals = {
  foundedYear, yearsTogether: seasonStart - foundedYear, season: records.season,
  historicalMatches, historicalGoals, currentMatches: records.matches.length,
  currentGoals, matches: historicalMatches + records.matches.length,
  goals: historicalGoals + currentGoals, updatedAt: records.updatedAt,
  source: "season-archive-data.js + data/match-records-2026-27.json",
  historicalCoverage: historical
};
const html = await read("index.html");
const section = `<section class="stats-strip" data-view="home" aria-label="Klub v číslech">
      <div><strong data-club-founded>${totals.foundedYear}</strong><span>rok založení</span></div>
      <div><strong data-club-years title="Počet let od založení pro sezonu ${totals.season}">${totals.yearsTogether}</strong><span>let společné cesty</span></div>
      <div class="annotated-stat"><strong data-club-matches>${totals.matches}</strong><span>soutěžních zápasů</span><small>Včetně ${totals.currentMatches} utkání sezony ${totals.season}. Další starší zápasy se v dostupných archivech nepodařilo dohledat.</small></div>
      <div class="annotated-stat"><strong data-club-goals>${totals.goals}</strong><span>vstřelených gólů</span><small>Součet z dohledaného archivu a sezony ${totals.season}; starší archivní údaje nejsou kompletní.</small></div>
    </section>`;
const region = /<section class="stats-strip"[^>]*>[\s\S]*?<\/section>/;
if (!region.test(html)) throw new Error("Chybí úvodní klubová čísla.");
const outputs = new Map([
  ["index.html", html.replace(region, section)],
  ["data/club-totals.json", JSON.stringify(totals, null, 2) + "\n"]
]);
const changed = [];
for (const [file, value] of outputs) {
  if (await read(file).catch(() => "") === value) continue;
  changed.push(file);
  if (!CHECK) await fs.writeFile(path.join(ROOT, file), value, "utf8");
}
if (CHECK && changed.length) throw new Error("Zastaralé klubové součty: " + changed.join(", "));
console.log((CHECK ? "Ověřeno" : "Přepočteno") + ": " + totals.matches + " soutěžních zápasů, " + totals.goals + " vstřelených gólů.");
