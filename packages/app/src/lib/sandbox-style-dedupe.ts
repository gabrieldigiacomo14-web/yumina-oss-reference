import { rewriteSandboxRootSelectorText } from "./sandbox-style-isolation";

/**
 * Cards often render `<style>{CSS}</style>` inside every chat message, so a
 * 190-message chat carries 190 identical stylesheets (and, when the CSS has a
 * web-font `@import`, 190 copies of every `@font-face`). Style recalculation and
 * font matching then scale with the chat length until a phone freezes.
 *
 * The deduper leaves the DOM React owns in place and only switches the extra
 * copies off with `media="not all"`. In each group of identical sheets the copy
 * LAST in document order stays on: a later identical sheet overrides an earlier
 * one rule for rule, so the cascade is exactly what it was with every copy on.
 * When the active copy leaves the document, the next one is switched back on.
 */

const OFF_MEDIA = "not all";
const PLATFORM_ATTR = "data-yumina-platform-style";
const MIN_TEXT = 1;

type StyleEl = HTMLStyleElement;

function isStyleEl(node: Node | null | undefined): node is StyleEl {
  return !!node && node.nodeType === 1 && (node as Element).localName === "style";
}

function styleElsIn(node: Node): StyleEl[] {
  if (isStyleEl(node)) return [node];
  if (node.nodeType !== 1 && node.nodeType !== 11) return [];
  return Array.from((node as ParentNode).querySelectorAll<StyleEl>("style"));
}

export class StyleDeduper {
  /** media the element had before we switched it off (null = no attribute). */
  private readonly originalMedia = new WeakMap<StyleEl, string | null>();
  private readonly keyOf = new WeakMap<StyleEl, string>();
  private readonly groups = new Map<string, Set<StyleEl>>();
  private readonly normalized = new Map<string, string>();
  private readonly dirty = new Set<string>();

  /** Track every style element under `root` (initial mount scan). */
  scan(root: ParentNode): void {
    for (const el of styleElsIn(root as unknown as Node)) this.track(el);
    this.elect();
  }

  /** Feed a MutationObserver batch (childList + characterData records). */
  handle(records: readonly MutationRecord[]): void {
    for (const m of records) {
      if (m.type === "childList") {
        m.removedNodes.forEach((n) => { for (const el of styleElsIn(n)) this.untrack(el); });
        m.addedNodes.forEach((n) => { for (const el of styleElsIn(n)) this.track(el); });
        if (isStyleEl(m.target)) this.track(m.target); // textContent replaced
      } else if (m.type === "characterData") {
        const parent = m.target.parentNode;
        if (isStyleEl(parent)) this.track(parent);
      }
    }
    this.elect();
  }

  /** Switch every copy back on and forget everything (unmount). */
  dispose(): void {
    for (const group of this.groups.values()) for (const el of group) this.enable(el);
    this.groups.clear();
    this.dirty.clear();
    this.normalized.clear();
  }

  private key(el: StyleEl): string | null {
    if (el.hasAttribute(PLATFORM_ATTR)) return null;
    // React-managed hoistable styles already dedupe themselves.
    if (el.hasAttribute("data-precedence") || el.hasAttribute("data-href")) return null;
    const text = el.textContent ?? "";
    if (text.trim().length < MIN_TEXT) return null;
    let norm = this.normalized.get(text);
    if (norm === undefined) {
      // The platform scopes html/body rules in place; both forms are one sheet.
      norm = rewriteSandboxRootSelectorText(text);
      if (this.normalized.size > 64) this.normalized.clear();
      this.normalized.set(text, norm);
    }
    const media = this.originalMedia.has(el) ? this.originalMedia.get(el) : el.getAttribute("media");
    return `${media ?? ""}\u0000${norm}`;
  }

  private track(el: StyleEl): void {
    const next = this.key(el);
    const prev = this.keyOf.get(el);
    if (prev === next) return;
    if (prev !== undefined) this.leave(el, prev);
    if (next === null) { this.enable(el); return; }
    this.keyOf.set(el, next);
    let group = this.groups.get(next);
    if (!group) { group = new Set(); this.groups.set(next, group); }
    group.add(el);
    this.dirty.add(next);
  }

  private untrack(el: StyleEl): void {
    // A node React moved shows up removed then added; the add re-tracks it.
    const prev = this.keyOf.get(el);
    if (prev !== undefined) this.leave(el, prev);
    this.enable(el);
  }

  private leave(el: StyleEl, key: string): void {
    this.keyOf.delete(el);
    const group = this.groups.get(key);
    if (!group) return;
    group.delete(el);
    if (group.size === 0) { this.groups.delete(key); this.dirty.delete(key); }
    else this.dirty.add(key);
  }

  private elect(): void {
    for (const key of this.dirty) {
      const group = this.groups.get(key);
      if (!group) continue;
      let keeper: StyleEl | null = null;
      for (const el of group) {
        if (!el.isConnected) { group.delete(el); this.keyOf.delete(el); this.enable(el); continue; }
        // DOCUMENT_POSITION_FOLLOWING (4): el comes after the current keeper.
        if (!keeper || (keeper.compareDocumentPosition(el) & 4)) keeper = el;
      }
      if (group.size === 0) { this.groups.delete(key); continue; }
      for (const el of group) {
        if (el === keeper) this.enable(el);
        else this.disable(el);
      }
    }
    this.dirty.clear();
  }

  private disable(el: StyleEl): void {
    if (this.originalMedia.has(el)) return;
    this.originalMedia.set(el, el.getAttribute("media"));
    el.setAttribute("media", OFF_MEDIA);
  }

  private enable(el: StyleEl): void {
    if (!this.originalMedia.has(el)) return;
    const media = this.originalMedia.get(el);
    this.originalMedia.delete(el);
    if (media === null || media === undefined) el.removeAttribute("media");
    else el.setAttribute("media", media);
  }
}
