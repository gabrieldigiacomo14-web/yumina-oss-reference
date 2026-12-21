import assert from "node:assert/strict";
import test from "node:test";
import React, { act, createElement } from "react";
import { JSDOM } from "jsdom";

// The player's own line in the stock chat carries their face beside 「你」 only when the host hands over
// user.chatFace: this chat's persona's picture, with that persona's "show in chat" switch on. The account
// picture (user.avatar) is never used for it. Left out where the line may not be theirs and where the card
// draws its own messages.

const FACE = "https://example.test/persona.png";
const PORTRAIT = "https://example.test/mara.png";

test("the player's line shows their own face in the stock chat, and nowhere it could be wrong", async () => {
  const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true, url: "http://localhost" });
  const keys = ["window", "document", "navigator", "Element", "HTMLElement", "Node", "MutationObserver", "CustomEvent",
    "MouseEvent", "Event", "Image", "requestAnimationFrame", "cancelAnimationFrame", "ResizeObserver", "React", "IS_REACT_ACT_ENVIRONMENT"] as const;
  const saved = new Map(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const key of keys) {
    const value = key === "React" ? React : key === "IS_REACT_ACT_ENVIRONMENT" ? true
      : (dom.window as unknown as Record<string, unknown>)[key];
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  class TestResizeObserver { observe() {} unobserve() {} disconnect() {} }
  globalThis.ResizeObserver = TestResizeObserver as unknown as typeof ResizeObserver;
  const { createRoot } = await import("react-dom/client");
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  try {
    const [{ MessageList }, { YuminaContext, buildAPI }] = await Promise.all([
      import("../../../sandbox/chat/message-list"), import("../../../sandbox/sandbox-context"),
    ]);
    const messages = [
      { id: "m0", sessionId: "s1", role: "user" as const, content: "走吗？", createdAt: "2026-12-16T00:00:00Z" },
      { id: "m1", sessionId: "s1", role: "assistant" as const, content: "Mara 点了点头。", createdAt: "2026-12-16T00:00:01Z" },
    ];
    const entries = [{ id: "e1", name: "Mara", role: "character", enabled: true, content: "", portrait: PORTRAIT }];
    const render = async (state: Record<string, unknown>, design: unknown = null) => {
      const api = buildAPI({ variables: {}, globalVariables: {}, worldName: "Faces", worldCover: null,
        worldId: "world", sessionId: "s1", currentUser: { id: "me" }, user: { name: "Rin", avatar: FACE, chatFace: FACE }, entries,
        messages, isStreaming: false, streamingContent: "", mode: "session", language: "en", ...state,
      } as unknown as Parameters<typeof buildAPI>[0]);
      await act(async () => root.render(createElement(YuminaContext.Provider, { value: api },
        createElement(MessageList, { rendererComponent: null, design: design as never }))));
    };
    const ownFaces = () => [...container.querySelectorAll<HTMLImageElement>("[data-own-face]")];

    // Their picture, on their line only, in the label row that already says 「你」.
    await render({});
    const mine = container.querySelector('[data-message-id="m0"]')!;
    assert.deepEqual(ownFaces().map((img) => img.getAttribute("src")), [FACE]);
    const face = mine.querySelector<HTMLImageElement>("[data-own-face]")!;
    assert.ok(face, "the face is on the player's own line");
    assert.ok(face.closest(".play-message-role"), "beside the label, not a row of its own");
    assert.match(face.closest(".play-message-role")!.textContent ?? "", /You/);
    // The same circle a character's face gets.
    const theirs = container.querySelector<HTMLImageElement>('[data-message-id="m1"] .play-message-speaker img')!;
    assert.equal(theirs.getAttribute("src"), PORTRAIT);
    for (const cls of ["h-8", "w-8", "rounded-full", "border", "object-cover"]) {
      assert.ok(face.classList.contains(cls) && theirs.classList.contains(cls), `both faces are ${cls}`);
    }

    // A picture that fails to load leaves the plain label.
    await act(async () => { face.dispatchEvent(new dom.window.Event("error")); });
    assert.equal(ownFaces().length, 0);
    assert.match(container.querySelector('[data-message-id="m0"] .play-message-role')!.textContent ?? "", /You/);

    // Switch off (or no persona picture): the line looks as it always did, even with an account picture.
    await render({ user: { name: "Rin", avatar: FACE, chatFace: null } });
    assert.equal(ownFaces().length, 0);
    assert.ok(container.querySelector('[data-message-id="m0"] .play-message-role'));
    await render({ user: { name: "Rin", avatar: null } });
    assert.equal(ownFaces().length, 0);
    assert.ok(container.querySelector('[data-message-id="m0"] .play-message-role'));

    // Someone else's chat (a read-only view): the viewer's picture never lands on the owner's lines.
    await render({ readOnly: true });
    assert.equal(ownFaces().length, 0);

    // A story room draws each player's face itself; a line there without its players is not marked as mine.
    await render({ storyRoom: { isHost: true, meId: "me", turnMode: "free", people: { me: { name: "Rin", image: FACE, roleName: null } },
      actedIds: [], heldIds: [], mine: null, waiting: null, round: { status: "idle", dueAt: null, windowMs: 0, failedCode: null },
      meReady: false, doneCount: 0, onlineCount: 1 } });
    assert.equal(ownFaces().length, 0);

    // A card that draws its own messages keeps its look.
    await render({}, { rules: [], style: { user: { bubble: true, box: { fills: [{ kind: "color", color: "rgb(1, 2, 3)" }] } } } });
    assert.equal(ownFaces().length, 0);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
