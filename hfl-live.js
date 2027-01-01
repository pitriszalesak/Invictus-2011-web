(function (root) {
  "use strict";
  const SOURCE = "https://www.futsalhavirov.cz/klub/invictus-2011/";
  const REMOTE = "https://raw.githubusercontent.com/pitriszalesak/Invictus-2011-web/main/data/hfl.json";
  const CACHE_KEY = "invictus-hfl-v1";
  const SCRIPT_URL = root.document?.currentScript?.src;
  const validSeason = (value) => /^20\d{2}\/\d{2}$/.test(value) && (Number(value.slice(0, 4)) + 1) % 100 === Number(value.slice(-2));
  const normalize = (value) => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const isInvictus = (name) => normalize(name) === "invictus2011";
  const nonnegative = (value) => Number.isInteger(value) && value >= 0;
  const officialUrl = (value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && ["www.futsalhavirov.cz", "futsalhavirov.cz"].includes(url.hostname);
    } catch { return false; }
  };

  function validateData(data) {
    if (data?.schemaVersion !== 1 || !validSeason(data.season) || typeof data.caption !== "string" || typeof data.competition !== "string"
      || !Number.isFinite(Date.parse(data.updatedAt)) || !officialUrl(data.sourceUrl)
      || !Array.isArray(data.standings) || data.standings.length < 2 || !Array.isArray(data.matches)) throw new Error("Neplatná ligová data.");
    const teams = new Set();
    for (const row of data.standings) {
      if (typeof row.team !== "string" || !row.team.trim() || teams.has(normalize(row.team)) || !Number.isInteger(row.rank) || row.rank < 1
        || !["played", "won", "drawn", "lost", "wonOnPenalties", "lostOnPenalties", "goalsFor", "goalsAgainst", "points"].every((key) => nonnegative(row[key]))) throw new Error("Neplatná ligová tabulka.");
      teams.add(normalize(row.team));
    }
    if (!teams.has("invictus2011")) throw new Error("V tabulce chybí Invictus.");
    for (const match of data.matches) {
      const hasScore = nonnegative(match.homeScore) && nonnegative(match.awayScore);
      const noScore = match.homeScore === null && match.awayScore === null;
      if (!Number.isFinite(Date.parse(match.start)) || !/(Z|[+-]\d{2}:\d{2})$/.test(match.start)
        || typeof match.home !== "string" || typeof match.away !== "string" || (!isInvictus(match.home) && !isInvictus(match.away))
        || !officialUrl(match.url) || (!hasScore && !noScore) || !["played", "scheduled", "postponed", "cancelled"].includes(match.status)
        || (match.status === "played" && !hasScore) || (match.status === "scheduled" && !noScore)) throw new Error("Neplatný zápas.");
    }
    const validatePlayers = (players) => {
      if (!Array.isArray(players) || !players.length) throw new Error("Chybí hráčské statistiky.");
      for (const player of players) {
        if (typeof player.name !== "string" || !player.name.trim() || !officialUrl(player.profile)
          || !["matches", "goals", "yellow", "red"].every((key) => nonnegative(player[key]))) throw new Error("Neplatná hráčská statistika.");
      }
    };
    validatePlayers(data.players);
    if (!data.seasonStats || typeof data.seasonStats !== "object" || !data.seasonStats[data.season]) throw new Error("Chybí sezonní součty.");
    for (const [season, record] of Object.entries(data.seasonStats)) {
      if (!validSeason(season) || !Number.isFinite(Date.parse(record.updatedAt)) || !record.team || !isInvictus(record.team.team)
        || !["played", "goalsFor", "goalsAgainst", "points"].every((key) => nonnegative(record.team[key]))) throw new Error("Neplatné sezonní součty.");
      validatePlayers(record.players);
    }
    return data;
  }

  function currentMatches(data, now = Date.now()) {
    return {
      results: data.matches.filter((match) => match.status === "played" && Date.parse(match.start) <= now).sort((a, b) => Date.parse(b.start) - Date.parse(a.start)),
      upcoming: data.matches.filter((match) => match.status === "scheduled" && Date.parse(match.start) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    };
  }

  const logos = new Map([
    ["DYNAMO Šumbark", "dynamo-sumbark"], ["FK Slavoj Houfnice", "fk-slavoj-houfnice"],
    ["FO3 Havířov", "fo3-havirov"], ["Slovan Havířov", "slovan-havirov"], ["Tinder Surprise", "tinder-surprise"]
  ].map(([team, filename]) => [normalize(team), `assets/teams/${filename}.png`]));

  function matchCenterData(base, snapshot, now = Date.now()) {
    if (!base) return null;
    if (!snapshot) return {
      ...base, updatedAt: null, nextMatch: null,
      recentResultsSeason: base.recentResultsTitle.match(/20\d{2}\/\d{2}/)?.[0] || base.season,
      status: { label: "Ligová data nejsou dostupná", text: "Aktuální rozpis ověř na oficiálním webu ligy." },
      pending: { ...base.pending, kicker: "Havířovská futsalová liga", title: "Aktuální rozpis není k dispozici", description: "Automatická synchronizace zatím neposkytla platná data. Termíny utkání ověř na oficiálním webu ligy.", officialUrl: SOURCE }
    };
    const { results, upcoming } = currentMatches(snapshot, now);
    const team = snapshot.standings.find((row) => isInvictus(row.team));
    const opponent = (match) => {
      const name = isInvictus(match.home) ? match.away : match.home;
      return { name, logo: logos.get(normalize(name)) || null };
    };
    const next = upcoming[0];
    return {
      ...base, season: snapshot.season, updatedAt: snapshot.updatedAt,
      status: { label: `HFL · ${snapshot.season}`, text: `${team.rank}. místo · ${team.points} bodů · ${team.played} zápasů` },
      pending: { ...base.pending, kicker: `HFL · ${snapshot.season}`, title: "Čekáme na další utkání", description: "Oficiální rozpis nyní neobsahuje další nadcházející utkání Invictusu. Nový termín se zobrazí po jeho zveřejnění ligou.", officialUrl: snapshot.sourceUrl },
      nextMatch: next ? {
        start: next.start, competition: snapshot.competition, isHome: isInvictus(next.home),
        opponent: opponent(next), venue: { name: next.venue }, officialUrl: next.url
      } : null,
      recentResultsTitle: `HFL · ${snapshot.season}`, recentResultsSeason: snapshot.season,
      resultsUpdatedAt: snapshot.updatedAt, resultsSourceUrl: snapshot.sourceUrl,
      seasonArchiveUrl: "havirovska-liga.html#aktualni-sezona",
      recentResults: results.slice(0, 5).map((match) => ({
        start: match.start, competition: snapshot.competition, isHome: isInvictus(match.home), opponent: opponent(match),
        invictusScore: isInvictus(match.home) ? match.homeScore : match.awayScore,
        opponentScore: isInvictus(match.home) ? match.awayScore : match.homeScore
      }))
    };
  }

  function element(tag, value, className) {
    const node = root.document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function createTable(headers, caption) {
    const wrapper = element("div", undefined, "hfl-table-scroll");
    wrapper.tabIndex = 0;
    wrapper.setAttribute("role", "region");
    wrapper.setAttribute("aria-label", caption);
    const table = element("table", undefined, "league-data-table hfl-data-table");
    table.append(element("caption", caption, "sr-only"));
    const head = element("thead");
    const row = element("tr");
    for (const label of headers) {
      const cell = element("th", label);
      cell.scope = "col";
      row.append(cell);
    }
    head.append(row);
    const body = element("tbody");
    table.append(head, body);
    wrapper.append(table);
    return { wrapper, body };
  }

  function standingsTable(data) {
    const penalties = data.standings.some((row) => row.wonOnPenalties || row.lostOnPenalties);
    const labels = penalties ? ["Poř.", "Tým", "Z", "V", "VP", "R", "PP", "P", "Skóre", "Body"] : ["Poř.", "Tým", "Z", "V", "R", "P", "Skóre", "Body"];
    const { wrapper, body } = createTable(labels, data.caption);
    for (const item of data.standings) {
      const row = element("tr", undefined, isInvictus(item.team) ? "is-invictus" : "");
      const name = element("th", item.team);
      name.scope = "row";
      row.append(element("td", `${item.rank}.`), name);
      const values = penalties ? [item.played, item.won, item.wonOnPenalties, item.drawn, item.lostOnPenalties, item.lost] : [item.played, item.won, item.drawn, item.lost];
      for (const value of [...values, `${item.goalsFor}:${item.goalsAgainst}`, item.points]) row.append(element("td", value));
      body.append(row);
    }
    return wrapper;
  }

  const dateTime = new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Prague" });
  function matchesTable(matches, upcoming) {
    if (!matches.length) return element("p", upcoming ? "Další utkání zatím není v oficiálním rozpisu zveřejněno." : "V tomto ročníku zatím nejsou zveřejněné výsledky Invictusu.", "hfl-empty");
    const { wrapper, body } = createTable(upcoming ? ["Termín", "Domácí", "Hosté", "Místo"] : ["Termín", "Domácí", "Skóre", "Hosté"], upcoming ? "Příští zápasy Invictusu" : "Poslední výsledky Invictusu");
    for (const item of matches.slice(0, upcoming ? 6 : 10)) {
      const row = element("tr");
      const date = element("td");
      const link = element("a", dateTime.format(new Date(item.start)));
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener";
      date.append(link);
      row.append(date, element("td", item.home));
      if (!upcoming) row.append(element("td", `${item.homeScore}:${item.awayScore}`));
      row.append(element("td", item.away));
      if (upcoming) row.append(element("td", item.venue || "Bude doplněno"));
      body.append(row);
    }
    return wrapper;
  }

  function playersTable(data) {
    const { wrapper, body } = createTable(["Hráč", "Zápasy", "Góly", "ŽK", "ČK"], `Hráčské statistiky Invictusu ${data.season}`);
    const players = [...data.players].sort((a, b) => b.goals - a.goals || b.matches - a.matches || a.name.localeCompare(b.name, "cs"));
    for (const player of players) {
      const row = element("tr");
      const name = element("th");
      name.scope = "row";
      const link = element("a", player.name);
      link.href = player.profile;
      link.target = "_blank";
      link.rel = "noopener";
      name.append(link);
      row.append(name, ...["matches", "goals", "yellow", "red"].map((key) => element("td", player[key])));
      body.append(row);
    }
    return wrapper;
  }

  function renderDashboards(data, cached = false) {
    for (const section of root.document.querySelectorAll("[data-hfl-live]")) {
      const status = section.querySelector("[data-hfl-status]");
      section.setAttribute("aria-busy", "false");
      if (!data) {
        status.textContent = "Aktuální ligová data se zatím nepodařilo načíst. Tabulku a rozpis najdeš na oficiálním webu ligy.";
        continue;
      }
      section.querySelector("[data-hfl-caption]").textContent = data.caption;
      const old = Date.now() - Date.parse(data.updatedAt) > 48 * 60 * 60 * 1000;
      status.textContent = `${cached || old ? "Poslední dostupná data" : "Načteno z ligového webu"}: ${dateTime.format(new Date(data.updatedAt))}`;
      section.querySelector("[data-hfl-standings]").replaceChildren(standingsTable(data));
      const { results, upcoming } = currentMatches(data);
      section.querySelector("[data-hfl-upcoming]")?.replaceChildren(matchesTable(upcoming, true));
      section.querySelector("[data-hfl-results]")?.replaceChildren(matchesTable(results, false));
      section.querySelector("[data-hfl-players]")?.replaceChildren(playersTable(data));
    }
  }

  async function loadData() {
    for (const url of [REMOTE, new URL("data/hfl.json", SCRIPT_URL || root.location.href).href]) {
      const controller = new AbortController();
      const timeout = root.setTimeout(() => controller.abort(), 5000);
      try {
        const response = await root.fetch(url, { signal: controller.signal, cache: "no-cache", credentials: "omit" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = validateData(await response.json());
        try { root.localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch { /* Optional browser cache. */ }
        renderDashboards(data);
        return data;
      } catch { /* Try the published snapshot, then the last valid browser cache. */ }
      finally { root.clearTimeout(timeout); }
    }
    let cached = null;
    try { cached = validateData(JSON.parse(root.localStorage.getItem(CACHE_KEY))); } catch { /* No valid snapshot is available. */ }
    renderDashboards(cached, true);
    return cached;
  }

  const api = { validateData, currentMatches, matchCenterData };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root.document) {
    root.HFL = api;
    api.ready = loadData();
    if (SCRIPT_URL) {
      const script = root.document.createElement("script");
      script.src = new URL("hfl-statistics.js?v=hfl-daily-v1", SCRIPT_URL).href;
      script.async = true;
      root.document.head.append(script);
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
