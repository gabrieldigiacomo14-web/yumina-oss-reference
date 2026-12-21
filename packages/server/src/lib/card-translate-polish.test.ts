import assert from "node:assert/strict";
import test from "node:test";
import { charCountsToWords, trimFrameWords } from "./card-translate.js";
import { parseTsx, plainPunctuation } from "./card-translate-tsx.js";

test("a label loses a word the interface adds around it", () => {
  const src = [`var order = ["世家", "武將"];\nreturn order.map(function(name) { return h("span", null, name + "派"); });`];
  const out = [`var order = ["Great Clans", "Military Faction"];\nreturn order.map(function(name) { return h("span", null, name + " Faction"); });`];
  const forms = new Map([["世家", "Great Clans"], ["武將", "Military Faction"], ["中立", "Neutral Faction"], ["寒門派", "Humble Faction"]]);
  assert.deepEqual(trimFrameWords(forms, src, out), [["武將", "Military"], ["中立", "Neutral"]]);
  // a one-word label stays; no frame in the source, nothing changes
  assert.deepEqual(trimFrameWords(new Map([["武將", "Faction"]]), src, out), []);
  assert.deepEqual(trimFrameWords(forms, [`return name;`], out), []);
  // a frame in front: "第" + n -> "Day " + n
  assert.deepEqual(trimFrameWords(new Map([["初", "Day One"]]), [`"第" + n`], [`"Day " + n`]), [["初", "One"]]);
});

test("a length in Chinese characters becomes words", () => {
  const zh = "<bubble>8至18字契约精灵实时吐槽</bubble>，正文300字左右";
  assert.equal(charCountsToWords(zh, "<bubble>8 to 18 characters of the spirit's quip</bubble>, about 300 characters of text"),
    "<bubble>5 to 11 words of the spirit's quip</bubble>, about 180 words of text");
  assert.equal(charCountsToWords(zh, "4-12 Chinese characters"), "4-12 Chinese characters");
  assert.equal(charCountsToWords("没有长度", "8 to 18 characters"), "8 to 18 characters");
});

test("Chinese punctuation left in shown English text becomes plain punctuation", () => {
  const code = `function f(side, t) {
  if (side === "，") return null;
  send("\\"DUEL!\\" I press the key (" + side + "）。");
  note("as [" + t.name + "】（" + t.title + ", ace)");
  card({ note: "[Secret card: 《Pot of Greed》] draw 2" });
  return <div className="a">{"切换。"}</div>;
}`;
  const out = plainPunctuation(code, new Set());
  assert.match(out, /\+ "\)\."\);/);
  assert.match(out, /\+ "\] \(" \+/);
  assert.match(out, /note: "\[Secret card: “Pot of Greed”\] draw 2"/);
  assert.match(out, /side === "，"/, "a compared value stays");
  assert.match(out, /"切换。"/, "a Chinese text stays as it is");
  parseTsx(out);
});
