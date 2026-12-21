import assert from "node:assert/strict";
import test from "node:test";
import { buildAPI, clubAPI } from "../../../sandbox/sandbox-context";
import { unwrapMessage, type SandboxMessage } from "../../../sandbox/protocol";

// api.club (members-only parts, 2026-12-15): what the server said of the player and the creator's club, read-only.

function apiWith(club: unknown, t: import("node:test").TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const sent: SandboxMessage[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { parent: { postMessage(data: unknown) { const m = unwrapMessage<SandboxMessage>(data); if (m) sent.push(m); } } },
  });
  t.after(() => { if (previous) Object.defineProperty(globalThis, "window", previous); else Reflect.deleteProperty(globalThis, "window"); });
  const api = buildAPI({
    variables: {}, globalVariables: {}, worldName: "Test", worldId: "w1", sessionId: "s1", messages: [], mode: "session", club,
  } as unknown as Parameters<typeof buildAPI>[0]);
  return { api, sent };
}

test("a member reads their rank and the ranks they meet", (t) => {
  const { api } = apiWith({ member: true, rankName: "Tower", all: false, meets: ["lamp", "tower"] }, t);
  assert.equal(api.club.member, true);
  assert.equal(api.club.rankName, "Tower");
  assert.equal(api.club.meetsRank("lamp"), true);
  assert.equal(api.club.meetsRank("tower"), true);
  assert.equal(api.club.meetsRank("keeper"), false);
});

test("no answer from the server is no membership; the creator's team meets every rank", (t) => {
  for (const club of [undefined, null, "member", 1]) {
    const { api } = apiWith(club, t);
    assert.equal(api.club.member, false);
    assert.equal(api.club.rankName, null);
    assert.equal(api.club.meetsRank("lamp"), false);
  }
  const { api } = apiWith({ member: true, rankName: null, all: true, meets: [] }, t);
  assert.equal(api.club.meetsRank("anything"), true);
});

test("the card cannot write it: frozen, no setter, nothing sent to the host", (t) => {
  const view = { member: false, rankName: null, all: false, meets: [] as string[] };
  const { api, sent } = apiWith(view, t);
  assert.ok(Object.isFrozen(api.club));
  assert.throws(() => { "use strict"; (api.club as { member: boolean }).member = true; }, TypeError);
  assert.throws(() => { (api.club as unknown as { meetsRank: () => boolean }).meetsRank = () => true; }, TypeError);
  assert.equal(api.club.member, false);
  assert.equal(api.club.meetsRank("tower"), false);
  // the server's own object is read once: changing it afterwards changes nothing the card already holds
  view.meets.push("tower");
  assert.equal(api.club.meetsRank("tower"), false);
  assert.equal(sent.length, 0, "reading or trying to write api.club sends nothing to the host");
  // and there is no API that writes it
  assert.equal(Object.keys(api.club).sort().join(","), "meetsRank,member,rankName");
  assert.equal(typeof (api as unknown as Record<string, unknown>).setClub, "undefined");
});

test("the same answer gives the same object, so a card's effects do not rerun", () => {
  const view = { member: true, rankName: "Lamp", all: false, meets: ["lamp"] };
  assert.equal(clubAPI(view), clubAPI(view));
  assert.equal(clubAPI(null), clubAPI(undefined));
});
