import { PluginSettingTab, Setting, TFolder, debounce, normalizePath } from "obsidian";
import { DEFAULTS, dateKeys, isTag, statusSet } from "./scan.js";
import { BaseQ } from "./baseq.js";
import { FieldSuggest, VaultNames, closeLists, notIn } from "./suggest.js";
import { setSavedFolder } from "./savedfile.js";

const list = v => String(v || "").split(/[\n,]/).map(s => s.trim()).filter(Boolean).map(s => isTag(s) ? s.replace(/\/+$/, "") : normalizePath(s)).filter(s => s && s !== "/");   // folders, and #tags kept as written
const one = v => { const s = String(v || "").trim(), f = s ? normalizePath(s) : ""; return f === "/" ? "" : f; };   // one folder, its name kept whole (commas too)
const words = v => v.split(",").map(x => x.trim()).filter(Boolean);
const place = v => isTag(v.trim()) ? v.trim().replace(/\/+$/, "") : one(v);   // one #tag or folder
const LINES = /[\n,]/, COMMAS = /,/;

/** Sensible first-run settings, read from the vault's folders and note names. */
export function detectDefaults(app) {
  const folders = app.vault.getAllLoadedFiles().filter(f => f instanceof TFolder && f.path !== "/");
  const names = new Set(app.vault.getMarkdownFiles().map(f => f.basename.toLowerCase()));
  return {
    homeNotes: ["Home", "Home Base", "Home Pro"].filter(h => names.has(h.toLowerCase())),
    mapFolders: folders.filter(f => f.name.toLowerCase() === "maps").map(f => f.path),
  };
}

/** The settings tab: one list of settings (getSettingDefinitions), which Obsidian 1.13+ draws with a page for each big section and offers in its
    settings search, and display() draws as one long page on older versions. Obsidian also asks for the list as the plugin loads, before the vault
    is ready, so only a row's render() may read the settings: reading them the first time looks through the vault for defaults. */
export class MapsSettingTab extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; this.keep = debounce(() => this.flush(), 400, true); }

  /** A setting you're still typing or dragging: saved once you pause. Until then a Sync read keeps what you just set. */
  changed(key) { (this.plugin.unsavedSettings ||= new Set()).add(key); this.keep(); }
  /** Save what changed() is waiting on. */
  flush() { if (this.plugin.unsavedSettings) void this.plugin.saveSettings(); }
  /** The Folder and tag emojis field goes away: save what was typed there and stop listening to the saved views. */
  leaveEmojis() { const off = this.offEmojis; this.offEmojis = null; if (off) off(); }
  hide() { closeLists(); this.leaveEmojis(); this.keep.run(); super.hide(); }   // run: only if a save is still waiting

  /** Obsidian calls this each time it thinks data.json changed outside the app, and the plugin's own quick saves can look like that. Drawing the
      tab again takes the field you're typing in away, so it's done only when redraw() says the settings really changed. */
  update() { if (this.settingItems && this.settingItems.length && !this.stale) return; this.stale = false; closeLists(); this.drawing = true; try { super.update?.(); } finally { this.drawing = false; } }
  redraw() { if (super.update) { this.stale = true; this.update(); } else if (this.containerEl.isConnected) this.display(); }

  /** Obsidian before 1.13: the same settings on one page, with a heading for each section. */
  display() {
    const { containerEl } = this, head = name => new Setting(containerEl).setName(name).setHeading();
    this.leaveEmojis(); closeLists(); containerEl.empty();
    const put = defs => { for (const d of defs) {
      if (d.type === "page") { if (!d.items.some(x => x.type === "group")) head(d.name); put(d.items); }
      else if (d.type === "group") { if (d.items.some(x => x.type !== "page")) head(d.heading); put(d.items); }
      else d.render(new Setting(containerEl).setName(d.name).setDesc(d.desc)); } };
    put(this.getSettingDefinitions());
  }

  getSettingDefinitions() {
    const p = this.plugin, S = () => p.settings;
    const again = () => { p.setDirty(); p.graph = null; }, save = async key => { await p.saveSettings(key); again(); };
    const has = new VaultNames(this.app);
    const row = (name, desc, render) => ({ name, desc, render: st => { const off = render(st); return typeof off === "function" ? off : undefined; } });   // render may return what to do when the row goes away
    const page = (name, desc, items) => ({ type: "page", name, desc, items }), group = (heading, items) => ({ type: "group", heading, items });
    // a line under a field naming what it holds that isn't in the vault
    const warn = (st, text) => { let el = st.descEl.querySelector(".ivm-miss"); if (!el) el = st.descEl.createDiv({ cls: "ivm-miss mod-warning" }); el.setText(text); };
    const missing = l => l.length ? `Not found in this vault: ${l.join(", ")}` : "";
    // a field that offers choices() as you type (one per entry when it holds a list split by sep), saves with set(text), and shows what check() says is wrong
    const field = (name, desc, { area, hint, value, set, choices, sep, check, shown, whole }) => row(name, desc, st => { let last = value(), box; const change = v => { last = v; set(v); warn(st, check(st)); }, done = () => { if (!this.drawing && box.getValue() !== last) change(box.getValue()); };   // whole: saved once you leave it, press Enter or pick a match, not as you type (nor when you switch to another window, or the tab is drawn again)
      st[area ? "addTextArea" : "addText"](c => { box = c.setPlaceholder(hint).setValue(value()); if (whole) for (const on of ["change", "blur"]) c.inputEl.addEventListener(on, () => { if (c.inputEl.ownerDocument.hasFocus()) done(); }); else c.onChange(change); new FieldSuggest(this.app, c.inputEl, choices, change, sep); });
      warn(st, check(st)); return whole ? done : shown && shown(st, () => warn(st, check(st))); });
    const set = (key, read, then = again) => v => { S()[key] = read(v); this.changed(key); then(); }, quiet = () => {};   // quiet: read when it's needed, so nothing to do now
    const remount = debounce(() => { if (p.remountMaps) p.remountMaps(); }, 1000, true);
    // folders and #tags (a tag counts if it or a tag nested under it is used)
    const places = () => [...has.folders(), ...(has.tags() || [])];
    const lost = l => { const tags = has.tags(); return [...notIn(l.filter(v => !isTag(v)), has.folders()), ...(tags ? notIn(l.filter(isTag), tags) : [])]; };
    const folderList = (name, desc, key) => field(name, desc, { area: true, hint: "Folder/path or #tag, one per line", value: () => (S()[key] || []).join("\n"), set: set(key, list), choices: places, sep: LINES,
      check: () => missing(lost(S()[key] || [])) });
    const folderOne = (name, desc, key) => field(name, desc, { hint: "Folder/path", value: () => S()[key] || "", set: set(key, one), choices: () => has.folders(), check: () => missing(S()[key] ? notIn([S()[key]], has.folders()) : []) });
    // property names, split by commas; the names the plugin starts with don't count as missing
    const props = (name, desc, key, def, { hint, now, then, numbers } = {}) => field(name, desc, { hint: hint || def.join(", "), value: () => (now ? now() : S()[key] && S()[key].length ? S()[key] : def).join(", "),
      set: set(key, v => { const l = words(v); return l.length ? l : def; }, then), choices: () => has.props(numbers), sep: COMMAS, check: () => missing(notIn(S()[key] || [], [...has.props(), ...def, ...(DEFAULTS[key] || [])])) });
    const fileOne = (name, desc, key, hint, ...ext) => field(name, desc, { hint, value: () => S()[key] || "", set: set(key, one, quiet), choices: () => has.files(...ext), check: () => missing(S()[key] && !has.isFile(S()[key]) ? [S()[key]] : []) });
    const toggle = (name, desc, value, key) => row(name, desc, st => { st.addToggle(t => t.setValue(value()).onChange(async v => { S()[key] = v; await save(key); })); });

    const onMap = page("What's on the map", "Folders and tags to leave out, and dates.", [
      folderList("Leave out", "Folders or #tags left off the map entirely (templates, system folders).", "exclude"),
      folderOne("Archive folder", "An old archive shown as its own layer. Its links never lift notes outside it.", "archive"),
      folderOne("Hidden until picked", "A folder that's on the map but switched off by default, and never scored against the rest (for example, imported learning packs).", "packs"),
      folderList("Big maps only", "Private folders or #tags: only their maps (Level 3 and up) appear.", "privateFolders"),
      props("Date property", "The property that says when a note was made, in any capitalization (created, Created, CREATED). The first one a note has wins; the list starts with the common names (created, createdAt, date created… and date last), and you can add your own or reorder them. Reads 2024-05-01, [[2024-05-01]], 2024-05-01T09:30, May 1, 2024 and more; a month or year alone (2024-05, 2024) counts as its first day. Rescan after changing.", "dateProps", ["created"], { hint: "created, createdAt, date created", now: () => dateKeys(S()), then: quiet }),
      toggle("Dates from files", "A note with no date property and no date in its name is placed by when its file was made. File dates change when notes are copied, synced, restored or checked out with git; if that's your vault, turn this off and list your own date property above instead.", () => S().fileDates !== false, "fileDates"),
      toggle("Markdown links", "Also count markdown-style links to notes, [text](folder/Note.md), the kind some tools write. Off by default: most vaults link with [[wikilinks]].", () => !!S().mdLinks, "mdLinks") ]);

    const colls = () => has.linkedFrom(S().collectionProps && S().collectionProps.length ? S().collectionProps : ["collections"]);
    const levels = page("Idea Emergence levels", "Home notes, and what counts as a map.", [
      field("Home notes", "Always Level 5. Note names or #tags, one per line.", { area: true, hint: "Home", value: () => (S().homeNotes || []).join("\n"), set: set("homeNotes", list), sep: LINES,
        choices: () => [...has.noteNames(), ...(has.tags() || [])], check: () => { const l = S().homeNotes || []; return missing([...notIn(l.filter(v => !isTag(v)), has.noteNames()), ...lost(l.filter(isTag))]); } }),
      folderList("Map folders and tags", "Every note in these folders, or tagged with one of these #tags (or a tag nested under it, #map/draft), counts as a map (Level 3 or higher). Notes with MOC in the title, or made mostly of links, count too.", "mapFolders"),
      field("Map collections", "Notes listed in these collections (Property names → Collections) count as maps.", { hint: "Maps, Views", value: () => (S().mapCollections || []).join(", "), set: set("mapCollections", list), choices: () => colls(), sep: COMMAS,
        check: () => missing(notIn(S().mapCollections || [], [...colls(), ...DEFAULTS.mapCollections])) }),
      row("Level 5 seats", "How many top-scoring notes join the home notes at Level 5. 0 scales with the size of the vault.", st => { const put = set("l5Top", v => { const n = parseInt(v, 10); return isFinite(n) && n > 0 ? n : 0; }); st.addText(t => t.setPlaceholder("0").setValue(String(S().l5Top || 0)).onChange(put)); }) ]);

    // the names this vault uses for up, related, collections and rank (any capitalization; a note may use any name in a list)
    const names = page("Property names", "Up, Related, Collections, Rank, and properties to plot.", [
      props("Up", "The property that links a note up to its parent maps. Comma-separated if your notes use more than one name. Rescan after changing.", "upProps", ["up"]),
      props("Related", "The property that links a note sideways to related notes.", "relatedProps", ["related"]),
      props("Collections", "The property that lists the collections a note belongs to (for example collections, or collection). Idea Emergence levels → Map collections reads it.", "collectionProps", ["collections"]),
      props("Rank", "A number property that ranks notes (the first name a note has wins).", "rankProps", ["rank"], { numbers: true }),
      field("Properties to plot", "Number properties offered under By → More… (comma-separated), for example year, rating, pages. Each becomes an axis: notes line up left to right by its value. Rescan after changing.", { hint: "year, rating", value: () => (S().axisProps || ["year"]).join(", "), set: set("axisProps", words, quiet), choices: () => has.props(true), sep: COMMAS,
        check: () => missing(notIn(S().axisProps || [], [...has.props(), ...DEFAULTS.axisProps])) }) ]);

    const looks = page("Tags and emojis", "Status tags, and emojis for your notes.", [
      group("Tags", [field("Status tags", "The last part of a nested tag that marks a status, like 🟥 or done. When Treemap, Bookshelf or Chord show nested tags, #input/video/🟥 then groups with #input/video instead of getting its own box. One per line; a # is optional.", { area: true, hint: "🟥\n🟨\n🟩", value: () => (S().statusTags || []).join("\n"),
        set: set("statusTags", v => v.split(LINES).map(x => x.trim()).filter(Boolean), remount), choices: () => has.tagEnds(), sep: LINES,
        check: () => missing(has.tags() ? (S().statusTags || []).filter(v => notIn([...statusSet([v])], has.tagEnds()).length) : []) })]),
      group("Emoji labels", this.emojis(field, row, set, has, lost, missing, warn, quiet, remount))]);

    const planet = page("PKM Planet", "Full-size images from your vault.", [
      fileOne("Map image", "A full-size PKM Planet image in your vault (PNG, JPG or WebP). Left empty, the map uses the smaller image built into the plugin.", "planetImage", "Folder/PKM Planet.png", "png", "jpg", "jpeg", "webp"),
      fileOne("Creator's Continent image", "The far side of the PKM Planet globe: a full-size Creator's Continent image in your vault (PNG, JPG or WebP). Left empty, the globe uses the smaller image built into the plugin.", "creatorImage", "Folder/Creator's Continent.png", "png", "jpg", "jpeg", "webp") ]);

    return [
      row("Rescan", "Changes here take effect on the next scan. The map also offers a rescan when notes change.", st => { st.addButton(b => b.setButtonText("Rescan now").setCta().onClick(() => { void p.rescan(); })); }),
      group("Your notes", [onMap, levels, names]), group("The maps", [looks, planet]), group("Finding your way", [
        // filled in with the note it heads for now, so it's clear what goes here
        field("Way home note", "The note Display → Show the way home heads for, unless you pick another on the map. A note name (or its path). Left empty, it's your first home note.", { hint: "Home", value: () => S().wayHome || (S().homeNotes || []).find(h => !isTag(h)) || "Home", set: set("wayHome", v => v.trim(), quiet), choices: () => has.notes(),
          check: () => { const w = (S().wayHome || "").replace(/\.md$/i, ""); return missing(w && notIn([w], [...has.noteNames(), ...has.files("md").map(f => f.replace(/\.md$/i, ""))]).length ? [S().wayHome] : []); } }),
        field("Saved views folder", "The folder that keeps your saved views and tours (one JSON file, updated as you save). Left empty, the map asks before your first save. Use / for the vault root. Each folder has its own views: one with no views file starts with a copy of yours, and one that has a file opens that. Pick the old folder again to go back.", { hint: "Folder/path", value: () => S().viewsFolder || "", whole: true, set: v => { const f = v.trim() === "/" ? "/" : one(v); if (f !== (S().viewsFolder || "")) void setSavedFolder(p, f); }, choices: () => ["/", ...has.folders()],
          check: () => S().viewsFolder && S().viewsFolder !== "/" && notIn([S().viewsFolder], has.folders()).length ? `Not found in this vault: ${S().viewsFolder}. Your next save makes it.` : "" }) ]) ];
  }

  /** Emoji labels, in the order the maps look: emojis written out for folders and tags, the ones in a note's tags, then a base and the column in it that holds them. */
  emojis(field, row, set, has, lost, missing, warn, quiet, remount) {
    const p = this.plugin, s = () => p.settings; let colSt = null;
    const cols = async () => { const f = s().emojiBase ? null : this.app.vault.getFiles().find(x => x.extension === "base" && x.basename.toLowerCase() === "recents"), path = s().emojiBase || (f ? f.path : "");   // the base the map will read
      return path ? await (p.baseQ || (p.baseQ = new BaseQ(this.app))).columns(path) : null; };
    // a plain name may be any property, in the base or not; only a formula. (or file. or note.) name can be known to be wrong
    const checkCol = async () => { const st = colSt; if (!st) return; const all = await cols(), c = s().emojiCol || ""; if (st === colSt) warn(st, all && /^(formula|file|note)\./.test(c) && !all.includes(c) ? `Not a column the maps can read in this base: ${c}` : ""); };
    return [this.writtenEmojis(row, has, lost, missing, warn),
      row("Emojis from tags", "A note with none written out above takes the emoji in its own tags, like 🗃️ for #🗃️Zettel. The first tag with an emoji counts, and in a nested tag the deepest level: 🎥 for #💾Input/🎥Video. Status tags are skipped.", st => { st.addToggle(t => t.setValue(s().tagEmojis === true).onChange(set("tagEmojis", v => v, remount))); }),
      field("Base", "A base with a column of emojis per note (a formula that picks one, say), for notes that get none from the settings above. Empty: a base called Recents, if there is one.", { hint: "Atlas/Bases/Recents.base", value: () => s().emojiBase || "", choices: () => has.files("base"),
        set: set("emojiBase", v => v.trim(), () => { void checkCol(); }), check: () => missing(s().emojiBase && !has.isFile(s().emojiBase) ? [s().emojiBase] : []) }),
      field("Column", "The column to read, like formula.✨ or a property name. Empty: the first column of the base's first view.", { hint: "formula.✨", value: () => s().emojiCol || "", choices: cols, set: set("emojiCol", v => v.trim(), quiet), check: st => { colSt = st; void checkCol(); return ""; }, shown: () => () => { colSt = null; } })];
  }

  /** Folder and tag emojis: one per line, a folder or #tag then its emoji. They're kept with the saved views, not in the settings, so this field reads, saves and hears of changes there, as an open map does. */
  writtenEmojis(row, has, lost, missing, warn) {
    const saved = this.plugin.saved, now = () => saved.get().emojis, text = o => Object.keys(o).sort((a, b) => a.localeCompare(b)).map(f => `${f}: ${o[f]}`).join("\n");
    const low = x => x.toLowerCase(), at = (o, f) => f in o ? f : Object.keys(o).find(k => low(k) === low(f));   // at: how the saved emojis write this name
    const emoji = v => { const g = [...new Intl.Segmenter().segment(v.trim())][0], e = g ? g.segment : ""; return /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(e) ? e : ""; };
    const read = v => { const all = [...has.folders(), ...(has.tags() || [])], map = new Map(), bad = [], half = new Set(); for (const l of v.split("\n").map(x => x.trim()).filter(Boolean)) { const i = l.lastIndexOf(":"), f = place(l.slice(0, Math.max(i, 0))), e = emoji(l.slice(i + 1));
      if (i > 0 && f && e) map.set(all.includes(f) ? f : all.find(x => x.toLowerCase() === f.toLowerCase()) || f, e); else { bad.push(l); half.add(low(i > 0 ? f : place(l))); } } return { map, bad, half }; };   // the map looks a folder up by its exact name
    return row("Folder and tag emojis", "An emoji for every note in a folder or with a #tag. One per line, like Areas: 🌱 or #recipe: 🍲. A tag's wins over a folder's, a nested one's over the one above it, and an emoji that starts a note's name over them all. Kept with your saved views.", st => { this.leaveEmojis(); let box, last = text(now());
      const check = () => { const { map, bad } = read(box.getValue()), gone = lost([...map.keys()]); warn(st, [missing(gone), bad.length ? `Not a folder or #tag and an emoji: ${bad.join(", ")}` : ""].filter(Boolean).join(". ")); };
      const refresh = () => { if (box.getValue() !== last) return;   // you're in the middle of typing
        const o = now(), { map } = read(last); if (map.size !== Object.keys(o).length || [...map].some(([f, e]) => o[f] !== e)) box.setValue(last = text(o)); check(); };
      const done = () => { const v = box.getValue(); if (v === last) return; const was = read(last).map, { map: is, half } = read(v), o = now(); last = v;   // only the lines you changed, so what came in from another device meanwhile stays; a line without its emoji yet keeps the old one
        for (const f of was.keys()) if (!is.has(f) && !half.has(low(f))) delete o[at(o, f)]; for (const [f, e] of is) if (was.get(f) !== e) { const k = at(o, f); if (k && k !== f) delete o[k]; o[f] = e; } saved.put({ emojis: o }, refresh); refresh(); };
      st.addTextArea(c => { box = c.setPlaceholder("Areas: 🌱\n#recipe: 🍲").setValue(last); for (const on of ["change", "blur"]) c.inputEl.addEventListener(on, () => { if (c.inputEl.ownerDocument.hasFocus()) done(); }); new FieldSuggest(this.app, c.inputEl, () => [...has.folders(), ...(has.tags() || [])].map(f => f + ": "), () => {}, /\n/); });
      check(); void saved.open(refresh); const off = this.offEmojis = () => { done(); saved.close(refresh); };
      return () => { if (this.offEmojis === off) this.leaveEmojis(); }; });
  }
}
