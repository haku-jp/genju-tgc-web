import { describe, it, expect } from "vitest";
import {
  canAttackHeadquarters,
  getLegalAttackCells,
  tryAttack,
  tryAttackHeadquarters,
} from "./rules.attack";
import { card, state, unit } from "./test-utils";
import { BoardPosition, DEFAULT_RULE_CONFIG, position } from "./state";

function cells(actual: BoardPosition[]): string[] {
  return actual.map((p) => `${p.row},${p.col}`).sort();
}

function attackCard(attackProfile: unknown, attack = 1, life = 1) {
  return card({ attack, life, attackProfile } as any);
}

function pair(attackerAtk: number, attackerLife: number, targetAtk: number, targetLife: number) {
  return state({
    units: [
      unit({
        unitId: "a",
        owner: "player",
        position: position(3, 3),
        definition: card({ attack: attackerAtk, life: attackerLife }),
        currentLife: attackerLife,
      }),
      unit({
        unitId: "t",
        owner: "enemy",
        position: position(3, 4),
        definition: card({ attack: targetAtk, life: targetLife }),
        currentLife: targetLife,
      }),
    ],
  });
}

describe("tryAttack (mutual damage & ranged counter rules)", () => {
  it("deals damage both ways when both are within each other's attack profile", () => {
    const result = tryAttack(pair(3, 5, 2, 4), "a", "t");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const a = result.state.units.find((u) => u.unitId === "a");
    const t = result.state.units.find((u) => u.unitId === "t");
    expect(a?.currentLife).toBe(3);
    expect(t?.currentLife).toBe(1);
    expect(a?.hasAttackedThisTurn).toBe(true);
  });

  it("deals NO counter-damage when a ranged attacker hits outside defender's attack range", () => {
    const s = state({
      units: [
        unit({
          unitId: "ranged",
          owner: "player",
          position: position(3, 2),
          definition: attackCard({ pattern: "line", dirs: "orthogonal", range: 2, lineOfSight: true }, 3, 5),
          currentLife: 5,
        }),
        unit({
          unitId: "melee",
          owner: "enemy",
          position: position(3, 4),
          definition: attackCard({ pattern: "adjacent", range: 1, lineOfSight: false }, 4, 4),
          currentLife: 4,
        }),
      ],
    });
    const result = tryAttack(s, "ranged", "melee");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const ranged = result.state.units.find((u) => u.unitId === "ranged");
    const melee = result.state.units.find((u) => u.unitId === "melee");
    expect(ranged?.currentLife).toBe(5);
    expect(melee?.currentLife).toBe(1);
  });

  it("removes both when both die", () => {
    const result = tryAttack(pair(5, 2, 5, 3), "a", "t");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.units).toHaveLength(0);
    expect(result.actions.filter((x) => x.type === "death")).toHaveLength(2);
  });

  it("keeps the attacker when only the target dies", () => {
    const result = tryAttack(pair(5, 5, 1, 3), "a", "t");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.units.map((u) => u.unitId)).toEqual(["a"]);
    expect(result.state.units[0].currentLife).toBe(4);
  });

  it("rejects attacking with 0 ATK units", () => {
    const s = pair(0, 2, 2, 4);
    expect(getLegalAttackCells(s, "a")).toEqual([]);
    expect(tryAttack(s, "a", "t").ok).toBe(false);
    expect(tryAttackHeadquarters(s, "a").ok).toBe(false);
  });

  it("rejects attacking a friendly unit", () => {
    const s = state({
      units: [
        unit({ unitId: "a", owner: "player", position: position(3, 3) }),
        unit({ unitId: "f", owner: "player", position: position(3, 4) }),
      ],
    });
    expect(tryAttack(s, "a", "f").ok).toBe(false);
  });

  it("rejects when the attacker already attacked", () => {
    const s = pair(3, 5, 2, 4);
    s.units = s.units.map((u) => (u.unitId === "a" ? { ...u, hasAttackedThisTurn: true } : u));
    expect(tryAttack(s, "a", "t").ok).toBe(false);
  });
});

describe("getLegalAttackCells", () => {
  it("adjacent attacks include only neighboring enemy units", () => {
    const s = state({
      units: [
        unit({
          unitId: "a",
          owner: "player",
          position: position(3, 3),
          definition: attackCard({ pattern: "adjacent", range: 1, lineOfSight: false }),
        }),
        unit({ unitId: "enemy", owner: "enemy", position: position(2, 2) }),
        unit({ unitId: "far", owner: "enemy", position: position(1, 1) }),
        unit({ unitId: "friendly", owner: "player", position: position(3, 4) }),
      ],
    });
    expect(cells(getLegalAttackCells(s, "a"))).toEqual(["2,2"]);
  });

  it("line attacks respect directions, range, and line of sight blockers", () => {
    const s = state({
      units: [
        unit({
          unitId: "a",
          owner: "player",
          position: position(3, 3),
          definition: attackCard({ pattern: "line", dirs: "orthogonal", range: 3, lineOfSight: true }),
        }),
        unit({ unitId: "blocker", owner: "player", position: position(3, 4) }),
        unit({ unitId: "hidden", owner: "enemy", position: position(3, 5) }),
        unit({ unitId: "visible", owner: "enemy", position: position(1, 3) }),
        unit({ unitId: "diagonal", owner: "enemy", position: position(2, 2) }),
      ],
    });
    expect(cells(getLegalAttackCells(s, "a"))).toEqual(["1,3"]);
  });

  it("tryAttack uses structured attack legality", () => {
    const s = state({
      units: [
        unit({
          unitId: "a",
          owner: "player",
          position: position(3, 3),
          definition: attackCard({ pattern: "line", dirs: "orthogonal", range: 2, lineOfSight: true }),
        }),
        unit({ unitId: "t", owner: "enemy", position: position(3, 5) }),
        unit({ unitId: "d", owner: "enemy", position: position(2, 2) }),
      ],
    });
    expect(tryAttack(s, "a", "t").ok).toBe(true);
    expect(tryAttack(s, "a", "d").ok).toBe(false);
  });
});

describe("tryAttackHeadquarters (configurable HQ rules)", () => {
  it("frontline-backrow allows HQ attack only from enemy back row", () => {
    const mid = state({
      rules: { ...DEFAULT_RULE_CONFIG, hqRule: "frontline-backrow" },
      units: [unit({ unitId: "a", owner: "player", position: position(2, 2), definition: card({ attack: 3, life: 5 }) })],
    });
    expect(canAttackHeadquarters(mid, "a")).toBe(false);
    expect(tryAttackHeadquarters(mid, "a").ok).toBe(false);

    const backrow = state({
      rules: { ...DEFAULT_RULE_CONFIG, hqRule: "frontline-backrow" },
      units: [unit({ unitId: "a", owner: "player", position: position(0, 2), definition: card({ attack: 3, life: 5 }) })],
    });
    expect(canAttackHeadquarters(backrow, "a")).toBe(true);
    const result = tryAttackHeadquarters(backrow, "a");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.enemyLife).toBe(17);
  });

  it("frontline-enemyzone allows HQ attack from enemy summon rows", () => {
    const s = state({
      rules: { ...DEFAULT_RULE_CONFIG, hqRule: "frontline-enemyzone" },
      units: [unit({ unitId: "a", owner: "player", position: position(1, 4), definition: card({ attack: 2 }) })],
    });
    expect(canAttackHeadquarters(s, "a")).toBe(true);
  });

  it("hq-cells checks reachability and open HQ cells", () => {
    const blocked = state({
      rules: { ...DEFAULT_RULE_CONFIG, hqRule: "hq-cells" },
      units: [
        unit({ unitId: "a", owner: "player", position: position(1, 2), definition: card({ attack: 2 }) }),
        unit({ unitId: "d1", owner: "enemy", position: position(0, 2) }),
        unit({ unitId: "d2", owner: "enemy", position: position(0, 3) }),
      ],
    });
    expect(canAttackHeadquarters(blocked, "a")).toBe(false);

    const open = state({
      rules: { ...DEFAULT_RULE_CONFIG, hqRule: "hq-cells" },
      units: [
        unit({ unitId: "a", owner: "player", position: position(1, 2), definition: card({ attack: 2 }) }),
        unit({ unitId: "d1", owner: "enemy", position: position(0, 2) }),
      ],
    });
    expect(canAttackHeadquarters(open, "a")).toBe(true);
  });

  it("hs-guard blocks HQ attack while an enemy guards home summon rows", () => {
    const guarded = state({
      rules: { ...DEFAULT_RULE_CONFIG, hqRule: "hs-guard" },
      units: [
        unit({ unitId: "a", owner: "player", position: position(4, 0), definition: card({ attack: 2 }) }),
        unit({ unitId: "g", owner: "enemy", position: position(1, 5) }),
      ],
    });
    expect(canAttackHeadquarters(guarded, "a")).toBe(false);

    const unguarded = state({
      rules: { ...DEFAULT_RULE_CONFIG, hqRule: "hs-guard" },
      units: [unit({ unitId: "a", owner: "player", position: position(4, 0), definition: card({ attack: 2 }) })],
    });
    expect(canAttackHeadquarters(unguarded, "a")).toBe(true);
  });
});
