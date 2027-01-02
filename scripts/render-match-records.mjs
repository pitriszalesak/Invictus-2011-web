import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");
const DATA_PATH = "data/match-records-2026-27.json";
const data = JSON.parse(await fs.readFile(path.join(ROOT, DATA_PATH), "utf8"));
const matchIds = new Set();
const total = { played: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, points: 0 };
const ownPlayers = (m) => m.home.id === "invictus-2011" ? m.homePlayers : m.awayPlayers;
const ownScore = (m) => m.home.id === "invictus-2011" ? [m.score.home, m.score.away] : [m.score.away, m.score.home];
for (const m of data.matches) {
  if (!/^[a-z0-9-]+$/.test(m.id) || matchIds.has(m.id)) throw new Error("Neplatné nebo duplicitní utkání: " + m.id);
  matchIds.add(m.id);
  if (!Number.isFinite(Date.parse(m.start))) throw new Error("Neplatný termín: " + m.id);
  for (const side of ["home", "away"]) {
    if (!Number.isInteger(m.score[side]) || m.score[side] < 0 || !Number.isInteger(m.halfTime[side]) || m.halfTime[side] < 0 || m.halfTime[side] > m.score[side]) throw new Error("Neplatné skóre: " + m.id);
    const players = m[side + "Players"];
    if (new Set(players.map(p => p.name)).size !== players.length) throw new Error("Duplicitní hráč: " + m.id);
    if (players.reduce((n, p) => n + p.goals, 0) !== m.score[side]) throw new Error("Střelci nesouhlasí s výsledkem: " + m.id);
    for (const player of players) {
      for (const key of ["goals", "yellowCards", "redCards"]) if (!Number.isInteger(player[key]) || player[key] < 0) throw new Error("Neplatný údaj hráče: " + player.name);
      if (player.birth || player.birthDate || player.signature) throw new Error("Veřejný přepis nemá obsahovat data narození ani podpisy.");
    }
  }
  if ([m.home.id, m.away.id].filter(id => id === "invictus-2011").length !== 1) throw new Error("Utkání musí zahrnovat Invictus.");
  const [scored, conceded] = ownScore(m);
  total.played++; total.scored += scored; total.conceded += conceded;
  total[scored > conceded ? "wins" : scored < conceded ? "losses" : "draws"]++;
}
total.points = total.wins * 3 + total.draws;
const matches = [...data.matches].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
const escape = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
const date = (value) => new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Prague" }).format(new Date(value));
const time = (value) => new Intl.DateTimeFormat("cs-CZ", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Prague" }).format(new Date(value));
const graphics = JSON.parse(await fs.readFile(path.join(ROOT, "data/matchday-graphics.json"), "utf8"));
const graphicDays = new Map(graphics.days.map(day => [day.date, day]));
const localDay = value => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value)).map(p => [p.type, p.value]));
  return parts.year + "-" + parts.month + "-" + parts.day;
};
const graphicCard = (day, base = "") => {
  if (!day) return "";
  const image = day.files.preview;
  const downloads = [["instagram", "Instagram", "1080 × 1350"], ["story", "Stories", "1080 × 1920"]].map(([key, name, size]) => {
    const file = day.files[key];
    return '<a data-graphic-format="' + key + '" href="' + base + escape(file.url) + '" download="' + escape(file.downloadName) + '"><span>Stáhnout ' + name + '</span><small>PNG · ' + size + '</small><span aria-hidden="true">↓</span></a>';
  }).join("");
  return '<aside class="matchday-graphic" data-matchday-graphic data-matchday-date="' + day.date + '" aria-label="Výsledková grafika z ' + escape(day.label) + '"><img src="' + base + escape(image.url) + '" width="360" height="450" loading="lazy" decoding="async" alt="Náhled výsledkové grafiky obou utkání z ' + escape(day.label) + '"><div class="matchday-graphic-content"><p class="eyebrow">Oba zápasy v jednom obrázku</p><h3>Výsledková grafika</h3><p class="matchday-graphic-date">' + escape(day.label) + '</p><div class="matchday-graphic-downloads">' + downloads + '</div></div></aside>';
};
const result = (m) => { const [a,b] = ownScore(m); return a > b ? { css:"win", text:"Výhra Invictusu", short:"V" } : a < b ? { css:"loss", text:"Porážka Invictusu", short:"P" } : { css:"draw", text:"Remíza", short:"R" }; };
const reportPath = (m) => "zapasy/" + m.id + ".html";
const playerScope = { window: {} };
vm.runInNewContext((await fs.readFile(path.join(ROOT, "players-data.js"), "utf8")).replace(/^\uFEFF/, ""), playerScope);
const profiles = new Map((playerScope.window.playersData || []).filter(p => !p.hidden).map(p => [p.name, p.slug]));
const crest = (team, base = "") => {
  if (team.logo) return '<img class="record-crest" src="' + base + escape(team.logo) + '" width="64" height="64" alt="" loading="lazy">';
  const y = 333 + team.crestRow * 54;
  return '<svg class="record-crest" viewBox="108 ' + y + ' 44 44" width="64" height="64" aria-hidden="true" focusable="false"><image href="' + base + 'assets/season-2026-27/standings-source.png" width="1080" height="1350"/></svg>';
};
const form = matches.slice(-5).reverse().map(m => '<li class="' + result(m).css + '"><abbr title="' + escape(result(m).text) + '">' + result(m).short + '</abbr></li>').join("");
const summary = () => '<div class="season-log-summary"><div><strong>' + total.played + '</strong><span>utkání</span></div><div><strong>' + total.wins + '</strong><span>výhry</span></div><div><strong>' + total.draws + '</strong><span>remízy</span></div><div><strong>' + total.losses + '</strong><span>porážek</span></div><div><strong>' + total.scored + ':' + total.conceded + '</strong><span>skóre</span></div><div><strong>' + total.points + '</strong><span>bodů</span></div></div>';
const schedule = (base = "", standalone = false) => {
  let day = "";
  const rows = matches.map((m, index) => {
    const currentDay = date(m.start);
    const heading = day !== currentDay ? '<h3 class="season-log-day">' + escape(currentDay) + '</h3>' : "";
    day = currentDay;
    const row = heading + '<a class="season-log-row ' + result(m).css + '" data-match-link href="' + base + reportPath(m) + '" aria-label="' + escape(date(m.start) + ", " + time(m.start) + ", " + m.home.name + " " + m.score.home + ":" + m.score.away + " " + m.away.name + ", otevřít zápis") + '"><time datetime="' + escape(m.start) + '">' + time(m.start) + '</time><span class="season-log-team ' + (m.home.id === "invictus-2011" ? "own" : "") + '">' + crest(m.home, base) + '<span>' + escape(m.home.name) + '</span></span><strong class="season-log-score">' + m.score.home + '<i>:</i>' + m.score.away + '</strong><span class="season-log-team away ' + (m.away.id === "invictus-2011" ? "own" : "") + '">' + crest(m.away, base) + '<span>' + escape(m.away.name) + '</span></span><span class="season-log-state">' + escape(result(m).short) + '</span><span class="season-log-arrow" aria-hidden="true">↗</span><small>Poločas ' + m.halfTime.home + ':' + m.halfTime.away + ' · digitální zápis</small></a>';
    const lastOfDay = !matches[index + 1] || localDay(matches[index + 1].start) !== localDay(m.start);
    return row + (standalone && lastOfDay ? graphicCard(graphicDays.get(localDay(m.start)), base) : "");
  }).join("\n");
  return '<div class="season-log" id="sezona-zapasy" data-season-records><header class="season-log-head"><div><p class="eyebrow">Havířovská futsalová liga · ' + escape(data.season) + '</p><h2 id="recent-results-title">Rozpis a <em>zápisy.</em></h2><p>Přehled odehraných utkání (' + matches.length + '). Otevři výsledek pro sestavy, střelce a karty.</p></div><div class="season-log-form"><span>Posledních 5 utkání</span><ol aria-label="Forma od nejnovějšího utkání">' + form + '</ol></div></header>' + summary() + '<div class="season-log-list">' + rows + '</div>' + (standalone ? '' : graphicCard(graphics.days.at(-1), base)) + '<footer class="season-log-footer"><p>Přepsáno ze zápisů dodaných klubem · ' + date(data.updatedAt + "T12:00:00+01:00") + '.<br>Další termíny doplníme podle zveřejněného rozpisu.</p>' + (standalone ? '<a href="' + base + 'index.html#aktualni-hfl">Ligová tabulka →</a>' : '<a href="' + base + 'sezona-2026-27.html">Celá sezona 2026/27 →</a>') + '</footer></div>';
};
const sourceHeader = (await fs.readFile(path.join(ROOT, "soupiska.html"), "utf8")).match(/<header class="site-header"[\s\S]*?<\/header>/)[0];
const header = (base) => sourceHeader.replace(/ aria-current="page"/g, "").replace('href="index.html#sezona"', 'href="sezona-2026-27.html" aria-current="page"').replace(/(href|src)="([^"]+)"/g, (all, attr, value) => /^(?:https?:|mailto:|#)/.test(value) ? all : attr + '="' + base + value + '"');
const footer = (base) => '<footer><a class="footer-brand" href="' + base + 'index.html"><img src="' + base + 'assets/logo-invictus-2011.webp" alt="" width="110" height="81"><span>Invictus 2011</span></a><a class="footer-instagram" href="https://www.instagram.com/futsalinvictus2011/" target="_blank" rel="noopener">@futsalinvictus2011 ↗</a><p>Amicitia · Virtus · Invictus</p><p>© <span id="year"></span> Invictus 2011</p></footer>';
const page = (title, description, canonical, body, base = "", schema = null) => '<!-- GENERATED: match-record -->\n<!doctype html>\n<html lang="cs">\n<head>\n<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="' + escape(description) + '"><meta name="theme-color" content="#090909"><title>' + escape(title) + '</title><link rel="canonical" href="https://invictus2011.cz/' + canonical + '"><link rel="icon" href="' + base + 'favicon.ico?v=orlice-20260726"><link rel="stylesheet" href="' + base + 'style.css"><link rel="stylesheet" href="' + base + 'match-records.css?v=matches-202627-v2-graphics">' + (schema ? '<script type="application/ld+json">' + JSON.stringify(schema).replaceAll("<","\\u003c") + '</script>' : "") + '</head>\n<body class="standalone-section-page match-record-page"><a class="skip-link" href="#obsah">Přejít na obsah</a>' + header(base) + '<main id="obsah">' + body + '</main>' + footer(base) + '<script src="' + base + 'page.js"></script></body></html>\n';
const nameMarkup = (player, base) => {
  const slug = profiles.get(player.name);
  return slug && /^[a-z0-9-]+$/.test(slug) ? '<a href="' + base + 'hraci/' + slug + '.html">' + escape(player.name) + '</a>' : escape(player.name);
};
const squad = (team, players, base) => '<article class="record-panel"><header class="record-panel-head">' + crest(team, base) + '<div><span>' + (team.id === "invictus-2011" ? "Invictus 2011" : "Soupeř") + '</span><h2>' + escape(team.name) + '</h2></div></header><div class="record-table-wrap"><table class="record-squad-table"><caption class="sr-only">Sestava týmu ' + escape(team.name) + '</caption><thead><tr><th scope="col">#</th><th scope="col">Hráč</th><th scope="col"><abbr title="Góly">G</abbr></th><th scope="col"><abbr title="Žluté karty">ŽK</abbr></th><th scope="col"><abbr title="Červené karty">ČK</abbr></th></tr></thead><tbody>' + players.map(p => '<tr' + (p.goals ? ' class="record-scorer"' : "") + '><td>' + escape(p.number ?? "—") + '</td><th scope="row">' + nameMarkup(p, base) + (p.goalkeeper ? ' <span class="record-role" title="Brankář">B</span>' : "") + (p.captain ? ' <span class="record-role" title="Kapitán">K</span>' : "") + (p.nameUncertain ? ' <span class="record-uncertain" title="Čtení jména není jednoznačné" aria-label="Jméno čeká na ověření">?</span>' : "") + '</th><td>' + p.goals + '</td><td>' + (p.yellowCards ? '<span class="record-card yellow" aria-label="' + p.yellowCards + ' žluté karty">' + p.yellowCards + '</span>' : "0") + '</td><td>' + (p.redCards ? '<span class="record-card red" aria-label="' + p.redCards + ' červená karta">' + p.redCards + '</span>' : "0") + '</td></tr>').join("") + '</tbody></table></div></article>';
const scorerList = (players) => {
  const scorers = players.filter(p => p.goals);
  return scorers.length ? scorers.map(p => '<li><span>' + escape(p.name) + (p.nameUncertain ? " (?)" : "") + '</span><strong>' + p.goals + '×</strong></li>').join("") : '<li class="record-empty">Bez vstřelené branky.</li>';
};
const report = (m, index) => {
  const base = "../";
  const scorers = '<section class="record-panel record-goals"><header class="record-section-heading"><p class="eyebrow">Branky</p><h2>Střelci utkání</h2></header><div class="record-goal-columns"><div><h3>' + escape(m.home.name) + '</h3><ul>' + scorerList(m.homePlayers) + '</ul></div><div><h3>' + escape(m.away.name) + '</h3><ul>' + scorerList(m.awayPlayers) + '</ul></div></div><p class="record-muted">Minuty branek nejsou v podkladu uvedené.</p></section>';
  const events = m.disciplineEvents.length ? m.disciplineEvents.map(e => '<div class="record-incident"><strong>' + e.minute + '′</strong><div><h3>' + escape(e.player) + ' #' + escape(e.number) + '</h3><p>' + escape(e.description) + '</p></div><span class="record-card red" aria-label="Červená karta">ČK</span></div>').join("") : '<p class="record-empty">Bez vyloučení.</p>';
  const staff = ["home","away"].flatMap(side => (m.staff?.[side] || []).map(p => '<div><dt>' + escape(m[side].name + " · " + p.role) + '</dt><dd>' + escape(p.name) + '</dd></div>')).join("");
  const notes = m.notes.length ? '<aside class="record-notes"><h2>Poznámky k přepisu</h2><ul>' + m.notes.map(note => '<li>' + escape(note) + '</li>').join("") + '</ul></aside>' : "";
  const prev = matches[index - 1], next = matches[index + 1];
  const navigation = '<nav class="record-navigation" aria-label="Další zápisy">' + (prev ? '<a href="' + prev.id + '.html"><span>← Předchozí utkání</span><strong>' + escape(prev.home.name + " " + prev.score.home + ":" + prev.score.away + " " + prev.away.name) + '</strong></a>' : '<span></span>') + (next ? '<a href="' + next.id + '.html"><span>Následující utkání →</span><strong>' + escape(next.home.name + " " + next.score.home + ":" + next.score.away + " " + next.away.name) + '</strong></a>' : '<span></span>') + '</nav>';
  const body = '<div class="record-container"><a class="record-back" href="../sezona-2026-27.html">← Zpět na sezonu 2026/27</a><article><header class="record-hero"><p class="eyebrow">Havířovská futsalová liga · 2026/27</p><h1>Digitální zápis<br><em>o utkání.</em></h1><p class="record-datetime"><time datetime="' + m.start + '">' + date(m.start) + ' · ' + time(m.start) + '</time> · ' + escape(data.venue) + '</p><div class="record-scoreboard"><div class="record-score-team">' + crest(m.home,base) + '<span>Domácí</span><h2>' + escape(m.home.name) + '</h2></div><div class="record-main-score"><span class="record-result ' + result(m).css + '">' + escape(result(m).text) + '</span><strong aria-label="Konečný výsledek ' + m.score.home + ' ku ' + m.score.away + '">' + m.score.home + '<i>:</i>' + m.score.away + '</strong><small>Poločas ' + m.halfTime.home + ':' + m.halfTime.away + '</small></div><div class="record-score-team">' + crest(m.away,base) + '<span>Hosté</span><h2>' + escape(m.away.name) + '</h2></div></div></header>' + scorers + '<section class="record-squads" aria-label="Sestavy týmů">' + squad(m.home,m.homePlayers,base) + squad(m.away,m.awayPlayers,base) + '</section><p class="record-muted">Sestavy podle ručně vyznačených čísel a hráčských značek v zápisu. B = brankář · K = kapitán.</p><div class="record-bottom-grid"><section class="record-panel"><header class="record-section-heading"><p class="eyebrow">Disciplína</p><h2>Vyloučení</h2></header>' + events + '</section><section class="record-panel"><header class="record-section-heading"><p class="eyebrow">Informace k utkání</p><h2>Oficiální osoby</h2></header><dl class="record-meta"><div><dt>Hlavní rozhodčí</dt><dd>' + escape(m.officials.referee) + '</dd></div><div><dt>Druhý rozhodčí</dt><dd>' + escape(m.officials.secondReferee) + '</dd></div><div><dt>Časoměřič</dt><dd>' + escape(m.officials.timekeeper) + '</dd></div><div><dt>Číslo utkání v zápisu</dt><dd>' + m.sheetMatchNumber + '</dd></div>' + staff + '</dl></section></div>' + notes + graphicCard(graphicDays.get(localDay(m.start)), base) + '<p class="record-source">Přepis zápisu o utkání dodaného klubem · ' + date(data.updatedAt + "T12:00:00+01:00") + '.</p>' + navigation + '</article></div>';
  const description = m.home.name + " – " + m.away.name + " " + m.score.home + ":" + m.score.away + ", poločas " + m.halfTime.home + ":" + m.halfTime.away + ". " + date(m.start) + ". Digitální zápis, sestavy, střelci a karty.";
  const schema = {"@context":"https://schema.org","@type":"SportsEvent",name:m.home.name + " – " + m.away.name,startDate:m.start,eventStatus:"https://schema.org/EventCompleted",sport:"Futsal",location:{"@type":"Place",name:data.venue},homeTeam:{"@type":"SportsTeam",name:m.home.name},awayTeam:{"@type":"SportsTeam",name:m.away.name},description,url:"https://invictus2011.cz/" + reportPath(m)};
  return page(m.home.name + " " + m.score.home + ":" + m.score.away + " " + m.away.name + " | Invictus 2011",description,reportPath(m),body,base,schema);
};
const outputs = new Map();
outputs.set("sezona-2026-27.html",page("Sezona 2026/27 – zápasy a zápisy | Invictus 2011","Přehled odehraných utkání Invictusu v sezoně 2026/27 (" + matches.length + "). Výsledky, sestavy, střelci a digitální zápisy.","sezona-2026-27.html",'<div class="record-container record-season-page"><a class="record-back" href="index.html#sezona">← Zápasové centrum</a><h1 class="sr-only">Sezona 2026/27 – rozpis zápasů a digitální zápisy Invictusu</h1>' + schedule("",true) + '</div>'));
matches.forEach((m,index) => outputs.set(reportPath(m),report(m,index)));
let indexHtml = await fs.readFile(path.join(ROOT,"index.html"),"utf8");
const begin = "<!-- SEASON_MATCH_RECORDS_BEGIN -->", end = "<!-- SEASON_MATCH_RECORDS_END -->";
const block = begin + '\n      <div class="recent-results" aria-labelledby="recent-results-title"><div class="recent-results-inner" data-recent-results>\n' + schedule("") + '\n      </div></div>\n      ' + end;
if(indexHtml.includes(begin)){
 const region = /\s*<!-- SEASON_MATCH_RECORDS_BEGIN -->[\s\S]*?<!-- SEASON_MATCH_RECORDS_END -->\s*/;
 if(!region.test(indexHtml)) throw new Error("Chybí konec přehledu zápasů.");
 indexHtml = indexHtml.replace(region, "\n\n    ");
}else{
 const oldBlock = /<div class="recent-results" aria-labelledby="recent-results-title">[\s\S]*?<\/div>\s*<\/div>/;
 if(!oldBlock.test(indexHtml)) throw new Error("Nelze najít výpis výsledků na úvodu.");
 indexHtml = indexHtml.replace(oldBlock,"");
}
if(!indexHtml.includes("<!-- CURRENT_HFL_BEGIN -->")) throw new Error("Chybí kotva ligové tabulky.");
indexHtml = indexHtml.replace("<!-- CURRENT_HFL_BEGIN -->",block + "\n\n    <!-- CURRENT_HFL_BEGIN -->");
indexHtml = indexHtml.replace(/match-records\.css(?:\?[^"]*)?/, "match-records.css?v=matches-202627-v2-graphics");
outputs.set("index.html",indexHtml);
let centerSource = await fs.readFile(path.join(ROOT,"match-center-data.js"),"utf8");
const sandbox = {window:{}};
vm.runInNewContext(centerSource,sandbox);
const center = sandbox.window.MATCH_CENTER_DATA;
const recent = [...matches].reverse().map(m => {
 const home = m.home.id === "invictus-2011";
 const [scored,conceded] = ownScore(m);
 return {start:m.start,competition:"HFL · základní část",isHome:home,opponent:home?m.away:m.home,invictusScore:scored,opponentScore:conceded,detailUrl:reportPath(m)};
});
centerSource = centerSource.replace(/recentResultsTitle: "[^"]*"/,'recentResultsTitle: "HFL · sezona 2026/27"').replace(/recentResultsSeason: "[^"]*"/,'recentResultsSeason: "2026/27"').replace(/resultsUpdatedAt: "[^"]*"/,'resultsUpdatedAt: "' + data.updatedAt + '"').replace(/resultsSourceUrl: "[^"]*"/,'resultsSourceUrl: "sezona-2026-27.html"').replace(/seasonArchiveUrl: "[^"]*"/,'seasonArchiveUrl: "sezona-2026-27.html"');
const oldResultsStart = centerSource.indexOf("  recentResults: [");
if(oldResultsStart < 0) throw new Error("Chybí recentResults.");
centerSource = centerSource.slice(0,oldResultsStart) + "  recentResults: " + JSON.stringify(recent,null,2).split("\n").join("\n  ") + "\n};\n";
centerSource = centerSource.replace(center.pending.description,"Dosavadní utkání sezony 2026/27 (" + matches.length + ") najdeš níže i s digitálními zápisy. Termín příštího zápasu doplníme podle zveřejněného rozpisu.");
outputs.set("match-center-data.js",centerSource);
const changed = [];
for (const filename of await fs.readdir(path.join(ROOT, "zapasy"))) {
 if (!filename.endsWith(".html") || outputs.has("zapasy/" + filename)) continue;
 const target = path.join(ROOT, "zapasy", filename);
 if (!(await fs.readFile(target, "utf8")).includes("<!-- GENERATED: match-record -->")) continue;
 changed.push("zapasy/" + filename);
 if (!CHECK) await fs.unlink(target);
}
for(const [filename,content] of outputs){
 const target = path.join(ROOT,filename);
 let previous = "";
 try { previous = await fs.readFile(target,"utf8"); } catch {}
 if(previous !== content){
  changed.push(filename);
  if(!CHECK){await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,content,"utf8");}
 }
}
if(CHECK && changed.length){console.error("Zápisy potřebují aktualizaci: " + changed.join(", "));process.exitCode=1;}
else console.log((CHECK?"Ověřeno":"Vygenerováno") + ": " + matches.length + " zápisů, " + total.points + " bodů, skóre " + total.scored + ":" + total.conceded + ".");

