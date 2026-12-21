import assert from "node:assert/strict";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";
import { act, createElement } from "react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import type { Variable } from "@yumina/engine";

const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true, url: "http://localhost" });
const globals = { window: dom.window, document: dom.window.document, location: dom.window.location, navigator: dom.window.navigator, localStorage: dom.window.localStorage, HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, Element: dom.window.Element, Node: dom.window.Node, Event: dom.window.Event, MouseEvent: dom.window.MouseEvent, IS_REACT_ACT_ENVIRONMENT: true };
const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
const { createRoot } = await import("react-dom/client");
const vite = await createServer({
  configFile: false, root: fileURLToPath(new URL("../../../../..", import.meta.url)), appType: "custom", logLevel: "silent",
  resolve: { alias: { "@": fileURLToPath(new URL("../../../..", import.meta.url)), "@yumina/engine": fileURLToPath(new URL("../../../../../../engine/src/index.ts", import.meta.url)) } },
  esbuild: { jsx: "automatic" }, server: { middlewareMode: true },
});
const { ConditionSentences, EffectSentences } = await vite.ssrLoadModule("/src/features/studio/panels/blueprint/behavior-sentence.tsx") as typeof import("./behavior-sentence");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { editor: { behaviors: { selectVariable: "Pick a variable" } } } } });
after(async () => {
  await vite.close();
  dom.window.close();
  for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
});

const variables: Variable[] = [
  { id: "falna", name: "Status sheet", type: "json", defaultValue: { lv: 1 } },
  { id: "haul", name: "Haul", type: "json", defaultValue: [] },
] as Variable[];

async function render(node: ReturnType<typeof createElement>) {
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  await act(async () => { root.render(createElement(I18nextProvider, { i18n }, node)); });
  return { container, done: async () => { await act(async () => root.unmount()); } };
}

test("a condition on a field inside a variable names the variable and the field", async () => {
  const { container, done } = await render(createElement(ConditionSentences, {
    conditions: [{ variableId: "falna.lv", operator: "neq", value: 3 }, { variableId: "gone", operator: "eq", value: 1 }],
    variables, onChange: () => {}, empty: "",
  }));
  const slots = [...container.querySelectorAll("[data-select-slot]")].map(el => el.textContent);
  assert.ok(slots.includes("Status sheet.lv"), `slots: ${slots.join(" | ")}`);
  assert.ok(slots.includes("Pick a variable"), "a variable that is not on the card still asks to be picked");
  await done();
});

test("a list or table value in an effect shows as JSON and is read back as JSON", async () => {
  const seen: unknown[] = [];
  const { container, done } = await render(createElement(EffectSentences, {
    effects: [{ type: "set", path: "haul", operation: "set", value: { drops: [], valis: 0 } }],
    variables, entries: [], audioTracks: [], allReactions: [], onChange: (next: unknown) => seen.push(next),
  } as never));
  const input = [...container.querySelectorAll("input")].find(i => i.value.includes("drops"));
  assert.ok(input, "the value box holds the object");
  assert.equal(input!.value, '{"drops":[],"valis":0}');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, '{"drops":["fang"],"valis":5}');
    input!.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    input!.dispatchEvent(new dom.window.Event("blur", { bubbles: true }));
    input!.dispatchEvent(new dom.window.FocusEvent("focusout", { bubbles: true }));
  });
  const last = seen.at(-1) as Array<{ value: unknown }> | undefined;
  assert.ok(last, "editing the box changes the effect");
  assert.deepEqual(last[0]!.value, { drops: ["fang"], valis: 5 });
  await done();
});

test("an effect that merges shows its operation instead of an empty picker", async () => {
  const { container, done } = await render(createElement(EffectSentences, {
    effects: [{ type: "set", path: "falna.places.g1", operation: "merge", value: { name: "Office" } }],
    variables, entries: [], audioTracks: [], allReactions: [], onChange: () => {},
  } as never));
  const slots = [...container.querySelectorAll("[data-select-slot]")].map(el => el.textContent);
  assert.ok(slots.includes("Status sheet.places.g1"), `slots: ${slots.join(" | ")}`);
  assert.ok(slots.includes("merge"), `slots: ${slots.join(" | ")}`);
  await done();
});
