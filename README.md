<div align="center">

<img src="icons/128.png" width="96" height="96" alt="MAV icon">

# MAV · Mark As Viewed

**Stop ticking "Viewed" on lock files, fixtures and generated code by hand.**<br>
A tiny Chrome extension that marks the files you don't need to read as Viewed on any GitHub pull request, in one click.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-1f883d?style=flat-square)
![Chrome](https://img.shields.io/badge/Chrome-extension-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![No build step](https://img.shields.io/badge/build-none-555?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-0-555?style=flat-square)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/popup-dark.png">
  <img src="docs/popup-light.png" width="340" alt="The MAV popup: a list of patterns with on/off switches, an input to add a pattern, a green Mark as Viewed button and a Hide viewed files switch">
</picture>

</div>

<br>

## ✨ Features

|  |  |
| --- | --- |
| 🎯 **Your own pattern list** | Add patterns once and they stay. Toggle each one on or off, delete it when you no longer need it. |
| ⚡ **One click (or one shortcut)** | Open the popup with <kbd>⌥</kbd> <kbd>⇧</kbd> <kbd>J</kbd>, press **Mark as Viewed**, done. |
| 🙈 **Hide viewed files** | One switch removes every Viewed file from the Files changed list, on every PR, live as you review. |
| 🛡️ **Never undoes your work** | Files you already marked as Viewed are left alone. If a file's state can't be read, it is skipped, not toggled. |
| 📜 **Handles big PRs** | GitHub loads files lazily, so MAV scrolls through the whole diff and then returns you to where you were. |
| 🔄 **Synced** | Patterns and settings live in your Chrome profile and follow you to every machine you're signed in on. |
| 🌗 **Looks at home** | GitHub-style UI that follows your light or dark system theme. |

## 📦 Install

MAV isn't on the Chrome Web Store; you load it straight from this folder.

1. Clone the repo:
   ```bash
   git clone https://github.com/RafaelFerreiraTVD/mav.git
   ```
2. Open **`chrome://extensions`** and turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select the cloned `mav` folder (the one with `manifest.json`).
4. Pin it: puzzle-piece icon in the toolbar → 📌 next to **PR Files Viewed**.

> [!TIP]
> After pulling new changes, hit the ↻ icon on the extension's card in `chrome://extensions` to reload it.

## 🚀 Usage

1. Open a pull request and go to the **Files changed** tab.
2. Click the green ✓ icon (or press <kbd>⌥</kbd> <kbd>⇧</kbd> <kbd>J</kbd>).
3. Add any patterns you need, then press **Mark as Viewed**.

A summary shows up in the popup and as a small toast on the page, e.g. *Marked 7 files · 3 already viewed*.

## 🔤 Pattern syntax

Matching is **case-insensitive** and runs against the file's full path. A file is marked when it matches **any** pattern that is switched on.

| Pattern | Rule | Matches | Doesn't match |
| --- | --- | --- | --- |
| `*.json` | `*` matches anything, `/` included | `package.json`, `web/i18n/en.json` | `data.jsonl` |
| `*test.go` | | `handler_test.go`, `pkg/api/server_test.go` | `testdata/main.go` |
| `*.pb.go` | | `api/v1/user.pb.go` | `api/v1/user.go` |
| `gen/*.ts` | anchored at both ends when `*` is used | `gen/client.ts` | `src/gen/client.ts` |
| `internal/mocks/` | no `*` → matches **anywhere** in the path | `internal/mocks/store.go`, `svc/internal/Mocks/db.go` | `internal/mock.go` |
| `snapshot` | | `ui/__snapshots__/Button.snap` | `ui/Button.tsx` |

New installs start with `*.json` and `*test.go`.

## 🙈 Hide viewed files

Flip **Hide viewed files** in the popup and every file marked as Viewed vanishes from the Files changed list:

- applies to **all** Viewed files, whether MAV or you ticked them;
- reacts live: tick a file and it disappears, untick it and it comes back;
- works on every PR and every open GitHub tab until you switch it off.

## 🔐 Permissions

| Permission | Why |
| --- | --- |
| `storage` | Saves your pattern list and the hide setting (synced with your Chrome profile). |
| `scripting` | Injects the helper into GitHub tabs that were already open before the extension (re)loaded. |
| `https://github.com/*` | Reads file paths and clicks the Viewed checkboxes on PR pages, and hides Viewed files. Nothing runs on any other site. |

No analytics, no network requests, no data leaves your browser.

## 🧩 How it works

```
popup.html / popup.js        content.js (runs on github.com)
┌──────────────────────┐     ┌────────────────────────────────────────────┐
│ patterns + switches  │ ──▶ │ find every "Viewed" control on the page    │
│ chrome.storage.sync  │ msg │ read its file path → match your patterns   │
│ "Mark as Viewed"     │     │ click the unchecked ones, scroll for more  │
└──────────────────────┘     │                                            │
          │ hideViewed       │ MutationObserver hides Viewed file blocks  │
          └────────────────▶ │ as GitHub renders or updates them          │
                             └────────────────────────────────────────────┘
```

MAV supports both GitHub diff UIs:

- **Classic Files changed:** reads `data-tagsearch-path` and clicks `input.js-reviewed-checkbox`.
- **New React Files changed:** finds the toggle labelled *Viewed*, reads its state from `aria-pressed` / `aria-checked`, and takes the path from the file header.

## 🗂️ Project structure

```
mav/
├── manifest.json   # MV3 manifest: permissions, popup, content script, ⌥⇧J shortcut
├── popup.html      # popup markup + styles (light & dark)
├── popup.js        # pattern list, settings, talks to the content script
├── content.js      # marking + hiding logic on GitHub pages
├── icons/          # 16 / 32 / 48 / 128 px icons
└── docs/           # README screenshots
```

No framework, no bundler, no `node_modules`: edit a file, reload the extension.

## 🩺 Troubleshooting

<details>
<summary><b>"Marked 0 files" on a PR that clearly has matching files</b></summary>
<br>

GitHub may have changed its markup. Right-click a file's header → **Inspect**, copy the header's `outerHTML` and open an issue with it.
</details>

<details>
<summary><b>"N skipped: could not read their Viewed state"</b></summary>
<br>

MAV found the Viewed control but couldn't tell whether it was already on, so it left it alone instead of risking un-viewing it. Same fix as above: an `outerHTML` sample of that header helps.
</details>

<details>
<summary><b>The Mark as Viewed button is disabled</b></summary>
<br>

You're not on a PR's **Files changed** tab, or every pattern is switched off.
</details>

<details>
<summary><b>Gaps or jumps while scrolling with "Hide viewed files" on</b></summary>
<br>

GitHub's newer Files changed view renders only the files on screen; hiding some of them can confuse its layout. Switch to the classic view or turn hiding off for that PR.
</details>

<br>

<div align="center">
<sub>Built for reviewing pull requests faster. Made with ☕ and 🟩.</sub>
</div>
