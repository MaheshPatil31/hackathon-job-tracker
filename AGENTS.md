<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project Context: TrackForge

- **Purpose**: Personal local-first Hackathon & Job Tracker built with Next.js (App Router, `output: "standalone"`), TypeScript, Tailwind CSS, and Node 24's built-in `node:sqlite`.
- **Database**: Stored at `%APPDATA%\TrackForge\tracker.db` on Windows (or `./data/tracker.db` on macOS/Linux, overridable via `TRACKFORGE_DATA_DIR`), shared between `npm run dev` and `TrackForge.exe`.
- **Extraction**: Hybrid engine in `src/lib/extractor/` combining platform parsers (Greenhouse, Lever, Ashby, Devpost, Devfolio, Unstop), JSON-LD/OpenGraph/text heuristics, pasted-text fallback, and optional Gemini/OpenAI enrichment (configured via Settings UI or `.env.local`).
- **Desktop Launcher**: Native C# Windows WebView2 tray app (`launcher/TrackForgeLauncher.cs`) compiled into `TrackForge.exe` via `npm run build:exe` (`launcher/build-exe.ps1`), and packaged into a self-contained portable ZIP (with bundled Node.js) via `npm run package:portable` (`launcher/package-portable.ps1`). Runs the standalone server silently on port `3847` (with automatic fallback), opens an embedded WebView2 window, supports single-instance IPC, manages Desktop/Start Menu shortcuts from the tray menu, and loads `.env.local` automatically.
- **Important Invariants**:
  - Keep `UpdateEntrySchema` explicit/partial (do not use `CreateEntrySchema.partial()` with `.default()`, which overwrites omitted fields on `PATCH`).
  - Parse natural dates into local calendar dates in `tryParseIsoDate` to avoid UTC timezone off-by-one shifts.
  - Rebuild `TrackForge.exe` with `npm run build:exe` after code changes that should appear in the desktop app.

