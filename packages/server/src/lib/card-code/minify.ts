/**
 * An interface its author keeps from others (lib/sealed-entries.ts) reaches
 * players as compiled code, which the browser must have to run it. Sucrase's
 * output is the source with its types and JSX rewritten, comments and names
 * included, so a kept interface goes out minified as well: comments gone,
 * local names shortened, the way any website ships its code.
 *
 * The code is first given the exact shape the app runs it in (cardCodeBody:
 * module syntax stripped, a final return of its default export), then wrapped
 * in a function whose parameters are the names the app passes in (React,
 * useYumina, the chat components, exports, module), so the minifier sees the
 * same scope the browser does.
 *
 * The parameters matter. A bundled card whose entry file imports something AS
 * one of those names (`import { LocalizedReact as React } from "./l10n"`)
 * turns into a top-level `var React = …`. In the browser that `var` is the
 * parameter itself: every file evaluated before the assignment still sees the
 * real React. Wrapped in a function without parameters, the minifier treated
 * it as a fresh local, renamed it, and those files read `undefined` (12/12,
 * "Cannot read properties of undefined (reading 'Fragment')" on the Spanish
 * My Hero Academia card).
 *
 * The minifier's whole output is kept as it is (its helpers sit outside the
 * wrapper) and ends by calling the wrapper with the real names, in order, so
 * every name inside it binds exactly as it does unminified.
 *
 * keepNames: a function or class keeps its `.name`, which a card may compare
 * (`node.type.name === 'JjkNowCard'`); only local variable names shorten.
 * target: the app's own browser floor (vite.config.ts), so the minifier never
 * writes syntax those browsers cannot parse (keepNames alone writes class
 * `static {}` blocks, Safari 16.4+).
 */
import { transform } from "esbuild";
import { cardCodeBody } from "@yumina/shared";

const WRAPPER = "__yumina_card__";

/** Every name tsx-component-builder.ts and tsx-bundler.ts pass to a card's
 *  code (minify.test.ts checks both lists against this one). */
export const CARD_RUNTIME_NAMES = [
  "React",
  "useYumina",
  "useAssetFont",
  "Icons",
  "ChatCanvas",
  "Chat",
  "MessageList",
  "MessageInput",
  "ModelPickerModal",
  "ModelTrigger",
  "SessionMemoryModal",
  "LoreSlot",
  "LoreButton",
  "LorePanel",
  "LoreGroup",
  "LoreSwitch",
  "RigCharacter",
  "RoomParty",
  "loadThree",
  "loadWorld",
  "exports",
  "module",
] as const;

/** The app's JS floor (packages/app/vite.config.ts: Vite "modules"). */
const BROWSER_FLOOR = ["chrome87", "edge88", "firefox78", "safari14"];

export async function minifyCardCode(code: string): Promise<string> {
  const wrapped = `function ${WRAPPER}(${CARD_RUNTIME_NAMES.join(",")}){\n${cardCodeBody(code)}\n}`;
  const out = await transform(wrapped, {
    loader: "js", minify: true, keepNames: true, target: BROWSER_FLOOR, legalComments: "none", charset: "utf8",
  });
  const text = out.code.trim();
  if (!text.includes(`function ${WRAPPER}(`)) throw new Error("minified card code lost its wrapper");
  const body = `${text}\nreturn ${WRAPPER}(${CARD_RUNTIME_NAMES.join(",")});`;
  // The app runs it with new Function(); a body it cannot parse never ships.
  new Function(...CARD_RUNTIME_NAMES, body);
  return body;
}
