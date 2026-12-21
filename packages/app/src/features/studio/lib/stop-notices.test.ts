import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DUPLICATE_WRITE_NOTICE, PLAY_STALL_NOTICE, localizeStopNotices } from "./stop-notices";

const server = (path: string) => readFileSync(new URL(`../../../../../server/src/${path}`, import.meta.url), "utf8");
const locale = (lang: string) => JSON.parse(readFileSync(new URL(`../../../locales/${lang}/editor.json`, import.meta.url), "utf8")).studio.aiChat.stopNotice;

test("the notices match what the server sends", () => {
  assert.ok(server("routes/agent.ts").includes(JSON.stringify(DUPLICATE_WRITE_NOTICE)));
  assert.ok(server("lib/studio-tools/play-stall.ts").includes(JSON.stringify(PLAY_STALL_NOTICE)));
  assert.ok(server("lib/studio-tools/read-progress.ts").includes('`Stopped: "${id}" was requested three times with identical arguments — the same call can only return the same answer.'));
});

test("every interface language has all three", () => {
  for (const lang of ["en", "zh", "zh-Hant", "ja", "ko", "es", "ru", "id"]) {
    const notes = locale(lang);
    for (const key of ["duplicateWrite", "playStall", "readSpiral"]) assert.ok(typeof notes[key] === "string" && notes[key].length > 20, `${lang}.${key}`);
    assert.ok(notes.readSpiral.includes("{{id}}"), `${lang} names the file`);
  }
});

test("a notice is shown in the interface language, other text is left alone", () => {
  const zh = locale("zh");
  const t = (key: string, options?: Record<string, unknown>) => {
    const text = zh[key.split(".").at(-1)!] as string;
    return options?.id ? text.replace("{{id}}", String(options.id)) : text;
  };
  assert.equal(localizeStopNotices(DUPLICATE_WRITE_NOTICE, t), zh.duplicateWrite);
  assert.equal(localizeStopNotices(`Done.\n\n${PLAY_STALL_NOTICE}`, t), `Done.\n\n${zh.playStall}`);
  const spiral = 'Stopped: "index.tsx" was requested three times with identical arguments — the same call can only return the same answer. If you\'re chasing a syntax error, call validate_world.';
  assert.equal(localizeStopNotices(spiral, t), zh.readSpiral.replace("{{id}}", "index.tsx"));
  assert.equal(localizeStopNotices("Stopped: nothing to see", t), "Stopped: nothing to see");
});
