// Translates view-layer and AI intents into core rule calls. Holds the single
// mutable reference to BattleState and enforces actor turn ownership + input
// locking — see Docs/BATTLE_INTERACTION_SPEC.md.

import { BattleState, BoardPosition, Owner } from "../core/state";
import { CommandResult, fail } from "../core/result";
import { trySummon } from "../core/rules.summon";
import { tryMove } from "../core/rules.move";
import { tryAttack, tryAttackHeadquarters } from "../core/rules.attack";
import { applyMulligan } from "../core/rules.mulligan";
import { endTurn } from "../core/rules.turn";

export class BattleController {
  private state: BattleState;
  private inputLocked = false;

  constructor(initialState: BattleState) {
    this.state = initialState;
  }

  getState(): BattleState {
    return this.state;
  }

  isInputLocked(): boolean {
    return this.inputLocked;
  }

  setInputLocked(locked: boolean): void {
    this.inputLocked = locked;
  }

  private guardActor(actor: Owner): CommandResult | null {
    if (actor === "player" && this.inputLocked) {
      return fail(this.state, "Player input is locked.");
    }
    if (this.state.currentTurn !== actor) {
      return fail(this.state, `Not ${actor}'s turn.`);
    }
    return null;
  }

  private apply(actor: Owner, execute: () => CommandResult): CommandResult {
    const blocked = this.guardActor(actor);
    if (blocked) {
      return blocked;
    }
    const result = execute();
    if (result.ok) {
      this.state = result.state;
    }
    return result;
  }

  trySummon(actor: Owner, handIndex: number, target: BoardPosition): CommandResult {
    return this.apply(actor, () => trySummon(this.state, handIndex, target));
  }

  tryMove(actor: Owner, unitId: string, target: BoardPosition): CommandResult {
    return this.apply(actor, () => tryMove(this.state, unitId, target));
  }

  tryAttack(actor: Owner, attackerId: string, targetId: string): CommandResult {
    return this.apply(actor, () => tryAttack(this.state, attackerId, targetId));
  }

  tryAttackHeadquarters(actor: Owner, attackerId: string): CommandResult {
    return this.apply(actor, () => tryAttackHeadquarters(this.state, attackerId));
  }

  applyMulligan(
    actor: Owner,
    replaceIndices: readonly number[],
    shuffle?: <T>(arr: T[]) => T[],
  ): CommandResult {
    return this.apply(actor, () => applyMulligan(this.state, actor, replaceIndices, shuffle));
  }

  endTurn(actor: Owner): CommandResult {
    return this.apply(actor, () => endTurn(this.state));
  }

  replaceState(nextState: BattleState): void {
    this.state = nextState;
  }
}
