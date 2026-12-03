#!/usr/bin/env python3
"""Link today's public YouTube Short into data/days.json and deploy.

Reads the HRITEY channel's public RSS feed, finds Shorts published on the
given Pacific date that are not already in days.json, writes that day's
`video` field, then commits and pushes so GitHub Pages can serve it.

Does nothing if there is no new Short, if the day already has a video,
or if days.json has no entry for that date. Never overwrites an existing
video value.

Usage:
  python3 tools/link-daily-short.py --dry-run
  python3 tools/link-daily-short.py --push
  python3 /workspace/hritey/scripts/link-daily-short.py --dry-run

Options:
  --dry-run       Print what would change; do not write, commit, or push
  --push          After writing, commit and push to origin (default branch)
  --no-commit     Write days.json only
  --date YYYY-MM-DD   Use this Pacific date instead of today
  --repo PATH     Path to the hritey-site checkout (default: auto-detect)
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import xml.etree.ElementTree as ET

CHANNEL_ID = "UCaC4pFDrIPt20YENt1bmqfw"
FEED_URL = f"https://www.youtube.com/feeds/videos.xml?channel_id={CHANNEL_ID}"
TZ = ZoneInfo("America/Los_Angeles")
USER_AGENT = "HRITEY-link-daily-short/1.0 (https://hritey.com)"

ATOM = "http://www.w3.org/2005/Atom"
YT = "http://www.youtube.com/xml/schemas/2015"
MEDIA = "http://search.yahoo.com/mrss/"

FAMILY_MARKERS = (
    "hritey family",
    "kids bible story",
    "kids bible stories",
)


def today_pt() -> str:
    return datetime.now(TZ).date().isoformat()


def find_repo(explicit: str | None) -> Path:
    if explicit:
        p = Path(explicit).resolve()
        if not (p / "data" / "days.json").is_file():
            sys.exit(f"No data/days.json under --repo {p}")
        return p
    here = Path(__file__).resolve()
    for cand in (
        here.parent.parent,  # tools/ -> repo root
        Path("/workspace/hritey/site"),
        Path.cwd(),
    ):
        if (cand / "data" / "days.json").is_file():
            return cand.resolve()
    sys.exit("Could not find the hritey-site checkout (data/days.json missing).")


def fetch_feed() -> bytes:
    req = urllib.request.Request(FEED_URL, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def parse_entries(xml_bytes: bytes) -> list[dict]:
    root = ET.fromstring(xml_bytes)
    entries = []
    for el in root.findall(f"{{{ATOM}}}entry"):
        vid = el.findtext(f"{{{YT}}}videoId") or ""
        title = el.findtext(f"{{{ATOM}}}title") or ""
        published = el.findtext(f"{{{ATOM}}}published") or ""
        link = ""
        for ln in el.findall(f"{{{ATOM}}}link"):
            href = ln.attrib.get("href") or ""
            if href:
                link = href
                if ln.attrib.get("rel") in (None, "alternate"):
                    break
        desc_el = el.find(f"{{{MEDIA}}}group/{{{MEDIA}}}description")
        description = (desc_el.text or "") if desc_el is not None else ""
        thumb = f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg" if vid else ""
        published_pt = None
        if published:
            # RSS dates are like 2026-12-03T20:00:30+00:00
            dt = datetime.fromisoformat(published.replace("Z", "+00:00"))
            published_pt = dt.astimezone(TZ)
        entries.append(
            {
                "youtube_id": vid,
                "title": title,
                "url": link,
                "description": description,
                "thumbnail_url": thumb,
                "published": published,
                "published_pt": published_pt,
                "date_pt": published_pt.date().isoformat() if published_pt else None,
            }
        )
    return entries


def is_short(entry: dict) -> bool:
    url = (entry.get("url") or "").lower()
    title = entry.get("title") or ""
    if "/shorts/" in url:
        return True
    return bool(re.search(r"#\s*shorts\b", title, re.I))


def is_family(entry: dict) -> bool:
    # Only the title: Daily Bread descriptions also mention The Hritey Family.
    title = (entry.get("title") or "").lower()
    return any(m in title for m in FAMILY_MARKERS)


def existing_video_ids(days: dict) -> dict[str, str]:
    """Map youtube_id -> date for every day that already has a video."""
    used = {}
    for date, day in days.items():
        if not isinstance(day, dict):
            continue
        vid = (day.get("video") or {}).get("youtube_id") if isinstance(day.get("video"), dict) else None
        if vid:
            used[vid] = date
    return used


def day_has_video(day: dict) -> bool:
    video = day.get("video")
    if not video:
        return False
    if isinstance(video, dict):
        return bool(video.get("youtube_id"))
    return True


def pick_short(entries: list[dict], date: str, used: dict[str, str], day: dict) -> dict | None:
    candidates = [
        e
        for e in entries
        if e.get("youtube_id")
        and e.get("date_pt") == date
        and is_short(e)
        and not is_family(e)
        and e["youtube_id"] not in used
    ]
    if not candidates:
        return None
    refs = []
    for v in (day.get("verses") or []):
        ref = (v.get("ref") or "").strip()
        if ref:
            refs.append(ref.lower())
    if refs and len(candidates) > 1:
        scored = []
        for e in candidates:
            title = (e.get("title") or "").lower()
            score = sum(1 for r in refs if r in title)
            scored.append((score, e["published"] or "", e))
        scored.sort(key=lambda t: (-t[0], t[1]))
        if scored[0][0] > 0:
            return scored[0][2]
    candidates.sort(key=lambda e: e.get("published") or "")
    return candidates[0]


def video_object(entry: dict) -> dict:
    vid = entry["youtube_id"]
    url = entry.get("url") or ""
    if "/shorts/" not in url:
        url = f"https://www.youtube.com/shorts/{vid}"
    return {
        "youtube_id": vid,
        "url": url,
        "title": entry["title"],
        "thumbnail_url": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
        "orientation": "portrait",
    }


def insert_video_line(raw: str, date: str, video: dict) -> str:
    video_json = json.dumps(video, ensure_ascii=False)
    pattern = re.compile(
        rf'(    "{re.escape(date)}": \{{\n      "side": ".*",)\n',
    )
    new, n = pattern.subn(lambda m: f'{m.group(1)}\n      "video": {video_json},\n', raw, count=1)
    if n != 1:
        raise RuntimeError(
            f"Could not surgically insert video for {date} (pattern matched {n} times). "
            "Refusing to rewrite the whole file."
        )
    # Validate before returning
    parsed = json.loads(new)
    got = parsed["days"][date].get("video")
    if got != video:
        raise RuntimeError(f"Insert for {date} did not produce the expected video object")
    return new


def git(*args: str, cwd: Path, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", *args],
        cwd=cwd,
        check=check,
        text=True,
        capture_output=True,
    )


def commit_and_push(repo: Path, date: str, video: dict, do_push: bool) -> None:
    # Configure identity only if missing (e.g. GitHub Actions)
    name = git("config", "--get", "user.name", cwd=repo, check=False)
    email = git("config", "--get", "user.email", cwd=repo, check=False)
    if name.returncode != 0 or not (name.stdout or "").strip():
        git("config", "user.name", "HRITEY", cwd=repo)
    if email.returncode != 0 or not (email.stdout or "").strip():
        git("config", "user.email", "selam@hritey.com", cwd=repo)

    git("add", "data/days.json", cwd=repo)
    staged = git("diff", "--cached", "--name-only", cwd=repo)
    if "data/days.json" not in (staged.stdout or ""):
        print("Nothing staged; skipping commit.")
        return
    msg = f"Link {date} Daily Bread Short in days.json ({video['youtube_id']})"
    git("commit", "-m", msg, cwd=repo)
    print(f"Committed: {msg}")
    if do_push:
        git("push", "origin", "HEAD", cwd=repo)
        print("Pushed to origin. GitHub Pages usually updates in a minute or two.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="Print the change; do not write or deploy")
    parser.add_argument("--push", action="store_true", help="Commit and push after writing days.json")
    parser.add_argument("--no-commit", action="store_true", help="Write days.json but do not commit")
    parser.add_argument("--date", help="Pacific date YYYY-MM-DD (default: today in America/Los_Angeles)")
    parser.add_argument("--repo", help="Path to the hritey-site checkout")
    args = parser.parse_args(argv)

    if args.push and args.no_commit:
        sys.exit("Use only one of --push and --no-commit")

    date = args.date or today_pt()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        sys.exit(f"Invalid --date {date!r}; expected YYYY-MM-DD")

    repo = find_repo(args.repo)
    days_path = repo / "data" / "days.json"
    raw = days_path.read_text(encoding="utf-8")
    data = json.loads(raw)
    days = data.get("days") or {}
    if date not in days:
        print(f"No days.json entry for {date}; nothing to link.")
        return 0
    day = days[date]
    if day_has_video(day):
        existing = day["video"]
        ident = existing.get("youtube_id") if isinstance(existing, dict) else existing
        print(f"{date} already has a video ({ident}); leaving it unchanged.")
        return 0

    print(f"Fetching channel feed ({CHANNEL_ID})…")
    try:
        xml_bytes = fetch_feed()
    except Exception as exc:
        print(f"Failed to fetch YouTube RSS: {exc}", file=sys.stderr)
        return 1
    entries = parse_entries(xml_bytes)
    used = existing_video_ids(days)
    chosen = pick_short(entries, date, used, day)

    today_shorts = [
        e for e in entries
        if e.get("date_pt") == date and is_short(e)
    ]
    if not chosen:
        family = [e["youtube_id"] for e in today_shorts if is_family(e)]
        already = [e["youtube_id"] for e in today_shorts if e["youtube_id"] in used]
        other = [e["youtube_id"] for e in today_shorts]
        print(f"No new Daily Bread Short for {date} to link.")
        if other:
            print(f"  Shorts seen that day: {other}")
        if family:
            print(f"  Skipped Hritey Family Shorts: {family}")
        if already:
            print(f"  Already used in days.json: {already}")
        return 0

    video = video_object(chosen)
    print(f"Would set days['{date}'].video to:")
    print(json.dumps(video, indent=2, ensure_ascii=False))

    if args.dry_run:
        print("Dry run: no files written.")
        return 0

    new_raw = insert_video_line(raw, date, video)
    days_path.write_text(new_raw, encoding="utf-8")
    print(f"Wrote {days_path.relative_to(repo)}")

    if args.no_commit:
        return 0
    if args.push:
        try:
            commit_and_push(repo, date, video, do_push=True)
        except subprocess.CalledProcessError as exc:
            err = (exc.stderr or exc.stdout or str(exc)).strip()
            print(f"git failed: {err}", file=sys.stderr)
            return 1
    else:
        print("Wrote days.json only. Re-run with --push to commit and deploy, or commit it yourself.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
