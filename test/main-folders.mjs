// node test/main-folders.mjs: the folder group each note belongs to (Settings → Main folders)
import assert from "node:assert/strict";
import { folderGroup, foldFill } from "../src/scan.js";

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

// ticks saved in Filter → Folders before a folder was lifted out of its parent
const FOLD = ["Z", "A/E", "A/H", "F", "A", "R"];
assert.deepEqual(foldFill(FOLD, ["A", "R", "Z"], null), ["Z", "A/E", "A/H", "A", "R"], "lifted folders take a ticked parent's tick");
assert.deepEqual(foldFill(FOLD, ["R", "Z"], null), ["Z", "R"], "an unticked parent keeps them off");
assert.deepEqual(foldFill(FOLD, ["A", "R", "Z"], FOLD), ["Z", "A", "R"], "once met, an unticked lifted folder stays off");
assert.deepEqual(foldFill(FOLD, ["A", "A/E"], ["Z", "A/E", "F", "A", "R"]), ["A/E", "A/H", "A"], "only the folders the list never met take the tick");
assert.deepEqual(foldFill(["A/E", "R"], ["A", "R"], null), ["A/E", "R"], "a parent with nothing left in it still passes on its tick");
console.log("fold fill: ok");
