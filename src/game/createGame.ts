import Phaser from "phaser";
import { BattleScene } from "../scenes/BattleScene";
import { ResultScene } from "../scenes/ResultScene";
import type { BattleBridge } from "./bridge";

export type { BattleBridge, BattleSetup, BattleSummary } from "./bridge";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  backgroundColor: "#0b0e14",
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BattleScene, ResultScene],
};

export function createGame(parent: HTMLElement, bridge: BattleBridge): Phaser.Game {
  const game = new Phaser.Game({ ...config, parent });
  game.registry.set("battleBridge", bridge);
  return game;
}
