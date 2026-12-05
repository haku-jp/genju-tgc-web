// Win/lose screen -> Rematch (scene.start("Battle")) or Exit to React Lobby.

import Phaser from "phaser";
import type { BattleBridge } from "../game/bridge";
import { Owner } from "../core/state";
import { COLOR, FONT_FAMILY, TEXT_COLOR } from "../view/theme";

export interface ResultSceneData {
  winner: Owner;
}

export class ResultScene extends Phaser.Scene {
  private resultText!: Phaser.GameObjects.Text;
  private rematchButton!: Phaser.GameObjects.Rectangle;
  private rematchLabel!: Phaser.GameObjects.Text;
  private lobbyButton!: Phaser.GameObjects.Rectangle;
  private lobbyLabel!: Phaser.GameObjects.Text;
  private won = false;

  constructor() {
    super("Result");
  }

  create(data: ResultSceneData): void {
    this.cameras.main.setBackgroundColor("#0b0e14");
    this.won = data.winner === "player";
    const bridge = this.registry.get("battleBridge") as BattleBridge | undefined;

    this.resultText = this.add
      .text(0, 0, this.won ? "WIN" : "LOSE", {
        fontFamily: FONT_FAMILY,
        fontSize: "56px",
        color: this.won ? TEXT_COLOR.health : TEXT_COLOR.danger,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.rematchButton = this.add
      .rectangle(0, 0, 220, 56, COLOR.accent)
      .setStrokeStyle(2, COLOR.ink)
      .setInteractive({ useHandCursor: true });
    this.rematchLabel = this.add
      .text(0, 0, "もう一戦", {
        fontFamily: FONT_FAMILY,
        fontSize: "20px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.lobbyButton = this.add
      .rectangle(0, 0, 220, 52, COLOR.panel)
      .setStrokeStyle(2, COLOR.tileBorder)
      .setInteractive({ useHandCursor: true });
    this.lobbyLabel = this.add
      .text(0, 0, "ロビーへ", {
        fontFamily: FONT_FAMILY,
        fontSize: "18px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.rematchButton.on("pointerup", () => {
      this.scene.start("Battle");
    });
    this.lobbyButton.on("pointerup", () => {
      if (bridge) {
        bridge.onExitToLobby();
      } else {
        this.scene.start("Battle");
      }
    });

    this.layout();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
  }

  private cleanup(): void {
    this.scale.off("resize", this.layout, this);
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.resultText.setPosition(width / 2, height * 0.34);
    this.rematchButton.setPosition(width / 2, height * 0.56);
    this.rematchLabel.setPosition(width / 2, height * 0.56);
    this.lobbyButton.setPosition(width / 2, height * 0.7);
    this.lobbyLabel.setPosition(width / 2, height * 0.7);
  }
}
