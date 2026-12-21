import assert from "node:assert/strict";
import test from "node:test";
import { buildAPI, resolveApiCall } from "../../../sandbox/sandbox-context";
import { unwrapMessage, type SandboxMessage } from "../../../sandbox/protocol";

type ApiCall = Extract<SandboxMessage, { type: "api-call" }>;

function setup(t: import("node:test").TestContext, batched: boolean) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const sent: ApiCall[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { parent: { postMessage(data: unknown) { const m = unwrapMessage<SandboxMessage>(data); if (m?.type === "api-call") sent.push(m); } } },
  });
  t.after(() => { if (previous) Object.defineProperty(globalThis, "window", previous); else Reflect.deleteProperty(globalThis, "window"); });
  const api = buildAPI({
    variables: {}, globalVariables: {}, worldName: "Test", worldId: "w1", sessionId: "s1", messages: [], mode: "session",
    ...(batched ? { batchedVariableWrites: true } : {}),
  } as unknown as Parameters<typeof buildAPI>[0]);
  return { api, sent };
}

// The flush is a message-channel task: in a browser it runs next; Node may take a few turns.
async function flushed(sent: ApiCall[], count: number) {
  for (let i = 0; i < 100 && sent.length < count; i++) await new Promise((resolve) => setTimeout(resolve, 5));
}

// Lavan 2026-12-14: a button that set eight variables and then ran a behavior
// sent eight messages; the host saved the first alone, then the other seven,
// and the behavior waited behind both saves.
test("writes from one run of the card's code reach the host as one message, in order", async (t) => {
  const { api, sent } = setup(t, true);
  for (let i = 0; i < 8; i++) api.setVariable(`v${i}`, i);
  assert.equal(sent.length, 0, "held until the code yields");
  await flushed(sent, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.method, "setVariables");
  assert.deepEqual((sent[0]!.args[0] as unknown[][]).map((w) => [w[0], w[1]]), Array.from({ length: 8 }, (_, i) => [`v${i}`, i]));
});

test("held writes leave before anything the card sends next", async (t) => {
  const { api, sent } = setup(t, true);
  api.setVariable("hp", 3);
  api.setVariable("mp", 4);
  const waiting = api.executeActionAndWait("fight");
  api.setVariable("turn", 2);
  api.sendMessage("go");
  assert.deepEqual(sent.map((m) => m.method), ["setVariables", "executeActionAndWait", "setVariable", "sendMessage"]);
  assert.deepEqual(sent[0]!.args[0], [["hp", 3, undefined], ["mp", 4, undefined]]);
  resolveApiCall(sent[1]!.callId, { applied: true, variables: {}, firedIds: [] });
  await waiting;
  await flushed(sent, 5);
  assert.equal(sent.length, 4, "nothing is sent twice");
});

test("a single write still goes as a plain setVariable", async (t) => {
  const { api, sent } = setup(t, true);
  api.setVariable("hp", 1, { silent: true } as never);
  await flushed(sent, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.method, "setVariable");
  assert.deepEqual(sent[0]!.args, ["hp", 1, { silent: true }]);
});

test("a host that never offered batching gets each write as before", (t) => {
  const { api, sent } = setup(t, false);
  api.setVariable("a", 1);
  api.setVariable("b", 2);
  assert.deepEqual(sent.map((m) => [m.method, m.args[0]]), [["setVariable", "a"], ["setVariable", "b"]]);
});

function setupWithActions(t: import("node:test").TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const sent: ApiCall[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { parent: { postMessage(data: unknown) { const m = unwrapMessage<SandboxMessage>(data); if (m?.type === "api-call") sent.push(m); } } },
  });
  t.after(() => { if (previous) Object.defineProperty(globalThis, "window", previous); else Reflect.deleteProperty(globalThis, "window"); });
  const api = buildAPI({
    variables: {}, globalVariables: {}, worldName: "Test", worldId: "w1", sessionId: "s1", messages: [], mode: "session",
    batchedVariableWrites: true, variableWritesWithActions: true,
  } as unknown as Parameters<typeof buildAPI>[0]);
  return { api, sent };
}

test("a host that takes writes with a press gets them inside the press, not before it", async (t) => {
  const { api, sent } = setupWithActions(t);
  api.setVariable("hp", 3);
  api.setVariable("mp", 4);
  const waiting = api.executeActionAndWait("fight", { item: "potion" });
  assert.deepEqual(sent.map((m) => m.method), ["executeActionAndWait"]);
  assert.deepEqual(sent[0]!.args, ["fight", { item: "potion" }, [["hp", 3, undefined], ["mp", 4, undefined]]]);
  resolveApiCall(sent[0]!.callId, { applied: true, variables: {}, firedIds: [] });
  await waiting;

  // Nothing held: the press looks as it always did.
  const plain = api.executeActionAndWait("rest");
  assert.deepEqual(sent.at(-1)!.args, ["rest"]);
  resolveApiCall(sent.at(-1)!.callId, { applied: true, variables: {}, firedIds: [] });
  await plain;
  await flushed(sent, 99);
  assert.equal(sent.length, 2, "the writes were not sent a second time");
});
