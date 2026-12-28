#!/usr/bin/env python3
"""Tests for tools/link-daily-short.py.

Only the noon-Pacific verse Short may be linked. Saint Shorts publish at
6 PM Pacific the same day and must never be linked, even on a day when
no verse video exists, and even when a saint title names no saint
(e.g. a Weddase Maryam entry in the Saint Mary series).

Run: python3 -m unittest discover -s tests -v
"""

import importlib.util
import unittest
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Los_Angeles")
SCRIPT = Path(__file__).resolve().parent.parent / "tools" / "link-daily-short.py"

spec = importlib.util.spec_from_file_location("link_daily_short", SCRIPT)
linker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(linker)


def entry(youtube_id, title, published_pt):
    return {
        "youtube_id": youtube_id,
        "title": title,
        "url": f"https://www.youtube.com/shorts/{youtube_id}",
        "description": "",
        "thumbnail_url": f"https://i.ytimg.com/vi/{youtube_id}/hqdefault.jpg",
        "published": published_pt.astimezone(ZoneInfo("UTC")).isoformat(),
        "published_pt": published_pt,
        "date_pt": published_pt.date().isoformat(),
    }


def feed_xml(items):
    """items: (youtube_id, title, published_utc_iso) tuples."""
    entries = "".join(
        f"""<entry>
      <yt:videoId>{vid}</yt:videoId>
      <title>{title}</title>
      <link rel="alternate" href="https://www.youtube.com/shorts/{vid}"/>
      <published>{published}</published>
      <media:group><media:description></media:description></media:group>
    </entry>"""
        for vid, title, published in items
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<feed xmlns="http://www.w3.org/2005/Atom" '
        'xmlns:yt="http://www.youtube.com/xml/schemas/2015" '
        'xmlns:media="http://search.yahoo.com/mrss/">'
        f"{entries}</feed>"
    ).encode()


DAY_2026_12_26 = {
    "verses": [
        {"ref": "Psalm 69:30"},
        {"ref": "Colossians 2:7"},
        {"ref": "1 Timothy 2:1"},
    ]
}


class PickShortTests(unittest.TestCase):
    def test_only_6pm_saint_video_links_nothing(self):
        saint = entry(
            "saintDec26",
            "Day 2 of 8 — The Obedience of Mary | Saint Irenaeus of Lyons #Shorts",
            datetime(2026, 12, 26, 18, 0, tzinfo=TZ),
        )
        self.assertIsNone(linker.pick_short([saint], "2026-12-26", {}, DAY_2026_12_26))

    def test_noon_verse_and_6pm_saint_links_the_verse(self):
        saint = entry(
            "saintDec27",
            "Day 3 of 8 — What Is Greater Than the Mother of God? | Saint Ambrose of Milan #Shorts",
            datetime(2026, 12, 27, 18, 0, tzinfo=TZ),
        )
        verse = entry(
            "verseDec27",
            "Prepare the Way | Isaiah 40:3 & Matthew 3:3 #Shorts",
            datetime(2026, 12, 27, 12, 0, tzinfo=TZ),
        )
        day = {"verses": [{"ref": "Isaiah 40:3"}, {"ref": "Matthew 3:3"}, {"ref": "Mark 1:3"}]}
        # Saint listed first: ordering in the feed must not matter.
        chosen = linker.pick_short([saint, verse], "2026-12-27", {}, day)
        self.assertIsNotNone(chosen)
        self.assertEqual(chosen["youtube_id"], "verseDec27")

    def test_saint_series_title_without_the_word_saint_links_nothing(self):
        saint = entry(
            "saintDay4",
            "Day 4 of 8 — A Wonder Is Thy Mother | Weddase Maryam #Shorts",
            datetime(2026, 12, 28, 18, 0, tzinfo=TZ),
        )
        self.assertIsNone(linker.pick_short([saint], "2026-12-28", {}, DAY_2026_12_26))

    def test_evening_video_with_no_saint_marker_links_nothing(self):
        evening = entry(
            "eveningAnon",
            "A Wall of Safety #Shorts",
            datetime(2026, 12, 26, 18, 0, tzinfo=TZ),
        )
        self.assertIsNone(linker.pick_short([evening], "2026-12-26", {}, DAY_2026_12_26))

    def test_saint_titled_video_at_noon_links_nothing(self):
        saint = entry(
            "saintNoon",
            "A Wall of Safety | Saint Anthony the Great #Shorts",
            datetime(2026, 12, 26, 12, 0, tzinfo=TZ),
        )
        self.assertIsNone(linker.pick_short([saint], "2026-12-26", {}, DAY_2026_12_26))

    def test_verse_published_after_1pm_still_links(self):
        verse = entry(
            "breadDec16",
            "The Bread | Exodus 16:15 · John 6:35 #Shorts",
            datetime(2026, 12, 16, 13, 6, tzinfo=TZ),
        )
        day = {"verses": [{"ref": "Exodus 16:15"}, {"ref": "John 6:35"}]}
        chosen = linker.pick_short([verse], "2026-12-16", {}, day)
        self.assertIsNotNone(chosen)
        self.assertEqual(chosen["youtube_id"], "breadDec16")

    def test_family_short_at_noon_still_excluded(self):
        family = entry(
            "familyNoon",
            "Hritey Family — Kids Bible Story #Shorts",
            datetime(2026, 12, 26, 12, 0, tzinfo=TZ),
        )
        self.assertIsNone(linker.pick_short([family], "2026-12-26", {}, DAY_2026_12_26))

    def test_already_used_verse_is_not_relinked(self):
        verse = entry(
            "verseUsed",
            "Prepare the Way | Isaiah 40:3 & Matthew 3:3 #Shorts",
            datetime(2026, 12, 27, 12, 0, tzinfo=TZ),
        )
        day = {"verses": [{"ref": "Isaiah 40:3"}]}
        used = {"verseUsed": "2026-12-25"}
        self.assertIsNone(linker.pick_short([verse], "2026-12-27", used, day))

    def test_feed_entries_for_saint_only_day_link_nothing(self):
        # 2026-12-26 18:00 PT == 2026-12-27T02:00:00Z; noon PT == 20:00Z.
        xml = feed_xml(
            [
                (
                    "saintDec26",
                    "Day 2 of 8 — The Obedience of Mary | Saint Irenaeus of Lyons #Shorts",
                    "2026-12-27T02:00:00+00:00",
                ),
            ]
        )
        entries = linker.parse_entries(xml)
        self.assertEqual(entries[0]["date_pt"], "2026-12-26")
        self.assertEqual(entries[0]["published_pt"].hour, 18)
        self.assertIsNone(linker.pick_short(entries, "2026-12-26", {}, DAY_2026_12_26))

    def test_feed_entries_with_both_videos_link_the_noon_verse(self):
        xml = feed_xml(
            [
                (
                    "saintDec26",
                    "Day 2 of 8 — The Obedience of Mary | Saint Irenaeus of Lyons #Shorts",
                    "2026-12-27T02:00:00+00:00",
                ),
                (
                    "verseDec26",
                    "Give Thanks | Psalm 69:30 &amp; Colossians 2:7 #Shorts",
                    "2026-12-26T20:00:00+00:00",
                ),
            ]
        )
        entries = linker.parse_entries(xml)
        chosen = linker.pick_short(entries, "2026-12-26", {}, DAY_2026_12_26)
        self.assertIsNotNone(chosen)
        self.assertEqual(chosen["youtube_id"], "verseDec26")


if __name__ == "__main__":
    unittest.main()
