// Status tags (Settings → Status tags): a last level like 🟥 folds into the tag above it when the maps group by nested tags. Run: node test/status-tags.mjs
import assert from "node:assert/strict";
import { statusSet, foldStatus } from "../src/scan.js";

// entries are read forgivingly: with or without #, a full tag path keeps only its last part, blanks are dropped
const S = statusSet(["🟥", "#🟧", " 🟨 ", "#status/🟩", "Done", "", "#"]);
assert.deepEqual([...S].sort(), ["done", "🟥", "🟧", "🟨", "🟩"].sort());

// the status level folds into its parent, at any depth
assert.equal(foldStatus("💾Input/🎥Video/🟥", S), "💾Input/🎥Video");
assert.equal(foldStatus("🗺️MOC/🟩", S), "🗺️MOC");
assert.equal(foldStatus("💾Input/🏫Course/🎒Note/🟨", S), "💾Input/🏫Course/🎒Note");
assert.equal(foldStatus("project/DONE", S), "project");   // capitals don't matter

// a status used as a top-level tag stays a tag of its own; other tags, and statuses in the middle, are left alone
assert.equal(foldStatus("🟥", S), "🟥");
assert.equal(foldStatus("💾Input/🎥Video", S), "💾Input/🎥Video");
assert.equal(foldStatus("🟥/Video", S), "🟥/Video");

// two status levels in a row both fold; with no statuses set, nothing changes
assert.equal(foldStatus("project/🟥/done", S), "project");
assert.equal(foldStatus("💾Input/🎥Video/🟥", statusSet([])), "💾Input/🎥Video/🟥");
assert.equal(foldStatus("💾Input/🎥Video/🟥", statusSet(undefined)), "💾Input/🎥Video/🟥");

console.log("status tags: ok");
