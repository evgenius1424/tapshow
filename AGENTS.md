# Tapshow

A phone controls what a big screen shows. The two talk directly over WebRTC, and content lives in IndexedDB on the devices. It is a static Vite and React app on Vercel, plus one function, `api/ice.ts`.

## Commands

| Command        | What it does                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------- |
| `pnpm install` | Installs everything. No keys or accounts are needed.                                         |
| `pnpm dev`     | Starts the app. `/screen` is the screen and `/r#SECRET` is the remote.                       |
| `pnpm check`   | Types, lint, format and unit tests, in a few seconds. Run it after each change.              |
| `pnpm format`  | Fixes the format.                                                                            |
| `pnpm e2e`     | Drives a real screen and phone in Chromium against a local relay, in about 90 seconds.       |
| `pnpm models`  | Checks the TLA+ models. Run it when the sync protocol changes. Setup is in `spec/README.md`. |

If Chromium is missing, run `pnpm exec playwright install chromium`.

## Layout

- `src/core`: rooms, sync, storage, import and backup. No React.
- `src/display`: the big screen.
- `src/phone`: the remote, also used on desktop.
- `src/shared`: parts used by both.
- `src/ui`: shadcn components. Add one with `pnpm dlx shadcn@latest add NAME`.
- `spec`: TLA+ models of the sync protocol.

## Rules

- User content never goes to a server.
- Everything between devices goes through `src/core/gate.ts`. A device without the room's key gets no content and can't send commands.
- The big screen never shows item names, except in its own deck editor. Its command menu lists commands only.
- Finding an item on the phone takes one or two letters. Don't add steps.
- The databases in `src/core/store.ts` keep the app's old name on purpose. Renaming them loses saved decks. Changing `APP_ID` in `src/core/links.ts` splits rooms until every device reloads. For a change that old pages can't follow, raise `PROTOCOL` in `src/core/gate.ts` instead, so devices say which page to reload.
- A change to the messages or merging in `src/core` needs a test and a look at the matching model in `spec`.

## Style

- Few comments, and no documentation blocks on functions.
- Exported functions and constants at the top, helpers at the bottom.
- Interface text is short, plain English in sentence case.

## Shipping

Open a pull request against `main`. CI must pass, and Vercel adds a preview. Merging deploys to production, so the owner gives the go-ahead.
