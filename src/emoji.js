/* Which emoji a note gets. The same rule for the maps and the Links pane; no Obsidian here, so test/emoji.mjs can run it. */
import { isTag } from "./scan.js";

const ONE = "(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator}{2})(?:\\uFE0F|\\p{Emoji_Modifier}|\\u200D\\p{Extended_Pictographic}\\uFE0F?)*";
/** An emoji at the start of a name, and the spaces after it. */
export const LEAD_EMO = new RegExp(`^(${ONE})\\s*`, "u");
const ANY = new RegExp(ONE, "u");

/** The emojis you wrote out (folder or #tag → emoji), ready to look up: folders by their exact path, tags in any case. */
export function emojiRules(list) { const folders = new Map(), tags = new Map();
  for (const [k, e] of Object.entries(list || {})) if (isTag(k)) tags.set(k.slice(1).toLowerCase(), e); else folders.set(k, e);
  return { folders, tags }; }

/** The emoji in a tag, its deepest level that has one, leaving out status levels (statusSet's): 🎥 for 💾Input/🎥Video/🟥. */
export function tagEmoji(tag, status) { for (const p of String(tag).split("/").reverse()) { if (status && status.has(p.toLowerCase())) continue; const m = ANY.exec(p); if (m) return m[0]; } return ""; }

/** A note's emoji, the first of these it has: one starting its name; one you wrote for a tag of its (deepest level first, tags in the note's order);
    one you wrote for a folder it's in (deepest first); with own, the one in its tags; the base's. → "" when none. */
export function noteEmoji({ title, path, tags }, { rules, own, status, base }) {
  const m = LEAD_EMO.exec(String(title || "")); if (m) return m[1];
  if (rules.tags.size) for (const t of tags || []) for (let q = String(t).toLowerCase(); q; q = q.includes("/") ? q.slice(0, q.lastIndexOf("/")) : "") if (rules.tags.has(q)) return rules.tags.get(q);
  if (rules.folders.size) for (let q = path; q.includes("/");) { q = q.slice(0, q.lastIndexOf("/")); if (rules.folders.has(q)) return rules.folders.get(q); }
  if (own) for (const t of tags || []) { const e = tagEmoji(t, status); if (e) return e; }
  return base && base.get(path) || ""; }
