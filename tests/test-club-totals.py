"""Check homepage counters against the verified archive and current match reports."""
import json
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
records = json.loads((ROOT / "data/match-records-2026-27.json").read_text())
totals = json.loads((ROOT / "data/club-totals.json").read_text())
# These are the documented pre-2026/27 team totals, independent of player starts.
assert (totals["historicalMatches"], totals["historicalGoals"]) == (198, 397)
assert len(totals["historicalCoverage"]) == 12
assert sum(r["matches"] for r in totals["historicalCoverage"]) == 198
assert sum(r["goalsFor"] for r in totals["historicalCoverage"]) == 397
assert all(r["season"] != records["season"] for r in totals["historicalCoverage"])
goals = sum(m["score"]["home" if m["home"]["id"] == "invictus-2011" else "away"] for m in records["matches"])
assert totals["currentMatches"] == len(records["matches"])
assert totals["currentGoals"] == goals
assert totals["matches"] == 198 + len(records["matches"])
assert totals["goals"] == 397 + goals
assert totals["foundedYear"] == 2011
assert totals["yearsTogether"] == int(records["season"].split("/")[0]) - 2011

class Counters(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values = {}
        self.current = None
    def handle_starttag(self, tag, attrs):
        if tag == "strong":
            self.current = next((k for k, v in attrs if k.startswith("data-club-")), None)
    def handle_endtag(self, tag):
        if tag == "strong":
            self.current = None
    def handle_data(self, text):
        if self.current:
            assert self.current not in self.values
            self.values[self.current] = int(text)

html = Counters()
html.feed((ROOT / "index.html").read_text())
assert html.values == {
    "data-club-founded": totals["foundedYear"], "data-club-years": totals["yearsTogether"],
    "data-club-matches": totals["matches"], "data-club-goals": totals["goals"],
}
print(f"Homepage counters: {totals['matches']} matches and {totals['goals']} goals, current season counted once.")
