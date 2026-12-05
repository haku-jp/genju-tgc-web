// Attack rules:
// - Units with ATK <= 0 cannot attack (units or HQ).
// - Ranged/line attacks only receive counter-damage if the defender's own
//   attackProfile can reach the attacker's cell.
// - HQ attack legality is governed by state.rules.hqRule (single source of truth).

import {
  AttackProfile,
  BOARD_ROWS,
  BattleState,
  BoardPosition,
  DirSet,
  Owner,
  Unit,
  cloneState,
  isInsideBoard,
  opponentOf,
  position,
  positionsEqual,
  unitAt,
} from "./state";
import { BattleAction, CommandResult, fail, succeed } from "./result";

interface Delta {
  readonly row: number;
  readonly col: number;
}

const ORTHOGONAL: Delta[] = [
  { row: -1, col: 0 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
  { row: 0, col: 1 },
];

const DIAGONAL: Delta[] = [
  { row: -1, col: -1 },
  { row: -1, col: 1 },
  { row: 1, col: -1 },
  { row: 1, col: 1 },
];

function findUnit(state: BattleState, unitId: string): Unit | undefined {
  return state.units.find((u) => u.unitId === unitId);
}

function directions(dirs: DirSet | undefined): Delta[] {
  switch (dirs ?? "all8") {
    case "orthogonal":
      return ORTHOGONAL;
    case "diagonal":
      return DIAGONAL;
    case "all8":
      return [...ORTHOGONAL, ...DIAGONAL];
    case "forward":
      return ORTHOGONAL;
    case "knight":
      return [];
  }
}

function addUnique(cells: BoardPosition[], target: BoardPosition): void {
  if (!cells.some((cell) => positionsEqual(cell, target))) {
    cells.push(target);
  }
}

function profileTargetsFrom(
  state: BattleState,
  origin: BoardPosition,
  profile: AttackProfile,
): BoardPosition[] {
  const cells: BoardPosition[] = [];
  if (profile.range <= 0) {
    return cells;
  }

  if (profile.pattern === "adjacent") {
    for (const delta of directions("all8")) {
      for (let step = 1; step <= profile.range; step++) {
        const target = position(origin.row + delta.row * step, origin.col + delta.col * step);
        if (!isInsideBoard(target)) {
          break;
        }
        addUnique(cells, target);
      }
    }
    return cells;
  }

  for (const delta of directions(profile.dirs)) {
    for (let step = 1; step <= profile.range; step++) {
      const target = position(origin.row + delta.row * step, origin.col + delta.col * step);
      if (!isInsideBoard(target)) {
        break;
      }
      addUnique(cells, target);
      const occupant = unitAt(state, target);
      if (occupant && profile.lineOfSight) {
        break;
      }
    }
  }
  return cells;
}

export function getLegalAttackCells(state: BattleState, unitId: string): BoardPosition[] {
  const attacker = findUnit(state, unitId);
  if (
    !attacker ||
    attacker.owner !== state.currentTurn ||
    attacker.hasAttackedThisTurn ||
    attacker.summonedThisTurn ||
    attacker.definition.attack <= 0
  ) {
    return [];
  }

  const profile = attacker.definition.attackProfile;
  return profileTargetsFrom(state, attacker.position, profile).filter((cell) => {
    const occupant = unitAt(state, cell);
    return occupant !== undefined && occupant.owner !== attacker.owner;
  });
}

function canCounterAttack(state: BattleState, defender: Unit, attackerPos: BoardPosition): boolean {
  if (defender.definition.attack <= 0) {
    return false;
  }
  const reachable = profileTargetsFrom(state, defender.position, defender.definition.attackProfile);
  return reachable.some((cell) => positionsEqual(cell, attackerPos));
}

export function enemyHqCells(attackerOwner: Owner): BoardPosition[] {
  const hqRow = attackerOwner === "player" ? 0 : BOARD_ROWS - 1;
  return [position(hqRow, 2), position(hqRow, 3)];
}

export function canAttackHeadquarters(state: BattleState, unitId: string): boolean {
  const attacker = findUnit(state, unitId);
  if (
    !attacker ||
    attacker.owner !== state.currentTurn ||
    attacker.hasAttackedThisTurn ||
    attacker.summonedThisTurn ||
    attacker.definition.attack <= 0
  ) {
    return false;
  }

  const hqRule = state.rules.hqRule;
  const enemyOwner = opponentOf(attacker.owner);
  const pos = attacker.position;

  switch (hqRule) {
    case "frontline-backrow": {
      const targetRow = attacker.owner === "player" ? 0 : BOARD_ROWS - 1;
      return pos.row === targetRow;
    }
    case "frontline-enemyzone": {
      return attacker.owner === "player" ? pos.row <= 1 : pos.row >= BOARD_ROWS - 2;
    }
    case "hq-cells": {
      const hqCells = enemyHqCells(attacker.owner);
      const reachable = profileTargetsFrom(state, pos, attacker.definition.attackProfile);
      return hqCells.some((cell) => {
        const standingOnHq = positionsEqual(pos, cell);
        const inRange = reachable.some((r) => positionsEqual(r, cell));
        if (!standingOnHq && !inRange) {
          return false;
        }
        const occupant = unitAt(state, cell);
        return !occupant || occupant.owner === attacker.owner;
      });
    }
    case "hs-guard": {
      const guardRowMin = enemyOwner === "enemy" ? 0 : BOARD_ROWS - 2;
      const guardRowMax = enemyOwner === "enemy" ? 1 : BOARD_ROWS - 1;
      const hasDefenderInZone = state.units.some(
        (u) => u.owner === enemyOwner && u.position.row >= guardRowMin && u.position.row <= guardRowMax,
      );
      return !hasDefenderInZone;
    }
  }
}

export function tryAttack(
  state: BattleState,
  attackerId: string,
  targetId: string,
): CommandResult {
  const attacker = findUnit(state, attackerId);
  if (!attacker) {
    return fail(state, "Attacker does not exist.");
  }
  const target = findUnit(state, targetId);
  if (!target) {
    return fail(state, "Target does not exist.");
  }
  if (attacker.owner !== state.currentTurn) {
    return fail(state, "Attacker does not belong to the current turn owner.");
  }
  if (target.owner === attacker.owner) {
    return fail(state, "Cannot attack a friendly unit.");
  }
  if (attacker.hasAttackedThisTurn || attacker.summonedThisTurn) {
    return fail(state, "Unit cannot attack this turn.");
  }
  if (attacker.definition.attack <= 0) {
    return fail(state, "Units with 0 attack cannot attack.");
  }
  if (!getLegalAttackCells(state, attackerId).some((cell) => positionsEqual(cell, target.position))) {
    return fail(state, "Target is outside attack profile.");
  }

  const counterDamage = canCounterAttack(state, target, attacker.position)
    ? target.definition.attack
    : 0;
  const targetRemaining = target.currentLife - attacker.definition.attack;
  const attackerRemaining = attacker.currentLife - counterDamage;

  const next = cloneState(state);
  next.units = state.units
    .map((u) => {
      if (u.unitId === attackerId) {
        return { ...u, currentLife: attackerRemaining, hasAttackedThisTurn: true };
      }
      if (u.unitId === targetId) {
        return { ...u, currentLife: targetRemaining };
      }
      return u;
    })
    .filter((u) => u.currentLife > 0);

  const actions: BattleAction[] = [
    { type: "attack", unitId: attackerId, targetId, from: attacker.position, to: target.position },
    { type: "damage", unitId: targetId, amount: attacker.definition.attack, to: target.position },
  ];
  if (counterDamage > 0) {
    actions.push({ type: "damage", unitId: attackerId, amount: counterDamage, to: attacker.position });
  }
  if (targetRemaining <= 0) {
    actions.push({ type: "death", unitId: targetId, to: target.position });
  }
  if (attackerRemaining <= 0) {
    actions.push({ type: "death", unitId: attackerId, to: attacker.position });
  }

  return succeed(next, actions);
}

export function tryAttackHeadquarters(state: BattleState, attackerId: string): CommandResult {
  const attacker = findUnit(state, attackerId);
  if (!attacker) {
    return fail(state, "Attacker does not exist.");
  }
  if (attacker.owner !== state.currentTurn) {
    return fail(state, "Attacker does not belong to the current turn owner.");
  }
  if (attacker.hasAttackedThisTurn || attacker.summonedThisTurn) {
    return fail(state, "Unit cannot attack this turn.");
  }
  if (attacker.definition.attack <= 0) {
    return fail(state, "Units with 0 attack cannot attack.");
  }
  if (!canAttackHeadquarters(state, attackerId)) {
    return fail(state, "Unit cannot attack the enemy headquarters under current board conditions.");
  }

  const next = cloneState(state);
  if (attacker.owner === "player") {
    next.enemyLife -= attacker.definition.attack;
  } else {
    next.playerLife -= attacker.definition.attack;
  }
  next.units = state.units.map((u) =>
    u.unitId === attackerId ? { ...u, hasAttackedThisTurn: true } : u,
  );

  const targetId = attacker.owner === "player" ? "enemy-hq" : "player-hq";
  return succeed(next, [
    { type: "attack", unitId: attackerId, targetId, from: attacker.position },
    { type: "hqDamage", targetId, amount: attacker.definition.attack },
  ]);
}
