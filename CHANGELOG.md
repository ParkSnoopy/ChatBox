# Changelog

All notable changes to the Community Edition fork are documented here.

## 2026-07-24

### Fix

- Use the `packageManager` pnpm version, current GitHub Actions, and latest Node.js 22 release in installer CI, removing the duplicate pnpm version failure.
- Check for desktop releases by comparing the build commit with the `latest` tag instead of fetching removed electron-updater metadata.
- Quit the desktop application and stop its MCP and sandbox processes when the last window closes instead of keeping a tray process alive.
- Remove diagnostic-log export and automatic/beta update toggles from settings.
- Point repository, release, documentation, and provider attribution links to `ParkSnoopy/ChatBox` while retaining the upstream issue tracker.

### Update

- Added a GitHub Actions installer workflow for signed Android ARM APKs, a Windows x64 portable ZIP, and a Linux x86_64 AppImage with standardized `v<version>-<target-triple>.<extension>` release names.
- Added dated `rolling-YYYYMMDD` GitHub Release publishing that creates missing rolling and `latest` tags, force-moves existing tags, omits generated Linux updater metadata, and links one Full Changelog comparison from the current version tag.
- Match `heavy-dev` release publishing: build on every `chatbox-ce` push and replace existing dated-release assets before publishing.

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

- Artifact previews now use sandboxed local `srcDoc` rendering.
- URL parsing and document parsing no longer upload content to Chatbox services.
- Unknown retired settings keys are stripped by the current settings schema.
- Provider requests are made directly to user-configured endpoints without the Chatbox CORS proxy.

## 2026-07-22

- Established the Community Edition architecture and context documentation.
