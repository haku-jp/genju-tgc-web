// Guild Archive Win/Lose summary screen -> Rematch (scene.start("Battle")) or Exit to React Lobby.

import Phaser from "phaser";
import type { BattleBridge } from "../game/bridge";
import { Owner } from "../core/state";
import { COLOR, FONT_TITLE, FONT_UI, TEXT_COLOR, UI_SURFACE } from "../view/theme";
import { drawGlassPanel, StyledButton } from "../view/uiPrimitives";

export interface ResultSceneData {
  winner: Owner;
  turnNumber?: number;
  playerLife?: number;
  enemyLife?: number;
}

export class ResultScene extends Phaser.Scene {
  private bgContainer!: Phaser.GameObjects.Container;
  private cardPanel!: Phaser.GameObjects.Graphics;
  private badgeText!: Phaser.GameObjects.Text;
  private resultText!: Phaser.GameObjects.Text;
  private summaryText!: Phaser.GameObjects.Text;
  private rematchButton!: StyledButton;
  private lobbyButton!: StyledButton;
  private won = false;

  constructor() {
    super("Result");
  }

  create(data: ResultSceneData): void {
    this.cameras.main.setBackgroundColor("#0b0e14");
    this.won = data.winner === "player";
    const bridge = this.registry.get("battleBridge") as BattleBridge | undefined;

    this.bgContainer = this.add.container(0, 0);
    this.cardPanel = this.add.graphics();

    this.badgeText = this.add
      .text(0, 0, this.won ? "VICTORY" : "DEFEAT", {
        fontFamily: FONT_TITLE,
        fontSize: "14px",
        color: this.won ? TEXT_COLOR.hq : TEXT_COLOR.danger,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.resultText = this.add
      .text(0, 0, this.won ? "勝利" : "敗北", {
        fontFamily: FONT_TITLE,
        fontSize: "52px",
        color: this.won ? TEXT_COLOR.health : TEXT_COLOR.danger,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setShadow(0, 3, "#04060a", 6);

    const turnLine = data.turnNumber ? `決着ターン: ${data.turnNumber}` : "戦局終了";
    const lifeLine =
      data.playerLife !== undefined && data.enemyLife !== undefined
        ? `自軍本陣 HP ${data.playerLife}  ・  敵軍本陣 HP ${data.enemyLife}`
        : "";
    this.summaryText = this.add
      .text(0, 0, [turnLine, lifeLine].filter(Boolean).join("\n"), {
        fontFamily: FONT_UI,
        fontSize: "14px",
        color: TEXT_COLOR.muted,
        align: "center",
        lineSpacing: 6,
      })
      .setOrigin(0.5);

    this.rematchButton = new StyledButton(this, 0, 0, {
      width: 230,
      height: 48,
      label: "もう一戦",
      variant: "primary",
      fontSize: "18px",
      radius: 11,
      onClick: () => {
        this.scene.start("Battle");
      },
    });

    this.lobbyButton = new StyledButton(this, 0, 0, {
      width: 230,
      height: 44,
      label: "ロビーへ",
      variant: "secondary",
      fontSize: "16px",
      radius: 10,
      onClick: () => {
        if (bridge) {
          bridge.onExitToLobby();
        } else {
          this.scene.start("Battle");
        }
      },
    });

    this.layout();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
  }

  private cleanup(): void {
    this.scale.off("resize", this.layout, this);
    this.rematchButton?.destroy();
    this.lobbyButton?.destroy();
  }

  private layout(): void {
    const { width, height } = this.scale;

    this.bgContainer.removeAll(true);
    if (this.textures.exists("battlefield-bg")) {
      const bg = this.add.image(width / 2, height / 2, "battlefield-bg");
      bg.setScale(Math.max(width / bg.width, height / bg.height));
      const veil = this.add.rectangle(0, 0, width, height, 0x05070d, 0.72).setOrigin(0, 0);
      this.bgContainer.add([bg, veil]);
    }

    const panelW = Math.min(440, width - 36);
    const panelH = Math.min(340, height - 36);
    const left = width / 2 - panelW / 2;
    const top = height / 2 - panelH / 2;

    this.cardPanel.clear();
    drawGlassPanel(this.cardPanel, left, top, panelW, panelH, {
      radius: 14,
      fill: UI_SURFACE.glassDark,
      fillAlpha: 0.94,
      border: this.won ? COLOR.hq : COLOR.danger,
      borderAlpha: 0.85,
      borderWidth: 2,
      corners: true,
      cornerColor: this.won ? COLOR.hq : COLOR.danger,
      cornerLength: 12,
    });

    this.badgeText.setPosition(width / 2, top + 40);
    this.resultText.setPosition(width / 2, top + 90);
    this.summaryText.setPosition(width / 2, top + 158);
    this.rematchButton.setPosition(width / 2, top + panelH - 108);
    this.lobbyButton.setPosition(width / 2, top + panelH - 52);
  }
}
