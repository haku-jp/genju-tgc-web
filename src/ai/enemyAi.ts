// Enemy AI v1: deterministic, greedy single-move chooser (Phase G / G1).
//
// Pure TS, no Phaser/DOM. Every legality decision is delegated to core's
// query functions (getLegalAttackCells / getLegalSummonCells / getLegalMoveCells)
// so that rule changes elsewhere (e.g. G2's HQ-attack conditions) are picked up
// automatically without touching this file. This module never re-implements
// board legality.
//
// Policy (see Docs/2026-06-28-genju-product-roadmap.md, Phase G / G1):
//   1. Attack: for each of the current turn's units that hasn't attacked yet,
//      in row-then-col order:
//        (a) if it can kill an enemy unit (target.currentLife <= attacker.attack),
//            prefer the highest-attack killable target;
//        (b) else if a "favorable trade" exists (own attack >= target's attack),
//            take the highest-attack such target;
//        (c) else attack the enemy headquarters if possible.
//      The first unit (in row/col order) that has any legal action wins; that
//      single command is returned.
//   2. Summon: if no attack was available, spend on the highest-mana-cost
//      affordable hand card, landing on the most central empty cell of the
//      front summon row (falls back to the back row).
//   3. Move: if neither attack nor summon was available, move the first
//      unmoved unit (row/col order) to the legal cell that minimizes the
//      Chebyshev distance to the nearest enemy unit; with no enemy units on
//      the board, maximize forward progress (row) instead.
//   4. If none of the above yields a move, return null (end turn).
//
// Tie-breaks are always deterministic: row ascending, then col ascending.

import {
  BattleState,
  BoardPosition,
  CardDefinition,
  HandCard,
  Owner,
  Unit,
  handOf,
  manaOf,
  opponentOf,
  unitsOf,
} from "../core/state";
import { getLegalAttackCells } from "../core/rules.attack";
import { getLegalSummonCells } from "../core/rules.summon";
import { getLegalMoveCells } from "../core/rules.move";

export type AiCommand =
  | { type: "attack"; attackerId: string; targetId: string }
  | { type: "attackHq"; attackerId: string }
  | { type: "summon"; handIndex: number; target: BoardPosition }
  | { type: "move"; unitId: string; target: BoardPosition };

function byRowThenCol(a: Unit, b: Unit): number {
  if (a.position.row !== b.position.row) {
    return a.position.row - b.position.row;
  }
  return a.position.col - b.position.col;
}

function cellByRowThenCol(a: BoardPosition, b: BoardPosition): number {
  if (a.row !== b.row) {
    return a.row - b.row;
  }
  return a.col - b.col;
}

function chebyshev(a: BoardPosition, b: BoardPosition): number {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

/** Column order preferring the board center (6 cols: 0..5 -> 2,3,1,4,0,5). */
function centerFirstCols(colCount: number): number[] {
  const center = (colCount - 1) / 2;
  return Array.from({ length: colCount }, (_, col) => col).sort((a, b) => {
    const da = Math.abs(a - center);
    const db = Math.abs(b - center);
    if (da !== db) {
      return da - db;
    }
    return a - b;
  });
}

/** Picks the attack command for a single attacker, applying policy 1(a)-(c). */
function chooseAttackForUnit(
  state: BattleState,
  attacker: Unit,
): { type: "attack"; targetId: string } | { type: "attackHq" } | null {
  const attackCells = getLegalAttackCells(state, attacker.unitId);
  const targets = attackCells
    .map((cell) => state.units.find((u) => u.position.row === cell.row && u.position.col === cell.col))
    .filter((u): u is Unit => !!u);

  const killable = targets.filter((t) => t.currentLife <= attacker.definition.attack);
  if (killable.length > 0) {
    const best = [...killable].sort((a, b) => {
      if (b.definition.attack !== a.definition.attack) {
        return b.definition.attack - a.definition.attack;
      }
      return cellByRowThenCol(a.position, b.position);
    })[0];
    return { type: "attack", targetId: best.unitId };
  }

  const favorable = targets.filter((t) => attacker.definition.attack >= t.definition.attack);
  if (favorable.length > 0) {
    const best = [...favorable].sort((a, b) => {
      if (b.definition.attack !== a.definition.attack) {
        return b.definition.attack - a.definition.attack;
      }
      return cellByRowThenCol(a.position, b.position);
    })[0];
    return { type: "attack", targetId: best.unitId };
  }

  // (c) Neither a kill nor a favorable trade: attack the headquarters if the
  // unit is still allowed to act this turn. Legality (incl. any future
  // position-based restriction from G2) is core's call, not ours — the
  // caller (BattleScene) invokes controller.tryAttackHeadquarters, which
  // validates via core. Here we only gate on the same "has not attacked"
  // condition core uses, mirrored from hasAttackedThisTurn.
  if (!attacker.hasAttackedThisTurn) {
    return { type: "attackHq" };
  }
  return null;
}

function chooseAttackCommand(state: BattleState, owner: Owner): AiCommand | null {
  const candidates = unitsOf(state, owner)
    .filter((u) => !u.hasAttackedThisTurn)
    .sort(byRowThenCol);

  for (const attacker of candidates) {
    const choice = chooseAttackForUnit(state, attacker);
    if (choice?.type === "attack") {
      return { type: "attack", attackerId: attacker.unitId, targetId: choice.targetId };
    }
    if (choice?.type === "attackHq") {
      return { type: "attackHq", attackerId: attacker.unitId };
    }
  }
  return null;
}

function chooseSummonCommand(state: BattleState, owner: Owner): AiCommand | null {
  const hand = handOf(state, owner);
  const mana = manaOf(state, owner);
  const affordable = hand
    .map((card, handIndex) => ({ card, handIndex }))
    .filter(({ card }) => card.definition.manaCost <= mana);
  if (affordable.length === 0) {
    return null;
  }

  const best = [...affordable].sort((a, b) => b.card.definition.manaCost - a.card.definition.manaCost)[0];

  const legalCells = getLegalSummonCells(state, owner);
  if (legalCells.length === 0) {
    return null;
  }

  const rows = [...new Set(legalCells.map((c) => c.row))].sort((a, b) => a - b);
  // Front row: for the enemy (rows 0-1) that's row 0 (nearer the player);
  // for the player (rows 4-5) that's row 5. In general terms it's the row
  // closer to the opponent, i.e. the summon row with the smaller distance
  // to the board's far edge from the owner's own back line. Simpler and
  // correct for both owners: the row that is NOT the owner's back-most row.
  // summonRows(owner) returns [start, end] with start..end being the two
  // rows; the "front" one is the one adjacent to the rest of the board.
  const frontRow = owner === "player" ? Math.min(...rows) : Math.max(...rows);
  const preferredRows = rows.includes(frontRow)
    ? [frontRow, ...rows.filter((r) => r !== frontRow)]
    : rows;

  const colOrder = centerFirstCols(6);
  for (const row of preferredRows) {
    for (const col of colOrder) {
      const match = legalCells.find((c) => c.row === row && c.col === col);
      if (match) {
        return { type: "summon", handIndex: best.handIndex, target: match };
      }
    }
  }
  // Fallback (should not happen given legalCells is non-empty): first legal cell.
  return { type: "summon", handIndex: best.handIndex, target: legalCells[0] };
}

function chooseMoveCommand(state: BattleState, owner: Owner): AiCommand | null {
  const candidates = unitsOf(state, owner)
    .filter((u) => !u.hasMovedThisTurn)
    .sort(byRowThenCol);

  const enemyUnits = unitsOf(state, opponentOf(owner));

  for (const unit of candidates) {
    const legalCells = getLegalMoveCells(state, unit.unitId);
    if (legalCells.length === 0) {
      continue;
    }

    let best: BoardPosition | null = null;
    if (enemyUnits.length > 0) {
      let bestDistance = Infinity;
      for (const cell of [...legalCells].sort(cellByRowThenCol)) {
        const distance = Math.min(...enemyUnits.map((e) => chebyshev(cell, e.position)));
        if (distance < bestDistance) {
          bestDistance = distance;
          best = cell;
        }
      }
    } else {
      // No enemy units on the board: maximize forward progress. "Forward"
      // means toward the opponent's side: increasing row for the enemy,
      // decreasing row for the player.
      const forwardBetter = (candidate: BoardPosition, current: BoardPosition): boolean =>
        owner === "enemy" ? candidate.row > current.row : candidate.row < current.row;
      for (const cell of [...legalCells].sort(cellByRowThenCol)) {
        if (!best || forwardBetter(cell, best)) {
          best = cell;
        }
      }
    }

    if (best) {
      return { type: "move", unitId: unit.unitId, target: best };
    }
  }
  return null;
}

/** Chooses the next single command for the AI to execute this turn, or null
 * when no legal action remains (the caller should end the turn). Re-invoked
 * after every executed command, so the phase order (attack -> summon -> move)
 * naturally drains each phase before falling through to the next. */
export function chooseNextCommand(state: BattleState): AiCommand | null {
  const owner = state.currentTurn;
  return (
    chooseAttackCommand(state, owner) ??
    chooseSummonCommand(state, owner) ??
    chooseMoveCommand(state, owner)
  );
}

// Re-exported for tests / potential reuse; not part of the public contract
// beyond this module's own test file.
export type { HandCard, CardDefinition };
