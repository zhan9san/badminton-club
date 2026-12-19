---
name: ui-change
description: The workflow for any change to how the app looks or is laid out, from idea to deployed - discuss, mockups in draft/, PRD, pictures in a GitHub issue, build, test, ship, tidy up. Use when asked to change, polish, redesign or restyle a screen, or to make something look or read better.
---

# UI change

Every change to how the app looks goes through the steps below, in order. Stop
and wait for the user only where a step says **Stop**. After the second stop,
build, test, ship and tidy up without stopping; report anything that blocked
you at the end.

The pictures never go into git: they live in `draft/` (ignored) and, for the
record, in a GitHub issue.

## The helper

`node .claude/skills/ui-change/shots.mjs <command>`, from the repository root:

- `app draft/<topic>/now [--lang en|zh] [--only a,b]`: seeds a demo database
  there, runs the app on port 3200 and saves phone-size pictures of the main
  screens (member, admin, no club, empty page).
- `init draft/<topic>`: starts a mockup page, `index.html` and
  `style.src.css`.
- `css draft/<topic>`: builds `style.css` with the app's Tailwind. Run it after
  each edit.
- `page draft/<topic>/index.html`: saves each `<section data-shot="name">` as
  `name.png`.
- `icon house calendar-days`: prints the app's icons (lucide-react) as SVG for
  a mockup.

`app` uses the `.next-test` build folder, so don't run it while `npm test` runs.
Demo logins are in `scripts/seed.ts`.

## 1. Discuss

Talk about the problem and the idea at the product level: what the user sees
and does, not code. Suggest an approach and say why.

## 2. Mockups

1. `shots.mjs app draft/<topic>/now` for the screens as they are today.
2. `shots.mjs init draft/<topic>`, then draw each proposal next to today's
   picture, one `data-shot` section per screen, with a one-line note on what
   changed. Draw with the app's Tailwind classes and icons, at 390 pixels wide.
   Where there is a real choice, show the options side by side.
3. `shots.mjs css draft/<topic>` and `shots.mjs page draft/<topic>/index.html`.
4. Give the user the full paths of the pictures.

**Stop** until the user approves a design. Change the mockups and show them
again as often as asked.

## 3. PRD

Record the approved design in `docs/badminton_club_web_app_prd.md`: the screen's
section with a text sketch, the rules (what shows when, for whom, in English and
Chinese), and acceptance checks in Section 23. Keep it product-level. Run
`markdownlint` on the file. Pictures are not linked as files.

## 4. Issue for the pictures

1. `gh issue create` with a title in plain words and a body that says what
   the change is and which pictures belong to it.
2. Link the PRD to the issue once, as a reference link at the end of the file
   (`[issue #N]: <url>`), and write `Picture: <screen>, in [issue #N].` in each
   section.
3. Tell the user which files in `draft/<topic>/` to drag into the issue;
   `gh` cannot upload pictures.

**Stop** until the user says the pictures are uploaded. Check with
`gh issue view N` that they are there.

## 5. Build

1. Branch `feat/<topic>` from an up-to-date `main`.
2. Implement. Follow the look rules in PRD Section 11: icons from
   `lucide-react` (nothing loaded from another server, since other servers are
   often blocked in mainland China), phone first from 360 pixels wide, every
   string in both `src/lib/i18n/en.ts` and `zh.ts`.
3. Update and add tests: unit tests in `tests/unit/`, behavior scenarios in
   `features/`. Run `npm run lint:types` and `npm test` until both pass.
4. `shots.mjs app draft/<topic>/after` and compare with the mockups; fix what
   differs.

## 6. Ship

1. Stage everything except `draft/`. Scan the staged diff for anything
   private: real email addresses (only `example.com` is fine), IP addresses,
   host names, keys, tokens and IDs.
2. Commit in the repository's style: a plain title, and a body that says what
   was wrong and what the user now sees.
3. Push, then `gh pr create` with What, Why and Changes, saying the pictures
   are in the issue.
4. Wait for CI (`gh pr checks`), squash-merge with `--delete-branch`, then wait
   for CI on `main`.
5. `deploy/push.sh`, then check that the live site serves the change.

## 7. Tidy up

Close the issue with a comment naming the pull request; the pictures stay
there as the design record. Delete `draft/<topic>/`. Report what shipped, the
test counts and anything left to do.

## Small tweaks

For a small change, such as a colour, a spacing or one element's wording:
make the mockup picture and stop for approval as in step 2, then skip the issue
and the PRD pictures. Still update the PRD text if it states the rule that
changed, and build, ship and tidy up as above.
