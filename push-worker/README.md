# HRITEY push sender (Cloudflare Worker)

Sends one "Today's Bread" Web Push per day at **7 AM in each subscriber's own time zone — and only at 7 AM (there is no evening reminder)**
to everyone who tapped **Allow daily bread notifications** in the HRITEY app.
GitHub Pages cannot send pushes, so this tiny Worker does it. Nothing here
is deployed yet — follow the steps below when ready. **Do not put the VAPID
private key in this folder, in git, or in any chat/email you would not want
leaked; it only ever goes into a Cloudflare secret (step 4).**

How it fits together:

- `app/js/push.js` (in the app) asks permission, creates the browser
  subscription with the VAPID **public** key, and POSTs it to this Worker's
  `/subscribe` endpoint.
- This Worker stores subscriptions in Cloudflare KV, wakes up on a Cron
  trigger, reads the day's first verse from `https://hritey.com/data/days.json`,
  and sends an encrypted Web Push (VAPID-signed) to every subscription.
  Expired subscriptions (HTTP 404/410 from the push service) are deleted.
- `app/sw.js` shows the notification ("Today's Bread" + the verse reference,
  pomegranate icon) and opens `/app/` when tapped.

## Deploy (one time, ~10 minutes)

You need: a free Cloudflare account and Node.js on your computer.

1. **Install tools and log in**
   ```bash
   cd push-worker
   npm install
   npx wrangler login
   ```
2. **Create the KV store and paste its id into `wrangler.toml`**
   ```bash
   npx wrangler kv namespace create PUSH_SUBSCRIPTIONS
   ```
   Copy the printed `id` over `REPLACE_WITH_KV_NAMESPACE_ID` in
   `wrangler.toml`.
3. **(Optional) Change the contact in `wrangler.toml`** — `VAPID_SUBJECT`
   is currently `https://hritey.com/`; a `mailto:you@example.com` address
   you read also works. Push services use it to contact the sender if
   something misbehaves.
4. **Add the VAPID private key as a secret** (this is the only place it
   ever goes; you received the generated private key separately from the
   public key that is already in `app/js/push.js` and `wrangler.toml`):
   ```bash
   npx wrangler secret put VAPID_PRIVATE_KEY
   ```
   Paste the private key when prompted. Never commit it.
5. **Deploy**
   ```bash
   npm run deploy
   ```
   Wrangler prints the Worker URL, e.g.
   `https://hritey-push.<your-subdomain>.workers.dev`.
   Check it: opening `<that URL>/health` should show `{"ok":true,...}`.
6. **Connect the app to the Worker**: in `app/js/push.js`, set
   ```js
   subscribeEndpoint: 'https://hritey-push.<your-subdomain>.workers.dev/subscribe',
   ```
   then push that change through the normal PR/merge so GitHub Pages
   serves it. Until this is done, the app button still records permission
   on the device but nothing is delivered.
7. **Test**: install HRITEY on the iPhone (Add to Home Screen), open it
   from the Home Screen, tap **Allow daily bread notifications**, and
   confirm. The first delivery arrives at the next 7 AM in your own time zone. (To see
   a subscription land immediately, open Cloudflare → Workers & Pages →
   your KV namespace after tapping Allow.)

## Notes and limits

- **iPhone/iPad**: Web Push works only in the *installed* Home Screen app
  (iOS 16.4+). In a Safari tab the app shows a gentle "Add to Home Screen
  first" hint instead of asking. Android/Chrome and desktop browsers can
  subscribe right away.
- **Timing (7 AM only)**: the Cron trigger runs every 15 minutes (`*/15 * * * *`). The
  app sends the device's IANA time zone with each subscription (and again
  whenever the app opens); the Worker keeps it with the subscription
  (default `America/Los_Angeles` when unknown) and sends when the
  subscriber's local hour is 7, once per local date (`lastSent`), so it
  survives daylight-saving changes and :30/:45 zones. The local hour is
  computed with `hourCycle: 'h23'`, so 7 AM can never be mistaken for 7 PM.
  There is no evening send in the code at all. (An earlier 7 PM nudge was
  removed in Dec 2026 after a tester received it at ~7:30 PM.) Time zone and last-sent
  date are also stored as KV key metadata so one `list` per run finds who is due.
  A new subscriber who joins after their local 7 AM starts tomorrow.
  Free-plan guard: at most 15 sends per run; any extras go out on the next
  15-minute run (still within the local 7 o'clock hour).
- **Content**: title is always "Today's Bread"; the body is the day's
  first verse as `Reference — text…`, for the subscriber's **local** date. If
  `days.json` has no entry for that date yet, the most recent earlier day is used.
- **Costs**: this fits comfortably in Cloudflare's free Workers/KV tiers
  for a small audience.
- **Rotating keys** (only if the private key ever leaks): generate a new
  pair, update the public key in `app/js/push.js` + `wrangler.toml`, put
  the new private key in the secret, redeploy both. Old subscriptions
  stop working and people tap Allow once more.
