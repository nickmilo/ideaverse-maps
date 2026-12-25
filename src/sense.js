/* Sensemakers: where each note lands on the 2×2, and the settings that decide it (Settings → Sensemakers). No Obsidian in here, so tests can run it.
   Left → right: Reflection → Expression. Bottom → top: Bottom-up → Top-down. A note's place is worked out in four steps:
   1. what kind of note it is: your leanings (a #tag or folder, and how far it leans each way), or else LYT's folders, collections and maps
   2. how it's written: headings, lists, links, checkboxes, dates, first person… The structure clues count against your vault's usual note
   3. a pull toward the notes it's linked with, so a note with few clues of its own still finds a place
   4. even spacing: how far out it sits is partly its rank among your notes, so crowded spots open up (the side it's on never changes) */
import { hasTag, isTag } from "./scan.js";

export const LEAN_MAX = 10;            // a leaning runs −10…10 each way
const LEAN_UNIT = .12;                 // what one step of a leaning adds, on the clues' own scale
export const SENSE_DEFAULTS = { senseWriting: 1, sensePull: .3, senseSpread: .6 };

const num = (v, def, lo, hi) => typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def;
/** The leanings and strengths in the plugin's settings, made safe to use. */
export function readSense(s = {}) {
  const lean = Array.isArray(s.senseLean) ? s.senseLean : [];
  return { lean: lean.filter(r => r && typeof r === "object").map(r => ({ on: String(r.on || "").trim(), x: num(r.x, 0, -LEAN_MAX, LEAN_MAX), y: num(r.y, 0, -LEAN_MAX, LEAN_MAX) })),
    writing: num(s.senseWriting, SENSE_DEFAULTS.senseWriting, 0, 2), pull: num(s.sensePull, SENSE_DEFAULTS.sensePull, 0, 1), spread: num(s.senseSpread, SENSE_DEFAULTS.senseSpread, 0, 1) };
}

export const QUADS = ["Synthesizer", "Producer", "Inner Guide", "Creative"];
/** What a leaning says in a word: its quadrant, or the one way it leans. */
export const leanName = ({ x, y }) => x && y ? QUADS[quadAt(x, y)] : x ? (x < 0 ? "Reflection" : "Expression") : y ? (y < 0 ? "Bottom-up" : "Top-down") : "Neutral";
/** Which of QUADS a place is in. The lines themselves count as Expression and Top-down. */
export const quadAt = (x, y) => (x < 0 ? (y >= 0 ? 0 : 2) : (y >= 0 ? 1 : 3));

// common kinds of notes, by the words their tag or folder uses, and where they lean: Nick Milo's archetypes (Creative works with dots, Synthesizer with maps,
// Producer with efforts, Inner Guide with days), with other people's ideas on the Reflection side. In order: a project that also keeps a log is a project first
const KINDS = [
  [["zettel", "zettels", "zettelkasten", "evergreen", "evergreens", "permanent", "statement", "statements"], 6, -5],
  [["project", "projects", "effort", "efforts"], 8, 3],
  [["area", "areas"], 8, 3],
  [["moc", "mocs", "map", "maps"], -2, 7],
  [["input", "inputs", "source", "sources", "literature", "clippings", "highlights", "readwise"], -6, 3],
  [["people", "person", "persons", "contacts"], -5, 0],
  [["lookup", "reference", "references"], -3, 3],
  [["sop", "sops", "howto"], 6, 4],
  [["daily", "dailies", "journal", "journals", "log", "logs", "diary"], -7, -8],
  [["fleeting", "inbox"], 0, -4]];
const plain = s => s.replace(/^#/, "").replace(/^[\d\s.-]+/, "").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();   // "#🗃️Zettel" and "2 - 📌Areas" by their word
const kindAt = on => { const i = on.includes("/") ? -1 : KINDS.findIndex(([words]) => words.includes(plain(on))); return i < 0 ? KINDS.length : i; };
/** The list with a row added for each common kind of note these tags (with #) or top folders name. Kinds it already has are left alone.
    A kind takes its tags, or its folders if no tag names it; folders go last, since a folder holds many kinds of notes and a note's own tag says more. */
export function suggestLean(have, tags, folders) {
  const list = [...have], last = [], had = new Set(have.map(r => kindAt(r.on)));
  KINDS.forEach(([, x, y], i) => { if (had.has(i)) return; const rows = l => l.filter((v, j) => kindAt(v) === i && l.findIndex(o => o.toLowerCase() === v.toLowerCase()) === j).map(on => ({ on, x, y })), t = rows(tags); if (!t.length) { last.push(...rows(folders)); return; }
    const later = list.findIndex(r => { const k = kindAt(r.on); return k > i && k < KINDS.length; });
    list.splice(later < 0 ? list.length : later, 0, ...t); });
  return [...list, ...last]; }

const covers = (on, d) => isTag(on) ? hasTag(d.tags, on) : !!on && (d.path === on || d.path.startsWith(on + "/"));
/** The leaning a note takes: the first in the list that covers it, except that a nested tag or folder beats the one above it. null: none does. */
export function leanOf(d, lean) {
  const hit = lean.filter(r => covers(r.on, d)), low = r => r.on.toLowerCase(); let r = hit[0];
  for (let o = r; o; ) { r = o; o = hit.find(x => low(x).startsWith(low(r) + "/")); }
  return r || null;
}

const EXPR_COLL = new Set(["works","drafts","newsletters","scripts","posts","videos","projects","courses","products","talks","essays","articles"]);
const REFL_COLL = new Set(["sources","books","movies","people","quotes","clippings","podcasts","highlights","reviews","journals","statements"]);

/** One note's clues as [axis, amount, reason, structure?]. A leaning of yours replaces the clues about what kind of note it is, so where you put it is where it starts. */
function clues(d, O) {
  const p = d.path, ti = d.title, w = Math.max((d.p && d.p.w) || 0, 1), [h, li, cb, fp, q, fl] = (d.p && d.p.sf) || [0,0,0,0,0,0], c = (d.collections || []).map(x => x.toLowerCase());
  const l = [], kind = (ax, v, txt) => { if (v) l.push([ax, v, txt]); }, wrote = (ax, v, txt, structure) => { if (v * O.writing) l.push([ax, v * O.writing, txt, !!structure]); };
  const mine = leanOf(d, O.lean);
  if (mine) { const txt = `your leaning for ${mine.on}`; kind("x", mine.x * LEAN_UNIT, txt); kind("y", mine.y * LEAN_UNIT, txt); }
  else {
    if (p.startsWith("Efforts/")) kind("x", .9, "in Efforts");
    if (p.includes("/Projects/Active/")) kind("x", .3, "an active project");
    if (p.startsWith("Calendar/")) kind("x", -.5, "in Calendar");
    if (/Calendar\/(Days|Journal|Journals)\//.test(p)) { kind("x", -.3, "a daily or journal note"); kind("y", -1.1, "a daily or journal note"); }
    if (/Atlas\/Sources\/|Clippings|Readwise/.test(p)) { kind("x", -.7, "a source or clipping"); kind("y", .3, "processed from a source"); }
    if (p.startsWith("Atlas/")) kind("x", -.25, "in Atlas");
    if (c.some(k => EXPR_COLL.has(k))) kind("x", .6, "in a works collection");
    if (c.some(k => REFL_COLL.has(k))) kind("x", -.4, "in a reading or people collection");
    if (d.is_map) kind("y", .8, "a map");
    if (p.startsWith("+/")) kind("y", -.4, "in the inbox");
  }
  // Reflection (−) ↔ Expression (+)
  if (/\b(draft|script|outline|launch|newsletter|email|post|video|course|workshop|cohort)\b/i.test(ti)) wrote("x", .4, "its title names something to ship");
  if (fl & 1) wrote("x", .4, "has a status");
  if (fl & 2) wrote("x", .4, "has a due date");
  if (cb) wrote("x", Math.min(.6, cb*.08), `${cb} checkbox${cb === 1 ? "" : "es"}`);
  if (fp) wrote("x", -Math.min(.6, fp/(w/100)*.12), `first-person writing (${fp} I/me/my)`);
  if (q) wrote("x", -Math.min(.3, q*.03), `${q} question${q === 1 ? "" : "s"}`);
  // Bottom-up (−) ↔ Top-down (+)
  if (fl & 4) wrote("y", .5, "runs a query");
  if (d.density) wrote("y", Math.min(.5, d.density*.6), "lines full of links", true);
  if (w > 40 && h) wrote("y", Math.min(.5, h/(w/100)*.25), `${h} heading${h === 1 ? "" : "s"}`, true);
  if (li) wrote("y", Math.min(.4, li/Math.max(1, w/12)*.5), "lists", true);
  if (fl & 1 || d.rank != null) wrote("y", .2, "tracked with properties");
  if (d.level === 1) wrote("y", -.3, "not linked yet");
  if (w > 250 && !h && li < 3) wrote("y", -.5, "long free-flowing prose");
  if (/\b(spark|freewrite|journal|musing|thought)\b/i.test(ti)) wrote("y", -.3, "a spark or freewrite");
  return l;
}
const sum = (l, ax) => l.reduce((s, r) => s + (r[0] === ax ? r[1] : 0), 0);
const median = l => { if (!l.length) return 0; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Every note's place, and why. out and inn: each note's links, by index. O: what readSense gives.
    xy holds x, y per note, −1…1; why(i) gives note i's clues as [axis, amount, reason]. */
export function placeSense(N, out, inn, O) {
  const n = N.length, xy = new Float32Array(2 * n), own = [new Float64Array(n), new Float64Array(n)], struct = new Float64Array(n);
  for (let i = 0; i < n; i++) { const l = clues(N[i], O); own[0][i] = sum(l, "x"); own[1][i] = sum(l, "y"); struct[i] = l.reduce((s, r) => s + (r[3] ? r[1] : 0), 0); }
  const usual = median([...struct]); for (let i = 0; i < n; i++) own[1][i] -= usual;
  const near = i => { const s = new Set([...out[i], ...inn[i]]); s.delete(i); return [...s]; };
  const pulled = (A, i, l) => l.length && O.pull ? A[i] + O.pull * (l.reduce((s, j) => s + A[j], 0) / l.length - A[i]) : A[i];
  const at = [new Float64Array(n), new Float64Array(n)]; for (let i = 0; i < n; i++) { const l = near(i); at[0][i] = pulled(own[0], i, l); at[1][i] = pulled(own[1], i, l); }
  // both sides are ranked together, so a side with only faint clues stays near the middle
  at.forEach((A, ax) => { const by = []; for (let i = 0; i < n; i++) if (Math.abs(A[i]) > 1e-9) by.push(i);
    by.sort((a, b) => Math.abs(A[a]) - Math.abs(A[b]));
    for (let i = 0, j; i < by.length; i = j) { const v = Math.abs(A[by[i]]); j = i; while (j < by.length && Math.abs(A[by[j]]) - v < 1e-9) j++;
      const rank = (i + j) / 2 / by.length; for (let k = i; k < j; k++) xy[2 * by[k] + ax] = Math.sign(A[by[k]]) * (O.spread * rank + (1 - O.spread) * Math.tanh(v)); } });
  const why = i => { const l = clues(N[i], O).map(r => r.slice(0, 3)), nb = near(i);
    if (Math.abs(usual) > .005) l.push(["y", -usual, "the headings, lists and links your notes usually have"]);
    ["x", "y"].forEach((ax, a) => { const v = at[a][i] - own[a][i]; if (Math.abs(v) > .005) l.push([ax, v, `drawn toward its ${nb.length} linked note${nb.length === 1 ? "" : "s"}`]); });
    return l; };
  return { xy, why };
}
