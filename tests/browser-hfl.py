"""Exercise the site with synthetic league data; never publish the fixture."""
import functools
import http.server
import importlib.util
import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("hfl", ROOT / "scripts/update-hfl-data.py")
HFL = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(HFL)
html = (ROOT / "tests/fixtures/hfl-team.html").read_text(encoding="utf-8")
html = html.replace("Testovací hráč", "Petr Zálešák").replace("testovaci-hrac", "petr-zalesak")
snapshot = HFL.build_snapshot(html, "auto", datetime(2027, 1, 1, 12, tzinfo=timezone.utc))


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:" + str(server.server_port)
try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 390, "height": 844}, timezone_id="Europe/Prague")
        context.add_init_script("const NativeDate=Date; const fixed=Date.parse('2027-01-01T12:00:00Z'); window.Date=class extends NativeDate { constructor(...args){ super(...(args.length?args:[fixed])); } static now(){return fixed;} };")
        mode = {"online": True}

        def route_request(route):
            url = route.request.url
            if "raw.githubusercontent.com/" in url or "/data/hfl.json" in url:
                if mode["online"]:
                    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(snapshot))
                else:
                    route.abort()
            elif "/assets/" in url:
                route.fulfill(status=200, content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>')
            elif url.startswith(base):
                route.continue_()
            else:
                route.abort()

        context.route("**/*", route_request)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def open_page(path):
            page.goto(base + path, wait_until="networkidle")
            page.wait_for_function("Boolean(window.HFL_STATS && window.HFL_STATS.ready)")
            page.evaluate("window.HFL_STATS.ready")
            assert not errors, errors

        open_page("/index.html")
        assert page.locator("[data-hfl-standings] tbody tr").count() == 2
        next_text = page.locator("[data-next-match-card]").text_content()
        assert "Testovací soupeř" in next_text, next_text
        assert "Testovací hala" in page.locator("[data-match-details-card]").text_content()
        assert page.locator("[data-hfl-team-stat='matches']").inner_text() == "199"
        assert page.locator("[data-hfl-team-stat='goals']").inner_text() == "399"
        assert page.locator("[data-recent-results] a", has_text="Celá sezona 2026/27").count() == 1
        assert page.locator('img[src="null"]').count() == 0
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile page overflows"
        print("Home: current standings, match centre, team totals and mobile width passed.")

        open_page("/havirovska-liga.html")
        for selector, expected in (("standings", 2), ("upcoming", 1), ("results", 1), ("players", 2)):
            assert page.locator(f"[data-hfl-{selector}] tbody tr").count() == expected, selector
        assert "2:1" in page.locator("[data-hfl-results]").inner_text()
        print("League: standings, fixtures, results and all player counters passed.")

        open_page("/hraci/petr-zalesak.html")
        assert page.locator(".player-profile-stats strong").all_text_contents() == ["64", "25", "10", "1"]
        assert page.locator(".season-table tbody tr").count() == 6
        print("Player profile: career totals and per-season rows passed.")

        open_page("/historie.html")
        match_row = page.locator(".history-ranking-card").first.locator("tr", has_text="Petr Zálešák")
        assert match_row.locator("td").last.inner_text() == "78"
        print("History: current HFL statistics added to the verified baseline.")

        open_page("/archiv-sezon.html")
        assert "1 Z" in page.locator("#sezona-2026-27").inner_text()
        print("Season archive: current team record passed.")

        snapshot["matches"] = []
        open_page("/index.html")
        assert page.locator("#recent-results-title").count() == 1
        assert "zveřejnění ligou" in page.locator("[data-recent-results]").inner_text()

        mode["online"] = False
        open_page("/havirovska-liga.html")
        assert "Poslední dostupná data" in page.locator("[data-hfl-status]").inner_text()
        assert page.locator("[data-hfl-standings] tbody tr").count() == 2
        page.evaluate("localStorage.clear()")
        open_page("/havirovska-liga.html")
        assert "nepodařilo načíst" in page.locator("[data-hfl-status]").inner_text()
        assert page.locator("[data-hfl-standings] tbody tr").count() == 0
        assert not errors, errors
        print("Empty results, cached fallback and unavailable-data state passed; no JavaScript errors.")
        browser.close()
finally:
    server.shutdown()
