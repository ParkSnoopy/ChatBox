# Desktop Release Check

> Last updated: 2026-07-24

The desktop application checks for a newer published build by comparing Git commit hashes. It does not download or install updates and does not depend on electron-builder update metadata such as `latest.yml` or `linux-latest.yml`.

## Release identity

`.github/workflows/build-installers.yml` sets `CHATBOX_BUILD_COMMIT` to `github.sha` for every installer build. `electron.vite.config.ts` embeds that value into the main-process bundle at build time.

The publishing job force-moves the lightweight `latest` tag to the same workflow commit after the dated rolling release is prepared. The embedded hash and tag therefore identify the installed build and the latest published build without relying on semantic-version metadata.

Local builds without a valid 40-character `CHATBOX_BUILD_COMMIT` cannot make a meaningful release comparison and report an update-check error.

## Main-process flow

`src/main/app-updater.ts` owns manual and scheduled checks:

- A manual check arrives through the `updater:check` IPC handler.
- When `autoUpdate` is enabled at startup, the first check runs after five seconds and repeats hourly.
- `isChecking` prevents concurrent requests.
- `src/main/release-update.ts` requests `refs/tags/latest` from the GitHub REST API.
- Matching commit hashes emit `updater:not-available`.
- Different commit hashes emit `updater:available` with the latest short hash.
- Invalid responses, missing build hashes, timeouts, and network failures emit `updater:error`.

The GitHub endpoint is:

`https://api.github.com/repos/ParkSnoopy/ChatBox/git/ref/tags/latest`

The workflow maintains `latest` as a lightweight tag, so its Git object must be a commit with a full SHA-1 hash.

## IPC events

| Channel | Direction | Purpose |
| --- | --- | --- |
| `updater:check` | renderer to main | Start a manual comparison |
| `updater:checking` | main to renderer | Show checking state |
| `updater:available` | main to renderer | Report a different latest commit |
| `updater:not-available` | main to renderer | Report matching commits |
| `updater:error` | main to renderer | Report a failed comparison |

## Renderer behavior

`src/renderer/stores/updateStore.ts` receives the updater events. The active desktop states are:

- `idle`
- `checking`
- `up-to-date`
- `available`
- `error`

The About page provides the manual check button. When another commit is published, the result links to `https://github.com/ParkSnoopy/ChatBox/releases/latest` and displays the latest short hash. The Sidebar shows the same release link and an indicator dot. No background download or restart-and-install action occurs.

The `up-to-date` state returns to `idle` after three seconds. A manual check also has a 30-second UI safety timeout.

## Verification

Release comparison logic is independently testable through the exported functions in `src/main/release-update.ts`:

- A valid lightweight tag response returns a normalized lowercase commit hash.
- Malformed tag responses are rejected.
- Hash comparisons are case-insensitive.

For a packaged-build check, confirm that:

1. The workflow build environment contains `CHATBOX_BUILD_COMMIT=${{ github.sha }}`.
2. The published `latest` tag points to that commit.
3. The About page reports up to date for the matching build.
4. Moving `latest` to a different commit produces the release link and indicator.
5. A network failure produces the retry state without attempting a package download.