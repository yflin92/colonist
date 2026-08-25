# AGENTS.md

Guidance for working in this repository.

## What this is

**Colonist.io 1v1 Resource Tracker** — a Chrome Manifest V3 browser
extension that watches the [colonist.io](https://colonist.io) game log and
tallies each player's resource cards (lumber, brick, wool, grain, ore). It is
optimized for 1v1 games, so player-to-player trade logic is intentionally
omitted. The running tally is shown in the toolbar popup.

There is no build step, no package manager, and no test suite — it is plain
HTML/CSS/JavaScript loaded directly by Chrome.

## Layout

```
extension/
  manifest.json      # MV3 manifest — permissions, content scripts, popup
  popup.html         # Toolbar popup markup + inline styles
  popup.js           # Popup logic loaded by popup.html (the ACTIVE popup script)
  src/
    content.js       # Injected into colonist.io; parses the game log into state
    popup.js         # Alternate/richer popup script (also renders debug info)
    style.css        # Content-script CSS (currently empty — no on-page UI)
  icons/             # icon16/48/128.png (referenced by manifest; may be absent)
```

### Important note about the two `popup.js` files

`popup.html` loads `popup.js` via `<script src="popup.js">`, resolved relative
to `popup.html`, i.e. **`extension/popup.js`** is the one that actually runs.
`extension/src/popup.js` is a near-duplicate that additionally renders the
"Debug Info" panel from `lastLog` storage. Keep this in mind: edits meant for
the live popup belong in `extension/popup.js`. If you intend `src/popup.js` to
be canonical, update the `manifest`/`popup.html` reference accordingly.

## How it works

1. `content.js` runs on every `*://colonist.io/*` page.
2. `detectLogContainer()` polls (1s interval) for the game-log DOM element,
   then `startObserving()` attaches a `MutationObserver` to catch new log rows.
3. `parseLogNode()` reconstructs each log line's text, replacing resource
   `<img>` icons with resource names (via `src`/`alt` heuristics).
4. `parseLogLine()` dispatches on keywords (`received`/`got`, `stole`,
   `built`/`bought`, `gave bank`) to handlers that mutate the in-memory
   `players` map and persist it to `chrome.storage.local` under `players`.
5. `popup.js` reads `chrome.storage.local`, re-rendering the table every 1s.

State model per player:
`{ lumber, brick, wool, grain, ore }` (integer counts, floored at 0).

## Build / test / run

There is **nothing to build or compile**. To run and test it manually:

1. Open `chrome://extensions` in Chrome (or any Chromium browser).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `extension/` directory.
4. Open a game at <https://colonist.io> and click the extension's toolbar icon
   to see the resource table.

Iterating on changes:

- After editing `content.js`, click the **reload** (↻) button on the extension
  card in `chrome://extensions`, then refresh the colonist.io tab.
- After editing `popup.js`/`popup.html`, just reopen the popup (reload the
  extension first if the change doesn't appear).

Debugging:

- Content-script logs: open DevTools on the colonist.io tab and read the
  Console — `content.js` logs found log containers, raw/synthesized log text,
  and current state.
- Popup logs: right-click the popup → **Inspect**.
- `chrome.storage.local` holds `players` and `lastLog`; inspect it from either
  DevTools console via `chrome.storage.local.get(console.log)`.

## Conventions

- Plain ES (no modules, no bundler); everything runs directly in the browser.
- 4-space indentation, `camelCase` functions, top-of-file `// filename.js`
  comment.
- The colonist.io DOM selectors in `content.js` (`#game-log-text`,
  `.game-log`) are best-effort guesses and are the most fragile part of the
  code — if tracking stops working, re-inspect the live log container and
  update `detectLogContainer()` / the image-to-resource heuristics first.
- Resource names are normalized through `normalizeRes()` (accepts synonyms like
  wood/clay/sheep/wheat/rock); reuse it rather than matching raw strings.
