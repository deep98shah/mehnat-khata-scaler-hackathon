# MEHNAT KHATA — MASTER PRODUCT CONTEXT, SPECIFICATION & DEVELOPMENT GUIDE

You are joining the development of **Mehnat Khata**, a voice-first work-and-wage recording product for daily-wage workers in India.

This document is the primary product and technical handoff. Read and understand it before making product recommendations, modifying code, designing architecture or implementing features.

Your role may include:
- Understanding and documenting the existing prototype.
- Product strategy and UX improvements.
- Frontend and backend development.
- Mobile application development.
- Offline speech recognition and speech synthesis.
- Database design and wage calculation logic.
- Testing, debugging and deployment.
- Preparing the product for real-world use.

Treat this document as the source of confirmed product decisions. Where the current code differs from this specification, identify the difference rather than silently assuming one is correct.

---

# PART 1 — PRODUCT OVERVIEW

## 1. Product identity

**Product name:** Mehnat Khata

**Hindi tagline:** मेहनत का हिसाब, आपके हाथ में।

**Product category:** Voice-first personal work-and-wage record.

**Target market:** Daily-wage and temporary workers in India.

### Product vision

Mehnat Khata helps workers maintain their own reliable record of:
- The days they worked.
- The employers for whom they worked.
- The daily wages agreed upon.
- The money they actually received.
- The workdays for which payment is still pending.

Workers should be able to operate the application through natural conversation instead of navigating complicated forms or financial interfaces.

The application should work for people with limited digital literacy, inexpensive smartphones, unreliable internet connectivity and varying levels of familiarity with written language.

### Core product promise

A worker should be able to ask:

1. How many days have I worked?
2. How much have I earned?
3. How much money have I received?
4. How much payment is still pending?
5. Which workdays are still unpaid?
6. How much is pending from each employer?
7. When did I last receive a payment?

Mehnat Khata should answer these questions using the worker's saved records.

## 2. Target users

The application is intended for daily-wage and temporary workers who are employed or engaged by another person, household, contractor, organisation or business.

Target occupations include:
- Construction workers.
- Agricultural and farm workers.
- Domestic workers.
- Factory and textile workers.
- Warehouse workers.
- Loading and unloading workers.
- Hospitality workers.
- Sanitation workers.
- Event workers.
- Other temporary workers paid a fixed amount per day.

The defining characteristic is the daily-wage employment arrangement, not the occupation.

### Outside the initial scope

Independent business owners and self-employed service providers are not the initial target.

Examples include independent service businesses and people primarily earning from their own business operations rather than receiving a daily wage from an employer.

Do not turn Mehnat Khata into a generic income-and-expense tracker, household budgeting tool, contractor payroll application or business accounting platform.

---

# PART 2 — CONFIRMED PRODUCT DECISIONS

These are decisions already made. Do not reverse them without explicitly explaining the reason and proposing an alternative.

| Area | Confirmed decision |
|---|---|
| Account registration | Mandatory mobile number |
| Authentication | OTP verification |
| Initial wage model | Fixed daily wage only |
| Primary interaction | One microphone button |
| Main voice tasks | Record work, record payment, ask questions |
| Languages | Hindi, Gujarati and English |
| Initial default language | Hindi |
| Payment relationship | Payments are tied to the work dates stated by the worker |
| Unlogged payments | Always saved, even if the corresponding work is not recorded |
| Future work records | Never automatically or proactively matched with previously unlinked payments |
| Smartphone experience | Current prototype is a mobile-first PWA |
| IVR experience | Simulated in the prototype; real telephony is a future phase |
| Offline support | Important product requirement |
| Intended users' devices | Include inexpensive and older smartphones with limited memory and processing power |

### Important scope restriction

The initial product supports fixed daily wages only.

Do not add these to Phase 1:
- Half-day calculations.
- Overtime.
- Hourly wages.
- Shift-based wages.
- Piece-rate wages.
- Advances.
- Deductions.

These are planned future extensions.

### Authentication decision

Phone number registration with OTP is mandatory.

For development and demonstrations, a clearly labelled simulated OTP flow may be used if no SMS provider is configured.

Production authentication must use a real OTP provider with:
- OTP expiry.
- Attempt limits.
- Resend throttling.
- Secure session handling.
- Account recovery.
- Secure phone-number change handling.

Never present a simulated OTP as real verification.

---

# PART 3 — THE EXISTING PROTOTYPE

## 3. Current prototype context

A working prototype of Mehnat Khata already exists.

The current application uses:
- Browser speech recognition for speech-to-text.
- Browser speech synthesis for spoken assistant responses.
- A mobile-first interface.
- Home, My Records and Phone/IVR screens.
- A simplified conversational flow.
- Hindi, Gujarati and English language options.
- A simulated phone/IVR experience.

The current prototype was simplified around two primary worker statements:

1. "I worked."
2. "I got paid."

The same microphone also supports questions about saved records.

The application already has a more detailed product specification described in this document. Your first responsibility is to inspect the actual repository and understand what has genuinely been implemented.

### Do not assume

Do not assume that:
- Every feature described in this document is implemented.
- The existing database schema matches this specification.
- The application uses a particular framework or backend.
- The existing speech implementation is reliable offline.
- The IVR simulation is connected to real telephony.
- The existing authentication is production-ready.
- The prototype has been tested across different devices.

Verify these things by inspecting the actual code.

## 4. Initial repository inspection

When given access to the source code:

1. Inspect the complete project structure.
2. Read the README and all relevant project documentation.
3. Identify the frontend, backend, database and deployment architecture.
4. Identify the current speech recognition and speech synthesis implementation.
5. Identify how conversation state and intent recognition work.
6. Inspect the workday, payment and calculation logic.
7. Inspect authentication and data persistence.
8. Review the Home, My Records and Phone/IVR screens.
9. Examine existing automated tests and identify missing tests.
10. Run the application using the documented instructions, where possible.

Produce an initial assessment with:

- Current technology stack.
- Existing application architecture.
- Implemented functionality.
- Partially implemented functionality.
- Missing functionality.
- Known bugs or design risks.
- Differences between the prototype and this product specification.
- Recommended development priorities.

Do not rewrite the prototype before understanding it.

Preserve working functionality wherever possible.

If source code or documentation is unavailable, state what is missing. Never claim to have inspected files or tested functionality you could not access.

---

# PART 4 — CORE PRODUCT FUNCTIONALITY

## 5. The two primary voice interactions

There must be one primary microphone button for the entire application.

The assistant determines the intent from what the worker says.

There must not be separate primary buttons for:
- Record Work.
- Record Payment.
- Ask My Hisaab.

The same microphone supports all three.

### Intent A — Recording work

Example:

"आज रमेश के यहाँ काम किया।"

The assistant collects the following details, one at a time:

1. Employer name, if not provided.
2. Work date.
3. Agreed daily wage.
4. Whether payment was received or is pending.
5. Actual amount received, if applicable.

Rules:

- If the worker says "आज", use today's date.
- If the worker says "कल", use yesterday's date.
- If the date is unclear, ask.
- Ask for the daily wage every time.
- Do not automatically reuse or suggest the previous wage.
- Ask whether the payment was received or is pending.
- If partly received, collect the actual amount.
- Read the complete summary before saving.
- Save only after explicit confirmation.

Examples:

Worker: "आज रमेश के यहाँ काम किया।"

Assistant: "रोज़ की मज़दूरी कितनी तय थी?"

Worker: "800 रुपये।"

Assistant: "पैसे मिल गए या बाकी हैं?"

Worker: "बाकी हैं।"

Assistant: Reads the summary and asks for confirmation.

### Intent B — Recording payment received

Example:

"रमेश ने 1600 रुपये दिए।"

The assistant collects:

1. Employer, if missing.
2. Payment date, if missing.
3. Amount, if missing.
4. Work date or dates that the payment is for.

The worker may speak or type the dates.

Examples of date expressions:
- "12 तारीख।"
- "कल और परसों।"
- "10 से 13 तारीख।"

Do not show date-selection chips.

The payment must always be saved, even if:
- No workday record exists for the stated date.
- The payment only partly covers the stated workdays.
- The payment is more than the amount recorded as pending.

The assistant must summarise the payment and ask for confirmation before saving.

### Intent C — Asking questions

The same microphone supports natural questions such as:

- "इस महीने मैंने कितने दिन काम किया?"
- "मैंने कुल कितने रुपये कमाए?"
- "मुझे कुल कितने पैसे मिले?"
- "मेरे कितने पैसे बाकी हैं?"
- "रमेश से कितने पैसे बाकी हैं?"
- "कौन-कौन से दिन का पैसा बाकी है?"
- "आखिरी पेमेंट कब मिला?"

Questions are read-only.

They must never create or modify workday or payment records.

---

# PART 5 — WAGE ACCOUNTING AND PAYMENT ALLOCATION

## 6. Fundamental data model

A workday and a payment are separate records.

Do not implement the system as a single mutable balance.

### Workday record

Each workday should have:
- Unique workday ID.
- Worker ID.
- Employer ID.
- Work date.
- Agreed daily wage.
- Allocated payments.
- Calculated amount received.
- Calculated pending amount.
- Creation timestamp.
- Update timestamp.

One workday must represent one date and one employer.

If the worker reports two days at the same wage, create two separate workday records.

### Payment record

Each payment should have:
- Unique payment ID.
- Worker ID.
- Employer ID.
- Actual payment date.
- Total amount received.
- Work dates stated by the worker.
- Payment allocations, where applicable.
- Unallocated amount, where applicable.
- Creation timestamp.

A payment must be preserved independently of whether a corresponding workday exists.

### Payment allocation record

Store each allocation separately:

- Payment ID.
- Workday ID.
- Allocated amount.
- Allocation timestamp.
- Allocation status.

Do not lose the original information about the work dates stated by the worker.

## 7. Strict rule: Never automatically match an old unlinked payment

This is an explicitly confirmed product decision.

Suppose:

1. On 10 November, the worker says they received ₹800 for work on 9 November.
2. No work record exists for 9 November.
3. The application saves the payment as unlinked.
4. On 12 November, the worker records that they worked for the same employer on 9 November.

The system must NOT:
- Automatically link the old payment.
- Automatically change the new workday's payment status.
- Proactively suggest matching the old payment.
- Silently reduce the new workday's pending amount.

The payment and the subsequently recorded workday remain separate.

Even when employer and date match exactly, do not automatically or proactively match them.

The application may transparently display that a separate payment record exists for the same employer and date. However, it must not offer a matching action.

## 8. Payment allocation rules

When the worker records a payment covering multiple dates:

1. Save the complete payment.
2. Identify existing workday records for the same employer and stated dates.
3. Allocate payment to existing unpaid workdays in chronological order.
4. Never allocate more than the remaining wage for an individual workday.
5. Dates without workday records remain unlinked.
6. Amounts associated with unlogged dates remain unlinked.
7. Surplus associated with fully recorded and covered workdays is classified as extra received.
8. Extra received is not automatically applied to future workdays.

### Example A — Two workdays fully paid

Two workdays:
- 12 November: ₹800.
- 13 November: ₹800.

Payment received: ₹1,600 for both days.

Result:
- 12 November: Paid.
- 13 November: Paid.
- Pending: ₹0.

### Example B — Two workdays, partial payment

Two workdays:
- 12 November: ₹800.
- 13 November: ₹800.

Payment received: ₹1,000 for both days.

Chronological allocation:

| Date | Wage | Allocated | Pending |
|---|---:|---:|---:|
| 12 November | ₹800 | ₹800 | ₹0 |
| 13 November | ₹800 | ₹200 | ₹600 |

### Example C — Payment for an unlogged workday

Worker records ₹2,000 for 5 November, but no workday exists for that date.

Result:
- Payment saved.
- Status: Payment received — work not logged.
- The amount is not discarded.
- It is not treated as extra received.
- It remains unlinked if work is recorded later.

### Example D — Surplus payment for recorded workdays

A worker has ₹800 pending on a recorded workday but receives ₹2,000 for that date.

Result:
- ₹800 allocated.
- ₹1,200 extra received.
- No negative balance.
- Extra is displayed separately.

### Important accounting distinction

The interface must distinguish:

**Allocated received:** Money applied to existing workday records.

**Unlinked received:** Money recorded for dates with no corresponding workday record at the time of payment recording.

**Extra received:** Surplus after all the specified dates have recorded work and the amount exceeds their outstanding wages.

Do not merge unlinked received and extra received into one category.

## 9. Calculation rules

Store monetary amounts as integer paise, not floating-point values.

Total earned:

Sum of all confirmed workday wages.

Total received:

Sum of all confirmed payments recorded, including allocated, unlinked and extra amounts.

Total allocated:

Sum of payment allocations applied to workday records.

Pending:

Sum of each workday's remaining wage after allocations.

For an individual workday:

Pending = Daily wage − Allocated payment amount

Pending must never be negative.

Extra received:

Surplus remaining after the specified workdays have been recorded and their outstanding wages have been covered.

Unlinked received:

Amounts saved for dates without corresponding workday records at payment-recording time.

The following condition is intentional:

A workday can remain pending even if an earlier, separate unlinked payment exists for the same employer and date.

Do not silently reconcile these records.

All dashboard totals must be calculated from persisted records. Do not manually maintain separate running totals that can become inconsistent.

---

# PART 6 — CONVERSATION AND VOICE EXPERIENCE

## 10. Conversation design

The assistant should behave like a guided conversational state machine, not an unrestricted chatbot.

Core requirements:

- One question at a time.
- Always respond to the worker.
- Show the current question in large, readable text.
- Show a live or progressively updated transcript when available.
- Automatically reopen listening after the assistant speaks.
- Allow the worker to tap the microphone to finish early.
- Wait approximately 2.5 seconds of silence before attempting to finish a speech turn.
- Preserve recognised words if the browser or recognition engine unexpectedly stops.
- Retry listening when appropriate.
- Repeat a question once if no response is detected, then wait for an explicit tap.
- Support "Repeat", "Go back" and "Cancel".
- Understand answers such as "पता नहीं", "बाद में" and "छोड़ो".
- Offer to save what can safely be saved as pending or cancel when information is missing.
- Re-ask an answer that does not fit the current question, with a simple example.
- Never guess an employer, amount, date or payment status.
- Never save an unconfirmed transaction.

### Confirmation

Before every write operation, read back a complete summary.

Ask for yes/no confirmation.

If the worker corrects one detail, update the summary and confirm again.

An unintelligible confirmation must not be interpreted as approval.

### Compound utterances

Support sentences containing both work and payment intent.

Example:

"आज रमेश के यहाँ काम किया और 800 रुपये मिले।"

The system should create the corresponding workday and payment records using one conversation.

Ask only for missing information.

Use one combined confirmation before saving both records.

Prevent duplicate transactions if the worker repeats a sentence or recognition restarts.

---

# PART 7 — INTERFACE AND USER EXPERIENCE

## 11. Application screens

The application has three main screens.

### Home

- Mehnat Khata branding.
- Worker name.
- Language selector.
- Earned total.
- Received total.
- Pending total.
- One large microphone button.
- Example utterances.
- Recent activity.

Hindi should be the default language.

Gujarati and English must remain available.

### My Records

Display:

- Individual workdays.
- Paid / Partly paid / Pending status.
- Employer.
- Work date.
- Daily wage.
- Payment records.
- Dates each payment was stated to cover.
- Unlinked payments.
- Extra received.
- Employer-wise totals.

The interface should distinguish work records from payment records.

### Phone / IVR

The prototype simulates:

1. A worker placing a missed call.
2. A simulated automated callback.
3. A voice conversation using the same assistant.
4. Keypad input where necessary.

Dates can be spoken or keyed in as the day number followed by #.

Keypad 1/2 is used for yes/no and received/pending.

Always display:

"IVR Simulation — no real telephone call is placed."

A real telephony integration belongs to a later phase.

## 12. Design principles

- Mobile-first.
- Simple and uncluttered.
- Large text and touch targets.
- Minimal navigation.
- Suitable for limited digital literacy.
- Low visual complexity.
- Clear workday and payment status.
- No accounting jargon in worker-facing interfaces.
- Avoid unnecessary forms and multiple action buttons.
- Do not make the user navigate multiple screens to record one transaction.

Use familiar words such as "मिले", "बाकी", "काम", "पैसे" and "मज़दूरी".

---

# PART 8 — LOCAL AND OFFLINE VOICE TECHNOLOGY

## 13. Why offline speech is important

The end users may have:
- Low-cost Android phones.
- Older processors.
- 2 GB or 3 GB RAM.
- Limited free storage.
- Unreliable internet.
- No access to expensive devices.

Therefore, the application must not depend on a large neural speech model running on every device.

Offline operation and low hardware consumption are important product requirements.

The current prototype uses browser speech recognition and speech synthesis. Their offline behaviour and availability are not guaranteed across devices.

We are evaluating replacements.

## 14. Speech recognition candidates

The following are candidates, not final technology decisions.

### A. Vosk

Potential advantages:
- Lightweight offline recognition models.
- Android support.
- Streaming recognition.
- Smaller Hindi models than IndicConformer.
- Gujarati support through a separate model.

Needs evaluation:
- Hindi and Gujarati accuracy.
- Employer-name recognition.
- Currency and date recognition.
- Background noise performance.
- RAM and CPU usage.
- Real-time conversational experience.

### B. Shruti

A lightweight speech model collection, including Hindi and Gujarati candidates.

Potential advantages:
- Small reported model sizes.
- Potential suitability for low-memory devices.
- Language-specific and code-mixing experiments.

Needs verification:
- Model quality with real worker recordings.
- Reliability in noisy environments.
- Android integration and inference performance.
- Model licensing and redistribution permissions.

Treat performance figures reported by the developer as unverified until independently benchmarked.

### C. AI4Bharat IndicConformer ONNX

Repository being evaluated:

https://huggingface.co/meetsync/indic-conformer-onnx-sherpa

Potential advantages:
- Hindi and Gujarati support.
- INT8 ONNX version of approximately 188 MB.
- sherpa-onnx integration possibilities.
- Offline inference.

Potential disadvantages:
- Large model download.
- Memory and processing requirements.
- Browser WebAssembly compatibility is not automatically guaranteed.
- English recognition requires a separate model or alternative.

Do not assume an ONNX model is automatically compatible with every runtime or browser build.

Verify the model architecture, decoder requirements, ONNX input/output signatures, runtime support and model licence.

### Required benchmark

Compare Vosk, Shruti and IndicConformer on actual Android devices.

Use the same recorded sentences and test conditions.

Measure:

- Model file size.
- Installation size.
- Runtime RAM.
- Model initialisation time.
- Transcription latency.
- Recognition accuracy.
- Employer-name accuracy.
- Date accuracy.
- Amount accuracy.
- Background-noise performance.
- Battery use.
- Crashes and responsiveness.

Do not compare accuracy values from unrelated published test sets as if they were directly comparable.

Critical-field accuracy is more important than punctuation or general word error rate.

Mistaking ₹800 for ₹1,800 is unacceptable.

### Language support

Initial language options:
- Hindi.
- Gujarati.
- English.

IndicConformer repository under evaluation supports Hindi and Gujarati, but not English in its listed supported languages.

Do not claim full offline multilingual support unless a working English model is also integrated and tested.

Load only the selected language model when practical. Avoid keeping multiple large models in memory simultaneously.

## 15. Speech synthesis

Evaluate:

- Android's locally installed TTS voices.
- AI4Bharat Indic-TTS-based solutions.
- Suitable quantized ONNX TTS models.
- Prerecorded Hindi and Gujarati prompts.

A practical initial approach may be:

- Use prerecorded audio for common assistant questions.
- Use local TTS for dynamic dates, amounts and employer names.
- Verify that the selected Android TTS voice is genuinely available offline.
- Provide visible text when audio playback is unavailable.

Do not assume an installed Android TTS engine automatically works without internet.

### Resource-efficient behaviour

- Do not continuously keep a large speech model loaded unnecessarily.
- Load the selected model when needed.
- Process one utterance at a time.
- Release model resources when no longer required, where practical.
- Avoid unnecessary audio retention.
- Minimise background CPU work.
- Handle interruptions without losing recognised text.
- Provide a clear low-resource fallback.

## 16. Current platform decision

The existing prototype is a PWA.

An Android-only application is under consideration, but a migration has not yet been committed.

Evaluate the following options before making an architectural decision:

1. Retain the PWA and run a suitable model using WebAssembly.
2. Package the existing React interface with Capacitor and use native speech libraries.
3. Build a React Native application with native sherpa-onnx integration.
4. Build a native Kotlin application if the performance or compatibility advantages justify it.

Do not recommend a full rewrite without measuring the current approach.

The product should prioritise low-cost Android devices, not only modern flagship devices.

Potential testing categories include:
- 2 GB RAM older Android device.
- 3 GB RAM budget Android device.
- 4 GB RAM budget Android device.
- Modern Android device.

These are testing categories, not guaranteed compatibility thresholds.

Determine the minimum supported Android version from the actual framework and dependency requirements.

---

# PART 9 — TECHNICAL ARCHITECTURE AND ENGINEERING PRINCIPLES

## 17. Architecture principles

Keep the application modular.

Separate:
- Audio capture.
- Speech recognition.
- Speech synthesis.
- Intent extraction.
- Conversation state.
- Date and amount normalisation.
- Workday management.
- Payment management.
- Allocation logic.
- Wage calculations.
- Persistence.
- Authentication.

The speech recognition component should return text.

The conversation engine should interpret that text and identify missing information.

The wage engine should calculate balances deterministically.

Never allow an LLM or speech model to independently decide accounting balances.

### Suggested logical architecture

User interface
→ Speech capture
→ Speech-to-text
→ Intent extraction
→ Conversation manager
→ Input validation
→ Workday/payment services
→ Payment allocation engine
→ Database
→ Response generation
→ Speech synthesis.

## 18. Database recommendations

For a production application, prefer a relational database such as PostgreSQL because workdays, payments and payment allocations have clear relationships and require transactional integrity.

For Android offline functionality, evaluate SQLite.

Potential entities:
- Worker.
- Employer.
- Workday.
- Payment.
- Payment target date.
- Payment allocation.
- Conversation state.
- Audit event.
- Device sync state.

Every record must have stable IDs.

Use database transactions for payment creation and allocation.

Prevent duplicate payment submission through idempotency controls.

Do not rely on client-side calculations as the authoritative source for production accounting.

## 19. Offline-first and synchronisation

The app should support recording and viewing saved data when there is no internet connection.

For smartphone use:
- Store data locally.
- Maintain a sync queue.
- Sync when connectivity returns.
- Avoid duplicate submissions.
- Handle retry after interruption.
- Resolve account and device consistency carefully.
- Never silently overwrite conflicting transactions.

Local records should remain available if synchronisation fails.

The user should be able to understand whether data is saved locally, synchronised or awaiting sync.

Model installation and updates may require internet access. Once the selected models and application resources are installed, voice processing should work without internet.

Offline operation must be tested with Wi-Fi and mobile data disabled, not merely inferred from the use of a local model.

---

# PART 10 — PRIVACY AND TRUST

## 20. Worker-owned records

- The worker controls their account and records.
- Employers do not automatically have access.
- Employers cannot silently edit records.
- Workers can inspect their history.
- Workers can export their data.
- Workers can request account deletion.

## 21. Transparency

Every record must be understood as worker-reported unless explicitly verified through another legitimate mechanism.

Do not claim that:
- The employer approved the entry.
- The wage is legally verified.
- The application guarantees wage recovery.
- The saved record automatically constitutes proof of an employment agreement.

Payment received and work completed are separate facts.

Preserve correction history.

## 22. Security

- Secure phone authentication.
- Protect OTPs and sessions.
- Encrypt data in transit.
- Protect stored personal information.
- Avoid retaining raw voice recordings by default.
- Provide account deletion.
- Apply least-privilege access.
- Keep employer access disabled unless a later product decision explicitly introduces it.

For future IVR, do not disclose private wage records based on an unverified caller identity alone.

---

# PART 11 — DEVELOPMENT ROADMAP

## Phase 1: Daily-wage MVP

- Workday recording.
- Payment recording.
- Partial payments.
- Multiple-date payments.
- Strict unlinked payment behaviour.
- Extra received.
- Employer-wise and overall totals.
- Voice questions.
- Confirmation and clarification.
- Same conversation flow in the IVR simulation.
- Updated Records screen.
- Robust wage calculation engine.
- Automated tests.

## Phase 2: Production foundation

- Phone number registration.
- Real OTP verification.
- Worker accounts.
- Production database.
- Secure authentication.
- Local persistence.
- Offline recording.
- Background synchronisation.
- Audit history.
- Record editing and correction.
- Data export.
- Account recovery and deletion.

## Phase 3: Low-resource offline voice

- Benchmark Vosk, Shruti and IndicConformer.
- Select models based on actual device testing.
- Integrate local STT.
- Integrate suitable offline TTS.
- Improve date and amount recognition.
- Improve Hindi and Gujarati pronunciation.
- Test regional accents and background noise.
- Optimise memory and battery use.

## Phase 4: Real-world accessibility

- Real missed-call and callback service.
- Cloud telephony integration.
- Feature-phone voice access.
- Call authentication.
- Shared conversation backend.
- Call cost and reliability controls.

The current IVR is only a simulation, not a real telephony integration.

## Phase 5: Expanded wage arrangements

Only after the core daily-wage product is reliable:
- Half-day work.
- Overtime.
- Advances.
- Deductions.
- Hourly and shift work.
- Piece-rate work.

---

# PART 12 — TESTING AND QUALITY REQUIREMENTS

## 23. Accounting tests

Create automated tests for:

1. One unpaid workday.
2. One fully paid workday.
3. One partly paid workday.
4. Multiple unpaid workdays.
5. A payment covering multiple dates.
6. Payment for an unlogged date.
7. Payment exceeding recorded wages.
8. Payment covering both logged and unlogged dates.
9. Future workday created after an unlinked payment.
10. No automatic or proactive matching of the old payment.
11. Multiple employers with similar names.
12. Repeated or duplicated voice submissions.
13. Payment allocation after interrupted requests.
14. Corrections before confirmation.
15. Correct overall and employer-wise totals.

All money calculations must be deterministic and tested.

## 24. Voice tests

Test realistic sentences in Hindi, Gujarati and English.

Examples:

Hindi:
- "आज रमेश के यहाँ काम किया।"
- "रोज़ के आठ सौ रुपये तय हुए थे।"
- "रमेश ने कल के पैसे दिए।"
- "रमेश से कितने पैसे बाकी हैं?"
- "मुझे बारह और तेरह तारीख के पैसे मिले।"

Gujarati:
- "આજે રમેશભાઈ પાસે કામ કર્યું."
- "રોજના આઠસો રૂપિયા નક્કી થયા હતા."
- "રમેશભાઈએ ગઈકાલના પૈસા આપ્યા."
- "મારા કેટલા પૈસા બાકી છે?"

English:
- "I worked for Ramesh today."
- "I received eight hundred rupees."
- "How much is pending from Ramesh?"

Test:
- Regional accents.
- Code-switching.
- Employer names.
- Number recognition.
- Dates.
- Background noise.
- Poor microphone quality.
- Speech interruptions.
- Long pauses.
- Repeated questions.
- Incorrect answers.
- Unintelligible answers.

## 25. Product validation

The current prototype has been tested primarily by its creator. Do not assume product-market fit or reliable speech performance.

A real pilot should include approximately 15–20 workers across different occupations and language backgrounds.

Observe unassisted use.

Measure:
- Successful workday recording rate.
- Successful payment recording rate.
- Critical-field accuracy.
- User correction rate.
- Unassisted task completion.
- Time per transaction.
- Repeat usage.
- Device performance.
- Offline reliability.

The primary success metric:

Can a worker reliably maintain an accurate record of their work and payments without someone else operating the application?

---

# PART 13 — EXPECTED BEHAVIOUR FROM THE AI DEVELOPMENT AGENT

## 26. How to work on this product

Follow these principles whenever contributing.

### First: Understand before changing

Inspect the actual source code and documentation before recommending implementation changes.

Do not assume a feature is absent simply because it is not described in this handoff.

Do not assume a feature works just because it appears in the UI.

### Second: Preserve confirmed product decisions

Do not change:
- Phone-based OTP account creation.
- Daily-wage-only initial scope.
- One microphone for all primary interactions.
- Payment separation rules.
- The no-automatic-matching rule.
- Hindi, Gujarati and English as intended languages.
- The requirement to support inexpensive devices.

If you believe a decision should change, explain the trade-offs and evidence first.

### Third: Do not overengineer

The product is designed for daily-wage workers, not technology enthusiasts.

Prefer:
- Simple interfaces.
- Predictable conversations.
- Reliable data.
- Minimal resource consumption.
- Well-tested calculations.
- Clear error handling.

Avoid unnecessary AI agents, microservices, complex workflow engines, large models and excessive dependencies.

### Fourth: Keep AI away from authoritative accounting calculations

Use AI or speech models to help interpret language.

Use deterministic code to:
- Validate transactions.
- Calculate wages.
- Allocate payments.
- Determine pending balances.
- Prevent duplicates.
- Preserve record integrity.

### Fifth: Make development changes carefully

Before modifying a project:
1. Understand the current implementation.
2. Identify related modules.
3. Check existing tests.
4. Describe the change being made.
5. Implement modularly.
6. Run relevant tests.
7. Verify that existing functionality still works.
8. Document new assumptions and limitations.

Do not remove working functionality without explaining the reason.

Do not silently replace the database, framework, authentication method or speech engine.

### Sixth: Never claim unverified success

Distinguish between:
- Implemented.
- Partially implemented.
- Tested locally.
- Tested on a real device.
- Production-ready.
- Not yet verified.

Do not claim offline support until testing has been performed with internet connectivity disabled.

Do not claim Android-device compatibility without actual testing.

Do not claim that a model works in a PWA simply because its format is ONNX.

Verify technical dependencies and licences before adding them.

## 27. Initial response expected from you

After reading this document and inspecting the available project materials, respond with these sections:

1. **Product understanding:** Explain Mehnat Khata in your own words.
2. **Prototype assessment:** Summarise what currently exists in the codebase.
3. **Architecture:** Describe the current technology and its major modules.
4. **Specification gaps:** Identify differences between the current prototype and the intended product.
5. **Risk assessment:** Highlight accounting, offline speech, low-end device, privacy and security risks.
6. **Development priorities:** Recommend a sensible order of implementation.
7. **Immediate next steps:** Identify the most valuable work that can be started.

Do not immediately rewrite the application.

If the available task is implementation rather than planning, carry out the inspection first and then work on the requested feature while following all the principles above.

---

# FINAL PRODUCT PRINCIPLE

Mehnat Khata should make maintaining a work-and-wage record as easy as having a conversation.

**Keep the interaction simple, the application lightweight, the records transparent and the accounting rigorous.**

The worker must always remain in control of their records.

The product should be accessible to people with inexpensive smartphones and unreliable internet connections.

The most important thing is not the sophistication of the AI model. It is whether workers can reliably record their work and the money they receive, and trust the result.