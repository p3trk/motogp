---
name: bug
description: Fix a bug in the Silverstone GP game from Petr's description. Use when Petr writes "bug: <description>" (or /bug <description>). First writes a test that reproduces the bug and checks that it fails, then plans the fix, fixes it, and asks Petr before merging into dev.
---

# bug: <description>

Petr describes a bug in his own words. Work in this order: **reproduce with a test → plan → fix → verify → Petr tries it → merge into dev when he says so**.
Don't touch `src/` until a test fails because of the bug.

## 1. Understand and set up

- Read the description. Work out what Petr expected, what happened instead, and when it happens (mode, camera, device, speed, surface, …).
  Ask one short question only if the description is too vague to write any test from it. Otherwise make reasonable assumptions and list them later.
- Make a worktree from `dev` (CLAUDE.md): `git worktree add .claude/worktrees/bug-<slug> -b fix/<slug> dev`
  and link `node_modules` for the pre-commit hook.
- Find the code involved: `src/` (`core.js`, `world.js`, `render.js`, `ui.js`, the `*3d.js` files, …) and the GDD section that describes how it should work.

## 2. Reproduce with a test (red)

- Use a **unit test** whenever you can: `tests/unit/<module>.test.js`, loaded with `require('./load')` (no browser, seeded `Math.random`).
  The title starts with the function name and says what the bug was: `test('stepBike: bug, bike stuck in gravel at 0 km/h', ...)`.
- Write a **browser test** (`tests/<name>.test.js`, Playwright, same layout as the others; add it to `test:browser` in `package.json`)
  only when the bug depends on the real page: DOM, touch, canvas pixels, WebGL, phone layout.
- The test checks the behaviour Petr expects, so it passes once the bug is fixed. Avoid tests that only pin the current code.
- Run it (`node --test tests/unit/<file>` or `node tests/<name>.test.js`). It **must fail, for the reason Petr described**.
  Show the failing output.
- If you can't make it fail after a real try: **stop**. Tell Petr what you tried, what you saw, and what extra detail would help
  (steps, device, screenshot). Don't fix things blind.
- Commit the test alone: `test: reproduce bug, <short description>`.

## 3. Plan

Write a short plan in the reply:
- **Cause:** what goes wrong and where (`src/file.js:line`).
- **Fix:** the change you'll make, and why it fixes the cause rather than the symptom.
- **Risk:** what else uses that code, and which existing tests cover it.
- **Assumptions** you made from the description.

Then go on and fix it. There's no need to wait for approval, **except**:
- if the fix changes designed behaviour (tuning numbers, rules, controls, anything the GDD states): update `docs/GDD.md` first,
  commit it, and **stop for Petr's approval** as with any feature;
- if the fix is large or needs a design choice: show the options with a recommendation and stop.

Bugs in how something looks get fixed in the drawing code. Don't change physics or switch the feature off to hide them.

## 4. Fix (green)

- Change `src/`, then `python3 tools/build.py` (writes `index.html`).
- The new test now passes. Any function you add or change gets its unit test too (`inventory.test.js` checks this).
- Run `npm run test:unit`; it must pass. Also run the browser tests for the area you touched
  (always run them if you wrote a browser test).
- Commit: `fix: <short description>`. If the pre-commit hook stops the commit, report the issues, fix them, and commit again. Never use `--no-verify`.
- No version bump, CHANGELOG entry or tag. A Release later picks the PATCH version.

## 5. Report, then merge when Petr says so

- Do not merge yet (CLAUDE.md: ask Petr before merging into `dev`). Reply with: the cause, the fix, the test that now guards it,
  the test results, any assumptions, and the full path to the branch's build to test by hand, in a code block:
  ```
  file:///Users/petr/Documents/AI/MOTOGP/.claude/worktrees/bug-<slug>/index.html
  ```
- When Petr says to merge: merge `fix/<slug>` into `dev` with `--no-ff` in `.claude/worktrees/dev`, rebuild, run `npm run test:unit`,
  then remove the bug worktree.
- If headless tests can't confirm the fix (for example iPhone/Brave only), say so plainly.
