// node test/main-folders.mjs: the folder group each note belongs to (Settings → Main folders)
import assert from "node:assert/strict";
import { folderGroup } from "../src/scan.js";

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
