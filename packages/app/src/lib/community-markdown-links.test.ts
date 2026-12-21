import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";

// DOMPurify binds itself to `window` at import time, so the DOM has to exist first
const dom = new JSDOM("<div></div>");
Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: dom.window });
Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: dom.window.document });
const { renderCommunityMarkdown } = await import("./markdown");

const LINK = "[VN Kit](https://yumina.io/app/hub/bundles/5f0c)";
const DRAWN = /<a href="https:\/\/yumina\.io\/app\/hub\/bundles\/5f0c" target="_blank">VN Kit<\/a>/;

test("a link in a bullet point, a numbered item or a quote is a link, as it is in a paragraph", () => {
  for (const line of [`See the ${LINK}`, `- See the ${LINK}`, `1. See the ${LINK}`, `> See the ${LINK}`]) {
    const html = renderCommunityMarkdown(line);
    assert.match(html, DRAWN, line);
    assert.doesNotMatch(html, /\]\(/, line);
  }
});

test("a list item keeps its bold text beside the link, and several items keep their own links", () => {
  const html = renderCommunityMarkdown(`- **Built in:** the ${LINK}\n- and [the guide](/app/guide)`);
  assert.match(html, /<li><strong>Built in:<\/strong> the <a href="https:\/\/yumina\.io\/app\/hub\/bundles\/5f0c" target="_blank">VN Kit<\/a><\/li>/);
  assert.match(html, /<li>and <a href="\/app\/guide">the guide<\/a><\/li>/);
});
