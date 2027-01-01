(function (root) {
  "use strict";
  const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const isInvictus = (name) => normalize(name) === "invictus2011";
  const fields = ["matches", "goals", "yellow", "red"];

  function careerRows(base, snapshot, identity) {
    const identities = typeof identity === "object" ? [identity.profile, identity.name].filter(Boolean) : [identity];
    const updates = [];
    for (const [season, record] of Object.entries(snapshot.seasonStats)) {
      const player = record.players.find((item) => identities.some((value) => item.profile === value || normalize(item.name) === normalize(value)));
      if (player) updates.push({ season, team: "Invictus 2011", ...Object.fromEntries(fields.map((key) => [key, player[key]])) });
    }
    const replaced = new Set(updates.map((row) => row.season));
    return [...base.filter((row) => !isInvictus(row.team) || !replaced.has(row.season)), ...updates]
      .sort((a, b) => a.season.localeCompare(b.season));
  }

  function totals(rows) {
    return Object.fromEntries(fields.map((key) => [key, rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0)]));
  }

  function teamContributions(snapshot, through = "2025/26") {
    const records = Object.entries(snapshot.seasonStats).filter(([season]) => season > through).map(([, record]) => record);
    return { matches: records.reduce((sum, item) => sum + item.team.played, 0), goals: records.reduce((sum, item) => sum + item.team.goalsFor, 0), seasons: records.length };
  }

  function rankings(base, snapshot, through = "2025/26") {
    const metadata = new Map();
    const contributions = new Map();
    for (const [season, record] of Object.entries(snapshot.seasonStats)) {
      if (season <= through) continue;
      for (const player of record.players) {
        const key = normalize(player.name);
        metadata.set(key, player);
        const sum = contributions.get(key) || { matches: 0, goals: 0 };
        sum.matches += player.matches;
        sum.goals += player.goals;
        contributions.set(key, sum);
      }
    }
    return base.map((ranking) => {
      const rows = new Map(ranking.rows.map((row) => [normalize(row.name), { ...row }]));
      for (const [key, sum] of contributions) {
        const player = metadata.get(key);
        const baseline = ranking.key === "matches" ? player.baselineMatches : player.baselineGoals;
        const row = rows.get(key) || { name: player.name, value: baseline || 0 };
        rows.set(key, { name: row.name, value: row.value + sum[ranking.key] });
      }
      const sorted = [...rows.values()].filter((row) => row.value > 0).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "cs")).slice(0, 10);
      const leader = metadata.get(normalize(sorted[0]?.name));
      const image = leader?.image && /^[a-zA-Z0-9._-]+\.(png|jpe?g|webp)$/.test(leader.image)
        ? `assets/players/${leader.image}`
        : normalize(sorted[0]?.name) === normalize(ranking.rows[0]?.name) ? ranking.image : null;
      return { ...ranking, rows: sorted, image, imageAlt: `${sorted[0]?.name || "Hráč"} – Invictus 2011` };
    });
  }

  const profileBaselines = new WeakMap();
  let historyBaseline;
  const formatDate = (value) => new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Prague" }).format(new Date(value));

  function updatePlayerProfile(data) {
    const table = root.document.querySelector(".player-profile-seasons .season-table tbody");
    const name = root.document.querySelector("#player-name")?.textContent;
    if (!table || !name) return;
    if (!profileBaselines.has(table)) {
      const rows = [...table.rows].map((row) => {
        const cells = [...row.cells].map((cell) => cell.textContent.trim());
        return { season: cells[0], team: cells[1], matches: Number(cells[2]), goals: Number(cells[3]), yellow: Number(cells[4]), red: Number(cells[5]) };
      });
      profileBaselines.set(table, rows);
    }
    if (!Object.values(data.seasonStats).some((record) => record.players.some((player) => normalize(player.name) === normalize(name)))) return;
    const rows = careerRows(profileBaselines.get(table), data, name);
    const stats = totals(rows);
    root.document.querySelectorAll(".player-profile-stats strong").forEach((node, index) => { node.textContent = stats[fields[index]]; });
    table.replaceChildren(...rows.map((item) => {
      const row = root.document.createElement("tr");
      for (const [index, value] of [item.season, item.team, ...fields.map((key) => item[key])].entries()) {
        const cell = root.document.createElement(index === 1 ? "th" : "td");
        if (index === 1) cell.scope = "row";
        cell.textContent = value;
        row.append(cell);
      }
      return row;
    }));
    const note = root.document.querySelector(".player-profile-note");
    if (note) note.textContent = `Dohledané záznamy Futsalu Havířov. Automatická aktualizace HFL: ${formatDate(data.updatedAt)}.`;
  }

  function updateHistoricalStats(data) {
    const history = root.HISTORICAL_STATS;
    if (!history || !root.renderHistoricalStats) return;
    historyBaseline ||= JSON.parse(JSON.stringify(history));
    history.rankings = rankings(historyBaseline.rankings, data);
    history.updated = formatDate(data.updatedAt);
    history.intro = `${historyBaseline.intro} Nové údaje HFL se aktualizují denně; Karviná a Ostrava jsou zahrnuty v doloženém archivním rozsahu.`;
    history.coverage = historyBaseline.coverage.map((item) => item.league === "Havířov"
      ? { ...item, description: `${item.description} Automatické sezonní aktualizace: ${Object.keys(data.seasonStats).sort().join(", ")}.` } : item);
    root.renderHistoricalStats();
    root.document.querySelectorAll("[data-records-note]").forEach((node) => {
      node.textContent = `Dohledané klubové statistiky. HFL aktualizována ${history.updated}; ostatní soutěže jsou vedeny v archivním rozsahu.`;
    });
  }

  function updateArchive(data) {
    const archive = root.SEASON_ARCHIVE_DATA;
    if (!archive || !root.renderSeasonArchive) return;
    for (const [season, record] of Object.entries(data.seasonStats)) {
      let entry = archive.seasons.find((item) => item.season === season);
      if (!entry) {
        entry = { season, status: "current", competitions: [], teamPhoto: null, kitPhoto: null, kitLabel: "", topScorer: null, moment: "Bilance podle oficiálního profilu klubu.", sources: [] };
        archive.seasons.push(entry);
      }
      entry.status = season === data.season ? "current" : "partial";
      const team = record.team;
      const competition = { key: "havirov", name: data.competition, placement: `${team.rank}. místo · stav k ${formatDate(record.updatedAt)}`, record: `${team.played} Z · ${team.won} V · ${team.wonOnPenalties} VP · ${team.drawn} R · ${team.lostOnPenalties} PP · ${team.lost} P · ${team.goalsFor}:${team.goalsAgainst} · ${team.points} bodů` };
      entry.competitions = [...entry.competitions.filter((item) => item.key !== "havirov"), competition];
      const scorer = [...record.players].sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name, "cs"))[0];
      if (scorer?.goals) entry.topScorer = { name: scorer.name, goals: `${scorer.goals} gólů`, note: "Havířovská liga · průběžně" };
      if (!entry.sources.some((source) => source.url === data.sourceUrl)) entry.sources.push({ label: "Oficiální profil HFL", url: data.sourceUrl });
    }
    archive.seasons.sort((a, b) => b.season.localeCompare(a.season));
    for (const entry of archive.seasons) if (entry.status === "current" && entry.season !== data.season) entry.status = "partial";
    archive.updated = formatDate(data.updatedAt);
    root.renderSeasonArchive();
  }

  function apply(data) {
    if (!data) return;
    for (const player of root.playersData || []) {
      const rows = careerRows(player.breakdown || [], data, player);
      Object.assign(player, totals(rows), { breakdown: rows });
    }
    for (const node of root.document.querySelectorAll("[data-hfl-team-stat]")) {
      const extra = teamContributions(data, node.dataset.hflThrough);
      node.textContent = Number(node.dataset.hflBase) + extra[node.dataset.hflTeamStat];
    }
    for (const link of root.document.querySelectorAll('nav a[href$="#sezona"]')) link.textContent = `Sezona ${data.season.slice(2)}`;
    updatePlayerProfile(data);
    updateHistoricalStats(data);
    updateArchive(data);
  }

  const api = { careerRows, totals, teamContributions, rankings };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root.document) {
    root.HFL_STATS = api;
    api.ready = root.HFL.ready.then((data) => {
      if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", () => apply(data), { once: true });
      else apply(data);
      return data;
    });
  }
})(typeof window !== "undefined" ? window : globalThis);
