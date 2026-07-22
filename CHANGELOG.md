# Changelog

All notable changes to the Community Edition fork are documented here.

## Unreleased

### Changed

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

### Removed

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
