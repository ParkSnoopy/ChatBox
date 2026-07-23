# Changelog

All notable changes to the Community Edition fork are documented here.

## Unreleased

### Add

- Export chats as polished, portable HTML documents with an Inkwell-inspired reading theme, static code blocks, responsive tables, and native MathML equations, or as paginated A4 PDFs with consistent per-page margins.
- Export-chat toggles to include system-prompt messages and assistant reasoning blocks across Markdown, TXT, HTML, and PDF formats (both excluded by default).

### Fix

- Restore packaged Office/PDF parsing by reproducibly shipping OfficeParser and its optional native canvas dependency outside the main bundle; lazy parser loading no longer evaluates PDF.js during application startup or crashes with `DOMMatrix is not defined`.
- Generate paginated A4 conversation PDFs entirely in JavaScript with pnpm-managed `html2pdf.js`, the same styled document markup as HTML export, clean 12 mm margins, and content-aware page breaks that keep text lines and atomic blocks away from raster page cuts.
- Quit the desktop application when its final window closes instead of leaving a tray-only background process running.
- Publish rolling Community Edition releases on every push to `chatbox-ce` with versioned platform packages only and one Full Changelog comparison from the current version tag; omit generated Linux updater metadata from release assets.
- Add breathing room between Conversation Settings controls and the right-side scrollbar.
- Point Community Edition download, support, clone, and release documentation at this repository instead of upstream commercial distribution.
- Keep packaged production dependencies outside Vitest discovery so dependency source tests do not contaminate the application suite after packaging.
- Boot the packaged desktop app again: bundle all pure-JS runtime dependencies into the production main bundle instead of silently externalizing every root dependency (electron-vite v5 default), which shipped an AppImage missing ~19 modules (`electron-log`, `electron-store`, `electron-updater`, `lodash`, …) and crashed at startup with `Cannot find module 'electron-log/main'`. Only `@libsql/client` and `@anthropic-ai/sandbox-runtime` remain external, matching `release/app/package.json`. A build-time guard in `electron.vite.config.ts` (unresolved-import hard error) and a packaging-time check in `ensure-app-deps.cjs` now fail loudly if an undeclared external ever slips back in.
- Keep sidebar and main workspace geometry within the viewport so centered chat content and composer controls do not overflow beside the fixed drawer.
- Restore clean TanStack Router code generation under the Electron renderer root and keep copilot search in the generated route tree.
- Preserve mobile model-tab swipe navigation on React 19 by replacing the unmaintained `react-swipeable-views` package with `react-swipeable`.
- Port the missing-native-target LibSQL fallback patch to LibSQL 0.5.29; the former DeepSeek V4 patch is now supplied upstream by the current SDK.
- Declare `adm-zip` as a direct runtime dependency for MinerU archives instead of relying on accidental transitive installation.
- Use the `packageManager` pnpm version, current GitHub actions, and latest Node.js 22 release in installer CI, removing the duplicate pnpm version failure.
- Change Windows CI output from an NSIS installer to a portable x64 ZIP bundle.
- Create missing rolling release tags instead of calling GitHub's update-only reference endpoint.
- Upload the Linux AppImage directly instead of wrapping it in a ZIP archive.
- Standardize release filenames as `v<version>-<target-triple>.<extension>` and split Android APKs by ARM ABI.

### Update

- Refresh the application shell, navigation, conversation surfaces, composer, settings, typography, spacing, controls, focus states, and light/dark palettes under a cohesive editorial interface system.
- Refresh direct dependencies to their latest compatible stable releases, including React 19, Electron 43, current AI SDK provider lines, EPUB 2, and OfficeParser 7, with broad major or minor manifest ranges and a reproducible lockfile.
- Update compatibility code for current React refs/events, Electron native file paths, EPUB and OfficeParser parsing, MCP events, provider options, and router generation.
- Remove obsolete webpack, Babel, and ESLint scaffolding plus redundant bundled-type packages now that electron-vite, Biome, and package-owned declarations cover those responsibilities.
- Add a GitHub Actions installer workflow for a signed Android release APK, Windows x64 portable ZIP, and Linux x86_64 AppImage.
- Added dated `rolling-YYYYMMDD` GitHub Release publishing and a moving `latest` tag after all platform builds pass.
- Added the Capacitor configuration needed to generate the Android project in CI.
- Standardized the Electron and Android application ID on `com.chatbox.app` and added a CI assertion for the generated Android package.
- Aligned the root and packaged-app npm metadata on `com.chatbox.app` while keeping the display name `Chatbox`.
- Removed the missing custom Windows signing hook so unsigned CI packaging is deterministic.
- Converted the application to a BYOK-only client with no first-party Chatbox AI model provider.
- Removed account sign-in, license activation, purchase, subscription, premium gating, and marketplace flows.
- Removed remote configuration, server-driven onboarding/dialogs, hosted artifact previews, and Chatbox API client infrastructure.
- Replaced built-in web search with DuckDuckGo and local page extraction using Mozilla Readability and LinkeDOM.
- Added selectable chat attachment handling: send the original file directly or parse it locally before model submission.
- Made local document parsing the desktop default; retained MinerU as an optional user-configured knowledge-base parser.
- Switched session attachment embeddings from the removed hosted provider to OpenAI `text-embedding-3-small` using the user's configured credentials.
- Replaced Chatbox-hosted MCP definitions with local and user-managed MCP configuration.
- Changed desktop updates to electron-builder's configured GitHub provider.
- Changed the Electron application ID to `com.chatbox.app`.
- Bundled legacy demo and copilot artwork locally instead of loading it from Chatbox-hosted URLs.

### Remove

- Chatbox account authentication and deep-link login handling.
- License schemas, activation state, hosted-plan checks, and premium upsell UI.
- Chatbox AI provider definitions, model discovery, quota checks, and image-generation polling.
- The renderer remote API client and all Chatbox-hosted API/proxy fallbacks.
- Bing, Bing News, and Chatbox Search built-in providers.
- Chatbox cloud document parsing and retry UI.
- Server-backed copilot marketplace, tags, sharing, and usage recording.
- Remote guide routes, promotional dialogs, hosted download reminders, and reporting surfaces.
- Telemetry, analytics, crash reporting, web-vitals reporting, and related dependencies.

### Security and privacy

- Reduce `pnpm audit` findings from 258 (including 7 critical and 115 high) to 2 low-severity transitive advisories, with patched transitive resolutions and narrowly documented release-age exceptions for security fixes.
- Artifact previews now use sandboxed local `srcDoc` rendering.
- URL parsing and document parsing no longer upload content to Chatbox services.
- Unknown retired settings keys are stripped by the current settings schema.
- Provider requests are made directly to user-configured endpoints without the Chatbox CORS proxy.

## 2026-07-22

- Established the Community Edition architecture and context documentation.
