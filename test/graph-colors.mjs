// Graph view groups (Settings → Colors → Color notes by): Obsidian's graph.json color groups, read the way graph view reads them. Run: node test/graph-colors.mjs
import assert from "node:assert/strict";
import { graphGroups } from "../src/scan.js";

const g = graphGroups({ colorGroups: [
  { query: "tag:#🚀Project", color: { a: 1, rgb: 16724076 } },          // #ff306c
  { query: "tag:#💾Input   ", color: { a: 1, rgb: 8927179 } },          // trailing spaces, as Obsidian saves them
  { query: "path:\"3 - 🗃️Zettelkasten\"", color: { a: 1, rgb: 60158 } },  // quoted path
  { query: "path:Excalidraw OR tag:#draw", color: { a: 1, rgb: 255 } },   // OR of simple terms
  { query: "tag:#a -tag:#b", color: { a: 1, rgb: 1 } },                   // anything fancier is skipped, not guessed at
  { query: "tag:#work OR path:/^Daily/", color: { a: 1, rgb: 3 } },       // one term it can't read drops the whole group
  { query: "path:\"This OR That\"", color: { a: 1, rgb: 4 } },            // OR inside quotes is part of the name
  { query: "", color: { a: 1, rgb: 2 } },
  { query: "tag:#x" },                                                     // no color
] });

// supported groups keep their order, with colors as #rrggbb and a short label for the legend
assert.deepEqual(g.groups.map(x => x.hex), ["#ff306c", "#8837cb", "#00eafe", "#0000ff", "#000004"]);
assert.deepEqual(g.groups.map(x => x.label), ["#🚀Project", "#💾Input", "3 - 🗃️Zettelkasten", "Excalidraw or #draw", "This OR That"]);

// the searches it can't read are listed, so Settings can name them; a group with no search or no color isn't
assert.deepEqual(g.skipped, ["tag:#a -tag:#b", "tag:#work OR path:/^Daily/"]);

// a tag matches itself and its nested tags, any case, never a longer name; the first group a note matches wins
assert.equal(g.match("A.md", ["🚀project"]), 0);
assert.equal(g.match("A.md", ["💾Input/Video/🟥"]), 1);
assert.equal(g.match("A.md", ["💾Inputs"]), -1);
assert.equal(g.match("A.md", ["💾Input", "🚀Project"]), 0);
// path: is a piece of the note's path, any case
assert.equal(g.match("3 - 🗃️Zettelkasten/Idea.md", []), 2);
assert.equal(g.match("3 - 🗃️zettelkasten/Idea.md", ["💾Input"]), 1);
assert.equal(g.match("✏️Excalidraw/Sketch.md", undefined), 3);
assert.equal(g.match("Notes/A.md", ["draw"]), 3);
assert.equal(g.match("Notes/A.md", ["b"]), -1);
assert.equal(g.match("Notes/A.md", ["work"]), -1);
assert.equal(g.match("This or That/A.md", []), 4);

// no graph.json, or nothing usable in it
assert.equal(graphGroups(null).groups.length, 0);
assert.equal(graphGroups({}).match("A.md", ["x"]), -1);

console.log("graph colors: ok");
