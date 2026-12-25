import { Notice, TFile, normalizePath } from "obsidian";
import { SavedViews } from "./savedviews.js";

/* The views file in the vault: saved views, tours and folder emojis, one JSON file in a folder the user picks before the first save. */
export const SAVED_NAME = "Maps of the Ideaverse - saved views.json";
const pathIn = folder => normalizePath(folder === "/" ? SAVED_NAME : `${normalizePath(folder)}/${SAVED_NAME}`), folderOf = f => f.parent && f.parent.path !== "/" ? f.parent.path : "/";

/** Where the views file lives (null until a folder is picked). */
export const savedPath = plugin => plugin.settings.viewsFolder ? pathIn(plugin.settings.viewsFolder) : null;

// the folder is a plugin setting, which another device may not have:
// with none set, adopt the folder of a views file already in the vault (the newest, if there are several);
// not saved during a Sync read, so a folder picked on another device wins over this guess
export function savedFolder(plugin) { const st = plugin.settings;
  if (!st.viewsFolder) { const f = plugin.app.vault.getFiles().filter(x => x.name === SAVED_NAME).sort((a, b) => b.stat.mtime - a.stat.mtime)[0]; if (f) { st.viewsFolder = folderOf(f); if (!plugin.merging) void plugin.saveSettings(); } }
  return st.viewsFolder || null; }

const called = folder => folder === "/" ? "the vault root" : folder;
/** The plugin's saved views, merged with the views file whenever that changes (from Sync, another app, or by hand) while a map is open. */
export function openSavedViews(plugin) {
  const vault = plugin.app.vault, saved = new SavedViews({
    get: key => plugin.store.get(key), set: (key, value) => plugin.store.set(key, value), folder: () => savedFolder(plugin),
    later: fn => { const t = window.setTimeout(fn, 300); return () => window.clearTimeout(t); },
    read: async folder => { const path = pathIn(folder), f = vault.getAbstractFileByPath(path);
      if (f instanceof TFile) return { text: await vault.read(f), mtime: f.stat.mtime };
      return await vault.adapter.exists(path) ? null : { text: null }; },   // on disk already, and about to show up in the vault
    write: async (folder, text, was) => { const path = pathIn(folder), f = vault.getAbstractFileByPath(path);
      if (f instanceof TFile) { let ok = false; await vault.process(f, now => { ok = now === was; return ok ? text : now; }); return ok; }
      if (was !== null || await vault.adapter.exists(path)) return false;
      if (folder !== "/" && !vault.getAbstractFileByPath(normalizePath(folder))) await vault.createFolder(normalizePath(folder));
      await vault.create(path, text); return true; },
    opened: (folder, old) => { new Notice(`Opened the saved views in ${called(folder)}. The ones you had are kept with ${called(old)}: pick that folder again to see them.`, 8000); } });
  const changed = f => { if (!saved.maps.size || !(f instanceof TFile) || f.name !== SAVED_NAME) return;
    if (!plugin.settings.viewsFolder) { plugin.settings.viewsFolder = folderOf(f); if (!plugin.merging) void plugin.saveSettings(); } if (f.path === savedPath(plugin)) void saved.sync(); };
  plugin.registerEvent(vault.on("modify", changed)); plugin.registerEvent(vault.on("create", changed));
  plugin.register(() => saved.flush()); return saved; }

/** You picked the folder that keeps the saved views, on a map (now) or in Settings. */
export function setSavedFolder(plugin, folder, now = false) { plugin.saved.begin(); plugin.settings.viewsFolder = folder; void plugin.saved.choose(now); return plugin.saveSettings(); }
