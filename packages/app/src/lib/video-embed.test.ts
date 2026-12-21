import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { videoFromLine } from "./video-embed";

// DOMPurify binds itself to `window` at import time, so the DOM has to exist first
const dom = new JSDOM("<div></div>");
Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: dom.window });
Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: dom.window.document });
const { renderCommunityMarkdown } = await import("./markdown");

test("YouTube and Bilibili links on their own line are recognised, in every shape the sites use", () => {
  assert.deepEqual(videoFromLine("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s"), { site: "youtube", id: "dQw4w9WgXcQ", vertical: false });
  assert.deepEqual(videoFromLine("  https://youtu.be/dQw4w9WgXcQ?si=abc  "), { site: "youtube", id: "dQw4w9WgXcQ", vertical: false });
  assert.deepEqual(videoFromLine("https://youtube.com/shorts/dQw4w9WgXcQ"), { site: "youtube", id: "dQw4w9WgXcQ", vertical: true });
  assert.deepEqual(videoFromLine("[trailer](https://m.youtube.com/watch?v=dQw4w9WgXcQ)"), { site: "youtube", id: "dQw4w9WgXcQ", vertical: false });
  assert.deepEqual(videoFromLine("<https://www.bilibili.com/video/BV1GJ411x7h7/?p=2>"), { site: "bilibili", bvid: "BV1GJ411x7h7", page: 2 });
  assert.deepEqual(videoFromLine("https://m.bilibili.com/video/BV1GJ411x7h7"), { site: "bilibili", bvid: "BV1GJ411x7h7", page: 1 });
});

test("anything else stays a line of text", () => {
  for (const line of [
    "watch https://youtu.be/dQw4w9WgXcQ", "https://youtu.be/short", "https://evil.example/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ\"onload=alert(1)", "https://www.bilibili.com/video/BV1GJ411x7h7x",
    "javascript:alert(1)", "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
  ]) assert.equal(videoFromLine(line), null, line);
});

test("a post plays its video and keeps the text around it", () => {
  const html = renderCommunityMarkdown("My trailer:\n\nhttps://youtu.be/dQw4w9WgXcQ\n\nhave fun");
  assert.match(html, /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/);
  assert.match(html, /allowfullscreen/);
  assert.match(html, /My trailer:/);
  assert.match(html, /have fun/);
  // The blank lines around the link are the player's own spacing, not empty lines above and below it.
  assert.doesNotMatch(html, /<br\s*\/?>\s*<div data-video-embed|<\/div><br/);
  // A link inside a sentence is not a player.
  assert.doesNotMatch(renderCommunityMarkdown("see https://youtu.be/dQw4w9WgXcQ here"), /<iframe/);
  // Typing the stand-in by hand plays nothing.
  assert.doesNotMatch(renderCommunityMarkdown("⁣YV⁣0⁣YV⁣"), /<iframe/);
});
