# Mehnat Khata — hackathon pitch deck

The five-slide deck is available as an editable PowerPoint (`pitch-deck.pptx`) and PDF (`pitch-deck.pdf`).

## 1. Problem and solution

Daily-wage workers may rely on verbal agreements and memory to track workdays, wage rates and partial payments. Mehnat Khata is a multilingual, voice-first daily-wage ledger: one microphone starts a conversation, the assistant asks for missing details, reads back a summary and saves only after confirmation. Every entry is worker-reported, not a legally verified debt.

## 2. Target users and reach

The initial users are daily-wage workers in construction, agriculture, domestic work, textiles, loading and similar occupations. A **proposed** first pilot is 50 workers in one local community; the location and any partner are not yet confirmed.

- The Ministry of Labour & Employment's e-Shram portal showed **32.07 crore cards issued** when accessed on 30 November 2026. This is broad unorganised-worker context, not a count of daily-wage users or a validated addressable market.
- MoSPI's PLFS 2023–24 reports **19.8% casual labour** among workers in usual status (all India). This is an employment-status share, not a direct product-market estimate.
- No adoption, reach, or pilot outcomes are claimed.

Sources:
- [e-Shram, Ministry of Labour & Employment](https://eshram.gov.in/indexmain) — live card count, accessed 30 November 2026.
- [MoSPI, Annual Report, Periodic Labour Force Survey July 2023–June 2024](https://mospi.gov.in/sites/default/files/publication_reports/AnnualReport_PLFS2023-24L2.pdf) — Statement 6, all-India, printed page 13.

## 3. Product demonstration

On the PWA, the worker speaks into the single mic, answers one clarification at a time, confirms the summary and sees paid, partly paid or pending workdays. For payments, they state the work dates; payment is still saved if work was not logged or the amount exceeds recorded wages. The Phone / IVR screen simulates a missed call, callback and keypad confirmation using the same conversation and ledger. No real call is placed.

## 4. Technology and dependencies

React, TypeScript and Vite provide the installable PWA. A local multilingual rules-based intent engine handles work, payments and questions without AI credentials. Browser Web Speech APIs provide recognition and speech synthesis where supported; text entry and on-screen replies are the fallbacks. An Express backend stores shared records in persistent JSON storage; the browser keeps records locally and syncs when online. The IVR is simulated. Real telephony would require a provider, number, callback/webhook flow, phone-grade speech services and consent/privacy controls.

## 5. Launch plan

**Proposed 0–3 months:** arrange a 50-worker pilot in one local community with a worker group or community organisation; the location and partner are not confirmed. Demonstrate the PWA and IVR simulation, then gather consent-based feedback on speech understanding, completion, corrections and continued use.

**Conditional 3–12 months:** expand to additional communities and languages only after learning from the pilot. Explore real IVR only with an appropriate partner, funding and privacy safeguards. These are proposed stages, not committed dates or achieved outcomes.
