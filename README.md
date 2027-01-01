# Tapshow

**Tap it here. Show it there.** Your phone is the remote, any browser is the big screen, and your files stay on your devices.

Open the site on the big screen, scan the code with a phone, and tap what should be shown.

## How it works

- **No backend.** The phone and the screen talk directly over WebRTC data channels.
- **Signalling is redundant.** The devices find each other through public Nostr relays and public MQTT brokers at the same time. Relays only see encrypted handshakes.
- **Content lives on the devices.** Decks and files are kept in IndexedDB. The screen copies the whole deck, so a tap only sends an id.
- **The newest state wins.** Every device holds the full room state with a logical clock and exchanges it on each connection.

## Rooms

Decks belong to a device. A room is for one event.

- A new room starts without a deck. Only the deck you choose is sent to the other devices.
- The first phone that scans the screen becomes the remote. Every later device shows a number and waits until someone taps **Allow**.
- A room is over 12 hours after its last use, or when someone taps **End room**. The link then reaches nobody.
- **End and clear other devices** also removes the decks they received in that room. On a borrowed computer, **End and clear this screen** does the same for that screen. Files someone has saved elsewhere can't be taken back.

A device that is offline when the room is ended by hand misses the message. It keeps its copy, and its own 12 hours run out later.

### Addresses

| Address     | What it opens                                           |
| ----------- | ------------------------------------------------------- |
| `/`         | The screen on a computer, the remote on a phone         |
| `/screen`   | Always the screen                                       |
| `/remote`   | Always the remote, in the last room if it is still open |
| `/r#SECRET` | An invitation. Always the remote                        |
| `/decks`    | The decks on this device, without a room                |

The secret comes after `#`, so browsers never send it to the server. It is derived from a key that only admitted devices hold. Two devices exchange content only after each has proved to the other that it has the key, and the proof is tied to their direct connection. A waiting device also checks this proof before it asks to join.

## Moving the screen

Open the link on the other device, allow it, then choose **Use as the screen instead** there. Several screens can show the same room, and each one copies the whole deck. Once a screen has every file, the device the content came from can be closed.

A room has no server copy, so at least one device holding the content must be online when a new screen joins. Phones hold everything except originals over 50 MB.

## Adding content

- On the phone, with the plus button.
- On the screen, with **Add content**, by dropping files or folders, or by pasting pictures and text.
- **Edit deck** on the screen opens the same editor as the remote, to rename, show or remove items and manage decks. It shows names, so it closes by itself when something goes on that screen, unless another screen is connected.
- On any other computer, by opening the room link and allowing that computer.

Every device can edit at the same time, also while offline. Additions, removals and renames are merged on the next connection.

Phones skip originals over 50 MB and keep only the preview.

## Working in private

The eye button on the phone, **Black screen** in the command menu, or `B` on the screen turns the screen black. It stays black until **Show again**, on every device and after a reload.

Meanwhile, adding, renaming, removing and switching decks change nothing on the screen, and tapping an item opens it privately. **Show on screen** inside an item turns the screen back on with that item.

## Backups

**Back up this deck** and **Back up all decks** in the deck menu, or in the command menu, save a ZIP with the original names, categories and order. Pictures and videos inside are ordinary files in folders.

**Restore a backup** opens the ZIP as new decks, so nothing existing is overwritten. Adding or dropping the ZIP, or the folder it was unpacked to, does the same.

A device can only back up files it holds, and it says how many were left out. A backup can be up to 1.9 GB.

## Pasting

Press `⌘V` or `Ctrl V` anywhere on the screen or the remote, or use **Paste** under Add content. A copied picture or screenshot asks for its name right away. Text becomes one item per line.

## Finding an item fast

- With nine or more items, the phone keeps its own keyboard open. Two letters are usually enough, bright keys lead to a match, and keys without any match are ignored.
- Tap a result or **Show …** to put it on the screen. The search clears itself, ready for the next name.
- On a computer, open the remote link and just type. `Enter` shows the first match and `Esc` clears.

## Editor keys

| Key                        | Action                                                |
| -------------------------- | ----------------------------------------------------- |
| Arrows, `Home`, `End`      | Move the selection, with `Shift` to extend it         |
| `Enter`                    | Show the item, or open it in the editor on the screen |
| `Space`                    | Preview, then `←` `→` to browse and `F2` to rename    |
| `Delete` or `Backspace`    | Remove the selection                                  |
| `⌘Z` or `Ctrl Z`           | Undo a removal                                        |
| `⌘A`, `⌘` or `Shift` click | Select several items                                  |

## Command menu

`⌘K` or `Ctrl K` opens it on a computer. On the remote it finds items and runs commands. On the screen it only has commands, so names never appear in front of the players.

## Deck formats

- Photos and videos
- ZIP, where folders become categories, or a backup
- Text, one phrase per line, with `# Category` headings
- JSON, `{ "items": [{ "name": "Cat", "url": "https://…/cat.jpg", "group": "Animals" }] }`

## Strict networks

Guest Wi-Fi and some mobile networks block direct connections. The phone then says **Blocked** after about half a minute. Create a TURN key in the Cloudflare dashboard under Realtime, then set these on the Vercel project:

- `TURN_KEY_ID`
- `TURN_KEY_API_TOKEN`

## Projectors and TVs

A browser that goes to sleep keeps its last picture but can't receive anything. Tapshow asks the browser to stay awake, or plays a silent video if it can't ask. The phone says **No answer** about half a minute after the screen stops. Some devices sleep anyway, so turn off the sleep timer and screen saver in their settings.

## Screen keyboard

| Key                         | Action         |
| --------------------------- | -------------- |
| `→` `←` `PageDown` `PageUp` | Next, previous |
| `B` or `.`                  | Black screen   |
| `F` or `Enter`              | Full screen    |

## Development

```sh
pnpm install
pnpm dev
pnpm check
pnpm e2e
```

[AGENTS.md](AGENTS.md) has the rules for changing the code, and [spec/README.md](spec/README.md) covers the TLA+ models.
