import { test } from "node:test";
import assert from "node:assert/strict";
import { runBehaviorCode, type BehaviorCodeApi } from "../../sandbox/behavior-code";

function fakeApi(variables: Record<string, unknown>) {
  const patches: Record<string, unknown>[] = [];
  const api: BehaviorCodeApi = {
    variables,
    setVariable: () => {},
    patchVariables: async (values) => { patches.push(values); },
    showToast: () => {},
    sendMessage: () => {},
    callAi: async () => null,
  };
  return { api, patches };
}

// A turn-end dedupe: the sandbox still holds last turn's list when the event
// lands, so the code must read the list the turn left behind.
test("behaviour code reads the values the turn left, not the sandbox's older copy", async () => {
  const { api, patches } = fakeApi({ rel: ["A", "A"], mood: 1 });
  const source = `const list = ctx.get("relations"); const seen = [...new Set(list)]; if (seen.length !== list.length) ctx.set("relations", seen);`;
  await runBehaviorCode(source, api, { relations: "rel" }, {}, { rel: ["A", "B", "B", "C"] });
  assert.deepEqual(patches, [{ rel: ["A", "B", "C"] }]);
});

test("without the turn's values, behaviour code reads the sandbox's own", async () => {
  const { api, patches } = fakeApi({ hp: 3 });
  await runBehaviorCode(`ctx.add("hp", 2);`, api, {});
  assert.deepEqual(patches, [{ hp: 5 }]);
});
