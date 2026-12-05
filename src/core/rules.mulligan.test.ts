import { describe, it, expect } from "vitest";
import { applyMulligan } from "./rules.mulligan";
import { createSeededShuffle } from "./rng";
import { card, state } from "./test-utils";
import { HandCard } from "./state";

function makeCards(prefix: string, count: number): HandCard[] {
  return Array.from({ length: count }, (_, i) => ({
    cardInstanceId: `${prefix}-${i + 1}`,
    definition: card({ cardId: `${prefix}-${i + 1}`, displayName: `${prefix}-${i + 1}` }),
  }));
}

describe("applyMulligan", () => {
  it("replaces selected hand cards once on turn 1", () => {
    const initial = state({
      turnNumber: 1,
      playerHand: makeCards("h", 5),
      playerLibrary: makeCards("l", 10),
      mulliganDone: { player: false, enemy: false },
    });

    const result = applyMulligan(initial, "player", [0, 3], createSeededShuffle(77));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.state.playerHand).toHaveLength(5);
    expect(result.state.playerLibrary).toHaveLength(10);
    expect(result.state.mulliganDone.player).toBe(true);
    expect(result.state.playerHand.slice(0, 3).map((c) => c.cardInstanceId)).toEqual([
      "h-2",
      "h-3",
      "h-5",
    ]);

    // Second mulligan is rejected.
    expect(applyMulligan(result.state, "player", [0]).ok).toBe(false);
  });

  it("allows keeping all cards (empty replaceIndices) and marks mulligan done", () => {
    const initial = state({
      turnNumber: 1,
      playerHand: makeCards("h", 5),
      playerLibrary: makeCards("l", 5),
      mulliganDone: { player: false, enemy: false },
    });

    const result = applyMulligan(initial, "player", []);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.playerHand.map((c) => c.cardInstanceId)).toEqual([
      "h-1",
      "h-2",
      "h-3",
      "h-4",
      "h-5",
    ]);
    expect(result.state.mulliganDone.player).toBe(true);
  });

  it("rejects mulligan after turn 1", () => {
    const initial = state({
      turnNumber: 2,
      playerHand: makeCards("h", 5),
      mulliganDone: { player: false, enemy: false },
    });
    expect(applyMulligan(initial, "player", [0]).ok).toBe(false);
  });
});
