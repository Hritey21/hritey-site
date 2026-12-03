# HRITEY app (`/app/`)

An installable PWA (Add to Home Screen) for Today's Bread. Static only — no
build step. The main site at the repo root is untouched; the app lives here so
it can be reviewed and merged on its own, and linked when ready.

## Why `/app/`

GitHub Pages already serves this repo at hritey.com. Putting the app under
`/app/` keeps the existing page, its URLs and its behaviour exactly as they
are, gives the PWA a clean `scope`/`start_url`, and lets the owner link to it
(`hritey.com/app/`) when approved.

## Preview locally

From the **repo root** (not this folder — the app reuses `../data/days.json`
and `../audio/`):

```bash
python3 -m http.server 8000
# phone-size preview: http://localhost:8000/app/
# a specific day:    http://localhost:8000/app/?date=2026-12-02
```

Check at 390×844 (Chrome DevTools device toolbar → iPhone size).

## What the owner fills in

### Daily content (unchanged workflow)

Verses, the saint's saying and quiz questions still come from
`data/days.json` at the repo root — see the main `README.md`. In that file:

- `verses` — the day's verses (shown in the bread card).
- `commentary` — the saint's saying in the scroll:
  `{"text": "…", "father": "…", "work": "…", "source_url": "…"}` or `null`.
  Only use verified quotes from a public-domain source. If it is `null`, the
  app shows a clearly marked placeholder instead of inventing a saying.
- `quiz` — questions for after the reading.
- Recorded readings in `audio/<date>.mp3` are picked up automatically.

### App-only file: `app/data/app.json`

```jsonc
"daily": {
  "2026-12-03": {
    "videoUrl": "https://www.youtube.com/shorts/VIDEO_ID", // or watch?v= / youtu.be link; "" = none yet
    "audioUrl": ""   // optional; "" uses ../audio/<date>.mp3, else the device voice
  }
},
"themeEth": { "Peace": "ሰላም" },          // optional word beside the weekly theme
"family": {
  "channelUrl": "https://www.youtube.com/@hriteyofficial",
  "episodes": [
    { "title": "Real episode title", "url": "https://www.youtube.com/watch?v=…",
      "note": "One line for parents.", "placeholder": false }
  ]
}
```

Until a day's `videoUrl` is set, the Watch button opens the HRITEY YouTube
channel and the page labels that as a placeholder. The seeded Family episodes
are likewise marked `placeholder: true` on the page until replaced.

### App icon

`app/icons/logo.svg` is the source mark (pomegranate and cross, matching the
approved logo). The PNG sizes, `apple-touch-icon.png` and the maskable icon
are generated from it. To use the approved JPG artwork instead, replace
`logo.svg` artwork (or regenerate the PNGs from that file) and keep the same
filenames.

## Notes

- **Streak** is stored only in `localStorage` (`hritey.streak.v1`) on the
  visitor's device. No account, no server, no tracking.
- **Scores are private** unless the visitor taps Share on the share card.
- **Push notifications are not included.** `sw.js` caches the shell and
  `app.js` keeps the service-worker registration on
  `window.HRITEY_APP.registration`, so a daily push subscription can be added
  later (iOS 16.4+ home-screen PWAs) without restructuring.
- The day's accent rotates through the six Oriental Orthodox churches
  (Eritrean, Ethiopian, Coptic, Syriac, Armenian, Indian/Malankara) by date.
