# Wynncraft Live Character Dashboard (website)

A website version of the Google Colab notebook. It shows one Wynncraft character:
level, XP bar, the best grind spot near that level, and the next unfinished quest
with its steps, coordinates and video guides. It refreshes every 30 seconds.

## Use it

You run it on your own computer. It needs Bun and an internet connection.

1. Press **Code** and then **Download ZIP** on the GitHub page.
2. Unzip the folder.
3. Install Bun from <https://bun.sh> if you do not have it.
4. Windows: double-click `start.bat`. Other systems: run `bun server.js` in the
   folder.
5. Open <http://127.0.0.1:5173>, type your Wynncraft username, then press
   **Start Dashboard**.

## Report a bug

Found a bug? Open an issue on GitHub:

<https://github.com/Blockmaster45/wynncraft-dashboard/issues/new/choose>

The form asks what went wrong, the steps to repeat it, and which part of the page
is wrong. Add a screenshot on the GitHub page if you can. Please say which part of
the page shows the wrong number, and what your game shows.

## Run

**On Windows:** double-click `start.bat`. The browser opens the dashboard.
Keep the server window open. Close it to stop the server.

**Manual:**

```bash
cd wynncraft-dashboard
bun server.js
```

Then open <http://127.0.0.1:5173>.

Use `bun server.js 8080` to pick another port.

## Why a server

The Wynncraft API (`api.wynncraft.com/v3`) sends no `Access-Control-Allow-Origin`
header, so the browser blocks direct calls to it. The wiki and YouTube are read on
the server as well, because the quest steps, coordinates and videos are not in any
JSON API. `server.js` serves the page and adds these routes:

| Route | What it returns |
| --- | --- |
| `/api/v3/...` | Passes through to `api.wynncraft.com/v3/...` |
| `/api/quests` | Every quest with name, level, starter NPC, location, length |
| `/api/quest/<name>` | Quest steps, coordinates, wiki link and 3 YouTube videos |

The wiki answer is parsed from `wynncraft.wiki.gg` and cached for one hour in memory.
`/api/quests` comes from the quest table on the wiki "Quests" page. `/api/quest/<name>`
comes from that quest's own page: the stage headings give the steps, `{{Location}}`
templates and `[x, y, z]` text give the coordinates. Videos come from a YouTube search
for "<quest name> Wynncraft quest guide"; only results with "Wynncraft" in the title
are kept.

Because of the proxy, this site does not work on static hosting such as GitHub Pages.
It needs a small Node or Bun server (any host that runs Bun, Node 18+, Deno or a proxy).

## Files

- `index.html` – page structure and the cards.
- `style.css` – dark dashboard theme.
- `app.js` – Wynncraft calls, grind spot table, 30 second refresh, quest card.
- `server.js` – static files, API proxy, wiki parsing, YouTube search.

## What changed from the notebook

- `ipywidgets`, `display()` and `clear_output()` are replaced by normal HTML elements.
- The blocking `threading.Timer` chain is replaced by a `setTimeout` chain with a live countdown.
- The XP bar is exact. The API sends `xp` (XP earned inside the level) and `xpPercent`
  as a whole number, so the page divides `xp` by the XP the wiki lists for that level
  (for example level 61 needs 472,300 XP). It also shows the XP in the level and the
  XP left.
- The time zone is read from your browser, so the clock shows your own local time.
- The Wynncraft API saves characters now and then, so its XP can be a few minutes behind
  the game. The card shows that note. The next refresh picks up the new value
  automatically.
- Errors show in the status line under the controls, and the page keeps retrying.
- Total Level from the API is now shown as well.
- The hand written quest table is replaced by the live wiki quest list, so quests removed
  from the game are not offered. The old table is only a fallback.
- A "What to do next" panel sits above the cards. It shows three things in order:
  the next quest, the best grind spot for your level, and how much XP you need for the next level.
- The quest card has the steps, coordinates, a wiki link and video links.
- Quests whose wiki page has no step list (for example Tower of Ascension) show the
  coordinates of the quest area instead, taken from the wiki location page.
- The quest card has a "Show quest" menu with every quest in the game, so you can read any
  walkthrough. Pick "Auto: next unfinished quest" to go back to the automatic choice.
  A quest you pick stays on screen when the dashboard refreshes.

## How accurate the quest data is

- Quest names, levels, starter NPC and location come from the wiki quest table.
- Coordinates come from each quest page on the wiki. They are the same x/y/z numbers the
  wiki shows for the quest stages, and objectives often include them in the text too.
- The wiki is written by players, so it can lag behind a game update. When a page carries
  the wiki "Removed" marker, the card shows a warning that the steps and videos can be old.
- Videos are the top YouTube search results for the quest, not hand checked. Titles with
  `[OLD]` or `[OUTDATED]` mean the video was made before a game update.
- XP needed per level comes from the Wynncraft Wiki "Experience Points" chart. The
  game can change this chart in an update, so a future patch can make it wrong again.
- "Estimated XP per mob" and the kill count are estimates. The game pages do not list
  mob XP, so these numbers come from the notebook and can be a few hundred XP off.
  Grind spots are the notebook's own table.
- Picked quests can be old: the wiki is written by players and lags behind game updates.
- If a wiki request fails, the card falls back to the old quest table and the status line
  shows the error.
