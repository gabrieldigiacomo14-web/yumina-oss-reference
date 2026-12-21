import { test } from "node:test";
import assert from "node:assert/strict";
import { DRAMA_TTS_MODEL, STUDIO_TTS_MODEL, STUDIO_TTS_MODELS, TTS_MODEL, TTS_PROMO_PRICES, studioLineMushies, studioTtsModel, ttsPricePerByte } from "@yumina/shared";
import { providerCostUsdToCredits } from "../provider-cost.js";
import { billedTtsPricePerByte, _setLiveTtsPriceForTest } from "./openrouter-tts.js";

const promoEnd = TTS_PROMO_PRICES[DRAMA_TTS_MODEL]!.until;

test("Drama 3 bills Fish's launch price until the promotion ends, then the list price", () => {
  assert.equal(ttsPricePerByte(DRAMA_TTS_MODEL, promoEnd - 1), 10 / 1_000_000);
  assert.equal(ttsPricePerByte(DRAMA_TTS_MODEL, promoEnd), 50 / 1_000_000);
  assert.equal(ttsPricePerByte(TTS_MODEL, promoEnd - 1), 15 / 1_000_000);
});

test("billing follows a live provider price that is higher than ours, never a lower one", () => {
  const before = promoEnd - 1;
  _setLiveTtsPriceForTest(DRAMA_TTS_MODEL, 50 / 1_000_000);
  assert.equal(billedTtsPricePerByte(DRAMA_TTS_MODEL, before), 50 / 1_000_000);
  _setLiveTtsPriceForTest(DRAMA_TTS_MODEL, 1 / 1_000_000);
  assert.equal(billedTtsPricePerByte(DRAMA_TTS_MODEL, before), 10 / 1_000_000);
  _setLiveTtsPriceForTest(DRAMA_TTS_MODEL, undefined);
  assert.equal(billedTtsPricePerByte(DRAMA_TTS_MODEL, before), 10 / 1_000_000);
});

test("配音's models: S3 Pro by default, Drama 3 when asked, anything else the default", () => {
  assert.equal(STUDIO_TTS_MODEL, TTS_MODEL);
  assert.deepEqual([...STUDIO_TTS_MODELS], [TTS_MODEL, DRAMA_TTS_MODEL]);
  assert.equal(studioTtsModel(DRAMA_TTS_MODEL), DRAMA_TTS_MODEL);
  assert.equal(studioTtsModel(TTS_MODEL), TTS_MODEL);
  for (const raw of [undefined, null, "", "elevenlabs/eleven-v4", 3]) assert.equal(studioTtsModel(raw), STUDIO_TTS_MODEL);
});

test("a 配音 line costs its UTF-8 bytes at the model's price × 1.2, rounded up to 0.1 mushie", () => {
  const after = promoEnd;
  // 100 Chinese characters are 300 bytes: S3 Pro $0.0045 → 5.4 mushies; Drama 3 $0.015 → 18 (3.6 during the promotion).
  // The studio shows exactly what /tts/say charges (providerCostUsdToCredits), and that is the table's 18.0: the
  // product's float dust (18.000000000000004) used to round up to 18.1 on both sides (12/17).
  const zh = "字".repeat(100);
  assert.equal(studioLineMushies(zh, TTS_MODEL, after), 5.4);
  assert.equal(studioLineMushies(zh, DRAMA_TTS_MODEL, after), 18);
  assert.equal(providerCostUsdToCredits(300 * 50e-6, 1.2), 18);
  assert.equal(studioLineMushies(zh, DRAMA_TTS_MODEL, after - 1), providerCostUsdToCredits(300 * 10e-6, 1.2));
  for (const text of ["[哽咽] 林夏，你答应过我的……", "[whispers] Don't move, Elara.", "[ため息] また三百二十円も足りないの？"])
    for (const model of STUDIO_TTS_MODELS) assert.equal(studioLineMushies(text, model, after), providerCostUsdToCredits(Buffer.byteLength(text) * ttsPricePerByte(model, after), 1.2));
  // English is a byte a character; spaces and blank lines are closed up first, as /tts/say does.
  assert.equal(studioLineMushies("a".repeat(100), TTS_MODEL, after), 1.8);
  assert.equal(studioLineMushies("  hi \n\n there  ", TTS_MODEL, after), studioLineMushies("hi\nthere", TTS_MODEL, after));
  assert.equal(studioLineMushies("[叹气] 好", TTS_MODEL, after), Math.ceil(Buffer.byteLength("[叹气] 好") * 15e-6 * 1.2 * 1e4) / 10);
  // shown equals charged for every length up to a long line, on both models, before and after the promotion
  for (let n = 1; n <= 600; n++) for (const model of STUDIO_TTS_MODELS) for (const at of [after, after - 1]) {
    const text = "字".repeat(n);
    assert.equal(studioLineMushies(text, model, at), providerCostUsdToCredits(Buffer.byteLength(text) * ttsPricePerByte(model, at), 1.2), `${model} ${n}`);
  }
});
