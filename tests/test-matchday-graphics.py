"""Exercise a complete two-game day, partial days, corrections and downloads."""
import copy
import hashlib
import json
import shutil
import struct
import subprocess
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def generate(root, ok=True, check=False):
    result = subprocess.run(
        ["node", "scripts/render-matchday-graphics.mjs"] + (["--check"] if check else []),
        cwd=root, text=True, capture_output=True,
    )
    assert (result.returncode == 0) == ok, result.stdout + result.stderr
    if ok:
        subprocess.run(["node", "scripts/render-match-records.mjs"] + (["--check"] if check else []),
                       cwd=root, check=True, stdout=subprocess.DEVNULL)


def outputs(root):
    files = [root / "index.html", root / "sezona-2026-27.html", root / "match-center-data.js",
             root / "data/matchday-graphics.json"]
    files += list((root / "assets/matchday-graphics").glob("*"))
    files += list((root / "zapasy").glob("*.html"))
    return {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in files if p.is_file()}


with tempfile.TemporaryDirectory(prefix="invictus-graphic-tests-") as temp:
    root = Path(temp) / "repo"
    shutil.copytree(ROOT, root, ignore=shutil.ignore_patterns(".git", "assets", "__pycache__", "node_modules"))
    shutil.copytree(ROOT / "assets/social-template", root / "assets/social-template")
    if (ROOT / "assets/matchday-graphics").exists():
        shutil.copytree(ROOT / "assets/matchday-graphics", root / "assets/matchday-graphics")
    generate(root)
    generate(root, check=True)
    baseline = outputs(root)
    original_pending = json.loads((root / "data/matchday-graphics.json").read_text())["incompleteDays"]
    source = root / "data/match-records-2026-27.json"
    original = source.read_bytes()
    data = json.loads(original)
    test_year = max(datetime.fromisoformat(m["start"].replace("Z", "+00:00")).year for m in data["matches"]) + 1
    test_date = str(test_year) + "-01-09"
    own = next(m[side] for m in data["matches"] for side in ("home", "away")
               if m[side]["id"] == "invictus-2011")
    rivals = {m[side]["id"]: m[side] for m in data["matches"] for side in ("home", "away")
              if m[side]["id"] != "invictus-2011"}
    opponents = list(rivals)

    def fake(identifier, start, opponent, goals):
        match = copy.deepcopy(data["matches"][0])
        match.update(id=identifier, start=start, home=copy.deepcopy(own),
                     away=copy.deepcopy(rivals[opponent]), score={"home": goals, "away": 1},
                     halfTime={"home": 0, "away": 0}, disciplineEvents=[], notes=[])
        match["homePlayers"] = [
            {"name": "David Vallo", "number": 8, "goals": goals, "yellowCards": 0, "redCards": 0}]
        match["awayPlayers"] = [
            {"name": "Testovací soupeř", "number": 99, "goals": 1, "yellowCards": 0, "redCards": 0}]
        return match

    def save():
        source.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def manifest():
        return json.loads((root / "data/matchday-graphics.json").read_text())

    def new_day():
        return next(day for day in manifest()["days"] if day["date"] == test_date)

    # Different UTC dates belong to one Czech calendar day. One report stays pending.
    first = fake("test-only-first", str(test_year) + "-01-08T23:40:00Z", opponents[0], 3)
    second = fake("test-only-second", test_date + "T00:20:00Z", opponents[-1], 1)
    data["matches"].append(first)
    save()
    generate(root)
    assert manifest()["incompleteDays"] == original_pending + [{"date": test_date, "label": "9. 1. " + str(test_year), "matchCount": 1}]
    assert not list((root / "assets/matchday-graphics").glob(test_date + "-*"))
    assert 'data-matchday-date="' + test_date + '"' not in (root / "sezona-2026-27.html").read_text()

    data["matches"].append(second)
    save()
    generate(root)
    day = new_day()
    assert manifest()["incompleteDays"] == original_pending
    assert day["matchIds"] == [first["id"], second["id"]]
    assert (day["wins"], day["draws"], day["losses"], day["points"]) == (1, 1, 0, 4)
    for kind, size in (("instagram", (1080, 1350)), ("story", (1080, 1920))):
        file = day["files"][kind]
        payload = (root / file["path"]).read_bytes()
        assert payload[:8] == b"\x89PNG\r\n\x1a\n"
        assert struct.unpack(">II", payload[16:24]) == size
        assert file["bytes"] == len(payload)
        assert file["sha256"] == hashlib.sha256(payload).hexdigest()
        assert file["url"] == file["path"] + "?v=" + day["revision"]
        assert 'href="' + file["url"] + '"' in (root / "sezona-2026-27.html").read_text()
    home = (root / "index.html").read_text()
    assert home.count("data-matchday-graphic ") == 1 and 'data-matchday-date="' + test_date + '"' in home
    stable = outputs(root)
    generate(root)
    generate(root, check=True)
    assert outputs(root) == stable

    # A corrected score replaces both formats and the points tally.
    first["score"]["home"] = first["homePlayers"][0]["goals"] = 0
    save()
    generate(root)
    corrected = new_day()
    assert (corrected["wins"], corrected["draws"], corrected["losses"], corrected["points"]) == (0, 1, 1, 1)
    assert corrected["revision"] != day["revision"]
    for kind in ("instagram", "story"):
        assert corrected["files"][kind]["sha256"] != day["files"][kind]["sha256"]

    # Changing only a scorer also invalidates the artwork and its cache URL.
    second["homePlayers"][0]["name"] = "Ján Štromp"
    save()
    generate(root)
    renamed = new_day()
    for kind in ("instagram", "story"):
        assert renamed["files"][kind]["sha256"] != corrected["files"][kind]["sha256"]
    assert renamed["revision"] != corrected["revision"]

    # Invalid data never changes the already valid images, pages or manifest.
    third = fake("test-only-third", test_date + "T01:20:00Z", opponents[0], 0)
    data["matches"].append(third)
    save()
    stable = outputs(root)
    generate(root, ok=False)
    assert outputs(root) == stable
    data["matches"].pop()
    duplicate = copy.deepcopy(second)
    duplicate["id"] = "test-only-duplicate-with-different-id"
    data["matches"].append(duplicate)
    save()
    generate(root, ok=False)
    assert outputs(root) == stable
    data["matches"].pop()
    second["score"]["home"] = 8
    save()
    generate(root, ok=False)
    assert outputs(root) == stable
    second["score"]["home"] = 1
    save()

    # A lost cached file is rebuilt with identical pixels and metadata.
    target = root / renamed["files"]["instagram"]["path"]
    png = target.read_bytes()
    target.unlink()
    generate(root)
    assert target.read_bytes() == png
    assert new_day() == renamed

    # Removing a report removes both downloads; restoring the source restores baseline.
    data["matches"].pop()
    save()
    generate(root)
    assert not list((root / "assets/matchday-graphics").glob(test_date + "-*"))
    assert 'data-matchday-date="' + test_date + '"' not in (root / "index.html").read_text()
    assert not (root / "zapasy/test-only-second.html").exists()
    source.write_bytes(original)
    generate(root)
    generate(root, check=True)
    assert outputs(root) == baseline
    print("Matchday graphics: partial/complete Prague day, PNG sizes, links, idempotency, score/scorer corrections, repair, removal and invalid/duplicate reports passed.")
