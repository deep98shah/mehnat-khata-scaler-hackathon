# मेहनत खाता · Mehnat Khata

**मेहनत का हिसाब, आपके हाथ में।**

Mehnat Khata is a voice-first record of work and wages for daily-wage workers in India. Workers keep track of the days they worked, the wage agreed for each day, the money they received and what is still pending. They do it by talking to one microphone, in Hindi, Gujarati or English.

> Hackathon prototype. Every record is **worker-reported**. Records are not legally verified debts.

---

## Try it

**Deployed:** https://mehnat-khata-scaler-hackathon.onrender.com/

1. Open the link on a phone (Chrome on Android, Safari on iPhone). It opens in Hindi; switch language at the top.
2. Tap **डेमो खाता देखें** (Try the demo account). You go straight in, with no OTP, to your own private copy of demo worker Raju Kumar's records. Other visitors get separate copies, so nobody changes anyone else's data.
3. Or tap **बिना लॉगिन शुरू करें** (Start without login) for a new, empty khata. It is tied to this browser: after logging out, or clearing the browser's data, it can't be opened again.
4. Or log in with your own 10-digit mobile number. The app shows a **Demo OTP** on screen. No SMS is sent; this is not real verification.

## Run locally

Docker (one container: app + API, data in `./data`):

```bash
docker compose up --build        # http://localhost:3000
```

Without Docker (Node 20+):

```bash
cd frontend && yarn install && yarn build && cd ..     # or: npm install && npm run build
cd server && npm ci && cd ..
node server/index.js                                  # http://localhost:3000
```

Dev mode with hot reload: `PORT=8002 node server/index.js`, then `cd frontend && yarn dev` (Vite on :5173 proxies `/api` to :8002).

Tests: `cd frontend && npx vitest run` (ledger + conversation) and `cd server && npm test` (login, privacy, validation, AI endpoint with a fake Groq).
With a Groq key, `cd frontend && npx vitest run eval` compares the offline parser with the online AI on about 30 sentences (live API calls).

**Online AI (optional):** put `GROQ_API_KEY=…` in a `.env` file in the repo root (ignored by git and Docker builds). `node server/index.js` and `docker compose` both read it. `GROQ_MODEL` picks another Groq model (default `openai/gpt-oss-120b`). Without a key the app uses only its offline parser.

The microphone needs HTTPS on a phone. `localhost` works on the Mac; for a phone, use the deployed link.

## What a worker can do

One mic for everything. The assistant asks one question at a time, reads back a summary and saves only after a clear **हाँ**.

- **"I worked"**: `आज रमेश के यहाँ काम किया` → daily wage? → paid or pending? → how much? → summary → हाँ.
- **"I got paid"**: `रमेश ने 1600 रुपये दिए` → today? → for which days' work? (`कल और परसों`, `12 और 13 तारीख`, `10 से 13 तारीख`, `सब बाकी दिनों के`).
  - Every payment is tied to work dates. If the worker can't say, the assistant asks once more, then offers to cancel.
  - If a stated day has **no work logged**, the assistant asks that day's wage in the same conversation. One "हाँ" saves both. If the worker says `पता नहीं`, the money is saved as *received, work not logged* and stays separate.
- **Both at once**: `आज रमेश के यहाँ काम किया और 800 रुपये मिले` → asks only what is missing.
- **Questions** (never change records): `रमेश से कितने पैसे बाकी हैं?`, `इस महीने कितने दिन काम किया?`, `कुल कितनी कमाई हुई?`, `आखिरी पेमेंट कब मिला?`
- **Safety**: the same employer + date can't be logged twice. A repeated payment sentence isn't saved twice. "हाँ, लेकिन 900" is treated as a correction, not a yes. Spoken amounts like `साढ़े आठ सौ` (850), `आठसो`/`આઠસો` (800) and `800 नहीं 900` (900) are understood.
- **Phone / IVR (simulated)**: missed call → callback → the same conversation with keypad input. **No real phone call is placed.**

## How the money is counted

Workdays and payments are separate records.

- When a payment is saved, the app decides **once** how it applies to that employer's workdays for the dates the worker named. The earliest day is filled first, never above its remaining wage. This split is **stored** with the payment.
- Leftover money is **unlinked** if any named date had no logged work, otherwise **extra received**. The two are shown separately. Neither is used up by later work.
- A workday logged later is **never** matched to an older payment, even for the same employer and date.
- Pending = each day's wage minus what was applied to it. Received = all payments. Every total is calculated from saved records.
- Amounts are whole rupees.

## Login and privacy

- Phone number + OTP. The OTP step runs on the server: codes are hashed, expire in 5 minutes, allow 5 tries and can be resent after 30 seconds. Sessions use random tokens stored only as hashes.
- **The OTP is a demo.** `OTP_PROVIDER=demo` shows the code on screen. A real SMS provider plugs in as one file under `server/otp/` (see `server/otp/index.js`). Nothing else changes.
- **Online AI:** the worker's opening sentence, today's date and their employers' names are sent to Groq (free tier) to understand it. No phone number or worker name is sent. Check Groq's data terms before real use. The account screen says this in one line.
- Each worker only ever sees their own records. The server validates every entry: whole-rupee amounts, one workday per employer and date, and payments that can't pay a day more than its wage.

## Offline

- The app is an installable PWA. Records are saved on the phone first and sent to the server when online. The header shows *Saved*, *pending sync* or *Offline*.
- Logging in needs internet.
- **Voice offline:** Hindi can use **Shruti**, an on-device speech model (about 30 MB, downloaded once from a card on Home, Apache-2.0). It has not been benchmarked on low-end phones. Otherwise the browser's speech recognition is used, which in Chrome needs internet. Typing always works.

## Architecture

```
frontend/  React 19 + TypeScript + Vite PWA
  src/engine/     rule-based hi/gu/en understanding, the conversation state machine, and ai.ts (AI fields → sentence)
  src/data/       ledger (stored allocations, totals), offline store with sync queue, demo data
  src/voice/      browser speech + optional on-device Shruti (Hindi)
  src/pages/      Login, Home, मेरा हिसाब (records), Phone/IVR simulation
server/    Node.js + Express
  auth.js         phone + OTP, sessions
  otp/            OTP providers (demo now; SMS later)
  understand/     online sentence understanding (Groq now; another service plugs in here)
  sync.js         per-worker validation of queued changes
  storage/        Postgres (when DATABASE_URL is set) or a JSON file
render.yaml       Render blueprint: Docker web service + Postgres
```

### API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | status, storage kind, OTP provider |
| POST | `/api/auth/otp/request` | `{phone}` → sends an OTP (demo: returns it) |
| POST | `/api/auth/otp/verify` | `{phone, code}` → `{token, worker}` |
| POST | `/api/auth/guest` | `{demo?}` → `{token, worker}`: a new account without login; with `demo: true`, a private copy of the demo account |
| POST | `/api/auth/logout` | ends the session |
| GET/PATCH | `/api/me` | the logged-in worker; set name |
| GET | `/api/state` | this worker's employers and records |
| POST | `/api/sync` | apply queued changes; returns state and any rejected entries |
| GET | `/api/summary` | this worker's totals |
| POST | `/api/understand` | `{text, today, employers}` → AI fields for one sentence (503 when no key, 502 on failure, 20 per minute per worker) |

All but health and auth need `Authorization: Bearer <token>`.

## Deploy on Render

1. Push this repo to GitHub.
2. Render → **New → Blueprint** → choose the repo. `render.yaml` creates the web service and a Postgres database.
3. In the service's **Environment**, set `GROQ_API_KEY` (the blueprint asks for it). Without it the app works with its offline parser only.
4. Open the service URL. Render's free Postgres expires after 30 days.
5. A free web service sleeps after 15 minutes without visits, and the first visit then takes about a minute. Open the link a few minutes before a demo.

The database connection uses SSL for public host names and none for Render's internal host name; add `?sslmode=require` or `?sslmode=disable` to `DATABASE_URL` to override.

## Docs

- [`docs/demo-script.md`](docs/demo-script.md): three-minute demo
- [`docs/limitations.md`](docs/limitations.md): what is and isn't verified
- [`PRODUCT.md`](PRODUCT.md): product specification

## Licence

MIT. All people, employers and numbers in the demo data are fictional.
