import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GameStateManager } from "@yumina/engine";
import { applyPersonaMetadata, applyPersonaMetadataToState, personaIdentityReceipt, omitPersonaMetadata, omitSummaryMetadata } from "./persona-metadata.js";

function metadataRecorder(initial: Record<string, unknown> = {}) {
  const metadata = { ...initial };
  const stateManager = {
    setMetadata(key: string, value: unknown) {
      metadata[key] = value;
    },
  } as unknown as GameStateManager;
  return { metadata, stateManager };
}

describe("applyPersonaMetadata", () => {
  it("marks an active persona and writes all prompt-facing fields", () => {
    const { metadata, stateManager } = metadataRecorder();

    applyPersonaMetadata(
      stateManager,
      {
        name: "Alex",
        avatarUrl: "alex.png",
        appearance: "silver hair",
        personality: "reserved",
        backstory: "from the old city",
      },
      { username: "account-name" },
    );

    assert.equal(metadata.personaActive, true);
    assert.equal(metadata.personaName, "Alex");
    assert.equal(metadata.personaAppearance, "silver hair");
    assert.equal(metadata.personaPersonality, "reserved");
    assert.equal(metadata.personaBackstory, "from the old city");
  });

  it("clears stale persona details while preserving the account identity for {{user}}", () => {
    const { metadata, stateManager } = metadataRecorder({
      personaActive: true,
      personaName: "Old Persona",
      personaAppearance: "stale appearance",
      personaPersonality: "stale personality",
      personaBackstory: "stale backstory",
    });

    applyPersonaMetadata(stateManager, null, {
      username: "account-name",
      image: "account.png",
    });

    assert.deepEqual(metadata, {
      personaActive: false,
      personaName: "account-name",
      personaImage: "account.png",
      personaAppearance: "",
      personaPersonality: "",
      personaBackstory: "",
      personaEntries: [],
    });
  });
});

describe("the account name in {{user}}", () => {
  const nameAfter = (account: Parameters<typeof applyPersonaMetadataToState>[2], metadata: Record<string, unknown> = {}) => {
    const state = { metadata };
    applyPersonaMetadataToState(state, null, account);
    return state.metadata.personaName;
  };

  it("is the nickname as the player typed it", () => {
    assert.equal(nameAfter({ name: "Lavan", username: "lavan", displayUsername: "lavan" }), "Lavan");
    assert.equal(nameAfter({ name: " 小 明 ", username: "xm4821" }), "小 明");
  });

  it("is the username when the nickname can't be used", () => {
    for (const name of ["", "  ", null, undefined, "User", "player", "someone@example.com"]) {
      assert.equal(nameAfter({ name, username: "lavan", displayUsername: "LaVan" }), "LaVan");
    }
    assert.equal(nameAfter({}), undefined);
  });

  it("keeps a running story's hero, and only fixes their capitals", () => {
    const running = { personaActive: false, personaName: "anna4821" };
    assert.equal(nameAfter({ name: "Anna Lee", username: "anna4821" }, { ...running }), "anna4821");
    assert.equal(nameAfter({ name: "Lavan", username: "lavan" }, { personaActive: false, personaName: "lavan" }), "Lavan");
    // A persona that happened to be called like the username is not the account's name.
    assert.equal(nameAfter({ name: "Anna Lee", username: "anna4821" }, { personaActive: true, personaName: "anna4821" }), "Anna Lee");
  });

  it("gives the persona receipt the same name the next turn will use", () => {
    const binding = { personaLocked: true, sessionPersona: { persona: null } };
    const account = { name: "Anna Lee", username: "anna4821" };
    assert.equal(personaIdentityReceipt("s", binding, account, { personaActive: false, personaName: "anna4821" }).state.metadata.personaName, "anna4821");
    assert.equal(personaIdentityReceipt("s", binding, account, null).state.metadata.personaName, "Anna Lee");
  });
});

describe("omitPersonaMetadata", () => {
  it("removes every identity field written by the persona overlay and preserves gameplay", () => {
    const { metadata, stateManager } = metadataRecorder({ weather: "rain", personaQuest: "a gameplay value" });
    applyPersonaMetadata(stateManager, { name: "Ari", backstory: "Unplayed lore", entries: [{ title: "Family", content: "Unplayed family" }] }, {});
    const state = { metadata, variables: { personaName: "a creator variable", coins: 3 }, turnCount: 2 };
    const before = structuredClone(state);
    Object.freeze(metadata);
    Object.freeze(state);
    assert.deepEqual(omitPersonaMetadata(state), {
      metadata: { weather: "rain", personaQuest: "a gameplay value" },
      variables: state.variables, turnCount: 2,
    });
    assert.deepEqual(state, before);
  });

  it("also excludes account identity when the persona is disabled", () => {
    const { metadata, stateManager } = metadataRecorder();
    applyPersonaMetadata(stateManager, null, { username: "private-handle", image: "private-image" });
    assert.deepEqual(omitPersonaMetadata({ metadata }), { metadata: {} });
  });

  it("tolerates absent or malformed legacy states without inventing gameplay", () => {
    for (const state of [null, undefined, 7, "legacy", [], {}, { metadata: null }, { metadata: [] }, { metadata: "legacy" }]) {
      assert.deepEqual(omitPersonaMetadata(state), state);
    }
  });
});

describe("omitSummaryMetadata", () => {
  it("removes legacy transcript mirrors without deleting creator variables or rewriting snapshots", () => {
    const mirrors = { lastMessage: "old assistant", lastCharMessage: "old character", lastUserMessage: "old user",
      lastUserMessageAt: "old timestamp", model: "old model" };
    const state = { metadata: { ...mirrors, personaBackstory: "old persona", weather: "rain" },
      variables: { ...mirrors, personaBackstory: "creator-authored gameplay value" }, turnCount: 9 };
    const original = structuredClone(state);
    Object.freeze(state.metadata);
    Object.freeze(state);
    assert.deepEqual(omitSummaryMetadata(state), { metadata: { weather: "rain" }, variables: state.variables, turnCount: 9 });
    assert.deepEqual(state, original, "rewind snapshots remain unchanged");
  });

  it("preserves absent and malformed legacy state shapes", () => {
    for (const state of [null, undefined, 7, "legacy", [], {}, { metadata: null }, { metadata: [] }, { metadata: "legacy" }]) {
      assert.deepEqual(omitSummaryMetadata(state), state);
    }
  });
});
