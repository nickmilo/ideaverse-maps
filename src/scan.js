/* Maps of the Ideaverse: the scan. Reads every note, measures its links, and gives it an Idea Emergence level (1-5).
   A port of the standalone map's scanner.py: same rules, same numbers. It never writes to notes.

   The vault comes in through a small adapter, so the same code runs inside Obsidian and in tests:
     files:   [{path, ctime, read: () => Promise<string>}]   every .md file (and .txt files inside the archive folder)
     resolve: (linkText, sourcePath) => path | null   where a [[link]] points */

const LINK = /\[\[([^\]|#^]+)/g;
const FENCE = /```[\s\S]*?```/g;
const WORD = /[\p{L}\p{N}_]+/gu;
const KEYS = /^([\p{L}_][\p{L}\p{N}_-]*):/gmu;   // property names in any language (création, Sammlung)

/** Everything the scan needs from one note's text, so a note's text is read only when it changes (see adapter.cache). */
export const EXTRACT_VERSION = 8;
function extractNote(t){
  const [fm, body0] = splitFm(t), body = body0.replace(FENCE, ""), lines = nonEmptyLines(body);
  const keys = []; KEYS.lastIndex = 0; let km; while ((km = KEYS.exec(fm))) if (!keys.includes(km[1])) keys.push(km[1]);
  // every property's links, by property name; which names mean up, related and collections is decided at scan time (Settings → Property names)
  const PL = {}; for (const key of keys) { const l = links(fmField(fm, key)); if (l.length) PL[key] = l; }
  const props = {};
  for (const [key, short] of [["year", "y"], ["yearXP", "yx"], ["imdbRating", "im"], ["open_rate", "or"]]) {
    const v = fmScalar(fm, key).replace(/%+$/, ""); const f = v === "" ? NaN : Number(v); if (isFinite(f)) props[short] = Math.round(f * 100) / 100; }
  { const m = /^\s*(-?\d{1,4})\b/.exec(fmScalar(fm, "lifespan")); if (m) props.born = parseInt(m[1], 10); }
  props.w = words(body); props.kb = kb(t); props.sf = senseFeatures(fm, body0, lines);
  const num = {}; for (const key of keys) { const v = fmScalar(fm, key).replace(/%+$/, ""); if (v !== "" && /^-?[\d.,]+$/.test(v)) { const f = Number(v.replace(/,/g, "")); if (isFinite(f)) num[key] = Math.round(f*100)/100; } }   // every number-valued property, for the By → More… axes
  const dates = dateFields(fm);
  return { num, dates, B: links(body), PL, tags: tagsOf(fm, body), lines: lines.length, linkLines: lines.filter(l => l.includes("[[")).length, props }; }
/** A note's tags, in the order written: the tags property first (a list, [a, b], or a, b), then #tags in the text. Without the #; case kept from first use. */
const TAGRX = /(^|[\s(])#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu;
function tagsOf(fm, body){ const out = [], seen = new Set(), add = t => { t = String(t).trim().replace(/^#/, "").replace(/^["']|["']$/g, "").replace(/\/+$/, ""); if (!t || /^\d+$/.test(t)) return; const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(t); } };
  for (const key of ["tags", "tag", "Tags", "Tag"]) { const raw = fmField(fm, key); if (!raw.trim()) continue;
    const v = raw.trim(); if (v.startsWith("[")) v.replace(/^\[|\]$/g, "").split(",").forEach(add); else if (/^\s*-/m.test(raw)) raw.split("\n").forEach(l => { const m = /^\s*-\s*(.+)$/.exec(l); if (m) add(m[1]); }); else v.split(/[,\s]+/).forEach(add); }
  TAGRX.lastIndex = 0; let m; while ((m = TAGRX.exec(body))) add(m[2]);
  return out; }
function extractArchive(t, isMd){
  const [fm, b0] = isMd ? splitFm(t) : ["", t], b = b0.replace(FENCE, ""), ls = nonEmptyLines(b);
  return { B: links(b), dates: dateFields(fm), w: words(b), kb: kb(t), sf: senseFeatures(fm, b0, ls), density: ls.length ? r3(ls.filter(l => l.includes("[[")).length / ls.length) : 0 }; }

export const DEFAULTS = {
  exclude: [],            // folders left off the map entirely
  archive: "",            // an archive folder: on the map as its own layer; its links never lift notes outside it
  packs: "",              // a folder on the map but off by default, never scored against the rest
  privateFolders: [],     // only big maps (Level 3+) from these folders appear
  homeNotes: [],          // always Level 5
  axisProps: ["year"],
  dateProps: ["created", "createdAt", "created_at", "created on", "date created", "dateCreated", "creation date", "creation_date", "date"],  // the property that says when a note was made; the first one a note has wins (any capitalization)    // number properties offered under By → More… (as well as the built-in axes)
  mapFolders: [],         // every note in these folders counts as a map
  mainFolders: [],        // the folders the maps group notes by, in this order; a folder deeper in becomes a group of its own (empty: the top folders)
  mapCollections: ["Maps", "Views"],   // notes listed in these collections count as maps
  upProps: ["up"], relatedProps: ["related"], collectionProps: ["collections"], rankProps: ["rank"],   // property names (any capitalization); a note may use any of a list
  mdLinks: false,         // also count markdown links to notes ([text](Note.md)); off by default
  folderColors: [],       // "folder: #hex" lines: your own color for a top folder, or a main folder deeper in, on the folder-colored maps
  colorBy: "folder",      // "graph": notes on those maps take graph view's color group colors instead, their folder's when no group matches
  fileDates: true,        // a note with no created date and no date in its name is dated by when its file was made
  l5Top: 0,               // the N highest-scoring notes become Level 5; 0 = scale with the vault
  l4MapLinks: 3, l3MinOut: 10, l3Density: 0.5, promoteL4: 6.5, promoteL3: 5.5, navJaccard: 0.7,
  weights: { body_in: 1.0, body_out: 0.6, up_in: 0.3, both: 0.8, coll_in: 0.0 },
};

/** Folder colors from "folder: color" lines: the folder's whole path in lower case → #rrggbb. A # is optional, #abc works, and a line that isn't a color is skipped. */
export const folderColorMap = l => { const m = new Map();
  for (const v of Array.isArray(l) ? l : []) { const s = String(v), at = s.lastIndexOf(":"); if (at < 0) continue;
    const f = s.slice(0, at).trim().replace(/^\/+|\/+$/g, "").trim().toLowerCase(), c = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.slice(at + 1).trim());
    if (f && c) m.set(f, "#" + (c[1].length === 3 ? c[1].replace(/./g, x => x + x) : c[1]).toLowerCase()); }
  return m; };
export const ACE = ["+","Atlas","Calendar","Efforts","x"];   // x sits at the far right
/** The folder groups notes fall in: Settings → Main folders first, in their order, then the other top folders (ACE order first, any others A–Z). */
export const folderOrder = (nodes, main) => { const seen = new Set(nodes.filter(d => !d.archive && d.ace && d.ace !== "(root)").map(d => d.ace)), mine = (main || []).filter(a => seen.has(a));
  return [...mine, ...ACE.filter(a => seen.has(a) && !mine.includes(a)), ...[...seen].filter(a => !ACE.includes(a) && !mine.includes(a)).sort((a,b) => a.localeCompare(b))]; };
export const ROOT_HUE = "#545f68";   // notes at the vault's top level
/** Each folder group's color (fold: folderOrder's list; lines: Settings → Folder colors). A folder you gave a color takes it, ACE folders included;
    any other (PARA, Johnny Decimal, your own) takes the next color no folder here is using yet, in folder order, instead of gray.
    The list stays apart from the ACE colors, the level gradients and the two grays, also under color-blind vision, and reads at 3:1 on black and on white. */
export const folderHues = (fold, lines) => { const H = {"+":"#d99a2b", "Atlas":"#3f7fd0", "Calendar":"#2f9f78", "Efforts":"#d0503f", "x":"#8b8b95"}, own = folderColorMap(lines);
  for (const a of fold) { const c = own.get(a.toLowerCase()); if (c) H[a] = c; }
  const PAL = ["#af2b25","#ae459a","#8688fe","#c97f14","#7e40ac","#ba80bf","#578156","#bf59b3"], used = new Set(fold.map(a => H[a]).filter(Boolean)), free0 = PAL.filter(c => !used.has(c)), free = free0.length ? free0 : PAL;
  fold.filter(a => !H[a]).forEach((a, j) => H[a] = free[j % free.length]);
  return H; };
/** What Color notes by will use, for Settings: rows of {label, hex}. groups: graph view's groups (graphGroups; null when coloring by folder);
    folders: the colors of the notes no group matches (all notes, by folder), as the maps' legends list them. */
export const colorPreview = (nodes, main, lines, gg) => { const fold = folderOrder(nodes, main), H = folderHues(fold, lines);
  const left = new Set(nodes.filter(d => d.archive || !gg || gg.match(d.path, d.tags) < 0).map(d => d.archive ? "\u0000arch" : d.ace));
  return { groups: gg ? gg.groups : [], folders: [...fold, "(root)", "\u0000arch"].filter(a => left.has(a)).map(a => a === "(root)" ? { label: "Vault root", hex: ROOT_HUE } : a === "\u0000arch" ? { label: "Archive", hex: "#8b8b95" } : { label: a, hex: H[a] }) }; };

/** Obsidian graph view's color groups (graph.json), read the way graph view reads them: the first group a note matches colors it.
    Queries of tag:#x (the tag and its nested tags) and path:x (a piece of the path), alone or joined by OR, both any case;
    a group with any other search syntax is left out rather than guessed at, and its search listed in skipped. → { groups: [{label, hex}], skipped: [query], match(path, tags) → group index or -1 } */
export const graphGroups = json => {
  const groups = [], terms = [], skipped = [];
  for (const cg of json && Array.isArray(json.colorGroups) ? json.colorGroups : []) {
    const q = String(cg && cg.query || "").trim(), rgb = cg && cg.color && cg.color.rgb;
    if (!q || typeof rgb !== "number") continue;
    // term, OR, term …: a quoted value may hold anything, a bare one no quotes, brackets or leading / (a regex)
    const ts = [], rx = /(tag|path):(?:"([^"]*)"|(?!\/)([^\s"()[\]]+))(?:\s+OR\s+(?=\S)|$)/iy; let t; while (rx.lastIndex < q.length && (t = rx.exec(q))) ts.push(t);
    if (!t) { skipped.push(q); continue; }
    const parts = ts.map(t => { const kind = t[1].toLowerCase(), raw = t[2] ?? t[3]; return { kind, raw, v: (kind === "tag" ? raw.replace(/^#/, "") : raw).toLowerCase() }; });
    if (parts.some(p => !p.v)) { skipped.push(q); continue; }
    groups.push({ label: parts.map(p => p.kind === "tag" ? "#" + p.raw.replace(/^#/, "") : p.raw).join(" or "), hex: "#" + (rgb & 0xffffff).toString(16).padStart(6, "0") });
    terms.push(parts); }
  const match = (path, tags) => { const p = String(path || "").toLowerCase(), tl = (Array.isArray(tags) ? tags : []).map(t => String(t).replace(/^#/, "").toLowerCase());
    return terms.findIndex(parts => parts.some(x => x.kind === "tag" ? tl.some(t => t === x.v || t.startsWith(x.v + "/")) : p.includes(x.v))); };
  return { groups, skipped, match }; };

/** The main folder deeper in that holds a folder path (or is it), the deepest if several do; else its top folder. */
export function groupOf(dir, groups) {
  let g = dir.split("/")[0]; for (const f of groups || []) if (f.length > g.length && (dir === f || dir.startsWith(f + "/"))) g = f;
  return g;
}
/** The folder group a note belongs to (ace; "(root)" at the vault's top level) and the group's subfolder it sits in (sub, or the group itself). */
export function folderGroup(path, main) {
  if (!path.includes("/")) return { ace: "(root)", sub: path };
  const dir = path.slice(0, path.lastIndexOf("/")), g = groupOf(dir, main);
  return { ace: g, sub: dir === g ? g : g + "/" + dir.slice(g.length + 1).split("/")[0] };
}
/** Filter → Folders' saved choices, carried over to the folder groups there are now (fold), so listing or unlisting a main folder never
    shows or hides a note by itself. list: the ticked groups (null: all); seen: the groups there were when they were saved (null: the top
    folders); off: the subfolders switched off; dirs: every folder with notes right in it. When the groups changed, each folder that
    showed still shows: its group is ticked, and what didn't show there is switched off. */
export function foldCarry(fold, list, seen, off, dirs) {
  if (seen ? seen.length === fold.length && fold.every(f => seen.includes(f)) : !fold.some(f => f.includes("/")))
    return { folders: list ? fold.filter(f => list.includes(f)) : [...fold], off: [...off] };
  const hid = new Set(off), all = !list || (seen && seen.every(f => list.includes(f)));   // with every group ticked, a new one is too
  const shows = new Map(dirs.map(d => { const g = groupOf(d, seen); let on = !hid.has(d + "/.") && (!list || list.includes(g) || (all && !seen.includes(g)));
    for (let q = d; on && q !== g; q = q.slice(0, q.lastIndexOf("/"))) if (hid.has(q)) on = false;
    return [d, on]; }));
  const out = [], folders = fold.filter(g => { const mine = dirs.filter(d => groupOf(d, fold) === g);
    if (!mine.some(d => shows.get(d))) { out.push(...off.filter(k => k !== g && groupOf(k, fold) === g)); return false; }
    const walk = p => { const here = mine.filter(d => d === p || d.startsWith(p + "/"));
      if (!here.some(d => shows.get(d))) { out.push(p); return; }
      if (shows.get(p) === false && here.includes(p)) out.push(p + "/.");
      for (const k of new Set(here.filter(d => d !== p).map(d => p + "/" + d.slice(p.length + 1).split("/")[0]))) walk(k); };
    walk(g); return true; });
  return { folders, off: out };
}
const under = (rel, prefixes) => prefixes.some(p => p && (rel === p || rel.startsWith(p + "/")));
const base = p => p.slice(p.lastIndexOf("/") + 1);
const stem = p => { const b = base(p), d = b.lastIndexOf("."); return d > 0 ? b.slice(0, d) : b; };
const dirname = p => p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function splitFm(text) {
  if (text.startsWith("---")) { const e = text.indexOf("\n---", 3); if (e > 0) return [text.slice(3, e), text.slice(e + 4)]; }
  return ["", text];
}
function fmField(fm, key) {
  const m = new RegExp("^" + esc(key) + ":([\\s\\S]*?)(?=^[\\p{L}_][\\p{L}\\p{N}_-]*:|(?![\\s\\S]))", "mu").exec(fm);
  return m ? m[1] : "";
}
/** Every property whose value looks like it holds a date (a four-digit year), keyed in lower case, so the date property can be chosen in Settings without reading notes again. */
function dateFields(fm) { const d = {}, re = /^([^\s:#-][^:\n]*?)\s*:[ \t]*(\S.*)$/gm; let m; while ((m = re.exec(fm))) { const k = m[1].trim().replace(/^["']|["']$/g, "").toLowerCase(), v = m[2].trim().replace(/^["']+|["']+$/g, ""); if (!(k in d) && v.length < 64 && /\d{4}/.test(v)) d[k] = v; } return d; }
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** A date as YYYY-MM-DD from the shapes people write: 2024-05-01, 2024/5/1, [[2024-05-01]], 2024-05-01T09:30, 20240501…, May 1, 2024, 1 May 2024, 5/1/2024 (day first when the first number is over 12). */
export function parseDay(v) {
  if (v == null) return ""; let t = String(v).trim().replace(/^\[\[|\]\]$/g, "").replace(/\|.*$/, "").replace(/^["']+|["']+$/g, "").trim();
  const ok = (y, m, d) => { y = +y; m = +m; d = +d; if (!(y >= 1000 && y <= 2999 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ""; return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t); if (m) return ok(m[1], m[2], m[3]);
  // a month or a year alone (2024-05, 2024): the first of it
  m = /^(\d{4})-(\d{1,2})$/.exec(t); if (m) return ok(m[1], m[2], 1);
  if (/^\d{4}$/.test(t)) return ok(t, 1, 1);
  if (/^1\d{9}(\d{3})?$/.test(t)) { const d = new Date(+t * (t.length === 10 ? 1000 : 1)); return ok(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }   // seconds or milliseconds since 1970 (some exports)
  m = /^(\d{4})(\d{2})(\d{2})(?:\d{2,6})?$/.exec(t); if (m) return ok(m[1], m[2], m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(t); if (m) return +m[1] > 12 ? ok(m[3], m[2], m[1]) : ok(m[3], m[1], m[2]);
  m = /^([A-Za-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(t); if (m) { const i = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); if (i >= 0) return ok(m[3], i + 1, m[2]); }
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,})\.?,?\s+(\d{4})/.exec(t); if (m) { const i = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); if (i >= 0) return ok(m[3], i + 1, m[1]); }
  return ""; }
/** The note's created date: the first of the date properties (Settings) it has, any capitalization. */
// a setting left at the old default (just "created") gets today's wider default, so createdAt and the like work without touching Settings
// (and a list saved as 0.3's default picks up "date", added in 0.4.5)
const OLD_DEF = "created,createdat,created_at,created on,date created,datecreated,creation date,creation_date";
export const dateKeys = C => !C.dateProps || !C.dateProps.length || (C.dateProps.length === 1 && String(C.dateProps[0]).toLowerCase() === "created") || C.dateProps.map(k => String(k).toLowerCase()).join() === OLD_DEF ? DEFAULTS.dateProps : C.dateProps;
const createdOf = (e, C) => { const d = e.dates || {}; for (const k of dateKeys(C)) { const v = parseDay(d[String(k).toLowerCase()]); if (v) return v; } return e.created ? parseDay(e.created) : ""; };
function fmScalar(fm, key) {
  const m = new RegExp("^" + esc(key) + ":[ \\t]*(.*)$", "m").exec(fm);
  return m ? m[1].trim().replace(/^["']+|["']+$/g, "") : "";
}
// [[wikilinks]], and markdown links to notes ([text](folder/Note.md), often written by tools)
const MDLINK = /\[[^\]\n]*\]\(<?([^()<>\n]+?\.md)>?(?:#[^)\n]*)?\)/gi;
const links = s => { const out = []; LINK.lastIndex = 0; let m; while ((m = LINK.exec(s))) out.push(m[1]);
  if (s.includes(".md")) { MDLINK.lastIndex = 0; while ((m = MDLINK.exec(s))) { if (/^[a-z][a-z0-9+.-]*:/i.test(m[1])) continue; let t = m[1]; try { t = decodeURIComponent(t); } catch (e) { /* keep as written */ } out.push("\u0001" + t.replace(/^\.\//, "")); } }   // marked, so Settings → Markdown links can count them or not without a rescan
  return out; };
const nonEmptyLines = s => s.split(/\r\n|\r|\n/).filter(l => l.trim());
const FIRST_PERSON = /\b(I|I'm|I've|I'd|I'll|me|my|mine|myself)\b/g;
const QUERY = /```(dataview|dataviewjs|base|query)|!\[\[[^\]]+\.base/i;
/** Structure clues for the Sensemaking map: [headings, list lines, checkboxes, first-person words, questions, flags].
    flags: 1 = has a status property, 2 = has a due/deadline property, 4 = runs a query (Dataview/Bases). */
function senseFeatures(fm, rawBody, lines) {
  const h = lines.filter(l => { const t = l.trimStart(); return t.startsWith("#") && !t.startsWith("#["); }).length;
  const li = lines.filter(l => /^\s*([-*+]|\d+[.)])\s/.test(l)).length;
  const cb = lines.filter(l => /^\s*[-*+]\s\[.\]/.test(l)).length;
  const text = lines.join(" ");
  const fp = (text.match(FIRST_PERSON) || []).length, q = (text.match(/\?/g) || []).length;
  const flags = (fmScalar(fm, "status") ? 1 : 0) | (fmScalar(fm, "due") || fmScalar(fm, "deadline") ? 2 : 0) | (QUERY.test(rawBody) ? 4 : 0);
  return [h, li, cb, fp, q, flags];
}
const words = s => { const m = s.match(WORD); return m ? m.length : 0; };
const kb = s => Math.round(new TextEncoder().encode(s).length / 1024 * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;

/** Folder settings (C, changed in place) match the vault's folders whatever their capitals ("x/packs" finds "x/Packs"). */
function canonFolders(C, paths) {
  const real = new Map();
  for (let d of paths) { for (let i = d.lastIndexOf("/"); i > 0; i = d.lastIndexOf("/")) { d = d.slice(0, i); if (real.has(d.toLowerCase())) break; real.set(d.toLowerCase(), d); } }
  const canon = v => v ? real.get(String(v).toLowerCase()) || v : v;
  for (const k of ["exclude", "privateFolders", "mapFolders", "mainFolders"]) C[k] = (C[k] || []).map(canon);
  C.packs = canon(C.packs); C.archive = canon(C.archive);
  C.mainFolders = [...new Set(C.mainFolders)].filter(f => !(C.packs && under(f, [C.packs])));   // the Hidden until picked folder keeps its own switch
}
/** The notes a scan would map and their folder groups, from paths and tags alone ([{path, tags}]), for Settings before a scan with the
    current settings. It can't tell which notes in Big maps only folders are too small to show, so it keeps them. */
export function quickNodes(files, settings) {
  const C = Object.assign({}, DEFAULTS, settings || {}); canonFolders(C, files.map(f => f.path));
  return { main: C.mainFolders, nodes: files.filter(f => under(f.path, [C.archive]) || (f.path.endsWith(".md") && !under(f.path, C.exclude)))
    .map(f => under(f.path, [C.archive]) ? { path: f.path, tags: f.tags, ace: C.archive.split("/")[0], archive: true } : { path: f.path, tags: f.tags, ace: folderGroup(f.path, C.mainFolders).ace }) };
}

export async function scanVault(adapter, settings, onProgress) {
  const C = Object.assign({}, DEFAULTS, settings || {});
  const W = Object.assign({}, DEFAULTS.weights, C.weights || {});
  canonFolders(C, adapter.files.map(f => f.path));
  const PACKS = C.packs || "", ARCHIVE = C.archive || "";
  const isPack = p => !!PACKS && (p === PACKS || p.startsWith(PACKS + "/"));
  const skip = [...C.exclude, ARCHIVE].filter(Boolean);

  const all = adapter.files.slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const notes = all.filter(f => f.path.endsWith(".md") && !under(f.path, skip));
  notes.sort((a, b) => isPack(a.path) - isPack(b.path));   // vault notes win name lookups over pack notes with the same name
  const paths = notes.map(f => f.path), pathSet = new Set(paths);
  const byName = new Map(); for (const p of paths) { const k = stem(p).toLowerCase(); if (!byName.has(k)) byName.set(k, p); }

  // read what changed (in batches, so a big vault doesn't stall the app); unchanged notes come from the cache
  const ex = new Map(); const archFiles = ARCHIVE ? all.filter(f => (f.path.endsWith(".md") || f.path.endsWith(".txt")) && under(f.path, [ARCHIVE]) && !base(f.path).startsWith(".")) : [];
  const archSet = new Set(archFiles.map(f => f.path)), cache = adapter.cache || null;
  const extract = (f, t) => archSet.has(f.path) ? extractArchive(t, f.path.endsWith(".md")) : extractNote(t);
  const toRead = []; for (const f of [...notes, ...archFiles]) { const c = cache && cache.get(f.path, f.mtime, f.size); if (c) ex.set(f.path, c); else toRead.push(f); }
  let done = 0, total = toRead.length;
  for (let i = 0; i < toRead.length; i += 200) {
    const batch = toRead.slice(i, i + 200);
    const got = await Promise.all(batch.map(f => f.read().catch(() => null)));
    batch.forEach((f, j) => { if (got[j] == null) return; const e = extract(f, got[j]); ex.set(f.path, e); if (cache) cache.set(f.path, f.mtime, f.size, e); });
    done += batch.length; if (onProgress) onProgress(done, total);
  }
  if (cache && cache.prune) cache.prune(new Set([...notes, ...archFiles].map(f => f.path)));

  const ctime = new Map(notes.map(f => [f.path, f.ctime || 0]));
  const mtime = new Map(notes.map(f => [f.path, f.mtime || 0]));
  const resolve = (target, from) => { const q = adapter.resolve(target.trim(), from); return q && pathSet.has(q) ? q : null; };
  const S = () => new Map(); const add = (m, k, v) => { let s = m.get(k); if (!s) m.set(k, s = new Set()); s.add(v); };
  const get = (m, k) => m.get(k) || new Set();
  const bodyOut = S(), bodyIn = S(), upOut = S(), upIn = S(), collIn = S(), relOut = S(), upkOut = S(), cross = S(), propOut = S(), propIn = S(), collOut = S();
  const info = new Map(); let unresolved = 0;

  // markdown links come marked from the extract: kept (unmarked) when the setting is on, dropped when it's off
  const mdk = a => !a ? [] : C.mdLinks ? a.map(x => x[0] === "\u0001" ? x.slice(1) : x) : a.filter(x => x[0] !== "\u0001");   // (archive notes have only body links)
  // which properties are up, related, collections and rank: the names in Settings (any capitalization), first match wins for rank
  const nm = (l, d) => (Array.isArray(l) && l.length ? l : d).map(x => String(x).trim().toLowerCase()).filter(Boolean);
  const UPK = nm(C.upProps, ["up"]), RLK = nm(C.relatedProps, ["related"]), CLK = nm(C.collectionProps, ["collections"]), RKK = nm(C.rankProps, ["rank"]), ROLE = new Set([...UPK, ...RLK, ...CLK]);
  const roles = e => { if (!e || !e.PL) return e; const U = [], R_ = [], P = [], Cs = []; for (const k of Object.keys(e.PL)) { const lk = k.toLowerCase(), l = e.PL[k];
      if (UPK.includes(lk)) U.push(...l); if (RLK.includes(lk)) R_.push(...l); if (CLK.includes(lk)) Cs.push(...l); if (!ROLE.has(lk)) P.push(...l); }
    let rank = ""; if (e.num) { const nk = {}; for (const k of Object.keys(e.num)) nk[k.toLowerCase()] = e.num[k]; for (const k of RKK) if (nk[k] != null) { rank = nk[k]; break; } }
    return { ...e, U, R: R_, P, C: Cs, rank }; };
  const mdl = e => e && { ...e, B: mdk(e.B), U: mdk(e.U), R: mdk(e.R), P: mdk(e.P), C: mdk(e.C) };
  for (const p of paths) {
    const e = mdl(roles(ex.get(p))); if (!e) continue;
    const colls = e.C.map(x => base(x.trim()));
    const title = stem(p);
    for (const l of e.B) {
      const q = resolve(l, p);
      if (q && q !== p) { if (isPack(p) !== isPack(q)) { add(cross, p, q + "\u0000" + 0); continue; } add(bodyOut, p, q); add(bodyIn, q, p); }
      else if (!q) unresolved++;
    }
    for (const key of ["up", "related"]) for (const l of (key === "up" ? e.U : e.R)) {
      const q = resolve(l, p);
      if (q && q !== p) { if (isPack(p) !== isPack(q)) { add(cross, p, q + "\u0000" + (key === "related" ? 4 : 1)); continue; }
        add(upOut, p, q); add(upIn, q, p); add(key === "related" ? relOut : upkOut, p, q); }
    }
    for (const l of e.P) { const q = resolve(l, p); if (q && q !== p) { add(propOut, p, q); add(propIn, q, p); } }   // any property's links (topics, source, people…) make both notes linked
    for (const l of e.C) { const q = resolve(l, p); if (q && q !== p && (!isPack(p) || isPack(q))) { add(collIn, q, p); add(collOut, p, q); } }
    const props = Object.assign({}, e.props); { const nm = {}; for (const k of (C.axisProps || [])) if (e.num && e.num[k] != null) nm[k] = e.num[k]; if (Object.keys(nm).length) props.n = nm; }
    const lines = { length: e.lines }, linkLines = e.linkLines;
    let rank = e.rank; rank = rank === "" || !isFinite(Number(rank)) ? null : Number(rank);
    const created = createdOf(e, C);
    let date = created;
    if (!date) { const m = /(\d{4}-\d{2}-\d{2})/.exec(title); date = m ? m[1] : ""; }
    if (!date && C.fileDates && ctime.get(p)) date = new Date(ctime.get(p)).toISOString().slice(0, 10);   // no date in the note: when the file was made
    info.set(p, { title, created, date, rank, collections: colls, tags: e.tags || [], lines: lines.length, props,
      density: lines.length ? r3(linkLines / lines.length) : 0,
      named_map: under(p, C.mapFolders) || /\bMOC\b/.test(title) || colls.some(x => C.mapCollections.some(m => m.toLowerCase() === x.toLowerCase())) });
  }

  // series with a shared nav block: links between siblings still draw, but don't count toward the score
  const nav = new Set(), NK = (a, b) => a + "\u0000" + b;
  for (const [p, outs] of bodyOut) { const sp = new Set([...outs, p]);
    for (const q of outs) { if (!(p < q) || !get(bodyOut, q).has(p) || dirname(p) !== dirname(q)) continue;
      const sq = new Set([...get(bodyOut, q), q]); let inter = 0; for (const x of sp) if (sq.has(x)) inter++;
      if (inter / (sp.size + sq.size - inter) >= C.navJaccard) { nav.add(NK(p, q)); nav.add(NK(q, p)); } } }
  // links in and out count every link (0.8.6): in the text, in up and related, and in any other property; a note that links
  // another both ways (text and up, say) counts once. Collections keep their own weight. A series' shared nav block still doesn't count.
  const allIn = p => new Set([...get(bodyIn, p), ...get(upIn, p), ...get(propIn, p)]), allOut = p => new Set([...get(bodyOut, p), ...get(upOut, p), ...get(propOut, p)]);
  const effIn = new Map(), effOut = new Map(), series = new Map();
  for (const p of paths) { effIn.set(p, [...allIn(p)].filter(q => !nav.has(NK(q, p))).length); effOut.set(p, [...allOut(p)].filter(q => !nav.has(NK(p, q))).length); }
  for (const k of nav) { const a = k.split("\u0000")[0]; series.set(a, (series.get(a) || 0) + 1); }

  // links in any property make a note linked; only up and related lift its score
  const anyLink = p => get(bodyIn, p).size || get(bodyOut, p).size || get(upIn, p).size || get(upOut, p).size || get(propIn, p).size || get(propOut, p).size || get(collIn, p).size || get(collOut, p).size;
  const score = p => { const bi = Math.log1p(effIn.get(p)), bo = Math.log1p(effOut.get(p));
    return W.body_in * bi + W.body_out * bo + W.up_in * Math.log1p(get(upIn, p).size) + W.both * Math.sqrt(bi * bo) + W.coll_in * Math.log1p(get(collIn, p).size); };
  for (const [p, i] of info) i.score = r3(score(p));

  const isMap = p => { const i = info.get(p); return i.named_map || (get(bodyOut, p).size >= C.l3MinOut && i.density >= C.l3Density); };
  const homes = new Set(C.homeNotes.map(h => byName.get(String(h).trim().toLowerCase())).filter(Boolean));
  const vaultCount = [...info.keys()].filter(p => !isPack(p)).length;
  const L5 = C.l5Top > 0 ? C.l5Top : Math.max(3, Math.min(25, Math.round(Math.sqrt(vaultCount) / 4)));
  const ranked = [...info.keys()].sort((a, b) => info.get(b).score - info.get(a).score);
  const top = new Set(ranked.filter(q => !isPack(q)).slice(0, L5));
  for (const [p, i] of info) {
    let ml = 0; for (const q of get(bodyOut, p)) if (info.has(q) && isMap(q)) ml++;
    i.is_map = isMap(p); i.maps_linked = ml;
    const linked = anyLink(p);
    const lvl = homes.has(p) || top.has(p) ? 5 : i.is_map && ml >= C.l4MapLinks ? 4 : i.score >= C.promoteL4 ? 4 : i.is_map || i.score >= C.promoteL3 ? 3 : linked ? 2 : 1;
    i.level = lvl;
    i.why = homes.has(p) ? "home note" : top.has(p) ? "top score" : lvl === 4 ? (i.is_map && ml >= C.l4MapLinks ? "map linking maps" : "highly linked")
      : lvl === 3 ? (i.is_map ? "higher-order note" : "highly linked") : lvl === 2 ? "linked" : "no links";
  }
  const dropped = [...info.keys()].filter(p => under(p, C.privateFolders) && info.get(p).level < 3);
  for (const p of dropped) info.delete(p);

  const keep = [...info.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const idx = new Map(keep.map((p, j) => [p, j])), keepSet = new Set(keep);
  const sorted = s => [...s].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const edges = [];
  for (const p of keep) {
    const bo = get(bodyOut, p), uo = get(upOut, p);
    for (const q of sorted(bo)) if (idx.has(q)) edges.push([idx.get(p), idx.get(q), get(upkOut, p).has(q) ? 1 : get(relOut, p).has(q) ? 4 : nav.has(NK(p, q)) ? 2 : 0]);
    for (const q of sorted(uo)) if (!bo.has(q) && idx.has(q)) edges.push([idx.get(p), idx.get(q), get(upkOut, p).has(q) ? 1 : 4]);
    for (const qk of sorted(get(cross, p))) { const [q, kk] = qk.split("\u0000"); if (idx.has(q)) edges.push([idx.get(p), idx.get(q), +kk]); }
    for (const q of sorted(get(propOut, p))) if (!bo.has(q) && !uo.has(q) && idx.has(q)) edges.push([idx.get(p), idx.get(q), 5]);
  }
  const cnt = s => { let c = 0; for (const x of s) if (keepSet.has(x)) c++; return c; };
  const nodes = keep.map(p => { const i = info.get(p), fg = folderGroup(p, C.mainFolders);
    return { id: idx.get(p), path: p, mt: mtime.get(p) || 0, title: i.title, ace: fg.ace, sub: fg.sub,
      created: i.created, date: i.date, rank: i.rank, collections: i.collections, tags: i.tags && i.tags.length ? i.tags : undefined, p: i.props,
      body_in: cnt(allIn(p)), body_out: cnt(allOut(p)), up_in: cnt(get(upIn, p)), coll_in: cnt(get(collIn, p)),
      series: series.get(p) || 0, density: i.density, is_map: i.is_map, maps_linked: i.maps_linked, score: i.score, level: i.level, why: i.why,
      s: [effIn.get(p), effOut.get(p), get(upIn, p).size, get(collIn, p).size], home: homes.has(p),
      lk: !!anyLink(p) }; });

  // the archive: its own layer, scored on its own links
  if (archFiles.length) {
    const arch = archFiles.map(f => f.path).filter(p => ex.has(p));
    const aName = new Map(); for (const p of arch) { const k = stem(p).toLowerCase(); if (!aName.has(k)) aName.set(k, p); }
    const aSet = new Set(arch);
    const aResolve = target => { let t = base(target.trim()).toLowerCase(); if (t.endsWith(".md")) t = t.slice(0, -3); const v = byName.get(t); return aName.get(t) || (v && idx.has(v) ? v : null); };
    const aDate = (name, fm) => {
      let m = /((?:19|20)\d{2})-(\d{2})-(\d{2})/.exec(name); if (m) return m[0];
      m = /^((?:19|20)\d{2})(\d{2})(\d{2})\d{4}/.exec(name); if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return `${m[1]}-${m[2]}-${m[3]}`;
      const c = fm; if (/^\d{4}-\d{2}-\d{2}$/.test(c) && c < "2021") return c;
      m = /((?:19|20)\d{2})-(\d{2})\b/.exec(name); if (m && +m[2] >= 1 && +m[2] <= 12) return m[0] + "-15";
      m = /^((?:19|20)\d{2})\b/.exec(name); return m ? m[1] + "-07-01" : ""; };
    const aOut = S(), aIn = S(), aInfo = new Map();
    for (const p of arch) { const e = mdl(ex.get(p)), name = stem(p);
      for (const l of e.B) { const q = aResolve(l); if (q && q !== p) { add(aOut, p, q); if (aSet.has(q)) add(aIn, q, p); } }
      aInfo.set(p, { title: name, date: aDate(name, createdOf(e, C)), w: e.w, kb: e.kb, sf: e.sf, density: e.density, named_map: /\bMOC\b|\bIndex\b/.test(name) }); }
    const aIdx = new Map(); arch.forEach((p, j) => aIdx.set(p, nodes.length + j));
    const aIsMap = p => { const i = aInfo.get(p); return i.named_map || (get(aOut, p).size >= C.l3MinOut && i.density >= C.l3Density); };
    for (const p of arch) { const i = aInfo.get(p), j = aIdx.get(p), bi = Math.log1p(get(aIn, p).size), bo = Math.log1p(get(aOut, p).size);
      const sc = r3(W.body_in * bi + W.body_out * bo + W.both * Math.sqrt(bi * bo)), mp = aIsMap(p);
      let ml = 0; for (const q of get(aOut, p)) if (aInfo.has(q) && aIsMap(q)) ml++;
      const lvl = (mp && ml >= C.l4MapLinks) || sc >= C.promoteL4 ? 4 : mp || sc >= C.promoteL3 ? 3 : get(aIn, p).size || get(aOut, p).size ? 2 : 1;
      const why = lvl === 4 ? (mp && ml >= C.l4MapLinks ? "map linking maps" : "highly linked") : lvl === 3 ? (mp ? "higher-order note" : "highly linked") : lvl === 2 ? "linked" : "no links";
      nodes.push({ id: j, path: p, title: i.title, ace: ARCHIVE.split("/")[0], sub: ARCHIVE, created: "", date: i.date, rank: null, collections: [], p: { w: i.w, kb: i.kb, sf: i.sf },
        body_in: get(aIn, p).size, body_out: get(aOut, p).size, up_in: 0, coll_in: 0, series: 0, density: i.density, is_map: mp, maps_linked: ml,
        score: sc, level: lvl, why, archive: true, s: [get(aIn, p).size, get(aOut, p).size, 0, 0], home: false, lk: !!(get(aIn, p).size || get(aOut, p).size) });
      for (const q of sorted(get(aOut, p))) { const k = aIdx.has(q) ? aIdx.get(q) : idx.get(q); if (k != null) edges.push([j, k, 3]); } }
  }

  return { generated: new Date().toISOString().slice(0, 19), vault: adapter.vaultName || "Vault",
    settings: { axis_props: C.axisProps || [], date_props: C.dateProps || ["created"], exclude: C.exclude, moc_only: C.privateFolders, home_notes: C.homeNotes, l5_top: L5, l4_map_links: C.l4MapLinks, l3_min_out: C.l3MinOut,
      l3_density: C.l3Density, promote_l4: C.promoteL4, promote_l3: C.promoteL3, nav_jaccard: C.navJaccard, weights: W, map_folders: C.mapFolders, main_folders: C.mainFolders,
      map_collections: C.mapCollections, packs: PACKS, archive: ARCHIVE },
    nodes, edges, unresolved, dropped: dropped.length };
}
