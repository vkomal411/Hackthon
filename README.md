# Hackathon Registration Website

A lightweight, zero-cost, single-page hackathon registration website built with pure HTML5, CSS3, and vanilla JavaScript, backed by Google Sheets via Google Apps Script and hosted on GitHub Pages. Includes a password-protected Organizer Admin portal (`admin.html`).

## Project Structure

```
Hackthon_Website/
├── index.html          # Registration page (Hero, About, Timeline, Form, FAQ, About Us, Footer)
├── admin.html          # Organizer login & registrations dashboard
├── style.css           # Mobile-first responsive styles
├── config.js           # Shared configuration file (SCRIPT_URL, DEMO_MODE)
├── backend.js          # Dual-mode engine (Live Google Apps Script + Local Demo Mode)
├── script.js           # Form validation, toast UI, participant actions
├── admin.js            # Organizer sign-in, session token, table filter, CSV export
├── Code.gs             # Google Apps Script backend (paste into Google Sheets)
├── assets/
│   ├── logo.svg        # Community/hackathon logo
│   └── favicon.svg     # Browser tab icon
├── PLAN.md             # Build plan & architecture notes
└── README.md           # This setup guide
```

> **⚡ Instant Demo Mode:** You can test the website immediately without deploying Google Sheets! The website automatically falls back to offline browser storage (`localStorage`) with pre-seeded data, user authentication, team registration, admin statistics, and CSV export. When you're ready, connect Google Sheets to sync live submissions.

---

## Step 1: Customize Event Details

Search for `TODO:` in [`index.html`](index.html) and update:
- Hackathon name, tagline, and dates
- Venue / format (remove the `diet` field in `index.html` if online-only)
- Timeline dates and times (IST)
- Prizes, FAQs, About Us community description, contact email, and social links

---

## Step 2: Set Up the Google Sheets Backend (Free)

1. Create a new **Google Sheet** (you can leave it blank — `Code.gs` auto-creates the `Users` and `Registrations` tabs with headers on first run).
   - `Users`: `Created At | Email | Full Name | Salt | Password Hash`
   - `Registrations`: `Timestamp | Full Name | Email | Phone | College | Team Name | Team Size | Experience | Track | Diet`
2. Open **Extensions → Apps Script** in your Google Sheet.
3. Copy the contents of [`Code.gs`](Code.gs) into the editor and save.
4. Update `REG_DEADLINE` in `Code.gs` to your actual registration deadline (e.g. `2026-12-15T23:59:59+05:30`).
5. Set your **Admin Login Credentials** privately inside Apps Script (never commit passwords to GitHub):
   - In Apps Script, open **Project Settings** (gear icon on the left) → **Script properties** → **Add script property**.
   - Add `ADMIN_USER` (e.g., `admin@hacknova.example.com`) and `ADMIN_PASSWORD` (choose a strong password).
6. Click **Deploy → New deployment → Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
7. Authorize the script when prompted (Google shows an "unverified app" screen for personal scripts: click **Advanced → Go to project (unsafe)**).
8. Copy the **Web app URL** and paste it into [`config.js`](config.js) at `SCRIPT_URL`.

> **Important:** Whenever you edit `Code.gs` later, deploy a **New version** (**Deploy → Manage deployments → Edit → Version: New version → Deploy**), otherwise the live URL keeps running the old code.

---

## Step 3: Test Locally

1. Open `index.html` in a browser (or serve locally with `python -m http.server 8000` / VS Code Live Server).
2. Under **Participant Portal**, create a new user account (`Create Account` tab) and verify a row appears in `Users`.
3. Complete the team registration form and verify a row appears in `Registrations`, then edit a field and click **Update Registration** to confirm it updates in place.
4. Log out, log back in via the `Log In` tab, and verify your saved registration loads.
5. Open `admin.html` (or click **Admin** in the footer), sign in with `ADMIN_USER` and `ADMIN_PASSWORD`, and verify the stats, table filter, and CSV export work.
6. Test responsiveness on mobile (`320px+`) and desktop (`1280px+`).

---

## Step 4: Deploy to GitHub Pages (Free)

1. Create a **public** GitHub repository and push all files to the `main` branch.
2. In your GitHub repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`, select `main` and `/ (root)`, and click **Save**.
4. Your site will be live within ~30–60 seconds at `https://<username>.github.io/<repo-name>/` (and the admin portal at `.../admin.html`).
