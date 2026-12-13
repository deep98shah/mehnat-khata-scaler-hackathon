# Limitations of the prototype

## What has been verified, and where

| Area | Status |
|---|---|
| Ledger and conversation engine | 46 automated tests (`frontend`), including PRODUCT.md §23 accounting cases and §24 sentences |
| Login, privacy, server validation | 14 automated tests (`server`) on the JSON-file storage |
| Postgres storage | Written and type-checked; **not yet run against a real database** |
| Mac (Chrome) | Built and served locally; API flows checked with scripted conversations |
| iPhone Safari | Not yet tested at the time of writing |
| Android, low-end phones | **Not tested**. No device available |
| Offline voice (Shruti) | Integrated; tested on one speaker's 22 recorded sentences (21 fully understood). Not measured for other speakers, noise, memory or battery |

## Login is a demo

- The OTP is shown on screen ("Demo OTP — no SMS sent"). **It does not verify that the person owns the number.**
- Expiry, attempt limits, resend throttling and hashed sessions are already enforced on the server. A real SMS provider (and DLT registration in India) is still needed. It plugs in under `server/otp/`.
- **Start without login** creates an account with no phone number, tied to one browser. Logging out or clearing the browser's data loses access to it for good, and it can't be linked to a phone number yet. The demo button gives each visitor a private copy of the demo data in the same way. There is no limit on how many such accounts can be created.
- Not built yet: account recovery, changing a phone number, account deletion, data export.

## The IVR is simulated

- The **Phone / IVR** screen is a **simulation in the browser**. **No real phone call is placed.**
- A real version needs: a telephony provider and virtual number (Exotel, Knowlarity, Ozonetel, Twilio, Plivo), a missed-call webhook and callback, call-flow XML with DTMF, speech-to-text for 8 kHz phone audio in Hindi/Gujarati, text-to-speech prompts, and caller verification before reading out records. The conversation engine is plain TypeScript and can run on the server.

## Voice

- **Hindi offline:** Shruti runs on the device after a one-time ~30 MB download. Words appear on screen while you speak; this provisional text can change, and only the final text is used. On one speaker's 22 recorded test sentences, 21 were fully understood. We also tried Vosk, another offline recognizer, and it did worse (19 of 22). Accuracy for other speakers, background noise and low-memory phones is unmeasured.
- **Common misrecognitions are repaired only where the meaning is clear:** for example "no sir" as "नौ सौ" when an amount was asked, or "यहाँ" as "हाँ" at a yes/no question. Unusual amounts are read back as a question, e.g. "₹18 या ₹1,800?".
- **Gujarati and English** use the browser's speech recognition. In Chrome this needs internet. iPhone Safari has its own recognition.
- Spoken replies use the phone's own voices. Hindi replies say amounts and dates as words ("अठारह सौ रुपये", "बारह दिसंबर"). On iPhone the basic Lekha voice is used unless "Lekha (Enhanced)" is downloaded; the app shows a tip for this.
- **Gujarati replies are not spoken.** iPhone, Mac and Chrome have no Gujarati voice, so the reply is shown as text. Neural or cloud voices are planned for later.
- Typing works everywhere.

## Understanding

- **Online AI first, offline parser as fallback.** When the phone is online, the worker's opening sentence goes to an AI model on Groq's free tier. The model returns fixed fields (work or payment, employer, dates, wage, amount). The app writes them as one plain Hindi sentence and passes it to the same rule-based parser, so the same checks and read-back apply; the AI never saves anything. Short answers to the app's questions ("हाँ", "800", "कल") always use the offline parser.
- The offline parser is used when the phone is offline, when the AI takes longer than 3.5 seconds, fails or hits Groq's free-tier limits (which change over time), or when its fields don't read back the same way. It understands common Hindi, Gujarati, English and Hinglish phrasing, but not every dialect or long story.
- What goes to Groq: the sentence, today's date and the worker's employer names. Not the phone number or the worker's name. Groq's free tier is fine for a demo; real use needs a paid plan or a model hosted by us.
- Dates: आज / कल / परसों, "N दिन पहले", "12 तारीख", "12 और 13 तारीख", "10 से 13 तारीख", "11 दिसंबर", "दिसंबर की 11 तारीख", "28 नवंबर से 2 दिसंबर", "11/12", "11/12/2025", "15 जनवरी 2025", "सोमवार" / "पिछले सोमवार", "सब बाकी दिनों के" (with the same forms in Gujarati and English). A date with no year means the most recent one that is not in the future; the year is shown when it isn't the current year. Dates in the future and days a month doesn't have ("31 फरवरी") are asked again. A range covers at most 15 days. Loose periods such as "पिछले हफ्ते" or "पूरा महीना" are not understood; the app asks for exact dates.
- Questions (कितना कमाया, कितने पैसे मिले, कितने दिन काम किया) can name any period: आज, कल, a day ("12 नवंबर को", "सोमवार को"), a range ("10 से 15 तारीख तक"), a month ("अक्टूबर में"), इस/पिछले हफ्ते (Monday to Sunday), इस/पिछले महीने, इस/पिछले साल, or a year ("2025 में"). With no period the answer is for all time. "बाकी" (money still due) is always for all time.
- "दो दिन काम किया" without dates means the last two days ending today. This is always read back before saving.
- Only daily wages. Half-days, overtime, hourly, shift, piece-rate, advances and deductions are planned for later; the assistant says so.

## Accounting choices

- Amounts are whole rupees stored as integers (not paise). Fractional amounts are rejected.
- A payment's split across workdays is decided once, when it is saved. If a workday is later deleted, the money it had received shows as *received, work not logged*.
- A workday logged after a payment for the same date is **not** matched to that payment (PRODUCT.md §7). Its pending amount therefore includes money that may have been paid separately; both records stay visible.
- The server checks each payment's split but does not recompute it.
- Editing a saved record is not supported yet; delete and record again.

## Data

- Offline changes are queued on the device and sent in order. The server rejects invalid entries (for example a duplicate workday). The header then shows how many were not saved.
- On Render's free plan the Postgres database is deleted after 30 days.
- All records are **worker-reported**. They are not legally verified.
