"""Browser checks for the homepage, Instagram fallback and touch gallery."""
import functools
import http.server
import json
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CLUB_TOTALS = json.loads((ROOT / "data/club-totals.json").read_text())
MATCH_COUNT = len(json.loads((ROOT / "data/match-records-2026-27.json").read_text())["matches"])


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:" + str(server.server_port)
FAKE_EMBED = "window.instgrm={Embeds:{process(){const host=document.querySelector('[data-instagram-feed]');if(!host.querySelector('iframe')){const frame=document.createElement('iframe');frame.src='https://www.instagram.com/test-preview/';host.append(frame);}}}};"


def get_text(page, selector):
    return page.locator(selector).text_content() or ""


try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        errors = []
        league_requests = []

        def new_context(width=390, mobile=True, instagram="blocked"):
            context = browser.new_context(viewport={"width": width, "height": 844}, has_touch=mobile, is_mobile=mobile, timezone_id="Europe/Prague")
            context.add_init_script("const NativeDate=Date; const fixed=Date.parse('2027-01-01T12:00:00Z'); window.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[fixed]));}static now(){return fixed;}};")

            def route_request(route):
                url = route.request.url
                if "futsalhavirov.cz" in url:
                    league_requests.append(url)
                    route.abort()
                elif url == "https://www.instagram.com/embed.js":
                    if instagram == "blocked":
                        route.abort()
                    elif instagram == "timeout":
                        route.fulfill(status=200, content_type="application/javascript", body="window.instgrm={Embeds:{process(){}}};")
                    else:
                        route.fulfill(status=200, content_type="application/javascript", body=FAKE_EMBED)
                elif url.startswith("https://www.instagram.com/test-preview/"):
                    route.fulfill(status=200, content_type="text/html", body="<html><body>Přihlášení k Instagramu</body></html>")
                elif url.startswith(BASE):
                    route.continue_()
                else:
                    route.abort()

            context.route("**/*", route_request)
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            return context, page

        context, page = new_context()
        page.goto(BASE + "/index.html", wait_until="networkidle")
        assert "12. místo" in get_text(page, "[data-match-center-status]")
        assert "6 bodů · 8 zápasů · dodaný přehled" in get_text(page, "[data-match-center-status]")
        assert "Termín příštího zápasu ověřujeme" in get_text(page, "[data-next-match-card]")
        assert "září 2026" not in get_text(page, "[data-next-match-card]")
        assert "Před sezonou" not in get_text(page, "[data-match-center-status]")
        assert "Rozpis a" in get_text(page, "#recent-results-title")
        assert "Posledních 5 utkání" in get_text(page, "[data-recent-results]")
        assert page.locator("[data-season-records] [data-match-link]").count() == MATCH_COUNT
        assert page.locator(".home-highlights-grid > a").count() == 3
        assert page.locator("[data-club-founded]").inner_text() == "2011"
        assert page.locator("[data-club-years]").inner_text() == str(CLUB_TOTALS["yearsTogether"])
        assert page.locator("[data-club-matches]").inner_text() == str(CLUB_TOTALS["matches"])
        assert page.locator("[data-club-goals]").inner_text() == str(CLUB_TOTALS["goals"])
        assert page.locator("script[data-instagram-embed]").count() == 0
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print("Homepage: accurate league status, current match records, club links, lazy Instagram and mobile width passed.")

        page.goto(BASE + "/index.html#instagram", wait_until="networkidle")
        page.wait_for_function("document.querySelector('[data-instagram-feed]').dataset.instagramState==='fallback'")
        assert page.locator("[data-instagram-feed]").get_attribute("aria-busy") == "false"
        assert page.locator("[data-instagram-retry]").is_visible()
        assert page.locator(".instagram-profile a").get_attribute("href") == "https://www.instagram.com/futsalinvictus2011/"
        assert "Živý profil je aktivní" not in get_text(page, "#instagram")
        page.locator("[data-instagram-retry]").click()
        page.wait_for_function("document.querySelector('[data-instagram-feed]').dataset.instagramState==='fallback'")
        assert page.locator("script[data-instagram-embed]").count() == 0
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print("Instagram: blocked-script fallback, retry and direct profile link passed.")

        context.close()
        context, page = new_context(instagram="embedded")
        page.goto(BASE + "/index.html#instagram", wait_until="networkidle")
        page.wait_for_function("document.querySelector('[data-instagram-feed]').dataset.instagramState==='embedded'")
        assert "Náhled klubového profilu" in get_text(page, "[data-instagram-status]")
        assert "přihlášení řídí Instagram" in get_text(page, "[data-instagram-updated]")
        assert not page.locator("[data-instagram-retry]").is_visible()
        print("Instagram: an embedded login wall is not described as a verified live feed.")
        context.close()

        context, page = new_context(instagram="timeout")
        page.goto(BASE + "/index.html#instagram", wait_until="networkidle")
        page.wait_for_function("document.querySelector('[data-instagram-feed]').dataset.instagramState==='fallback'", timeout=16000)
        assert page.locator("[data-instagram-retry]").is_visible()
        print("Instagram: non-rendering embed times out to a usable fallback.")
        context.close()

        context, page = new_context()
        for path in ("/galerie.html", "/index.html#galerie"):
            page.goto(BASE + path, wait_until="networkidle")
            button = page.locator(".gallery-open").first
            button.click()
            assert page.locator("#gallery-lightbox").evaluate("node=>node.open")
            assert get_text(page, "#gallery-lightbox-count").startswith("1 /")
            image = page.locator("#gallery-lightbox-image")
            page.wait_for_function("document.querySelector('#gallery-lightbox-image').complete && document.querySelector('#gallery-lightbox-image').naturalWidth>0")
            bounds = image.bounding_box()
            assert bounds and bounds["width"] > 100
            session = context.new_cdp_session(page)
            x1, x2 = bounds["x"] + bounds["width"] * .8, bounds["x"] + bounds["width"] * .2
            y = bounds["y"] + bounds["height"] * .5

            def swipe(start, end):
                session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": start, "y": y}]})
                for step in range(1, 6):
                    session.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": start + (end - start) * step / 5, "y": y}]})
                session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

            swipe(x1, x2)
            assert get_text(page, "#gallery-lightbox-count").startswith("2 /"), path
            swipe(x2, x1)
            assert get_text(page, "#gallery-lightbox-count").startswith("1 /"), path
            before = get_text(page, "#gallery-lightbox-count")
            # A second simultaneous contact cancels navigation, leaving pinch
            # zoom to the browser. Check the same path for cancelled pointers.
            page.locator("#gallery-lightbox figure").evaluate("node=>{for(const id of [1,2])node.dispatchEvent(new PointerEvent('pointerdown',{pointerId:id,pointerType:'touch',clientX:280,clientY:100,bubbles:true}));for(const id of [1,2])node.dispatchEvent(new PointerEvent('pointerup',{pointerId:id,pointerType:'touch',clientX:40,clientY:100,bubbles:true}));}")
            assert get_text(page, "#gallery-lightbox-count") == before
            assert "pinch-zoom" in page.locator("#gallery-lightbox figure").evaluate("node=>getComputedStyle(node).touchAction")
            page.keyboard.press("ArrowLeft")
            total = page.locator(".gallery-open").count()
            assert get_text(page, "#gallery-lightbox-count").startswith(str(total) + " /")
            page.keyboard.press("ArrowRight")
            assert get_text(page, "#gallery-lightbox-count").startswith("1 /")
            page.keyboard.press("Escape")
            assert not page.locator("#gallery-lightbox").evaluate("node=>node.open")
            assert button.evaluate("node=>node===document.activeElement")
            assert not page.locator("body").evaluate("node=>node.classList.contains('modal-open')")
            session.detach()
            print("Gallery: real touch swipes, pinch exclusion, wrapping, keyboard, Escape and focus passed: " + path)
        context.close()

        for width, mobile in ((320, True), (1440, False)):
            context, page = new_context(width=width, mobile=mobile)
            for path in ("/index.html", "/galerie.html", "/index.html#instagram"):
                page.goto(BASE + path, wait_until="networkidle")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, path)
            context.close()
        assert not league_requests, league_requests
        assert not errors, errors
        print("Widths 320/390/1440 passed; no JavaScript errors or requests to Futsal Havířov.")
        browser.close()
finally:
    server.shutdown()

