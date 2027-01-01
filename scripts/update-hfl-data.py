#!/usr/bin/env python3
"""Download public HFL standings and Invictus fixtures without extra dependencies."""

import argparse
import json
import os
import re
import sys
import tempfile
import time
import unicodedata
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zoneinfo import ZoneInfo

SOURCE_URL = "https://www.futsalhavirov.cz/klub/invictus-2011/"
PRAGUE = ZoneInfo("Europe/Prague")
TEAM = "Invictus 2011"


class SourceError(ValueError):
    pass


class OfficialRedirects(HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        official_link(new_url)
        return super().redirect_request(request, response, code, message, headers, new_url)


def normalize(value):
    value = unicodedata.normalize("NFKD", value).casefold()
    return re.sub(r"[^a-z0-9]", "", value)


def clean(value):
    return " ".join(value.split())


class Tables(HTMLParser):
    """Keep table headings, cells, links and machine-readable event dates."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []
        self.table = self.row = self.cell = None
        self.heading = None
        self.last_heading = ""
        self.in_head = False
        self.ignored = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("script", "style"):
            self.ignored += 1
        if re.fullmatch(r"h[1-6]", tag) or tag == "caption":
            self.heading = []
        if tag == "table":
            self.table = {"caption": self.last_heading, "rows": []}
            self.tables.append(self.table)
        elif tag == "thead":
            self.in_head = True
        elif tag == "tr" and self.table is not None:
            self.row = {"head": self.in_head, "cells": []}
            self.table["rows"].append(self.row)
        elif tag in ("th", "td") and self.row is not None:
            self.cell = {"text": [], "links": [], "dates": [], "tag": tag}
            self.row["cells"].append(self.cell)
        if self.cell is not None:
            if tag == "a" and attrs.get("href"):
                self.cell["links"].append(attrs["href"])
            if attrs.get("datetime"):
                self.cell["dates"].append(attrs["datetime"])

    def handle_data(self, value):
        if self.ignored:
            return
        if self.heading is not None:
            self.heading.append(value)
        if self.cell is not None:
            self.cell["text"].append(value)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.ignored = max(0, self.ignored - 1)
        if re.fullmatch(r"h[1-6]", tag) or tag == "caption":
            if self.heading is not None:
                self.last_heading = clean(" ".join(self.heading))
                if tag == "caption" and self.table is not None:
                    self.table["caption"] = self.last_heading
                self.heading = None
        if tag in ("th", "td"):
            self.cell = None
        elif tag == "tr":
            self.row = None
        elif tag == "thead":
            self.in_head = False
        elif tag == "table":
            self.table = self.row = self.cell = None


def table_rows(table):
    headers = None
    rows = []
    for row in table["rows"]:
        cells = row["cells"]
        if not cells:
            continue
        if headers is None and (row["head"] or all(c["tag"] == "th" for c in cells)):
            headers = [normalize(" ".join(c["text"])) for c in cells]
        else:
            rows.append(cells)
    return headers or [], rows


def column(headers, *names):
    return next((i for i, header in enumerate(headers) if header in names), None)


def text(cell):
    return clean(" ".join(cell["text"]))


def integer(value):
    if not re.fullmatch(r"\d+\.?", value):
        raise SourceError(f"Neplatné číslo v tabulce: {value!r}")
    return int(value.rstrip("."))


def official_link(value):
    url = urljoin(SOURCE_URL, value)
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.hostname not in ("www.futsalhavirov.cz", "futsalhavirov.cz"):
        raise SourceError("Odkaz ve zdroji nevede na oficiální web ligy.")
    return url


def parse_standings(tables, season):
    year, short_end = season.split("/")
    season_pattern = rf"(?<!\d){year}\s*[/–-]\s*(?:20)?{short_end}(?!\d)"
    candidates = []
    for table in tables:
        if not re.search(season_pattern, table["caption"]):
            continue
        headers, rows = table_rows(table)
        indices = {
            "team": column(headers, "klub", "tym", "druzstvo", "team"),
            "played": column(headers, "z", "zapasy", "played"),
            "won": column(headers, "v", "vyhry", "w"),
            "drawn": column(headers, "r", "remizy", "d"),
            "lost": column(headers, "p", "prohry", "l"),
            "goals": column(headers, "g", "skore", "goly", "score"),
            "points": column(headers, "b", "body", "pts"),
        }
        if any(value is None for value in indices.values()):
            continue
        penalties = {"wonOnPenalties": column(headers, "vp"), "lostOnPenalties": column(headers, "pp")}
        standings = []
        for cells in rows:
            if len(cells) != len(headers):
                raise SourceError("Neúplný řádek ligové tabulky.")
            row = {key: integer(text(cells[index])) for key, index in indices.items() if key not in ("team", "goals")}
            row.update({key: integer(text(cells[index])) if index is not None else 0 for key, index in penalties.items()})
            row["rank"] = integer(text(cells[0]))
            row["team"] = text(cells[indices["team"]])
            goals = re.fullmatch(r"(\d+)\s*[:–-]\s*(\d+)", text(cells[indices["goals"]]))
            if not goals:
                raise SourceError("Neplatné skóre v tabulce.")
            row["goalsFor"], row["goalsAgainst"] = map(int, goals.groups())
            if row["rank"] < 1 or not row["team"] or row["played"] != sum(row[k] for k in ("won", "drawn", "lost", "wonOnPenalties", "lostOnPenalties")):
                raise SourceError("Nesouhlasí počet odehraných zápasů v ligové tabulce.")
            standings.append(row)
        teams = [normalize(row["team"]) for row in standings]
        if normalize(TEAM) not in teams:
            continue
        if len(standings) < 2 or len(set(teams)) != len(teams):
            raise SourceError("Ligová tabulka je prázdná, duplicitní nebo v ní chybí Invictus.")
        candidates.append((table["caption"], standings))
    if len(candidates) != 1:
        raise SourceError(f"Nenalezena jednoznačná tabulka ročníku {season}; původní data zůstávají zachována.")
    return candidates[0]


def event_start(date_cell, time_cell):
    candidates = date_cell["dates"] + [text(date_cell)]
    for value in candidates:
        match = re.search(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})?", value)
        if match:
            start = datetime.fromisoformat(match[0].replace("Z", "+00:00"))
            return start.replace(tzinfo=PRAGUE) if start.tzinfo is None else start.astimezone(PRAGUE)
    day = re.search(r"(?<!\d)(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?!\d)", text(date_cell))
    clock = re.search(r"(?<!\d)(\d{1,2}):(\d{2})(?::\d{2})?", text(time_cell))
    if not day or not clock:
        raise SourceError("U zápasu chybí jednoznačný termín.")
    return datetime(int(day[3]), int(day[2]), int(day[1]), int(clock[1]), int(clock[2]), tzinfo=PRAGUE)


def parse_matches(tables, season):
    year = int(season[:4])
    begin = datetime(year, 7, 1, tzinfo=PRAGUE)
    end = datetime(year + 1, 7, 1, tzinfo=PRAGUE)
    matches = {}
    event_tables = 0
    for table in tables:
        headers, rows = table_rows(table)
        home, away = column(headers, "domaci", "home"), column(headers, "hoste", "away")
        date = column(headers, "datum", "date")
        result = column(headers, "vysledky", "vysledek", "results", "result")
        clock = column(headers, "cas", "casvysl", "casvysledek", "time")
        venue = column(headers, "hriste", "misto", "hala", "venue")
        if home is None or away is None or date is None or (result is None and clock is None):
            continue
        event_tables += 1
        for cells in rows:
            if len(cells) != len(headers):
                raise SourceError("Neúplný řádek rozpisu zápasů.")
            home_name, away_name = text(cells[home]), text(cells[away])
            if normalize(TEAM) not in (normalize(home_name), normalize(away_name)):
                continue
            start = event_start(cells[date], cells[clock if clock is not None else date])
            if not begin <= start < end:
                continue
            score_cell = cells[result if result is not None else clock]
            score_text = text(score_cell)
            # A time in the combined Time/Result column must never become a score.
            score = None if result is None and re.fullmatch(r"\d{1,2}:\d{2}(?::\d{2})?(?:\d{1,2}:\d{2})?", score_text) else re.fullmatch(r"(\d+)\s*[-–:]\s*(\d+)", score_text)
            row_text = normalize(" ".join(text(cell) for cell in cells))
            status = "cancelled" if "zruseno" in row_text else "postponed" if "odlozeno" in row_text else "played" if score else "scheduled"
            link = next(iter(cells[date]["links"]), SOURCE_URL)
            match = {
                "start": start.isoformat(), "home": home_name, "away": away_name,
                "homeScore": int(score[1]) if score else None,
                "awayScore": int(score[2]) if score else None,
                "status": status, "url": official_link(link),
                "venue": text(cells[venue]) if venue is not None and normalize(text(cells[venue])) not in ("na", "") else None,
            }
            key = (start.isoformat(), normalize(home_name), normalize(away_name))
            previous = matches.get(key)
            if previous and previous["status"] == "played":
                if score and (previous["homeScore"], previous["awayScore"]) != (match["homeScore"], match["awayScore"]):
                    raise SourceError("Zdroj obsahuje dva různé výsledky stejného zápasu.")
                continue
            matches[key] = match
    if not event_tables:
        raise SourceError("Ve zdroji chybí rozpis a výsledky; původní data zůstávají zachována.")
    return sorted(matches.values(), key=lambda match: match["start"])


def infer_season(tables, now):
    seasons = set()
    for table in tables:
        headers, rows = table_rows(table)
        match = re.search(r"(?<!\d)(20\d{2})\s*[/–-]\s*(?:20)?(\d{2})(?!\d)", table["caption"])
        if match and column(headers, "body", "b", "pts") is not None and any(normalize(TEAM) in [normalize(text(cell)) for cell in row] for row in rows):
            if (int(match[1]) + 1) % 100 == int(match[2]):
                seasons.add(f"{match[1]}/{match[2]}")
    if not seasons:
        raise SourceError("Zdroj neobsahuje aktuální ročník soutěže.")
    today = now.astimezone(PRAGUE)
    current_year = today.year - (today.month < 7)
    eligible = [season for season in seasons if int(season[:4]) <= current_year]
    return max(eligible or seasons)


def parse_players(tables):
    players = {}
    for table in tables:
        headers, rows = table_rows(table)
        name = column(headers, "hrac", "jmenoaprijmeni", "player")
        indices = {"matches": column(headers, "z", "zapasy"), "goals": column(headers, "g", "goly"), "yellow": column(headers, "zk", "zlutekarty"), "red": column(headers, "ck", "cervenekarty")}
        if name is None or any(index is None for index in indices.values()):
            continue
        for cells in rows:
            if len(cells) != len(headers):
                raise SourceError("Neúplný řádek hráčské statistiky.")
            link = next((link for link in cells[name]["links"] if "/hrac/" in link), None)
            if not link or not text(cells[name]):
                raise SourceError("U hráče chybí oficiální profil.")
            profile = official_link(link)
            row = {"name": text(cells[name]), "profile": profile, **{key: integer(text(cells[index])) for key, index in indices.items()}}
            if profile in players and players[profile] != row:
                raise SourceError("Zdroj obsahuje rozporné hráčské statistiky.")
            players[profile] = row
    if not players:
        raise SourceError("Ve zdroji chybí ověřitelná hráčská statistika.")
    return list(players.values())


def enrich_player_metadata(players, path=Path("players-data.js")):
    if not path.exists():
        return
    content = path.read_text(encoding="utf-8-sig")
    assignment = re.search(r"window\.playersData\s*=\s*", content)
    if not assignment:
        return
    legacy, _ = json.JSONDecoder().raw_decode(content[assignment.end():])
    known = {normalize(player["name"]): player for player in legacy}
    for player in players:
        original = known.get(normalize(player["name"]), {})
        image = original.get("image")
        if image and re.fullmatch(r"[a-zA-Z0-9._-]+\.(?:png|jpe?g|webp)", image):
            player["image"] = image
        old_rows = [row for row in original.get("breakdown", []) if normalize(row.get("team", "")) == normalize(TEAM) and row.get("season", "9999")[:4] <= "2025"]
        player["baselineMatches"] = sum(row.get("matches", 0) for row in old_rows)
        player["baselineGoals"] = sum(row.get("goals", 0) for row in old_rows)


def build_snapshot(html, season="auto", now=None):
    now = now or datetime.now(timezone.utc)
    parser = Tables()
    parser.feed(html)
    if season == "auto":
        season = infer_season(parser.tables, now)
    if not re.fullmatch(r"20\d{2}/\d{2}", season) or (int(season[:4]) + 1) % 100 != int(season[-2:]):
        raise SourceError("Neplatný ročník soutěže.")
    caption, standings = parse_standings(parser.tables, season)
    players = parse_players(parser.tables)
    enrich_player_metadata(players)
    updated = now.isoformat(timespec="seconds")
    return {
        "schemaVersion": 1,
        "season": season,
        "competition": "Havířovská futsalová liga",
        "caption": caption,
        "sourceUrl": SOURCE_URL,
        "updatedAt": updated,
        "standings": standings,
        "matches": parse_matches(parser.tables, season),
        "players": players,
        "seasonStats": {season: {"updatedAt": updated, "team": next(row for row in standings if normalize(row["team"]) == normalize(TEAM)), "players": players}},
    }


def download_source(url=SOURCE_URL):
    request = Request(official_link(url), headers={"User-Agent": "Invictus2011WebsiteUpdater/1.0 (+https://invictus2011.cz)"})
    for attempt in range(3):
        try:
            with build_opener(OfficialRedirects()).open(request, timeout=20) as response:
                raw = response.read(4_000_001)
                if len(raw) > 4_000_000:
                    raise SourceError("Odpověď ligového webu je příliš velká.")
                return raw.decode(response.headers.get_content_charset() or "utf-8-sig")
        except (OSError, UnicodeError) as error:
            if attempt == 2:
                raise SourceError(f"Ligový web není dostupný: {error}") from error
            time.sleep(2 ** attempt)


def refresh(output, season):
    output = Path(output)
    previous = None
    if output.exists():
        try:
            previous = json.loads(output.read_text(encoding="utf-8"))
        except (ValueError, OSError):
            pass
    snapshot = build_snapshot(download_source(), season)
    if isinstance(previous, dict) and previous.get("sourceUrl") == SOURCE_URL:
        old_seasons = {key: value for key, value in previous.get("seasonStats", {}).items() if re.fullmatch(r"20\d{2}/\d{2}", key) and key != snapshot["season"]}
        snapshot["seasonStats"] = {**old_seasons, **snapshot["seasonStats"]}
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent, delete=False) as handle:
            temporary = handle.name
            json.dump(snapshot, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
        os.replace(temporary, output)
    finally:
        if temporary and os.path.exists(temporary):
            os.unlink(temporary)
    return snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--season", default="auto")
    parser.add_argument("--output", type=Path, default=Path("data/hfl.json"))
    parser.add_argument("--inspect", action="store_true", help="Inspect public source table headings without publishing data.")
    args = parser.parse_args()
    try:
        if args.inspect:
            tables = Tables()
            tables.feed(download_source())
            links = set()
            for table in tables.tables:
                headers, rows = table_rows(table)
                print(json.dumps({"caption": table["caption"], "headers": headers, "rows": len(rows)}, ensure_ascii=False))
                for cells in rows:
                    for cell in cells:
                        links.update(official_link(link) for link in cell["links"] if "/hrac/" in link)
            profile = next((link for link in sorted(links) if "petr-zalesak" in link), next(iter(sorted(links)), None))
            if profile:
                print("Player source:", profile)
                player_tables = Tables()
                player_tables.feed(download_source(profile))
                for table in player_tables.tables:
                    headers, rows = table_rows(table)
                    if any(header in ("sezona", "sezony", "season") for header in headers):
                        print(json.dumps({"caption": table["caption"], "headers": headers, "sample": [[text(cell) for cell in row] for row in rows[:3]]}, ensure_ascii=False))
            return 0
        snapshot = refresh(args.output, args.season)
    except (OSError, ValueError) as error:
        print(f"Aktualizace HFL selhala: {error}", file=sys.stderr)
        return 1
    print(f"HFL {snapshot['season']}: {len(snapshot['standings'])} týmů, {len(snapshot['matches'])} zápasů. Data uložena do {args.output}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
