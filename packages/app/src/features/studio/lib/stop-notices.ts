/**
 * The assistant's stop notices are written by the server in English
 * (routes/agent.ts, lib/studio-tools/play-stall.ts, read-progress.ts): the
 * server does not know the interface language. Shown here in the creator's.
 * stop-notices.test.ts checks these match the server's text.
 */
export const DUPLICATE_WRITE_NOTICE = "Stopped: the assistant repeated exactly the same edit twice in a row, so the run was ended to avoid a loop. Whatever the first attempt changed is already saved — check the result, then tell the assistant what still needs to change.";
export const PLAY_STALL_NOTICE = "Stopped: the assistant kept trying to play the card after several playtests or looks got nowhere (a model refusal, or a button the preview browser cannot press), so the run was ended to save your mushies. Pick another play model, or tell the assistant which one to test with.";
const READ_SPIRAL = /Stopped: "([^"\n]{1,200})" was requested three times with identical arguments — the same call can only return the same answer\.[^\n]*/g;

type Translate = (key: string, options?: Record<string, unknown>) => string;

export function localizeStopNotices(text: string, t: Translate): string {
  if (!text.includes("Stopped: ")) return text;
  return text
    .split(DUPLICATE_WRITE_NOTICE).join(t("studio.aiChat.stopNotice.duplicateWrite"))
    .split(PLAY_STALL_NOTICE).join(t("studio.aiChat.stopNotice.playStall"))
    .replace(READ_SPIRAL, (_, id: string) => t("studio.aiChat.stopNotice.readSpiral", { id, interpolation: { escapeValue: false } }));
}
