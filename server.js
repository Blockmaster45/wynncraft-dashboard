/*
 * Local server for the Wynncraft dashboard.
 *
 *  - serves the static page
 *  - forwards /api/v3/* to https://api.wynncraft.com/v3/*
 *  - builds quest steps + coordinates from the Wynncraft Wiki
 *  - finds YouTube guide videos for a quest
 *
 * The proxy is needed because the Wynncraft API sends no CORS header,
 * so the browser cannot call it directly. The wiki and YouTube are read
 * here for the same reason, and because they have no JSON quest data.
 *
 * Run with:  bun server.js          (http://127.0.0.1:5173)
 * Or:        bun server.js 8080     (another port)
 */

import { join, normalize, resolve, sep } from "node:path";

const ROOT = import.meta.dir;
// A host sets PORT and HOST. On a home computer the defaults keep it local.
const PORT = Number(process.argv[2] || process.env.PORT || 5173);
const HOST = process.env.HOST || "127.0.0.1";
const UPSTREAM = "https://api.wynncraft.com";
const WIKI = "https://wynncraft.wiki.gg";
// The wiki blocks browser user agents from non-browser clients, so use our own name.
const WIKI_HEADERS = {
  "user-agent": "WynncraftDashboard/1.0 (local personal dashboard)",
  accept: "application/json"
};

// YouTube wants a normal browser user agent.
const YOUTUBE_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  "accept-language": "en-US,en;q=0.9"
};

const CACHE_TTL = 60 * 60 * 1000; // one hour
const cache = new Map();

async function cached(key, builder) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.value;
  const value = await builder();
  cache.set(key, { at: Date.now(), value });
  return value;
}

function jsonResponse(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*"
    }
  });
}

/* ---------- Wynncraft API proxy ---------- */

async function proxyApi(request, url) {
  const target = UPSTREAM + url.pathname.replace(/^\/api/, "") + url.search;

  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers: {
        "user-agent": "Wynncraft Live Dashboard",
        "cache-control": "no-cache",
        pragma: "no-cache",
        accept: "application/json"
      }
    });

    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "access-control-allow-origin": "*"
      }
    });
  } catch (error) {
    return jsonResponse(502, { error: "Proxy failed: " + error.message });
  }
}

/* ---------- wiki text helpers ---------- */

function stripTags(html) {
  return String(html)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function wikiClean(text) {
  // Templates first (coloured text, icons), because they can sit inside links
  // and hide the brackets. Repeat for nested templates.
  let value = String(text);
  for (let pass = 0; pass < 6 && /\{\{[^{}]*\}\}/.test(value); pass += 1) {
    value = value.replace(/\{\{[^{}]*\}\}/g, "");
  }

  return value
    .replace(/\[\[File:[^\]|]*(\|[^\]]*)?\]\]/gi, "")
    .replace(/\[\[([^\]|]+)\|([^\]]*)\]\]/g, (_match, target, label) =>
      label.trim() ? label : target
    )
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[\[|\]\]/g, "")
    .replace(/'''?/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function numberField(segment, key) {
  const match = segment.match(new RegExp("\\|\\s*" + key + "\\s*=\\s*(-?\\d+)"));
  return match ? Number(match[1]) : null;
}

/* ---------- quest index (all quests, name + level) ---------- */

function parseQuestTable(html) {
  const from = html.indexOf("Quest Name");
  if (from < 0) return [];

  // Only the first table holds the real quest list. Later tables on the page
  // (mini-quests, removed quests) use other columns.
  const tableStart = html.lastIndexOf("<table", from);
  const tableEnd = html.indexOf("</table>", from);
  if (tableEnd < 0) return [];

  const quests = [];
  const rows = html.slice(tableStart, tableEnd).split("<tr").slice(1);

  for (const row of rows) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => stripTags(m[1]));
    if (cells.length < 8) continue;

    const name = cells[0];
    const level = Number(cells[1]);
    if (!name || !Number.isFinite(level)) continue;

    quests.push({
      name,
      level,
      npc: cells[3],
      location: cells[4],
      province: cells[5],
      length: cells[6],
      xp: Number(cells[8]) || 0
    });
  }

  return quests;
}

async function questIndex() {
  return cached("quest-index", async () => {
    const url = WIKI + "/api.php?action=parse&format=json&prop=text&page=Quests";
    const response = await fetch(url, { headers: WIKI_HEADERS });
    if (!response.ok) throw new Error("Wiki request failed " + response.status);

    const data = await response.json();
    if (data.error) throw new Error("Wiki error: " + (data.error.info || data.error.code));

    const quests = parseQuestTable(data.parse.text["*"]);
    if (quests.length === 0) throw new Error("No quests found on the wiki page");

    return quests;
  });
}

/* ---------- one quest page (steps + coordinates) ---------- */

async function wikiParse(page) {
  const url =
    WIKI + "/api.php?action=parse&format=json&redirects=1&prop=wikitext&page=" +
    encodeURIComponent(page);

  const response = await fetch(url, { headers: WIKI_HEADERS });
  if (!response.ok) return null;

  const data = await response.json();
  if (data.error || !data.parse) return null;
  return data.parse;
}

function disambiguationLink(text, suffix) {
  const match = String(text).match(
    new RegExp("\\[\\[([^\\]|]*\\(" + suffix + "\\)[^\\]|]*)", "i")
  );
  return match ? match[1].trim() : null;
}

/* Some quest names are disambiguation pages, e.g. "Tower of Ascension".
   Follow the link to the real page, such as "Tower of Ascension (Quest)". */
async function wikiPageText(name, suffixes) {
  const parse = await wikiParse(name);
  if (!parse) return null;

  const text = parse.wikitext["*"] || "";

  if (/\{\{\s*Disambiguation/i.test(text) && suffixes) {
    for (const suffix of suffixes) {
      const link = disambiguationLink(text, suffix);
      if (!link) continue;
      const next = await wikiParse(link);
      if (next) return { title: next.title, text: next.wikitext["*"] || "" };
    }
  }

  return { title: parse.title, text };
}

function numberFrom(value) {
  if (value === undefined || value === null) return null;
  const match = String(value).match(/-?\d+/);
  return match ? Number(match[0]) : null;
}

/* Read x/z coordinates out of a town, location or area infobox. */
function parseSpot(text) {
  const block = text.match(/\{\{Infobox\/(?:Town|Location|Area|Island|Cave)([\s\S]*?)\n\}\}/i);
  if (!block) return null;

  const fields = {};
  for (const line of block[1].split(/\r?\n/)) {
    const match = line.match(/^\|\s*([a-zA-Z]+)\s*=\s*(.*)$/);
    if (match) fields[match[1].toLowerCase()] = match[2].trim();
  }

  const x = numberFrom(fields.xcoordinate ?? fields.x);
  const y = numberFrom(fields.ycoordinate ?? fields.y);
  const z = numberFrom(fields.zcoordinate ?? fields.z);
  if (x === null || z === null) return null;

  return {
    place: wikiClean(fields.name || ""),
    x,
    y,
    z
  };
}

/* Coordinates for the quest start: the quest page first, then the location page. */
async function questSpot(infobox, text) {
  const own = parseSpot(text);
  if (own) return own;

  const place = infobox.location || "";
  if (place) {
    const page = await wikiPageText(place, ["Location"]);
    const found = page ? parseSpot(page.text) : null;
    if (found) return { ...found, place: found.place || place };
  }

  const inline = text.match(/\{\{\s*(?:render)?location[^}]*\}\}/i);
  if (inline) {
    const x = numberField(inline[0], "x");
    const y = numberField(inline[0], "y");
    const z = numberField(inline[0], "z");
    const nameMatch = inline[0].match(/location\s*=\s*([^|}]*)/i);
    if (x !== null && z !== null) {
      return { place: nameMatch ? wikiClean(nameMatch[1]) : place, x, y, z };
    }
  }

  return null;
}

async function wikiFindPage(name) {
  const url =
    WIKI + "/api.php?action=query&format=json&list=search&srlimit=1&srsearch=" +
    encodeURIComponent(name + " quest");

  const response = await fetch(url, { headers: WIKI_HEADERS });
  if (!response.ok) return null;

  const data = await response.json();
  const hit = data?.query?.search?.[0];
  return hit ? hit.title : null;
}

function parseInfobox(text) {
  const fields = {};
  const block = text.match(/\{\{Infobox\/Quest([\s\S]*?)\}\}/);
  if (!block) return fields;

  for (const line of block[1].split("\n")) {
    const match = line.match(/^\|\s*([a-zA-Z]+)\s*=\s*(.*)$/);
    if (!match) continue;
    fields[match[1].toLowerCase()] = wikiClean(match[2]);
  }
  return fields;
}

function parseStages(text) {
  const parts = text.split(/==+\s*Stage\s*(\d+)\s*==+/i);
  const stages = [];
  // Some wiki pages repeat a heading, for example "Stage 11" twice. Keep one entry per number.
  const byNumber = new Map();

  for (let i = 1; i < parts.length; i += 2) {
    const stage = Number(parts[i]);
    const body = parts[i + 1] || "";

    const objectives = [];
    const coordinates = [];

    for (const line of body.split("\n")) {
      const clean = line.trim();
      if (!clean) continue;

      if (/^\{\{\s*(render)?location/i.test(clean)) {
        const segment = clean;
        const x = numberField(segment, "x");
        const y = numberField(segment, "y");
        const z = numberField(segment, "z");
        const placeMatch = segment.match(/location\s*=\s*([^|}]*)/i);
        if (x !== null && z !== null) {
          coordinates.push({
            x,
            y,
            z,
            place: placeMatch ? wikiClean(placeMatch[1]) : ""
          });
        }
        continue;
      }

      if (/^[»>]/.test(clean)) {
        const objective = wikiClean(clean.replace(/^[»>\s]+/, ""));
        if (objective) objectives.push(objective);
      }
    }

    if (objectives.length === 0 && coordinates.length === 0) continue;

    const seen = byNumber.get(stage);
    if (seen) {
      for (const line of objectives) {
        if (!seen.objectives.includes(line)) seen.objectives.push(line);
      }
      for (const spot of coordinates) {
        const twice = seen.coordinates.some(
          (old) => old.x === spot.x && old.y === spot.y && old.z === spot.z
        );
        if (!twice) seen.coordinates.push(spot);
      }
      continue;
    }

    const entry = { stage, objectives, coordinates };
    byNumber.set(stage, entry);
    stages.push(entry);
  }

  return stages;
}

async function questDetail(rawName) {
  return cached("quest:" + rawName.toLowerCase(), async () => {
    let page = await wikiPageText(rawName, ["Quest", "Location"]);

    if (!page) {
      const found = await wikiFindPage(rawName);
      if (!found) throw new Error("No wiki page found for quest: " + rawName);
      page = await wikiPageText(found, ["Quest", "Location"]);
      if (!page) throw new Error("No wiki page found for quest: " + rawName);
    }

    const text = page.text;
    const infobox = parseInfobox(text);

    return {
      title: page.title.replace(/\s*\(Quest\)$/i, ""),
      level: numberFrom(infobox.level),
      length: infobox.length || "",
      npc: infobox.npc || "",
      location: infobox.location || "",
      province: infobox.province || "",
      reward: infobox.reward || "",
      removed: /\{\{Removed/i.test(text),
      stages: parseStages(text),
      spot: await questSpot(infobox, text),
      wikiUrl: WIKI + "/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_"))
    };
  });
}

/* ---------- YouTube guide videos ---------- */

async function questVideos(questName) {
  return cached("videos:" + questName.toLowerCase(), async () => {
    const query = encodeURIComponent(questName + " Wynncraft quest guide");
    const response = await fetch("https://www.youtube.com/results?search_query=" + query, {
      headers: YOUTUBE_HEADERS
    });

    if (!response.ok) throw new Error("YouTube request failed " + response.status);
    const html = await response.text();

    const videos = [];
    const pattern =
      /"videoRenderer":\{"videoId":"([\w-]{11})"[\s\S]{0,900}?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g;

    let match;
    while ((match = pattern.exec(html)) !== null && videos.length < 6) {
      const id = match[1];
      if (videos.some((video) => video.id === id)) continue;

      let title = match[2];
      try {
        title = JSON.parse('"' + title + '"');
      } catch {
        /* keep the raw text */
      }

      videos.push({
        id,
        title,
        url: "https://www.youtube.com/watch?v=" + id,
        searchUrl: "https://www.youtube.com/results?search_query=" + query
      });
    }

    // Drop unrelated results (the search engine mixes other games in).
    const forThisGame = videos.filter((video) => /wynncraft/i.test(video.title));
    return (forThisGame.length ? forThisGame : videos).slice(0, 3);
  });
}

/* ---------- cave grind spots (name, level band, coordinates) ---------- */

/* The wiki "Caves" page lists every cave with its coordinates and suggested
   level. That table is the source for the grind spot, so the numbers match the
   version of the game the wiki describes. */
function parseCaves(text) {
  const spots = [];

  // The page has more than one table shape. The main list is
  // name / type / map link / region / level / ..., and the grind list is
  // name / type / level / map link / region / chests / mobs. Find the map link
  // and the level first, then read the cells around them.
  for (const row of text.replace(/\r/g, "").split(/\n\|-\n?/)) {
    const cells = row.split(/\n\s*\|\s*/);
    if (cells.length < 5) continue;

    // The first cell still carries the leading table pipe.
    cells[0] = cells[0].replace(/^\s*\|?\s*/, "");

    const mapIndex = cells.findIndex((cell) => /MapLink/i.test(cell));
    if (mapIndex < 0) continue;

    const mapMatch = cells[mapIndex].match(/\|x=(-?\d+)\|y=(-?\d+)\|z=(-?\d+)/i);
    if (!mapMatch) continue;

    const levelIndex = cells.findIndex(
      (cell, index) => index !== mapIndex && /^\d{1,3}\s*(?:[-\u2013]\s*\d{1,3})?$/.test(cell.trim())
    );
    if (levelIndex < 0) continue;

    const levelMatch = cells[levelIndex].trim().match(/(\d{1,3})\s*(?:[-\u2013]\s*(\d{1,3}))?/);
    const min = Number(levelMatch[1]);
    const max = Number(levelMatch[2] || levelMatch[1]);

    const name = wikiClean(cells[0]);
    if (!name) continue;

    const mobCell = cells.length >= 9 ? cells[cells.length - 2] : cells[cells.length - 1];
    const mobs = [...mobCell.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)]
      .map((match) => (match[2] || match[1]).replace(/&nbsp;/g, " ").replace(/<[^>]+>/g, "").trim())
      .filter(Boolean);

    spots.push({
      name,
      type: wikiClean(cells[1] || ""),
      x: Number(mapMatch[1]),
      z: Number(mapMatch[3]),
      region: wikiClean(cells[mapIndex + 1] || "").replace(/^\s*\|\s*/, ""),
      min,
      max,
      mobs: [...new Set(mobs)].slice(0, 4)
    });
  }

  return spots;
}

async function caveSpots() {
  return cached("caves", async () => {
    const url = WIKI + "/api.php?action=parse&format=json&prop=wikitext&page=Caves";
    const response = await fetch(url, { headers: WIKI_HEADERS });
    if (!response.ok) throw new Error("Wiki request failed " + response.status);

    const data = await response.json();
    if (data.error) throw new Error("Wiki error: " + (data.error.info || data.error.code));

    return parseCaves(data.parse.wikitext["*"] || "");
  });
}

/* ---------- teleport scrolls (the nearest scroll to a grind spot) ---------- */

/* The wiki "Teleport Scrolls" page lists each scroll and its level. The scroll
   goes to a town or an island, and that page has the coordinates. */
function parseScrollTable(text) {
  const scrolls = [];

  for (const row of text.replace(/\r/g, "").split(/\n\|-\n?/)) {
    const cells = row.split(/\n\s*\|\s*/).map((cell) => cell.trim());
    if (cells.length < 3) continue;

    const link = cells[0].match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
    if (!link) continue;

    const page = wikiClean(link[1]);
    const name = wikiClean(link[2] || link[1]);
    const level = numberFrom(cells[1]);
    if (!page || !name || level === null) continue;

    scrolls.push({ page, name, level, province: wikiClean(cells[2] || "") });
  }

  return scrolls;
}

function scrollCoords(text) {
  const x = text.match(/\|\s*xcoordinate\s*=\s*(-?\d+)/i);
  const z = text.match(/\|\s*zcoordinate\s*=\s*(-?\d+)/i);
  if (!x || !z) return null;
  return { x: Number(x[1]), z: Number(z[1]) };
}

async function scrollList() {
  return cached("scrolls", async () => {
    const url = WIKI + "/api.php?action=parse&format=json&prop=wikitext&page=Teleport%20Scrolls";
    const response = await fetch(url, { headers: WIKI_HEADERS });
    if (!response.ok) throw new Error("Wiki request failed " + response.status);

    const data = await response.json();
    if (data.error) throw new Error("Wiki error: " + (data.error.info || data.error.code));

    const base = parseScrollTable(data.parse.wikitext["*"] || "");
    if (base.length === 0) throw new Error("No scrolls found on the wiki page");

    const found = [];

    // Read the town pages a few at a time, so the wiki is not asked all at once.
    for (let i = 0; i < base.length; i += 4) {
      const pages = await Promise.all(
        base.slice(i, i + 4).map(async (scroll) => {
          const page = await wikiPageText(scroll.page, ["Location", "Town"]);
          if (!page) return null;

          const spot = parseSpot(page.text) || scrollCoords(page.text);
          if (!spot) return null;

          return { name: scroll.name, level: scroll.level, province: scroll.province, x: spot.x, z: spot.z };
        })
      );

      for (const item of pages) if (item) found.push(item);
    }

    if (found.length === 0) throw new Error("No scroll coordinates found on the wiki");
    return found;
  });
}

/* ---------- static files ---------- */

function staticFile(url) {
  const clean = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const full = resolve(join(ROOT, normalize(clean)));

  if (full !== ROOT && !full.startsWith(ROOT + sep)) {
    return new Response("Forbidden", { status: 403 });
  }

  return Bun.file(full);
}

/* ---------- server ---------- */

const server = Bun.serve({
  hostname: HOST,
  port: PORT,
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/caves") {
      try {
        return jsonResponse(200, { caves: await caveSpots() });
      } catch (error) {
        return jsonResponse(502, { error: error.message });
      }
    }

    if (path === "/api/scrolls") {
      try {
        return jsonResponse(200, { scrolls: await scrollList() });
      } catch (error) {
        return jsonResponse(502, { error: error.message });
      }
    }

    if (path === "/api/quests") {
      try {
        return jsonResponse(200, { quests: await questIndex() });
      } catch (error) {
        return jsonResponse(502, { error: error.message });
      }
    }

    if (path.startsWith("/api/quest/")) {
      const name = decodeURIComponent(path.slice("/api/quest/".length));
      try {
        const quest = await questDetail(name);
        let videos = [];
        let videoError = "";
        try {
          videos = await questVideos(quest.title);
        } catch (error) {
          videoError = error.message;
        }
        return jsonResponse(200, { ...quest, videos, videoError });
      } catch (error) {
        return jsonResponse(404, { error: error.message });
      }
    }

    if (path.startsWith("/api/")) {
      return proxyApi(request, url);
    }

    const file = staticFile(url);

    if (file instanceof Response) return file;
    if (await file.exists()) return new Response(file);

    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  }
});

console.log("Wynncraft dashboard running at http://" + server.hostname + ":" + server.port);
