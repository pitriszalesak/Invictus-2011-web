"""Verify the supplied reports and the usable public match pages."""
import functools
import hashlib
import http.server
import json
import os
import threading
from collections import defaultdict
from pathlib import Path
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "data/match-records-2026-27.json").read_text(encoding="utf-8"))
MATCHES = sorted(DATA["matches"], key=lambda item: item["start"])
GRAPHICS = json.loads((ROOT / "data/matchday-graphics.json").read_text(encoding="utf-8"))["days"]
GRAPHIC_MATCHES = {match_id for day in GRAPHICS for match_id in day["matchIds"]}
assert MATCHES
assert len({m["id"] for m in MATCHES}) == len(MATCHES)
statistics = defaultdict(lambda: {"matches": 0, "goals": 0, "yellow": 0, "red": 0})
score_for = score_against = wins = 0
for match in MATCHES:
    for side in ("home", "away"):
        assert sum(p["goals"] for p in match[side + "Players"]) == match["score"][side], match["id"]
        assert match["halfTime"][side] <= match["score"][side]
    home = match["home"]["id"] == "invictus-2011"
    own = match["homePlayers"] if home else match["awayPlayers"]
    a = match["score"]["home" if home else "away"]
    b = match["score"]["away" if home else "home"]
    score_for += a
    score_against += b
    wins += a > b
    for player in own:
        stats = statistics[player["name"]]
        stats["matches"] += 1
        stats["goals"] += player["goals"]
        stats["yellow"] += player["yellowCards"]
        stats["red"] += player["redCards"]
assert "birth" not in json.dumps(DATA).lower()
assert "signature" not in json.dumps(DATA).lower()



class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT))
)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:" + str(server.server_port)
PREVIEWS = Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "invictus-match-record-previews"
PREVIEWS.mkdir(parents=True, exist_ok=True)

try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        errors = []
        failures = []
        for width in (320, 390, 1440):
            context = browser.new_context(
                viewport={"width": width, "height": 900},
                is_mobile=width < 700, has_touch=width < 700,
                timezone_id="Europe/Prague"
            )
            context.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(BASE) else route.abort())
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("response", lambda response: failures.append(response.url)
                    if response.status >= 400 and response.url.startswith(BASE) else None)
            for entry in ("index.html#sezona", "sezona-2026-27.html"):
                page.goto(BASE + "/" + entry, wait_until="networkidle")
                links = page.locator("[data-season-records] [data-match-link]")
                assert links.count() == len(MATCHES), entry
                assert len(set(links.evaluate_all("(nodes) => nodes.map(n => n.getAttribute('href'))"))) == len(MATCHES)
                assert str(score_for) + ":" + str(score_against) in page.locator(".season-log-summary").inner_text()
                cards = page.locator("[data-matchday-graphic]")
                assert cards.count() == (int(bool(GRAPHICS)) if entry.startswith("index.html") else len(GRAPHICS))
                if entry.startswith("index.html") and GRAPHICS:
                    assert cards.first.get_attribute("data-matchday-date") == GRAPHICS[-1]["date"]
                if width == 390 and entry == "sezona-2026-27.html" and GRAPHICS:
                    for day in GRAPHICS:
                        card = page.locator('[data-matchday-date="' + day["date"] + '"]')
                        card.scroll_into_view_if_needed()
                        image = card.locator("img")
                        image.evaluate("image => image.decode()")
                        assert image.evaluate("image => image.naturalWidth") == 360
                        for kind in ("instagram", "story"):
                            anchor = card.locator('[data-graphic-format="' + kind + '"]')
                            assert anchor.get_attribute("download") == day["files"][kind]["downloadName"]
                            response = context.request.get(urljoin(page.url, anchor.get_attribute("href")))
                            assert response.ok and response.headers["content-type"].startswith("image/png")
                            assert hashlib.sha256(response.body()).hexdigest() == day["files"][kind]["sha256"]
                    card = cards.last
                    card.screenshot(path=str(PREVIEWS / "vysledkova-grafika-390.png"))
                    for kind in ("instagram", "story"):
                        with page.expect_download() as downloaded:
                            card.locator('[data-graphic-format="' + kind + '"]').click()
                        file = downloaded.value
                        assert file.failure() is None
                        assert file.suggested_filename == GRAPHICS[-1]["files"][kind]["downloadName"]
                        assert hashlib.sha256(Path(file.path()).read_bytes()).hexdigest() == GRAPHICS[-1]["files"][kind]["sha256"]
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (width, entry)
                if width == 390 and entry == "sezona-2026-27.html":
                    page.screenshot(path=str(PREVIEWS / "sezona-390.png"), full_page=True)
            for match in MATCHES:
                page.goto(BASE + "/zapasy/" + match["id"] + ".html", wait_until="networkidle")
                assert page.locator("h1").count() == 1
                # The club stylesheet displays team headings in uppercase.
                scoreboard = page.locator(".record-scoreboard").text_content() or ""
                assert match["home"]["name"] in scoreboard, (width, match["id"], scoreboard)
                assert match["away"]["name"] in scoreboard, (width, match["id"], scoreboard)
                assert "Poločas " + str(match["halfTime"]["home"]) + ":" + str(match["halfTime"]["away"]) in scoreboard
                assert page.locator(".record-main-score > strong").text_content() == str(match["score"]["home"]) + ":" + str(match["score"]["away"])
                assert page.locator(".record-squad-table").count() == 2
                assert page.locator(".record-squad-table tbody tr").count() == len(match["homePlayers"]) + len(match["awayPlayers"])
                assert page.locator(".record-back").get_attribute("href") == "../sezona-2026-27.html"
                assert page.locator('.record-squad-table td').count() > 0
                assert "Narozen" not in page.locator("main").inner_text()
                ready = match["id"] in GRAPHIC_MATCHES
                assert page.locator("[data-matchday-graphic]").count() == int(ready)
                assert page.locator("[data-matchday-graphic] a[download]").count() == 2 * int(ready)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (width, match["id"])
                for i, event in enumerate(match["disciplineEvents"]):
                    incident = page.locator(".record-incident").nth(i).inner_text()
                    assert str(event["minute"]) + "′" in incident
                    assert event["player"] + " #" + str(event["number"]) in incident
                if width == 390 and match["id"] in ("2026-10-09-invictus-real-wonderkids", "2026-11-28-invictus-tinder"):
                    page.screenshot(path=str(PREVIEWS / (match["id"] + "-390.png")), full_page=True)
                if width == 1440 and match["id"] == "2026-11-21-invictus-rapid":
                    page.screenshot(path=str(PREVIEWS / "rapid-1440.png"), full_page=True)
            page.goto(BASE + "/sezona-2026-27.html", wait_until="networkidle")
            page.locator("[data-match-link]").first.click()
            assert page.url.endswith("/zapasy/" + MATCHES[0]["id"] + ".html")
            page.locator(".record-back").click()
            assert page.url.endswith("/sezona-2026-27.html")
            context.close()
        context = browser.new_context(java_script_enabled=False, viewport={"width": 390, "height": 900})
        context.route("**/*", lambda route: route.continue_()
                      if route.request.url.startswith(BASE) else route.abort())
        page = context.new_page()
        page.goto(BASE + "/sezona-2026-27.html", wait_until="networkidle")
        assert page.locator("[data-matchday-graphic] a[download]").count() == len(GRAPHICS) * 2
        if GRAPHICS:
            with page.expect_download() as downloaded:
                page.locator('[data-graphic-format="instagram"]').last.click()
            assert downloaded.value.failure() is None
        context.close()
        assert not errors, errors
        assert not failures, failures
        browser.close()
        print(f"Match reports: {len(MATCHES)} reports, {len(GRAPHICS)} matchday graphics, both real PNG downloads, no-JS links, 320/390/1440 layouts and navigation passed.")
finally:
    server.shutdown()
