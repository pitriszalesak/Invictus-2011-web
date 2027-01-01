const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const HFL = require("../hfl-live.js");
const STATS = require("../hfl-statistics.js");
const root = path.resolve(__dirname, "..");
const result = spawnSync("python3", ["-c", "import importlib.util,json; from pathlib import Path; s=importlib.util.spec_from_file_location('hfl','scripts/update-hfl-data.py'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(json.dumps(m.build_snapshot(Path('tests/fixtures/hfl-team.html').read_text(encoding='utf-8'),'2026/27')))"] , { cwd: root, encoding: "utf8" });
assert.equal(result.status, 0, result.stderr);
const data = JSON.parse(result.stdout);
const now = Date.parse("2027-01-01T12:00:00Z");
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, "match-center-data.js"), "utf8"), context);
const base = context.window.MATCH_CENTER_DATA;

test("accepts a snapshot built by the Python parser", () => {
  assert.equal(HFL.validateData(data), data);
});

test("rejects stale-season, incomplete, untrusted or corrupted data", () => {
  for (const change of [
    (copy) => { copy.season = "2025/26"; },
    (copy) => { copy.updatedAt = "not a date"; },
    (copy) => { copy.standings[0].points = null; },
    (copy) => { copy.matches[0].homeScore = null; },
    (copy) => { copy.matches[0].url = "javascript:alert(1)"; },
    (copy) => { copy.matches[0].start = "2026-12-18T21:00:00"; }
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.throws(() => HFL.validateData(copy));
  }
});

test("chooses only scored results and genuinely future fixtures", () => {
  const { results, upcoming } = HFL.currentMatches(data, now);
  assert.equal(results.length, 1);
  assert.equal(upcoming.length, 1);
  assert.equal(results[0].homeScore, 2);
  assert.equal(upcoming[0].homeScore, null);
  assert.equal(HFL.currentMatches(data, Date.parse("2027-01-09T12:00:00Z")).upcoming.length, 0);
});

test("updates the match centre, including away-team scores and season links", () => {
  const merged = HFL.matchCenterData(base, data, now);
  assert.equal(merged.nextMatch.opponent.name, "Testovací soupeř");
  assert.equal(merged.nextMatch.isHome, false);
  assert.equal(merged.nextMatch.venue.name, "Testovací hala");
  assert.equal(merged.recentResults[0].invictusScore, 2);
  assert.equal(merged.recentResultsSeason, "2026/27");
  assert.equal(merged.seasonArchiveUrl, "havirovska-liga.html#aktualni-sezona");
  const awayResult = structuredClone(data);
  Object.assign(awayResult.matches[0], { home: "Testovací soupeř", away: "Invictus 2011", homeScore: 0, awayScore: 3 });
  assert.equal(HFL.matchCenterData(base, awayResult, now).recentResults[0].invictusScore, 3);
});

test("does not show an expired scheduled fixture or invent a result", () => {
  const merged = HFL.matchCenterData(base, data, Date.parse("2027-01-09T12:00:00Z"));
  assert.equal(merged.nextMatch, null);
  assert.equal(merged.recentResults.length, 1);
});

test("keeps historical results explicitly historical when synchronization is unavailable", () => {
  const merged = HFL.matchCenterData(base, null, now);
  assert.equal(merged.nextMatch, null);
  assert.equal(merged.updatedAt, null);
  assert.equal(merged.recentResultsSeason, "2025/26");
  assert.match(merged.status.label, /nejsou dostupná/);
});

test("merges player seasons without duplicating them or dropping other clubs", () => {
  const baseline = [{ season: "2025/26", team: "Invictus 2011", matches: 10, goals: 4, yellow: 2, red: 0 }, { season: "2026/27", team: "Jiný klub", matches: 2, goals: 1, yellow: 0, red: 0 }];
  const once = STATS.careerRows(baseline, data, "Testovací hráč");
  assert.equal(once.length, 3);
  assert.deepEqual(STATS.careerRows(once, data, "Testovací hráč"), once);
  assert.deepEqual(STATS.careerRows(baseline, data, { profile: "https://futsalhavirov.cz/hrac/testovaci-hrac/", name: "Testovací hráč" }), once);
  assert.deepEqual(STATS.totals(once), { matches: 13, goals: 7, yellow: 3, red: 0 });
});

test("adds only new HFL seasons to the verified historical baseline", () => {
  assert.deepEqual(STATS.teamContributions(data, "2025/26"), { matches: 1, goals: 2, seasons: 1 });
  assert.deepEqual(STATS.teamContributions(data, "2026/27"), { matches: 0, goals: 0, seasons: 0 });
});

test("updates historical rankings from a stable baseline", () => {
  const baseline = [{ key: "goals", image: "known.webp", rows: [{ name: "Testovací hráč", value: 10 }] }];
  const once = STATS.rankings(baseline, data);
  assert.equal(once[0].rows[0].value, 12);
  assert.deepEqual(STATS.rankings(baseline, data), once);
  assert.equal(baseline[0].rows[0].value, 10);
});

test("client accepts a valid new season without requiring a release", () => {
  const future = structuredClone(data);
  future.season = "2027/28";
  future.seasonStats = { "2027/28": future.seasonStats["2026/27"] };
  assert.equal(HFL.validateData(future), future);
});
