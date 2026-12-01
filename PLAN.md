# Hackathon Registration Website: Build Plan

## 1. Overview

| Item | Detail |
|------|--------|
| **Goal** | A clean, single-page website that collects hackathon registrations |
| **Cost** | ₹0 (custom domain is optional and the only possible cost) |
| **Weight** | Target under 100 KB total. No frameworks, no build step |
| **Maintenance** | Near zero. Static site, no server to manage |
| **Build time** | About 4 to 4.5 hours. The deploy step itself is about 15 minutes |

---

## 2. Fill These In Before Building

The plan can't be finished without these. Collect them from the organizers first.

| Item | Your value |
|------|-----------|
| Hackathon name + tagline | |
| Date(s) and duration | |
| Format: online or in-person (decides whether the dietary field stays) | |
| Venue / platform | |
| Registration deadline (date + time, IST) | |
| Tracks / themes | |
| Prizes / perks | |
| Contact email | |
| Community social links + logo | |

---

## 3. Tech Stack

```
FRONTEND   HTML5 + CSS3 + vanilla JavaScript (static files)
              |  fetch() POST, Content-Type: text/plain
              v
BACKEND    Google Apps Script web app (doPost)
              |  appendRow()
              v
DATABASE   Google Sheets (one tab: "Registrations")
```

**Hosting:** GitHub Pages (free; the repo must be public on the free plan).

### Options considered

| Option | Verdict |
|---|---|
| **Google Form (linked or embedded)** | Simplest possible. Zero code, free, data lands in Sheets. **Fallback if time runs out.** Downsides: Google branding, limited design control |
| **Netlify Forms / Web3Forms / Formspree** | Easy, but free tiers cap submissions per month. Check current limits against your expected turnout |
| **Firebase (Firestore)** | Works and is free at this scale, but adds an SDK, a config and security rules for no gain over Sheets |
| **React / Next.js** | Overkill for one page; adds a build step |
| **Node.js backend** | Needs a hosted server; free tiers sleep or have limits |
| **Static site + Apps Script + Sheets (chosen)** | Free, no server, organizers see data live in a spreadsheet |

### Known limits of the chosen stack

- Apps Script has daily quotas. A community hackathon is well within typical use, but this is not "unlimited".
- `MailApp` (confirmation emails) is capped per day on a regular Gmail account (about 100 recipients/day). Use it only if turnout is small.
- Keep the Sheet private. Share it only with organizers, because it holds phone numbers and emails.

---

## 4. Page Structure (single page, no routing)

| # | Section | Content |
|---|---------|---------|
| 1 | **Hero** | Name, tagline, date, venue/online, CTA button that scrolls to the form |
| 2 | **About** | What it is, who should join, prizes/perks |
| 3 | **Timeline** | Registration close, event start, submission deadline |
| 4 | **Registration form** | See section 5 |
| 5 | **FAQ** | Accordion (use native `<details>`/`<summary>`, no JS needed) |
| 6 | **Footer** | Social links, contact email, copyright |

---

## 5. Registration Form Fields

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| Full Name | text | Yes | |
| Email | email | Yes | Used as the duplicate key |
| Phone | tel | Yes | With country code |
| College / Organization | text | Yes | |
| Team Name | text | Yes | |
| Team Size | number 1-5 | Yes | Validate client and server side |
| Experience Level | select | Yes | Beginner / Intermediate / Advanced |
| Preferred Track | select | No | Web / AI-ML / Mobile / Open Innovation |
| Dietary Preference | select | No | Only if in-person |
| `website` (honeypot) | text | No | Hidden from humans, left empty. Bots fill it and get silently dropped |

---

## 6. File Structure

```
hackathon-website/
├── index.html
├── style.css
├── script.js
├── assets/
│   ├── logo.png        (compress it; keep under 30 KB)
│   └── favicon.ico
└── README.md
```

---

## 7. Build Sequence

### Phase 1: Backend (45 min)

1. Create a Google Sheet. Rename the first tab to `Registrations`.
2. Add headers in row 1, in this exact order (the script depends on column C being the email):
   `Timestamp | Full Name | Email | Phone | College | Team Name | Team Size | Experience | Track | Diet`
3. Open **Extensions → Apps Script** and paste the code from section 8.
4. Set `REG_DEADLINE` in the code to your real deadline.
5. Click **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Click **Authorize access**. Google shows an "unverified app" warning: choose **Advanced → Go to project (unsafe)**. This is your own script; the warning is expected.
7. Copy the Web app URL. This is `SCRIPT_URL` for the frontend.

> **Every later code change needs a new version.** Go to **Deploy → Manage deployments → pencil icon → Version: New version → Deploy**. Otherwise the live URL keeps running the old code.

### Phase 2: Frontend (3 hours)

1. HTML structure, all 6 sections, including the honeypot field (45 min)
2. CSS: mobile-first, responsive (1 hour)
3. JS: validation, submit, toast, smooth scroll (45 min)
4. Connect the form using the code in section 9
5. Handle each response state: `ok`, `duplicate`, `closed`, `invalid`, `server`, plus network failure

### Phase 3: Test (30 min)

- Submit a valid entry and confirm the new row in the Sheet.
- Submit the same email again and confirm the "duplicate" message.
- Fill the honeypot via dev tools and confirm no row is written.
- Test on mobile and desktop.
- Set `REG_DEADLINE` to a past time once, confirm "closed", then restore it and redeploy.

### Phase 4: Deploy (15 min)

1. Create a **public** GitHub repo and push to `main`.
2. **Settings → Pages → Source: `main` branch, root.**
3. The site goes live at `https://username.github.io/repo-name`.
4. Optional: connect a custom domain.

### Phase 5: Launch (15 min)

1. Do one real test registration on the live URL (then delete that row).
2. Share the link with the community.
3. Monitor the Sheet. Optional: add a `MailApp.sendEmail(...)` call inside `doPost` to notify an organizer on each new row (mind the daily email cap in section 3).

---

## 8. Backend Code (Apps Script, `Code.gs`)

```js
const SHEET = 'Registrations';
const REG_DEADLINE = new Date('2026-12-31T23:59:59+05:30'); // TODO: set your real deadline

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const d = JSON.parse(e.postData.contents);

    if (d.website) return out({ ok: true });                 // honeypot: pretend success
    if (new Date() > REG_DEADLINE) return out({ ok: false, error: 'closed' });

    const email = String(d.email || '').trim().toLowerCase();
    const size = Number(d.size);
    if (!d.name || !email || !d.phone || !d.college || !d.team || !d.level ||
        !Number.isInteger(size) || size < 1 || size > 5) {
      return out({ ok: false, error: 'invalid' });
    }

    const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET);
    const emails = sheet.getRange(2, 3, Math.max(sheet.getLastRow() - 1, 1), 1)
                        .getValues().flat();
    if (emails.includes(email)) return out({ ok: false, error: 'duplicate' });

    sheet.appendRow([
      new Date(), d.name, email, d.phone, d.college,
      d.team, size, d.level, d.track || '', d.diet || ''
    ]);
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}
```

---

## 9. Frontend Submit Code (`script.js`)

```js
const SCRIPT_URL = 'PASTE_WEB_APP_URL_HERE';

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  submitBtn.disabled = true;                                  // block double-submits
  const data = Object.fromEntries(new FormData(form));        // includes the hidden "website" field

  try {
    const res = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // avoids the CORS preflight
      body: JSON.stringify(data)
    });
    const result = await res.json();

    if (result.ok) { toast('Registered! See you at the hackathon.', 'success'); form.reset(); }
    else toast({
      duplicate: 'This email is already registered.',
      closed:    'Registration is closed.',
      invalid:   'Please check the form and try again.'
    }[result.error] || 'Something went wrong. Please try again.', 'error');
  } catch (e) {
    toast('Network error. Please try again.', 'error');
  } finally {
    submitBtn.disabled = false;
  }
});
```

> Do not use `mode: 'no-cors'`. It hides the response, so success and error messages can't work.

---

## 10. Design Principles

| Principle | Implementation |
|-----------|---------------|
| **Fast** | No frameworks, no external dependencies, compressed images |
| **Accessible** | Semantic HTML, proper `<label>`s, keyboard-navigable form |
| **Responsive** | CSS Grid + Flexbox, 320px to 1920px |
| **Clean** | 2 to 3 colors, generous whitespace, one typeface |

### Suggested Palette

```
Primary     #6C63FF   purple
Background  #0F0F1A   dark navy
Surface     #1A1A2E   cards/sections
Text        #EAEAEA   off-white
Accent      #00D9FF   cyan (CTAs, highlights)
Success     #4CAF50   form feedback
Error       #FF5252   form feedback
```

---

## 11. Cost

| Service | Cost |
|---------|------|
| GitHub Pages | Free |
| Google Sheets + Apps Script | Free |
| HTTPS | Free (automatic) |
| Custom domain | Optional, paid yearly |
| **Total** | **₹0** |

---

## 12. Time Estimate

| Task | Duration |
|------|----------|
| Backend (Sheet + Apps Script + authorize + deploy) | 45 min |
| HTML | 45 min |
| CSS | 1 hour |
| JavaScript | 45 min |
| Testing | 30 min |
| GitHub Pages deploy | 15 min |
| Launch checks | 15 min |
| **Total** | **~4 to 4.5 hours** |

---

## 13. Post-MVP (not needed for launch)

- [ ] Confirmation email via `MailApp` (mind the daily cap)
- [ ] "X teams registered" counter
- [ ] Countdown timer
- [ ] Per-member details for each team
- [ ] Simple organizer stats page
