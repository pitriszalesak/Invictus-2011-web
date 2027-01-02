"""Verify the eight match reports are counted once in every player profile."""
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEYS = ("matches", "goals", "yellow", "red")
CURRENT = {
    "David Vallo": (6, 2, 1, 0), "Filip Hrbek": (0, 0, 0, 0),
    "Jakub Malý": (8, 2, 1, 0), "Jakub Mojzeš": (8, 0, 0, 0),
    "Jakub Čespiva": (8, 2, 0, 0), "Ján Štromp": (2, 1, 0, 0),
    "Martin Myšák": (4, 1, 0, 0), "Petr Zálešák": (7, 3, 3, 1),
    "Dominik Soukop": (8, 2, 1, 0), "Dominik Stebel": (8, 0, 0, 0),
    "Nicolas Adamčík": (6, 1, 0, 0),
}
TOTALS = {
    "David Vallo": (60, 23, 3, 0), "Filip Hrbek": (30, 0, 5, 0),
    "Jakub Malý": (71, 9, 5, 0), "Jakub Mojzeš": (80, 1, 0, 0),
    "Jakub Čespiva": (67, 34, 4, 0), "Ján Štromp": (10, 10, 1, 0),
    "Martin Myšák": (20, 4, 2, 0), "Petr Zálešák": (70, 26, 12, 2),
    "Dominik Soukop": (8, 2, 1, 0), "Dominik Stebel": (8, 0, 0, 0),
    "Nicolas Adamčík": (6, 1, 0, 0),
}
source = (ROOT / "players-data.js").read_text(encoding="utf-8")
players, _ = json.JSONDecoder().raw_decode(source.split("=", 1)[1].lstrip())
active = [p for p in players if not p.get("hidden", False)]
assert {p["name"] for p in active} == set(CURRENT)
for player in active:
    name = player["name"]
    rows = [r for r in player["breakdown"] if r["season"] == "2026/27" and r["team"] == "Invictus 2011"]
    assert len(rows) == 1, name
    assert tuple(rows[0][k] for k in KEYS) == CURRENT[name], name
    assert rows[0]["current"] and rows[0]["source"] == "club-match-records"
    assert tuple(player[k] for k in KEYS) == TOTALS[name], name
    assert tuple(sum(r[k] for r in player["breakdown"]) for k in KEYS) == TOTALS[name], name
    profile = (ROOT / "hraci" / (player["slug"] + ".html")).read_text(encoding="utf-8")
    assert profile.count('data-current-season="true"') == 1, name
    assert "18. 12. 2026" in profile
    assert "Dosud doložena sezona" in profile if player["statsCoverage"] == "current-season-only" else "Součet dostupné evidence" in profile
season = json.loads((ROOT / "data/player-season-2026-27.json").read_text(encoding="utf-8"))
assert season["matchCount"] == 8 and season["teamGoals"] == 14
assert sum(p["goals"] for p in season["players"]) == 14
assert sum(p["red"] for p in season["players"]) == 1  # second-yellow expulsion counted once
assert next(p for p in season["players"] if p["name"] == "Dominik Bartoň")["matches"] == 4
history_source = (ROOT / "historical-stats.js").read_text(encoding="utf-8")
history, _ = json.JSONDecoder().raw_decode(history_source.split("const historicalStats = ", 1)[1])
rankings = {r["key"]: r for r in history["rankings"]}
assert [(p["name"], p["value"]) for p in rankings["matches"]["rows"][:5]] == [
    ("Jakub Malý", 96), ("Jakub Mojzeš", 95), ("David Vallo", 84),
    ("Petr Zálešák", 84), ("Jakub Čespiva", 78)]
assert [(p["name"], p["value"]) for p in rankings["goals"]["rows"][:5]] == [
    ("Jakub Čespiva", 56), ("David Vallo", 44), ("Petr Zálešák", 31),
    ("Tomáš Malý", 25), ("Jakub Malý", 23)]
print("Data: all 11 current rows, available totals, discipline and club rankings passed.")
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
                assert row.locator("td").all_text_contents() == ["2026/27"] + [str(v) for v in CURRENT[player["name"]]]
                assert "18. 12. 2026" in page.locator(".player-profile-note").inner_text()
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
                    assert page.locator("[data-record-matches-value]").inner_text() == "96"
                    assert page.locator("[data-record-goals-value]").inner_text() == "56"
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
        print("Browser: 11 profiles and modals at 320/390/1440, plus rankings with and without JavaScript passed.")
finally:
    server.shutdown()
