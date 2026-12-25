// Folder settings that also take #tags (map folders, leave out, home notes, big maps only). Run: node test/scan-tags.mjs
import assert from "node:assert/strict";
import { scanVault, inScope } from "../src/scan.js";
const notes = {
  "Maps/Topic A.md": "body [[N1]]",
  "Z/Topic B.md": "---\ntags:\n  - 🗺️MOC/🟩\n---\nprose only",
  "Z/Topic C.md": "---\ntags: [MAP]\n---\nprose",
  "Z/Not a map.md": "---\ntags:\n  - 🗺️MOCX\n---\nprose [[N1]]",
  "Z/N1.md": "---\ntags:\n  - zettel\n---\n[[Topic B]] #private/deep",
  "Z/N2.md": "---\ntags:\n  - 🏠Home\n---\n[[N1]]",
  "Z/Secret.md": "---\ntags: [secret]\n---\nlonely",
  "Tpl/T.md": "template",
};
const adapter = { files: Object.keys(notes).map((p, i) => ({ path: p, ctime: 0, mtime: 0, size: i, read: async () => notes[p] })),
  resolve: (t) => Object.keys(notes).find(p => p.endsWith("/" + t + ".md")) || null };
const run = s => scanVault(adapter, s);
const by = g => Object.fromEntries(g.nodes.map(n => [n.title, n]));

// unit: matcher
assert.ok(inScope("x/y.md", ["🗺️MOC/🟩"], ["#🗺️moc"]));
assert.ok(!inScope("x/y.md", ["🗺️MOCX"], ["#🗺️MOC"]));
assert.ok(inScope("Maps/y.md", [], ["Maps"]) && !inScope("Mapsy/y.md", [], ["Maps"]));
assert.ok(!inScope("x/y.md", ["a"], ["#"]));

// baseline: no settings, nothing tagged counts as a map
let g = by(await run({}));
assert.equal(g["Topic B"].is_map, false);

// maps by folder and by (nested, any-case) tag
g = by(await run({ mapFolders: ["Maps", "#🗺️MOC", "#map"] }));
assert.equal(g["Topic A"].is_map, true, "folder still works");
assert.equal(g["Topic B"].is_map, true, "nested tag");
assert.equal(g["Topic C"].is_map, true, "case-insensitive");
assert.equal(g["Not a map"].is_map, false, "prefix without / does not match");

// leave out by tag (body #tag, nested) and by folder
g = by(await run({ exclude: ["Tpl", "#private"] }));
assert.ok(!g["N1"], "excluded by nested body tag");
assert.ok(!g["T"], "excluded by folder");
assert.ok(g["Topic B"]);

// home notes by tag and by name
g = by(await run({ homeNotes: ["#🏠Home", "Topic C"] }));
assert.equal(g["N2"].level, 5); assert.equal(g["Topic C"].level, 5);

// big maps only by tag: low-level notes carrying it drop out
g = by(await run({ privateFolders: ["#secret"] }));
assert.ok(!g["Secret"]); assert.ok(g["N1"]);
console.log("all scan tag tests passed");
