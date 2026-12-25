// Saved views: how two copies merge, and several devices and maps sharing one views file. Run: node test/saved-views.mjs [random runs] [first seed]
import assert from "node:assert/strict";
import { SavedViews, copyOf, mergeCopies, stampChanges } from "../src/savedviews.js";
const v = (name, mode = "time", more = {}) => ({ name, mode, ...more }), clone = o => JSON.parse(JSON.stringify(o)), shown = c => c.views.map(x => x.name + ":" + x.mode).join(" ");
const c = (views, changed = {}, deleted = {}, more = {}) => copyOf({ views, changed: { views: changed, ...more.changed }, deleted: { views: deleted }, ...more.lists });
const both = (a, b) => { const x = mergeCopies(a, b), y = mergeCopies(b, a); assert.equal(shown(x), shown(y)); assert.deepEqual(mergeCopies(x, b), x); return x; };   // the same either way round, and again changes nothing

// the latest change wins, a deletion too; what only one copy has stays
assert.equal(shown(both(c([v("A", "old")], { A: 1 }), c([v("A", "new")], { A: 2 }))), "A:new");
assert.equal(shown(both(c([v("A")], { A: 1 }), c([], {}, { A: 2 }))), ""); assert.equal(shown(both(c([v("A")], { A: 3 }), c([], {}, { A: 2 }))), "A:time");
assert.equal(shown(both(c([v("A"), v("B")]), c([v("A"), v("C")]))).split(" ").sort().join(" "), "A:time B:time C:time");
// the latest order leads, and an item only the other copy has goes after the one it follows there
assert.equal(shown(both(c([v("C"), v("A"), v("B")], {}, {}, { changed: { order: { views: 5 } } }), c([v("New"), v("A"), v("Y"), v("B"), v("C")]))), "New:time C:time A:time Y:time B:time");
// a view whose group was deleted has none
assert.deepEqual(mergeCopies(copyOf({ groups: [], deleted: { groups: { G: 5 } } }), copyOf({ groups: [{ name: "G" }], views: [v("A", "time", { group: "G" })], changed: { groups: { G: 1 } } })).views, [v("A")]);
// the file, edited by hand: what it holds stands
let r = mergeCopies(c([v("A", "mine"), v("B")], { A: 4 }), c([v("A", "hand"), v("B")], { A: 4 }), true); assert.equal(shown(r), "A:hand B:time"); assert.ok(r.changed.views.A > 4 && r.changed.views.A < 5);
// two views with one name both stay; odd names are only names
assert.equal(shown(copyOf({ views: [v("A"), v("A", "ace"), v("A"), null, 3, { mode: 1 }] })), "A:time A (2):ace"); assert.equal(shown(both(c([v("constructor")]), c([v("toString")]))).length, 30);
// stamps: what's new, changed, moved, and deleted
r = stampChanges(c([v("A"), v("B"), v("C"), v("D")], { D: 7 }), c([v("C"), v("A", "ace"), v("B"), v("E")], { D: 7 }), 5); assert.deepEqual(clone([r.changed.views, r.deleted.views, r.changed.order]), [{ A: 5, E: 5 }, { D: 8 }, { views: 5 }]);
// in a file, what has no time was put in by hand, and has the file's
assert.deepEqual(clone(copyOf({ views: [v("A"), v("B")], changed: { views: { B: 3 } } }, 8).changed.views), { B: 3, A: 8 });

// ---- devices. Each has the plugin's data and the vault's file; a cloud carries either, and the newest file wins, as Obsidian Sync does it
let clock = 1e12; Date.now = () => clock; const tick = () => ++clock, settle = async () => { for (let i = 0; i < 60; i++) await null; };
const json = o => JSON.stringify(o);
class Device {
  constructor(state = {}, folder = "F") { this.state = clone(state); this.folder = folder; this.files = {}; this.timers = new Set(); this.writes = 0; this.maps = []; this.slow = 0; this.start(); }
  start() { this.saved = new SavedViews({ get: k => this.state[k], set: (k, x) => { if (x === undefined) delete this.state[k]; else this.state[k] = x; this.dirty = true; }, folder: () => this.state.dir ?? this.folder,   // dir: set here or by Sync, with the plugin's data ("": none picked)
   
    later: fn => { const t = { fn }; this.timers.add(t); return () => this.timers.delete(t); },
    read: async d => { const f = this.files[d]; for (let i = 0; i < this.slow; i++) await null; return f ? { ...f } : { text: null }; },
    write: async (d, text, was) => { for (let i = 0; i < this.slow; i++) await null; if ((this.files[d] ? this.files[d].text : null) !== was) return false; this.files[d] = { text, mtime: tick() }; this.writes++; return true; } }); }
  open(writes = true) { const m = { pull: () => { Object.assign(m, this.saved.get()); } }; m.pull(); this.maps.push(m); m.ready = this.saved.open(m.pull, writes); return m; }
  close(m) { this.saved.close(m.pull); this.maps.splice(this.maps.indexOf(m), 1); }
  async due() { const t = [...this.timers]; this.timers.clear(); for (const x of t) x.fn(); await settle(); await this.saved.queue; }
  /** Sync brings a file, or the plugin's data. */
  bring(d, f) { this.files[d] = { ...f }; if (this.maps.length) void this.saved.sync(); }
  data(state) { const ours = this.saved.all(); this.state = clone(state); this.dirty = false; this.saved.synced(ours); }
  /** You pick a folder, on a map or in Settings. */
  pick(dir, now) { this.saved.begin(); this.state.dir = dir; this.dirty = true; return this.saved.choose(now); }
  names() { return this.saved.get().views.map(x => x.name).join(); }
}
const file = (views, more = {}) => ({ text: json({ groups: [], views, tours: [], emojis: {}, ...more }), mtime: tick() }), held = d => JSON.parse(d.files.F.text), put = (d, m, part) => d.saved.put(part, m.pull);

{ // a map closed right after a save still saves, merged with what came in meanwhile; first save to a new folder too
  const d = new Device(); d.files.F = file([v("A")]); let m = d.open(); await m.ready; m.views.push(v("Mine")); put(d, m, { views: m.views }); d.close(m); d.files.F = { ...d.files.F, text: json({ ...held(d), views: [v("A"), v("Theirs")] }) }; await d.due();
  assert.deepEqual(held(d).views.map(x => x.name).sort(), ["A", "Mine", "Theirs"]); await d.pick("G"); m = d.open(); await m.ready; m.views.push(v("One more")); put(d, m, { views: m.views }); d.close(m); await d.due(); assert.equal(JSON.parse(d.files.G.text).views.length, 4); }
{ // an emoji changed while the map that made it is closed, reopened, and still merging (review R1), and a second map open on the old copy (R2)
  const d = new Device({ "iv-emofold": { Gone: "🌙" } }); d.files.F = file([], { emojis: { Gone: "🌙" } }); const a = d.open(), b = d.open(); await a.ready; await b.ready; d.slow = 9;
  put(d, a, { emojis: a.emojis = { ...a.emojis, Mine: "🌊" } }); assert.equal(b.emojis.Mine, "🌊"); d.close(a); const was = held(d); delete was.emojis.Gone; was.deleted.emojis.Gone = tick(); was.emojis.Remote = "🔧"; was.changed.emojis.Remote = tick(); d.files.F = { text: json(was), mtime: clock };
  const run = d.due(); await null; const e = d.open(); await run; await e.ready; assert.deepEqual([e.emojis, held(d).emojis], [{ Mine: "🌊", Remote: "🔧" }, { Mine: "🌊", Remote: "🔧" }]); }
{ // the same with the file still coming in, and Obsidian closed before it's whole
  const d = new Device(); d.files.F = { text: '{"views": [{"na', mtime: tick() }; const a = d.open(), b = d.open(); await a.ready; put(d, a, { emojis: a.emojis = { Mine: "🌊" } }); await d.due(); assert.equal(d.writes, 0); d.close(a); d.close(b); d.start(); d.files.F = file([v("A")], { emojis: {} });
  const e = d.open(); await e.ready; assert.deepEqual([e.emojis, held(d).emojis, d.names()], [{ Mine: "🌊" }, { Mine: "🌊" }, "A"]); }
{ // a group and a view deleted on another device stay deleted here, though this copy still has them (R3), and with no map open when it happened
  const d = new Device(); let m = d.open(); m.groups.push({ name: "Gone", open: false }); m.views.push(v("Gone too"), v("Kept")); put(d, m, { groups: m.groups, views: m.views }); await d.due(); d.close(m); const e = new Device(); e.files.F = d.files.F; const n = e.open(); await n.ready; tick();
  n.groups.splice(0, 1); n.views.splice(0, 1); put(e, n, { groups: n.groups, views: n.views }); await e.due(); d.start(); d.files.F = e.files.F; m = d.open(); await m.ready; assert.deepEqual([m.groups, d.names(), held(d).groups], [[], "Kept", []]); }
{ // a file from before changes were stamped: it stands, what only this copy has is added, and an emoji this copy hadn't changed since goes
  const d = new Device({ "iv-views": [v("A", "copy"), v("B")], "iv-emofold": { Gone: "🌙" }, "iv-vgroups": [{ name: "Mine", open: false }] }); d.files.F = file([v("A", "file")], { emojis: { P: "🔧" } }); const m = d.open(); await m.ready;
  assert.deepEqual([held(d).views, held(d).emojis, held(d).groups], [[v("A", "file"), v("B")], { P: "🔧" }, [{ name: "Mine", open: false }]]); }
{ // the starter views don't go into a file with views; an embedded map writes nothing
  const n = new Device({}, null); n.saved.seed(); assert.equal(n.names(), "Emergence,Emergence · Space-Time"); n.files.F = file([v("A")]); await n.pick("F"); const e = n.open(false); await e.ready; assert.equal(n.names(), "A"); assert.equal(n.writes, 0); }

// ---- folders. Each keeps its own views. One you pick that has no views file starts as a copy of the open one; one that has a file opens that, and nothing goes from one to the other
const at = (d, f) => JSON.parse(d.files[f].text).views.map(x => x.name + ":" + x.mode).join(), G = (views, more) => file(views, { id: "G", changed: { views: Object.fromEntries(views.map(x => [x.name, 5])) }, deleted: {}, ...more });
const start = async (views = [v("A"), v("B")]) => { const d = new Device(); d.files.F = file(views); const m = d.open(); await m.ready; return [d, m]; };
const cut = (d, m, n) => { tick(); m.views.splice(m.views.findIndex(x => x.name === n), 1); put(d, m, { views: m.views }); }, save = (d, m, x) => { tick(); m.views.push(x); put(d, m, { views: m.views }); };
{ // no file there: a copy, with a file once you save; from then on they're apart
  const [d, m] = await start(); await d.pick("G"); assert.equal(d.names(), "A,B"); assert.ok(!d.files.G); cut(d, m, "A"); await d.due(); assert.equal(at(d, "G"), "B:time"); await d.pick("F"); assert.equal(d.names(), "A,B"); save(d, m, v("C")); await d.due(); await d.pick("G"); assert.deepEqual([d.names(), at(d, "F"), at(d, "G")], ["B", "A:time,B:time,C:time", "B:time"]); await d.pick("H", true); assert.equal(at(d, "H"), "B:time"); }   // picked on a map: made right away
for (const g of [() => G([v("A", "g")]), () => file([v("A", "g")])]) for (const how of ["picked", "data", "file late"]) { // a file there, from this version or an older one; a save still waiting goes to F's file, and its deletion says nothing about G's
  const [d, m] = await start(); cut(d, m, "A"); if (how === "data") { d.data({ dir: "G", "iv-views": [v("A", "g")], "iv-savedat": { folder: "G", id: "G", changed: { views: { A: 5 } }, deleted: {} } }); d.files.G = g(); } else { if (how === "picked") d.files.G = g(); await d.pick("G"); if (how === "file late") { assert.equal(d.names(), "B"); d.bring("G", g()); } }
  await d.saved.sync(); await d.due(); assert.deepEqual([d.names(), at(d, "G"), at(d, "F")], how === "file late" ? ["A,B", "A:g,B:time", "B:time"] : ["A", "A:g", "B:time"], how);
  // …and an old copy of F's coming in later replaces nothing in G (review 2, 1)
  const e = new Device(); e.files.F = { ...file([v("A", "stale"), v("B")]), mtime: 5 }; const k = e.open(); await k.ready; save(e, k, v("New")); await e.due(); d.data({ ...clone(e.state), dir: "G" }); await d.due(); assert.ok(at(d, "G").includes("A:g")); assert.ok(!at(d, "G").includes("New")); await d.pick("F"); await d.due(); assert.equal(at(d, "F"), "B:time,New:time"); }
{ // Sync sets the folder before its file is whole: the open one stays, and gets what you save, until the file is
  for (const half of [null, { text: '{"vi', mtime: 1 }]) { const [d, m] = await start(); d.state.dir = "G"; if (half) d.files.G = half; await d.saved.sync(); save(d, m, v("New")); await d.due(); assert.deepEqual([d.names(), at(d, "F"), d.files.G], ["A,B,New", "A:time,B:time,New:time", half || undefined]); d.bring("G", G([v("A", "g")])); await d.due(); assert.deepEqual([d.names(), at(d, "G"), at(d, "F")], ["A", "A:g", "A:time,B:time,New:time"]); } }
{ // picked, then its file comes in late, not begun as a copy of F's: neither replaces anything, whichever is newer
  const [d, m] = await start(); await d.pick("G"); m.views[0].mode = "mine"; m.emojis = { P: "🌊" }; tick(); put(d, m, { views: m.views, emojis: m.emojis }); await d.due(); d.bring("G", G([v("A", "g"), v("B")], { emojis: { P: "🌙", Q: "🔧" } })); await d.due(); assert.equal(at(d, "G"), "A:g,B:time,A (2):mine"); assert.deepEqual(JSON.parse(d.files.G.text).emojis, { P: "🌙", Q: "🔧" }); const { writes } = d; await d.saved.sync(); assert.equal(d.writes, writes); }
{ // a tour with no list of notes, in the plugin's data: left out, and never put in the file
  const d = new Device(); d.files.F = file([v("A")]); const m = d.open(); await m.ready; d.data({ ...clone(d.state), "iv-tours": [{ name: "broken" }, { name: "T", notes: ["a.md"] }], "iv-savedat": undefined }); await d.due(); save(d, m, v("New")); await d.due();
  assert.equal(d.saved.get().tours.some(t => t.name === "broken"), false); assert.ok(!d.files.F.text.includes("broken")); assert.ok(d.files.F.text.includes("New")); }
{ // a file with a mistake in it is left as it is
  for (const text of ['{"tours": [{"name": "T"}]}', '{"tours": [{"name": "T", "notes": "a.md"}]}', '{"views": {"A": 1}}', '{"tours": [{"notes": []}], "views": []}', '{"emojis": []}']) { const [d, m] = await start(); d.files.F = { text, mtime: tick() }; await d.saved.sync(); save(d, m, v("New")); await d.due(); assert.equal(d.files.F.text, text); assert.equal(d.names(), "A,B,New"); } }
{ // the old file is gone, or half synced: this device still has your views, for when you pick that folder again
  for (const old of [null, { text: '{"vi', mtime: 1 }]) { const [d, m] = await start(); m.views[1].mode = "mine"; tick(); put(d, m, { views: m.views }); if (old) d.files.F = old; else delete d.files.F; d.files.G = G([v("A", "g")]); await d.pick("G"); await d.due(); assert.equal(at(d, "G"), "A:g"); d.close(m); d.start(); const k = d.open(); await k.ready; await d.pick("F"); assert.equal(d.saved.get().views.map(x => x.mode).join(), "time,mine"); d.bring("F", { ...file([v("A"), v("B"), v("C")]), mtime: 5 }); await d.due(); assert.equal(at(d, "F"), "A:time,B:mine,C:time"); } }
{ // views from before any folder was picked move to the first one, and change nothing there; what another device did to them since comes along
  const d = new Device({}, null), m = d.open(); await m.ready; m.views.push(v("Mine"), v("A", "mine"), v("Gone")); put(d, m, { views: m.views, emojis: { P: "🌊", Q: "🌊" } }); cut(d, m, "Gone"); await d.due(); const old = clone(d.state); d.files.G = G([v("A", "g"), v("Gone")], { emojis: { Q: "🔧" } }); await d.pick("G"); assert.equal(at(d, "G"), "A:g,Gone:time,Mine:time,A (2):mine"); assert.deepEqual(d.saved.get().emojis, { P: "🌊", Q: "🔧" });
  const e = new Device(old, null), k = e.open(); await k.ready; k.views[0].mode = "later"; tick(); put(e, k, { views: k.views }); await e.due(); cut(d, m, "A (2)"); await d.due(); d.data({ ...clone(e.state), dir: "G" }); await d.due(); assert.equal(at(d, "G"), "A:g,Gone:time,Mine:time,Mine (2):later"); }
{ // review 2, 2: just updated, a view deleted while F's file is half there, plugin data from an older version, and then another folder
  const old = { "iv-views": [v("A"), v("B")] }, d = new Device(old); d.files.F = { text: '{"vi', mtime: tick() }; const m = d.open(); await m.ready; cut(d, m, "A"); await d.due(); d.data(old); await d.due(); assert.equal(d.names(), "B"); d.files.G = file([v("A", "g")]); await d.pick("G"); assert.equal(at(d, "G"), "A:g"); }
{ // review 3, 1: the same on a device whose folder is G, while this one is on F
  const [d] = await start(), e = new Device({ "iv-views": [v("A", "g"), v("Other")] }, "G"); d.files.G = file([v("A", "g"), v("Other")]); e.files.G = { text: '{"vi', mtime: tick() }; const k = e.open(); await k.ready; cut(e, k, "A"); await e.due(); d.data({ ...clone(e.state), dir: "G" }); await d.due(); assert.deepEqual([at(d, "F"), at(d, "G")], ["A:time,B:time", "Other:time"]); }
{ // review 3, 2: F, a new G, a restart, then H, which has its own
  const [d, m] = await start(); d.files.H = file([v("H")], { emojis: { P: "🌊" } }); await d.pick("G"); m.emojis = { P: "🔧" }; put(d, m, { emojis: m.emojis }); save(d, m, v("New")); await d.due(); d.close(m); d.start(); const k = d.open(); await k.ready; await d.pick("H"); await d.due(); const o = JSON.parse(d.files.H.text); assert.deepEqual([at(d, "H"), o.emojis, at(d, "G")], ["H:time", { P: "🌊" }, "A:time,B:time,New:time"]); }
{ // review 3, 3: Obsidian closes while the old file is still being read
  const [d, m] = await start(); d.files.G = G([v("A", "g")]); save(d, m, v("New")); const { read } = d.saved.io; let go; d.saved.io.read = async f => { if (f === "F") await new Promise(res => { go = res; }); return read(f); }; void d.pick("G"); await settle(); const e = new Device(d.state); e.files = clone(d.files); go(); const k = e.open(); await k.ready; await e.pick("F"); assert.equal(at(e, "F"), "A:time,B:time,New:time"); }
{ // review 3, 4: an embedded map writes no file by a switch either
  const [d, m] = await start(); d.files.G = G([v("A", "g")]); const e = d.open(false); await e.ready; await d.due(); d.close(m); const { writes } = d; e.views[0].mode = "ace"; tick(); put(d, e, { views: e.views }); await d.due(); await d.pick("G"); await d.due(); assert.equal(d.writes, writes); const k = d.open(); await k.ready; await d.pick("F"); assert.equal(at(d, "F"), "A:ace,B:time"); }
{ // the same folder picked on two devices, each a copy of its own F: together they have what either has, and what was changed in F on one replaces nothing in G
  const [d, m] = await start(), e = new Device(); e.files.F = clone(d.files.F); const k = e.open(); await k.ready; await e.pick("G"); k.views[0].mode = "in G"; tick(); put(e, k, { views: k.views }); await e.due(); m.views[0].mode = "in F"; tick(); put(d, m, { views: m.views }); await d.due(); await d.pick("G"); save(d, m, v("D")); await d.due(); d.bring("G", e.files.G); await d.due(); assert.equal(at(d, "G"), "A:in G,B:time,A (2):in F,D:time"); }
{ // review 4, 1: a new folder, then a device with no plugin data: what's deleted there stays deleted, also by a change made offline
  const [d, m] = await start([v("V"), v("W"), v("X")]); await d.pick("G", true); cut(d, m, "X"); await d.due(); const f = clone(d.files.G); m.views[0].mode = "mine"; put(d, m, { views: m.views }); cut(d, m, "W"); await d.due(); const n = new Device({}, "G"); n.files.G = f; const k = n.open(); await k.ready; await n.due(); assert.equal(n.names(), "V,W"); d.bring("G", { ...n.files.G, mtime: tick() }); await d.due(); assert.equal(at(d, "G"), "V:mine"); n.bring("G", d.files.G); await n.due(); assert.equal(at(n, "G"), "V:mine"); }
{ // review 4, 2 and 3: an old file that can't be read, or a map that can't draw, holds up nothing else
  const [d, m] = await start(), warn = console.warn; console.warn = () => {}; d.files.G = G([v("A", "g")]); const { read } = d.saved.io; d.saved.io.read = async f => { if (f === "F") throw new Error("busy"); return read(f); }; save(d, m, v("New")); await d.pick("G"); assert.equal(d.names(), "A"); d.saved.io.read = read; await d.saved.sync(); assert.equal(at(d, "F"), "A:time,B:time,New:time");
  const bad = () => { throw new Error("draw"); }; d.saved.maps.delete(m.pull); d.saved.maps.set(bad, true); d.saved.maps.set(m.pull, true); await d.pick("F"); assert.equal(m.views.length, 3); console.warn = warn; }
{ // data from an older version is the set folder's, also when the folder changes before any map has opened
  const d = new Device({ "iv-views": [v("Ours")] }); d.files.F = file([v("Ours")]); d.files.G = G([v("A", "g")]); await d.pick("G"); assert.equal(d.names(), "A"); await d.pick("F"); assert.equal(d.names(), "Ours"); }
{ // groups an older version kept in a base: brought in once, not after they're deleted here, and not once there's a folder
  const d = new Device({ "iv-views": [v("A", "time", { group: "Old" })] }, null); d.saved.adopt([{ name: "Old", open: false }]); const m = d.open(); await m.ready; assert.deepEqual([m.groups, m.views[0].group], [[{ name: "Old", open: false }], "Old"]); m.groups.pop(); put(d, m, { groups: m.groups }); d.saved.adopt([{ name: "Old" }]); assert.equal(d.saved.get().groups.length, 0); await d.pick("F"); d.saved.adopt([{ name: "Other" }]); assert.equal(d.saved.get().groups.length, 0); }

{ // R3: a map that has closed changes nothing
  const d = new Device(); d.files.F = file([]); const a = d.open(), b = d.open(); await b.ready; d.close(a); put(d, b, { emojis: b.emojis = { B: "🌊" } }); put(d, a, { emojis: { Old: "🌙" } }); await d.due(); assert.deepEqual(held(d).emojis, { B: "🌊" }); }
{ // R4: an embedded map doesn't write the file, before or after another map was open; that one's last save still goes out
  const d = new Device(); d.files.F = file([]); const a = d.open(); await a.ready; put(d, a, { emojis: { A: "🌊" } }); d.close(a); const e = d.open(false); await e.ready; await d.due(); assert.deepEqual(held(d).emojis, { A: "🌊" }); const { writes } = d; put(d, e, { emojis: { A: "🌊", E: "🌙" } }); await d.due(); assert.equal(d.writes, writes);
  const b = d.open(); await b.ready; assert.deepEqual(held(d).emojis, { A: "🌊", E: "🌙" });
  const n = new Device({}, null), x = n.open(); await x.ready; put(n, x, { emojis: { A: "🌊" } }); await n.due(); n.close(x); const y = n.open(false); await y.ready; await n.pick("F"); assert.equal(n.names() + json(n.saved.get().emojis), json({ A: "🌊" })); assert.equal(n.writes, 0); }   // a save with no folder to go to isn't owed
{ // R5: the starter views don't go into a collection you have, data or file first, or after a first save here; changed ones are yours
  for (const how of ["data", "file", "saved", "written"]) { const d = new Device({}, null); d.saved.seed(); const m = d.open(); await m.ready; if (how === "written") await d.pick("F"); if (how === "saved" || how === "written") { m.views.push(v("New")); put(d, m, { views: m.views }); if (how === "written") await d.due(); } if (how !== "data") await d.pick("F"); const s = { "iv-views": [v("Mine")], "iv-savedat": { folder: "F", id: "F", changed: { views: { Mine: 5 } }, deleted: {} }, dir: "F" };
    if (how === "file") d.bring("F", file([v("Mine")])); else d.data(s); await d.due(); d.bring("F", file([v("Mine")])); await d.due(); assert.equal(d.names().split(",").sort().join(), how === "saved" || how === "written" ? "Mine,New" : "Mine", how); assert.deepEqual(d.saved.get().groups, []); }
  const d = new Device({}, null); d.saved.seed(); const m = d.open(); await m.ready; m.views[0].mode = "ace"; put(d, m, { views: m.views }); d.bring("F", file([v("Mine")])); await d.pick("F"); await d.due(); assert.deepEqual([d.names().split(",").sort(), d.saved.get().groups.length], [["Emergence", "Mine"], 1]);
  const e = new Device({}, null); e.saved.seed(); e.files.F = file([], { changed: {}, deleted: { views: { Emergence: 9, "Emergence · Space-Time": 9 }, groups: { Base: 9 } } }); await e.pick("F"); const n = e.open(); await n.ready; assert.deepEqual([held(e).views, held(e).groups], [[], []]); }   // nor into one you deleted them from (review 3, 5)
{ // R6: a view put into the file by hand, without a time, is as new as the file
  const d = new Device(); d.files.F = file([v("A", "old"), v("B")], { changed: { views: { A: 5, B: 5 } }, deleted: {} }); const m = d.open(); await m.ready; const o = held(d); o.views[0].mode = "hand"; delete o.changed.views.A; d.bring("F", { text: json(o), mtime: tick() }); await d.due(); assert.equal(d.saved.get().views[0].mode, "hand"); assert.ok(held(d).changed.views.A > 5); }
{ // R7: what a map does with its copy stays its own until it saves
  const d = new Device(); d.files.F = file([v("P", "time", { pst: { rng: {} } })]); const m = d.open(); await m.ready; m.views[0].pst.rng.year = [1, 2]; put(d, m, { emojis: { A: "🌊" } }); await d.due(); assert.deepEqual([held(d).views[0].pst.rng, d.state["iv-views"][0].pst.rng], [{}, {}]);
  m.views[0].mode = "ace"; put(d, m, { views: m.views }); m.views[0].mode = "mine"; assert.equal(d.state["iv-views"][0].mode, "ace"); }
{ // R9: any name can be deleted
  for (const n of ["__proto__", "constructor", "toString"]) { const d = new Device(); d.files.F = file([]); const m = d.open(); await m.ready; m.views.push(v(n)); put(d, m, { views: m.views }); await d.due(); assert.equal(held(d).views.length, 1); const old = d.files.F; tick(); m.views.pop(); put(d, m, { views: m.views }); d.files.F = { ...old, mtime: tick() }; await d.due(); assert.equal(held(d).views.length, 0, n); } }

// ---- and at random: 2 or 3 devices, offline or not, any of them half through a file, maps opening and closing, Obsidian restarting
const bare = (k, x) => json(k === "views" ? { ...x, group: undefined } : x);   // a view loses its group when that is deleted
const seeds = +process.argv[2] || 4000, from = +process.argv[3] || 1; let ops = 0, gone = 0;
for (let seed = from; seed < from + seeds; seed++) {
  let s = seed * 7919; const rnd = n => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor(s / 65536) % n; }, carries = [["file", "data"], ["file"], ["data"]][seed % 3], D = Array.from({ length: 2 + rnd(2) }, () => new Device()), truth = {}, cloud = { data: null }, moves = seed % 4 === 0, follow = seed % 8 === 0, last = {}, ids = new Set(), seen = () => { for (const d of D) { const c = d.saved.all().copies.get("G"), o = d.files.G && d.files.G.text !== '{"vi' ? JSON.parse(d.files.G.text) : null; if (c) ids.add(c.id); if (o) ids.add(o.id || "G"); } };   // moves: the folder changes too, picked or by Sync, and some start with none; last: what you changed last in each folder is still in that folder (what's from before a folder counts as saved in the one it moved to)
  // some start half through a file, some with a file and data from before changes were stamped, not all the same
  const old = () => { const some = p => Array.from({ length: rnd(5) }, () => "N" + rnd(6)).filter((x, i, l) => l.indexOf(x) === i).map(name => ({ name, ...p, old: rnd(3) })); return { groups: some({ open: true }), views: some({ group: "N" + rnd(6) }), tours: some({ notes: [] }), emojis: Object.fromEntries(some({}).map(x => [x.name, "o" + x.old])) }; };
  for (const d of D) { const how = rnd(4), o = old(); if (!how) d.files.F = { text: '{"vi', mtime: 1 }; else if (how === 1) { d.files.F = file([], old()); d.state = { "iv-views": o.views, "iv-vgroups": o.groups, "iv-tours": o.tours, "iv-emofold": o.emojis }; d.start(); } tick(); }
  // follow: one device begins G and the others get it, one of them with no plugin data yet (just installed)
  if (follow) { const [a, ...rest] = D, m = a.open(); if (a.files.F && a.files.F.text === '{"vi') delete a.files.F; await a.due(); for (const n of ["N0", "N1", "N2"]) m.views.push({ name: n, at: tick() }); put(a, m, { views: m.views }); await a.due(); await a.pick("G", true); for (const d of rest) { if (d === rest[0]) { d.state = {}; d.start(); } d.bring("G", a.files.G); await d.pick("G"); } }
  else if (moves) for (const d of D) if (rnd(3) === 0) { d.state.dir = ""; ids.add(""); }
  const send = d => { for (const f of ["F", "G"]) if (d.files[f] && d.files[f].text !== '{"vi' && (!cloud[f] || d.files[f].mtime > cloud[f].mtime)) cloud[f] = { ...d.files[f] }; if (d.dirty) { cloud.data = { state: clone(d.state), t: tick() }; d.dirty = false; d.dataT = cloud.data.t; } };
  const get = d => { for (const f of ["F", "G"]) if (carries.includes("file") && cloud[f] && (!d.files[f] || cloud[f].mtime > d.files[f].mtime || d.files[f].text === '{"vi')) d.bring(f, cloud[f]); if (carries.includes("data") && cloud.data && cloud.data.t > (d.dataT || 0)) { d.dataT = cloud.data.t; d.data(cloud.data.state); } };
  for (let i = 0; i < 40; i++) { if (moves) seen(); const d = D[rnd(D.length)], m = d.maps[rnd(d.maps.length || 1)], k = ["views", "tours", "groups"][rnd(3)], what = rnd(12); d.slow = rnd(3) * 7; tick(); ops++; const F = d.saved.all().open, mark = (n, x) => { truth[n] = x; (last[F] ||= {})[n] = { x, t: clock }; };
    if (what < 6 && m) { const L = m[k], n = "N" + rnd(6), j = L.findIndex(x => x.name === n), key = k + n;
      if (what < 3) { const x = { name: n, at: clock, ...(k === "views" && rnd(2) ? { group: "N" + rnd(6) } : k === "tours" ? { notes: [] } : {}) }; if (j >= 0) L[j] = x; else L.push(x); mark(key, bare(k, x)); } else if (what === 3) { if (j >= 0) { L.splice(j, 1); mark(key, null); } } else if (what === 4 && L.length > 1) L.unshift(L.pop());
      else { const E = { ...m.emojis }; if (E[n]) { delete E[n]; mark("e" + n, null); } else { E[n] = "e" + clock; mark("e" + n, json(E[n])); } put(d, m, { emojis: m.emojis = E }); }
      if (what < 5) put(d, m, { [k]: L }); }
    else if (what < 8) d.open(rnd(5) > 0); else if (what === 8 && m) d.close(m); else if (what === 9) send(d); else if (what === 10) get(d); else if (what === 11 && !d.timers.size) { await d.saved.queue; d.maps = []; d.start(); }
    if (moves && rnd(10) === 0) { const f = rnd(2) ? "F" : "G"; if (rnd(3)) void d.pick(f, !rnd(2)); else { d.state.dir = f; d.dirty = true; if (rnd(2)) void d.saved.sync(); } }
    if (rnd(3) === 0) await d.due(); else if (rnd(2)) await null; }
  // all quiet, every device online with a map open: they settle on the latest change of everything
  for (const d of D) { d.slow = 0; if (moves) { await d.pick("G"); seen(); } if (d.files.F && d.files.F.text === '{"vi') delete d.files.F; if (d.files.G && d.files.G.text === '{"vi') delete d.files.G; d.open(); await d.due(); const m = d.open(); await d.due(); m.emojis = { ...m.emojis, Last: String(tick()) }; put(d, m, { emojis: m.emojis }); await d.due(); }
  if (moves) seen(); const quiet = async () => { let round = 0, before = ""; for (;; round++) { assert.ok(round < 40, `seed ${seed}: never settles`); for (const d of D) { send(d); await d.due(); } for (const d of D) { get(d); await d.due(); }
    const now = json([cloud, D.map(d => [d.state, d.files])]); if (now === before) break; before = now; } };
  await quiet();
  if (moves) { seen(); const by = {}, g = D[0].saved.get(); if (ids.size === 1) for (const [n, { x }] of Object.entries(last.G || {})) if (x === null && /^[vt]/.test(n)) { gone++; assert.ok(!g[n.slice(0, 5)].some(y => y.name === n.slice(5)), `seed ${seed} (${carries}): ${n} is back`); }   // one collection there from the start, and nothing from before a folder: what you deleted last stays deleted
    for (const f of ["", "F", "G"]) by[f] = D.flatMap(d => { const c = d.saved.all().copies.get(f), o = d.files[f] ? JSON.parse(d.files[f].text) : {}; return ["views", "tours"].flatMap(k => [...(c ? c[k] : []), ...(o[k] || [])]).map(x => x.at); });
    for (const [f, t] of Object.entries(last)) for (const [n, { x, t: when }] of Object.entries(t)) if (x && /^[vt]/.test(n) && (f || !["F", "G"].some(y => last[y] && last[y][n] && last[y][n].t > when)) && !(f && last[""] && last[""][n] && last[""][n].t > when)) assert.ok((f ? by[f] : Object.values(by).flat()).includes(JSON.parse(x).at), `seed ${seed} (${carries}): ${n} lost from ${f || "before a folder"}`); }
  for (const d of D) { const g = d.saved.get(), here = { ...Object.fromEntries(["views", "tours", "groups"].flatMap(k => g[k].map(x => [k + x.name, bare(k, x)]))), ...Object.fromEntries(Object.entries(g.emojis).map(([n, x]) => ["e" + n, json(x)])) };
    assert.ok(g.views.every(x => !x.group || g.groups.some(y => y.name === x.group)), `seed ${seed}: a group that's gone`); if (!moves) for (const [n, x] of Object.entries(truth)) assert.equal(here[n] || null, x, `seed ${seed} (${carries}): ${n}`); assert.deepEqual(g, D[0].saved.get(), `seed ${seed}: devices differ`); for (const m of d.maps) assert.deepEqual({ views: m.views, tours: m.tours, groups: m.groups, emojis: m.emojis }, { views: g.views, tours: g.tours, groups: g.groups, emojis: g.emojis }, `seed ${seed}: a map differs`);
    const { text } = d.files[moves ? "G" : "F"]; assert.deepEqual(copyOf(JSON.parse(text)).views, g.views, `seed ${seed}: the file differs`); }
}
console.log(`saved views: all ok (${seeds} random runs, ${ops} steps, ${gone} deletions held in a folder picked later)`);
