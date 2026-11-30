# Mehnat Khata: pitch deck outline

## 1. Title
**Mehnat Khata — मेहनत का हिसाब, आपके हाथ में।**
A voice-first personal work and wage record for daily-wage workers. It works on smartphones and, through missed-call IVR, on basic feature phones.

## 2. Problem
- India has hundreds of millions of informal workers in construction, farming, domestic work, factories and textiles, warehouses, hospitality, sanitation and events. Many are paid daily, hourly, by shift or by piece.
- Wage agreements are verbal. Advances, partial payments and deductions are tracked only in the employer's head or notebook.
- Many workers have limited literacy, use a basic phone, and speak Hindi, Gujarati or a mix of languages, not "app language".
- The result is underpayment, disputes over "kitna baaki hai?", and no personal evidence when they seek help.

## 3. Solution
- **One microphone button.** The worker just speaks: "आज रमेश के यहाँ दो दिन काम किया, 800 रोज".
- The assistant works out the intent (work, payment, advance, deduction or question). It asks only for what is missing, reads a summary back and saves only after confirmation.
- Questions such as "रमेश से कितने बाकी हैं?" are answered from the worker's own records.
- **Feature phones:** missed call → automatic callback → the same natural conversation, with keypad confirmation.
- Honest by design: every record is marked worker-reported, deductions are kept separate, and extra payments show as credit.

## 4. Target users and potential reach
- Primary users: daily, temporary and contract workers paid per day, hour, shift or piece.
- Secondary: worker unions, NGOs, legal-aid clinics and labour helplines. They can use a worker's khata (with consent) to support wage claims.
- Reach: smartphones for younger urban workers, and missed-call IVR for the large feature-phone population. Hindi and Gujarati first (North and West India corridors such as Surat, Ahmedabad and Delhi NCR), then more languages.

## 5. Product demo (screens)
Home with one mic · conversation with clarification and confirmation card · My Records with employer-wise balances · Phone / IVR simulator.

## 6. Technology and dependencies
- React + TypeScript PWA (installable, works offline, service worker, local queue with sync).
- Node.js + Express backend with persistent JSON storage in a Docker volume.
- Browser Web Speech API for recognition and speechSynthesis for replies.
- **A local multilingual intent engine** for Hindi, Gujarati, English and Hinglish: number words, units, dates, employer names and clause splitting. It needs no API key.
- Optional future dependencies: an AI model for harder language understanding (e.g. Sarvam / Bhashini / LLMs) and a telephony provider (Exotel / Twilio / Knowlarity) for real IVR.

## 7. Fallback plan
| Risk | Fallback |
|---|---|
| Browser has no speech recognition | Text box in the same conversation, plus clear messaging |
| No internet | App and records work offline; sync later. Text input instead of online speech recognition |
| No TTS voice for the language (often Gujarati) | Reply shown as large text, with a notice |
| Intent unclear | Clarifying question with quick-reply chips; never guesses employers, dates or amounts |
| Feature phone only | Missed-call IVR with keypad (1 = yes, 2 = no, digits + #) |
| AI provider outage (future) | Local rule-based engine stays the default path |

## 8. Business and impact model
- Free for workers.
- Partner-funded through NGOs, unions, CSR and state labour departments that want helpline and IVR capacity.
- Possible paid add-ons for organisations: anonymised wage-trend dashboards, and consent-based export of a worker's khata for legal aid.

## 9. Launch plan
1. **Pilot (0–3 months):** 2 worker clusters (e.g. Surat textile, Jaipur construction) with one NGO partner. Hindi and Gujarati. Smartphone PWA plus a real IVR number.
2. **Validate:** retention, records per worker per week, disputes resolved, and accuracy of the intent engine on real speech.
3. **Scale (3–12 months):** more languages (Marathi, Bengali, Tamil), WhatsApp voice notes, SMS summaries, union dashboards.
4. **Trust and safety:** consent-first data sharing, data stays with the worker, and a clear note that records are worker-reported.

## 10. Ask
Telephony credits and a pilot NGO partner, plus language data partners for speech in Hindi, Gujarati and mixed language.
