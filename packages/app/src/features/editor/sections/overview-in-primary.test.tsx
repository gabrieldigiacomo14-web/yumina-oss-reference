import assert from "node:assert/strict";
import test, { after } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, createElement } from "react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost", pretendToBeVisual: true });
const globals = {
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator, location: dom.window.location,
  localStorage: dom.window.localStorage, HTMLElement: dom.window.HTMLElement, Element: dom.window.Element,
  Node: dom.window.Node, CustomEvent: dom.window.CustomEvent, MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle, requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
  cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window), IS_REACT_ACT_ENVIRONMENT: true,
};
const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
const { createRoot } = await import("react-dom/client");
const vite = await createServer({
  configFile: false, root: fileURLToPath(new URL("../../../..", import.meta.url)), appType: "custom", logLevel: "silent",
  resolve: { alias: { "@": fileURLToPath(new URL("../../..", import.meta.url)) } },
  esbuild: { jsx: "automatic" }, server: { middlewareMode: true },
});
const { OverviewInPrimaryNote } = await vite.ssrLoadModule("/src/features/editor/sections/overview-in-primary.tsx") as typeof import("./overview-in-primary");
const { useEditorStore } = await vite.ssrLoadModule("/src/stores/editor.ts") as typeof import("@/stores/editor");
const { getRouterContext } = await vite.ssrLoadModule("@tanstack/react-router") as typeof import("@tanstack/react-router");
after(async () => {
  useEditorStore.getState().stopAutosave();
  await vite.close();
  dom.window.close();
  for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
});

const LOCALES = ["en", "zh", "zh-Hant", "ja", "ko", "es", "ru", "id"];
const readEditor = (lng: string) =>
  JSON.parse(readFileSync(new URL(`../../../locales/${lng}/editor.json`, import.meta.url), "utf8"));

const variant = (id: string, isPrimaryVariant: boolean, language = "zh") =>
  ({ id, name: id, variantLabel: null, language, thumbnailUrl: null, isPrimaryVariant, status: "published" });

async function render() {
  const navigations: unknown[] = [];
  const router = { navigate: (opts: unknown) => { navigations.push(opts); } };
  const i18n = createInstance();
  await i18n.init({ lng: "zh", resources: { zh: { editor: readEditor("zh") } }, interpolation: { escapeValue: false } });
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const RouterContext = getRouterContext();
  await act(async () => {
    root.render(createElement(I18nextProvider, { i18n },
      createElement(RouterContext.Provider, { value: router as never }, createElement(OverviewInPrimaryNote))));
  });
  return { host, navigations, unmount: () => act(async () => root.unmount()) };
}

test("every UI language has the line and the button", () => {
  for (const lng of LOCALES) {
    const shell = readEditor(lng).shell;
    assert.ok(shell.overviewInPrimary?.trim(), `${lng} overviewInPrimary`);
    assert.ok(shell.openPrimary?.trim(), `${lng} openPrimary`);
  }
});

test("a second version says where card settings live and opens that language's main version", async () => {
  useEditorStore.setState({
    serverWorldId: "zh-2", isDirty: false, saving: false, loadingWorld: false, readOnlyInspect: false,
    variants: [variant("en-1", true, "en"), variant("zh-1", true), variant("zh-2", false)],
  });
  const view = await render();
  assert.match(view.host.textContent ?? "", /卡的设置在「主」版本里改/);
  const button = view.host.querySelector("button")!;
  assert.equal(button.textContent, "打开主版本");
  await act(async () => { button.click(); });
  assert.deepEqual(view.navigations, [{ to: "/app/worlds/$worldId/edit", params: { worldId: "zh-1" } }]);
  await view.unmount();
});

test("an inspecting admin gets the line but no button", async () => {
  useEditorStore.setState({
    serverWorldId: "zh-2", readOnlyInspect: true,
    variants: [variant("zh-1", true), variant("zh-2", false)],
  });
  const view = await render();
  assert.equal(view.host.querySelector("button"), null);
  await view.unmount();
  useEditorStore.setState({ readOnlyInspect: false });
});
