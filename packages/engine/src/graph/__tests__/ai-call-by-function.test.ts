import { describe, it, expect } from "vitest";
import { aiCallsByFunction, nameOfFunction, nameOfPurpose, readableFunctionName } from "../ai-call-scan.js";

// Cards ask the model through helpers of their own (a retry, a second model,
// a racer) and from functions named for the work. The Map shows one AI per
// function that asks, named after it, not one box per retry in the helper.

const HELPERS = `
async function once(api, opts) {
  return await api.ai.complete(Object.assign({}, opts, { maxTokens: 400 }));
}
export async function complete(api, opts) {
  try { return await once(api, opts); } catch (e) { return await api.ai.complete(Object.assign({}, opts, { model: "backup" })); }
}
`;

describe("aiCallsByFunction", () => {
  it("sees through a card's own helpers to the functions that ask, one AI each", () => {
    const calls = aiCallsByFunction({
      "brain.tsx": `${HELPERS}
export async function rateRiderRaw(api, ride) {
  var sys = "You play a rideshare driver in a comedy game about hailing rides. Rate the rider. Output JSON only: {\\"stars\\": 3, \\"review\\": \\"text\\"}";
  var raw = await complete(api, { messages: [{ role: "system", content: sys }, { role: "user", content: ride.log }] });
  if (!raw) raw = await complete(api, { messages: [{ role: "system", content: sys + " Shorter." }] });
  return raw;
}
`,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ fn: "rateRiderRaw", sites: 2 });
    expect(calls[0]!.purpose).toMatch(/^You play a rideshare driver/);
    expect(calls[0]!.returns).toEqual(expect.arrayContaining(["stars", "review"]));
  });

  it("calls the AI in a small closure by the function around it", () => {
    const calls = aiCallsByFunction({
      "brain.tsx": `${HELPERS}
export async function errandOutcome(api, day) {
  var sys = "You write what happened on the errand in two short sentences, as a comedy game's narrator.";
  var once = async function (note) {
    return await complete(api, { messages: [{ role: "system", content: sys + (note || "") }] });
  };
  return (await once()) || (await once(" Again."));
}
`,
    });
    expect(calls.map((c) => c.fn)).toEqual(["errandOutcome"]);
  });

  it("follows a method the card builds (yumina.post) and names a minified function by its instructions", () => {
    const calls = aiCallsByFunction({
      "index.tsx": `
function dialog(ref) {
  function complete(options, signal) { return ref.current.ai.complete({ ...options, reasoningEffort: "none" }); }
  return {
    async post(path, body, signal) {
      const content = await complete({ model: body.model, messages: body.messages }, signal);
      return { choices: [{ message: { content } }] };
    },
  };
}
async function BI(n, e) {
  let s = await n.yumina.post("/chat/completions", { messages: e, max_tokens: 300 });
  return s.choices[0].message.content;
}
async function FI(n, e) {
  return await BI(n, [{ role: "system", content: "You score one answer at a satirical U.S. Senate hearing game. Reply with JSON only." }, { role: "user", content: e }]);
}
`,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.fn).toBeUndefined();
    expect(calls[0]!.purpose).toBe("You score one answer at a satirical U.S. Senate hearing game.");
    expect(nameOfPurpose(calls[0]!.purpose!)).toBe("Score one answer");
  });

  it("draws an SDK character as the AI, with what each turn hands it", () => {
    const calls = aiCallsByFunction({
      "index.tsx": `
function session(ref) {
  return {
    character(key, card) {
      return {
        async say(line, { inputs }) {
          return ref.current.ai.complete({ messages: [{ role: "system", content: card.world.entries.map((x) => x.content).join("") }, { role: "user", content: line }] });
        },
      };
    },
  };
}
function senatorFor(n, who) {
  const card = Card.inline({ name: "Senator " + who.name, entries: [{ name: "who", content: "You are U.S. Senator " + who.name + ". " + who.style }] });
  return n.yumina.character("senator-" + who.id, card);
}
async function turn(n, who, t) {
  return senatorFor(n, who).say(t.answer, { inputs: { cut_off: !!t.cut, earlier: t.record } });
}
`,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ label: "Senator", inputs: ["cut_off", "earlier"] });
    expect(calls[0]!.purpose).toMatch(/^You are U\.S\. Senator/);
  });

  it("reads a bundle call by call", () => {
    const line = "x".repeat(4000);
    const calls = aiCallsByFunction({ "index.tsx": `var a=1;/*${line}*/\nfunction r(api){return api.ai.complete({messages:[{role:"user",content:"You are the referee of this game, answer in one line."}]})}` });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.fn).toBeUndefined();
  });
});

describe("names", () => {
  it("says a function's name and an instruction as a few words", () => {
    expect(nameOfFunction("driverTurnInner")).toBe("Driver turn");
    expect(nameOfFunction("weekEndingRaw")).toBe("Week ending");
    expect(nameOfFunction("aiDecide")).toBe("AI decide");
    expect(nameOfPurpose("You write what happens after a satirical Senate hearing.")).toBe("Write what happens");
    expect(nameOfPurpose("You are the voice of Nvidia CEO Jensen Huang at a U.S. Senate hearing.")).toBe("Voice of Nvidia CEO Jensen Huang");
    expect(nameOfPurpose("Translate this U.S. senator's spoken line at a hearing into Chinese.")).toBe("Translate U.S. senator's spoken line");
    expect(nameOfFunction("flVerify")).toBe("Verify");
    expect(readableFunctionName("flVerify")).toBe(false);
    expect(readableFunctionName("rateRiderRaw")).toBe(true);
  });
});
