import type { CardDefinition, Owner } from "../core/state";

export interface BattleSetup {
  readonly playerDeck?: CardDefinition[];
  readonly enemyDeck?: CardDefinition[];
}

export interface BattleSummary {
  readonly winner: Owner;
  readonly turnNumber: number;
}

export interface BattleBridge {
  getSetup(): BattleSetup;
  onExitToLobby(): void;
  onBattleEnd?(summary: BattleSummary): void;
}
