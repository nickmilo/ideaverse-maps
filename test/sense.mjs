// Sensemakers (Settings → Sensemakers): leanings, how strongly the writing counts, the pull of linked notes, and even spacing. Run: node test/sense.mjs
import assert from "node:assert/strict";
import { readSense, suggestLean, leanName, leanOf, placeSense, quadAt, QUADS, LEAN_MAX } from "../src/sense.js";

const note = (path, o = {}) => ({ path, title: path.split("/").pop().replace(/\.md$/, ""), level: 2, tags: [], collections: [], density: 0, ...o, p: { w: 100, sf: o.sf || [0, 0, 0, 0, 0, 0] } });
const place = (N, s = {}, E = []) => { const out = N.map(() => []), inn = N.map(() => []); for (const [a, b] of E) { out[a].push(b); inn[b].push(a); } return placeSense(N, out, inn, readSense(s)); };
const still = { sensePull: 0, senseSpread: 0 };   // the clues alone
const near = (a, b, m) => assert.ok(Math.abs(a - b) < .002, `${m || ""} ${a} ≈ ${b}`);

// settings: nothing set, junk, and out-of-range numbers
assert.deepEqual(readSense({}), { lean: [], writing: 1, pull: .3, spread: .6 });
assert.deepEqual(readSense({}).lean, []);
assert.deepEqual(readSense({ senseLean: [null, { on: " #a ", x: 99, y: "3" }], senseWriting: -1, sensePull: NaN, senseSpread: 5 }), { lean: [{ on: "#a", x: LEAN_MAX, y: 0 }], writing: 0, pull: .3, spread: 1 });

// which leaning a note takes: nested tags count, the first row wins, a deeper tag or folder beats the one above it wherever it's listed, capitals don't matter in tags
{ const L = [{ on: "#input", x: -6, y: 4 }, { on: "Areas", x: 8, y: 2 }, { on: "#input/book", x: -2, y: 0 }, { on: "", x: 5, y: 5 }], is = (d, on) => assert.equal((leanOf(d, L) || {}).on, on);
  is(note("a.md", { tags: ["input/video/🟥"] }), "#input"); is(note("a.md", { tags: ["Input/Book"] }), "#input/book"); is(note("Areas/a.md", { tags: ["input"] }), "#input"); is(note("Areas/x/a.md"), "Areas"); is(note("Areas/a.md", { tags: ["input/book"] }), "#input/book");
  is(note("Areas2/a.md", { tags: ["inputs"] }), undefined); assert.equal(leanOf(note("a.md"), L), null); }

// a leaning puts a note in its quadrant, and stands in for the folder, collection and map clues
{ const N = [note("a.md", { tags: ["🗃️Zettel/🌱Seed"] }), note("Atlas/Dots/b.md", { is_map: true, collections: ["Sources"] })];
  const { xy } = place(N, { ...still, senseLean: [{ on: "#🗃️Zettel", x: 6, y: -5 }, { on: "Atlas/Dots", x: 6, y: -5 }] });
  assert.equal(QUADS[quadAt(xy[0], xy[1])], "Creative"); near(xy[0], Math.tanh(.72)); near(xy[1], Math.tanh(-.6)); near(xy[2], xy[0]); near(xy[3], xy[1]); }

assert.deepEqual([[6, -5], [-2, 7], [0, -4], [-5, 0], [0, 0]].map(([x, y]) => leanName({ x, y })), ["Creative", "Synthesizer", "Bottom-up", "Reflection", "Neutral"]);

// with nothing set, LYT's folders still place notes
{ const { xy } = place([note("Efforts/Projects/Active/p.md"), note("Calendar/Days/d.md"), note("Atlas/Maps/m.md", { is_map: true })], still);
  assert.deepEqual([0, 1, 2].map(i => QUADS[quadAt(xy[2 * i], xy[2 * i + 1])]), ["Producer", "Inner Guide", "Synthesizer"]); near(xy[0], Math.tanh(1.2)); near(xy[3], Math.tanh(-1.1)); }

// structure counts against the usual note: headings everyone has say nothing
{ const N = [1, 2, 3].map(i => note(`${i}.md`, { sf: [2, 0, 0, 0, 0, 0] })), flat = note("4.md"), more = note("5.md", { sf: [2, 4, 0, 0, 0, 0] }), { xy } = place([...N, flat, more], still);
  near(xy[1], 0); assert.ok(xy[7] < 0, "fewer than usual: Bottom-up"); assert.ok(xy[9] > 0, "more than usual: Top-down"); }

// how much the writing counts
{ const N = [note("a.md", { sf: [0, 0, 5, 0, 0, 0] })], x = v => place(N, { ...still, senseWriting: v }).xy[0]; near(x(0), 0); near(x(1), Math.tanh(.4)); near(x(2), Math.tanh(.8)); }

// linked notes pull; a note linked both ways or to itself counts each neighbor once
{ const N = [note("a.md", { tags: ["z"] }), note("b.md"), note("c.md")], lean = [{ on: "#z", x: 10, y: 0 }], x = (pull, E) => place(N, { senseLean: lean, senseSpread: 0, sensePull: pull }, E).xy;
  near(x(.5, [[0, 1], [1, 0], [1, 1]])[2], Math.tanh(.6)); near(x(.5, [[0, 1], [1, 2]])[2], Math.tanh(.3)); near(x(0, [[0, 1]])[2], 0); near(x(.5, [[0, 1]])[4], 0, "no links, no pull"); }

// even spacing: sides and order hold, equal notes stay together, a crowd opens up, and a faint side stays near the middle
{ const N = [...Array(40)].map((_, i) => note(`${i}.md`, { tags: ["i"], sf: [0, 0, 0, 0, i % 10, 0] })); N.push(note("r.md", { sf: [0, 0, 1, 0, 0, 0] }), note("none.md"));
  const at = v => place(N, { sensePull: 0, senseSpread: v, senseLean: [{ on: "#i", x: -6, y: 0 }] }).xy, a = at(0), b = at(1), w = v => { const l = [...Array(40)].map((_, i) => v[2 * i]); return Math.max(...l) - Math.min(...l); };
  assert.ok(w(b) > 3 * w(a), "opens up"); assert.equal(b[0], b[20]); for (let i = 0; i < 9; i++) assert.ok(b[2 * i] > b[2 * i + 2], "order holds");
  assert.ok(b[80] > 0 && b[80] < .1, "a faint note on an empty side stays near the middle"); assert.equal(b[82], 0); assert.ok([...b].every(v => Math.abs(v) <= 1)); }

// the reasons add up to where the note lands (before spacing), and name what did it
{ const N = [note("a.md", { tags: ["z"], sf: [2, 1, 1, 2, 1, 1] }), note("b.md", { sf: [3, 0, 0, 0, 0, 0], density: .4 }), note("c.md", { sf: [1, 0, 0, 0, 0, 0] })];
  const { xy, why } = place(N, { senseSpread: 0, senseLean: [{ on: "#z", x: 3, y: -2 }] }, [[0, 1], [2, 0]]);
  for (let i = 0; i < 3; i++) ["x", "y"].forEach((ax, a) => { const s = why(i).filter(r => r[0] === ax).reduce((t, r) => t + r[1], 0); near(Math.tanh(s), xy[2 * i + a], `${i}${ax}`); });
  assert.ok(why(0).some(r => r[2] === "your leaning for #z")); assert.ok(why(0).some(r => r[2] === "drawn toward its 2 linked notes")); }
assert.deepEqual([...place([]).xy], []);

// suggestions: kinds by the word in a tag, else in a top folder; nested ones and kinds already there are left out, rows of yours stay in order, and new ones go before the kinds that should lose to them
{ const s = suggestLean([], ["#📅Log", "#🗃️Zettel", "#🗃️Zettel/🌱Seed", "#🗺️MOC", "#⚙️SOP", "#🗒️Fleeting", "#roadmap"], ["2 - 📌Areas", "🗒️Fleeting", "3 - 🗃️Zettelkasten", "Areas/Maps"]);
  assert.deepEqual(s.map(r => r.on), ["#🗃️Zettel", "#🗺️MOC", "#⚙️SOP", "#📅Log", "#🗒️Fleeting", "2 - 📌Areas"]); assert.equal(QUADS[quadAt(s[0].x, s[0].y)], "Creative");
  const mine = [{ on: "Odd", x: 1, y: 1 }, { on: "#log", x: 0, y: 0 }], t = suggestLean(mine, ["#area", "#journal", "#inbox"], []);
  assert.deepEqual(t.map(r => r.on), ["Odd", "#area", "#log", "#inbox"]); assert.equal(t[2], mine[1]); assert.deepEqual(suggestLean(t, ["#area"], []), t); assert.equal(suggestLean([], ["#project", "#Project"], []).length, 1); }

console.log("sensemakers: ok");
