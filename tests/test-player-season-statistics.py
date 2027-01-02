"""Check report-derived season rows, available totals and published player profiles."""
import functools
import http.server
import json
import os
import sys
import threading
from collections import defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEYS = ("matches", "goals", "yellow", "red")
reports = json.loads((ROOT / "data/match-records-2026-27.json").read_text(encoding="utf-8"))
CURRENT = defaultdict(lambda: [0, 0, 0, 0])
team_goals = 0
for match in reports["matches"]:
    own = "home" if match["home"]["id"] == "invictus-2011" else "away"
    team_goals += match["score"][own]
    for player in match[own + "Players"]:
        stats = CURRENT[player["name"]]
        for i, value in enumerate((1, player["goals"], player["yellowCards"], player["redCards"])):
            stats[i] += value
source = (ROOT / "players-data.js").read_text(encoding="utf-8")
players, _ = json.JSONDecoder().raw_decode(source.split("=", 1)[1].lstrip())
active = [p for p in players if not p.get("hidden", False)]
assert active
through = max(m["start"] for m in reports["matches"])[:10]
year, month, day = map(int, through.split("-"))
through_label = f"{day}. {month}. {year}"
TOTALS = {}
for player in active:
    name = player["name"]
    rows = [r for r in player["breakdown"] if r["season"] == reports["season"] and r["team"] == "Invictus 2011"]
    assert len(rows) == 1, name
    assert tuple(rows[0][k] for k in KEYS) == tuple(CURRENT[name]), name
    assert rows[0]["current"] and rows[0]["source"] == "club-match-records"
    TOTALS[name] = tuple(sum(r[k] for r in player["breakdown"]) for k in KEYS)
    assert tuple(player[k] for k in KEYS) == TOTALS[name], name
    profile = (ROOT / "hraci" / (player["slug"] + ".html")).read_text(encoding="utf-8")
    assert profile.count('data-current-season="true"') == 1, name
    assert through_label in profile
    assert "Dosud doložena sezona" in profile if player["statsCoverage"] == "current-season-only" else "Součet dostupné evidence" in profile
season = json.loads((ROOT / "data/player-season-2026-27.json").read_text(encoding="utf-8"))
assert season["matchCount"] == len(reports["matches"]) and season["teamGoals"] == team_goals
assert season["throughDate"] == through
assert sum(p["goals"] for p in season["players"]) == team_goals
for player in season["players"]:
    assert tuple(player[k] for k in KEYS) == tuple(CURRENT[player["name"]])
history_source = (ROOT / "historical-stats.js").read_text(encoding="utf-8")
history, _ = json.JSONDecoder().raw_decode(history_source.split("const historicalStats = ", 1)[1])
rankings = {r["key"]: r for r in history["rankings"]}
baseline = json.loads((ROOT / "data/club-rankings-baseline.json").read_text(encoding="utf-8"))
for ranking in baseline["data"]["rankings"]:
    key = ranking["key"]
    expected = {p["name"]: p["value"] for p in ranking["rows"]}
    for player in players:
        old = [r for r in player.get("breakdown", []) if r["team"] == "Invictus 2011" and r["season"] != reports["season"]]
        if old:
            expected.setdefault(player["name"], sum(r[key] for r in old))
    for name, stats in CURRENT.items():
        expected[name] = expected.get(name, 0) + stats[KEYS.index(key)]
    actual = rankings[key]["rows"]
    assert len(actual) == min(10, len(expected))
    assert len({p["name"] for p in actual}) == len(actual)
    assert [p["value"] for p in actual] == sorted((p["value"] for p in actual), reverse=True)
    for player in actual:
        assert player["value"] == expected[player["name"]]
    others = [v for k, v in expected.items() if k not in {p["name"] for p in actual}]
    assert not others or actual[-1]["value"] >= max(others)
print(f"Data: {len(active)} current rows, available totals, discipline and club rankings passed.")
if "--data-only" in sys.argv:
    sys.exit(0)

from playwright.sync_api import sync_playwright

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT))
)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:" + str(server.server_port)
PREVIEWS = Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "invictus-player-statistics-previews"
PREVIEWS.mkdir(parents=True, exist_ok=True)
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        errors = []
        for width in (320, 390, 1440):
            context = browser.new_context(viewport={"width": width, "height": 900}, timezone_id="Europe/Prague")
            context.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(BASE) else route.abort())
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            for player in active:
                page.goto(BASE + "/hraci/" + player["slug"] + ".html", wait_until="networkidle")
                assert page.locator(".player-profile-stats strong").all_text_contents() == [str(v) for v in TOTALS[player["name"]]]
                row = page.locator('tr[data-current-season="true"]')
                assert row.count() == 1
                assert row.locator("td").all_text_contents() == [reports["season"]] + [str(v) for v in CURRENT[player["name"]]]
                assert through_label in page.locator(".player-profile-note").inner_text()
                assert page.locator('.player-profile-note a[href="../sezona-2026-27.html"]').count() == 1
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (width, player["slug"])
                if (width, player["slug"]) in ((390, "petr-zalesak"), (1440, "nicolas-adamcik")):
                    page.screenshot(path=str(PREVIEWS / (player["slug"] + "-" + str(width) + ".png")), full_page=True)
            for path in ("index.html#soupiska", "soupiska.html"):
                page.goto(BASE + "/" + path, wait_until="networkidle")
                for name in ("Petr Zálešák", "Nicolas Adamčík"):
                    page.evaluate("(name) => openPlayer(window.playersData.find(p => p.name === name), null)", name)
                    assert page.locator("#modal-matches").inner_text() == str(TOTALS[name][0])
                    assert page.locator("#modal-seasons tr[data-current-season]").count() == 1
                    assert "2026/27" in page.locator("#modal-statistics-note").inner_text()
                    page.locator(".modal-close").click()
            context.close()
        # Verify the generated fallback and the JavaScript-rendered ranking agree.
        for javascript in (False, True):
            context = browser.new_context(java_script_enabled=javascript, viewport={"width": 1440, "height": 900})
            context.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(BASE) else route.abort())
            page = context.new_page()
            for path in ("index.html#historie", "historie.html"):
                page.goto(BASE + "/" + path, wait_until="networkidle")
                if path.startswith("index.html"):
                    assert page.locator("[data-record-matches-value]").inner_text() == str(rankings["matches"]["rows"][0]["value"])
                    assert page.locator("[data-record-goals-value]").inner_text() == str(rankings["goals"]["rows"][0]["value"])
                cards = page.locator(".history-ranking-card")
                assert cards.count() == 2
                for index, key in enumerate(("matches", "goals")):
                    rows = cards.nth(index).locator("tbody tr")
                    assert rows.count() == 10
                    for i, expected in enumerate(rankings[key]["rows"]):
                        assert rows.nth(i).locator("th").inner_text() == expected["name"]
                        assert rows.nth(i).locator("td").last.inner_text() == str(expected["value"])
                if javascript and path == "historie.html":
                    page.locator("[data-history-leaderboards-grid]").screenshot(path=str(PREVIEWS / "club-rankings-1440.png"))
            context.close()
        browser.close()
        assert not errors, errors
        print(f"Browser: {len(active)} profiles and modals at 320/390/1440, plus rankings with and without JavaScript passed.")
finally:
    server.shutdown()
