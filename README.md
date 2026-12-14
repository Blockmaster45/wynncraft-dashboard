# Wynncraft Live Dashboard

A small website that reads your Wynncraft character and shows what to do next:
your exact XP, the best grind spot near your level, and the next quest with its
steps, coordinates and video guides. The clock ticks every second and the data is
re-read every 15 seconds.

It runs on your own computer. No account, no sign-up, no key.

## What the page shows

- **Your character**: class, combat level, total level.
- **Exact XP**: the percentage of the current level, for example `8.10%`, plus the
  XP you have, the XP left, and the percentage in plain numbers.
- **What to do next**: three short steps in order — next quest, grind spot, XP left.
- **Best grind spot**: a mob near your level, where it is, and the coordinates.
- **Quest walkthrough**: every quest in the game, with the steps, the coordinates for
  each step, and three video guides from YouTube.
- **Quest spot**: when a quest has no step list, the page shows where the quest is
  located instead.

## Quick start

You need [Bun](https://bun.sh) and an internet connection.

**Windows**

1. Press **Code**, then **Download ZIP**, and unzip the folder.
2. Double-click `start.bat`.
3. The browser opens <http://127.0.0.1:5173>. Type your username and press
   **Start Dashboard**.

**macOS / Linux**

```bash
git clone https://github.com/Blockmaster45/wynncraft-dashboard.git
cd wynncraft-dashboard
./start.sh
```

Or run `bun server.js` yourself. Then open <http://127.0.0.1:5173>.

Keep the server window open while you use the page. Close it to stop the server.
Use `bun server.js 8080` to pick another port.

## How it works

`server.js` serves the page and also fetches the outside data. The browser cannot call
the Wynncraft API directly, because that API sends no CORS header. The quest data and
the videos are not in any JSON API either, so the server reads the wiki and YouTube.

| Route | What it returns |
| --- | --- |
| `/api/v3/...` | Passed through to `api.wynncraft.com/v3/...` |
| `/api/caves` | Every cave: name, type, level, region, coordinates, mobs |
| `/api/quests` | Every quest: name, level, starter NPC, location, length |
| `/api/quest/<name>` | Steps, coordinates, wiki link and 3 YouTube videos |

- Quest steps and coordinates come from `wynncraft.wiki.gg`. The answer is cached for
  one hour.
- The grind spot comes from the wiki `Caves` page. The page lists every cave with its
  coordinates, its region and the level it is made for. The page picks the cave whose
  level is closest to your character.
- Videos come from a YouTube search for `"<quest name> Wynncraft quest guide"`. Only
  results with "Wynncraft" in the title are kept.
- XP needed per level comes from the wiki XP chart. The percentage is the API `xp`
  field divided by that number, so it matches the green bar in the game.

Because of the proxy, this site does not work on static hosting such as GitHub Pages.
It needs a small server, on your computer or on a host that runs Bun.

## How exact the numbers are

- **XP**: exact, using the wiki XP chart. If the game changes the chart in an update,
  the number can be off until the chart is updated.
- **API delay**: the Wynncraft API saves characters now and then, so it can run a few
  minutes behind the game. The XP card shows this note.
- **Refresh speed**: the clock ticks every second, but the API is asked every 15 seconds.
  Asked every second, it answers `429 Too many requests`. After a `429` the page waits
  about a minute and then tries again.
- **Grind spot coordinates**: they are the cave entrances on the wiki `Caves` page, so
  they match the world map. The wiki is written by players, so it can be behind a game
  update.
- **Videos**: the top search results, not hand checked. `[OLD]` or `[OUTDATED]` in a
  title means the video was made before a game update.
- **XP per mob and the kill count**: estimates. The game does not publish mob XP.

## Report a bug

Open an issue: <https://github.com/Blockmaster45/wynncraft-dashboard/issues/new/choose>

The form asks what went wrong, how to repeat it, and which part of the page is wrong.
A screenshot helps. Say what your game shows as well, so the numbers can be compared.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page structure and the cards |
| `style.css` | Deep green dark theme |
| `app.js` | Wynncraft calls, grind spot table, 1 second refresh, quest card |
| `server.js` | Static files, API proxy, wiki parsing, YouTube search |
| `start.bat` | Windows launcher |
| `start.sh` | macOS and Linux launcher |

## Notes

- The time zone comes from your browser, so the clock shows your own local time.
- Bad responses are ignored, so an older request cannot overwrite a newer one.
- If a wiki request fails, the quest card falls back to a built-in quest table and the
  status line shows the error.
- This project started as a Google Colab notebook.
