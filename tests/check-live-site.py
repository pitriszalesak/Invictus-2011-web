"""Confirm that GitHub Pages serves the exact published website files."""
import os
import json
import sys
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
FILES = [
    "index.html", "galerie.html", "havirovska-liga.html", "gallery.js", "instagram.js",
    "script.js", "site-updates.css", "season-snapshot.css", "match-center-data.js", "match-center.js",
    "data/season-snapshot.json", "assets/season-2026-27/standings-source.png", "assets/season-2026-27/scorers-source.png",
]
FILES += ["data/club-totals.json"]
FILES += ["historie.html", "historical-stats.js", "data/player-season-2026-27.json", "data/club-rankings-baseline.json"]
FILES += ["match-records.css", "sezona-2026-27.html", "data/match-records-2026-27.json"]
records = json.loads((ROOT / "data/match-records-2026-27.json").read_text(encoding="utf-8"))
FILES += ["zapasy/" + match["id"] + ".html" for match in records["matches"]]
FILES += ["player-portraits.css", "roster.js", "data/player-portrait-crops.json"]
player_source = (ROOT / "players-data.js").read_text(encoding="utf-8")
players, _ = json.JSONDecoder().raw_decode(player_source.split("=", 1)[1].lstrip())
active_players = [player for player in players if not player.get("hidden", False)]
FILES += ["players-data.js", "soupiska.html", "sitemap.xml"]
FILES += ["hraci/" + player["slug"] + ".html" for player in active_players]
FILES += ["assets/players/" + player["image"] for player in active_players if player.get("image")]
FILES = list(dict.fromkeys(FILES))
REMOVED_PROFILES = ["hraci/" + player["slug"] + ".html" for player in players if player.get("hidden", False)]
# Result artwork is maintained in the private project files, outside the website.
REMOVED_GRAPHICS = ["data/matchday-graphics.json", "data/matchday-graphic-config.json"]
REMOVED_GRAPHICS += ["assets/matchday-graphics/" + day + "-" + suffix
                    for day in ("2026-10-09", "2026-11-21", "2026-11-28", "2026-12-18")
                    for suffix in ("instagram.png", "story.png", "preview.webp")]
revision = os.environ.get("GITHUB_SHA", "manual-check")
last_error = ""
for attempt in range(18):
    try:
        for filename in FILES:
            url = "https://invictus2011.cz/" + filename + "?deployment=" + revision
            request = Request(url, headers={"User-Agent": "Invictus-website-check/1.0", "Cache-Control": "no-cache", "Accept-Encoding": "identity"})
            with urlopen(request, timeout=10) as response:
                content = response.read(1_000_001)
                if response.status != 200 or content != (ROOT / filename).read_bytes():
                    raise ValueError(filename + " zatím neodpovídá nasazené verzi.")
        for filename in REMOVED_PROFILES + REMOVED_GRAPHICS:
            url = "https://invictus2011.cz/" + filename + "?deployment=" + revision
            request = Request(url, headers={"User-Agent": "Invictus-website-check/1.0", "Cache-Control": "no-cache"})
            try:
                with urlopen(request, timeout=10):
                    raise ValueError("Odstraněný soubor " + filename + " je stále veřejně dostupný.")
            except HTTPError as error:
                if error.code not in (404, 410):
                    raise
        print("Ověřeno na https://invictus2011.cz/: všech " + str(len(FILES)) + " souborů včetně aktivní soupisky, portrétů a zápisů odpovídá publikované verzi. Vyřazené profily i " + str(len(REMOVED_GRAPHICS)) + " adres výsledkových grafik jsou odstraněné.")
        sys.exit(0)
    except (OSError, ValueError) as error:
        last_error = str(error)
        print("Čekám na publikování GitHub Pages: " + last_error, flush=True)
        if attempt < 17:
            time.sleep(10)
print("Živý web nebylo možné potvrdit: " + last_error, file=sys.stderr)
sys.exit(1)


