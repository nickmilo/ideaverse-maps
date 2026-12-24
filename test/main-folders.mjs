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
const DIRS = ["A", "A/E", "A/H", "A/H/Logs", "A/W", "A/W/C", "F", "P/E", "Z"], TOPS = ["A", "F", "P", "Z"];
const carry = (why, fold, list, seen, off, folders, offs, dirs = DIRS) => assert.deepEqual(foldCarry(fold, list, seen, off, dirs), { folders, off: offs }, why);
carry("nothing saved: all on", TOPS, null, null, [], TOPS, []);
carry("nothing listed: just as saved, a new top folder waiting for its tick", TOPS, ["A", "Z"], null, ["A/E", "Z/."], ["A", "Z"], ["A/E", "Z/."]);
carry("same groups: just as saved", ["Z", "A/E", "A", "F", "P"], ["Z", "A"], ["Z", "A/E", "A", "F", "P"], ["A/H"], ["Z", "A"], ["A/H"]);
carry("listed: shows if its parent did", ["Z", "A/E", "A", "F", "P"], ["A", "Z"], null, [], ["Z", "A/E", "A"], []);
carry("listed under an unticked parent: off", ["Z", "A/E", "A", "F", "P"], ["F", "Z"], null, [], ["Z", "F"], []);
carry("listed after being switched off: unticked", ["A/E", ...TOPS], ["A"], null, ["A/E"], ["A"], []);
carry("the same with no ticks saved", ["A/E", ...TOPS], null, null, ["A/E"], TOPS, []);
carry("listed under a subfolder switched off: unticked", ["A/W/C", ...TOPS], ["A"], null, ["A/W"], ["A"], ["A/W"]);
carry("listed under an unticked main folder: unticked, whatever the top folder is", ["A/W", "A/W/C", ...TOPS], ["A"], ["A/W", ...TOPS], [], ["A"], []);
carry("a parent with nothing left passes on its tick", ["P/E", "A", "F", "Z"], ["P"], null, [], ["P/E"], []);
carry("and gets it back", TOPS, ["P/E"], ["P/E", "A", "F", "Z"], [], ["P"], []);
carry("unlisted while unticked: switched off", TOPS, ["A"], ["A/E", ...TOPS], [], ["A"], ["A/E"]);
carry("unlisted while only it showed: only it still does", TOPS, ["A/H"], ["A/H", ...TOPS], ["A/H/Logs"], ["A"], ["A/.", "A/E", "A/H/Logs", "A/W"]);
carry("unlisted under a subfolder switched off: it still shows", TOPS, ["A", "A/W/C"], ["A/W/C", ...TOPS], ["A/W"], ["A"], ["A/W/."]);
carry("with every group ticked, a new top folder is too", ["A/E", ...TOPS, "New"], ["A/E", ...TOPS], ["A/E", ...TOPS], [], ["A/E", ...TOPS, "New"], [], [...DIRS, "New"]);
console.log("fold carry: ok");
