// Which emoji a note gets (Settings → Tags and emojis → Emoji labels). Run: node test/emoji.mjs
import assert from "node:assert/strict";
import { emojiRules, noteEmoji, tagEmoji } from "../src/emoji.js";
import { statusSet } from "../src/scan.js";

const status = statusSet(["🟥", "🟩"]), base = new Map([["A/B/n.md", "🌙"]]), rules = emojiRules({ A: "🅰️", "A/B": "🌱", "#Food": "🍲", "#food/cake": "🍰" });
const get = (d, by = {}) => noteEmoji({ title: "n", path: "A/B/n.md", tags: [], ...d }, { rules: emojiRules({}), own: false, status, base: null, ...by });

// the emoji in a tag: the deepest level that has one, status levels skipped, joined emojis whole
assert.equal(tagEmoji("💾Input/🎥Video/🟥", status), "🎥");
assert.equal(tagEmoji("💾Input/plain", status), "💾");
assert.equal(tagEmoji("🟥", status), "");
assert.equal(tagEmoji("Input/🟥", new Set()), "🟥");
assert.equal(tagEmoji("Work👩‍💻", status), "👩‍💻");
assert.equal(tagEmoji("🗃️Zettel"), "🗃️");
assert.equal(tagEmoji("2024/plan-1", status), "");

// the order: name, written tag, written folder, the note's own tags, the base
const all = { rules, own: true, base }, tags = ["🗃️Zettel", "FOOD/Pie"];
assert.equal(get({ title: "🚀 Go", tags }, all), "🚀");
assert.equal(get({ tags }, all), "🍲");                                   // a written tag covers the ones nested under it, in any case
assert.equal(get({ tags: ["food/cake"] }, all), "🍰");
assert.equal(get({ tags: ["foods"] }, all), "🌱");                        // not a tag that only starts the same
assert.equal(get({ path: "A/n.md", tags: ["🗃️Zettel"] }, all), "🅰️");
assert.equal(get({ tags: ["plain", "🗃️Zettel"] }, { own: true, base }), "🗃️");
assert.equal(get({ tags: ["🗃️Zettel"] }, { base }), "🌙");                // Emojis from tags off
assert.equal(get({ tags: undefined }, { own: true, base }), "🌙");
assert.equal(get({ path: "n.md" }, all), "");
console.log("emoji: ok");
