import { describe, it, expect } from "vitest";
import { GameStateManager } from "../state/game-state-manager.js";
import { createMockVariable, createMockWorld } from "./test-utils.js";

// WorldDefinition.heldVariables: a club's member-only variables, held back from a viewer below the rank.
describe("held variables", () => {
  const hp = createMockVariable({ id: "hp", name: "HP", type: "number", defaultValue: 10 });
  const love = createMockVariable({ id: "love", name: "Love", type: "number", defaultValue: 0 });
  const full = createMockWorld({ variables: [hp, love] });
  const lessHeld = { ...createMockWorld({ variables: [hp] }), heldVariables: ["love"] };

  it("keeps a held value out of variables, untouched, and gives it back to a definition that declares it", () => {
    const stored = { worldId: full.id, variables: { hp: 7, love: 42 }, turnCount: 3, metadata: {} };
    const below = new GameStateManager(lessHeld, stored as never).getSnapshot();
    expect(below.variables).toEqual({ hp: 7 });
    expect(below.metadata.heldValues).toEqual({ love: 42 });

    // a turn played below the rank writes its state back: the held value rides along
    const again = new GameStateManager(lessHeld, below).getSnapshot();
    expect(again.metadata.heldValues).toEqual({ love: 42 });

    // the rank met again (renewed): the value is back where it was
    const renewed = new GameStateManager(full, again).getSnapshot();
    expect(renewed.variables).toEqual({ hp: 7, love: 42 });
    expect(renewed.metadata.heldValues).toBeUndefined();
  });

  it("lets go of a held value the card no longer has", () => {
    const gone = createMockWorld({ variables: [hp] });
    const state = new GameStateManager(gone, { worldId: gone.id, variables: { hp: 1 }, turnCount: 0, metadata: { heldValues: { love: 5 } } } as never).getSnapshot();
    expect(state.metadata.heldValues).toBeUndefined();
    expect(state.variables).toEqual({ hp: 1 });
  });
});
