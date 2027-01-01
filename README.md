# TrackForge — Personal Hackathon & Job Tracker

<p align="center">
  <a href="docs/media/trackforge-launch-film-30s.mp4">
    <img src="docs/media/trackforge-obsidian-banner.png" alt="TrackForge — Local-First Hackathon & Job Application Tracker" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://maheshpatil31.github.io/hackathon-job-tracker/"><strong>🌐 Download Website</strong></a>
  &nbsp;·&nbsp;
  <a href="https://apps.microsoft.com/store/detail/9P2707RF0CG8?cid=DevShareMCLPCS"><strong>🪟 Get it from Microsoft Store (Recommended)</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/MaheshPatil31/hackathon-job-tracker/releases/latest"><strong>⬇️ Download Portable Windows ZIP</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/media/trackforge-launch-film-30s.mp4"><strong>🎬 Watch 30s Launch Film</strong></a>
  &nbsp;·&nbsp;
  <a href="#installation-guide"><strong>📖 Install Guide</strong></a>
  &nbsp;·&nbsp;
  <a href="LICENSE"><strong>⚖️ MIT License</strong></a>
</p>

A local-first, privacy-respecting **Hackathon & Job Application Tracker** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and Node's built-in **SQLite (`node:sqlite`)**, packaged with a lightweight native Windows WebView2 desktop launcher (`TrackForge.exe`).

All of your applications, deadlines, notes, and optional API keys stay **100% on your own machine** — no cloud account, no subscription, and no telemetry.

---

## Core Features

- **Hybrid URL, Email & Text Extraction Engine** (`src/lib/extractor/`)
  - Quick-paste URL bar with automatic **Hackathon vs. Job** classification, smart **duplicate detection** (1-click switch to update an existing entry), and an editable preview modal before saving.
  - Platform-aware parsers (**Greenhouse, Lever, Ashby, Devpost, Devfolio, Unstop** including multi-round timelines) plus JSON-LD, OpenGraph, and text heuristics.
  - **Update from Email / Text** diff preview on existing entries — paste an OA invite, shortlist email, or rejection notice to update stages, OA/interview dates, and timestamped notes without creating duplicates.
  - Optional AI enrichment (**Gemini** or **OpenAI**), configurable directly in **Settings** or via `.env.local`.
- **Separate Stage-First Jobs & 8-Stage Hackathon Pipelines**
  - **Jobs Pipeline:** Clickable stage KPIs & filter chips (`Saved`, `Applied`, `Assessment / OA`, `Interview`, `Offer Letter`), `Applied / Waiting` duration tracking, **Follow-Up Due** stale nudges, and auto-archived `Rejected` / `Ghosted` vault (never deleted).
  - **Hackathons Pipeline:** 8-stage multi-round funnel (`Interested → Applied → Pitch Submitted → Selected → In Hackathon → Won / Not Selected / Lost`) with deadline countdowns, Pitch Deck URL, Team Members, and Result/Outcome fields.
  - **Table, Kanban & Archive Vault:** Multi-select bulk actions (stage change, archive/restore, mark ghosted), automatic **Stage History** timelines, drag-and-drop Kanban boards, and **CSV / JSON export**.
- **Native Windows Desktop Experience (`TrackForge.exe`)**
  - Embedded **WebView2** desktop window with unified Obsidian themes (**Obsidian Violet**, **Obsidian Lime**, and **Paper** light mode).
  - Proactive **Windows System Tray Reminders** for upcoming hackathon deadlines and job OAs/interviews (configurable `24h / 48h / 72h` lead time, deduplicated per entry per day, click-to-open entry).
  - Single-instance system tray integration and bundled **Node.js 24** runtime in GitHub Releases & Microsoft Store builds.

### Screenshots

<table>
  <tr>
    <td><img src="docs/media/store/01-overview-hero-1920x1080.png" alt="TrackForge Command Overview" /></td>
    <td><img src="docs/media/store/02-jobs-pipeline-1920x1080.png" alt="TrackForge Stage-First Jobs Pipeline" /></td>
  </tr>
  <tr>
    <td><img src="docs/media/store/03-hackathons-funnel-1920x1080.png" alt="TrackForge 8-Stage Hackathon Funnel" /></td>
    <td><img src="docs/media/store/04-email-history-reminders-1920x1080.png" alt="TrackForge Entry Detail, Stage History & Email Updates" /></td>
  </tr>
</table>

---

## Installation Guide

### Option 1: Microsoft Store (Recommended — 1-Click Install, Zero Warnings)

TrackForge is officially live on the **Microsoft Store**, signed directly by Microsoft so it installs cleanly with **no SmartScreen or Smart App Control warnings** and updates automatically.

- **[Install TrackForge from the Microsoft Store](https://apps.microsoft.com/store/detail/9P2707RF0CG8?cid=DevShareMCLPCS)**
- **Size note:** The Store shows the **unpacked installed size (~111 MB)** rather than the **~40 MB compressed download** (it bundles Node.js 24 so zero extra setup is needed).
- **Updates note:** Because Microsoft Store updates go through certification, they can occasionally arrive slower than GitHub Releases. If you hit an issue or want the latest update right away, download directly from **[GitHub Releases](https://github.com/MaheshPatil31/hackathon-job-tracker/releases/latest)** anytime.
- **Database location:** Stored locally at `%APPDATA%\TrackForge\tracker.db` — identical to the portable build, so switching between the Store and GitHub builds preserves all your entries and settings.

---

### Option 2: Windows Portable Desktop App (No Store Required)

No Node.js or developer tools required. *(If Windows 11 shows a **Smart App Control** or **SmartScreen** warning on the unsigned portable `TrackForge.exe`, install from the **[Microsoft Store](https://apps.microsoft.com/store/detail/9P2707RF0CG8?cid=DevShareMCLPCS)** instead, or see **[Troubleshooting Windows Smart App Control / SmartScreen](#troubleshooting-windows-smart-app-control--smartscreen)** below.)*

1. Go to the **[Releases page](https://github.com/MaheshPatil31/hackathon-job-tracker/releases/latest)** and download **`TrackForge-vX.Y.Z-win-x64.zip`**.
   - *(Tip on Windows 11: right-click the downloaded ZIP → **Properties** → check **Unblock** → **OK** before extracting.)*
2. **Extract the entire ZIP** to a permanent folder on your PC, such as `C:\Apps\TrackForge` or `C:\Users\<YourName>\Apps\TrackForge`.
   > Do **not** run `TrackForge.exe` from inside Windows' ZIP preview window — extract it first so the launcher can find its bundled runtime files.
3. Open the extracted `TrackForge` folder and double-click **`TrackForge.exe`**.
   - **WebView2 prerequisite (for `TrackForge.exe`):** Pre-installed on Windows 11 and almost all updated Windows 10 machines. If missing, install the [Microsoft Edge WebView2 Runtime (Evergreen)](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).
4. **Add Desktop & Start Menu Shortcuts (Optional — 1 click):**
   - Double-click **`Create-Desktop-Shortcut.bat`** inside the extracted `TrackForge` folder, **OR**
   - Right-click the **TrackForge** icon in the Windows system tray → **Shortcuts** → **Create Desktop & Start Menu Shortcuts**.

#### Troubleshooting: Windows Smart App Control / SmartScreen

##### Why am I seeing this warning? Is TrackForge safe?
- **What it is:** When launching `TrackForge.exe`, Windows may show either:
  - **Windows Defender SmartScreen:** *"Windows protected your PC"*
  - **Windows 11 Smart App Control:** *"Smart App Control blocked an app that may be unsafe — We blocked TrackForge.exe because we could not verify its publisher to confirm it was safe to run."*
- **Why it happens:** This does **not** mean TrackForge is unsafe or contains malware. Windows shows this automatically for **any** newly released open-source `.exe` that is not yet digitally signed with a paid/Microsoft code-signing certificate.
- **Why it is safe:**
  - TrackForge is **100% open source** under the [MIT License](LICENSE) — every line of `TrackForge.exe` ([`launcher/TrackForgeLauncher.cs`](launcher/TrackForgeLauncher.cs)) and the app is public and inspectable in this repository.
  - Every release ZIP is built transparently in public by [GitHub Actions](.github/workflows/release.yml) with verifiable `.sha256` checksums.
  - The app runs strictly on `127.0.0.1`, stores data only in `%APPDATA%\TrackForge\tracker.db`, requires no administrator privileges, and sends zero telemetry.
- **Recommended fix (zero warnings):** Install TrackForge directly from the **[Microsoft Store](https://apps.microsoft.com/store/detail/9P2707RF0CG8?cid=DevShareMCLPCS)**, where Microsoft signs the package directly so it runs cleanly on every Windows 10/11 PC with no warnings and automatic updates.

##### How to run TrackForge right now (without turning off Windows security)

- **If you see Windows SmartScreen (*"Windows protected your PC"*):**
  1. Click **More info**.
  2. Click **Run anyway**.

- **If you see Windows 11 Smart App Control (*no "Run anyway" button*):**
  > **Do NOT disable Smart App Control in Windows Security** — you don't need to! The Node.js runtime bundled inside the TrackForge ZIP (`runtime\node\node.exe`) is **officially digitally signed by the OpenJS Foundation / Microsoft**, so Windows allows it to run natively.

  Use either of these two methods to launch TrackForge in a clean standalone desktop app window (using the exact same local database at `%APPDATA%\TrackForge\tracker.db`):

  1. **Method A — Double-click launcher *(easiest)*:**
     - Right-click the downloaded `TrackForge-vX.Y.Z-win-x64.zip` → **Properties** → check **Unblock** → **OK**.
     - Extract the ZIP, open the `TrackForge` folder, and double-click **`Start-TrackForge-Browser.cmd`**.
  2. **Method B — Direct PowerShell command *(works even if `.cmd` is blocked)*:**
     - Open the extracted `TrackForge` folder in File Explorer, click the address bar, type `powershell`, and press Enter.
     - Run:
       ```powershell
       .\runtime\node\node.exe .\launcher\start-standalone.mjs
       ```
     - *(Optional)* Create a Smart-App-Control-compatible **Desktop & Start Menu shortcut** (pointing directly to the signed `node.exe` with the TrackForge icon) by running once:
       ```powershell
       .\runtime\node\node.exe .\launcher\start-standalone.mjs --create-shortcuts
       ```

#### System Tray Controls
Right-click the **TrackForge** icon in the Windows system tray (near the clock) to:
- **Open TrackForge** — bring the desktop window to the front
- **Open in Default Browser** — open the local app in Chrome/Edge/Firefox
- **Open Data Folder** — jump straight to your `tracker.db` folder for backup
- **Shortcuts** — create or remove Desktop & Start Menu shortcuts
- **Restart Local Server** — restart the local Node server without relaunching
- **Quit TrackForge** — completely stop the background server and close the app

---

### Option 3: Run from Source (Windows, macOS & Linux)

**Prerequisites:** [Node.js 24+](https://nodejs.org/) recommended (Node.js `22.5+` minimum for built-in `node:sqlite`).

```bash
git clone https://github.com/MaheshPatil31/hackathon-job-tracker.git
cd hackathon-job-tracker
npm install
```

Run in development mode:
```bash
npm run dev
```
Or build and run the production server:
```bash
npm run build
npm start
```
Then open `http://localhost:3000` in your browser.

#### Build the Windows Desktop Launcher Locally (Windows only)
```powershell
# Builds Next.js standalone + compiles TrackForge.exe + creates Desktop/Start Menu shortcuts
npm run build:exe

# Optional: Package a self-contained portable ZIP (with bundled Node.js) into dist/
npm run package:portable
```

---

### Optional (Recommended for Any Website): Free Gemini AI Extraction Setup

TrackForge works out of the box with **zero API keys** using built-in parsers for **Greenhouse, Lever, Ashby, Devpost, Devfolio, and Unstop** plus JSON-LD/OpenGraph heuristics.

However, if you paste links from **other company career pages, custom university portals, or lesser-known hackathon sites** (or paste unstructured page text), enabling **Google Gemini** makes extraction dramatically more accurate for deadlines, eligibility, compensation/prizes, requirements, and tags. **Google offers a free Gemini API tier** (no credit card required), which is more than enough for personal job & hackathon tracking.

#### Step 1: Get Your Free Gemini API Key
1. Go to **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)** and sign in with your Google account.
2. Click **Create API key** (if prompted, choose **Create API key in new project** — you do **not** need to enable billing for the free tier).
3. Copy the generated key (it starts with `AIza...`). Keep it private and never share it publicly.

#### Step 2: Add the Key & Select the Correct Model in TrackForge
1. Open **TrackForge** and navigate to **Settings → AI Extraction** in the sidebar.
2. Under **AI Provider**, click **Google Gemini**.
3. Paste your key (`AIza...`) into the **API Key** field *(saved locally in your SQLite database)*.
4. **Select the correct Model Name *(Important)*:**
   - Make sure the **Model Name** field uses an exact, supported Gemini API model ID (lowercase with hyphens, no spaces):
     - **`gemini-2.5-flash`** *(Recommended — filled in automatically; best mix of accuracy, speed, and free-tier quota)*
     - **`gemini-2.5-flash-lite`** *(Optional lighter alternative if you want faster responses or higher free-tier rate limits)*
   - > **Why the exact model name matters:** If you enter a display name with spaces (e.g. `Gemini 2.5 Flash`), a deprecated model (e.g. `gemini-1.5-flash`), or a model unavailable on your free tier, the Gemini API will reject the request and TrackForge will silently fall back to the basic scraper. You can always double-check active free-tier model IDs in the [Gemini API Models documentation](https://ai.google.dev/gemini-api/docs/models).
5. Click **Save AI Settings** — you're done! Any URL or pasted text you extract will now automatically use Gemini enrichment.

#### Alternative: Configure via `.env.local` or OpenAI
- **Using `.env.local`:** Copy `.env.local.example` to `.env.local` in your TrackForge folder, uncomment your key, and restart TrackForge:
  ```env
  GEMINI_API_KEY=your_gemini_api_key_here
  # or (paid)
  OPENAI_API_KEY=your_openai_api_key_here
  ```
- **Using OpenAI instead:** In **Settings → AI Extraction**, select **OpenAI**, paste your `sk-...` key, keep the model set to **`gpt-4o-mini`**, and click **Save AI Settings**.

---

## Where Your Data Is Stored (Full Control & Privacy)

TrackForge stores everything locally in well-known locations so you can back up, move, inspect, or delete your data at any time. **Zero Windows Registry keys are created or modified**, and **zero analytics/telemetry** are sent anywhere.

| Data Type | Windows Location | macOS / Linux Location | Purpose |
| :--- | :--- | :--- | :--- |
| **SQLite Database** | `%APPDATA%\TrackForge\tracker.db` *(plus `-wal` / `-shm`)* | `<project>/data/tracker.db` | All your hackathons, jobs, notes, custom statuses, and saved AI settings |
| **App Logs & WebView2 Profile** | `%LOCALAPPDATA%\TrackForge\` (`server.log`, `active-port.txt`, `WebView2Profile\`) | *(not used)* | Local server diagnostics and embedded browser cache/state |
| **Shortcuts** *(only if created)* | `%USERPROFILE%\Desktop\TrackForge.lnk` and `%APPDATA%\Microsoft\Windows\Start Menu\Programs\TrackForge.lnk` | *(not used)* | Desktop & Start Menu launch icons |
| **App Files** | Wherever you extracted the ZIP (e.g. `C:\Apps\TrackForge`) | Cloned repo folder | Application binaries and bundled Node.js runtime |

### Tips for Managing Your Data
- **Back up your data:** Quit TrackForge (so SQLite flushes WAL files), then copy `%APPDATA%\TrackForge\tracker.db` anywhere safe — or use the built-in **CSV / JSON export** inside the app.
- **Custom database location:** Set the `TRACKFORGE_DATA_DIR` environment variable to any folder path before starting the server if you want to store `tracker.db` somewhere else (such as a synced folder).
- **Upgrade without losing data:** Because your database lives in `%APPDATA%\TrackForge\tracker.db` (outside the app folder), you can quit TrackForge, replace your extracted app folder with a newer release ZIP, and launch `TrackForge.exe` — all your existing entries will still be there.

---

## Uninstallation Guide

### Windows (Microsoft Store)

1. Quit TrackForge from the Windows system tray (**Quit TrackForge**).
2. Open **Settings → Apps → Installed apps** (or right-click **TrackForge** in the Start Menu) and click **Uninstall**.
3. *(Optional — Permanent)* Delete `%APPDATA%\TrackForge` and `%LOCALAPPDATA%\TrackForge` to remove your saved database (`tracker.db`), logs, and WebView2 cache.

### Windows (Portable App)

1. **Quit TrackForge:** Right-click the **TrackForge** icon in the Windows system tray and click **Quit TrackForge** (make sure it's not running in the background).
2. **Remove Shortcuts** *(if you created them)*:
   - Double-click **`Remove-Shortcuts.bat`** inside your TrackForge folder, **or** manually delete:
     - `%USERPROFILE%\Desktop\TrackForge.lnk`
     - `%APPDATA%\Microsoft\Windows\Start Menu\Programs\TrackForge.lnk`
3. **Delete the App Folder:** Delete the folder where you extracted TrackForge (e.g., `C:\Apps\TrackForge`).
4. **Remove All Personal Data & Cache *(Optional — Permanent)*:**
   - Press `Win + R`, type `%LOCALAPPDATA%`, press Enter, and delete the **`TrackForge`** folder *(clears logs and WebView2 browser cache)*.
   - Press `Win + R`, type `%APPDATA%`, press Enter, and delete the **`TrackForge`** folder *(permanently deletes `tracker.db` — skip this step if you want to keep your saved entries for later)*.

After steps 1–4, **zero files or traces** of TrackForge remain on your PC.

### macOS / Linux (From Source)
1. Stop the running `npm run dev` / `npm start` process (`Ctrl + C`).
2. Delete the cloned `hackathon-job-tracker` directory (back up `data/tracker.db` first if you want to keep your entries).

---

## Project Structure

- `src/lib/db.ts` — SQLite schema (`entries`, `statuses`, `settings`), CRUD helpers, and database path resolution.
- `src/lib/types.ts` — Shared TypeScript types and Zod schemas.
- `src/lib/extractor/` — Hybrid extraction engine (`index.ts`, `platforms.ts`, `heuristics.ts`, `ai.ts`).
- `src/app/api/` — REST API routes (`entries`, `entries/[id]`, `statuses`, `statuses/[id]`, `extract`, `settings`).
- `src/components/` — Dashboard, Deadlines, Table, Kanban, Preview Modal, Detail Drawer, and Settings UI.
- `launcher/` — Native C# WebView2 tray launcher (`TrackForgeLauncher.cs`), icon generator (`generate-icon.ps1`), local builder (`build-exe.ps1`), and portable ZIP packager (`package-portable.ps1`).
- `.github/workflows/release.yml` — Automated GitHub Actions pipeline that builds and publishes the portable Windows release on every `v*` tag.

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) for local development setup, architecture notes, parser contribution tips, and pull request guidelines.

---

## Privacy Policy

TrackForge is a local-first application and does **not** collect, track, or transmit any telemetry, usage analytics, or personal data to the maintainer or any third party. All saved entries, notes, and settings remain exclusively in your local SQLite database (`%APPDATA%\TrackForge\tracker.db`). Outbound network requests occur **only** when you explicitly paste a URL to extract job/hackathon details or configure your own optional Google Gemini / OpenAI API key for AI-assisted extraction.

---

## License

Released under the [MIT License](LICENSE).
