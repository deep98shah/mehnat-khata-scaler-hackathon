# Limitations of the prototype

## The IVR is simulated
- The **Phone / IVR Demo** screen is a **simulation in the browser**. **No real phone call is placed.** No missed call is received and no automated callback is made. The screen says this clearly: "IVR Simulation — no real phone call is placed".
- The simulator uses the same intent engine, conversation and database as the smartphone app. That shows how the IVR would behave, but the phone network, the telephony audio and the callback are all simulated.

### What a real missed-call + IVR integration needs
1. **A virtual number from a telephony provider** (Exotel, Knowlarity, Ozonetel, Twilio, Plivo or similar), with missed-call detection and outbound-call permissions in India (DLT/TRAI compliance for outbound calls and SMS).
2. **A webhook endpoint** (e.g. `POST /api/telephony/missed-call`) that receives the caller's number and starts an automatic callback through the provider's API.
3. **Call-flow handling** (provider XML/JSON, such as ExoML, TwiML or Plivo XML) that:
   - plays the greeting (pre-recorded audio or TTS),
   - records or streams the caller's speech,
   - collects DTMF keypad input (1 = confirm, 2 = change, digits + #).
4. **Telephony-grade speech-to-text** for 8 kHz phone audio in Hindi and Gujarati (e.g. Bhashini, Sarvam, Google, Azure), because browser Web Speech is not available on a phone call.
5. **Text-to-speech** in Hindi and Gujarati for replies (provider TTS or pre-generated prompts).
6. **Caller identity**: map the phone number to a worker profile, with OTP or PIN verification before records are read out.
7. Server-side use of the existing engine (`frontend/src/engine/*`). It is plain TypeScript with no browser dependency, so it can run in Node.
8. Costs, rate limits, call-recording consent and data-retention policies.

## Voice recognition and speech
- Recognition uses the browser's **Web Speech API**. It works best in Chrome/Edge on Android and desktop. Firefox and some in-app browsers do not support it. The app detects this and offers a text box instead.
- In Chrome, recognition is processed online by the browser vendor's service, so **voice input needs internet**. Offline, users type, and everything else keeps working.
- Speech synthesis depends on the voices installed on the device. **Gujarati voices are often missing.** In that case the reply is shown as text with a notice.
- Recognition quality varies with accents, background noise and mixed language.

## Intent engine
- **Phase 1 covers daily wages only.** The voice flow records work days at a daily wage, payments received linked to work dates, and questions.
  - Advances, deductions, half-days, overtime, and hourly, shift or piece-rate work are not in this phase. If the worker mentions them, the assistant says so politely.
  - Records of those kinds that were saved earlier stay in storage but are hidden.
- The local engine is rule-based. It understands common Hindi, Gujarati, English and Hinglish phrasing, but not every dialect or long story.
- New employer names are taken from patterns such as "X के यहाँ", "X ने", "X ને ત્યાં" and "at X". Unclear answers are asked again with an example; the engine never guesses.
- Dates it understands: आज / कल / परसों, "N दिन पहले", "12 तारीख", "12 और 13 तारीख", "10 से 13 तारीख", "कल और परसों". "12 तारीख" means the most recent 12th that is not in the future. Weekday names are not supported yet.
- "दो दिन काम किया" without dates means the last two days ending today (or ending on the date spoken). This is always confirmed before saving.
- A payment fills the earliest of its stated days first. Extra received is shown on its own and is not automatically used up by later work days.
- Listening waits about 2.5 seconds of silence. Some browsers still stop listening on their own; the app keeps the words heard so far and resumes listening.
- "This week" = the last 7 days, including today. "This month" = the calendar month.

## Data and security
- There are no user accounts or login. The demo has fictional worker profiles and one shared JSON database. A real deployment needs authentication (e.g. phone OTP), per-worker data isolation, encryption at rest and consent flows.
- Offline sync is last-write-wins at record level. Records use client-generated IDs, so replays are idempotent. There is no multi-device conflict resolution.
- "Reset demo data" replaces **all** workers' records with the original demo data.

## Legal
- All records are **worker-reported**. They are not legally verified debts or contracts. Balances are labelled "recorded outstanding" and deductions are kept as "reported", not applied.
