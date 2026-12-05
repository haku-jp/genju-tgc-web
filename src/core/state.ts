// Framework-agnostic battle state model (no Phaser / DOM).
// Ported from Unity Core (Assets/Scripts/Core/**), extended toward the
// world-design mana rules (Docs/2026-06-15-genju-tgc-world-design.md).

export const BOARD_ROWS = 6;
export const BOARD_COLS = 6;
export const STARTING_LIFE = 15;
export const STARTING_MAX_MANA = 1;
export const MAX_MANA_CAP = 10;
export const HAND_LIMIT = 7;

export type Owner = "player" | "enemy";

export type HqAttackRule =
  | "frontline-backrow"
  | "frontline-enemyzone"
  | "hq-cells"
  | "hs-guard";

export interface BattleRuleConfig {
  readonly hqRule: HqAttackRule;
  readonly startingLife: number;
  readonly secondPlayerExtraCard: boolean;
}

export const DEFAULT_RULE_CONFIG: BattleRuleConfig = {
  hqRule: "frontline-backrow",
  startingLife: STARTING_LIFE,
  secondPlayerExtraCard: false,
};

export interface BoardPosition {
  readonly row: number;
  readonly col: number;
}

export type DirSet = "orthogonal" | "diagonal" | "all8" | "knight" | "forward";

export interface MoveOption {
  readonly dirs: DirSet;
  readonly range: number;
  readonly pass?: "none" | "enemies" | "all";
}

export interface MoveProfile {
  readonly options: MoveOption[];
}

export interface AttackProfile {
  readonly pattern: "adjacent" | "line";
  readonly dirs?: DirSet;
  readonly range: number;
  readonly lineOfSight: boolean;
}

export interface CardDefinition {
  readonly [key: string]: unknown;
  readonly cardId: string;
  readonly displayName: string;
  readonly manaCost: number;
  readonly attack: number;
  readonly life: number;
  readonly move: MoveProfile;
  readonly attackProfile: AttackProfile;
  readonly art?: string;
}

export interface HandCard {
  readonly cardInstanceId: string;
  readonly definition: CardDefinition;
}

export interface Unit {
  readonly unitId: string;
  readonly owner: Owner;
  readonly definition: CardDefinition;
  readonly position: BoardPosition;
  readonly currentLife: number;
  readonly hasMovedThisTurn: boolean;
  readonly hasAttackedThisTurn: boolean;
  readonly summonedThisTurn?: boolean;
}

export interface BattleState {
  currentTurn: Owner;
  turnNumber: number;
  playerLife: number;
  enemyLife: number;
  playerMana: number;
  playerMaxMana: number;
  enemyMana: number;
  enemyMaxMana: number;
  playerHand: HandCard[];
  playerLibrary: HandCard[];
  enemyHand: HandCard[];
  enemyLibrary: HandCard[];
  units: Unit[];
  readonly rules: BattleRuleConfig;
  mulliganDone: { readonly player: boolean; readonly enemy: boolean };
}

// ---- Position helpers ----

export function position(row: number, col: number): BoardPosition {
  return { row, col };
}

export function positionsEqual(a: BoardPosition, b: BoardPosition): boolean {
  return a.row === b.row && a.col === b.col;
}

export function isInsideBoard(pos: BoardPosition): boolean {
  return (
    pos.row >= 0 &&
    pos.row < BOARD_ROWS &&
    pos.col >= 0 &&
    pos.col < BOARD_COLS
  );
}

// ---- State queries ----

export function unitAt(state: BattleState, pos: BoardPosition): Unit | undefined {
  return state.units.find((unit) => positionsEqual(unit.position, pos));
}

export function handOf(state: BattleState, owner: Owner): HandCard[] {
  return owner === "player" ? state.playerHand : state.enemyHand;
}

export function unitsOf(state: BattleState, owner: Owner): Unit[] {
  return state.units.filter((unit) => unit.owner === owner);
}

export function opponentOf(owner: Owner): Owner {
  return owner === "player" ? "enemy" : "player";
}

// ---- Mutation helpers (rules build new states from these) ----

/** Shallow clone with fresh arrays. Units/cards are immutable, replaced on change. */
export function cloneState(state: BattleState): BattleState {
  return {
    ...state,
    playerHand: [...state.playerHand],
    playerLibrary: [...state.playerLibrary],
    enemyHand: [...state.enemyHand],
    enemyLibrary: [...state.enemyLibrary],
    units: [...state.units],
    mulliganDone: { ...state.mulliganDone },
  };
}

export function manaOf(state: BattleState, owner: Owner): number {
  return owner === "player" ? state.playerMana : state.enemyMana;
}
