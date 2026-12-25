/* What the settings fields offer as you type, and whether what's typed is in the vault. */
import { AbstractInputSuggest, TFile, TFolder, prepareFuzzySearch, renderResults, sortSearchResults } from "obsidian";

const az = l => [...new Set(l)].sort((a, b) => a.localeCompare(b));
const low = s => String(s).toLowerCase();

/** Choices offered under a text field as you type. choices() gives them all; pick(value) hears the field's whole new text.
    sep: the field holds a list split by it (/[\n,]/), and only the entry the cursor is in is matched and filled in. */
const lists = new Set();
/** Close any open list: the fields are about to be drawn again, and a field taken away doesn't close its own. */
export const closeLists = () => { for (const l of lists) l.close(); lists.clear(); };
export class FieldSuggest extends AbstractInputSuggest {
  constructor(app, inputEl, choices, pick, sep) { super(app, inputEl); lists.add(this); this.el = inputEl; this.choices = choices; this.sep = sep; this.seen = inputEl.value;
    this.onSelect(x => { const v = this.el.value, { a, b } = this.at && this.at.v === v ? this.at : this.entry(); this.el.value = v.slice(0, a) + x.text + v.slice(b); this.el.setSelectionRange(a + x.text.length, a + x.text.length); this.close(); this.seen = this.el.value; pick(this.el.value); }); }
  /** The entry the cursor is in: its text, and where it starts and ends (the spaces around it left out). */
  entry() { const v = this.el.value; let a = 0, b = v.length;
    if (this.sep) { const at = this.el.selectionStart ?? b; a = at; while (a > 0 && !this.sep.test(v[a - 1])) a--; b = at; while (b < v.length && !this.sep.test(v[b])) b++; }
    const t = v.slice(a, b), q = t.trim(); a += q ? t.indexOf(q) : t.length; return { a, b: a + q.length, q }; }
  /** Right away as you type; a click focuses the field before it moves the cursor, so then a list waits a moment, and choices() may take one too. */
  getSuggestions() { const typed = this.el.value !== this.seen, all = this.choices(); this.seen = this.el.value;
    return (typed || !this.sep) && !(all instanceof Promise) ? this.matches(all || []) : this.later(all); }
  async later(all) { if (this.sep) await new Promise(r => window.setTimeout(r)); const got = await all;
    return this.el.ownerDocument.activeElement === this.el ? this.matches(got || []) : []; }   // left meanwhile: older Obsidians would open the list anyway, and nothing would close it
  matches(all) { const area = this.el.tagName === "TEXTAREA", v = this.el.value, at = this.at = { v, ...this.entry() }, { a, b, q } = at;   // kept, so a pick fills the entry the list was for
    if (area && !q && v.trim()) return [];   // a new line in a list: Enter there makes another line, it doesn't pick
    if (this.sep) { const used = new Set((v.slice(0, a) + "\n" + v.slice(b)).split(this.sep).map(x => low(x.trim()))); all = all.filter(x => !this.sep.test(x) && !used.has(low(x))); }
    const same = q ? all.find(x => x === q) || all.find(x => low(x) === low(q)) : null;
    if (area && q && same === q) return [];   // a finished line, for the same reason
    if (!q || same) return (same ? [same, ...all.filter(x => x !== same)] : all).map(text => ({ text, match: { score: 0, matches: [] } }));   // empty, or one already picked: offer them all, that one first so Enter keeps it
    const find = prepareFuzzySearch(q), out = all.map(text => ({ text, match: find(text) })).filter(x => x.match); sortSearchResults(out); return out; }
  renderSuggestion(x, el) { renderResults(el, x.text, x.match); }
}

/** The names a settings field can hold, read from the vault: lists to offer, and tests for what's typed (capitals don't matter). */
export class VaultNames {
  constructor(app) { this.app = app; }
  folders() { return az(this.app.vault.getAllLoadedFiles().filter(f => f instanceof TFolder && f.path !== "/").map(f => f.path)); }
  files(...ext) { return az(this.app.vault.getFiles().filter(f => ext.includes(low(f.extension))).map(f => f.path)); }
  isFile(path) { return this.app.vault.getAbstractFileByPath(path) instanceof TFile; }
  /** Every tag, and the tags above nested ones (#map for #map/draft). null: this Obsidian doesn't say (getTags isn't in the public API). */
  tags() { const mc = this.app.metadataCache; if (typeof mc.getTags !== "function") return null;
    return az(Object.keys(mc.getTags() || {}).flatMap(t => t.split("/").map((_, i, a) => a.slice(0, i + 1).join("/")))); }
  /** The last parts of nested tags: 🟥 for #input/video/🟥. */
  tagEnds() { return az((this.tags() || []).filter(t => t.includes("/")).map(t => t.split("/").pop())); }
  noteNames() { return az(this.app.vault.getMarkdownFiles().map(f => f.basename)); }
  /** Notes by name, or by path where two share a name. */
  notes() { const fs = this.app.vault.getMarkdownFiles(), n = new Map(); for (const f of fs) n.set(low(f.basename), (n.get(low(f.basename)) || 0) + 1);
    return az(fs.map(f => n.get(low(f.basename)) > 1 ? f.path.replace(/\.md$/, "") : f.basename)); }
  /** Property names the notes use; numbers: only those that hold a number somewhere. Kept for two seconds, so typing doesn't reread every note. */
  props(numbers) { if (!this.pr || Date.now() - this.prAt > 2000) { this.pr = new Map(); this.prAt = Date.now(); for (const f of this.app.vault.getMarkdownFiles()) { const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      for (const k of Object.keys(fm)) if (k !== "position") this.pr.set(k, this.pr.get(k) || typeof fm[k] === "number"); } }
    return az([...this.pr].filter(([, num]) => !numbers || num).map(([k]) => k)); }
  /** The notes that these properties link to, by name (the collections in use). */
  linkedFrom(keys) { const ks = new Set(keys.map(low)), out = []; for (const f of this.app.vault.getMarkdownFiles())
      for (const l of (this.app.metadataCache.getFileCache(f) || {}).frontmatterLinks || []) if (ks.has(low(l.key.replace(/\.\d+$/, "")))) out.push(l.link.replace(/[#^|].*$/, "").split("/").pop().replace(/\.md$/i, ""));
    return az(out.filter(Boolean)); }
}
/** The entries of vals that aren't in all, whatever their capitals. */
export const notIn = (vals, all) => { const s = new Set(all.map(low)); return vals.filter(v => !s.has(low(v))); };
