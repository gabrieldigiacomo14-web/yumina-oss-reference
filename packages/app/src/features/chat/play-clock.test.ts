import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { useUiStore } from "../../stores/ui";
import { clockPlacement, isSmallHours, plainChatMargin, msToNextMinute, noteClockSeen, READING_BREAK_MS, readingSpan, resetReadingClock, skyPhase } from "./play-clock";

test("the clock turns over on the minute", () => {
  const at = Date.UTC(2026, 11, 13, 1, 59, 42, 500);
  assert.equal(msToNextMinute(at), 17_500);
  assert.equal(msToNextMinute(Date.UTC(2026, 11, 13, 2, 0, 0, 0)), 60_000);
});

test("the clock is off until the player turns it on, and stays a plain yes or no", () => {
  assert.equal(useUiStore.getState().showClock, false);
  useUiStore.getState().setShowClock(true);
  assert.equal(useUiStore.getState().showClock, true);
  useUiStore.getState().setShowClock("yes" as never);
  assert.equal(useUiStore.getState().showClock, false);
});

test("the \"+\" menu switch reaches the host, and the host shows the time in the header and over fullscreen play", () => {
  const renderer = readFileSync(new URL("./world-renderer.tsx", import.meta.url), "utf8");
  assert.match(renderer, /case "setShowClock":[\s\S]{0,160}setShowClock\(args\[0\]\)/);
  const input = readFileSync(new URL("../../../sandbox/chat/message-input.tsx", import.meta.url), "utf8");
  assert.match(input, /api\.setShowClock\(!api\.showClock\)/);
  assert.match(readFileSync(new URL("./session-header.tsx", import.meta.url), "utf8"), /<PlayClock /);
  const view = readFileSync(new URL("./chat-view.tsx", import.meta.url), "utf8");
  assert.match(view, /theaterMode && clockAt === "corner" && <PlayClockTab \/>/);
  assert.match(view, /clockAt === "strip" && <PlayClockStrip \/>/);
  assert.match(view, /clock=\{clockAt === "strip" \? undefined : <PlayClock /);
});

test("theater mode on a card that draws its own screen: the time is in the play tab or at the top edge, never left over the card", () => {
  const view = readFileSync(new URL("./chat-view.tsx", import.meta.url), "utf8");
  // touch: inside the tab the player opens, only while it is open
  assert.match(view, /theaterMode && <ImmersiveExitButton showClock=\{clockAt === "bar"\} \/>/);
  assert.match(view, /showClock && !exitCollapsed && <PlayClockPill \/>/);
  // computer: only after the pointer reaches the top edge, and gone again a few seconds later
  assert.match(view, /theaterMode && clockAt === "bar" && <TheaterEdgeClock \/>/);
  const edge = view.slice(view.indexOf("function TheaterEdgeClock"), view.indexOf("function ImmersiveExitButton"));
  assert.match(edge, /TOP_EDGE_ALWAYS_PX/);
  assert.match(edge, /yumina:top-edge/);
  assert.match(edge, /setTimeout\(\(\) => setVisible\(false\)/);
  assert.match(edge, /if \(isTouch \|\| !visible\) return null/);
});

test("the band above a phone's chat adds no notch inset of its own: the play page already keeps the notch clear", () => {
  const clock = readFileSync(new URL("./play-clock.tsx", import.meta.url), "utf8");
  const strip = clock.slice(clock.indexOf("export function PlayClockStrip"));
  assert.doesNotMatch(strip, /safe-area-inset-top/);
  const css = readFileSync(new URL("../../styles/globals.css", import.meta.url), "utf8");
  assert.match(css, /\[data-play-page="true"\] \.app-shell-main \{\s*padding-top: max\(0px, calc\(var\(--mobile-safe-top\)/);
});

test("a card that draws its own screen keeps it: the time goes in the play bar, never over the card", () => {
  assert.equal(clockPlacement(true, 1920), "bar");
  assert.equal(clockPlacement(true, 390), "bar");
});

test("a plain chat has the corner seal only where the margin is wide, and its own band above the story elsewhere", () => {
  // 1440 screen with the sidebar (1344), a 1280 laptop with it (1192), a wide monitor: room beside the text
  for (const width of [1344, 1192, 1920, 1680, 1500]) assert.equal(clockPlacement(false, width), "corner", String(width));
  // a phone, a tablet, a narrow window, and 1440 without the sidebar, where the text column is widest
  for (const width of [390, 820, 1100, 1440]) assert.equal(clockPlacement(false, width), "strip", String(width));
  // the margin the transcript leaves (globals.css): 1192 px wide measured 124 px on screen
  assert.ok(Math.abs(plainChatMargin(1192) - 124) <= 2);
});

test("every language names the switch, in the chat and in Settings", () => {
  const i18n = readFileSync(new URL("../../../sandbox/chat/i18n.ts", import.meta.url), "utf8");
  assert.equal(i18n.match(/^\s*showClock: /gm)?.length, 8);
  for (const lang of ["en", "zh", "zh-Hant", "es", "ja", "ko", "id", "ru"]) {
    const settings = JSON.parse(readFileSync(new URL(`../../locales/${lang}/settings.json`, import.meta.url), "utf8"));
    assert.equal(typeof settings.display.readingAppearance.showClock, "string", lang);
  }
});

test("the glyph follows the sky: sun by day, sun on the horizon at dusk and dawn, moon at night", () => {
  assert.equal(skyPhase(12), "day");
  assert.equal(skyPhase(7), "day");
  assert.equal(skyPhase(18), "dusk");
  assert.equal(skyPhase(6), "dusk");
  assert.equal(skyPhase(21), "night");
  assert.equal(skyPhase(2), "night");
  assert.equal(isSmallHours(2), true);
  assert.equal(isSmallHours(23), false);
  assert.equal(isSmallHours(5), false);
});

test("reading time says nothing under an hour, then hours and minutes in fives", () => {
  assert.equal(readingSpan(59 * 60_000), null);
  assert.deepEqual(readingSpan(60 * 60_000), { h: 1, m: 0 });
  assert.deepEqual(readingSpan(134 * 60_000), { h: 2, m: 10 });
});

test("reading time starts when the clock first shows and starts over after a long break", () => {
  resetReadingClock();
  const t0 = Date.UTC(2026, 11, 13, 22, 0);
  assert.equal(noteClockSeen(t0), t0);
  assert.equal(noteClockSeen(t0 + 60_000), t0, "each minute keeps the same start");
  const back = t0 + 60_000 + READING_BREAK_MS + 1;
  assert.equal(noteClockSeen(back), back, "away longer than the break: a new stretch");
  resetReadingClock();
});

test("the time played reads as play, not as a seen-receipt", () => {
  const zh = JSON.parse(readFileSync(new URL("../../locales/zh/chat.json", import.meta.url), "utf8"));
  const hant = JSON.parse(readFileSync(new URL("../../locales/zh-Hant/chat.json", import.meta.url), "utf8"));
  assert.equal(zh.clock.reading, "已玩 {{duration}}");
  assert.equal(hant.clock.reading, "已玩 {{duration}}");
});

test("every language says how long the player has been reading", () => {
  for (const lang of ["en", "zh", "zh-Hant", "es", "ja", "ko", "id", "ru"]) {
    const chat = JSON.parse(readFileSync(new URL(`../../locales/${lang}/chat.json`, import.meta.url), "utf8"));
    assert.match(chat.clock.reading, /\{\{duration\}\}/, lang);
    assert.match(chat.clock.hours, /\{\{count\}\}/, lang);
    assert.match(chat.clock.hoursMinutes, /\{\{h\}\}[\s\S]*\{\{m\}\}/, lang);
  }
});
