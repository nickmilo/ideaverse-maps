// Inline emoji tags, headings, questions and status/due properties as the Sensemakers map reads them. Run: node test/scan-tidy.mjs
import assert from "node:assert/strict";
import { scanVault } from "../src/scan.js";
const notes = {
  "Z/Emoji tags.md": "prose #🗺️MOC/🟩 and #📌Area, a #plain tag, an anchor page#part, and #123",
  "Z/Tag lines.md": "#idea at the start of a line\n#another\n# A real heading\n## Another one\n#NoSpace",
  "Z/Links.md": "See https://example.com/search?q=a&b=c and http://x.org/?y. Is this a question? And this?",
  "Z/Status.md": "---\nStatus: active\nDUE: 2026-12-01\n---\nbody",
  "Z/Status list.md": "---\nstatus:\n  - waiting\ndeadline:\n---\nbody",
  "Z/Empty status.md": "---\nstatus:\ndue: null\ndeadline:\ndate created: 2026-01-01\n---\nbody",
};
const adapter = { files: Object.keys(notes).map((p, i) => ({ path: p, ctime: 0, mtime: 0, size: i, read: async () => notes[p] })),
  resolve: (t) => Object.keys(notes).find(p => p.endsWith("/" + t + ".md")) || null };
const g = Object.fromEntries((await scanVault(adapter, {})).nodes.map(n => [n.title, n]));
const sf = t => g[t].p.sf;   // [headings, list lines, checkboxes, first-person words, questions, flags]

// emoji tags in the text are read, nested and all; a #anchor inside a word and a bare number are not tags
assert.deepEqual(g["Emoji tags"].tags, ["🗺️MOC/🟩", "📌Area", "plain"]);

// only "# Heading" lines are headings; a line that starts with a #tag isn't one
assert.equal(sf("Tag lines")[0], 2);

// a ? inside a web address isn't a question
assert.equal(sf("Links")[4], 2);

// status, due and deadline in any capitalization, on the line or as a list; empty ones don't count
assert.equal(sf("Status")[5] & 3, 3);
assert.equal(sf("Status list")[5] & 3, 1);
assert.equal(sf("Empty status")[5] & 3, 0);

console.log("scan-tidy: all passed");
