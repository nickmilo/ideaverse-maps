// Saved views, their groups, tours, and folder emojis. Each device keeps a copy in the plugin's data, and once a folder is picked they're also in one JSON file
// in the vault (the views file). Sync can bring an older or newer version of either at any time, and several maps can be open, so every change is
// stamped with its time, and so is every deletion. Two copies then merge the same way in any order: for each name, the latest change wins. Nothing has
// to remember who saw what, and what only one copy has is never taken for a deletion.
// Each folder has a copy of its own here, and a copy only ever merges with the same folder's: its views file, or another device's copy of it. The maps show one of
// them, the open one, and what you save goes there. Setting another folder opens that one's copy and leaves the rest as they are; nothing is carried over, except
// that a folder you pick with no views file yet starts as a copy of what you had. Views from before any folder was picked are in the copy named "", and move to the first folder.
const LISTS = ["groups", "views", "tours"], KINDS = [...LISTS, "emojis"], KEY = { groups: "iv-vgroups", views: "iv-views", tours: "iv-tours", emojis: "iv-emofold" }, YEAR = 365 * 864e5, JUST = .001;   // JUST after a time in ms: before any real change that follows it
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), clone = o => JSON.parse(JSON.stringify(o)), names = l => l.map(x => x.name), at = (l, n) => l.find(x => x.name === n);
const dict = o => o && typeof o === "object" && !Array.isArray(o) ? o : null, own = (o, n) => o && Object.prototype.hasOwnProperty.call(o, n) ? o[n] : undefined, time = (t, k, n) => +own(t[k], n) || 0;
const byName = (a, b) => a.name < b.name ? -1 : 1, pairs = o => Object.entries(dict(o) || {}).map(([name, v]) => ({ name, v })).sort(byName),   // one order everywhere, so equal copies read equal
  unpair = l => Object.fromEntries(l.map(x => [x.name, x.v]));
/** The named items of a list. Two with one name (from a file edited by hand) both stay: the second gets a number. */
const list = l => { const out = []; for (let x of Array.isArray(l) ? l : []) { if (!dict(x) || typeof x.name !== "string" || at(out, x.name) && same(at(out, x.name), x)) continue;
  if (at(out, x.name)) { let i = 2; while (at(out, `${x.name} (${i})`)) i++; x = { ...x, name: `${x.name} (${i})` }; } out.push(x); } return out; };
const times = o => Object.fromEntries([...KINDS, "order"].map(k => [k, Object.assign(Object.create(null), dict(dict(o) && o[k]))]));   // no prototype: __proto__ is a name like any other

const tour = x => Array.isArray(x.notes) && x.notes.every(p => typeof p === "string");   // a tour lists its notes

/** Where they are in the plugin's data. */
export const SAVED_KEYS = [...Object.values(KEY), "iv-savedat", "iv-savedold"];   // the open copy: its lists, and its folder and times; then the other folders' copies

/** A copy as it's merged: the lists (emojis as {name, v}), when each item changed (changed), was deleted (deleted), and each list was last reordered (changed.order).
    since: the time for what has no stamp in a views file (an older version wrote it, or it was put in by hand). */
export function copyOf(o, since = 0) {
  const c = { groups: list(o.groups), views: list(o.views), tours: list(o.tours).filter(tour), emojis: pairs(o.emojis), changed: times(o.changed), deleted: times(o.deleted) };
  if (since) for (const k of KINDS) { for (const n of names(c[k])) if (!time(c.changed, k, n)) c.changed[k][n] = since; if (k !== "emojis" && !dict(o.changed)) c.changed.order[k] = since; }
  return c; }
const inCommon = (a, b) => names(a.filter(x => at(b, x.name)));

function mergeKind(out, k, mine, theirs, file) {
  const all = [], { changed, deleted } = { changed: times().views, deleted: times().views }, A = mine[k], B = theirs[k];
  for (const n of new Set([...names(A), ...names(B), ...Object.keys(mine.deleted[k]), ...Object.keys(theirs.deleted[k])])) {
    const a = at(A, n), b = at(B, n), ta = time(mine.changed, k, n), tb = time(theirs.changed, k, n), gone = Math.max(time(mine.deleted, k, n), time(theirs.deleted, k, n));
    let x = a || b, t = a && b ? Math.max(ta, tb) : a ? ta : tb;
    if (a && b && !same(a, b)) { if (ta !== tb) x = ta > tb ? a : b; else if (file) { x = b; t += JUST; } else x = JSON.stringify(a) > JSON.stringify(b) ? a : b; }   // one time, two contents: the file was edited by hand
    if (x && !(gone && gone >= t)) { all.push(x); if (t) changed[n] = t; } else if (gone > Date.now() - YEAR) deleted[n] = gone; }
  // the order last changed leads, and what only the other copy has goes after the item it follows there
  // (two orders with one time: the same pick on every device, or they'd keep swapping)
  const to = Math.max(time(mine.changed, "order", k), time(theirs.changed, "order", k)), d = time(mine.changed, "order", k) - time(theirs.changed, "order", k);
  const [lead, rest] = d > 0 || !d && names(A).join("\n") > names(B).join("\n") ? [A, B] : [B, A];
  const order = names(lead.filter(x => at(all, x.name))); let prev = -1;
  for (const n of names(rest)) { if (!at(all, n)) continue; if (!order.includes(n)) order.splice(prev + 1, 0, n); prev = order.indexOf(n); }
  out[k] = k === "emojis" ? all.sort(byName) : order.map(n => at(all, n)); out.changed[k] = changed; out.deleted[k] = deleted; if (to && k !== "emojis") out.changed.order[k] = to; }

/** A view whose group is gone has none. */
const grouped = c => { c.views = c.views.map(v => { if (!v.group || at(c.groups, v.group)) return v; const w = { ...v }; delete w.group; return w; }); return c; };
/** Two copies of one collection as one. file: theirs is the views file (what it holds stands if there's no telling which is newer). */
export function mergeCopies(mine, theirs, file = false) {
  const out = { changed: times(), deleted: times() }; for (const k of KINDS) mergeKind(out, k, mine, theirs, file);
  return grouped(out); }

/** Stamp what changed between two versions of this device's copy. */
export function stampChanges(was, is, now = Date.now()) {
  for (const k of KINDS) { const C = is.changed[k], D = is.deleted[k], next = n => Math.max(now, time(is.changed, k, n) + 1, time(is.deleted, k, n) + 1);
    for (const x of is[k]) if (!same(at(was[k], x.name), x)) { C[x.name] = next(x.name); delete D[x.name]; }
    for (const n of names(was[k])) if (!at(is[k], n)) { D[n] = next(n); delete C[n]; }
    if (k !== "emojis" && !same(inCommon(was[k], is[k]), inCommon(is[k], was[k]))) is.changed.order[k] = Math.max(now, time(is.changed, "order", k) + 1); }
  return is; }

const sorted = t => Object.fromEntries(Object.entries(t).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1))]));
const inFile = c => ({ id: c.id, groups: c.groups, views: c.views, tours: c.tours, emojis: unpair(c.emojis), changed: sorted(c.changed), deleted: sorted(c.deleted) });
const SEED = { groups: [{ name: "Base", open: true }], views: [{ name: "Emergence", view: "emergence", mode: "time", group: "Base" }, { name: "Emergence · Space-Time", view: "spacetime", mode: "time", group: "Base" }] };
/** c without the starter views a new device made for itself, while they're untouched. */
function strip(c) { const views = c.views.filter(v => time(c.changed, "views", v.name) > 1 || !SEED.views.some(s => same(s, v))); if (views.length === c.views.length) return c;
  return { ...c, views, groups: views.some(v => v.group === "Base") ? c.groups : c.groups.filter(g => g.name !== "Base") }; }
const unseed = (c, other) => !other.views.length || other.views.some(v => v.group === "Base") ? c : strip(c);   // when the other copy has views of its own

const blank = id => ({ id, ...copyOf({}) }), full = c => KINDS.some(k => c[k].length), dup = c => { const d = clone(c); return { ...d, changed: times(d.changed), deleted: times(d.deleted) }; };
/** base with what only other has. Nothing in base changes: a different view of the same name comes in with a number, and an emoji base has stays. Each keeps the time it was last changed. */
function add(base, other) {
  const c = dup(base), added = (k, n, was = n) => { c.changed[k][n] = Math.max(time(other.changed, k, was), time(c.deleted, k, n) + JUST); delete c.deleted[k][n]; }, bare = ({ name: _n, group: _g, ...x }) => JSON.stringify(x);
  for (const k of ["groups", "emojis"]) for (const x of other[k]) if (!at(c[k], x.name)) { c[k].push(clone(x)); added(k, x.name); }
  for (const k of ["views", "tours"]) for (const x of other[k]) { let { name } = x; for (let i = 2; at(c[k], name) && bare(at(c[k], name)) !== bare(x); i++) name = `${x.name} (${i})`;
    if (!at(c[k], name)) { c[k].push({ ...clone(x), name }); added(k, name, x.name); } }
  c.emojis.sort(byName); return grouped(c); }

/** Two copies of one folder as one. Their id says which collection it is: the folder's own, or one begun there as a copy, and when. Two that were begun apart (a folder picked here
    before its views file had come in from Sync, or on two devices) aren't versions of each other, so there neither replaces anything of the other. One that was never used gives way. */
const unused = c => !full(c) && !KINDS.some(k => Object.keys(c.deleted[k]).length);
function join(a, b, file) { if (a.id !== b.id && unused(a) !== unused(b)) return unused(a) ? b : a;
  if (a.id === b.id) return { id: a.id, ...mergeCopies(unseed(a, b), unseed(b, a), file) }; const [x, y] = a.id < b.id ? [a, b] : [b, a]; return add(x, y); }
/** c once everything in it has moved to a folder: deleted here, but older than any change another device made to it since. */
const emptied = c => { const e = blank(c.id); for (const k of KINDS) { Object.assign(e.deleted[k], c.deleted[k]); for (const n of names(c[k])) e.deleted[k][n] = Math.max(time(c.changed, k, n), Date.now() - YEAR / 2) + JUST; } return e; };
/** Everything in the file has a time (1: not changed there since times are kept, or since the folder began as a copy), so what has none was put in by hand. */
const timed = c => { for (const k of KINDS) for (const n of names(c[k])) if (!time(c.changed, k, n)) c.changed[k][n] = 1; return c; };
const parse = text => { try { const o = dict(JSON.parse(text)); return o && LISTS.every(k => o[k] == null || Array.isArray(o[k]) && o[k].every(x => dict(x) && typeof x.name === "string" && (k !== "tours" || tour(x)))) && (o.emojis == null || dict(o.emojis)) ? o : null; } catch { return null; } };   // null: half-synced, or a mistake made by hand, which stays there to be fixed
/** This device's copy of a folder (none yet: undefined) with that folder's views file. An emoji with no time is from before changes were stamped; the file's replaced those as a map opened. */
const withFile = (c, there, mtime, dir) => { const theirs = { id: typeof there.id === "string" && there.id || dir, ...copyOf(there, mtime || 1) };
  return !c ? grouped(theirs) : join(dict(there.emojis) ? { ...c, emojis: c.emojis.filter(e => time(c.changed, "emojis", e.name) || at(theirs.emojis, e.name)) } : c, theirs, true); };
const inSync = (c, there) => same(inFile(c), inFile({ ...copyOf(there), id: there.id }));
const textOf = body => JSON.stringify({ about: "Saved views and recorded tours from Maps of the Ideaverse", saved: new Date().toISOString().slice(0, 10), ...body }, null, 1);

/** One for the whole plugin: every open map gets its own copy of the views here and hands its changes back, so a map can close, or another open, at any time.
    io: get(key) and set(key, value) the plugin's data; folder() the one that's set; read(folder), {text, mtime}, text null for no file, or null if it can't be read now;
    write(folder, text, was), false if the file no longer holds was; later(fn) runs fn soon and returns a cancel; opened(folder, old) another folder's views opened. */
export class SavedViews {
  constructor(io) { this.io = io; this.maps = new Map(); this.queue = Promise.resolve(); this.cancel = null; this.was = null;
    this.owed = new Map();     // folder → a save there that isn't in its views file yet
    this.chosen = null; }      // the folder you just picked: it starts as a copy of the open one if it has no views file
  /** This device's copies by folder, and which one is open. Data from an older version is the set folder's. */
  all() { const g = k => this.io.get(k), o = dict(g("iv-savedat")) || {}, open = typeof o.folder === "string" ? o.folder : this.io.folder() || "";
    const copies = new Map([[open, { id: typeof o.id === "string" ? o.id : open, ...copyOf({ groups: g(KEY.groups), views: g(KEY.views), tours: g(KEY.tours), emojis: g(KEY.emojis), changed: o.changed, deleted: o.deleted }) }]]);
    for (const [f, x] of Object.entries(dict(g("iv-savedold")) || {})) if (dict(x) && f !== open) copies.set(f, { id: typeof x.id === "string" ? x.id : f, ...copyOf(x) });
    return { open, copies }; }
  copy() { const a = this.all(); return a.copies.get(a.open); }
  get() { const c = clone(this.copy()); return { groups: c.groups, views: c.views, tours: c.tours, emojis: unpair(c.emojis) }; }   // a map's own, to change as it likes until it puts them
  /** Keep a as this device's copies. news: the maps show something else, even if the data already holds it. */
  store(a, news = false) { const b = this.copy(), c = a.copies.get(a.open), set = (k, v) => { if (!same(this.io.get(k), v)) this.io.set(k, v === undefined ? v : clone(v)); };
    for (const k of KINDS) if (!same(b[k], c[k])) { news = true; this.io.set(KEY[k], clone(k === "emojis" ? unpair(c[k]) : c[k])); }
    set("iv-savedat", { folder: a.open, id: c.id, changed: sorted(c.changed), deleted: sorted(c.deleted) });
    const old = [...a.copies].filter(([f, x]) => f !== a.open && (f || !unused(x))).sort(([x], [y]) => x < y ? -1 : 1);
    set("iv-savedold", old.length ? Object.fromEntries(old.map(([f, x]) => [f, inFile(x)])) : undefined); this.was = clone(this.copy()); if (news) this.tell(); }
  tell(but) { for (const cb of [...this.maps.keys()]) if (cb !== but) try { cb(); } catch (e) { console.warn("Maps of the Ideaverse: a map couldn't show the changed saved views", e); } }   // the others still hear of it
  /** Before the first change here, and before the folder changes: whose the data from an older version is. */
  begin() { const o = this.io.get("iv-savedat"); if (!dict(o) || typeof o.folder !== "string") this.store(this.all()); this.was ||= clone(this.copy()); }

  // a first look at Saved: someone new gets one group, Base, with two views (Emergence and its Space-Time version), so the shape is clear.
  // They stay in the plugin's data, never in a views file, until you change something; delete them and they stay gone.
  seed() { this.begin(); const a = this.all(), c = a.copies.get(a.open); if (c.views.length || c.groups.length || this.io.get("iv-vseeded") === true || this.io.folder()) return;
    Object.assign(c, clone(SEED)); this.store(a); this.io.set("iv-vseeded", true); }
  /** Groups an older version kept in a base, for a map in that base (with no folder picked): the ones missing here, unless they were deleted since. */
  adopt(groups) { if (this.io.folder()) return; this.begin(); const a = this.all(), c = a.copies.get(a.open), more = list(groups).filter(g => !at(c.groups, g.name) && !time(c.deleted, "groups", g.name)); if (more.length) { c.groups.push(...clone(more)); this.store(a); } }
  /** A map opens: cb runs when the views change anywhere else. writes: false for one embedded in a note, which never writes the file by itself. */
  open(cb, writes = true) { this.begin(); this.maps.set(cb, writes); return this.sync(); }
  close(cb) { this.maps.delete(cb); }
  /** You picked the folder that's set now (begin() came before that). now: on a map, so its views file is made right away; else your next save makes it. */
  choose(now = false) { this.chosen = this.io.folder(); if (now && this.chosen && [...this.maps.values()].includes(true)) this.owed.set(this.chosen, {}); return this.sync(); }
  /** A map changed some of it: {groups, views, tours, emojis}, any of them. Not one that has closed: it no longer hears of changes, so its lists may be old. */
  put(part, cb) { if (!this.maps.has(cb)) return; for (const k of KINDS) if (part[k]) this.io.set(KEY[k], clone(part[k]));
    const a = this.all(), c = stampChanges(this.was, a.copies.get(a.open)); if (same(c, this.was)) return;
    this.store(a); if (this.maps.get(cb)) this.owed.set(a.open, {}); this.tell(cb);   // owed: this one is written even if its map closes first
    if (this.cancel) this.cancel(); this.cancel = this.io.later(() => this.sync()); }
  /** Sync brought other plugin data, already in place: ours is all() from before. Each folder's two copies become one. */
  synced(ours) { const theirs = this.all(), dir = this.io.folder(), copies = theirs.copies; for (const [f, c] of ours.copies) copies.set(f, copies.has(f) ? join(c, copies.get(f)) : c);
    this.show({ open: ours.open, copies }, dir && copies.has(dir) ? dir : ours.open > theirs.open ? ours.open : theirs.open, false, true); if (this.maps.size || this.owed.size) void this.sync(); }
  /** Keep a, with this folder's copy as the open one. begun: it has just started, as a copy of the one before. */
  show(a, dir, begun = false, news = false) { const old = a.open; a.open = dir; this.store(a, news || old !== dir);
    if (!begun && old && old !== dir && this.maps.size && this.io.opened && full(a.copies.get(old))) this.io.opened(dir, old); }
  /** Merge with the views file, and write it if this copy has something it doesn't. One at a time. */
  sync() { if (this.cancel) this.cancel(); this.cancel = null; return this.queue = this.queue.then(() => this.run()).catch(e => console.warn("Maps of the Ideaverse: couldn't read or write the saved views file", e)); }
  /** The plugin unloads: don't leave a save waiting. */
  flush() { if (this.cancel || this.owed.size) void this.sync(); }

  async run() {
    for (const f of [...this.owed.keys()]) if (f && f !== this.io.folder()) await this.settle(f).catch(e => console.warn("Maps of the Ideaverse: couldn't save to the old views file yet", e));
    for (let n = 0; n < 6; n++) { const dir = this.io.folder(); if (!dir) { this.owed.delete(""); return; }
      let a = this.all(); if (a.open !== dir && a.copies.has(dir)) this.show(a, dir);
      const f = await this.io.read(dir); if (!f) return; if (this.io.folder() !== dir) continue;
      const there = f.text === null ? null : parse(f.text); if (f.text !== null && !there) return;   // not whole: left alone, and read again when it changes
      a = this.all(); let c = a.copies.get(dir), begun = false; if (there) c = withFile(c, there, f.mtime, dir);
      else if (!c) { if (this.chosen !== dir) return; c = blank(dir); if (a.open) { c = { ...clone(a.copies.get(a.open)), id: `${dir} ${Date.now()}`, changed: times(), deleted: times() }; begun = true; } }   // (what was changed or deleted in the old folder wasn't here)   // no views file: one you picked starts as a copy; if Sync set the folder, its file is on the way, and the open one stays until then
      const loose = a.copies.get(""); if (loose && full(loose)) { c = add(c, there || full(c) ? strip(loose) : loose); a.copies.set("", emptied(loose)); if (this.owed.delete("")) this.owed.set(dir, {}); }
      if (this.chosen === dir) this.chosen = null; a.copies.set(dir, timed(c)); this.show(a, dir, begun); const owed = this.owed.get(dir);
      if (there ? inSync(c, there) : !full(c)) { this.owed.delete(dir); return; } if (!owed && !(there && [...this.maps.values()].includes(true))) return;   // a new file waits for a save
      if (await this.io.write(dir, textOf(inFile(c)), f.text)) { if (this.owed.get(dir) === owed) this.owed.delete(dir); return; } } }
  /** A save in a folder that isn't the set one any more still goes to its views file. Until it can, this copy has it. */
  async settle(dir) {
    for (let n = 0; n < 4; n++) { const owed = this.owed.get(dir), f = await this.io.read(dir), there = f && f.text !== null ? parse(f.text) : null; if (!there) { if (f && f.text === null) this.owed.delete(dir); return; }
      const a = this.all(), c = timed(withFile(a.copies.get(dir), there, f.mtime, dir)); a.copies.set(dir, c); this.store(a);
      if (inSync(c, there) || await this.io.write(dir, textOf(inFile(c)), f.text)) { if (this.owed.get(dir) === owed) this.owed.delete(dir); return; } } }
}
