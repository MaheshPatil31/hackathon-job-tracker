# Contributing to TrackForge

Thank you for your interest in contributing to **TrackForge**! Whether you are fixing a bug, adding a parser for a new job board or hackathon platform, improving the UI, or refining documentation, your contributions are welcome.

---

## Ways to Contribute

- **Add or improve platform parsers** — Support more job boards and hackathon platforms (e.g., Workday, SmartRecruiters, Wellfound, DoraHacks, MLH, Kaggle) in `src/lib/extractor/platforms.ts`.
- **Improve extraction heuristics & AI enrichment** — Refine date parsing, classification, or metadata extraction in `src/lib/extractor/heuristics.ts` and `src/lib/extractor/ai.ts`.
- **Fix bugs & polish the UI** — Improve accessibility, responsive layouts, keyboard shortcuts, Table/Kanban interactions, or deadline views in `src/components/`.
- **Enhance the Windows desktop launcher** — Improve WebView2, tray behavior, or packaging in `launcher/`.
- **Report bugs & suggest features** — Open a GitHub Issue with clear details and reproduction steps.
- **Improve documentation** — Clarify setup instructions, architecture notes, or usage tips.

---

## Local Development Setup

### Prerequisites

- **Node.js 24+** recommended (**Node.js 22.5+** minimum, required for built-in `node:sqlite`)
- **Git**
- *(Optional, Windows launcher changes only)* Windows 10/11 with PowerShell and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)

### 1. Fork & Clone

```bash
git clone https://github.com/<your-username>/hackathon-job-tracker.git
cd hackathon-job-tracker
npm install
```

### 2. Isolate Your Dev Database (Recommended)

By default, TrackForge stores its SQLite database at `%APPDATA%\TrackForge\tracker.db` on Windows (and `./data/tracker.db` on macOS/Linux). To avoid modifying your personal entries while developing, point `TRACKFORGE_DATA_DIR` to an isolated subfolder under `./data/` (already gitignored) before running the dev server:

```powershell
# PowerShell (Windows)
$env:TRACKFORGE_DATA_DIR = ".\data\dev"
npm run dev
```

```bash
# Bash / Zsh (macOS & Linux)
TRACKFORGE_DATA_DIR=./data/dev npm run dev
```

Open `http://localhost:3000` in your browser.

### 3. Optional AI Extraction Testing

URL extraction works locally without any API keys. If you are working on AI enrichment:

1. Copy `.env.local.example` to `.env.local` and set `GEMINI_API_KEY` or `OPENAI_API_KEY`, **or** configure a key in the in-app **Settings** page.
2. Never commit `.env.local`, API keys, or local `.db` files.

---

## Project Structure

| Path | Responsibility |
| :--- | :--- |
| `src/lib/db.ts` | SQLite schema (`entries`, `statuses`, `settings`), migrations, CRUD helpers, and data directory resolution |
| `src/lib/types.ts` | Shared TypeScript types and Zod validation schemas |
| `src/lib/extractor/` | Hybrid extraction engine (`index.ts`, `platforms.ts`, `heuristics.ts`, `ai.ts`) |
| `src/app/api/` | Next.js App Router REST endpoints (`entries`, `statuses`, `extract`, `settings`) |
| `src/components/` | UI views (`OverviewPage`, `DeadlinesPage`, `EntriesTable`, `KanbanBoard`, `EntryDetailPage`, `EntryPreviewModal`, `SettingsPage`, `AppShell`) |
| `launcher/` | Native C# Windows WebView2 tray app (`TrackForgeLauncher.cs`) and build/packaging scripts (`build-exe.ps1`, `package-portable.ps1`) |
| `.github/workflows/release.yml` | GitHub Actions workflow for building portable Windows releases |

---

## Core Design Principles & Invariants

Please keep these rules in mind when making changes:

1. **Local-first & privacy-respecting:** TrackForge must work completely offline/locally without required cloud accounts, telemetry, analytics, or Windows Registry writes.
2. **Safe partial updates (`PATCH`):** Keep `UpdateEntrySchema` in `src/lib/types.ts` explicit/partial — do **not** derive it via `CreateEntrySchema.partial()` with `.default()` values, as defaults will overwrite omitted fields on `PATCH` requests.
3. **Timezone-safe date parsing:** Parse natural language dates into local calendar dates (`YYYY-MM-DD`) in `tryParseIsoDate` to prevent UTC timezone off-by-one shifts.
4. **Backward-compatible database changes:** Existing users upgrade by replacing their app folder while keeping `%APPDATA%\TrackForge\tracker.db`. Any schema changes in `src/lib/db.ts` must migrate existing SQLite databases safely without losing user data.
5. **Keep generated artifacts out of Git:** Do not commit `TrackForge.exe`, `dist/`, `data/`, `launcher/runtime/`, `launcher/vendor/`, or `.env.local`.

---

## Guide: Adding a New Platform Parser

Adding support for a new job board or hackathon site is a great first contribution:

1. Add a URL matcher and parser function in `src/lib/extractor/platforms.ts`.
2. Register the parser in `src/lib/extractor/index.ts` so it runs before the generic heuristic fallback.
3. Return structured fields (`type`, `title`, `organization`, `location`, `deadline`, `description`, etc.) and leave unknown fields empty/undefined so heuristics or optional AI enrichment can fill them in.
4. Handle login-walled pages, rate limits, and missing DOM elements gracefully — never throw an unhandled error that breaks the fallback flow.
5. Test with at least 2–3 real URLs from the platform and note the tested URLs in your PR description.

---

## Working on the Windows Desktop Launcher

If your changes affect the desktop wrapper (`launcher/TrackForgeLauncher.cs`) or you want to verify how your web changes behave inside WebView2 on Windows:

```powershell
# Build Next.js standalone output and compile TrackForge.exe
npm run build:exe

# Optional: build a self-contained portable ZIP into dist/
npm run package:portable
```

---

## Pull Request Process

1. **Create a focused branch** from `main`:
   ```bash
   git checkout -b feat/short-description
   # or fix/short-description, docs/short-description
   ```
2. **Use clear commit messages** following [Conventional Commits](https://www.conventionalcommits.org/) (e.g., `feat: add Workday job parser`, `fix: prevent deadline off-by-one shift`, `docs: clarify backup steps`).
3. **Verify your changes before opening a PR:**
   ```bash
   npm run lint
   npm run build
   ```
   - Manually test affected flows in the browser (creating, editing, filtering, dragging Kanban cards, and extracting URLs as applicable).
   - If you edited `launcher/`, verify `npm run build:exe` succeeds and launches cleanly on Windows.
4. **Open a Pull Request** against `main` with:
   - A concise summary of what changed and why.
   - How you tested it (including sample URLs for parser changes).
   - Before/after screenshots or short recordings for UI changes.

---

## Reporting Bugs & Requesting Features

Before opening a new issue, please search existing issues to avoid duplicates.

- **Bug reports:** Include your OS, Node.js version (or Windows release version), whether you ran `TrackForge.exe` or from source, steps to reproduce, expected vs. actual behavior, and relevant logs (`%LOCALAPPDATA%\TrackForge\server.log` on Windows — redact any personal info or keys).
- **Extraction bugs:** Include the public job/hackathon URL and which fields were missed or parsed incorrectly.
- **Feature requests:** Describe the workflow problem you are trying to solve and how you envision it fitting TrackForge's local-first design.

---

## Community Guidelines

Be respectful, patient, and constructive in issues, pull requests, and discussions. We want TrackForge to be a welcoming project for both first-time and experienced contributors.

---

## License

By contributing to TrackForge, you agree that your contributions will be licensed under the [MIT License](LICENSE).
