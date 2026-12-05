// Heuristic tactical AI for 6x6 board battles (pure TS).
// Evaluates lethal HQ hits, favorable unit trades, HQ-rule-aware positioning,
// home defense, and mana-efficient summoning without violating core legality.

import {
  BOARD_ROWS,
  BattleState,
  BoardPosition,
  Owner,
  Unit,
  cloneState,
  handOf,
  manaOf,
  opponentOf,
  position,
  unitsOf,
} from "../core/state";
import {
  canAttackHeadquarters,
  enemyHqCells,
  getLegalAttackCells,
  tryAttack,
} from "../core/rules.attack";
import { getLegalMoveCells, tryMove } from "../core/rules.move";
import { MAX_UNITS_PER_SIDE, getLegalSummonCells } from "../core/rules.summon";

export type AiAction =
  | { readonly type: "attackHq"; readonly attackerId: string }
  | { readonly type: "attack"; readonly attackerId: string; readonly targetId: string }
  | { readonly type: "move"; readonly unitId: string; readonly target: BoardPosition }
  | { readonly type: "summon"; readonly handIndex: number; readonly target: BoardPosition }
  | { readonly type: "endTurn" };

function manhattan(a: BoardPosition, b: BoardPosition): number {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function enemyLifeOf(state: BattleState, owner: Owner): number {
  return owner === "player" ? state.enemyLife : state.playerLife;
}

function homeRows(owner: Owner): readonly [number, number] {
  return owner === "player" ? [BOARD_ROWS - 2, BOARD_ROWS - 1] : [0, 1];
}

function distanceToObjective(state: BattleState, unit: Unit, pos: BoardPosition): number {
  const owner = unit.owner;
  const enemy = opponentOf(owner);
  const targetBackRow = owner === "player" ? 0 : BOARD_ROWS - 1;
  const enemyZoneRow = owner === "player" ? 1 : BOARD_ROWS - 2;

  switch (state.rules.hqRule) {
    case "frontline-backrow":
      return Math.abs(pos.row - targetBackRow) + Math.abs(pos.col - 2.5) * 0.15;
    case "frontline-enemyzone":
      return (owner === "player" ? pos.row <= 1 : pos.row >= BOARD_ROWS - 2)
        ? 0
        : Math.abs(pos.row - enemyZoneRow) + Math.abs(pos.col - 2.5) * 0.15;
    case "hq-cells": {
      const cells = enemyHqCells(owner);
      return Math.min(...cells.map((c) => manhattan(pos, c)));
    }
    case "hs-guard": {
      const [gMin, gMax] = homeRows(enemy);
      const guards = state.units.filter(
        (u) => u.owner === enemy && u.position.row >= gMin && u.position.row <= gMax,
      );
      if (guards.length > 0) {
        return Math.min(...guards.map((g) => manhattan(pos, g.position)));
      }
      const foes = unitsOf(state, enemy);
      if (foes.length > 0) {
        return Math.min(...foes.map((f) => manhattan(pos, f.position)));
      }
      return Math.abs(pos.row - 2.5);
    }
  }
}

function scoreAttack(state: BattleState, attacker: Unit, target: Unit): number {
  const res = tryAttack(state, attacker.unitId, target.unitId);
  if (!res.ok) {
    return -999;
  }

  const attackerSurvived = res.state.units.some((u) => u.unitId === attacker.unitId);
  const targetSurvived = res.state.units.some((u) => u.unitId === target.unitId);
  const damageAction = res.actions.find(
    (a) => a.type === "damage" && a.unitId === attacker.unitId,
  );
  const counterDamage = damageAction?.amount ?? 0;

  const [myMin, myMax] = homeRows(attacker.owner);
  const inHomeZone = target.position.row >= myMin && target.position.row <= myMax;
  const nearEnemyBreakthrough =
    attacker.owner === "player" ? target.position.row >= BOARD_ROWS - 3 : target.position.row <= 2;

  let score = 0;
  if (!targetSurvived) {
    score += 36 + target.definition.manaCost * 6 + target.definition.attack * 7;
  } else {
    score += attacker.definition.attack * 4;
  }

  if (counterDamage === 0) {
    score += 22;
  } else if (attackerSurvived) {
    score += 10 - counterDamage * 2;
  } else {
    // Avoid mutual-death trades unless killing a higher-value threat or defending home rows.
    const valueDiff = target.definition.manaCost - attacker.definition.manaCost;
    if (targetSurvived) {
      score -= 40;
    } else if (!inHomeZone && valueDiff <= 0 && target.definition.attack <= attacker.definition.attack) {
      score -= 36;
    } else {
      score -= 18 + attacker.definition.manaCost * 5;
    }
  }

  if (inHomeZone) {
    score += 18;
  } else if (nearEnemyBreakthrough && !targetSurvived) {
    score += 8;
  }

  return score;
}

function findBestAttack(
  state: BattleState,
  owner: Owner,
): { action: AiAction; score: number } | null {
  let best: { action: AiAction; score: number } | null = null;
  for (const attacker of unitsOf(state, owner)) {
    if (attacker.hasAttackedThisTurn || attacker.definition.attack <= 0) {
      continue;
    }
    for (const cell of getLegalAttackCells(state, attacker.unitId)) {
      const target = state.units.find(
        (u) => u.position.row === cell.row && u.position.col === cell.col,
      );
      if (!target) {
        continue;
      }
      const score = scoreAttack(state, attacker, target);
      if (score > 0 && (!best || score > best.score)) {
        best = {
          action: { type: "attack", attackerId: attacker.unitId, targetId: target.unitId },
          score,
        };
      }
    }
  }
  return best;
}

function findBestMove(
  state: BattleState,
  owner: Owner,
): { action: AiAction; score: number } | null {
  const enemy = opponentOf(owner);
  const [myHomeMin, myHomeMax] = homeRows(owner);
  const threateningEnemies = unitsOf(state, enemy).filter(
    (e) =>
      e.definition.attack > 0 &&
      (owner === "player" ? e.position.row >= 2 : e.position.row <= 3),
  );

  let best: { action: AiAction; score: number } | null = null;

  for (const unit of unitsOf(state, owner)) {
    if (unit.hasMovedThisTurn || unit.hasAttackedThisTurn) {
      continue;
    }
    const moves = getLegalMoveCells(state, unit.unitId);
    if (moves.length === 0) {
      continue;
    }

    const alreadyCanHq = canAttackHeadquarters(state, unit.unitId);
    const curObjDist = distanceToObjective(state, unit, unit.position);
    const curThreatDist =
      threateningEnemies.length > 0
        ? Math.min(...threateningEnemies.map((t) => manhattan(unit.position, t.position)))
        : 0;

    for (const dest of moves) {
      let score = 0;

      // Simulate move to evaluate immediate follow-up attack or HQ readiness.
      const movedRes = tryMove(state, unit.unitId, dest);
      if (!movedRes.ok) {
        continue;
      }
      const nextState = movedRes.state;
      const movedUnit = nextState.units.find((u) => u.unitId === unit.unitId)!;

      let immediateCombatBonus = 0;
      if (movedUnit.definition.attack > 0) {
        for (const cell of getLegalAttackCells(nextState, movedUnit.unitId)) {
          const target = nextState.units.find(
            (u) => u.position.row === cell.row && u.position.col === cell.col,
          );
          if (target) {
            immediateCombatBonus = Math.max(
              immediateCombatBonus,
              scoreAttack(nextState, movedUnit, target),
            );
          }
        }
        if (canAttackHeadquarters(nextState, movedUnit.unitId) && !alreadyCanHq) {
          immediateCombatBonus = Math.max(
            immediateCombatBonus,
            26 + movedUnit.definition.attack * 6,
          );
        }
      }

      if (alreadyCanHq && immediateCombatBonus < 35) {
        // Stay on HQ strike spot unless a clear winning trade opens up.
        continue;
      }

      score += immediateCombatBonus;

      if (unit.definition.attack > 0) {
        const newObjDist = distanceToObjective(nextState, movedUnit, dest);
        score += (curObjDist - newObjDist) * 10;
      } else if (threateningEnemies.length > 0) {
        // 0-ATK scouts block enemy paths or hold center.
        const newThreatDist = Math.min(...threateningEnemies.map((t) => manhattan(dest, t.position)));
        score += (curThreatDist - newThreatDist) * 6;
      }

      if (threateningEnemies.length > 0 && unit.definition.attack > 0) {
        const newThreatDist = Math.min(...threateningEnemies.map((t) => manhattan(dest, t.position)));
        if (threateningEnemies.some((t) => t.position.row >= myHomeMin && t.position.row <= myHomeMax)) {
          score += (curThreatDist - newThreatDist) * 8;
        }
      }

      // Mild center-lane preference so units meet and contest the middle.
      score += (3 - Math.abs(dest.col - 2.5)) * 0.8;

      if (score > 2 && (!best || score > best.score)) {
        best = {
          action: { type: "move", unitId: unit.unitId, target: dest },
          score,
        };
      }
    }
  }

  return best;
}

function findBestSummon(
  state: BattleState,
  owner: Owner,
): { action: AiAction; score: number } | null {
  if (unitsOf(state, owner).length >= MAX_UNITS_PER_SIDE) {
    return null;
  }
  const legalCells = getLegalSummonCells(state, owner);
  if (legalCells.length === 0) {
    return null;
  }

  const hand = handOf(state, owner);
  const availableMana = manaOf(state, owner);
  const enemy = opponentOf(owner);
  const enemyUnits = unitsOf(state, enemy);
  const frontRow = owner === "player" ? BOARD_ROWS - 2 : 1;

  let best: { action: AiAction; score: number } | null = null;

  hand.forEach((card, handIndex) => {
    const def = card.definition;
    if (def.manaCost > availableMana) {
      return;
    }
    const cardValue = def.manaCost * 10 + def.attack * 5 + def.life * 2;

    for (const cell of legalCells) {
      let cellScore = cardValue;
      // Front summon row gets priority so units contest board sooner.
      if (cell.row === frontRow) {
        cellScore += 6;
      }
      // Center columns (2, 3) are closer to HQ & central fights.
      cellScore += (3 - Math.abs(cell.col - 2.5)) * 1.5;

      // Block an approaching enemy in the same column.
      if (enemyUnits.some((e) => e.position.col === cell.col)) {
        cellScore += 5;
      }

      // Keep immobile walls in front row center to protect HQ.
      if (def.move.options.length === 0 && cell.row === frontRow && (cell.col === 2 || cell.col === 3)) {
        cellScore += 6;
      }

      if (!best || cellScore > best.score) {
        best = {
          action: { type: "summon", handIndex, target: position(cell.row, cell.col) },
          score: cellScore,
        };
      }
    }
  });

  return best;
}

export function chooseNextAiAction(
  state: BattleState,
  owner: Owner,
  _rng?: () => number,
): AiAction {
  if (state.currentTurn !== owner) {
    return { type: "endTurn" };
  }

  const ownUnits = unitsOf(state, owner);
  const readyHqAttackers = ownUnits.filter((u) => canAttackHeadquarters(state, u.unitId));
  const totalHqDamage = readyHqAttackers.reduce((sum, u) => sum + u.definition.attack, 0);
  if (readyHqAttackers.length > 0 && totalHqDamage >= enemyLifeOf(state, owner)) {
    return { type: "attackHq", attackerId: readyHqAttackers[0].unitId };
  }

  const bestAttack = findBestAttack(state, owner);
  if (bestAttack && bestAttack.score >= 48) {
    return bestAttack.action;
  }

  if (readyHqAttackers.length > 0) {
    // Prioritize HQ strikes over non-critical mid-board trades.
    const sortedHq = [...readyHqAttackers].sort(
      (a, b) => b.definition.attack - a.definition.attack,
    );
    return { type: "attackHq", attackerId: sortedHq[0].unitId };
  }

  if (bestAttack && bestAttack.score >= 30) {
    return bestAttack.action;
  }

  const bestMove = findBestMove(state, owner);
  const bestSummon = findBestSummon(state, owner);

  if (bestAttack && bestAttack.score > 14 && (!bestMove || bestAttack.score >= bestMove.score)) {
    return bestAttack.action;
  }

  if (bestMove && (!bestSummon || bestMove.score >= 12)) {
    return bestMove.action;
  }

  if (bestSummon) {
    return bestSummon.action;
  }

  if (bestAttack) {
    return bestAttack.action;
  }

  // Fallback check: ensure state doesn't stall if cloneState is unused.
  void cloneState;
  return { type: "endTurn" };
}
