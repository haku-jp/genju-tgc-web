// Mana/life/turn HUD + action buttons + mulligan bar positioned via computeBattleLayout().
// Pure display + callbacks; BattleScene owns state and decides actions.

import Phaser from "phaser";
import { BattleState } from "../core/state";
import { computeBattleLayout } from "./layout";
import { COLOR, FONT_FAMILY, TEXT_COLOR } from "./theme";

export interface HudCallbacks {
  onEndTurn(): void;
  onAttackEnemyHq(): void;
  onConfirmMulligan?(): void;
  canInteract?(): boolean;
}

export interface HudRenderOptions {
  readonly hasRemainingActions?: boolean;
  readonly canAttackEnemyHq?: boolean;
  readonly isMulligan?: boolean;
  readonly mulliganSelectedCount?: number;
}

interface StatusPanel {
  container: Phaser.GameObjects.Container;
  panelRect: Phaser.GameObjects.Rectangle;
  portraitKey: string;
  portraitMask: Phaser.GameObjects.Graphics;
  portraitFrame: Phaser.GameObjects.Arc;
  portraitPlaceholder: Phaser.GameObjects.Arc;
  portraitImage?: Phaser.GameObjects.Image;
  portraitLocalX: number;
  portraitLocalY: number;
  portraitRadius: number;
  tagText: Phaser.GameObjects.Text;
  hpDot: Phaser.GameObjects.Arc;
  hpText: Phaser.GameObjects.Text;
  manaDot: Phaser.GameObjects.Arc;
  manaText: Phaser.GameObjects.Text;
}

export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly callbacks: HudCallbacks;
  private readonly topBarBg: Phaser.GameObjects.Rectangle;
  private readonly turnLabel: Phaser.GameObjects.Text;
  private readonly playerPanel: StatusPanel;
  private readonly enemyPanel: StatusPanel;
  private readonly endTurnButton: Phaser.GameObjects.Rectangle;
  private readonly endTurnLabel: Phaser.GameObjects.Text;
  private readonly attackHqButton: Phaser.GameObjects.Rectangle;
  private readonly attackHqLabel: Phaser.GameObjects.Text;
  private readonly mulliganBar: Phaser.GameObjects.Container;
  private readonly mulliganText: Phaser.GameObjects.Text;
  private readonly mulliganButton: Phaser.GameObjects.Rectangle;
  private readonly mulliganButtonLabel: Phaser.GameObjects.Text;
  private enemyPanelAttackable = false;

  constructor(scene: Phaser.Scene, callbacks: HudCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.container = scene.add.container(0, 0).setDepth(1000);

    this.topBarBg = scene.add
      .rectangle(0, 0, scene.scale.width, 40, COLOR.panel, 0.85)
      .setOrigin(0, 0);

    this.turnLabel = scene.add
      .text(14, 20, "", {
        fontFamily: FONT_FAMILY,
        fontSize: "14px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0, 0.5);

    this.enemyPanel = this.createStatusPanel("敵将", "enemy-commander");
    this.playerPanel = this.createStatusPanel("自将", "player-commander");

    this.enemyPanel.panelRect.on("pointerup", () => {
      if (!this.enemyPanelAttackable) {
        return;
      }
      if (this.callbacks.canInteract && !this.callbacks.canInteract()) {
        return;
      }
      this.callbacks.onAttackEnemyHq();
    });

    this.endTurnButton = scene.add
      .rectangle(0, 0, 140, 44, COLOR.accent)
      .setStrokeStyle(2, COLOR.ink);
    this.endTurnLabel = scene.add
      .text(0, 0, "End Turn", {
        fontFamily: FONT_FAMILY,
        fontSize: "14px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.endTurnButton.on("pointerup", () => {
      if (this.callbacks.canInteract && !this.callbacks.canInteract()) {
        return;
      }
      this.callbacks.onEndTurn();
    });

    this.attackHqButton = scene.add
      .rectangle(0, 0, 140, 38, COLOR.danger)
      .setStrokeStyle(2, COLOR.ink);
    this.attackHqLabel = scene.add
      .text(0, 0, "本陣を攻撃", {
        fontFamily: FONT_FAMILY,
        fontSize: "14px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.attackHqButton.on("pointerup", () => {
      if (this.callbacks.canInteract && !this.callbacks.canInteract()) {
        return;
      }
      this.callbacks.onAttackEnemyHq();
    });

    this.mulliganBar = scene.add.container(0, 0).setVisible(false);
    this.mulliganText = scene.add
      .text(-54, 0, "交換する手札を選択", {
        fontFamily: FONT_FAMILY,
        fontSize: "12px",
        color: TEXT_COLOR.hq,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.mulliganButton = scene.add
      .rectangle(66, 0, 94, 28, COLOR.hq)
      .setStrokeStyle(1.5, COLOR.ink)
      .setInteractive({ useHandCursor: true })
      .on("pointerup", () => {
        if (this.callbacks.canInteract && !this.callbacks.canInteract()) {
          return;
        }
        this.callbacks.onConfirmMulligan?.();
      });
    this.mulliganButtonLabel = scene.add
      .text(66, 0, "手札確定", {
        fontFamily: FONT_FAMILY,
        fontSize: "12px",
        color: "#0b0e14",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.mulliganBar.add([this.mulliganText, this.mulliganButton, this.mulliganButtonLabel]);

    this.container.add([
      this.topBarBg,
      this.turnLabel,
      this.mulliganBar,
      this.enemyPanel.container,
      this.playerPanel.container,
      this.endTurnButton,
      this.endTurnLabel,
      this.attackHqButton,
      this.attackHqLabel,
    ]);
    this.layout();
    this.setAttackEnemyHqAvailable(false);
    scene.scale.on("resize", this.layout, this);
  }

  private createStatusPanel(tag: string, portraitKey: string): StatusPanel {
    const panel = this.scene.add.container(0, 0);
    const panelW = 220;
    const panelH = 56;
    const portraitRadius = 20;
    const portraitLocalX = 10 + portraitRadius;
    const portraitLocalY = panelH / 2;
    const textX = portraitLocalX + portraitRadius + 10;

    const panelRect = this.scene.add
      .rectangle(0, 0, panelW, panelH, COLOR.panel)
      .setOrigin(0, 0)
      .setStrokeStyle(1, COLOR.tileBorder);
    const tagText = this.scene.add.text(textX, 7, tag, {
      fontFamily: FONT_FAMILY,
      fontSize: "12px",
      color: TEXT_COLOR.muted,
    });
    const portraitMask = this.scene.add.graphics().setVisible(false);
    const portraitPlaceholder = this.scene.add.circle(portraitLocalX, portraitLocalY, portraitRadius, COLOR.bgDeep);
    const portraitFrame = this.scene.add
      .circle(portraitLocalX, portraitLocalY, portraitRadius)
      .setFillStyle(COLOR.panel, 0)
      .setStrokeStyle(2, COLOR.tileBorder);
    const hpDot = this.scene.add.circle(textX + 5, 36, 5, COLOR.danger);
    const hpText = this.scene.add
      .text(textX + 16, 36, "", {
        fontFamily: FONT_FAMILY,
        fontSize: "18px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0, 0.5);
    const manaDot = this.scene.add.circle(textX + 66, 36, 4, COLOR.accent);
    const manaText = this.scene.add
      .text(textX + 76, 36, "", {
        fontFamily: FONT_FAMILY,
        fontSize: "13px",
        color: TEXT_COLOR.accent,
      })
      .setOrigin(0, 0.5);

    panel.add([panelRect, portraitPlaceholder, portraitFrame, tagText, hpDot, hpText, manaDot, manaText]);
    return {
      container: panel,
      panelRect,
      portraitKey,
      portraitMask,
      portraitFrame,
      portraitPlaceholder,
      portraitLocalX,
      portraitLocalY,
      portraitRadius,
      tagText,
      hpDot,
      hpText,
      manaDot,
      manaText,
    };
  }

  private resizeStatusPanel(panel: StatusPanel, x: number, y: number, panelW: number, panelH: number): void {
    const portraitRadius = Math.max(14, Math.min(22, Math.floor(panelH * 0.36)));
    const portraitLocalX = 8 + portraitRadius;
    const portraitLocalY = panelH / 2;
    const textX = portraitLocalX + portraitRadius + 8;

    panel.portraitLocalX = portraitLocalX;
    panel.portraitLocalY = portraitLocalY;
    panel.portraitRadius = portraitRadius;

    panel.container.setPosition(x, y);
    panel.panelRect.setSize(panelW, panelH);
    if (panel.panelRect.input?.hitArea instanceof Phaser.Geom.Rectangle) {
      panel.panelRect.input.hitArea.setSize(panelW, panelH);
    }
    panel.portraitPlaceholder.setPosition(portraitLocalX, portraitLocalY).setRadius(portraitRadius);
    panel.portraitFrame.setPosition(portraitLocalX, portraitLocalY).setRadius(portraitRadius);

    panel.portraitMask.clear();
    panel.portraitMask.fillStyle(0xffffff, 1);
    panel.portraitMask.fillCircle(x + portraitLocalX, y + portraitLocalY, Math.max(1, portraitRadius - 1));

    if (panel.portraitImage) {
      const source = panel.portraitImage.texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
      const sourceWidth = source.width || panel.portraitImage.width;
      const sourceHeight = source.height || panel.portraitImage.height;
      panel.portraitImage
        .setPosition(portraitLocalX, portraitLocalY)
        .setScale((portraitRadius * 2) / Math.min(sourceWidth, sourceHeight));
    }

    const compact = panelW < 180;
    panel.tagText.setPosition(textX, compact ? 5 : 8);
    const statY = compact ? panelH * 0.65 : panelH * 0.64;
    panel.hpDot.setPosition(textX + 5, statY);
    panel.hpText.setPosition(textX + 15, statY).setFontSize(compact ? "15px" : "18px");
    const manaOffset = compact ? 48 : 64;
    panel.manaDot.setPosition(textX + manaOffset, statY);
    panel.manaText.setPosition(textX + manaOffset + 10, statY).setFontSize(compact ? "12px" : "13px");
  }

  private layout(): void {
    const { width, height } = this.scene.scale;
    const zone = computeBattleLayout(width, height);

    this.topBarBg.setPosition(zone.topBar.x, zone.topBar.y).setSize(zone.topBar.width, zone.topBar.height);
    this.turnLabel.setPosition(14, zone.topBar.height / 2);

    const mulliganX = zone.isLandscape ? Math.min(width - 220, width * 0.56) : width * 0.52;
    this.mulliganBar.setPosition(mulliganX, zone.topBar.height / 2);

    if (zone.isLandscape) {
      const panelW = zone.leftCol.width;
      const panelH = Math.min(62, Math.max(46, Math.floor((zone.leftCol.height - 28) / 2)));
      const gap = Math.max(10, Math.min(20, zone.leftCol.height - panelH * 2 - 24));
      const startY = zone.leftCol.y + Math.max(8, Math.floor((zone.leftCol.height - (panelH * 2 + gap)) / 2));

      this.resizeStatusPanel(this.enemyPanel, zone.leftCol.x, startY, panelW, panelH);
      this.resizeStatusPanel(this.playerPanel, zone.leftCol.x, startY + panelH + gap, panelW, panelH);

      const btnW = Math.min(156, zone.rightCol.width);
      const btnX = zone.rightCol.x + zone.rightCol.width / 2;
      const endY = zone.rightCol.y + zone.rightCol.height - 34;
      const hqY = endY - 52;

      this.endTurnButton.setPosition(btnX, endY).setSize(btnW, 44);
      if (this.endTurnButton.input?.hitArea instanceof Phaser.Geom.Rectangle) {
        this.endTurnButton.input.hitArea.setSize(btnW, 44);
      }
      this.endTurnLabel.setPosition(btnX, endY);
      this.attackHqButton.setPosition(btnX, hqY).setSize(btnW, 38);
      if (this.attackHqButton.input?.hitArea instanceof Phaser.Geom.Rectangle) {
        this.attackHqButton.input.hitArea.setSize(btnW, 38);
      }
      this.attackHqLabel.setPosition(btnX, hqY);
    } else {
      const halfW = Math.floor((zone.leftCol.width - 8) / 2);
      const panelH = Math.min(58, zone.leftCol.height);
      this.resizeStatusPanel(this.playerPanel, zone.leftCol.x, zone.leftCol.y, halfW, panelH);
      this.resizeStatusPanel(this.enemyPanel, zone.leftCol.x + halfW + 8, zone.leftCol.y, halfW, panelH);

      const btnW = Math.floor((zone.rightCol.width - 10) / 2);
      const hqX = zone.rightCol.x + btnW / 2;
      const endX = zone.rightCol.x + btnW + 10 + btnW / 2;
      const stripY = zone.rightCol.y + zone.rightCol.height / 2;

      this.attackHqButton.setPosition(hqX, stripY).setSize(btnW, 38);
      if (this.attackHqButton.input?.hitArea instanceof Phaser.Geom.Rectangle) {
        this.attackHqButton.input.hitArea.setSize(btnW, 38);
      }
      this.attackHqLabel.setPosition(hqX, stripY);
      this.endTurnButton.setPosition(endX, stripY).setSize(btnW, 38);
      if (this.endTurnButton.input?.hitArea instanceof Phaser.Geom.Rectangle) {
        this.endTurnButton.input.hitArea.setSize(btnW, 38);
      }
      this.endTurnLabel.setPosition(endX, stripY);
    }
  }

  getButtonPositions(): {
    endTurn: { x: number; y: number };
    attackHq: { x: number; y: number };
    confirmMulligan: { x: number; y: number };
  } {
    return {
      endTurn: { x: this.endTurnButton.x, y: this.endTurnButton.y },
      attackHq: { x: this.attackHqButton.x, y: this.attackHqButton.y },
      confirmMulligan: {
        x: this.mulliganBar.x + this.mulliganButton.x,
        y: this.mulliganBar.y + this.mulliganButton.y,
      },
    };
  }

  /** Highlights both the HQ button and enemy commander panel when HQ attack is legal. */
  setAttackEnemyHqAvailable(available: boolean): void {
    this.enemyPanelAttackable = available;
    this.attackHqButton.setFillStyle(available ? COLOR.danger : COLOR.muted);
    this.attackHqButton.setStrokeStyle(available ? 2 : 1, available ? COLOR.hq : COLOR.tileBorder);
    if (available) {
      this.attackHqButton.setInteractive({ useHandCursor: true });
      this.enemyPanel.panelRect.setInteractive({ useHandCursor: true });
      this.enemyPanel.panelRect.setStrokeStyle(3, COLOR.hq);
    } else {
      this.attackHqButton.disableInteractive();
      this.enemyPanel.panelRect.disableInteractive();
    }
  }

  render(state: BattleState, options: HudRenderOptions = {}): void {
    const turnText = state.currentTurn === "player" ? "あなたの番" : "敵の番 (タップで早送り)";
    this.turnLabel.setText(`ターン ${state.turnNumber} ・ ${turnText}`);
    this.playerPanel.hpText.setText(`${state.playerLife}`);
    this.playerPanel.manaText.setText(`${state.playerMana}/${state.playerMaxMana}`);
    this.enemyPanel.hpText.setText(`${state.enemyLife}`);
    this.enemyPanel.manaText.setText(`${state.enemyMana}/${state.enemyMaxMana}`);

    const isPlayerTurn = state.currentTurn === "player";
    const isMulligan = Boolean(options.isMulligan);
    this.mulliganBar.setVisible(isMulligan);
    if (isMulligan) {
      const count = options.mulliganSelectedCount ?? 0;
      this.mulliganText.setText(`入替選択 (${count}枚)`);
    }

    this.playerPanel.panelRect.setStrokeStyle(isPlayerTurn ? 2 : 1, isPlayerTurn ? COLOR.accent : COLOR.tileBorder);
    if (!options.canAttackEnemyHq) {
      this.enemyPanel.panelRect.setStrokeStyle(isPlayerTurn ? 1 : 2, isPlayerTurn ? COLOR.tileBorder : COLOR.danger);
    }
    this.renderPortrait(this.playerPanel, isPlayerTurn ? COLOR.accent : COLOR.tileBorder);
    this.renderPortrait(this.enemyPanel, isPlayerTurn ? COLOR.tileBorder : COLOR.danger);

    this.setAttackEnemyHqAvailable(Boolean(options.canAttackEnemyHq) && !isMulligan);

    if (isMulligan) {
      this.endTurnButton.setFillStyle(COLOR.muted).setStrokeStyle(1, COLOR.tileBorder).disableInteractive();
      this.endTurnLabel.setText("入替中");
    } else if (!isPlayerTurn) {
      this.endTurnButton.setFillStyle(COLOR.muted).setStrokeStyle(1, COLOR.tileBorder).disableInteractive();
      this.endTurnLabel.setText("敵の番...");
    } else if (options.hasRemainingActions) {
      this.endTurnButton
        .setFillStyle(0x283a52)
        .setStrokeStyle(2, COLOR.hq)
        .setInteractive({ useHandCursor: true });
      this.endTurnLabel.setText("End Turn (行動残)");
    } else {
      this.endTurnButton
        .setFillStyle(COLOR.accent)
        .setStrokeStyle(3, COLOR.selected)
        .setInteractive({ useHandCursor: true });
      this.endTurnLabel.setText("End Turn");
    }
  }

  private renderPortrait(panel: StatusPanel, strokeColor: number): void {
    panel.portraitFrame.setStrokeStyle(2, strokeColor);
    if (panel.portraitImage || !this.scene.textures.exists(panel.portraitKey)) {
      return;
    }

    const radius = panel.portraitRadius;
    const image = this.scene.add.image(panel.portraitLocalX, panel.portraitLocalY, panel.portraitKey);
    const source = image.texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const sourceWidth = source.width || image.width;
    const sourceHeight = source.height || image.height;
    image.setScale((radius * 2) / Math.min(sourceWidth, sourceHeight));
    image.setMask(panel.portraitMask.createGeometryMask());
    panel.container.addAt(image, 2);
    panel.portraitImage = image;
  }

  destroy(): void {
    this.scene.scale.off("resize", this.layout, this);
    this.playerPanel.portraitMask.destroy();
    this.enemyPanel.portraitMask.destroy();
    this.container.destroy(true);
  }
}
