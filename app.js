/* Wynncraft Live Character Dashboard - browser version of the Colab notebook. */

const API = "/api/v3";
const REFRESH_SECONDS = 1;

// The Wynncraft API answers "429 Too many requests" when it is asked too often,
// so keep a gap between real requests even while the page redraws every second.
const FETCH_GAP_MS = 15000;
/* A character picked by hand should show at once, so it may skip the gap,
   but never asks faster than this. */
const PICK_GAP_MS = 3000;
const SLOW_DOWN_MS = 60000;

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const TIME_ZONE_LABEL = TIME_ZONE.split("/").pop().replace(/_/g, " ");

/* Combat XP needed to go from one level to the next, from level 1 to 105.
   Source: Wynncraft Wiki, "Experience Points" (XP chart after update 1.19). */
const XP_TABLE = [
  110, 190, 275, 385, 505, 645, 790, 940, 1100, 1370,
  1570, 1800, 2090, 2400, 2720, 3100, 3600, 4150, 4800, 5300,
  5900, 6750, 7750, 8900, 10200, 11650, 13300, 15200, 17150, 19600,
  22100, 24900, 28000, 31500, 35500, 39900, 44700, 50000, 55800, 62000,
  68800, 76400, 84700, 93800, 103800, 114800, 126800, 140000, 154500, 170300,
  187600, 206500, 227000, 249500, 274000, 300500, 329500, 361000, 395000, 432200,
  472300, 515800, 562800, 613700, 668600, 728000, 792000, 860000, 935000, 1040400,
  1154400, 1282600, 1414800, 1567500, 1730400, 1837000, 1954800, 2077600, 2194400, 2325600,
  2455000, 2645000, 2845000, 3141100, 3404710, 3782160, 4151400, 4604100, 5057300, 5533840,
  6087120, 6685120, 7352800, 8080800, 8725600, 9578400, 10545600, 11585600, 12740000, 14418250,
  16280000, 21196500, 23315500, 25649000, 249232940
];

const GRIND_SPOTS = [
  { min: 1, max: 10, mob: "Zombies and Spiders", location: "Ragni / Nivla Woods", coords: [-718, -1580], scroll: "Ragni Scroll", xp: 100 },
  { min: 11, max: 20, mob: "Skeletons", location: "Ancient Nemract", coords: [250, -1950], scroll: "Nemract Scroll", xp: 600 },
  { min: 21, max: 30, mob: "Saint's Row Mobs", location: "Saint's Row Graveyard", coords: [300, -2075], scroll: "Nemract Scroll", xp: 1200 },
  { min: 31, max: 40, mob: "Desert Scarabs", location: "Desert Scar", coords: [934, -2165], scroll: "Almuj Scroll", xp: 1800 },
  { min: 41, max: 50, mob: "Hungry Wendigos", location: "Nesaak Wilderness", coords: [110, -800], scroll: "Nesaak Scroll", xp: 2500 },
  { min: 51, max: 60, mob: "Frozen Iron Golems", location: "Ice Canyon", coords: [-150, -320], scroll: "Nesaak Scroll", xp: 850 },
  { min: 61, max: 70, mob: "Dead Miners", location: "Dead Miner Cave", coords: [-664, -926], scroll: "Troms Scroll", xp: 1600 },
  { min: 71, max: 80, mob: "Defiled and Flesh Mobs", location: "Defiled Cave", coords: [-580, -580], scroll: "Troms Scroll", xp: 3200 },
  { min: 81, max: 90, mob: "Freezing Heights Mobs", location: "Freezing Heights", coords: [1500, -5430], scroll: "Cinfras Scroll", xp: 4500 },
  { min: 91, max: 100, mob: "Demons", location: "Demon Cave", coords: [1400, -5060], scroll: "Cinfras Scroll", xp: 7000 },
  { min: 101, max: 110, mob: "Frozen Fort Mobs", location: "Frozen Fort", coords: [1560, -4585], scroll: "Kandon-Beda Scroll", xp: 12000 },
  { min: 111, max: 120, mob: "Endgame Mobs", location: "High-Level Corkus Areas", coords: [850, -4700], scroll: "Corkus Scroll", xp: 20000 }
];

/* Used only when the wiki quest list cannot be loaded. */
const FALLBACK_QUESTS = [
  { name: "The Tutorial", level: 1 },
  { name: "Enzan's Brother", level: 5 },
  { name: "Maltic's Well", level: 12 },
  { name: "Sandy Scandal", level: 17 },
  { name: "The Sewers of Ragni", level: 20 },
  { name: "Creeper Infiltration", level: 24 },
  { name: "Deja Vu", level: 28 },
  { name: "The Lost", level: 32 },
  { name: "Green Skinned Trouble", level: 37 },
  { name: "An Iron Heart Part I", level: 42 },
  { name: "An Iron Heart Part II", level: 49 },
  { name: "The Passage", level: 55 },
  { name: "Cluck Cluck", level: 61 },
  { name: "The Fortuneteller", level: 65 },
  { name: "The House of Twain", level: 70 },
  { name: "From the Mountains", level: 75 },
  { name: "A Hunter's Calling", level: 80 },
  { name: "The Realm of Light", level: 85 },
  { name: "The Envoy Part I", level: 90 },
  { name: "The Envoy Part II", level: 95 },
  { name: "The Qira Hive", level: 100 }
];

const el = (id) => document.getElementById(id);

const ui = {
  username: el("username"),
  load: el("loadButton"),
  menu: el("characterMenu"),
  start: el("startButton"),
  stop: el("stopButton"),
  status: el("status"),
  cards: {
    username: el("charUsername"),
    className: el("charClass"),
    level: el("charLevel"),
    total: el("charTotal"),
    xpPercent: el("xpPercent"),
    xpBar: el("xpBar"),
    xpNow: el("xpNow"),
    xpRemaining: el("xpRemaining"),
    timeZone: el("timeZone"),
    mobName: el("mobName"),
    mobRange: el("mobRange"),
    mobLocation: el("mobLocation"),
    mobCoords: el("mobCoords"),
    mobScroll: el("mobScroll"),
    mobCave: el("mobCave"),
    mobXp: el("mobXp"),
    mobsNeeded: el("mobsNeeded"),
    runState: el("runState"),
    lastUpdated: el("lastUpdated"),
    nextUpdate: el("nextUpdate"),
    refreshRate: el("refreshRate")
  },
  next: {
    questTitle: el("nextQuestTitle"),
    questDetail: el("nextQuestDetail"),
    grindTitle: el("nextGrindTitle"),
    grindDetail: el("nextGrindDetail"),
    levelTitle: el("nextLevelTitle"),
    levelDetail: el("nextLevelDetail")
  },
  profile: {
    avatar: el("profileAvatar"),
    initials: el("profileInitials"),
    name: el("profileName"),
    line: el("profileLine"),
    level: el("profileLevel"),
    total: el("profileTotal"),
    quests: el("profileQuests"),
    playtime: el("profilePlaytime"),
    dungeons: el("profileDungeons"),
    ringBar: el("ringBar"),
    ringValue: el("ringValue")
  },
  stats: { tiles: el("statTiles") },
  skills: { total: el("skillTotal"), list: el("skillList") },
  dungeons: { total: el("dungeonTotal"), list: el("dungeonList") },
  professions: { grid: el("profGrid") },
  session: { gain: el("sessionGain"), line: el("sparkLine") },
  questProgress: { bar: el("questProgressBar"), text: el("questProgressText") },
  roster: { list: el("rosterList"), count: el("rosterCount"), cycle: el("cycleToggle") },
  quest: {
    input: el("questSearch"),
    list: el("questList"),
    name: el("questName"),
    level: el("questLevel"),
    npc: el("questNpc"),
    where: el("questWhere"),
    length: el("questLength"),
    done: el("questDone"),
    spot: el("questSpot"),
    note: el("questNote"),
    steps: el("questSteps"),
    videos: el("questVideos"),
    wiki: el("questWiki"),
    youtube: el("questYouTube")
  }
};

const state = {
  username: "",
  characters: {},
  running: false,
  refreshTimer: null,
  tickTimer: null,
  nextUpdateAt: 0,
  questIndex: null,
  questIndexError: "",
  activeQuest: "",
  questOverride: "",
  questHighlight: 0,
  questToken: 0,
  caves: null,
  cavesTried: false,
  scrolls: null,
  scrollsTried: false,
  scrollTries: 0,
  lastFetchAt: 0,
  fetchPauseUntil: 0,
  loadToken: 0,
  updateToken: 0,
  avatarName: "",
  currentMob: null,
  currentLevel: 0,
  currentSpot: null,
  xpSamples: [],
  sessionStartPercent: 0,
  sessionLevel: 0,
  sessionCharacter: "",
  roster: [],
  cycle: false,
  cyclePending: false,
  forceFetch: false
};

/* Remember the last name this browser typed, so a return visit needs one click. */
const NAME_KEY = "wynncraft-dashboard-name";

function savedName() {
  try {
    return localStorage.getItem(NAME_KEY) || "";
  } catch {
    return "";
  }
}

function rememberName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Private mode can block storage. The page still works.
  }
}

const AUTO_LABEL = "Auto: next unfinished quest";
const ALL_QUESTS_DONE = "All quests completed";

/* ---------- helpers ---------- */

const numberFormat = new Intl.NumberFormat("en-US");

function setStatus(text, kind) {
  ui.status.textContent = text;
  ui.status.className = "status" + (kind ? " " + kind : "");
}

function timeInZone(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  }).format(date);
}

async function apiGet(path) {
  const response = await fetch(API + path, { cache: "no-store" });

  if (!response.ok) {
    const body = await response.text();
    let detail = body;
    try {
      const data = JSON.parse(body);
      detail = data.detail || data.error || body;
    } catch {
      /* the body is plain text */
    }
    // The API adds an internal code such as "[WAPI4]" to its text. Players do not need it.
    const clean = String(detail).replace(/\s*\[WAPI\d+\]/gi, "").trim();
    const error = new Error(clean.slice(0, 250) || "Request failed " + response.status);
    // Keep the status, so a rate limit is still recognised when the text changes.
    error.status = response.status;
    throw error;
  }

  return response.json();
}

async function localGet(path) {
  const response = await fetch(path, { cache: "no-store" });
  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.error) {
    throw new Error(data.error || "Request failed " + response.status);
  }

  return data;
}

function normalizeCharacters(data) {
  if (Array.isArray(data)) {
    const mapped = {};
    data.forEach((character, index) => { mapped[String(index)] = character; });
    return mapped;
  }
  if (data && typeof data === "object") {
    if (data.characters && typeof data.characters === "object") {
      return data.characters;
    }
    return data;
  }
  return {};
}

function cleanName(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function getCompletedQuests(details) {
  let quests = details.quests;
  if (quests && !Array.isArray(quests) && typeof quests === "object") {
    quests = Object.keys(quests);
  }
  if (!Array.isArray(quests)) return new Set();
  return new Set(quests.map(cleanName));
}

/* The wiki list is used first, so levels and names match the current game. */
function pickNextQuest(level, completed) {
  const list = state.questIndex && state.questIndex.length ? state.questIndex : FALLBACK_QUESTS;
  const pending = list.filter((quest) => !completed.has(cleanName(quest.name)));

  if (pending.length === 0) {
    return { name: ALL_QUESTS_DONE, level };
  }

  const sorted = pending.slice().sort((a, b) => a.level - b.level);
  return sorted.find((quest) => quest.level >= level) || sorted[0];
}

/* The wiki cave list is the source of the grind spot. Each cave carries its own
   coordinates and suggested level, so the numbers on the card come from the wiki
   and not from a table written by hand. */
async function loadCaves() {
  if (state.caves || state.cavesTried) return;
  state.cavesTried = true;

  try {
    const response = await fetch("/api/caves");
    if (!response.ok) throw new Error("cave list failed " + response.status);
    const data = await response.json();
    const list = Array.isArray(data.caves) ? data.caves : [];
    if (list.length) state.caves = list;
  } catch (error) {
    state.caves = null;
  }
}

/* The wiki lists every teleport scroll with the place it goes to. The server
   reads the coordinates of those places, so the page can pick the one closest
   to the grind spot. */
async function loadScrolls() {
  if (state.scrolls || state.scrollsTried) return;
  state.scrollsTried = true;

  try {
    const data = await localGet("/api/scrolls");
    const list = Array.isArray(data.scrolls) ? data.scrolls : [];
    if (list.length) state.scrolls = list;
  } catch (error) {
    // A failed read is tried again, but not forever.
    state.scrolls = null;
    state.scrollTries += 1;
    state.scrollsTried = state.scrollTries >= 3;
  }

  // The server reads 36 wiki pages the first time, so the lines fill in later.
  refreshScrollLines();
}

function refreshScrollLines() {
  if (state.currentMob) renderScrollRow(state.currentMob);
  if (state.currentSpot) renderSpot(state.currentSpot);
}

function renderScrollRow(mob) {
  if (!mob) return;

  const scroll = nearestScroll(mob.coords[0], mob.coords[1]);

  if (scroll) {
    ui.cards.mobScroll.textContent = scrollText(scroll);
    ui.cards.mobScroll.title = "This scroll takes you to X " + scroll.x + ", Z " + scroll.z + ".";
    return;
  }

  ui.cards.mobScroll.title = "";

  if (!state.scrolls) {
    ui.cards.mobScroll.textContent = "Loading the scroll list...";
    return;
  }

  const fallback = bandScroll(state.currentLevel);
  ui.cards.mobScroll.textContent = fallback
    ? fallback + " (the wiki gives no distance for it)"
    : "No scroll found for this area.";
}

/* The scroll nearest to the spot, in a straight line on the map. */
function nearestScroll(x, z) {
  const list = Array.isArray(state.scrolls) ? state.scrolls : [];
  if (!list.length || !Number.isFinite(x) || !Number.isFinite(z)) return null;

  let best = null;

  for (const scroll of list) {
    if (!Number.isFinite(scroll.x) || !Number.isFinite(scroll.z)) continue;
    const distance = Math.round(Math.hypot(scroll.x - x, scroll.z - z));
    if (!best || distance < best.distance) best = { ...scroll, distance };
  }

  return best;
}

function scrollText(scroll) {
  if (!scroll) return "";
  return (
    scroll.name + " Scroll · " + numberFormat.format(scroll.distance) + " blocks away" +
    (scroll.level ? " · for level " + scroll.level : "")
  );
}

/* Used only when the wiki scroll list cannot be read. */
function bandScroll(level) {
  const band = GRIND_SPOTS.find((spot) => spot.min <= level && level <= spot.max);
  return band ? band.scroll : "";
}

function bandXp(level) {
  const band = GRIND_SPOTS.find((spot) => spot.min <= level && level <= spot.max);
  return band ? band.xp : GRIND_SPOTS[GRIND_SPOTS.length - 1].xp;
}

/* Pick the cave whose suggested level is closest to the character level. */
function caveSpot(level) {
  const caves = Array.isArray(state.caves) ? state.caves : [];
  const usable = caves.filter(
    (cave) => Number.isFinite(cave.x) && Number.isFinite(cave.z) && Number.isFinite(cave.min)
  );
  if (!usable.length) return null;

  const fits = usable.filter((cave) => cave.min - 3 <= level && level <= cave.max + 3);
  const pool = fits.length ? fits : usable;

  const cave = pool
    .slice()
    .sort((a, b) => {
      const da = Math.abs((a.min + a.max) / 2 - level);
      const db = Math.abs((b.min + b.max) / 2 - level);
      if (da !== db) return da - db;
      return b.min - a.min;
    })[0];

  const mobs = Array.isArray(cave.mobs) && cave.mobs.length ? cave.mobs.slice(0, 3).join(", ") : "";

  return {
    mob: mobs || cave.name,
    level: cave.min === cave.max ? "Lv " + cave.min : "Lv " + cave.min + "-" + cave.max,
    where: cave.region || cave.name,
    cave: cave.name + (cave.type ? " (" + cave.type + ")" : ""),
    coords: [cave.x, cave.z],
    min: cave.min,
    max: cave.max,
    xp: bandXp(level)
  };
}

/* Use the spot for the character's own level band. A spot with lower mobs
   gives less XP, even when its listed value is higher. */
function getBestMob(level) {
  const fromWiki = caveSpot(level);
  if (fromWiki) return fromWiki;

  const fits = GRIND_SPOTS.filter((spot) => spot.min <= level && level <= spot.max);
  const band =
    fits[0] ||
    GRIND_SPOTS.filter((spot) => spot.min <= level).pop() ||
    GRIND_SPOTS[0];

  return {
    mob: band.mob,
    level: band.min + "-" + band.max,
    where: band.location,
    cave: band.location,
    coords: band.coords,
    min: band.min,
    max: band.max,
    xp: band.xp
  };
}

/* XP needed to reach the next level. Null at the level cap. */
function xpForLevel(level) {
  const need = XP_TABLE[level - 1];
  return Number.isFinite(need) && need > 0 ? need : null;
}

/* ---------- quest card ---------- */

function questWikiUrl(name) {
  return "https://wynncraft.wiki.gg/wiki/" + encodeURIComponent(String(name).replace(/ /g, "_"));
}

function questSearchUrl(name) {
  return "https://www.youtube.com/results?search_query=" + encodeURIComponent(name + " Wynncraft quest guide");
}

function questByName(name) {
  const list = state.questIndex && state.questIndex.length ? state.questIndex : FALLBACK_QUESTS;
  return list.find((quest) => quest.name === name) || null;
}

function questOptions() {
  const source = state.questIndex && state.questIndex.length ? state.questIndex : FALLBACK_QUESTS;
  return source.slice().sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

function questLabel() {
  return state.questOverride || AUTO_LABEL;
}

function syncQuestInput() {
  if (document.activeElement !== ui.quest.input) ui.quest.input.value = questLabel();
}

function fillQuestPicker() {
  ui.quest.input.value = questLabel();
}

function highlightQuestItem(index) {
  const items = ui.quest.list.children;
  if (items.length === 0) return;

  state.questHighlight = Math.max(0, Math.min(index, items.length - 1));

  for (let i = 0; i < items.length; i += 1) {
    items[i].classList.toggle("is-active", i === state.questHighlight);
  }

  items[state.questHighlight].scrollIntoView({ block: "nearest" });
}

function openQuestList() {
  const raw = ui.quest.input.value;
  const query = raw === AUTO_LABEL ? "" : raw.trim().toLowerCase();
  const matches = questOptions().filter((quest) => !query || quest.name.toLowerCase().includes(query));

  ui.quest.list.innerHTML = "";

  const auto = document.createElement("li");
  auto.className = "combo-item combo-auto";
  auto.dataset.value = "";
  auto.textContent = AUTO_LABEL;
  auto.setAttribute("role", "option");
  ui.quest.list.appendChild(auto);

  for (const quest of matches.slice(0, 80)) {
    const item = document.createElement("li");
    item.className = "combo-item";
    item.dataset.value = quest.name;
    item.setAttribute("role", "option");

    const label = document.createElement("span");
    label.textContent = quest.name;

    const level = document.createElement("span");
    level.className = "combo-level";
    level.textContent = "Lv " + quest.level;

    item.append(label, level);
    ui.quest.list.appendChild(item);
  }

  if (matches.length === 0) {
    const empty = document.createElement("li");
    empty.className = "combo-empty";
    empty.textContent = "No quest has that name.";
    ui.quest.list.appendChild(empty);
  }

  ui.quest.list.hidden = false;
  ui.quest.input.setAttribute("aria-expanded", "true");
  highlightQuestItem(matches.length === 0 ? 0 : 1);
}

function closeQuestList() {
  ui.quest.list.hidden = true;
  ui.quest.input.setAttribute("aria-expanded", "false");
}

function chooseQuest(name) {
  state.questOverride = name;
  ui.quest.input.value = name || AUTO_LABEL;
  closeQuestList();
  ui.quest.input.blur();

  if (!name) {
    state.activeQuest = "";
    if (state.running) updateDashboard();
    return;
  }

  const entry = questByName(name);
  if (entry) showQuestSummary(entry);
  loadQuestDetails(name, true);
}

function showQuestSummary(quest) {
  ui.quest.name.textContent = quest.name;
  ui.quest.level.textContent = quest.level ?? "—";
  ui.quest.npc.textContent = quest.npc || "—";
  ui.quest.where.textContent = [quest.location, quest.province].filter(Boolean).join(", ") || "—";
  ui.quest.length.textContent = quest.length || "—";
  ui.quest.wiki.href = questWikiUrl(quest.name);
  ui.quest.youtube.href = questSearchUrl(quest.name);
}

const INLINE_COORDS = /\[\s*(-?\d+)\s*,\s*(-?\d+|\?)\s*,\s*(-?\d+)\s*\]/g;

function nodeText(text) {
  return document.createTextNode(text);
}

function renderStepLine(line) {
  const p = document.createElement("p");
  p.className = "step-line";

  let last = 0;
  for (const match of line.matchAll(INLINE_COORDS)) {
    if (match.index > last) p.appendChild(nodeText(line.slice(last, match.index)));

    const coord = document.createElement("code");
    coord.className = "coord";
    coord.textContent = "X " + match[1] + "  Y " + match[2] + "  Z " + match[3];
    p.appendChild(coord);

    last = match.index + match[0].length;
  }

  if (last < line.length) p.appendChild(nodeText(line.slice(last)));
  return p;
}

function renderSpot(spot) {
  if (!spot) {
    state.currentSpot = null;
    ui.quest.spot.hidden = true;
    ui.quest.spot.textContent = "";
    return;
  }

  const label = document.createElement("span");
  label.className = "quest-spot-label";
  label.textContent = spot.place ? spot.place + " is at" : "The start is at";

  const coord = document.createElement("code");
  coord.className = "coord";
  coord.textContent =
    "X " + spot.x + (spot.y === null ? "" : "  Y " + spot.y) + "  Z " + spot.z;

  state.currentSpot = spot;

  ui.quest.spot.textContent = "";
  ui.quest.spot.append(label, coord);

  const scroll = nearestScroll(spot.x, spot.z);
  if (scroll) {
    const line = document.createElement("span");
    line.className = "quest-scroll";
    line.textContent = "Nearest scroll: " + scrollText(scroll);
    ui.quest.spot.appendChild(line);
  }

  ui.quest.spot.hidden = false;
}

function renderSteps(data) {
  const stages = data.stages || [];
  ui.quest.steps.innerHTML = "";

  if (stages.length === 0) {
    const item = document.createElement("li");
    item.className = "muted";
    item.textContent = data.spot
      ? "The wiki page for this quest has no stage list. Go to the location point above, then open the wiki page for the walkthrough."
      : "The wiki page for this quest has no stage list. Open the wiki page for the walkthrough.";
    ui.quest.steps.appendChild(item);
    return;
  }

  for (const stage of stages) {
    const item = document.createElement("li");
    item.className = "step";

    const header = document.createElement("div");
    header.className = "step-head";

    const badge = document.createElement("span");
    badge.className = "step-badge";
    badge.textContent = "Stage " + stage.stage;
    header.appendChild(badge);

    item.appendChild(header);

    for (const line of stage.objectives) {
      item.appendChild(renderStepLine(line));
    }

    for (const spot of stage.coordinates) {
      const p = document.createElement("p");
      p.className = "step-coords";

      if (spot.place) {
        const place = document.createElement("span");
        place.className = "coord-place";
        place.textContent = spot.place;
        p.appendChild(place);
      }

      const coord = document.createElement("code");
      coord.className = "coord";
      coord.textContent =
        "X " + spot.x + "  Y " + (spot.y === null ? "?" : spot.y) + "  Z " + spot.z;
      p.appendChild(coord);

      item.appendChild(p);
    }

    ui.quest.steps.appendChild(item);
  }
}

function renderVideos(name, videos) {
  ui.quest.videos.innerHTML = "";

  if (!videos || videos.length === 0) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "No video list came back. Use the Search YouTube button.";
    ui.quest.videos.appendChild(p);
    return;
  }

  for (const video of videos) {
    const link = document.createElement("a");
    link.className = "video";
    link.href = video.url;
    link.target = "_blank";
    link.rel = "noopener";

    const image = document.createElement("img");
    image.src = "https://i.ytimg.com/vi/" + video.id + "/mqdefault.jpg";
    image.alt = "";
    image.loading = "lazy";

    const title = document.createElement("span");
    title.textContent = video.title;

    link.append(image, title);
    ui.quest.videos.appendChild(link);
  }
}

async function loadQuestDetails(name, force) {
  if (!force && state.activeQuest === name) return;

  // The start point of a quest also shows its nearest scroll.
  loadScrolls();

  if (name === ALL_QUESTS_DONE) {
    state.activeQuest = name;
    ui.quest.note.textContent = "";
    renderSpot(null);
    ui.quest.steps.innerHTML =
      '<li class="muted">You have finished every quest on the wiki list. Pick a quest above to read its walkthrough again.</li>';
    ui.quest.videos.innerHTML = '<p class="muted">Pick a quest to see the video guides.</p>';
    return;
  }

  state.activeQuest = name;
  const token = ++state.questToken;

  ui.quest.note.textContent = "";
  renderSpot(null);
  ui.quest.steps.innerHTML = '<li class="muted">Loading the steps from the Wynncraft Wiki...</li>';
  ui.quest.videos.innerHTML = '<p class="muted">Loading videos...</p>';

  try {
    const data = await localGet("/api/quest/" + encodeURIComponent(name));
    if (token !== state.questToken) return;

    showQuestSummary({
      name: data.title || name,
      level: data.level,
      npc: data.npc,
      location: data.location,
      province: data.province,
      length: data.length
    });

    const notes = [];
    if (data.removed) {
      notes.push("The wiki marks this quest as removed from the game. The steps and videos can be out of date.");
    }
    if (data.videoError) {
      notes.push("Video search failed: " + data.videoError);
    }
    ui.quest.note.textContent = notes.join(" ");

    ui.quest.wiki.href = data.wikiUrl || questWikiUrl(name);

    // The area coordinates are only needed when the steps give no coordinates of their own.
    const hasStepCoords = (data.stages || []).some((stage) => (stage.coordinates || []).length > 0);
    renderSpot(hasStepCoords ? null : data.spot);

    renderSteps(data);
    renderVideos(name, data.videos);
  } catch (error) {
    if (token !== state.questToken) return;
    ui.quest.steps.innerHTML = "";
    const item = document.createElement("li");
    item.className = "muted";
    item.textContent = "Could not load the steps: " + error.message;
    ui.quest.steps.appendChild(item);

    ui.quest.videos.innerHTML = "";
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "Open the wiki page or use the YouTube search button.";
    ui.quest.videos.appendChild(p);
  }
}

function showNextSteps(quest, mob, mobsNeeded, xp, scroll) {
  const where = [quest.location, quest.province].filter(Boolean).join(", ");

  ui.next.questTitle.textContent =
    "Quest: " + quest.name + (quest.level ? " (Lv " + quest.level + ")" : "");
  ui.next.questDetail.textContent = quest.npc
    ? "Talk to " + quest.npc + (where ? " in " + where : "") + ". The steps and coordinates are in the quest card below."
    : "The steps and coordinates are in the quest card below.";

  ui.next.grindTitle.textContent = "Kill: " + mob.mob;
  ui.next.grindDetail.textContent =
    mob.where + " (X " + mob.coords[0] + ", Z " + mob.coords[1] + "). " +
    (scroll ? "Nearest scroll: " + scroll.name + " Scroll. " : "") +
    (mobsNeeded > 0
      ? "About " + numberFormat.format(mobsNeeded) + " kills finish the level."
      : "This level needs no more XP.");

  ui.next.levelTitle.textContent = xp.needed
    ? "Level " + xp.level + " to " + (xp.level + 1)
    : "Level " + xp.level + " (max level)";
  ui.next.levelDetail.textContent = xp.needed
    ? numberFormat.format(xp.remaining) + " XP left. You have " +
      numberFormat.format(xp.into) + " of " + numberFormat.format(xp.needed) +
      " XP, so " + xp.percent.toFixed(2) + "% of level " + xp.level + "."
    : "This character is at the highest level.";
}

async function loadQuestIndex() {
  if (state.questIndex) return;

  try {
    const data = await localGet("/api/quests");
    state.questIndex = data.quests || [];
    state.questIndexError = "";
  } catch (error) {
    state.questIndex = null;
    state.questIndexError = error.message;
  }

  fillQuestPicker();
}

/* ---------- profile, stats, skills, professions ---------- */

const SKILL_ORDER = ["strength", "dexterity", "intelligence", "defense", "agility"];
const SKILL_LABELS = {
  strength: "Strength",
  dexterity: "Dexterity",
  intelligence: "Intelligence",
  defense: "Defense",
  agility: "Agility"
};

const PROFESSION_LABELS = {
  fishing: "Fishing",
  woodcutting: "Woodcutting",
  mining: "Mining",
  farming: "Farming",
  scribing: "Scribing",
  jeweling: "Jeweling",
  alchemism: "Alchemism",
  cooking: "Cooking",
  weaponsmithing: "Weaponsmithing",
  tailoring: "Tailoring",
  woodworking: "Woodworking",
  armouring: "Armouring"
};

// Length of the content ring circle: 2 * PI * 52.
const RING_LENGTH = 326.7;
const SPARK_SAMPLES = 120;

function exactNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? numberFormat.format(number) : "—";
}

/* Long counts get a short form, so a tile stays on one line. */
function shortNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  if (Math.abs(number) >= 1000000) return (number / 1000000).toFixed(2) + "M";
  if (Math.abs(number) >= 10000) return (number / 1000).toFixed(1) + "k";
  return numberFormat.format(number);
}

function playtimeText(hours) {
  const number = Number(hours);
  if (!Number.isFinite(number)) return "—";
  const total = Math.round(number * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h + " h " + m + " m";
}

function totalQuests() {
  return state.questIndex && state.questIndex.length ? state.questIndex.length : FALLBACK_QUESTS.length;
}

/* The player head comes from a public skin service. A failed load keeps the initials. */
function setAvatar(name) {
  if (!name || state.avatarName === name) return;
  state.avatarName = name;

  ui.profile.avatar.hidden = true;
  ui.profile.initials.hidden = false;
  ui.profile.initials.textContent = name.slice(0, 2).toUpperCase();

  const url = "https://mc-heads.net/avatar/" + encodeURIComponent(name) + "/76";
  const image = new Image();

  image.onload = () => {
    if (state.avatarName !== name) return;
    ui.profile.avatar.src = url;
    ui.profile.avatar.hidden = false;
    ui.profile.initials.hidden = true;
  };

  image.src = url;
}

function renderProfile(details, completed) {
  const level = Number(details.level) || 1;
  const className = String(details.type || "Unknown");
  const pretty = className.slice(0, 1) + className.slice(1).toLowerCase();
  const modes = Array.isArray(details.gamemode) && details.gamemode.length
    ? details.gamemode.join(", ")
    : "Normal mode";
  const total = totalQuests();

  setAvatar(state.username);

  ui.profile.name.textContent = details.nickname
    ? state.username + " · " + details.nickname
    : state.username;
  ui.profile.line.textContent =
    pretty + " · " + modes + " · " + playtimeText(details.playtime) + " played";

  ui.profile.level.textContent = level;
  ui.profile.total.textContent = details.totalLevel ?? "—";
  ui.profile.quests.textContent = completed.size + " / " + total;
  ui.profile.playtime.textContent = playtimeText(details.playtime);
  ui.profile.dungeons.textContent = exactNumber(details.dungeons && details.dungeons.total);

  const percent = total ? Math.min(100, (completed.size / total) * 100) : 0;
  ui.profile.ringBar.style.strokeDashoffset = String(RING_LENGTH * (1 - percent / 100));
  ui.profile.ringValue.textContent = Math.round(percent) + "%";
}

function renderStats(details) {
  const rows = [
    { label: "Playtime", value: playtimeText(details.playtime), exact: details.playtime + " hours" },
    { label: "Mobs killed", value: shortNumber(details.mobsKilled), exact: exactNumber(details.mobsKilled) },
    { label: "Chests found", value: shortNumber(details.chestsFound), exact: exactNumber(details.chestsFound) },
    { label: "Blocks walked", value: shortNumber(details.blocksWalked), exact: exactNumber(details.blocksWalked) },
    { label: "Discoveries", value: shortNumber(details.discoveries), exact: exactNumber(details.discoveries) },
    { label: "Caves", value: shortNumber(details.caves), exact: exactNumber(details.caves) },
    { label: "World events", value: shortNumber(details.worldEvents), exact: exactNumber(details.worldEvents) },
    { label: "Wars", value: shortNumber(details.wars), exact: exactNumber(details.wars) },
    { label: "Dungeon runs", value: shortNumber(details.dungeons && details.dungeons.total), exact: exactNumber(details.dungeons && details.dungeons.total) },
    { label: "Deaths", value: shortNumber(details.deaths), exact: exactNumber(details.deaths) },
    { label: "Logins", value: shortNumber(details.logins), exact: exactNumber(details.logins) },
    { label: "Loot runs", value: shortNumber(details.lootruns), exact: exactNumber(details.lootruns) }
  ];

  ui.stats.tiles.innerHTML = "";

  for (const row of rows) {
    const tile = document.createElement("div");
    tile.className = "stat";
    tile.title = row.label + ": " + row.exact;

    const value = document.createElement("span");
    value.className = "stat-value";
    value.textContent = row.value;

    const label = document.createElement("span");
    label.className = "stat-label";
    label.textContent = row.label;

    tile.append(value, label);
    ui.stats.tiles.appendChild(tile);
  }
}

function renderSkills(details) {
  const points = details.skillPoints && typeof details.skillPoints === "object" ? details.skillPoints : null;
  const entries = points
    ? Object.entries(points).filter(([, value]) => Number.isFinite(Number(value)))
    : [];

  if (entries.length === 0) {
    ui.skills.total.textContent = "—";
    ui.skills.list.innerHTML = '<li class="muted">The API sent no skill points for this character.</li>';
    return;
  }

  entries.sort((a, b) => {
    const ia = SKILL_ORDER.indexOf(a[0]);
    const ib = SKILL_ORDER.indexOf(b[0]);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  const values = entries.map(([, value]) => Number(value));
  const max = Math.max(1, ...values);
  const total = values.reduce((sum, value) => sum + value, 0);

  ui.skills.total.textContent = numberFormat.format(total);
  ui.skills.list.innerHTML = "";

  for (const [key, value] of entries) {
    const row = document.createElement("li");
    row.className = "skill-row";

    const name = document.createElement("span");
    name.className = "skill-name";
    name.textContent = SKILL_LABELS[key] || key;

    const bar = document.createElement("span");
    bar.className = "skill-bar";
    const fill = document.createElement("i");
    fill.style.width = ((Number(value) / max) * 100).toFixed(1) + "%";
    bar.appendChild(fill);

    const score = document.createElement("b");
    score.className = "skill-score";
    score.textContent = exactNumber(value);

    row.append(name, bar, score);
    ui.skills.list.appendChild(row);
  }
}

function renderDungeons(details) {
  const dungeons = details.dungeons && typeof details.dungeons === "object" ? details.dungeons : {};
  const list = dungeons.list && typeof dungeons.list === "object" ? Object.entries(dungeons.list) : [];
  const runs = Number(dungeons.total) || 0;
  const raids = Number(details.raids && details.raids.total) || 0;
  const events = Number(details.worldEvents) || 0;

  ui.dungeons.total.innerHTML = "";

  const parts = [
    [runs, runs === 1 ? " dungeon run" : " dungeon runs"],
    [raids, raids === 1 ? " raid" : " raids"],
    [events, events === 1 ? " world event" : " world events"]
  ];

  parts.forEach(([value, label], index) => {
    if (index > 0) ui.dungeons.total.appendChild(nodeText(" · "));
    const strong = document.createElement("b");
    strong.textContent = numberFormat.format(value);
    ui.dungeons.total.append(strong, nodeText(label));
  });

  ui.dungeons.list.innerHTML = "";

  if (list.length === 0) {
    const empty = document.createElement("li");
    empty.className = "muted";
    empty.textContent = "No dungeon run yet on this character.";
    ui.dungeons.list.appendChild(empty);
    return;
  }

  list
    .slice()
    .sort((a, b) => Number(b[1]) - Number(a[1]) || String(a[0]).localeCompare(String(b[0])))
    .forEach(([name, count]) => {
      const item = document.createElement("li");
      item.className = "dungeon-chip";

      const label = document.createElement("span");
      label.textContent = name;

      const times = document.createElement("b");
      times.textContent = "×" + Number(count);

      item.append(label, times);
      ui.dungeons.list.appendChild(item);
    });
}

function renderProfessions(details) {
  const professions = details.professions && typeof details.professions === "object"
    ? details.professions
    : null;

  if (!professions) {
    ui.professions.grid.innerHTML = '<p class="muted">The API sent no professions for this character.</p>';
    return;
  }

  const known = Object.keys(PROFESSION_LABELS).filter((key) => professions[key]);
  const extra = Object.keys(professions).filter((key) => !(key in PROFESSION_LABELS));
  const keys = known.concat(extra);

  ui.professions.grid.innerHTML = "";

  for (const key of keys) {
    const entry = professions[key] || {};
    const level = Number(entry.level) || 1;
    const percent = Math.max(0, Math.min(100, Number(entry.xpPercent) || 0));

    const row = document.createElement("div");
    row.className = "prof-row" + (level >= 100 ? " is-max" : "");
    row.title =
      (PROFESSION_LABELS[key] || key) + ": level " + level + ", " + percent + "% to the next level";

    const name = document.createElement("span");
    name.className = "prof-name";
    name.textContent = PROFESSION_LABELS[key] || key;

    const bar = document.createElement("span");
    bar.className = "prof-bar";
    const fill = document.createElement("i");
    fill.style.width = level >= 100 ? "100%" : percent + "%";
    bar.appendChild(fill);

    const value = document.createElement("span");
    value.className = "prof-level";
    value.textContent = "Lv " + level;

    row.append(name, bar, value);
    ui.professions.grid.appendChild(row);
  }
}

function renderQuestProgress(completed) {
  const total = totalQuests();
  const percent = total ? Math.min(100, (completed.size / total) * 100) : 0;

  ui.questProgress.bar.style.width = percent.toFixed(1) + "%";
  ui.questProgress.text.textContent =
    completed.size + " of " + total + " quests done (" + Math.round(percent) + "%)";
}

/* ---------- all characters on the account ---------- */

function prettyClass(type) {
  const text = String(type || "Unknown");
  return text.slice(0, 1) + text.slice(1).toLowerCase();
}

/* One row for the character list in the menu. The API sends these values only,
   so nothing here is worked out from a guess. */
function rosterEntry(id, character) {
  return {
    id,
    type: String(character.type || "Unknown"),
    nickname: character.nickname || "",
    level: Number(character.level) || 1,
    xp: Number(character.xp),
    xpPercent: Number(character.xpPercent) || 0,
    totalLevel: character.totalLevel ?? "—",
    gamemode: Array.isArray(character.gamemode) ? character.gamemode.join(", ") : ""
  };
}

function buildRoster(characters) {
  return Object.entries(characters)
    .map(([id, character]) => rosterEntry(id, character))
    .sort((a, b) =>
      b.level - a.level ||
      Number(b.totalLevel) - Number(a.totalLevel) ||
      a.type.localeCompare(b.type)
    );
}

function characterPercent(entry) {
  const needed = xpForLevel(entry.level);
  if (!needed) return 100;
  if (Number.isFinite(entry.xp) && entry.xp >= 0) {
    return Math.max(0, Math.min(100, (entry.xp / needed) * 100));
  }
  return Math.max(0, Math.min(100, entry.xpPercent));
}

function nextCharacterId(currentId) {
  if (state.roster.length < 2) return currentId;
  const index = state.roster.findIndex((entry) => entry.id === currentId);
  const next = index < 0 ? 0 : (index + 1) % state.roster.length;
  return state.roster[next].id;
}

/* Live data is newer than the first list, so keep the card in step. */
function updateRosterEntry(id, details) {
  const entry = state.roster.find((item) => item.id === id);
  if (!entry) return;

  const level = Number(details.level);
  if (Number.isFinite(level)) entry.level = level;
  const xp = Number(details.xp);
  if (Number.isFinite(xp)) entry.xp = xp;
  if (Number.isFinite(Number(details.xpPercent))) entry.xpPercent = Number(details.xpPercent);
  if (details.totalLevel !== undefined && details.totalLevel !== null) entry.totalLevel = details.totalLevel;
  if (details.type) entry.type = String(details.type);
  entry.nickname = details.nickname || "";
}

function renderRoster() {
  const list = state.roster;
  const count = list.length;

  ui.roster.count.textContent = count
    ? " · " + count + (count === 1 ? " character" : " characters")
    : "";
  ui.roster.cycle.disabled = count < 2;

  if (count === 0) {
    ui.roster.list.innerHTML =
      '<p class="muted">Load your name to see every character on the account.</p>';
    return;
  }

  const activeId = ui.menu.value;
  ui.roster.list.innerHTML = "";

  for (const entry of list) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "roster-card" + (entry.id === activeId ? " is-active" : "");
    card.dataset.id = entry.id;
    card.title = "Show " + prettyClass(entry.type) + " level " + entry.level + " on the dashboard";

    const top = document.createElement("span");
    top.className = "rc-top";

    const name = document.createElement("span");
    name.className = "rc-class";
    name.textContent = prettyClass(entry.type);

    const level = document.createElement("span");
    level.className = "rc-level";
    level.textContent = "Lv " + entry.level;

    top.append(name, level);

    const percent = characterPercent(entry);
    const bar = document.createElement("span");
    bar.className = "rc-bar";
    const fill = document.createElement("i");
    fill.style.width = percent.toFixed(1) + "%";
    bar.appendChild(fill);

    const meta = document.createElement("span");
    meta.className = "rc-meta";
    meta.textContent =
      percent.toFixed(2) + "% of level " + entry.level + " · total " + entry.totalLevel;

    card.append(top, bar, meta);

    const note = entry.nickname || entry.gamemode;
    if (note) {
      const span = document.createElement("span");
      span.className = "rc-nick";
      span.textContent = note;
      card.appendChild(span);
    }

    ui.roster.list.appendChild(card);
  }
}

function selectCharacter(id) {
  if (!id || id === ui.menu.value) return;

  const entry = state.roster.find((item) => item.id === id);

  ui.menu.value = id;
  state.activeQuest = "";
  state.sessionCharacter = "";
  state.xpSamples = [];
  state.cyclePending = false;
  state.forceFetch = true;
  renderRoster();

  if (state.running) {
    updateDashboard();
  } else {
    setStatus(
      "Picked " + prettyClass(entry ? entry.type : "character") + ". Press Start Dashboard.",
      "ok"
    );
  }
}

/* A short line of the XP percent this session, so a long grind shows on screen. */
function pushXpSample(characterId, level, percent) {
  if (
    state.sessionCharacter !== characterId ||
    state.sessionLevel !== level ||
    state.xpSamples.length === 0
  ) {
    state.sessionCharacter = characterId;
    state.sessionLevel = level;
    state.xpSamples = [];
    state.sessionStartPercent = percent;
  }

  const last = state.xpSamples[state.xpSamples.length - 1];
  if (!last || Math.abs(last.value - percent) > 0.0001) {
    state.xpSamples.push({ value: percent });
    if (state.xpSamples.length > SPARK_SAMPLES) state.xpSamples.shift();
  }

  renderSpark();
}

function renderSpark() {
  const samples = state.xpSamples;
  const lastValue = samples.length ? samples[samples.length - 1].value : state.sessionStartPercent;
  const gain = lastValue - state.sessionStartPercent;

  ui.session.gain.textContent = (gain >= 0 ? "+" : "") + gain.toFixed(2) + "%";

  if (samples.length < 2) {
    // One flat line, so the chart has a shape before the second reading.
    ui.session.line.setAttribute("points", "0,23 240,23");
    return;
  }

  const values = samples.map((sample) => sample.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 240;
  const height = 46;
  const pad = 5;

  const points = samples.map((sample, index) => {
    const x = (index / (samples.length - 1)) * width;
    const y = height - pad - ((sample.value - min) / span) * (height - pad * 2);
    return x.toFixed(1) + "," + y.toFixed(1);
  });

  ui.session.line.setAttribute("points", points.join(" "));
}

/* ---------- actions ---------- */

async function loadCharacters() {
  stopDashboard();

  const name = ui.username.value.trim();
  state.username = name;

  if (!name) {
    setStatus("Enter your Minecraft username first.", "error");
    return;
  }

  // A slow earlier request must not overwrite a newer one.
  const token = ++state.loadToken;

  ui.load.disabled = true;
  setStatus("Loading characters for " + name + "...");

  try {
    const data = await apiGet("/player/" + encodeURIComponent(name) + "/characters");
    if (token !== state.loadToken) return;
    const characters = normalizeCharacters(data);

    if (Object.keys(characters).length === 0) {
      throw new Error("No characters were found.");
    }

    state.characters = characters;
    state.activeQuest = "";
    rememberName(name);

    state.sessionLevel = 0;
    state.sessionCharacter = "";
    state.xpSamples = [];
    state.avatarName = "";
    setAvatar(name);
    ui.profile.name.textContent = name;
    ui.profile.line.textContent = "Press Start Dashboard to load this character.";
    ui.menu.innerHTML = "";

    for (const [id, character] of Object.entries(characters)) {
      const option = document.createElement("option");
      const nickname = character.nickname || "";
      const className = String(character.type || "Unknown");
      const label = [
        nickname,
        className.slice(0, 1) + className.slice(1).toLowerCase(),
        "Level " + (character.level ?? 1)
      ].filter(Boolean).join(" | ");
      option.value = id;
      option.textContent = label;
      ui.menu.appendChild(option);
    }

    state.roster = buildRoster(characters);
    state.cyclePending = false;
    state.cycle = ui.roster.cycle.checked;
    renderRoster();

    ui.menu.disabled = false;
    ui.start.disabled = false;
    setStatus("Loaded " + Object.keys(characters).length + " character(s). Press Start Dashboard.", "ok");
  } catch (error) {
    if (token !== state.loadToken) return;
    state.characters = {};
    state.roster = [];
    state.cycle = false;
    state.cyclePending = false;
    ui.roster.cycle.checked = false;
    renderRoster();
    state.activeQuest = "";
    ui.menu.innerHTML = '<option value="">No characters loaded</option>';
    ui.menu.disabled = true;
    ui.start.disabled = true;
    setStatus("Could not load characters: " + error.message, "error");
  } finally {
    if (token === state.loadToken) ui.load.disabled = false;
  }
}

async function updateDashboard() {
  if (!state.running) return;

  let characterId = ui.menu.value;
  if (!characterId) return;

  const token = ++state.updateToken;
  const nowMs = Date.now();

  // The API is paused after a 429, or this tick is too close to the last fetch.
  if (state.fetchPauseUntil && nowMs < state.fetchPauseUntil) {
    // The countdown shows the real restart time, not a second from now.
    state.nextUpdateAt = state.fetchPauseUntil;
    updateCountdown();
    state.refreshTimer = setTimeout(updateDashboard, REFRESH_SECONDS * 1000);
    return;
  }

  if (state.lastFetchAt) {
    const minGap = state.forceFetch && nowMs - state.lastFetchAt >= PICK_GAP_MS
      ? PICK_GAP_MS
      : FETCH_GAP_MS;

    if (nowMs - state.lastFetchAt < minGap) {
      state.nextUpdateAt = state.lastFetchAt + minGap;
      updateCountdown();
      state.refreshTimer = setTimeout(updateDashboard, REFRESH_SECONDS * 1000);
      return;
    }
  }

  state.forceFetch = false;

  // "Go through them all": each new reading comes from the next character.
  if (state.cycle && state.cyclePending) {
    const nextId = nextCharacterId(characterId);
    if (nextId && nextId !== characterId) {
      characterId = nextId;
      ui.menu.value = nextId;
      state.activeQuest = "";
      state.sessionCharacter = "";
    }
  }
  state.cyclePending = false;

  // The quest ring needs the full quest list, so wait for it once.
  await loadQuestIndex();

  state.lastFetchAt = nowMs;

  try {
    const details = await apiGet(
      "/player/" + encodeURIComponent(state.username) +
      "/characters/" + encodeURIComponent(characterId)
    );
    if (token !== state.updateToken || !state.running) return;

    const level = Number(details.level) || 1;
    const nickname = details.nickname || "";
    const className = String(details.type || "Unknown");
    const totalLevel = details.totalLevel ?? "—";

    // "xp" is the XP earned inside the current level. Work out the exact
    // percentage and the XP left from that, because "xpPercent" is a whole number.
    const rawXp = Number(details.xp);
    const hasXp = Number.isFinite(rawXp) && rawXp >= 0;
    const apiPercent = Math.max(0, Math.min(100, Number(details.xpPercent) || 0));
    const xpInto = hasXp ? Math.floor(rawXp) : 0;
    const xpNeeded = xpForLevel(level);

    let xpPercent = apiPercent;
    if (xpNeeded) {
      xpPercent = hasXp
        ? Math.max(0, Math.min(100, (xpInto / xpNeeded) * 100))
        : apiPercent;
    } else {
      xpPercent = 100;
    }

    const xpRemaining = xpNeeded && hasXp ? Math.max(0, xpNeeded - xpInto) : 0;

    const completed = getCompletedQuests(details);
    const chosen = state.questOverride ? questByName(state.questOverride) : null;
    const nextQuest = chosen || pickNextQuest(level, completed);

    await loadCaves();
    loadScrolls();
    const mob = getBestMob(level);
    const mobsNeeded = Math.ceil(xpRemaining / Math.max(mob.xp, 1));
    state.currentMob = mob;
    state.currentLevel = level;
    const scroll = nearestScroll(mob.coords[0], mob.coords[1]);

    ui.cards.username.textContent = state.username;
    ui.cards.className.textContent = className.slice(0, 1) + className.slice(1).toLowerCase();
    ui.cards.level.textContent = level;
    ui.cards.total.textContent = totalLevel;

    // Keep the character menu in step with the live level.
    const selected = ui.menu.options[ui.menu.selectedIndex];
    if (selected) {
      selected.textContent = [
        nickname,
        className.slice(0, 1) + className.slice(1).toLowerCase(),
        "Level " + level
      ].filter(Boolean).join(" | ");
    }

    ui.cards.xpPercent.textContent = xpPercent.toFixed(2) + "%";
    ui.cards.xpBar.style.width = xpPercent.toFixed(1) + "%";
    ui.cards.xpNow.textContent = xpNeeded
      ? numberFormat.format(xpInto) + " / " + numberFormat.format(xpNeeded)
      : numberFormat.format(xpInto);
    ui.cards.xpRemaining.textContent = xpNeeded ? numberFormat.format(xpRemaining) : "—";

    ui.cards.mobName.textContent = mob.mob;
    ui.cards.mobRange.textContent = mob.level;
    ui.cards.mobLocation.textContent = mob.where;
    ui.cards.mobCave.textContent = mob.cave;
    ui.cards.mobCoords.textContent = "X " + mob.coords[0] + ", Z " + mob.coords[1];
    renderScrollRow(mob);
    ui.cards.mobXp.textContent = numberFormat.format(mob.xp);
    ui.cards.mobsNeeded.textContent = mobsNeeded > 0 ? numberFormat.format(mobsNeeded) : "—";

    updateRosterEntry(characterId, details);
    renderRoster();

    showQuestSummary(nextQuest);
    renderProfile(details, completed);
    renderStats(details);
    renderSkills(details);
    renderDungeons(details);
    renderProfessions(details);
    renderQuestProgress(completed);
    pushXpSample(characterId, level, xpPercent);
    showNextSteps(nextQuest, mob, mobsNeeded, {
      level,
      into: xpInto,
      needed: xpNeeded,
      remaining: xpRemaining,
      percent: xpPercent
    }, scroll);
    syncQuestInput();
    ui.quest.done.textContent = completed.size;

    loadQuestDetails(nextQuest.name);

    const now = new Date();
    ui.cards.lastUpdated.textContent = timeInZone(now);

    // The next real request comes after the gap, so show that time.
    state.nextUpdateAt = Math.max(
      Date.now() + REFRESH_SECONDS * 1000,
      state.lastFetchAt + FETCH_GAP_MS
    );

    const questSource = state.questIndex ? "" : " (quest list fallback: " + state.questIndexError + ")";
    const index = state.roster.findIndex((item) => item.id === characterId);
    const position = index >= 0 && state.roster.length > 1
      ? " (" + (index + 1) + " of " + state.roster.length + ")"
      : "";
    setStatus(
      (nickname ? "Live data loaded for " + nickname : "Live data loaded") + position + questSource,
      "ok"
    );
  } catch (error) {
    if (token !== state.updateToken) return;

    if (error.status === 429 || /429|too many requests/i.test(error.message)) {
      state.fetchPauseUntil = Date.now() + SLOW_DOWN_MS;
      state.nextUpdateAt = state.fetchPauseUntil;
      setStatus(
        "The Wynncraft API asked the page to slow down. It tries again in about a minute.",
        "error"
      );
    } else {
      setStatus("Dashboard update failed: " + error.message, "error");
      state.nextUpdateAt = Date.now() + REFRESH_SECONDS * 1000;
    }
  }

  if (state.cycle) state.cyclePending = true;

  updateCountdown();

  if (state.running) {
    state.refreshTimer = setTimeout(updateDashboard, REFRESH_SECONDS * 1000);
  }
}

function updateCountdown() {
  if (!state.running) {
    ui.cards.nextUpdate.textContent = "—";
    return;
  }
  const seconds = Math.max(0, Math.round((state.nextUpdateAt - Date.now()) / 1000));
  ui.cards.nextUpdate.textContent = timeInZone(new Date(state.nextUpdateAt)) + " (in " + seconds + "s)";
}

function startDashboard() {
  if (!state.username) {
    setStatus("Load characters first.", "error");
    return;
  }
  if (!ui.menu.value) {
    setStatus("Select a character first.", "error");
    return;
  }
  if (state.running) return;

  state.running = true;
  ui.start.disabled = true;
  ui.stop.disabled = false;
  ui.cards.runState.textContent = "Running";

  // Start the scroll list early: the first read of the wiki is the slow one.
  loadScrolls();

  state.tickTimer = setInterval(updateCountdown, 1000);
  updateDashboard();
}

function stopDashboard() {
  state.running = false;

  if (state.refreshTimer) {
    clearTimeout(state.refreshTimer);
    state.refreshTimer = null;
  }
  if (state.tickTimer) {
    clearInterval(state.tickTimer);
    state.tickTimer = null;
  }

  ui.cards.runState.textContent = "Stopped";
  ui.cards.nextUpdate.textContent = "—";

  if (ui.menu.value && state.username) {
    ui.start.disabled = false;
    ui.stop.disabled = true;
  }
}

/* ---------- wiring ---------- */

ui.load.addEventListener("click", loadCharacters);
ui.start.addEventListener("click", startDashboard);
ui.stop.addEventListener("click", stopDashboard);

ui.username.addEventListener("keydown", (event) => {
  if (event.key === "Enter") loadCharacters();
});

ui.menu.addEventListener("change", () => {
  state.sessionCharacter = "";
  state.xpSamples = [];
  state.cyclePending = false;
  state.forceFetch = true;
  renderRoster();

  if (state.running) {
    if (state.refreshTimer) clearTimeout(state.refreshTimer);
    updateDashboard();
  }
});

ui.roster.list.addEventListener("click", (event) => {
  const card = event.target.closest(".roster-card");
  if (!card) return;
  selectCharacter(card.dataset.id || "");
});

ui.roster.cycle.addEventListener("change", () => {
  state.cycle = ui.roster.cycle.checked;
  state.cyclePending = false;

  if (state.cycle && state.running) {
    if (state.refreshTimer) clearTimeout(state.refreshTimer);
    updateDashboard();
  }
});

ui.quest.input.addEventListener("focus", () => {
  ui.quest.input.select();
  openQuestList();
});

ui.quest.input.addEventListener("input", openQuestList);

ui.quest.input.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (ui.quest.list.hidden) openQuestList();
    else highlightQuestItem(state.questHighlight + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    highlightQuestItem(state.questHighlight - 1);
  } else if (event.key === "Enter") {
    event.preventDefault();
    const item = ui.quest.list.children[state.questHighlight];
    if (!ui.quest.list.hidden && item && item.classList.contains("combo-item")) {
      chooseQuest(item.dataset.value || "");
    }
  } else if (event.key === "Escape") {
    closeQuestList();
    ui.quest.input.value = questLabel();
    ui.quest.input.blur();
  }
});

ui.quest.input.addEventListener("blur", () => {
  setTimeout(() => {
    closeQuestList();
    ui.quest.input.value = questLabel();
  }, 120);
});

ui.quest.list.addEventListener("mousedown", (event) => {
  const item = event.target.closest(".combo-item");
  if (!item) return;
  event.preventDefault();
  chooseQuest(item.dataset.value || "");
});

window.addEventListener("beforeunload", () => {
  if (state.refreshTimer) clearTimeout(state.refreshTimer);
  if (state.tickTimer) clearInterval(state.tickTimer);
});

ui.cards.timeZone.textContent = TIME_ZONE_LABEL;
ui.cards.refreshRate.textContent = "Clock 1 s · data 15 s";

updateCountdown();

/* Anyone can use the page: no name is built in. A saved name loads by itself. */
const lastName = savedName();

if (lastName) {
  ui.username.value = lastName;
  loadCharacters();
} else {
  ui.username.focus();
  setStatus("Type your Minecraft name, then press Load Characters.");
}
loadQuestIndex();
