import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { translateUpdateNote } from "./update-note-translate.js";

const base = { title: "新的一章", content: "学院重建了。", language: "en", userId: "u1" };

describe("translateUpdateNote", () => {
  it("returns the model's title and content", async () => {
    const out = await translateUpdateNote({
      ...base,
      request: async (system, _user, json) => {
        assert.ok(system.includes("English"));
        assert.equal(json, true);
        return JSON.stringify({ title: "A new chapter", content: "The academy was rebuilt." });
      },
    });
    assert.deepEqual(out, { title: "A new chapter", content: "The academy was rebuilt." });
  });

  it("never hands back the source text as a translation", async () => {
    const models: string[] = [];
    const out = await translateUpdateNote({
      ...base,
      request: async (_system, _user, _json, model) => {
        models.push(model);
        return JSON.stringify({ title: base.title, content: base.content });
      },
    });
    assert.equal(out, null);
    assert.equal(models.length, 2, "tries the second model before giving up");
  });

  it("tries the second model when the first fails", async () => {
    let calls = 0;
    const out = await translateUpdateNote({
      ...base,
      request: async () => (++calls === 1 ? null : JSON.stringify({ title: "A new chapter", content: "" })),
    });
    assert.deepEqual(out, { title: "A new chapter", content: "" });
  });

  it("keeps a notice with nothing to translate as it is", async () => {
    const out = await translateUpdateNote({ ...base, title: "v1.2", content: "", request: async () => { throw new Error("not called"); } });
    assert.deepEqual(out, { title: "v1.2", content: "" });
  });

  it("does not guess a language it does not know", async () => {
    assert.equal(await translateUpdateNote({ ...base, language: "xx", request: async () => "{}" }), null);
  });
});
