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
2. Tap the big **बोलकर बताइए** mic. This one button handles everything, so you just speak naturally:
   - `आज रमेश के यहाँ दो दिन काम किया। रोज के 800 रुपये तय हुए थे।` → work entry, ₹1,600, asks for confirmation
   - `आज रमेश के यहाँ दो दिन काम किया।` → asks for the agreed daily wage
   - `आज मुझे 1,000 रुपये मिले।` → payment, asks who paid
   - `आज 500 रुपये एडवांस मिले।` → advance, asks which employer it belongs to (you can choose "not linked")
   - `आज रमेश के यहाँ काम भी किया और 800 रुपये भी मिले।` → work **and** payment; asks days + rate, then confirms both together
   - `गुप्ता ने 200 रुपये काट लिए` → a reported deduction, kept separate and never subtracted from earnings
   - Questions such as `इस महीने मैंने कितने दिन काम किया?`, `कुल कितनी कमाई हुई?`, `रमेश से कितने पैसे बाकी हैं?`, `मुझे पिछली बार कितना भुगतान मिला?`, `इस हफ्ते कितने घंटे काम किया?` → answered from saved records. Nothing is saved for a question.
3. The assistant shows the transcript, asks follow-up questions, shows a summary card, reads it aloud and waits for **हाँ / नहीं**. You can say or tap your answer. You can also correct it, e.g. `नहीं, रोज के 900`.
4. **My Records** shows totals, days/hours/shifts/pieces, employer-wise balances (amount due, or credit when payments are more than earnings), filters, delete, and **Reset demo data**.
5. **Phone / IVR Demo** simulates a missed call → automatic callback → the Hindi greeting. After that you speak naturally, or use the keypad: `1` yes · `2` no · digits + `#` for a number · `*` repeat · `0` speak. Records saved here go into the same database. **IVR Simulation — no real phone call is placed.**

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

- Earnings = quantity × agreed rate (daily, half-day, hourly, shift or piece)
- Received = payments + advances (advances are also shown on their own)
- Outstanding = max(0, earnings − received). If received is more than earnings, the extra is shown as **credit/advance**, never as a negative amount
- Deductions are recorded as "reported" and are **not** subtracted from earnings

## Docs

- [`docs/demo-script.md`](docs/demo-script.md): three-minute demo script
- [`docs/pitch-deck-outline.md`](docs/pitch-deck-outline.md): pitch deck outline
- [`docs/limitations.md`](docs/limitations.md): limitations, including what a real IVR needs

## Licence

MIT. All people, employers and numbers in the demo data are fictional.
