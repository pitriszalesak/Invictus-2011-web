"""Check cropped player photos and their presentation on roster and profile pages."""
import functools
import http.server
import json
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / "players-data.js").read_text(encoding="utf-8")
all_players, _ = json.JSONDecoder().raw_decode(source.split("=", 1)[1].lstrip())
PLAYERS = [p for p in all_players if not p.get("hidden", False)]
MANIFEST = json.loads((ROOT / "data/player-portrait-crops.json").read_text(encoding="utf-8"))
CROPS = {p["slug"]: p for p in MANIFEST["portraits"]}
assert PLAYERS
for player in PLAYERS:
    crop = CROPS[player["slug"]]
    box = crop["crop"]
    assert player["image"] == crop["image"]
    assert 0 <= box["left"] < crop["sourceWidth"]
    assert 0 <= box["top"] < crop["sourceHeight"]
    assert box["left"] + box["width"] <= crop["sourceWidth"]
    assert box["top"] + box["height"] <= crop["sourceHeight"]
    assert abs(box["width"] / box["height"] - 1.05) < .003
    assert (ROOT / "assets/players" / crop["image"]).is_file()

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT))
)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:" + str(server.server_port)
PREVIEWS = Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "invictus-portrait-previews"
PREVIEWS.mkdir(parents=True, exist_ok=True)

def load_photos(page, selector):
    page.locator(selector).evaluate_all("(images) => images.forEach(img => img.loading = 'eager')")
    page.locator(selector).evaluate_all("(images) => Promise.all(images.map(img => img.decode()))")

def ratio(locator):
    box = locator.bounding_box()
    assert box
    assert abs(box["width"] / box["height"] - 1.05) < .015, box
    return box

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        errors, failures = [], []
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
            for path in ("soupiska.html", "index.html#soupiska"):
                page.goto(BASE + "/" + path, wait_until="networkidle")
                toggle = page.locator(".roster-toggle")
                if toggle.is_visible() and toggle.get_attribute("aria-expanded") == "false":
                    toggle.click()
                load_photos(page, "#player-grid .player-card img")
                assert page.locator("#player-grid .player-card").count() == len(PLAYERS)
                for player in PLAYERS:
                    card = page.locator('.player-card[href="hraci/' + player["slug"] + '.html"]')
                    assert card.is_visible(), (path, width, player["slug"])
                    assert player["name"] in card.text_content()
                    img = card.locator("img")
                    assert img.get_attribute("src").endswith(player["image"])
                    photo_box = ratio(img)
                    info_box = card.locator(".player-info").bounding_box()
                    assert info_box and info_box["y"] >= photo_box["y"] + photo_box["height"] - 1
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (path, width)
                if path == "soupiska.html" and width in (390, 1440):
                    page.screenshot(path=str(PREVIEWS / ("soupiska-" + str(width) + ".png")), full_page=True)
                first = page.locator("#player-grid .player-card").first
                expected = first.get_attribute("href")
                first.click()
                assert page.url.endswith("/" + expected)
            for player in PLAYERS:
                page.goto(BASE + "/hraci/" + player["slug"] + ".html", wait_until="networkidle")
                assert page.locator("h1").text_content() == player["name"]
                assert player["position"] in page.locator(".player-profile-role").text_content()
                load_photos(page, ".player-profile-photo img")
                img = page.locator(".player-profile-photo img")
                assert img.get_attribute("src").endswith(player["image"])
                dimensions = img.evaluate("img => ({width:img.naturalWidth,height:img.naturalHeight})")
                assert dimensions == {"width": CROPS[player["slug"]]["crop"]["width"],
                                      "height": CROPS[player["slug"]]["crop"]["height"]}
                ratio(img)
                ratio(page.locator(".player-profile-photo"))
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (width, player["slug"])
                if width == 1440:
                    page.locator(".player-profile-photo").screenshot(path=str(PREVIEWS / (player["slug"] + "-portrait.png")))
                if width == 390 and player["slug"] == "petr-zalesak":
                    page.screenshot(path=str(PREVIEWS / "petr-profil-390.png"), full_page=True)
            context.close()
        browser.close()
        assert not errors, errors
        assert not failures, failures
        print("Player portraits: all active cropped images, roster, profile links and 320/390/1440 layouts passed.")
finally:
    server.shutdown()
