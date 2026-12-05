import { describe, it, expect } from "vitest";
import { chooseNextAiAction } from "./heuristicAi";
import { card, state, unit } from "../core/test-utils";
import { DEFAULT_RULE_CONFIG, HandCard, position } from "../core/state";
import { tryAttack, tryAttackHeadquarters } from "../core/rules.attack";
import { tryMove } from "../core/rules.move";
import { trySummon } from "../core/rules.summon";
import { endTurn } from "../core/rules.turn";

function handCard(id: string, manaCost: number, attack: number, life: number): HandCard {
  return {
    cardInstanceId: id,
    definition: card({ cardId: id, displayName: id, manaCost, attack, life }),
  };
}

describe("chooseNextAiAction", () => {
  it("takes lethal HQ strike immediately when available", () => {
    const s = state({
      currentTurn: "enemy",
      playerLife: 3,
      rules: { ...DEFAULT_RULE_CONFIG, hqRule: "frontline-backrow" },
      units: [
        unit({
          unitId: "e1",
          owner: "enemy",
          position: position(5, 2),
          definition: card({ attack: 3, life: 4 }),
        }),
        unit({
          unitId: "p1",
          owner: "player",
          position: position(4, 2),
          definition: card({ attack: 1, life: 2 }),
        }),
      ],
    });

    expect(chooseNextAiAction(s, "enemy")).toEqual({ type: "attackHq", attackerId: "e1" });
  });

  it("prefers favorable unit kills and never attacks with 0-ATK units", () => {
    const s = state({
      currentTurn: "enemy",
      units: [
        unit({
          unitId: "scout",
          owner: "enemy",
          position: position(2, 2),
          definition: card({ attack: 0, life: 2 }),
        }),
        unit({
          unitId: "hunter",
          owner: "enemy",
          position: position(3, 3),
          definition: card({ attack: 3, life: 5 }),
        }),
        unit({
          unitId: "prey",
          owner: "player",
          position: position(3, 2),
          definition: card({ manaCost: 3, attack: 2, life: 2 }),
        }),
      ],
    });

    expect(chooseNextAiAction(s, "enemy")).toEqual({
      type: "attack",
      attackerId: "hunter",
      targetId: "prey",
    });
  });

  it("summons affordable units and always reaches endTurn without infinite loops", () => {
    let current = state({
      currentTurn: "enemy",
      enemyMana: 3,
      enemyMaxMana: 3,
      enemyHand: [handCard("e-c1", 2, 2, 2), handCard("e-c2", 1, 1, 2)],
    });

    const actions: string[] = [];
    for (let step = 0; step < 20; step += 1) {
      const action = chooseNextAiAction(current, "enemy");
      actions.push(action.type);
      if (action.type === "endTurn") {
        current = endTurn(current).state;
        break;
      }
      if (action.type === "summon") {
        const res = trySummon(current, action.handIndex, action.target);
        expect(res.ok).toBe(true);
        current = res.state;
      } else if (action.type === "move") {
        const res = tryMove(current, action.unitId, action.target);
        expect(res.ok).toBe(true);
        current = res.state;
      } else if (action.type === "attack") {
        const res = tryAttack(current, action.attackerId, action.targetId);
        expect(res.ok).toBe(true);
        current = res.state;
      } else if (action.type === "attackHq") {
        const res = tryAttackHeadquarters(current, action.attackerId);
        expect(res.ok).toBe(true);
        current = res.state;
      }
    }

    expect(actions).toContain("summon");
    expect(actions[actions.length - 1]).toBe("endTurn");
    expect(current.currentTurn).toBe("player");
  });
});
