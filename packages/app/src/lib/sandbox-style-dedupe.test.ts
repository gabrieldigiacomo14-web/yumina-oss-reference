import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { StyleDeduper } from "./sandbox-style-dedupe";

const CSS = "@import url('https://fonts.example/x.css'); .bbl { color: red; }";

function setup() {
  const dom = new JSDOM(`<!doctype html><html><head></head><body><div id="host"></div></body></html>`);
  const doc = dom.window.document;
  const host = doc.getElementById("host")!;
  const deduper = new StyleDeduper();
  const records: MutationRecord[] = [];
  const observer = new dom.window.MutationObserver((batch) => { records.push(...batch); });
  observer.observe(host, { childList: true, subtree: true, characterData: true });
  observer.observe(doc.head, { childList: true, subtree: true, characterData: true });
  const flush = () => { records.push(...observer.takeRecords()); deduper.handle(records.splice(0)); };
  const message = (css: string) => {
    const row = doc.createElement("div");
    const style = doc.createElement("style");
    style.textContent = css;
    row.append(style, doc.createTextNode("hi"));
    return { row, style };
  };
  const on = (el: HTMLStyleElement) => el.getAttribute("media") !== "not all";
  return { doc, host, deduper, flush, message, on };
}

test("only the last identical copy stays on", () => {
  const { host, flush, message, on } = setup();
  const msgs = Array.from({ length: 5 }, () => message(CSS));
  for (const m of msgs) host.append(m.row);
  flush();
  assert.deepEqual(msgs.map((m) => on(m.style)), [false, false, false, false, true]);

  const next = message(CSS);
  host.append(next.row);
  flush();
  assert.equal(on(next.style), true);
  assert.equal(on(msgs[4]!.style), false);
});

test("removing the active copy switches another one back on", () => {
  const { host, flush, message, on } = setup();
  const msgs = Array.from({ length: 3 }, () => message(CSS));
  for (const m of msgs) host.append(m.row);
  flush();
  msgs[2]!.row.remove();
  flush();
  assert.equal(on(msgs[1]!.style), true);
  assert.equal(on(msgs[0]!.style), false);
  assert.equal(on(msgs[2]!.style), true, "a removed copy gets its own media back");
  msgs[1]!.row.remove();
  msgs[0]!.row.remove();
  flush();
  assert.equal(on(msgs[0]!.style), true);
});

test("different sheets, original media and platform styles are left alone", () => {
  const { doc, host, flush, message, on } = setup();
  const a = message(CSS);
  const b = message(".other { color: blue; }");
  const c = message(CSS);
  c.style.setAttribute("media", "print");
  const platform = doc.createElement("style");
  platform.setAttribute("data-yumina-platform-style", "");
  platform.textContent = CSS;
  host.append(a.row, b.row, c.row, platform);
  flush();
  assert.equal(on(a.style), true);
  assert.equal(on(b.style), true);
  assert.equal(c.style.getAttribute("media"), "print");
  assert.equal(on(platform), true);
});

test("a copy whose text changes leaves its group and the media it had comes back", () => {
  const { host, flush, message, on } = setup();
  const a = message(CSS);
  const b = message(CSS);
  a.style.setAttribute("media", "screen");
  b.style.setAttribute("media", "screen");
  host.append(a.row, b.row);
  flush();
  assert.equal(a.style.getAttribute("media"), "not all");
  a.style.textContent = ".changed { color: green; }";
  flush();
  assert.equal(a.style.getAttribute("media"), "screen");
  assert.equal(on(b.style), true);
});

test("a root-selector rewrite of one copy keeps the group together", () => {
  const { host, flush, message, on } = setup();
  const css = "body { margin: 0; } .x { color: red; }";
  const a = message(css);
  const b = message(css);
  host.append(a.row, b.row);
  flush();
  b.style.textContent = '[data-yumina-world-root="true"] { margin: 0; } .x { color: red; }';
  flush();
  assert.equal(on(a.style), false);
  assert.equal(on(b.style), true);
});

test("scan and dispose", () => {
  const { host, deduper, message, on } = setup();
  const msgs = Array.from({ length: 3 }, () => message(CSS));
  for (const m of msgs) host.append(m.row);
  deduper.scan(host);
  assert.deepEqual(msgs.map((m) => on(m.style)), [false, false, true]);
  deduper.dispose();
  assert.deepEqual(msgs.map((m) => on(m.style)), [true, true, true]);
  assert.equal(msgs[0]!.style.hasAttribute("media"), false);
});
