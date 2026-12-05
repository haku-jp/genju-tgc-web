import { describe, it, expect } from "vitest";
import { BattleController } from "./BattleController";
import { card, state, unit } from "../core/test-utils";
import { HandCard, position } from "../core/state";

function makeHandCard(cardInstanceId: string, manaCost = 1): HandCard {
  return { cardInstanceId, definition: card({ manaCost }) };
}

describe("BattleController", () => {
  it("blocks player commands during enemy turn without mutating state", () => {
    const initial = state({
      currentTurn: "enemy",
      enemyMana: 5,
      enemyMaxMana: 5,
      enemyHand: [makeHandCard("e1", 1)],
      units: [
        unit({ unitId: "p1", owner: "player", position: position(4, 2), hasAttackedThisTurn: false }),
        unit({ unitId: "e1", owner: "enemy", position: position(1, 2), hasAttackedThisTurn: false }),
      ],
    });
    const controller = new BattleController(initial);

    expect(controller.trySummon("player", 0, position(0, 0)).ok).toBe(false);
    expect(controller.tryMove("player", "p1", position(3, 2)).ok).toBe(false);
    expect(controller.tryAttack("player", "p1", "e1").ok).toBe(false);
    expect(controller.tryAttackHeadquarters("player", "p1").ok).toBe(false);
    expect(controller.endTurn("player").ok).toBe(false);
    expect(controller.getState()).toBe(initial);
  });

  it("blocks player commands while input is locked, even on player turn", () => {
    const initial = state({
      currentTurn: "player",
      playerMana: 5,
      playerHand: [makeHandCard("p-card", 1)],
      units: [unit({ unitId: "p1", owner: "player", position: position(4, 2), hasAttackedThisTurn: false })],
    });
    const controller = new BattleController(initial);
    controller.setInputLocked(true);

    expect(controller.trySummon("player", 0, position(5, 2)).ok).toBe(false);
    expect(controller.tryMove("player", "p1", position(3, 2)).ok).toBe(false);
    expect(controller.tryAttackHeadquarters("player", "p1").ok).toBe(false);
    expect(controller.endTurn("player").ok).toBe(false);

    controller.setInputLocked(false);
    expect(controller.trySummon("player", 0, position(5, 2)).ok).toBe(true);
  });

  it("allows enemy actor commands on enemy turn even when player input is locked", () => {
    const initial = state({
      currentTurn: "enemy",
      enemyMana: 3,
      enemyMaxMana: 3,
      enemyHand: [makeHandCard("e-card", 1)],
    });
    const controller = new BattleController(initial);
    controller.setInputLocked(true);

    expect(controller.trySummon("enemy", 0, position(0, 2)).ok).toBe(true);
    expect(controller.endTurn("enemy").ok).toBe(true);
    expect(controller.getState().currentTurn).toBe("player");
  });
});
