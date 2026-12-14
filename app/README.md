# 오르카 누나 · Study A v3

A transparent, always-on-top Electron pet for macOS and Windows. She reads Orca work lists, shows a Korean or English greeting or update and gives a report on click. Nuna uses our [v3 layered rig and seven poses](../design/sheets/v3/README.md) and PixiJS 6. All speech comes from local templates.

<img src="docs/m2.png" width="285" alt="오르카 누나 at rest with a closed smile and tablet at her side">

[Watch the state and gesture demo](docs/m2-states.mp4)

## Run locally

Use Node.js 22.12+ and npm. From the repository root run

```sh
cd app
npm ci
npm run setup
npm start
```

Setup builds an atlas from the included 96 transparent character layers. It copies PixiJS and its license into ignored `app/out/vendor/`. Run setup again after editing the artwork. The first Electron launch may download its platform binary.

Nuna starts without glasses in a 232 × 440 pt window. Toggle **안경** in the report or tray. The speech bubble points at the pet even against the screen edge, and the panel opens alongside her.

Drag the character to move her. Scroll over her to resize from 50% to 200%, limited by the current display’s work area. Click her head for a reaction. The cat icon in the menu bar or Windows tray offers **클릭 통과** (ignore all clicks), **크기 초기화** (reset size), and **종료** (quit). On Windows, right-click the icon.

Electron samples the global cursor in display-independent coordinates. Pixi renders at up to 30 fps and reads a single WebGL alpha pixel under the pointer, accounting for display scale and the inverted WebGL Y axis. The window ignores input outside the visible silhouette and keeps a drag captured until release. Crossing a moving edge can take a frame to update. Nuna’s head hit area moves with her face and triggers surprise followed by a smile.

## Read the report

Click the character or choose **작업 보고** in the tray. Click a row to copy `item:<number>` when an item is linked, or its title otherwise. Hover for the full title. Use Escape, × or another click on the character to close the panel. A head tap also plays a reaction.

<img src="docs/m1-bubble.png" width="434" alt="A Korean reminder that a bot is waiting for a reply">

<img src="docs/m1-panel.png" width="380" alt="Report with fictional work items, optional name, speech and character settings">

**말풍선 끄기** mutes greetings and speech. **방해 금지 시간** selects a local quiet interval, off by default. **보고서 열 때 워커 상세 조회** controls worker details on panel open, on by default. Turn it off for strictly item-based reports. Opening the panel can otherwise trigger a workspace lookup inside Orca.

## Local settings

The first launch writes `nuna.json` under Electron’s user data directory (normally `~/Library/Application Support/Orca Nuna` or `%APPDATA%\Orca Nuna`). Edit `cliPath` while the pet is closed or override it with the `NUNA_ORCA_CLI` environment variable. Supply a trusted executable path without arguments. The default on macOS is `/Applications/Orca.app/Contents/Resources/bin/orca`.

The installed Orca launcher code resolves the Windows CLI under `resources\bin\orca.exe`. The pet checks `%LOCALAPPDATA%\Programs\Orca\resources\bin\orca.exe`, then `%ProgramFiles%\Orca\resources\bin\orca.exe`, then `orca.exe` on PATH. On Windows, `Get-Command orca.exe` in PowerShell can help locate a custom installation. Windows runtime behavior remains unverified.

`renderer` always resolves to `parts-v3`. The `glasses` setting defaults to false. `mute`, `quiet` (e.g. `[22,7]`) and `workerDetails` are the tray preferences. The file also records the last greeting day and reminder time. `nuna-calls.json` stores bot names and discovery/detail cooldowns across restarts. Item contents stay in memory. Startup failures, pet renderer errors, uncaught main process exceptions and unhandled rejections go to `main-errors.log` in the same folder. Duplicate stacks within a minute are suppressed. Treat this local diagnostic file as private.

## Orca integration

[The main-process reader](src/reader.js) constructs a closed set of argument arrays and runs one executable with shell interpretation disabled. The renderer cannot supply commands. These are the only CLI calls. All expect `ok: true` and a `result` object.

| Argument list | Observed JSON and use |
| --- | --- |
| `bot list --json` | `bots[].name` selects each bot. `unreachable` can flag partial coverage. A bot's configured agent does not identify its workers. |
| `bot item list --bot <name> --json --limit 1` or `100` | `botName`, open `items[]` newest change first, `counts` including closed totals, optional `nextCursor`. Each row supplies `number`, `title`, `status`, `version`, `lastActivityAt` (fallback `updatedAt` or `createdAt`) and `links`. Status values include `needs_you`, `waiting`, `in_progress` and `planned`. A rise in `counts.done` signals completion even though closed items leave this list. |
| Same item response, `links[].kind === "dispatch"` | Deduplicate follow-ups by `latest` or `ref`. Read `title`, `agent`, `state`, `startedAt`, `settledAt` and `reason`. Millisecond timestamps give worker age and finish order. Only `working` confirms live activity. An in-progress item alone is insufficient. A `completed` transition signals success. A failure or usage/rate limit signal triggers a one-minute alert. Historical failures older than a minute are ignored on startup. |
| `bot work list --bot <name> --json` | Panel-only enrichment from `botName` and `items[]` with `dispatchId` or `id`, `title`, `state`, `agent`, `startedAt` and optional `idle`. Item links win on duplicates. The samples lacked `model` in both sources, so the panel shows **모델 미제공** when absent. Work-only rows lack a finish time and use labeled start time for ordering and age. |

**Workspace lookup on panel open.** The installed Mac CLI's `out/cli/bots/bot-work.js` calls `readWorktreePsAcrossServers`, which internally invokes `worktree.ps` locally and potentially on paired servers. This may touch Git catalogs. The pet never polls the work list or directly invokes workspace or agent commands. Opening the panel permits one detail lookup for a bot with the most linked live workers, favoring the least recently queried on ties. It shares the call budget, has a global two-minute cooldown and expires after two minutes. Closing the panel cancels queued detail reads.

- Bot discovery runs on launch and at ten-minute intervals, reusing cached names during the cooldown. `fs_usage` required root on the test Mac, so Git reads during discovery could not be ruled out.
- Process starts are serialized at least five seconds apart. The scheduler checks for changes every 15 seconds when spare capacity permits. A due list takes priority and also checks for changes. A one-row probe compares activity, version, dispatch states and status counts. A changed, paginated probe queues a full read. A bot with at most one item can be refreshed with one row.
- Full open lists are due every 60 seconds, on detected change or on resume. A large fleet can take longer. Each bot is capped at the 100 most recently changed open items. A remaining cursor or unreachable hosts show **일부 결과**. Finished history covers the five latest observed completed workers. Work that starts and disappears between reads, unlinked workers and closures offset by a reopened item can be missed.
- Calls time out after 10 seconds. Invalid output and CLI failures retain the previous snapshot, mark **Orca unreachable** in the tray tooltip and panel, and back off from 15 seconds up to five minutes. The discovery cooldown still applies after a failed discovery.

## Speech and animation

[State selection](src/state.js) prioritizes needs-you, limit, done (10 seconds), working, waiting and idle. From 01:00 until 06:00 local time, only needs-you overrides night. [Motion cues](src/motion.js) drive the rig. A head tap briefly overrides the current expression.

| State | Nuna's pose |
| --- | --- |
| Idle | Carries the tablet at her hip, breathes, blinks and follows the pointer. |
| Working | Raises the tablet at her right side, follows the screen with her eyes and nods occasionally. |
| Needs-you | Waves for 3.3 seconds and keeps her open palm at shoulder height. |
| Waiting | Holds the tablet against her chest with both hands and occasionally glances down. |
| Done | Leans into a smile and pumps her raised fist once. |
| Limit | Slumps and opens her hand. The tablet falls for 0.48 s, bounces once and rests by her shoes. It fades back on exit. |
| Night | Puts the tablet away, relaxes both arms and tips her head with eyes closed. |

The [atlas builder](scripts/atlas.js) preserves canvas offsets and trims transparent pixels. It packs v3 into a 2048 × 720 px texture at source resolution to preserve the eyes and mouth on a 61 pt head. [The rig](src/parts.js) converts the artist’s absolute pose matrices into parent-relative transforms once at load time, attaches the tablet to the active right hand and keeps the feet planted. [V3 motion](src/pose-v3.js) tracks the cursor around the artwork’s eye line at y = 183. The two lids close toward separate painted blink lines. The bangs and face shift against the back hair as the head turns. Damped springs move the ponytail, side locks, jacket hems and badge.

The renderer caps canvas density at 1.5×, which can soften fine details on Retina displays. It pauses when the document is hidden. Frame caps are 5 fps for slow v3 idle motion, 15 for nearby cursor tracking, reading and waiting, 20 for blinks and 30 for speech and short reactions. A timer schedules the next blink even during slow breathing. Entering the window, tapping or receiving a state or speech event wakes the renderer. The global pointer is sampled every 100 ms, or every 33 ms near the window and during drags. On macOS Chromium rasterizes HTML on the CPU while Pixi continues using WebGL.

All seven v3 poses rest with the mouth closed. A head tap, the 3.3-second wave and the 1.08-second fist pump open it briefly. The same line that opens a bubble drives timed mouth shapes. Each normalized Hangul syllable selects A, I, U, E or O by medial vowel, with pauses for punctuation and spaces. When the line finishes or the bubble is muted, the mouth closes unless a reaction is still playing. A bubble fades after eight seconds. A needs-you reminder can interrupt another line and repeats at most once every 30 minutes. The pet greets on launch, system resume and the first observed user activity on a new local day. Coincident greetings are combined. Morning runs from 06:00 to noon, daytime until 22:00 and late night until 06:00.

## Customize speech

Open **작업 보고** and enter a name in **어떻게 불러 드릴까요?**. Press Enter or **저장** to save. Choose **건너뛰기** to skip, or clear and save to remove the name. The tray’s **이름 설정…** opens the same field. **말풍선 언어** selects Korean or English for new bubbles. The report interface stays in Korean. Both values live in `nuna.json` as `userName` (empty by default) and `language` (`ko` by default, or `en`).

Choose **문구 파일 열기** to reveal `lines.json` in the [user data folder](#local-settings). The first click copies the selected [Korean](src/lines.ko.json) or [English](src/lines.en.json) defaults. Existing edits are preserved. Save UTF-8 JSON to change subsequent bubbles without restarting. Delete the file to restore defaults. Invalid JSON or a malformed entry restores all built-in lines, shows one notice in the panel and logs the problem to `main-errors.log`. Correct and save the file to clear the notice.

For example, a partial English file can replace one greeting variant and both completion messages.

```json
{
  "language": "en",
  "launch": { "anonymous": ["Good morning!", "Hello!", "Still up?"] },
  "done": {
    "anonymous": "{bot} finished!",
    "named": "Good news, {name}! {bot} finished."
  }
}
```

- The optional `language` key scopes the file to `ko` or `en`. The other language uses its built-ins. Omit this key to apply your overrides in both languages.
- Each entry has an `anonymous` variant for a blank name and a `named` variant for a saved name. Omitted entries and variants use the selected language’s defaults. Use nonempty strings.
- Greeting variants are arrays of **three** strings, in morning (06:00–11:59), daytime (12:00–21:59), late night (22:00–05:59) order. The keys are `launch` on startup, `wake` on resume and `first` on first activity of a new day.
- State variants are single strings for `idle`, `working`, `needs-you`, `waiting`, `done`, `limit` and `night`. Keep them short for the single-line bubble.
- Use `{name}` in named variants. The five work states (all except idle and night) also supply `{bot}`. All substitutions are plain text. Korean templates can put `아/야`, `이/가`, `은/는`, `을/를` or `과/와` immediately after either placeholder, as in `{name}아/야, {bot}이/가 하나 끝냈어!`.

A normalized Hangul syllable has a final consonant when its offset from 가 modulo 28 is nonzero. For Korean letter names, L, M, N and R count as consonant endings. For Sino-Korean numbers, 0, 1, 3, 6, 7 and 8 do. Other endings use the vowel form. This approximation can miss acronyms pronounced as words.

## Desktop checks on Apple M5 Pro

`npm test` covers the manifest, packed frames, switches, expressions, syllable timing, motion cues, double blinks, gaze limits, springs, line overrides and the Orca reader. With the local Electron binary and setup assets installed on macOS, it also sends SIGINT, SIGTERM and SIGHUP to the launcher, verifies the child exit code and checks the process group for leftover helpers. Run the following from `app/` after setup. The previews use temporary profiles and offline fixtures.

```sh
npm run preview
npm run idle
```

The preview checks silhouette input, a head tap, both glasses controls, speech settings, bubble alignment and panel position. The second command requires macOS and clang. [The Node launcher](scripts/launch.js) checks inputs and compiles the footprint helper before starting Electron. Each Electron entry loads [the error guard](src/startup.js) first. It redirects error dialogs to the profile log and stderr. Uncaught exceptions and unhandled rejections exit with status 1.

The idle check leaves the pet visible at its default size with click-through enabled, tracks the global cursor, substitutes an empty bot catalog and holds the idle state. The renderer still samples alpha under the pointer inside the character bounds. Sampling starts twelve seconds after launch, once the greeting has faded.

| Visible idle run | Wall time | CPU seconds | One core | Mean footprint | Highest sample | Mean summed RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Study A v3 · 2026-12-14 | 60.15 s | 0.995 | 1.65% | 237.58 MB | 244.04 MB | 427.19 MB |

CPU is the change in summed CPU seconds across four Electron processes divided by elapsed wall time. Memory sums macOS `ri_phys_footprint` across those processes every five seconds. All 13 samples in the final run stayed below 250 MB. The RSS sum counts shared pages in each process. The measurement excludes external Orca CLI work. The pointer was free to move. Cursor activity and machine load can affect the result.

The [screenshot](docs/m2.png) and [recording](docs/m2-states.mp4) use the actual pet window over a neutral backdrop. The demo supplies offline state events, simulated pointer positions, a Korean line and glasses toggles. Each state runs for three seconds in real time. All 630 source frames had transparent margins on every side.

Windows runtime behavior, mixed-DPI display changes and physical tray clicks remain unverified.

## Hidden daily smoke test

After local setup, run `npm run smoke` from `app/`. For automation use `npm --silent run smoke` to suppress npm's banner. Report only exit 1. A passing run exits 0 and prints no test output. The command does not install a schedule.

1. Node checks the local Electron binary and assets before launch. On macOS it gives a temporary copy of the development bundle the `LSUIElement` flag to keep it out of the Dock from launch. The guarded entry uses an offscreen, non-focusable window and never creates a tray.
2. The default v3 backend builds 96 layers, with 49 visible at idle and 50 when the glasses toggle is on. WebGL must paint the torso and leave a transparent corner. The head hit test must distinguish the eye line from the body.
3. The reader uses `NUNA_ORCA_CLI` or its default local executable for bot discovery and one item list per bot, with at least five seconds between starts. Worker detail queries stay disabled. A missing CLI or signed-out account marks only this check `SKIP`. An invalid response or no available bot to query fails the check. The smoke report stores only aggregate counts.
4. All seven states must render. The test also checks release, landing and return across all twelve transitions into and out of limit. The runner checks visibility, focus and the log, excluding Chromium's `TASK_SUPPRESSION_POLICY` diagnostic. The 90-second budget includes preflight and teardown.

On failure the command prints one line per failed check and a temporary log path. The latest result is in ignored `out/smoke-last.json` with `ok`, check summaries, log path, Electron PID, completion time and elapsed milliseconds. Each run uses a fresh profile and leaves its log in the system temporary folder.

### Report screenshots

After setup, `node scripts/launch.js m1-preview --capture` exercises the report and bubble windows and refreshes the screenshots using fictional fixtures. The preview stubs CLI reads and clipboard writes.

## Development packages

After setup, run `npm run dist` in `app/` on the target OS. On macOS, use `npm run dist -- --mac --win` to build all six packages together. Electron Builder 26.18.0 places the following files in `app/dist/` with publishing disabled.

| Platform | Packages |
| --- | --- |
| macOS arm64 and x64 | Separate DMG and ZIP for each architecture |
| Windows x64 | NSIS installer and portable ZIP |

The Mac builds use ad hoc signing with hardened runtime disabled and no notarization. Windows packages are unsigned. The pinned NSIS toolset includes a native Apple silicon compiler for cross-building the installer. See the [installation guide](../README.md#install) for first launch and settings locations.
