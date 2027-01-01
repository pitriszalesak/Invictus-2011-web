"""Check readable static tables, supplied data, mobile scrolling and routes."""
import functools
import http.server
import json
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "data/season-snapshot.json").read_text())
PREVIEWS = Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "invictus-snapshot-previews"
PREVIEWS.mkdir(parents=True, exist_ok=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:" + str(server.server_port)
errors, league_requests = [], []


def cells(row):
    return [text.strip() for text in row.locator(":scope > th, :scope > td").all_text_contents()]


try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        for width in (320, 390, 768, 1440):
            context = browser.new_context(viewport={"width": width, "height": 900}, is_mobile=width < 768, has_touch=width < 768, timezone_id="Europe/Prague")
            # Keep tests independent of all external providers, including HFL.
            def route_request(route):
                if "futsalhavirov.cz" in route.request.url:
                    league_requests.append(route.request.url)
                if route.request.url.startswith(BASE):
                    route.continue_()
                else:
                    route.abort()
            context.route("**/*", route_request)
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            for filename in ("index.html", "havirovska-liga.html"):
                page.goto(BASE + "/" + filename + "#aktualni-hfl", wait_until="networkidle")
                assert page.locator("#aktualni-hfl").is_visible()
                assert page.locator(".snapshot-standing-table tbody tr").count() == 14
                assert page.locator(".snapshot-scorer-table tbody tr").count() == 5
                for index, row in enumerate(DATA["standings"]):
                    expected = [str(row["rank"]), row["team"], str(row["played"]), str(row["won"]), str(row["drawn"]), str(row["lost"]), str(row["goalsFor"]) + ":" + str(row["goalsAgainst"]), str(row["points"])]
                    assert cells(page.locator(".snapshot-standing-table tbody tr").nth(index)) == expected
                for index, row in enumerate(DATA["scorers"]):
                    assert cells(page.locator(".snapshot-scorer-table tbody tr").nth(index)) == [str(row["rank"]).zfill(2), row["name"], str(row["played"]), str(row["goals"])]
                assert "12. místo" in page.locator(".snapshot-position").inner_text()
                assert cells(page.locator(".snapshot-own"))[-2:] == ["14:33", "6"]
                assert "Petr Zálešák" in page.locator(".snapshot-leader").inner_text()
                assert "Automatická aktualizace zatím není aktivní" in page.locator(".snapshot-source").inner_text()
                assert page.locator(".snapshot-source time").get_attribute("datetime") == DATA["insertedAt"]
                assert page.locator(".snapshot-crest").count() == 14
                assert page.locator(".snapshot-portrait").count() == 5
                dimensions = page.evaluate("""async paths => Promise.all(paths.map(src => new Promise((resolve, reject) => {
                  const image = new Image(); image.onload = () => resolve([image.naturalWidth, image.naturalHeight]);
                  image.onerror = reject; image.src = src;
                })))""", [DATA["standingsImage"], DATA["scorersImage"]])
                assert dimensions == [[1080, 1350], [1080, 1350]]
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, filename)
                for card in page.locator(".snapshot-card").all():
                    bounds = card.bounding_box()
                    assert bounds and bounds["x"] >= 0 and bounds["x"] + bounds["width"] <= width + 1
                overflow = page.locator(".snapshot-overflow")
                if width < 720:
                    assert page.locator(".snapshot-scroll-hint").is_visible()
                    assert overflow.evaluate("node => node.scrollWidth > node.clientWidth")
                    own_name = page.locator(".snapshot-own th")
                    before = own_name.bounding_box()["x"]
                    overflow.evaluate("node => node.scrollLeft = node.scrollWidth")
                    assert overflow.evaluate("node => node.scrollLeft > 100")
                    assert abs(own_name.bounding_box()["x"] - before) < 1, "Club name must remain visible while scrolling"
                    overflow.evaluate("node => node.scrollLeft = 0")
                if filename == "index.html" and width in (390, 1440):
                    page.locator("#aktualni-hfl").screenshot(path=str(PREVIEWS / ("tables-" + str(width) + ".png")))
                print("Snapshot data, source images and layout passed: " + filename + " at " + str(width))
            page.goto(BASE + "/index.html#galerie", wait_until="networkidle")
            assert not page.locator("#aktualni-hfl").is_visible()
            page.evaluate("location.hash = 'aktualni-strelci'")
            page.wait_for_function("document.body.dataset.currentView === 'home'")
            assert page.locator("#aktualni-strelci").is_visible()
            page.locator("[data-next-match-card] a[href='#aktualni-hfl']").click()
            assert page.locator("#aktualni-hfl").is_visible()
            context.close()

        context = browser.new_context(java_script_enabled=False)
        page = context.new_page()
        for filename in ("index.html", "havirovska-liga.html"):
            page.goto(BASE + "/" + filename, wait_until="domcontentloaded")
            assert page.locator(".snapshot-standing-table tbody tr").count() == 14
            assert page.locator(".snapshot-scorer-table tbody tr").count() == 5
            assert page.locator(".snapshot-own").is_visible()
        context.close()
        browser.close()
        assert not errors, errors
        assert not league_requests, league_requests
        print("Static tables work without JavaScript; routes work; no league requests or JavaScript errors.")
finally:
    server.shutdown()
