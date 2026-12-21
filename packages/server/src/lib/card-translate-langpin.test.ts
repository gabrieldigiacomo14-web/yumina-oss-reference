import assert from "node:assert/strict";
import test from "node:test";
import { sentencesOf, stripLanguagePins } from "./card-translate-langpin.js";

test("orders that pin the reply to the card's language are dropped", () => {
  assert.equal(stripLanguagePins("你是叙述者。请用中文回复。保持沉浸。", "zh"), "你是叙述者。保持沉浸。");
  assert.equal(stripLanguagePins("规则一：别替玩家说话\n全程使用简体中文输出\n规则二：短句", "zh"), "规则一：别替玩家说话\n规则二：短句");
  assert.equal(stripLanguagePins("输出语言：简体中文。", "zh"), "");
  assert.equal(stripLanguagePins("所有回复必须使用中文；不要输出英文。", "zh"), "不要输出英文。");
  assert.equal(stripLanguagePins("用中文回答。", "zh"), "");
  assert.equal(stripLanguagePins("<rules>\nAlways reply in Chinese.\nStay in character.\n</rules>", "zh"), "<rules>\nStay in character.\n</rules>");
  assert.equal(stripLanguagePins("You must respond in Simplified Chinese. Keep it short.", "zh"), "Keep it short.");
  assert.equal(stripLanguagePins("- Write your replies in Chinese\n- Keep it short", "zh"), "- Keep it short");
  assert.equal(stripLanguagePins("Always answer in English. Be kind.", "en"), "Be kind.");
});

test("a sentence that only mentions a language stays", () => {
  for (const t of [
    "如果玩家设了名字（中文、英文或数字都可以），角色就用这个名字称呼他。",
    'If the player has set a name, "{{player_name}}" (Chinese, English, or numbers all fine), characters use it.',
    "她只会用中文回答，听不懂英文。",
    "Mei grew up in Shanghai and answers in Chinese when she is nervous.",
    "招牌上用中文写着“包子铺”。",
    "The letter is written in Chinese.",
  ]) assert.equal(stripLanguagePins(t, "zh"), t, t);
  // another language than the card's is not about the card
  assert.equal(stripLanguagePins("请用中文回复。", "en"), "请用中文回复。");
});

test("long text is split in one pass and never stalls", () => {
  for (const big of [".".repeat(200_000), ". ".repeat(100_000), " ".repeat(99_000) + "请用中文回复。", "a".repeat(99_999), "。".repeat(99_000), " ".repeat(99_000) + "x。请用中文回复。", "\n".repeat(99_000) + "请用中文回复。x"]) {
    const t0 = performance.now();
    stripLanguagePins(big, "zh");
    assert.ok(performance.now() - t0 < 300, `took ${performance.now() - t0}ms on ${big.length} chars`);
  }
  assert.equal(stripLanguagePins(" ".repeat(10) + "请用中文回复。保持沉浸。", "zh"), "保持沉浸。");
});

test("sentences keep every character of the text", () => {
  const t = "一。二！！三\nFour. Five.\tSix\n\nseven";
  assert.equal(sentencesOf(t).join(""), t);
  assert.deepEqual(sentencesOf("A. B"), ["A. ", "B"]);
});

test("a pinned first clause goes and the rest of the sentence stays", () => {
  assert.equal(stripLanguagePins("规则：\n- 仅用中文叙述，自然流畅、不暴露系统词条；严禁替玩家说台词。\n", "zh"), "规则：\n- 自然流畅、不暴露系统词条；严禁替玩家说台词。\n");
  assert.equal(stripLanguagePins("只用简体中文回复。", "zh"), "");
});
