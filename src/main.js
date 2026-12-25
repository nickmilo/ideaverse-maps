import { Platform, Plugin, TFile, normalizePath } from "obsidian";
import { MapView, VIEW_TYPE } from "./view.js";
import { registerBases } from "./bases.js";
import { registerEmbeds } from "./embed.js";
import { registerLinkColors } from "./linkcolor.js";
import { registerDeck } from "./deck.js";
import { MapsSettingTab, detectDefaults } from "./settings.js";
import { setCover } from "./spot.js";
import { DEFAULTS, EXTRACT_VERSION, graphGroups, scanVault } from "./scan.js";

export default class IdeaverseMapsPlugin extends Plugin {
  async onload() {
    const saved = (await this.loadData()) || {};
    this.data = { settings: saved.settings || null, state: saved.state || {} };
    setCover(this.data.state["iv-cover"] === true);   // Book cover shapes, for the panes too, before any map opens (0.9.149)
    this.graph = null;          // the last scan, shared by every open map
    this.dirty = false;         // notes changed since the last scan

    // extensions (0.9.147): another plugin, an expansion pack's, registers hooks here; open maps remount to pick them up. See docs/extensions.md
    this.exts = [];
    this.graphGen = 0; this.recolor = new Set();   // Color notes by → Graph view groups: the latest read of graph.json, and each open map's recolor
    const remountMaps = () => { for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof MapView && leaf.view.map) void leaf.view.reload(); for (const v of this.basesViews || []) if (v.map) void v.reload(); };
    this.remountMaps = remountMaps;   // also when Folder colors change
    this.api = { version: 1, register: ext => { this.exts.push(ext); remountMaps(); return () => { this.exts = this.exts.filter(e => e !== ext); remountMaps(); }; } };
    this.registerView(VIEW_TYPE, leaf => new MapView(leaf, this));
    this.addRibbonIcon("orbit", "Open Maps of the Ideaverse", () => { void this.openMap(); });
    this.addCommand({ id: "open", name: "Open map", callback: () => { void this.openMap(); } });
    // only offered while a map is open
    this.addCommand({ id: "follow", name: "Toggle follow note", checkCallback: checking => {
      const maps = this.app.workspace.getLeavesOfType(VIEW_TYPE).map(l => l.view).filter(v => v instanceof MapView && v.map);
      if (!maps.length) return false;
      if (!checking) for (const v of maps) v.map.toggleFollow();
      return true; } });
    // open the note you're on in a map, in the primary note (0.8.27; hotkey them in Settings → Hotkeys)
    for (const [id, name, which] of [["open-in-emergence", "Open note in Emergence", "emergence"], ["open-in-starfield", "Open note in Starfield", "stars"]])
      this.addCommand({ id, name, checkCallback: checking => { const f = this.app.workspace.getActiveFile(); if (!f || f.extension !== "md") return false;
        if (!checking) void this.openNoteIn(f.path, which); return true; } });
    this.addCommand({ id: "rescan", name: "Rescan the vault", callback: () => { void this.rescan(); } });
    this.addSettingTab(new MapsSettingTab(this.app, this));
    registerBases(this);   // the map as a view inside any base (Obsidian 1.10+)
    registerLinkColors(this);   // every link in every note colored by Idea Emergence, when Display asks (0.8.234)
    /* the dev layout (⌘⌥⌃K) is retired (0.8.351): its saved menu layout is cleared, so the maps menu is the default for everyone: Emergence, Ideaverse, Starfield, Calendar */
    for (const k of ["iv-devlayout", "iv-devon"]) if (this.store.get(k) != null) this.store.set(k, undefined);
    /* on a phone Obsidian shows only the active pane: our editors live in splits of their own, so if one became the active pane the screen went blank
       (0.9.49). The tab that holds it, the Mini Deck or the map, stays the active one */
    if (Platform.isMobile) { const W = this.app.workspace, origSAL = W.setActiveLeaf;
      W.setActiveLeaf = function (leaf, ...rest) { if (leaf && leaf.ivmCard) { const own = leaf.ivmOwner; if (!own || own === this.activeLeaf) return; leaf = own; } return origSAL.call(this, leaf, ...rest); };
      this.register(() => { W.setActiveLeaf = origSAL; }); }
    /* which tab is being dragged (0.9.54): Obsidian drags tabs on a track of its own, so the map is told here */
    { const W = this.app.workspace, oDL = W.onDragLeaf;
      if (typeof oDL === "function") { W.onDragLeaf = (e, leaf, ...rest) => { this.dragLeaf = leaf; const end = () => { window.setTimeout(() => { this.dragLeaf = null; }, 50); }; document.addEventListener("dragend", end, { once: true, capture: true }); return oDL.call(W, e, leaf, ...rest); };
        this.register(() => { W.onDragLeaf = oDL; }); }
      /* while a tab is dragged over the map's drop zones (all of the Holodeck; elsewhere its tabs and notes), Obsidian doesn't offer to split there:
         its split preview covered the Holodeck's tabs and made the drop flicker (0.9.57) */
      const oGDL = W.getDropLocation;
      if (typeof oGDL === "function") { W.getDropLocation = (e, ...rest) => { if (this.dragLeaf && this.dropBlocks && e && typeof e.clientX === "number") for (const f of this.dropBlocks) { try { if (f(e.clientX, e.clientY)) return null; } catch (_) { /* a map mid-teardown */ } }
          return oGDL.call(W, e, ...rest); };
        this.register(() => { W.getDropLocation = oGDL; }); } }
    registerDeck(this);   // the Mini Deck: writing first, no graph (0.9.1)
    registerEmbeds(this);   // a map inside a note: a ```moti code block, or ![[name.moti]] (0.8.171)

    // offer a rescan when notes change (watched only once the vault has loaded, so startup doesn't count)
    this.app.workspace.onLayoutReady(() => {
      // graph view's color groups, for "Color notes by → Graph view groups": read now, and again when graph view saves them
      const gpath = normalizePath(this.app.vault.configDir + "/graph.json");
      let gt = 0; this.registerEvent(this.app.vault.on("raw", path => { if (path !== gpath) return; window.clearTimeout(gt); gt = window.setTimeout(() => void this.loadGraphGroups(gpath), 1000); }));
      this.register(() => { window.clearTimeout(gt); this.graphGen++; });
      void this.loadGraphGroups(gpath);
      const mark = file => { if (file instanceof TFile && (file.extension === "md" || file.extension === "txt")) this.setDirty(file.path); };
      this.registerEvent(this.app.vault.on("modify", mark));
      this.registerEvent(this.app.vault.on("create", mark));
      this.registerEvent(this.app.vault.on("delete", mark));
      this.registerEvent(this.app.vault.on("rename", (file, oldPath) => { mark(file); if (oldPath) this.setDirty(oldPath); }));
      // after an update, a base that was already open still runs the map from the old version: redraw it with this one
      for (const leaf of this.app.workspace.getLeavesOfType("bases")) {
        const old = leaf.view && leaf.view.containerEl && leaf.view.containerEl.querySelector(".ivm-bases");
        if (!old || old.dataset.ivmv === this.manifest.version) continue;
        if (typeof leaf.rebuildView === "function") leaf.rebuildView(); else void leaf.setViewState(leaf.getViewState());
      }
    });
  }

  /** Graph view's color groups, from graph.json: none when it's missing, the last good ones when it can't be read (half written, say). */
  async loadGraphGroups(path) {
    const gen = ++this.graphGen, ad = this.app.vault.adapter; let json = null;
    try { if (await ad.exists(path)) json = JSON.parse(await ad.read(path)); } catch { return; }
    const key = JSON.stringify(json && json.colorGroups || []); if (gen !== this.graphGen || key === this.graphKey) return;   // a newer read is on its way, or graph view saved something else
    this.graphKey = key; this.graphGroups = graphGroups(json); this.recolorMaps(); }

  /** Every open map, in a tab, a base or a note, colors its notes again (Color notes by) without a reload. */
  recolorMaps() { for (const cb of this.recolor) cb(); }

  onunload() { activeDocument.body.removeClass("iv-cover"); }

  /** Settings, with defaults detected from the vault the first time. */
  get settings() {
    if (!this.data.settings) this.data.settings = Object.assign({}, DEFAULTS, detectDefaults(this.app));
    return this.data.settings;
  }
  async saveSettings() { await this.saveData(this.data); }

  /** The map's own remembered choices (view, theme, filters…), saved with the plugin's data. */
  get store() {
    return {
      get: key => this.data.state[key],
      set: (key, value) => {
        if (value === undefined) delete this.data.state[key]; else this.data.state[key] = value;
        window.clearTimeout(this.saveTimer);
        this.saveTimer = window.setTimeout(() => { void this.saveData(this.data); }, 800);
      },
    };
  }

  /** A note changed since the last scan. The map offers a rescan once 5 or more have (one edit alone isn't worth a prompt). */
  setDirty(path) {
    if (!this.graph) return;
    (this.changed ||= new Set()).add(path || "?"); const c = this.changed.size;
    this.dirty = c >= 5; if (!this.dirty) return;
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof MapView) leaf.view.showStale(c);
    for (const v of this.basesViews || []) v.showStale(c);
  }

  async openMap() {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing || this.app.workspace.getLeaf("tab");
    if (!existing) await leaf.setViewState({ type: VIEW_TYPE, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }

  /** Open the map (or bring it forward), wait for it to be ready, then show this note in that map's primary note. */
  async openNoteIn(path, which) {
    await this.openMap();
    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0]; if (!leaf) return;
    for (let t = 0; t < 600 && !(leaf.view instanceof MapView && leaf.view.map); t++) await new Promise(r => window.setTimeout(r, 100));   // a first scan can take a while
    const v = leaf.view; if (v instanceof MapView && v.map && v.map.editIn) v.map.editIn(path, which);
  }

  async rescan() {
    this.graph = null; this.dirty = false; this.changed = new Set();
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE);
    for (const v of this.basesViews || []) await v.reload();
    if (!leaves.length) { if (!(this.basesViews && this.basesViews.size)) await this.openMap(); return; }   // no map open yet: opening one runs the scan
    for (const leaf of leaves) if (leaf.view instanceof MapView) await leaf.view.reload();
  }

  /** What the scan learned from each note's text, kept between sessions so only changed notes are read again.
      It holds links, counts and a few property values, never note text. It lives in this device's own storage (IndexedDB), not in the vault:
      a file in the plugin's folder grows past 5 MB on a big vault, which sync services skip, and that broke updating the plugin on phones. */
  get cachePath() { return normalizePath(`${this.manifest.dir}/scan-cache.json`); }   // the old place (before 0.6.48); moved on first load, then removed
  idb() { if (this._idb) return this._idb;
    this._idb = new Promise((res) => { try { const r = window.indexedDB.open(`ideaverse-maps-${this.app.appId || this.app.vault.getName()}`, 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
    return this._idb; }
  async idbGet(key) { const db = await this.idb(); if (!db) return undefined; return new Promise(res => { try { const q = db.transaction("kv").objectStore("kv").get(key); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); } catch { res(undefined); } }); }
  async idbSet(key, val) { const db = await this.idb(); if (!db) return false; return new Promise(res => { try { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(val, key); t.oncomplete = () => res(true); t.onerror = () => res(false); } catch { res(false); } }); }
  async scanCache() {
    if (!this.cacheData) { let d = null;
      try { const s = await this.idbGet("scan-cache"); if (typeof s === "string") d = JSON.parse(s); } catch { d = null; }
      // an older version kept it in the plugin's folder: move it over once and remove the file
      try { const ad = this.app.vault.adapter; if (await ad.exists(this.cachePath)) { if (!d) { try { d = JSON.parse(await ad.read(this.cachePath)); } catch { d = null; } } if (d && await this.idbSet("scan-cache", JSON.stringify(d))) await ad.remove(this.cachePath); } } catch { /* the file stays; next time */ }
      this.cacheData = d && d.v === EXTRACT_VERSION && d.files ? d : { v: EXTRACT_VERSION, files: {} }; }
    const F = this.cacheData.files, c = { changed: false,
      get: (p, m, z) => { const r = F[p]; return r && r[0] === m && r[1] === z ? r[2] : undefined; },
      set: (p, m, z, e) => { F[p] = [m, z, e]; c.changed = true; },
      prune: keep => { for (const p of Object.keys(F)) if (!keep.has(p)) { delete F[p]; c.changed = true; } } };
    return c;
  }
  async saveScanCache() { const txt = JSON.stringify(this.cacheData); if (await this.idbSet("scan-cache", txt)) return;
    // no IndexedDB here: fall back to the file
    try { await this.app.vault.adapter.write(this.cachePath, txt); } catch (e) { console.warn("Maps of the Ideaverse: couldn't save the scan cache", e); } }

  /** Read the whole vault into the map's data (see scan.js). */
  async getGraph(onProgress) {
    if (this.graph) return this.graph;
    const app = this.app, s = this.settings;
    const files = app.vault.getFiles()
      .filter(f => f.extension === "md" || (f.extension === "txt" && s.archive && f.path.startsWith(normalizePath(s.archive) + "/")))
      .map(f => ({ path: f.path, ctime: f.stat.ctime, mtime: f.stat.mtime, size: f.stat.size, read: () => app.vault.cachedRead(f) }));
    const resolve = (link, from) => { const f = app.metadataCache.getFirstLinkpathDest(link.replace(/\.md$/i, ""), from); return f ? f.path : null; };
    const cache = await this.scanCache();
    this.graph = await scanVault({ files, resolve, vaultName: app.vault.getName(), cache }, s, onProgress);
    if (cache.changed) void this.saveScanCache();
    this.dirty = false; this.changed = new Set();
    return this.graph;
  }
}
