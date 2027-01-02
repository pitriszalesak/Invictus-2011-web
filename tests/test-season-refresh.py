"""Exercise additions, corrections, removal and invalid reports in an isolated copy."""
import copy
import hashlib
import json
import shutil
import subprocess
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEYS = ("matches", "goals", "yellow", "red")

def load_players(root):
    source = (root / "players-data.js").read_text()
    players, _ = json.JSONDecoder().raw_decode(source.split("=", 1)[1].lstrip())
    return {p["name"]: p for p in players}

def history(root):
    source = (root / "historical-stats.js").read_text()
    data, _ = json.JSONDecoder().raw_decode(source.split("const historicalStats = ", 1)[1])
    return {r["key"]: {p["name"]: p["value"] for p in r["rows"]} for r in data["rankings"]}

def digest(root):
    return {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in root.rglob("*") if p.is_file() and "__pycache__" not in p.parts}

def refresh(root, ok=True, check=False):
    result = subprocess.run(["node", "scripts/refresh-season.mjs"] + (["--check"] if check else []),
                            cwd=root, text=True, capture_output=True)
    assert (result.returncode == 0) == ok, result.stdout + result.stderr

with tempfile.TemporaryDirectory(prefix="invictus-season-refresh-") as tmp:
    root = Path(tmp) / "repo"
    shutil.copytree(ROOT, root, ignore=shutil.ignore_patterns(".git", "assets", "__pycache__", "node_modules"))
    shutil.copytree(ROOT / "assets/social-template", root / "assets/social-template")
    refresh(root)
    refresh(root, check=True)
    before_files = digest(root)
    before_players = load_players(root)
    before_ranks = history(root)
    before_club = json.loads((root / "data/club-totals.json").read_text())
    records_path = root / "data/match-records-2026-27.json"
    original_text = records_path.read_text()
    data = json.loads(original_text)
    before_count = len(data["matches"])
    aggregate = json.loads((root / "data/player-season-2026-27.json").read_text())
    # This synthetic game never leaves the temporary directory.
    first, second = [p for p in before_players.values() if not p.get("hidden")][:2]
    first_name, second_name = first["name"], second["name"]
    match = copy.deepcopy(data["matches"][-1])
    match["id"] = "test-only-season-refresh"
    match["start"] = (datetime.fromisoformat(max(m["start"] for m in data["matches"])) + timedelta(days=1)).isoformat()
    own = next(m[side] for m in data["matches"] for side in ("home", "away") if m[side]["id"] == "invictus-2011")
    opponent = next(m[side] for m in data["matches"] for side in ("home", "away") if m[side]["id"] != "invictus-2011")
    match["home"], match["away"] = copy.deepcopy(own), copy.deepcopy(opponent)
    match["score"] = {"home": 3, "away": 1}
    match["halfTime"] = {"home": 1, "away": 0}
    match["homePlayers"] = [
        {"name": first_name, "number": first["number"], "goals": 2, "yellowCards": 2, "redCards": 1},
        {"name": second_name, "number": second["number"], "goals": 1, "yellowCards": 0, "redCards": 0},
    ]
    match["awayPlayers"] = [{"name": "Testovací soupeř", "number": 99, "goals": 1, "yellowCards": 0, "redCards": 0}]
    match["disciplineEvents"] = [{"minute": 27, "player": first_name, "number": first["number"], "description": "Druhé napomenutí – pouze test."}]
    match["notes"] = ["Syntetický zápis pouze pro izolovaný test."]
    data["matches"].append(match)
    data["updatedAt"] = match["start"][:10]

    def save():
        records_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")

    save()
    assert digest(root)["players-data.js"] == before_files["players-data.js"]
    refresh(root, ok=False, check=True)
    refresh(root)
    after = load_players(root)
    for name, delta in ((first_name, (1, 2, 2, 1)), (second_name, (1, 1, 0, 0))):
        assert tuple(after[name][k] - before_players[name][k] for k in KEYS) == delta
        assert sum(r["season"] == data["season"] and r["team"] == "Invictus 2011" for r in after[name]["breakdown"]) == 1
        for key in ("matches", "goals"):
            if name in before_ranks[key]:
                assert history(root)[key][name] == before_ranks[key][name] + delta[KEYS.index(key)]
    for name, player in before_players.items():
        if name not in (first_name, second_name):
            assert after[name] == player, name
        else:
            assert after[name]["image"] == player["image"] and after[name]["position"] == player["position"]
    season = json.loads((root / "data/player-season-2026-27.json").read_text())
    assert season["matchCount"] == before_count + 1 and season["teamGoals"] == aggregate["teamGoals"] + 3
    club = json.loads((root / "data/club-totals.json").read_text())
    assert club["matches"] == before_club["matches"] + 1
    assert club["goals"] == before_club["goals"] + 3
    assert f'data-club-matches>{club["matches"]}</strong>' in (root / "index.html").read_text()
    subprocess.run(["python3", "tests/test-club-totals.py"], cwd=root, check=True)
    assert (root / "zapasy/test-only-season-refresh.html").is_file()
    assert (root / "index.html").read_bytes() != (ROOT / "index.html").read_bytes()
    assert "Všech osm" not in (root / "sezona-2026-27.html").read_text()
    stable = digest(root)
    refresh(root)
    assert digest(root) == stable
    refresh(root, check=True)
    subprocess.run(["python3", "tests/test-player-season-statistics.py", "--data-only"], cwd=root, check=True)

    # Replace the same report: starts stay at +1 and removed cards disappear.
    match["score"]["home"] = 2
    match["homePlayers"][0].update(goals=1, yellowCards=0, redCards=0)
    match["disciplineEvents"] = []
    save()
    refresh(root)
    corrected = load_players(root)[first_name]
    assert tuple(corrected[k] - before_players[first_name][k] for k in KEYS) == (1, 1, 0, 0)
    club = json.loads((root / "data/club-totals.json").read_text())
    assert club["matches"] == before_club["matches"] + 1
    assert club["goals"] == before_club["goals"] + 2

    # Invalid or duplicate data must fail before changing any generated output.
    match["score"]["home"] = 9
    save()
    invalid = digest(root)
    refresh(root, ok=False)
    assert digest(root) == invalid
    match["score"]["home"] = 2
    data["matches"].append(copy.deepcopy(match))
    save()
    invalid = digest(root)
    refresh(root, ok=False)
    assert digest(root) == invalid

    # Removing a report restores the original totals and drops its generated page.
    records_path.write_text(original_text)
    refresh(root)
    assert digest(root) == before_files
    print("Automatic refresh: add, repeat, correct, remove and reject invalid/duplicate reports passed.")
