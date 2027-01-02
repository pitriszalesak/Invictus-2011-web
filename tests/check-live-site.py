"""Confirm that GitHub Pages serves the exact published website files."""
import os
import json
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
FILES = [
    "index.html", "galerie.html", "havirovska-liga.html", "gallery.js", "instagram.js",
    "script.js", "site-updates.css", "season-snapshot.css", "match-center-data.js", "match-center.js",
    "data/season-snapshot.json", "assets/season-2026-27/standings-source.png", "assets/season-2026-27/scorers-source.png",
]
FILES += ["match-records.css", "sezona-2026-27.html", "data/match-records-2026-27.json"]
records = json.loads((ROOT / "data/match-records-2026-27.json").read_text(encoding="utf-8"))
FILES += ["zapasy/" + match["id"] + ".html" for match in records["matches"]]
FILES += ["players-data.js", "soupiska.html", "hraci/dominik-soukop.html", "hraci/dominik-stebel.html"]
FILES += ["hraci/nicolas-adamcik.html", "assets/players/nicolas-adamcik-roster-2026-27.webp"]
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
        print("Ověřeno na https://invictus2011.cz/: všech " + str(len(FILES)) + " souborů včetně tabulek, údajů a zdrojových obrázků odpovídá publikované verzi.")
        sys.exit(0)
    except (OSError, ValueError) as error:
        last_error = str(error)
        print("Čekám na publikování GitHub Pages: " + last_error, flush=True)
        if attempt < 17:
            time.sleep(10)
print("Živý web nebylo možné potvrdit: " + last_error, file=sys.stderr)
sys.exit(1)


