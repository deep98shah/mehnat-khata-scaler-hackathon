# Mehnat Khata: 3-minute demo script

**Setup (before you start):** run `docker compose up --build` and open `http://localhost:3000` in Chrome on a phone or in mobile view. Go to My Records and tap **Reset demo data**. Allow microphone access. Keep the volume on.

---

### 0:00–0:20 · The problem
> "Crores of daily-wage workers do not keep a written record of their wages. When a contractor says 'I already paid you', the worker has no proof. Mehnat Khata gives them a khata they can keep just by speaking."

Show the **Home** screen. It opens in **Hindi**. Point out the worker *Raju Kumar*, the three totals (earnings, payments received, outstanding) and the **one** big mic button. There are no separate task buttons.

### 0:20–1:05 · One button: "I worked"
1. Tap **बोलकर बताइए** and say: **"आज रमेश के यहाँ काम किया"**
   → *"रोज़ की मज़दूरी कितनी तय थी?"* → **"800"**
   → *"पैसे मिल गए या बाकी हैं?"* → **"मिल गए"** → *"कितने पैसे मिले?"* → **"500"**
2. The summary shows ₹800 earned, ₹500 received and ₹300 pending, and reads it aloud. Say **"हाँ"**. It replies with how much Ramesh still owes and for which dates.
3. Point out that the mic waits for you to finish speaking and opens again after each question.

### 1:05–1:35 · "I got paid", linked to work days
- Say **"रमेश ने 1600 रुपये दिए"** → *"क्या ये पैसे आज मिले?"* → **"हाँ"** → *"किस दिन के काम के पैसे हैं?"* → say the two oldest pending dates, e.g. **"8 और 9 तारीख"** → **"हाँ"**.
- Those days turn **paid**, and the balance drops.
- Ask **"रमेश से कितने पैसे बाकी हैं?"** → it speaks the amount and the pending dates. Questions never create a record.

### 1:35–1:55 · Honest records
Open **My Records**:
- Work days show **पैसे मिले / थोड़े मिले / बाकी**.
- *Sharma ji* shows **extra received** (never a negative balance) and one **"paid, work not logged"** date. That payment was saved even though no work was logged for that day.
- Every row is marked **worker-reported**.

### 1:55–2:15 · Languages
Switch to **ગુજરાતી**. The labels change. Tap an example, or say *"આજે રમેશ ને ત્યાં બે દિવસ કામ કર્યું, રોજના 800 રૂપિયા નક્કી થયા"*. Then switch to **English** and ask *"How much does Ramesh owe me?"*

### 2:15–2:50 · Feature phones: missed call + IVR (simulated)
Open **Phone / IVR Demo**. Point to the banner: **"IVR Simulation — no real phone call is placed."**
1. Tap **Simulate Missed Call** → missed-call notice → automatic callback → Hindi greeting.
2. Say **"रमेश ने आज 1000 रुपये दिए"** (or type it if voice is not available). When asked for the work date, key in the day number and **#**.
3. It reads the summary back: *"सही है तो 1 दबाएँ"*. Press **1** on the keypad.
4. Go back to Home. The new payment is in Recent Activity with a "via phone" tag, in the same database.

### 2:50–3:00 · Close
> "Mehnat Khata needs no API keys and keeps working offline. It runs from one `docker compose up`. Next step: connect a real telephony number so any worker can give a missed call and keep their khata."

---

**If voice recognition fails** (no internet, or a browser without the Web Speech API): the app shows this clearly. Type the same sentences into the text box. The conversation works exactly the same way.
