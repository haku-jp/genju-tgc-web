import { describe, it, expect } from "vitest";
import { chooseNextCommand } from "./enemyAi";
import { card, state, unit } from "../core/test-utils";
import { position, HandCard } from "../core/state";
import { trySummon } from "../core/rules.summon";
import { tryMove } from "../core/rules.move";
import { tryAttack, tryAttackHeadquarters } from "../core/rules.attack";

function hand(id: string, manaCost: number, overrides: Record<string, unknown> = {}): HandCard {
  return { cardInstanceId: id, definition: card({ manaCost, ...overrides }) };
}

describe("chooseNextCommand: attack policy", () => {
  it("prefers a killing blow over a non-lethal trade, picking the highest-attack killable target", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "e",
          owner: "enemy",
          position: position(1, 2),
          definition: card({ attack: 5, life: 5 }),
        }),
        // Killable (currentLife <= 5): weak target.
        unit({
          unitId: "weak",
          owner: "player",
          position: position(2, 2),
          definition: card({ attack: 1, life: 3 }),
          currentLife: 3,
        }),
        // Also killable but with higher attack: should be preferred by rule (a).
        unit({
          unitId: "strong-killable",
          owner: "player",
          position: position(2, 1),
          definition: card({ attack: 4, life: 5 }),
          currentLife: 5,
        }),
      ],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd).toEqual({ type: "attack", attackerId: "e", targetId: "strong-killable" });
  });

  it("takes a favorable trade when no kill is available", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "e",
          owner: "enemy",
          position: position(1, 2),
          definition: card({ attack: 3, life: 5 }),
        }),
        // Not killable (currentLife 10 > attack 3), but attack(3) <= own attack(3): favorable trade.
        unit({
          unitId: "trade",
          owner: "player",
          position: position(2, 2),
          definition: card({ attack: 3, life: 10 }),
          currentLife: 10,
        }),
      ],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd).toEqual({ type: "attack", attackerId: "e", targetId: "trade" });
  });

  it("does not take an unfavorable trade, attacking the headquarters instead", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "e",
          owner: "enemy",
          position: position(1, 2),
          definition: card({ attack: 2, life: 5 }),
        }),
        // Not killable, and attacker's attack(2) < target's attack(6): unfavorable.
        unit({
          unitId: "danger",
          owner: "player",
          position: position(2, 2),
          definition: card({ attack: 6, life: 10 }),
          currentLife: 10,
        }),
      ],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd).toEqual({ type: "attackHq", attackerId: "e" });
  });

  it("skips a unit that already attacked and considers the next by row/col order", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "already",
          owner: "enemy",
          position: position(0, 0),
          hasAttackedThisTurn: true,
        }),
        unit({
          unitId: "e",
          owner: "enemy",
          position: position(1, 2),
          definition: card({ attack: 5, life: 5 }),
        }),
        unit({
          unitId: "weak",
          owner: "player",
          position: position(2, 2),
          definition: card({ attack: 1, life: 3 }),
          currentLife: 3,
        }),
      ],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd).toEqual({ type: "attack", attackerId: "e", targetId: "weak" });
  });
});

describe("chooseNextCommand: summon policy", () => {
  it("summons the highest-cost affordable card into the center-most empty front-row cell", () => {
    const s = state({
      currentTurn: "enemy",
      enemyMana: 5,
      enemyHand: [hand("cheap", 1), hand("expensive", 4), hand("mid", 3)],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd).toEqual({ type: "summon", handIndex: 1, target: position(1, 2) });
  });

  it("falls back to the back summon row once the front row is full", () => {
    const frontRowUnits = Array.from({ length: 6 }, (_, col) =>
      unit({
        unitId: `front-${col}`,
        owner: "enemy",
        position: position(1, col),
        hasAttackedThisTurn: true, // already resolved, so this test isolates the summon phase
      }),
    );
    const s = state({
      currentTurn: "enemy",
      enemyMana: 5,
      enemyHand: [hand("card", 2)],
      units: frontRowUnits,
    });
    const cmd = chooseNextCommand(s);
    expect(cmd).toEqual({ type: "summon", handIndex: 0, target: position(0, 2) });
  });

  it("does not summon when nothing is affordable, falling through to move (or null)", () => {
    const s = state({
      currentTurn: "enemy",
      enemyMana: 0,
      enemyHand: [hand("expensive", 5)],
    });
    expect(chooseNextCommand(s)).toBeNull();
  });
});

describe("chooseNextCommand: move policy", () => {
  it("moves toward the nearest enemy unit, minimizing Chebyshev distance", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "e",
          owner: "enemy",
          position: position(1, 2),
          definition: card({ move: { options: [{ dirs: "orthogonal", range: 2 }] } }),
          hasAttackedThisTurn: true, // already attacked / cannot attack: forces move phase
        }),
        unit({
          unitId: "p",
          owner: "player",
          position: position(4, 2),
          hasAttackedThisTurn: true,
        }),
      ],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd?.type).toBe("move");
    if (cmd?.type !== "move") return;
    expect(cmd.unitId).toBe("e");
    // Moving from (1,2) toward (4,2): (2,2) or (3,2) are legal (range 2 orthogonal);
    // (3,2) has the smaller Chebyshev distance (1) to the target than (2,2) (2).
    expect(cmd.target).toEqual(position(3, 2));
  });

  it("advances (maximizes forward row) when no enemy units are on the board", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "e",
          owner: "enemy",
          position: position(1, 2),
          definition: card({ move: { options: [{ dirs: "orthogonal", range: 2 }] } }),
          hasAttackedThisTurn: true,
        }),
      ],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd).toEqual({ type: "move", unitId: "e", target: position(3, 2) });
  });

  it("returns null when no unit can attack, summon, or move", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "e",
          owner: "enemy",
          position: position(1, 2),
          definition: card({ move: { options: [] } }),
          hasAttackedThisTurn: true,
          hasMovedThisTurn: true,
        }),
      ],
    });
    expect(chooseNextCommand(s)).toBeNull();
  });
});

describe("chooseNextCommand: every returned command succeeds via core's try* functions", () => {
  it("attack command is accepted by core.tryAttack", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({ unitId: "e", owner: "enemy", position: position(1, 2), definition: card({ attack: 5, life: 5 }) }),
        unit({
          unitId: "weak",
          owner: "player",
          position: position(2, 2),
          definition: card({ attack: 1, life: 3 }),
          currentLife: 3,
        }),
      ],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd?.type).toBe("attack");
    if (cmd?.type !== "attack") return;
    expect(tryAttack(s, cmd.attackerId, cmd.targetId).ok).toBe(true);
  });

  it("attackHq command is accepted by core.tryAttackHeadquarters", () => {
    const s = state({
      currentTurn: "enemy",
      units: [unit({ unitId: "e", owner: "enemy", position: position(1, 2) })],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd).toEqual({ type: "attackHq", attackerId: "e" });
    if (cmd?.type !== "attackHq") return;
    expect(tryAttackHeadquarters(s, cmd.attackerId).ok).toBe(true);
  });

  it("summon command is accepted by core.trySummon", () => {
    const s = state({
      currentTurn: "enemy",
      enemyMana: 5,
      enemyHand: [hand("card", 2)],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd?.type).toBe("summon");
    if (cmd?.type !== "summon") return;
    expect(trySummon(s, cmd.handIndex, cmd.target).ok).toBe(true);
  });

  it("move command is accepted by core.tryMove", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "e",
          owner: "enemy",
          position: position(1, 2),
          definition: card({ move: { options: [{ dirs: "orthogonal", range: 2 }] } }),
          hasAttackedThisTurn: true,
        }),
      ],
    });
    const cmd = chooseNextCommand(s);
    expect(cmd?.type).toBe("move");
    if (cmd?.type !== "move") return;
    expect(tryMove(s, cmd.unitId, cmd.target).ok).toBe(true);
  });
});
