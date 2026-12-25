// Folder colors (Settings → Folder colors): "folder: color" lines, read forgivingly. Run: node test/folder-colors.mjs
import assert from "node:assert/strict";
import { colorPreview, folderColorMap, folderHues, folderOrder, graphGroups, quickNodes } from "../src/scan.js";

const m = folderColorMap(["2 - 📌Areas: #3F7FD0", "3 - 📖Resources:2f9f78", "  Inbox :  #abc ", "Bad: not a color", "no colon", "", "Projects: #445566", "Projects/Sub: #112233", "/Log/Daily/: #000", "Zettel: #12345"]);
// keys in lower case, colors as lower-case #rrggbb, with or without # and 3-digit shorthand
assert.equal(m.get("2 - 📌areas"), "#3f7fd0");
assert.equal(m.get("3 - 📖resources"), "#2f9f78");
assert.equal(m.get("inbox"), "#aabbcc");
// bad colors, lines without a color, and blanks are skipped; a deeper folder keeps its whole path, and slashes at its ends don't matter
assert.equal(m.has("bad"), false);
assert.equal(m.has("zettel"), false);
assert.equal(m.get("projects"), "#445566");   // Projects/Sub's line leaves it alone
assert.equal(m.get("projects/sub"), "#112233");
assert.equal(m.get("log/daily"), "#000000");
assert.equal(m.size, 6);
assert.equal(folderColorMap(undefined).size, 0);

// the order of the folder groups, and a color for each: yours, ACE's own, then the next free one
const F = ["Home.md", "Zed/a.md", "Atlas/b.md", "Areas/Health/c.md", "Areas/d.md", "Packs/e.md", "Out/f.md", "Old/2019/g.md", "Old/h.txt", "Areas/i.txt"].map(path => ({ path, tags: path === "Areas/d.md" ? ["Work/now"] : [] }));
const S = { exclude: ["out"], archive: "old", packs: "Packs", mainFolders: ["areas/health", "Packs"] }, q = quickNodes(F, S);
assert.deepEqual(q.main, ["Areas/Health"]);   // the vault's own capitals; the Hidden until picked folder can't be listed
assert.deepEqual(q.nodes.map(d => d.path), ["Home.md", "Zed/a.md", "Atlas/b.md", "Areas/Health/c.md", "Areas/d.md", "Packs/e.md", "Old/2019/g.md", "Old/h.txt"]);
const fold = folderOrder(q.nodes, q.main); assert.deepEqual(fold, ["Areas/Health", "Atlas", "Areas", "Packs", "Zed"]);
const H = folderHues(fold, ["Zed: #af2b25"]);
assert.deepEqual(fold.map(a => H[a]), ["#ae459a", "#3f7fd0", "#8688fe", "#c97f14", "#af2b25"]);
// a main folder deeper in takes its own color, and its top folder keeps its own
{ const h = folderHues(fold, ["areas/health: #111111", "Areas: #222222"]); assert.deepEqual([h["Areas/Health"], h.Areas], ["#111111", "#222222"]); }
// Settings' preview: every folder when coloring by folder; the groups, then only the folders of the notes left over
assert.deepEqual(colorPreview(q.nodes, q.main, [], null).folders.map(x => x.label), [...fold, "Vault root", "Archive"]);
const gg = graphGroups({ colorGroups: [{ query: "tag:#work", color: { rgb: 255 } }, { query: "path:Zed OR path:Old", color: { rgb: 1 } }] }), pv = colorPreview(q.nodes, q.main, [], gg);
assert.deepEqual(pv.groups.map(x => x.label), ["#work", "Zed or Old"]);
assert.deepEqual(pv.folders.map(x => x.label), ["Areas/Health", "Atlas", "Packs", "Vault root", "Archive"]);   // archived notes stay gray, in a group or not
assert.equal(colorPreview(q.nodes, q.main, ["x: #22aa55"], null).folders.at(-1).hex, "#8b8b95");   // and when x has a color of yours

console.log("folder colors: ok");
