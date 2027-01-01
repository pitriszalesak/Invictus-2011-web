// Static, accessible tables: no client-side fetch or league credentials needed.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(await readFile(resolve(root, "data/season-snapshot.json"), "utf8"));
const esc = value => String(value).replace(/[&<>"']/g, char => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[char]));
assert.match(data.season, /^20\d{2}\/\d{2}$/);
assert.match(data.insertedAt, /^\d{4}-\d{2}-\d{2}$/);
assert.equal(data.standings.length, 14);
assert.equal(data.scorers.length, 5);
assert.equal(new Set(data.standings.map(row => row.team)).size, 14);
assert.equal(new Set(data.scorers.map(row => row.name)).size, 5);
const sum = field => data.standings.reduce((total, row) => total + row[field], 0);
for (const [index, row] of data.standings.entries()) {
  assert.equal(row.rank, index + 1, "Keep the supplied order, including ties");
  for (const field of ["played", "won", "drawn", "lost", "goalsFor", "goalsAgainst", "points"]) {
    assert.ok(Number.isInteger(row[field]) && row[field] >= 0, field);
  }
  assert.equal(row.played, row.won + row.drawn + row.lost, row.team);
  assert.equal(row.points, 3 * row.won + row.drawn, row.team);
  if (index) assert.ok(data.standings[index - 1].points >= row.points);
}
assert.equal(sum("goalsFor"), sum("goalsAgainst"), "League goals must balance");
assert.equal(sum("won"), sum("lost"), "League wins and losses must balance");
assert.equal(sum("drawn") % 2, 0);
for (const [index, row] of data.scorers.entries()) {
  assert.equal(row.rank, index + 1);
  assert.ok(Number.isInteger(row.played) && row.played >= 0);
  assert.ok(Number.isInteger(row.goals) && row.goals >= 0);
  assert.ok(Number.isInteger(row.portraitY) && row.portraitY >= 0 && row.portraitY + 150 <= 1350);
  if (index) assert.ok(data.scorers[index - 1].goals >= row.goals);
}
const own = data.standings.find(row => row.team === "Invictus 2011");
assert.ok(own, "Invictus must be present");
assert.ok(data.scorers.reduce((total, row) => total + row.goals, 0) <= own.goalsFor, "The supplied scorer extract may be incomplete");
const insertedDate = new Intl.DateTimeFormat("cs-CZ", {day:"numeric", month:"numeric", year:"numeric", timeZone:"Europe/Prague"}).format(new Date(data.insertedAt + "T12:00:00Z"));
const sprite = (path, box, className) => `<svg class="${className}" viewBox="${box}" width="${className === "snapshot-crest" ? 32 : 58}" height="${className === "snapshot-crest" ? 32 : 70}" aria-hidden="true" focusable="false"><image href="${esc(path)}" width="1080" height="1350"/></svg>`;
const standingRows = data.standings.map(row => `              <tr${row === own ? ' class="snapshot-own"' : ""}>
                <td>${row.rank}</td><th scope="row"><span class="snapshot-club">${sprite(data.standingsImage, `108 ${333 + (row.rank - 1) * 54} 44 44`, "snapshot-crest")}<span>${esc(row.team)}</span></span></th>
                <td>${row.played}</td><td>${row.won}</td><td>${row.drawn}</td><td>${row.lost}</td><td>${row.goalsFor}:${row.goalsAgainst}</td><td class="snapshot-points">${row.points}</td>
              </tr>`).join("\n");
const scorerRows = data.scorers.map(row => `              <tr${row.rank === 1 ? ' class="snapshot-leader"' : ""}>
                <td><span class="snapshot-rank">${String(row.rank).padStart(2, "0")}</span></td><th scope="row"><span class="snapshot-player">${sprite(data.scorersImage, `143 ${row.portraitY} 124 150`, "snapshot-portrait")}<span>${esc(row.name)}</span></span></th>
                <td>${row.played}</td><td class="snapshot-goals">${row.goals}</td>
              </tr>`).join("\n");
const section = home => `    <section class="season-snapshot" id="aktualni-hfl"${home ? ' data-view="home"' : ""} aria-labelledby="snapshot-title">
      <div class="snapshot-inner">
        <header class="snapshot-heading">
          <div><p class="snapshot-kicker">HFL · Havířov · ${esc(data.season)}</p><h2 id="snapshot-title">Průběžná <em>tabulka.</em></h2><p class="snapshot-subtitle">${esc(data.phase)} · přehled dodaný klubem</p></div>
          <div class="snapshot-position"><span>Invictus 2011</span><strong>${own.rank}. místo</strong><small>${own.points} bodů · ${own.played} zápasů</small></div>
        </header>
        <div class="snapshot-grid">
          <article class="snapshot-card" aria-labelledby="snapshot-standings-title">
            <header class="snapshot-card-head"><h3 id="snapshot-standings-title">Ligové pořadí</h3><span>${esc(data.phase)}</span></header>
            <p class="snapshot-scroll-hint" id="snapshot-scroll-hint">Tabulku můžeš posunout do stran →</p>
            <div class="snapshot-overflow" tabindex="0" role="region" aria-label="Průběžná ligová tabulka" aria-describedby="snapshot-scroll-hint">
              <table class="snapshot-standing-table">
                <caption class="sr-only">Havířovská futsalová liga · ${esc(data.season)} · ${esc(data.phase)}. Pořadí podle dodaného přehledu.</caption>
                <colgroup><col class="snapshot-rank-col"><col class="snapshot-club-col"><col><col><col><col><col class="snapshot-score-col"><col class="snapshot-points-col"></colgroup>
                <thead><tr><th scope="col"><span aria-hidden="true">#</span><span class="sr-only">Pořadí</span></th><th scope="col">Klub</th><th scope="col"><abbr title="Zápasy">Z</abbr></th><th scope="col"><abbr title="Výhry">V</abbr></th><th scope="col"><abbr title="Remízy">R</abbr></th><th scope="col"><abbr title="Prohry">P</abbr></th><th scope="col">Skóre</th><th scope="col">Body</th></tr></thead>
                <tbody>
${standingRows}
                </tbody>
              </table>
            </div>
            <p class="snapshot-table-note">Z – zápasy · V – výhry · R – remízy · P – prohry<br>Pořadí zachovává dodaný přehled včetně shodného počtu bodů.</p>
          </article>
          <article class="snapshot-card snapshot-scorers" id="aktualni-strelci" aria-labelledby="snapshot-scorers-title">
            <header class="snapshot-card-head"><div><p class="snapshot-kicker">Invictus 2011 · ${esc(data.season)}</p><h3 id="snapshot-scorers-title">Kluboví střelci</h3></div><img src="assets/logo-invictus-2011.webp" width="54" height="40" alt="" loading="lazy"></header>
            <table class="snapshot-scorer-table">
              <caption class="sr-only">Kluboví střelci Invictusu · ${esc(data.season)}. Pět hráčů z dodaného přehledu.</caption>
              <colgroup><col class="snapshot-scorer-rank-col"><col><col class="snapshot-played-col"><col class="snapshot-goals-col"></colgroup>
              <thead><tr><th scope="col"><span class="sr-only">Pořadí</span></th><th scope="col">Hráč</th><th scope="col">Zápasy</th><th scope="col">Góly</th></tr></thead>
              <tbody>
${scorerRows}
              </tbody>
            </table>
            <p class="snapshot-table-note">Zápasy = počet odehraných utkání.<br>Zobrazeno je pět hráčů z dodaného přehledu.</p>
          </article>
        </div>
        <footer class="snapshot-source"><p><strong>Ručně dodaný přehled</strong> · vloženo <time datetime="${esc(data.insertedAt)}">${esc(insertedDate)}</time>.<br>Datum vložení neoznačuje datum platnosti statistik. Automatická aktualizace zatím není aktivní.</p><p>Zdroj uvedený v podkladu: <a href="https://www.futsalhavirov.cz/" target="_blank" rel="noopener">futsalhavirov.cz ↗</a></p></footer>
      </div>
    </section>`;

const status = `  status: {
    kind: "manual",
    label: ${JSON.stringify(own.rank + ". místo · HFL")},
    text: ${JSON.stringify(own.points + " bodů · " + own.played + " zápasů · dodaný přehled")}
  },`;
let stale = false;
for (const filename of ["index.html", "havirovska-liga.html", "match-center-data.js"]) {
  const path = resolve(root, filename);
  const original = await readFile(path, "utf8");
  const js = filename.endsWith(".js");
  const begin = js ? "  // CURRENT_HFL_BEGIN" : "    <!-- CURRENT_HFL_BEGIN -->";
  const end = js ? "  // CURRENT_HFL_END" : "    <!-- CURRENT_HFL_END -->";
  assert.equal(original.split(begin).length, 2, filename + " requires one start marker");
  assert.equal(original.split(end).length, 2, filename + " requires one end marker");
  const start = original.indexOf(begin);
  const stop = original.indexOf(end, start) + end.length;
  const output = original.slice(0, start) + begin + "\n" + (js ? status : section(filename === "index.html")) + "\n" + end + original.slice(stop);
  if (output !== original) {
    if (process.argv.includes("--check")) { console.error(filename + ": run node scripts/render-season-snapshot.mjs"); stale = true; }
    else await writeFile(path, output);
  }
}
if (stale) process.exitCode = 1;
else console.log("Season snapshot: validated 14 teams, 5 supplied scorers and both static tables.");
