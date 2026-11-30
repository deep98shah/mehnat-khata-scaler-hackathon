# Mehnat Khata: 3-minute demo script

**Setup (before you start):** run `docker compose up --build` and open `http://localhost:3000` in Chrome on a phone or in mobile view. Go to My Records and tap **Reset demo data**. Allow microphone access. Keep the volume on.

---

### 0:00–0:20 · The problem
> "Crores of daily-wage workers do not keep a written record of their wages. When a contractor says 'I already paid you', the worker has no proof. Mehnat Khata gives them a khata they can keep just by speaking."

Show the **Home** screen. It opens in **Hindi**. Point out the worker *Raju Kumar*, the three totals (earnings, payments received, outstanding) and the **one** big mic button. There are no separate task buttons.

### 0:20–1:05 · One button, many intents
1. Tap **बोलकर बताइए** and say:
   **"आज रमेश के यहाँ दो दिन काम किया।"**
   → It asks *"रोज़ की कितनी मज़दूरी तय हुई थी?"*
2. Say **"800 रुपये"** → the summary card shows 2 days × ₹800 = **₹1,600** and reads it aloud.
3. Say **"हाँ"** → it is saved, and it says how much Ramesh now owes.
4. Tap the mic again and say:
   **"आज रमेश के यहाँ काम भी किया और 800 रुपये भी मिले।"**
   → It finds **work and payment** in one sentence, asks how many days (tap **1 दिन**) and the rate, then confirms both together.

### 1:05–1:35 · Ask your hisaab
Tap the mic and ask:
- **"रमेश से कितने पैसे बाकी हैं?"** → spoken answer from saved records
- **"इस महीने मैंने कितने दिन काम किया?"**
- **"मुझे पिछली बार कितना भुगतान मिला?"**

Point out that questions never create a record.

### 1:35–1:55 · Advances, deductions, honesty
- Say **"आज 500 रुपये एडवांस मिले"** → it asks *which employer?*. Pick one, or choose "not linked".
- Open **My Records** and show the employer-wise balances. *Sharma ji* shows a **credit**, not a negative due. The reported deduction from *Gupta Builders* is kept separate. Every row is marked **"कामगार द्वारा दर्ज / worker-reported"**.

### 1:55–2:15 · Languages
Switch to **ગુજરાતી**. The labels change. Tap an example, or say *"આજે રમેશ ને ત્યાં બે દિવસ કામ કર્યું, રોજના 800 રૂપિયા નક્કી થયા"*. Then switch to **English** and ask *"How much does Ramesh owe me?"*

### 2:15–2:50 · Feature phones: missed call + IVR (simulated)
Open **Phone / IVR Demo**. Point to the banner: **"IVR Simulation — no real phone call is placed."**
1. Tap **Simulate Missed Call** → missed-call notice → automatic callback → Hindi greeting.
2. Say **"रमेश ने आज 1000 रुपये दिए"** (or type it if voice is not available).
3. It reads the summary back: *"सही है तो 1 दबाएँ"*. Press **1** on the keypad.
4. Go back to Home. The new payment is in Recent Activity with a "via phone" tag, in the same database.

### 2:50–3:00 · Close
> "Mehnat Khata needs no API keys and keeps working offline. It runs from one `docker compose up`. Next step: connect a real telephony number so any worker can give a missed call and keep their khata."

---

**If voice recognition fails** (no internet, or a browser without the Web Speech API): the app shows this clearly. Type the same sentences into the text box. The conversation works exactly the same way.
