// node test/main-folders.mjs: the folder group each note belongs to (Settings → Main folders)
import assert from "node:assert/strict";
import { folderGroup, foldCarry } from "../src/scan.js";

const eq = (path, main, ace, sub) => assert.deepEqual(folderGroup(path, main), { ace, sub }, path);

// no main folders: the top folder, as before
eq("Home.md", [], "(root)", "Home.md");
eq("Atlas/Note.md", [], "Atlas", "Atlas");
eq("Atlas/Maps/Note.md", [], "Atlas", "Atlas/Maps");
eq("Atlas/Maps/Deep/Note.md", undefined, "Atlas", "Atlas/Maps");
// top folders in the list only set the order: groups stay the same
eq("2 - Areas/Health/Note.md", ["1 - Projects", "2 - Areas"], "2 - Areas", "2 - Areas/Health");
// a folder deeper in is a group of its own, with its own subfolders
const M = ["2 - Areas/Health", "2 - Areas/Health/Logs"];
eq("2 - Areas/Health.md", M, "2 - Areas", "2 - Areas");
eq("2 - Areas/School/Note.md", M, "2 - Areas", "2 - Areas/School");
eq("2 - Areas/Health/Note.md", ["2 - Areas/Health"], "2 - Areas/Health", "2 - Areas/Health");
eq("2 - Areas/Health/Sleep/Note.md", ["2 - Areas/Health"], "2 - Areas/Health", "2 - Areas/Health/Sleep");
// the deepest main folder that holds the note wins
eq("2 - Areas/Health/Logs/2026/Note.md", M, "2 - Areas/Health/Logs", "2 - Areas/Health/Logs/2026");
// a folder whose name only starts the same isn't inside it
eq("2 - Areas/Healthy/Note.md", M, "2 - Areas", "2 - Areas/Healthy");
console.log("main-folders: ok");

// ticks saved in Filter → Folders, carried over as main folders are listed and unlisted
const FOLD = ["Z", "A/E", "A/H", "F", "A", "R"], TOPS = ["A", "F", "R", "Z"];
const carry = (fold, list, seen, off, folders, offs, why) => assert.deepEqual(foldCarry(fold, list, seen, off, () => true), { folders, off: offs }, why);
carry(TOPS, null, null, [], TOPS, [], "nothing saved: all on");
carry(TOPS, ["A", "Z"], null, ["A/E", "Z/."], ["A", "Z"], ["A/E", "Z/."], "nothing listed: as saved; a new top folder waits for its tick, as before");
carry(FOLD, ["A", "R", "Z"], null, [], ["Z", "A/E", "A/H", "A", "R"], [], "listed since: takes a ticked parent's tick");
carry(FOLD, ["R", "Z"], null, [], ["Z", "R"], [], "an unticked parent keeps them off");
carry(FOLD, ["A", "R", "Z"], FOLD, [], ["Z", "A", "R"], [], "unticked once listed: stays off");
carry(FOLD, ["A", "A/E"], ["Z", "A/E", "F", "A", "R"], [], ["A/E", "A/H", "A"], [], "only folders listed since take the tick");
carry(["A/E", "R"], ["A", "R"], null, [], ["A/E", "R"], [], "a parent with nothing left in it still passes on its tick");
carry(["A/E", "A", "R"], ["A", "R"], null, ["A/E"], ["A", "R"], [], "switched off as a subfolder: unticked once listed");
carry(["A/E", "A", "R"], null, null, ["A/E"], ["A", "R"], [], "the same with no ticks saved");
carry(["A/W/C", "A"], ["A"], null, ["A/W"], ["A"], ["A/W"], "under a subfolder switched off: unticked too");
carry(["A/W", "A/W/C", "A"], ["A"], ["A/W", "A"], [], ["A"], [], "takes the nearest group's tick, not the top folder's");
carry(["A", "R"], ["A", "R"], ["A/E", "A", "R"], [], ["A", "R"], ["A/E"], "unlisted while unticked: goes back in switched off");
carry(["A", "R"], ["A/E", "R"], ["A/E", "A/H", "R"], [], ["A", "R"], ["A/H"], "a parent that gets its notes back shows them as they were");
assert.deepEqual(foldCarry(["A"], ["A"], ["A/Gone", "A"], [], () => false).off, [], "a folder that no longer exists leaves nothing behind");
console.log("fold carry: ok");
