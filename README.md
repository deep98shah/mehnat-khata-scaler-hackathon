# मेहनत खाता · Mehnat Khata

**मेहनत का हिसाब, आपके हाथ में।**

Mehnat Khata is a multilingual, voice-first, installable PWA where daily-wage and temporary workers can keep their own record of work, agreed wages, attendance, advances, deductions and payments received. It is built for construction, farm, domestic, factory/textile, warehouse, hospitality, sanitation, event and other workers paid by the day, half-day, hour, shift or piece.

> Hackathon prototype. Every record is **worker-reported**. Records are not legally verified debts.

---

## Quick start (Docker)

```bash
git clone <this-repo> mehnat-khata
cd mehnat-khata
docker compose up --build
```

Open **http://localhost:3000**. That is the full app: the PWA and the API, served by one Node.js container.

- You do **not** need a `.env` file or any API key.
- Data is saved in `./data/mehnat-khata.json`. That folder is mounted into the container at `/data`, so records stay after `docker compose down` / `up` and after restarts.
- On the first start the server has no data. The app loads the fictional demo profiles and syncs them to the server.

Stop: `Ctrl+C`, or `docker compose down`.

## Run without Docker (Node 20+, Yarn 1)

```bash
cd frontend && yarn install && yarn build && cd ..
cd server && yarn install && cd ..
node server/index.js        # serves frontend/dist + /api on http://localhost:3000
```

Dev mode with hot reload: run `PORT=8002 node server/index.js`, then in `frontend/` run `yarn dev`. Vite runs on :5173 and proxies `/api` to :8002.

Engine unit tests: `cd frontend && yarn test`

## How to use it

1. **Home** opens in **Hindi**. Use the selector at the top right to switch between हिंदी / ગુજરાતી / English. The app remembers your choice.
2. Tap the big **बोलकर बताइए** mic. This one button handles everything. The assistant understands two things, "I worked" and "I got paid", plus questions:
   - `आज रमेश के यहाँ काम किया` → asks the daily wage → asks **"पैसे मिल गए या बाकी हैं?"** → if received, asks how much. Paying less than the wage leaves the rest pending.
   - `आज रमेश के यहाँ दो दिन काम किया, रोज के 800` → creates two days (yesterday and today) and asks you to confirm them
   - `आज रमेश के यहाँ काम भी किया और 800 रुपये भी मिले` → a work day whose payment was received; only the missing details are asked
   - `रमेश ने 1600 रुपये दिए` → asks "आज मिले?" → asks **"किस दिन के काम के पैसे हैं?"** → you say `8 और 9 तारीख`, `कल और परसों` or `10 से 13 तारीख`
   - A payment is **always saved**, even for a day with no logged work. That day shows as "paid, work not logged", and the assistant offers to add the work day. Money above the day's wages shows as **extra received**, never as a negative balance.
   - Questions such as `रमेश से कितने पैसे बाकी हैं?` (amount plus pending dates), `इस महीने मैंने कितने दिन काम किया?`, `कुल कितनी कमाई हुई?`, `मुझे पिछली बार कितना भुगतान मिला?` → answered from saved records. Nothing is saved for a question.
3. The conversation asks one question at a time, shown in large text, then reads a summary and waits for **हाँ / नहीं**.
   - The mic waits for about 2.5 seconds of silence before it stops, and opens again after each question. If nothing is heard, it repeats the question once.
   - `दोबारा` repeats, `पीछे` goes back and `रद्द` cancels.
   - `पता नहीं` / `बाद में` saves the day as pending, or offers to cancel.
   - Saying `नहीं` at the summary asks what to change, e.g. `तारीख कल की` or `मज़दूरी 900`.
4. **My Records** shows totals, paid / partly paid / pending days, employer-wise pending totals with their dates, extra received, "paid, work not logged" dates, filters, delete, and **Reset demo data**.
5. **Phone / IVR Demo** simulates a missed call → automatic callback → the Hindi greeting. After that you speak naturally, or use the keypad: `1` yes / received · `2` no / pending · day number or amount + `#` · `*` repeat · `0` speak. Records saved here go into the same database. **IVR Simulation — no real phone call is placed.**

Demo workers (fictional, switch on Home): **Raju Kumar** (construction, Jaipur: Ramesh, Sharma ji, Gupta Builders), **Sunita Devi** (domestic: Verma ji, Mehta family, Kapoor madam), **Mohan Patel** (textile, Surat: Patel Textiles, Shah Embroidery, Desai Godown).

## Voice and fallbacks

- Listening uses the browser **Web Speech API** (`hi-IN`, `gu-IN`, `en-IN`). Speaking uses **speechSynthesis**.
- If the browser has no speech recognition (Firefox, some in-app browsers), the app says so clearly and gives you a text box in the same conversation. Everything else still works.
- If the device has no voice for the selected language (Gujarati voices are often missing), the reply is shown as text and the app tells you that.
- Chrome's speech recognition uses Google's online service. When you are **offline**, type instead. All other features work offline.

## Offline and PWA

- `manifest.webmanifest` and the service worker (`frontend/public/sw.js`) make the app installable ("Add to Home screen") and let the app load offline.
- Records are saved on the device first (localStorage) and queued. They sync to the server JSON file when you are back online. The chip in the header shows "Saved", "pending sync" or "Offline".

## Architecture

```
frontend/  React 19 + TypeScript + Vite PWA
  src/engine/      local multilingual intent engine (no external API)
    normalize.ts   digits (०-९, ૦-૯), number words (दो, પાંચ, hundred, हज़ार, डेढ़, साढ़े…), punctuation
    lexicon.ts     hi/gu/en + Hinglish vocabulary for work, payment, advance, deduction, units, questions
    parser.ts      clause splitting, amount roles (rate / payment / advance / deduction / total), quantity, date, employer
    dialog.ts      conversation state machine: clarify → summarise → confirm → save (shared by app + IVR)
    query.ts       answers questions from stored records
    messages.ts    every assistant sentence in 3 languages
  src/data/        seed data, ledger calculations, offline-first sync store
  src/voice/       Web Speech recognition + synthesis wrappers
server/    Node.js + Express: JSON persistence (atomic writes) + static hosting on :3000
Dockerfile, docker-compose.yml   single container, ./data volume
```

The engine is modular. To add an AI model later, replace `parseUtterance()` in `parser.ts` with a call to the model that returns the same `Parsed` shape. The dialog, confirmation and ledger code stay the same.

### API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | health and storage location |
| GET | `/api/state` | full saved state (`{empty:true}` before the first sync) |
| POST | `/api/sync` | apply queued ops `{ops:[{type:'upsert'|'deleteRecord'|'replace', …}]}` |
| GET | `/api/summary/:workerId` | totals for one worker (for future IVR/SMS backends) |

### Calculations

- Each work day = one record at the agreed daily wage. Earnings = the sum of the daily wages.
- Each payment names the work day(s) it is for. It fills the earliest of those days first. Anything left over is **extra received** from that employer. It is shown on its own and is not used up by later days.
- A payment saved without dates (after "पता नहीं") counts towards the oldest unpaid days.
- Pending = the unpaid part of each logged day. Day status: **paid**, **partly paid** or **pending**.
- In this phase the voice flow covers daily wages only. Older advance, deduction, hourly, shift and piece records stay in storage but are hidden.

## Docs

- [`docs/demo-script.md`](docs/demo-script.md): three-minute demo script
- [`docs/pitch-deck-outline.md`](docs/pitch-deck-outline.md): pitch deck outline
- [`docs/limitations.md`](docs/limitations.md): limitations, including what a real IVR needs

## Licence

MIT. All people, employers and numbers in the demo data are fictional.
