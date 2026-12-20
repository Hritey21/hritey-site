# hritey.com

The HRITEY website: **Today's Bread** (ዕለታዊ እንጀራ). Three KJV verses a day (1 Old Testament leading into 2 New Testament), a 3-question quiz, and share buttons.

Plain HTML, CSS and a little vanilla JavaScript. No frameworks, no build step, no cookies, no tracking, no analytics, no sign-up. Hosted on GitHub Pages (`CNAME` = `hritey.com`).

## Files

```
index.html              the page
credits.html            icon, font and scripture credits
app/                    the HRITEY app (installable PWA, see below)
data/days.json          the daily verses + quiz (edit this to add days) — shared by the site AND the app
assets/css/style.css    styles (site)
assets/css/manuscript.css  illuminated-manuscript design system shared by the site and the app
audio/                  one MP3 reading per day (made by tools/make_audio.py)
tools/make_audio.py     generates the audio for new days
assets/js/app.js        date line (Gregorian + Ethiopian), loads today's entry, quiz, share links
assets/img/             public-domain icons (web-sized .webp), og-v2.jpg share preview
assets/fonts/           Crimson Text + Noto Serif Ethiopic (subset), OFL license
favicon.png, apple-touch-icon.png
CNAME (hritey.com), .nojekyll
```

## Weekly theme

The site has **one theme per week, Sunday to Saturday** (separate from the social-media themes). Each day of the week brings 3 new verses that look at that theme from a different side. The theme shows small under the date as "This week: Hope" and is added to the share text.

The planned rotation lives in `data/days.json` under `"schedule"`, starting Sunday 22 November 2026:

1. Hope (22 Nov)
2. Peace (29 Nov)
3. Light in the Waiting (6 Dec)
4. Trust (13 Dec)
5. Gratitude (20 Dec)

The page picks the latest scheduled Sunday on or before the visitor's date, and only uses a scheduled theme once that week has daily entries. So after approval, Hope shows this week and Peace starts on its own on 29 November. Add the seven days for Light in the Waiting, Trust, and Gratitude before those Sundays, and those weeks will switch the same way, with no extra deploy step on the day.

Themes can also be named under `"weeks"`, keyed by the week's **Sunday** date (this overrides the schedule name if both are present):

```json
"weeks": {
  "2026-11-15": { "theme": "Joy" },
  "2026-11-22": { "theme": "Hope" }
}
```

To add a week: add it to `"schedule"` (and optionally `"weeks"`), then add its 7 days (below). Each day has a `side`: the day's angle on the theme, e.g. `"side": "We wait in hope"`. It shows small under "This week: …" and as "Tomorrow: …" on the quiz score screen the day before. It must say only what that day's three verses say. During fasts and feasts the week's theme can follow the Church calendar.

## How to add a day

1. Open `data/days.json`.
2. Copy an existing day inside `"days"` and paste it with a new date key in `YYYY-MM-DD` format, e.g. `"2026-11-22"`. Keep the commas between entries correct (JSON has no trailing commas).
3. Fill in:
   - `side`: the day's angle on the week's theme (shown on the page; see above).
   - `verses`: exactly 3, in order: 1 Old Testament verse, then 2 New Testament verses that quietly connect. `ref` like `"John 3:16"`, `text` copied **word for word from the KJV** (check it against a KJV source such as `https://bible-api.com/John%203:16?translation=kjv`). Write the divine name as `LORD` where the KJV prints it in small capitals.
   - `quiz`: 3 questions, one per verse. `verse` is the verse number in the list (0, 1, 2), `choices` are the options, and `answer` is the position of the right choice (0 = first, 1 = second, 2 = third). Mix up where the right answer sits (never 1st, 2nd, 3rd in order; question 3 not always last), keep choices about the same length, and word every question as `In <reference>, …?`.
   - `commentary`: leave `null`, or add a quote **only** from a Church Father before AD 451 that you have checked in a public-domain source:
     ```json
     "commentary": {
       "text": "the exact quote",
       "father": "St. Augustine",
       "work": "Tractates on the Gospel of John 46.3",
       "source_url": "https://www.newadvent.org/fathers/..."
     }
     ```
     It appears under the verses only when filled in. Never invent or paraphrase a quote.
4. Check the file is valid JSON (for example paste it into a JSON validator, or run `python3 -m json.tool data/days.json`).
5. Commit and push. GitHub Pages updates in a minute or two.

**Quiz:** when a visitor taps Start, the verse wording blurs (and can't be selected or copied) so answers come from memory. It clears at the score screen, on "Leave quiz", or if they leave the page.

**Old-word help:** under each verse the page lists only the old words found in it, using the shared `"glossary"` at the top of `days.json` (e.g. `"thy": "your"`). Add a word there once and it works for every day. Verses ending in `:` or `;` (correct KJV) get a soft "…" mark from CSS; the text itself is unchanged.

**Listen:** each day has a recorded reading in `audio/<date>.mp3` (the 3 verses with references, calm voice en-US-AndrewNeural, -10% rate, mono 48 kbps). It plays as a normal audio file, so it works on iPhone even with the silent switch on, and on Android. The button only shows when that day's file exists. **After adding days, run** `python3 tools/make_audio.py` (needs `pip install edge-tts` and ffmpeg). It creates audio only for days that don't have it yet (`--force` redoes all, or pass dates). Spoken text says "Lord" for LORD and "show" for shew; the verse shown on the page is never changed.

**Picture:** "Share as picture" (or "Save picture" where the browser can't share files) draws today's bread as an image in the HRITEY style, on the visitor's device.

**Which day is shown:** the visitor's local date. If there is no entry for today, the page shows the latest entry before today (so the site never goes blank) with a small "New verses coming soon" notice. Add days ahead of time.

## The app (`/app/`)

The app lives under its own path, `/app/`, so the website's existing pages and URLs stay exactly as they are, the app's service worker only controls `/app/`, and both read the **same** `data/days.json`. Open `https://hritey.com/app/` (or locally, below) and use **Add to Home Screen** — on iPhone the app itself shows the Share → Add to Home Screen hint.

- **Today (Home):** today's Daily Bread video, first verse and the saint's saying (the day's `commentary`), the pomegranate-red **Watch** button, **Listen**, and your streak.
- **Daily Bread tab:** this week's readings (Sunday–Saturday; catch up on missed days), all three verses, the quiz, and — after the quiz — a manuscript-style **share card** with your score and the verse (Web Share API where available, otherwise the card is saved as a picture / the link can be copied). Scores are never sent anywhere; they only leave the phone if the visitor shares the card.
- **Hritey Family tab:** the kids' cartoon channel and its episodes, from `app.family` in `data/days.json`.
- **Streak:** one pomegranate seed fills per consecutive day whose quiz is completed (reaching the share card) — opening the app or reading alone does not fill it. Kept only in the phone's `localStorage` (`hritey.streak.v2`; the v1 key, which counted app opens, is discarded on first run of the new code).
- **Listen:** if the day has `audio_url` in `data/days.json`, that recording plays; otherwise the website's `audio/<date>.mp3` is used if it exists, otherwise the device reads the verses and the saint's saying aloud.
- **Daily accent:** each day takes a subtle accent from one of the six Oriental Orthodox churches in turn (Eritrean, Ethiopian, Coptic, Syriac, Armenian, Indian/Malankara).
- **Video:** add `"video": { "youtube_id": "…", "title": "…", "thumbnail_url": "…" }` to a day to embed that YouTube Short in the app (the website's Watch button links to it). Until a day has one, the page falls back to the most recent earlier video. A copyable example, clearly marked `PLACEHOLDER`, is in `data/days.json` under `app.example_day_DO_NOT_PUBLISH` — it is never shown. After each noon-PT Short goes public, `tools/link-daily-short.py` fills the field in from the channel RSS feed (`python3 tools/link-daily-short.py --dry-run` or `--push`). A GitHub Action runs it through the posting window. It never overwrites an existing video.
- **Hritey Family episode:** the tab shows ONE card — the first entry of `app.family.episodes` in `data/days.json` (keep it newest-first; `title`, `url`, `youtube_id`, `thumbnail_url`, `note`). One tap plays it in place. To update it, copy the newest Hritey Family episode from the channel feed (`https://www.youtube.com/feeds/videos.xml?channel_id=UCaC4pFDrIPt20YENt1bmqfw`, filter for Hritey Family / Kids Bible Story). If `episodes` is empty, the tab shows only the channel button — never placeholder cards.
- **Push notifications are not in this version.** `app/js/push.js` holds the subscribe stub and `app/sw.js` marks where the `push` handler goes; sending a daily push needs a small external sender, which GitHub Pages cannot run.

## Preview locally

The page loads `data/days.json`, so open it through a small local server rather than double-clicking the file:

```
cd site
python3 -m http.server 8000
# then open http://localhost:8000          (website)
#          and http://localhost:8000/app/   (app — add ?date=YYYY-MM-DD to preview another day)
```

## Still to do

- Footer links: YouTube, TikTok and X (@hriteyofficial), Instagram (@hritey.official, https://www.instagram.com/hritey.official/) and the Facebook Page "Hritey" (https://www.facebook.com/profile.php?id=61597298803034) are linked in `index.html` and in the app footer (`app/index.html`).
- Commentary is `null` for every day so far (verified Church Father quotes not added yet; the approved design has no commentary line).

## Updates, crash safety net and rollback (Dec 15 2026)

- Auto-update: app/version.json must match APP_VERSION in app/js/app.js. Bump both (plus the ?v= cache-busters and CACHE in app/sw.js) on every release. Open apps check on open and when they come back on screen, and reload themselves (never mid-quiz or mid-video).
- Content backup: every good days.json is saved (Cache Storage + a slim localStorage copy), so the app opens with the saved copy if the network fails. Seeds are backed up the same way.
- Crash safety net: app/js/guard.js shows a fallback screen with today's verse and Reload / Fix the app if the app fails to start (or failed twice in a row). Fix the app (also in the footer) clears caches and the service worker and reloads; seeds stay.
- Rollback: tag the live version last-good-YYYY-MM-DD; tools/rollback.sh --push restores the code from the newest tag (data/ and audio/ untouched) and deploys.
- Notifications: 7 AM local with the day's verse; 7 PM nudge only if today's quiz isn't done (and the person read in the last 2 days); after 2+ missed days the 7 AM push is replaced once by Matthew 11:28. Deploy the worker with: cd push-worker && npx wrangler deploy
