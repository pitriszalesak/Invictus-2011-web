import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");
const METRICS = ["matches", "goals", "yellow", "red"];
const read = (file) => fs.readFile(path.join(ROOT, file), "utf8");
const records = JSON.parse(await read("data/match-records-2026-27.json"));
const baseline = JSON.parse(await read("data/club-rankings-baseline.json"));
if (records.season !== baseline.currentSeason) throw new Error("Nejprve aktualizujte historický podklad pro nový ročník.");
const originalPlayersSource = await read("players-data.js");
const scope = { window: {} };
vm.runInNewContext(originalPlayersSource, scope);
const players = JSON.parse(JSON.stringify(scope.window.playersData));
const historicalUpdatedAt = scope.window.playersHistoricalDataUpdatedAt || scope.window.playersDataUpdatedAt;
const matches = [...records.matches].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
if (!matches.length || new Set(matches.map(m => m.id)).size !== matches.length) throw new Error("Neplatné zápisy.");
const totalsByName = new Map();
const empty = () => ({ matches: 0, goals: 0, yellow: 0, red: 0 });
let teamGoals = 0;
for (const match of matches) {
  if ([match.home.id, match.away.id].filter(id => id === "invictus-2011").length !== 1) throw new Error(match.id);
  const ownSide = match.home.id === "invictus-2011" ? "home" : "away";
  const roster = match[ownSide + "Players"];
  if (new Set(roster.map(p => p.name)).size !== roster.length) throw new Error("Duplicitní start v zápisu " + match.id);
  if (roster.reduce((n, p) => n + p.goals, 0) !== match.score[ownSide]) throw new Error("Nesouhlasí branky " + match.id);
  teamGoals += match.score[ownSide];
  for (const p of roster) {
    for (const key of ["goals", "yellowCards", "redCards"]) if (!Number.isInteger(p[key]) || p[key] < 0) throw new Error(p.name);
    const total = totalsByName.get(p.name) || empty();
    total.matches++; total.goals += p.goals; total.yellow += p.yellowCards; total.red += p.redCards;
    totalsByName.set(p.name, total);
  }
}
const formatDate = (value) => new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Prague" }).format(new Date(value + "T12:00:00+01:00"));
const throughDate = matches.at(-1).start.slice(0, 10);
const current = {
  season: records.season,
  matchCount: matches.length,
  throughDate,
  throughLabel: formatDate(throughDate),
  updatedAt: records.updatedAt,
  updatedLabel: formatDate(records.updatedAt),
  sourceLabel: "Klubové zápisy o utkání"
};
const isClub = (row) => row.team === "Invictus 2011";
for (const player of players) {
  if (player.hidden) continue;
  const previous = player.breakdown || [];
  for (const row of previous) for (const key of METRICS) if (!Number.isInteger(row[key]) || row[key] < 0) throw new Error("Neúplný sezonní údaj: " + player.name);
  for (const key of METRICS) {
    if (Number.isInteger(player[key]) && player[key] !== previous.reduce((n, row) => n + row[key], 0)) throw new Error("Je třeba ověřit původní součet: " + player.name + " / " + key);
  }
  const olderRows = previous.filter(row => !(row.season === current.season && isClub(row)));
  const season = totalsByName.get(player.name) || empty();
  player.breakdown = olderRows.concat({
    season: current.season, team: "Invictus 2011", ...season,
    source: "club-match-records", current: true
  });
  for (const key of METRICS) player[key] = player.breakdown.reduce((n, row) => n + row[key], 0);
  player.seasons = [...new Set(player.breakdown.map(row => row.season))].join(", ");
  player.statsCoverage = olderRows.length ? "historical-and-current" : "current-season-only";
}
let nextPlayersSource = originalPlayersSource.replace(
  /window\.playersData = ([\s\S]*?);\s*window\.playersDataUpdatedAt/,
  (_, literal) => "window.playersData = " + JSON.stringify(players, null, 4) + ";\n\nwindow.playersDataUpdatedAt"
).replace(/window\.playersDataUpdatedAt = "[^"]*";/, 'window.playersDataUpdatedAt = "' + records.updatedAt + '";');
const metadata = "/* CURRENT_PLAYER_SEASON_BEGIN */\nwindow.playersCurrentSeason = " + JSON.stringify(current, null, 4) +
  ';\nwindow.playersHistoricalDataUpdatedAt = "' + historicalUpdatedAt + '";\n/* CURRENT_PLAYER_SEASON_END */';
if (nextPlayersSource.includes("/* CURRENT_PLAYER_SEASON_BEGIN */")) {
  nextPlayersSource = nextPlayersSource.replace(/\/\* CURRENT_PLAYER_SEASON_BEGIN \*\/[\s\S]*?\/\* CURRENT_PLAYER_SEASON_END \*\//, metadata);
} else {
  nextPlayersSource = nextPlayersSource.trimEnd() + "\n\n" + metadata + "\n";
}
const history = JSON.parse(JSON.stringify(baseline.data));
history.updated = current.updatedLabel;
history.intro = baseline.data.intro + " Sezona " + current.season + " zahrnuje " + current.matchCount + " dodaných zápisů do " + current.throughLabel + ". Součty vycházejí z dosud doložené evidence.";
const collator = new Intl.Collator("cs", { sensitivity: "base" });
for (const ranking of history.rankings) {
  const values = new Map(ranking.rows.map((row, i) => [row.name, { ...row, order: i }]));
  for (const p of players) {
    const clubRows = (p.breakdown || []).filter(r => isClub(r) && r.season !== current.season);
    if (!clubRows.length) continue;
    const known = clubRows.reduce((n, row) => n + row[ranking.key], 0);
    if (values.has(p.name)) {
      if (known > values.get(p.name).value) throw new Error("Historický klubový součet vyžaduje ověření: " + p.name);
    } else {
      values.set(p.name, { name: p.name, value: known, order: 999 });
    }
  }
  for (const [name, statistics] of totalsByName) {
    const row = values.get(name) || { name, value: 0, order: 999 };
    row.value += statistics[ranking.key];
    values.set(name, row);
  }
  ranking.rows = [...values.values()]
    .sort((a, b) => b.value - a.value || a.order - b.order || collator.compare(a.name, b.name))
    .slice(0, 10).map(({ name, value }) => ({ name, value }));
  const leader = players.find(p => p.name === ranking.rows[0].name);
  if (leader?.image) ranking.image = "assets/players/" + leader.image;
  ranking.imageAlt = ranking.rows[0].name + " – " + ranking.kicker.toLowerCase() + " za Invictus 2011";
}
history.coverage.find(item => item.league === "Havířov").description += " Sezona " + current.season + ": " + current.matchCount + " klubových zápisů do " + current.throughLabel + ".";
history.sources.push({ label: "Zápisy Invictusu " + current.season, url: "sezona-2026-27.html" });
let historySource = await read("historical-stats.js");
const dataMatch = historySource.match(/const historicalStats = ([\s\S]*?);\s*\n\s*const escapeHtml/);
if (!dataMatch) throw new Error("Chybí historická data.");
historySource = historySource.replace(dataMatch[1], JSON.stringify(history, null, 2).replaceAll("\n", "\n  "));
const rendered = new Map();
const documentStub = {
  readyState: "complete",
  querySelectorAll(selector) {
    if (!rendered.has(selector)) rendered.set(selector, {});
    return [rendered.get(selector)];
  }
};
vm.runInNewContext(historySource, { window: {}, document: documentStub });
const escapeHtml = (v) => String(v ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
function replaceElementInner(html, attribute, content) {
  const opener = new RegExp("<([a-z][a-z0-9-]*)\\b[^>]*\\b" + attribute + "(?=\\s|=|>)[^>]*>", "gi");
  const openings = [...html.matchAll(opener)];
  for (const opening of openings.reverse()) {
    const start = opening.index + opening[0].length;
    const tags = new RegExp("<(/?)" + opening[1] + "\\b[^>]*>", "gi");
    tags.lastIndex = start;
    let depth = 1, match, end = -1;
    while ((match = tags.exec(html))) {
      depth += match[1] ? -1 : 1;
      if (!depth) { end = match.index; break; }
    }
    if (end < 0) throw new Error("Neuzavřený prvek " + attribute);
    html = html.slice(0, start) + content + html.slice(end);
  }
  return html;
}
const outputs = new Map([
  ["players-data.js", nextPlayersSource],
  ["historical-stats.js", historySource]
]);
for (const filename of ["index.html", "historie.html"]) {
  let html = await read(filename);
  for (const [selector, node] of rendered) {
    const attribute = selector.slice(1, -1);
    html = replaceElementInner(html, attribute, node.innerHTML ?? escapeHtml(node.textContent));
  }
  outputs.set(filename, html);
}
const currentPlayers = [...totalsByName].map(([name, stats]) => ({ name, ...stats }));
for (const p of players.filter(p => !p.hidden)) if (!totalsByName.has(p.name)) currentPlayers.push({ name: p.name, ...empty() });
currentPlayers.sort((a, b) => collator.compare(a.name, b.name));
outputs.set("data/player-season-2026-27.json", JSON.stringify({ ...current, teamGoals, players: currentPlayers }, null, 2) + "\n");
const changed = [];
for (const [filename, value] of outputs) {
  let old = "";
  try { old = await read(filename); } catch {}
  if (old !== value) {
    changed.push(filename);
    if (!CHECK) await fs.writeFile(path.join(ROOT, filename), value, "utf8");
  }
}
if (CHECK && changed.length) {
  console.error("Hráčské statistiky potřebují aktualizaci: " + changed.join(", "));
  process.exitCode = 1;
} else {
  console.log((CHECK ? "Ověřeno" : "Přepočteno") + ": " + current.matchCount + " zápisů, " + teamGoals + " gólů, letošní sezona v profilech i klubových žebříčcích.");
}
