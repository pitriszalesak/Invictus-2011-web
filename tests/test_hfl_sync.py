import importlib.util
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("hfl_sync", ROOT / "scripts/update-hfl-data.py")
SYNC = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(SYNC)
HTML = (ROOT / "tests/fixtures/hfl-team.html").read_text(encoding="utf-8")
NOW = datetime(2027, 1, 1, 12, tzinfo=timezone.utc)


class HflSyncTests(unittest.TestCase):
    def snapshot(self, html=HTML):
        return SYNC.build_snapshot(html, "2026/27", NOW)

    def test_extracts_current_standings_and_preserves_source_order(self):
        data = self.snapshot()
        self.assertEqual(data["standings"][0]["team"], "Invictus 2011")
        self.assertEqual(data["standings"][0]["points"], 3)
        self.assertEqual(data["standings"][0]["goalsFor"], 2)
        self.assertEqual(data["updatedAt"], "2027-01-01T12:00:00+00:00")

    def test_deduplicates_fixtures_and_excludes_previous_season(self):
        data = self.snapshot()
        self.assertEqual(len(data["matches"]), 2)
        self.assertEqual(data["matches"][0]["homeScore"], 2)
        self.assertIsNone(data["matches"][1]["homeScore"])
        self.assertEqual(data["matches"][1]["status"], "scheduled")
        self.assertNotIn("Archivní soupeř", json.dumps(data))

    def test_combined_time_column_is_not_a_score(self):
        html = HTML[:HTML.index('<table class="sp-event-list">', HTML.index('<table class="sp-event-list">') + 1)]
        match = self.snapshot(html)["matches"][0]
        self.assertEqual(match["status"], "scheduled")
        self.assertIsNone(match["homeScore"])

    def test_zero_zero_is_a_completed_draw(self):
        result = self.snapshot(HTML.replace("2 - 1", "0 - 0"))["matches"][0]
        self.assertEqual((result["homeScore"], result["awayScore"]), (0, 0))
        self.assertEqual(result["status"], "played")

    def test_dates_use_czech_summer_and_winter_time(self):
        self.assertTrue(self.snapshot()["matches"][1]["start"].endswith("+01:00"))
        data = self.snapshot(HTML.replace("2027-01-08 21:00:00", "2026-10-09 21:00:00"))
        self.assertTrue(data["matches"][0]["start"].endswith("+02:00"))

    def test_parses_plain_czech_dates_when_machine_date_is_missing(self):
        html = HTML.replace('<date datetime="2027-01-08 21:00:00">8.1.2027</date>', "8.1.2027")
        self.assertEqual(self.snapshot(html)["matches"][1]["start"], "2027-01-08T21:00:00+01:00")

    def test_rejects_wrong_season_and_error_pages(self):
        for html in (HTML.replace("Tabulka 2026/27", "Tabulka 2025/26"), "<h1>Service unavailable</h1>"):
            with self.subTest(html=html[:40]), self.assertRaises(SYNC.SourceError):
                self.snapshot(html)

    def test_rejects_incomplete_standings_or_missing_invictus(self):
        for html in (HTML.replace("<td>2:1</td>", "<td>?</td>"), HTML.replace("Invictus 2011", "Jiný klub"), HTML.replace("<td>3</td>", "<td></td>")):
            with self.subTest(html=html[:40]), self.assertRaises(SYNC.SourceError):
                self.snapshot(html)

    def test_conflicting_results_are_not_published(self):
        duplicate = '<tr><td><a href="/udalost/test-result/"><date datetime="2026-12-18 21:00:00">18.12.2026</date></a></td><td>Invictus 2011</td><td>3 - 1</td><td>Testovací soupeř</td><td>21:00</td><td>N/A</td></tr>'
        html = HTML.replace("</tbody>\n</table>\n</body>", duplicate + "</tbody>\n</table>\n</body>")
        with self.assertRaises(SYNC.SourceError):
            self.snapshot(html)

    def test_refuses_untrusted_event_links(self):
        with self.assertRaises(SYNC.SourceError):
            self.snapshot(HTML.replace('href="/udalost/test-next/"', 'href="https://example.com/"'))

    def test_failed_download_or_parse_preserves_last_good_file(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "hfl.json"
            output.write_text('{"previous": true}\n')
            before = output.read_bytes()
            with patch.object(SYNC, "download_source", side_effect=SYNC.SourceError("offline")), self.assertRaises(SYNC.SourceError):
                SYNC.refresh(output, "2026/27")
            self.assertEqual(output.read_bytes(), before)
            with patch.object(SYNC, "download_source", return_value="<h1>Error</h1>"), self.assertRaises(SYNC.SourceError):
                SYNC.refresh(output, "2026/27")
            self.assertEqual(output.read_bytes(), before)

    def test_successful_refresh_writes_valid_json(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "data/hfl.json"
            with patch.object(SYNC, "download_source", return_value=HTML):
                SYNC.refresh(output, "2026/27")
            self.assertEqual(json.loads(output.read_text())["season"], "2026/27")


if __name__ == "__main__":
    unittest.main()
