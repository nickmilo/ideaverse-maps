import { ExtraButtonComponent, Notice, PluginSettingTab, Setting, SliderComponent, TFolder, TextComponent, debounce, normalizePath } from "obsidian";
import { DEFAULTS, dateKeys, isTag } from "./scan.js";
import { BaseQ } from "./baseq.js";
import { LEAN_MAX, SENSE_DEFAULTS, leanName, readSense, suggestLean } from "./sense.js";
import { FieldSuggest, VaultNames, closeLists, notIn } from "./suggest.js";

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
  hide() { closeLists(); this.keep.run(); super.hide(); }   // run: only if a save is still waiting

  /** Obsidian calls this each time it thinks data.json changed outside the app, and the plugin's own quick saves can look like that. Drawing the
      tab again takes the field you're typing in away, so it's done only when redraw() says the settings really changed. */
  update() { if (this.settingItems && this.settingItems.length && !this.stale) return; this.stale = false; closeLists(); super.update?.(); }
  redraw() { if (super.update) { this.stale = true; this.update(); } else if (this.containerEl.isConnected) this.display(); }

  /** Obsidian before 1.13: the same settings on one page, with a heading for each section. */
  display() {
    const { containerEl } = this, head = name => new Setting(containerEl).setName(name).setHeading();
    closeLists(); containerEl.empty();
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
    const field = (name, desc, { area, hint, value, set, choices, sep, check, shown }) => row(name, desc, st => { const change = v => { set(v); warn(st, check(st)); };
      st[area ? "addTextArea" : "addText"](c => { c.setPlaceholder(hint).setValue(value()).onChange(change); new FieldSuggest(this.app, c.inputEl, choices, change, sep); });
      warn(st, check(st)); return shown && shown(st, () => warn(st, check(st))); });
    const set = (key, read, then = again) => v => { S()[key] = read(v); this.changed(key); then(); }, quiet = () => {};   // quiet: read when it's needed, so nothing to do now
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

    const emojis = page("Emoji labels", "An emoji for each note, from a base.", this.emojis(field, set, has, missing, warn, quiet));
    const sense = page("Sensemakers", "Where each kind of note leans.", this.sensemakers(row, { has, lost, missing }));
    const planet = page("PKM Planet", "Full-size images from your vault.", [
      fileOne("Map image", "A full-size PKM Planet image in your vault (PNG, JPG or WebP). Left empty, the map uses the smaller image built into the plugin.", "planetImage", "Folder/PKM Planet.png", "png", "jpg", "jpeg", "webp"),
      fileOne("Creator's Continent image", "The far side of the PKM Planet globe: a full-size Creator's Continent image in your vault (PNG, JPG or WebP). Left empty, the globe uses the smaller image built into the plugin.", "creatorImage", "Folder/Creator's Continent.png", "png", "jpg", "jpeg", "webp") ]);

    return [
      row("Rescan", "Changes here take effect on the next scan. The map also offers a rescan when notes change.", st => { st.addButton(b => b.setButtonText("Rescan now").setCta().onClick(() => { void p.rescan(); })); }),
      group("Your notes", [onMap, levels, names]), group("The maps", [emojis, sense, planet]), group("Finding your way", [
        // filled in with the note it heads for now, so it's clear what goes here
        field("Way home note", "The note Display → Show the way home heads for, unless you pick another on the map. A note name (or its path). Left empty, it's your first home note.", { hint: "Home", value: () => S().wayHome || (S().homeNotes || []).find(h => !isTag(h)) || "Home", set: set("wayHome", v => v.trim(), quiet), choices: () => has.notes(),
          check: () => { const w = (S().wayHome || "").replace(/\.md$/i, ""); return missing(w && notIn([w], [...has.noteNames(), ...has.files("md").map(f => f.replace(/\.md$/i, ""))]).length ? [S().wayHome] : []); } }),
        field("Saved views folder", "The folder that keeps your saved views and tours (one JSON file, updated as you save). Left empty, the map asks before your first save. Use / for the vault root.", { hint: "Folder/path", value: () => S().viewsFolder || "", set: set("viewsFolder", v => v.trim() === "/" ? "/" : one(v), quiet), choices: () => ["/", ...has.folders()],
          check: () => S().viewsFolder && S().viewsFolder !== "/" && notIn([S().viewsFolder], has.folders()).length ? `Not found in this vault: ${S().viewsFolder}. Your next save makes it.` : "" }) ]) ];
  }

  /** Emoji labels: a base, and the column in it that holds the emojis. */
  emojis(field, set, has, missing, warn, quiet) {
    const p = this.plugin, s = () => p.settings; let colSt = null;
    const cols = async () => { const f = s().emojiBase ? null : this.app.vault.getFiles().find(x => x.extension === "base" && x.basename.toLowerCase() === "recents"), path = s().emojiBase || (f ? f.path : "");   // the base the map will read
      return path ? await (p.baseQ || (p.baseQ = new BaseQ(this.app))).columns(path) : null; };
    // a plain name may be any property, in the base or not; only a formula. (or file. or note.) name can be known to be wrong
    const checkCol = async () => { const st = colSt; if (!st) return; const all = await cols(), c = s().emojiCol || ""; if (st === colSt) warn(st, all && /^(formula|file|note)\./.test(c) && !all.includes(c) ? `Not a column the maps can read in this base: ${c}` : ""); };
    return [field("Base", "A base with a column of emojis per note (a formula that picks one by folder, say). Linear Calendar can show them beside the dots. Empty: a base called Recents, if there is one.", { hint: "Atlas/Bases/Recents.base", value: () => s().emojiBase || "", choices: () => has.files("base"),
        set: set("emojiBase", v => v.trim(), () => { void checkCol(); }), check: () => missing(s().emojiBase && !has.isFile(s().emojiBase) ? [s().emojiBase] : []) }),
      field("Column", "The column to read, like formula.✨ or a property name. Empty: the first column of the base's first view.", { hint: "formula.✨", value: () => s().emojiCol || "", choices: cols, set: set("emojiCol", v => v.trim(), quiet), check: st => { colSt = st; void checkCol(); return ""; }, shown: () => () => { colSt = null; } })];
  }

  /** Settings → Sensemakers: a row per tag or folder with a slider each way, and how strongly each kind of clue counts. An open map follows the sliders. */
  sensemakers(row, { has, lost, missing }) {
    const p = this.plugin, s = () => p.settings; let lean = [], draw = () => {};   // lean: the rows as shown
    const show = debounce(() => p.resenseMaps(), 60, false), changed = key => { this.changed(key); show(); };
    const slider = (el, label, [lo, hi, step], value, set) => { const c = new SliderComponent(el).setLimits(lo, hi, step).setValue(value).setDynamicTooltip(); c.sliderEl.setAttr("aria-label", label);
      c.sliderEl.addEventListener("input", () => set(c.getValue())); c.onChange(set); return c; };   // input: while it's dragged, on every Obsidian version

    const says = ["Give a #tag or folder a row and drag its sliders. An open Sensemakers map moves as you do; no rescan needed.",
      "A note takes the first row that covers it, so move the more important rows up. A nested tag or folder beats the one above it. Notes no row covers go by the ACE folders, collections and maps."];
    const store = () => { s().senseLean = lean; changed("senseLean"); };
    const drawIn = (list, focus) => { list.empty(); lean.forEach((r, i) => {
      const el = list.createDiv({ cls: "ivm-lean" }), top = el.createDiv({ cls: "ivm-lean-top" }), name = new TextComponent(top).setPlaceholder("#tag or Folder/path").setValue(r.on), miss = createDiv({ cls: "ivm-miss mod-warning" });
      const spot = top.createSpan({ cls: "ivm-lean-q" }), sync = () => spot.setText(leanName(r)), check = () => { const gone = r.on && (isTag(r.on) ? lost([r.on]).length : !has.folders().includes(r.on)); miss.setText(gone ? missing([r.on]) : ""); };
      const on = v => { r.on = place(v); check(); store(); }; name.onChange(on); name.inputEl.setAttr("aria-label", "Tag or folder"); new FieldSuggest(this.app, name.inputEl, () => [...(has.tags() || []), ...has.folders()], on);
      const btn = (icon, tip, act) => new ExtraButtonComponent(top).setIcon(icon).setTooltip(tip).onClick(act);
      btn("arrow-up", "Move up", () => { if (i) { lean.splice(i - 1, 0, ...lean.splice(i, 1)); draw(); store(); } }).setDisabled(!i);
      btn("trash-2", "Remove", () => { lean.splice(i, 1); draw(); store(); });
      for (const [k, lo, hi] of [["x", "Reflection", "Expression"], ["y", "Bottom-up", "Top-down"]]) { const line = el.createDiv({ cls: "ivm-lean-ax" }); line.createSpan({ text: lo });
        slider(line, `${lo} to ${hi}`, [-LEAN_MAX, LEAN_MAX, 1], r[k], v => { if (r[k] === v) return; r[k] = v; sync(); store(); }); line.createSpan({ text: hi }); }
      el.append(miss); sync(); check(); if (focus === i) name.inputEl.focus(); }); };
    const kinds = row("Where each kind of note leans", says.join(" "), st => { st.descEl.empty(); st.descEl.addClass("ivm-steps"); for (const text of says) st.descEl.createDiv({ text });
      for (const old of st.settingEl.querySelectorAll(".ivm-leans")) old.remove();   // Obsidian draws again into the same row, and clears only its own parts
      st.settingEl.addClass("ivm-lean-item"); const list = st.settingEl.createDiv({ cls: "ivm-leans" }); lean = readSense(s()).lean; draw = focus => drawIn(list, focus); draw(); });
    const add = row("Add rows", "Suggest rows adds one for each common kind of note your tags or top folders name, like zettels, maps, projects and sources, and leaves your own rows as they are.", st => { st
      .addButton(b => b.setButtonText("Add a row").onClick(() => { lean.push({ on: "", x: 0, y: 0 }); draw(lean.length - 1); store(); }))
      .addButton(b => b.setButtonText("Suggest rows").setCta().onClick(() => { const next = suggestLean(lean, has.tags() || [], has.topFolders()), more = next.length - lean.length;
        new Notice(more ? `Added ${more} row${more === 1 ? "" : "s"}` : "No other common kinds of notes found in your tags or top folders"); if (more) { lean.splice(0, lean.length, ...next); draw(); store(); } })); });

    const pct = v => Math.round(v * 100) + "%", strong = (name, desc, key, part, hi) => row(name, desc, st => { const now = readSense(s())[part], val = st.controlEl.createSpan({ cls: "ivm-pct", text: pct(now) });
      const set = v => { val.setText(pct(v / 100)); if (s()[key] === v / 100) return; s()[key] = v / 100; changed(key); }, c = slider(st.controlEl, name, [0, hi, 5], now * 100, set);
      st.addExtraButton(b => b.setIcon("rotate-ccw").setTooltip(`Back to ${pct(SENSE_DEFAULTS[key])}`).onClick(() => { c.setValue(SENSE_DEFAULTS[key] * 100); set(SENSE_DEFAULTS[key] * 100); })); });
    return [kinds, add, strong("How it's written", "How much a note's own clues move it from its row: headings, lists and links (against your usual note), checkboxes, dates, questions, first-person writing. 0% goes by your rows alone.", "senseWriting", "writing", 200),
      strong("Pull toward linked notes", "How far each note is drawn toward the notes it's linked with. It gives a note with few clues of its own a place.", "sensePull", "pull", 100),
      strong("Even spacing", "Spreads crowded notes apart by how they rank against your other notes. No note changes sides. At 0%, distance from the center shows only how strong a note's clues are.", "senseSpread", "spread", 100)];
  }
}
