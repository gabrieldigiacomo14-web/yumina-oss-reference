import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CARD_RUNTIME_NAMES, minifyCardCode } from "./minify.js";

/** Runs a body the way the app does: every runtime name is a parameter. */
const run = (body: string, scope: Record<string, unknown>) =>
  new Function(...CARD_RUNTIME_NAMES, body)(...CARD_RUNTIME_NAMES.map((n) => scope[n]));

test("a single-file card keeps working, without its comments or local names", async () => {
  const code = `// the secret engine\nconst SECRET_TABLE = [1, 2, 3];\nexport default function App() {\n  const total = SECRET_TABLE.reduce((a, b) => a + b, 0);\n  return React.createElement("div", null, "total " + total);\n}\n`;
  const body = await minifyCardCode(code);
  assert.equal(body.includes("secret engine"), false);
  assert.equal(body.includes("SECRET_TABLE"), false);
  const App = run(body, { React: { createElement: (_t: string, _p: unknown, text: string) => text } }) as () => string;
  assert.equal(App(), "total 6");
});

test("a bundled card (module wrapper and its own return) keeps working", async () => {
  const code = `var __mod_app_0 = (function() {\n  var __exports = {};\n  // helper\n  function helperName(x) { return x * 2; }\n  function App() { return useYumina().n + helperName(2); }\n  __exports.default = App;\n  return __exports;\n})();\nvar App0 = __mod_app_0.default;\nfunction App() { return React.createElement(App0); }\n\nreturn typeof exports !== 'undefined' && exports.default ? exports.default\n  : typeof module !== 'undefined' && module.exports && module.exports.default ? module.exports.default\n  : App;\n`;
  const body = await minifyCardCode(code);
  assert.equal(body.includes("function helperName"), false);
  const App = run(body, { React: { createElement: (C: () => number) => C() }, useYumina: () => ({ n: 1 }) }) as () => number;
  assert.equal(App(), 5);
});

test("text inside strings is kept as written", async () => {
  const body = await minifyCardCode(`export default function App() { return "export default 你好 // not a comment"; }`);
  const App = run(body, {}) as () => string;
  assert.equal(App(), "export default 你好 // not a comment");
});

test("a card whose entry imports something as React still hands the real React to its other files", async () => {
  // What the bundler makes of a translated card: the l10n file reads the
  // app's React while it loads, the entry file then rebinds React to the
  // translating copy (12/12, Spanish My Hero Academia: 'Fragment' of undefined).
  const code = `var __mod_l10n = (function() {\n  var __exports = {};\n  const hostReact = React;\n  __exports.LocalizedReact = { ...hostReact, createElement(t, p, ...c) { if (t === hostReact.Fragment) return "frag:" + c.join(""); return hostReact.createElement(t, p, ...c); } };\n  return __exports;\n})();\nvar React = __mod_l10n.LocalizedReact;\nfunction App() { return React.createElement(React.Fragment, null, "hola"); }\n\nreturn App;\n`;
  const host = { Fragment: Symbol("Fragment"), createElement: () => "host" };
  const body = await minifyCardCode(code);
  assert.equal(body.includes("hostReact"), false);
  const App = run(body, { React: host }) as () => string;
  assert.equal(App(), "frag:hola");
});

test("the runtime names match what the app passes to a card's code", () => {
  for (const file of ["tsx-component-builder.ts", "tsx-bundler.ts"]) {
    const src = readFileSync(fileURLToPath(new URL(`../../../../app/src/lib/tsx/${file}`, import.meta.url)), "utf8");
    const call = /new Function\((\s*"React"[\s\S]*?)\bwrappedCode\b/.exec(src);
    assert.ok(call, `${file}: new Function call not found`);
    const names = [...(call[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(names, [...CARD_RUNTIME_NAMES], file);
  }
});

test("functions and classes keep their names, and the output stays within the app's browsers", async () => {
  // A card may pick out one of its components by name (a JJK card: node.type.name === 'JjkNowCard').
  const code = `function JjkNowCard() { return 1; }\nclass Panel {}\nconst pick = (node) => node.type.name === "JjkNowCard";\nexport default function App() { return [pick({ type: JjkNowCard }), Panel.name].join(","); }\n`;
  const body = await minifyCardCode(code);
  const App = run(body, {}) as () => string;
  assert.equal(App(), "true,Panel");
  // keepNames on its own writes class static blocks, which Safari 14 cannot parse.
  assert.equal(/static\s*\{/.test(body), false);
});
