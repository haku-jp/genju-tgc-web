// Mana pips/life/turn HUD + CanvasTexture circular commander portraits + SE mute button.
// Pure display + callbacks; BattleScene owns state and decides actions.

import Phaser from "phaser";
import { BattleState, MAX_MANA_CAP, Owner } from "../core/state";
import { computeBattleLayout } from "./layout";
import { ensureCircularPortraitTexture } from "./portraitTexture";
import { COLOR, FONT_FAMILY, TEXT_COLOR } from "./theme";

export interface HudCallbacks {
  onEndTurn(): void;
  onAttackEnemyHq(): void;
  onToggleMute?(): boolean;
  canInteract?(): boolean;
}

export interface HudRenderOptions {
  readonly hasRemainingActions?: boolean;
  readonly canAttackEnemyHq?: boolean;
  readonly isMulligan?: boolean;
  readonly isMuted?: boolean;
}

interface StatusPanel {
  container: Phaser.GameObjects.Container;
  panelRect: Phaser.GameObjects.Rectangle;
  portraitKey: string;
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
  manaPipsContainer: Phaser.GameObjects.Container;
}

export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly callbacks: HudCallbacks;
  private readonly topBarBg: Phaser.GameObjects.Rectangle;
  private readonly turnLabel: Phaser.GameObjects.Text;
  private readonly muteButton: Phaser.GameObjects.Rectangle;
  private readonly muteLabel: Phaser.GameObjects.Text;
  private readonly playerPanel: StatusPanel;
  private readonly enemyPanel: StatusPanel;
  private readonly endTurnButton: Phaser.GameObjects.Rectangle;
  private readonly endTurnLabel: Phaser.GameObjects.Text;
  private readonly attackHqButton: Phaser.GameObjects.Rectangle;
  private readonly attackHqLabel: Phaser.GameObjects.Text;
  private enemyPanelAttackable = false;

  constructor(scene: Phaser.Scene, callbacks: HudCallbacks, initialMuted = false) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.container = scene.add.container(0, 0).setDepth(1000);

    this.topBarBg = scene.add
      .rectangle(0, 0, scene.scale.width, 40, COLOR.panel, 0.88)
      .setOrigin(0, 0);

    this.turnLabel = scene.add
      .text(14, 20, "", {
        fontFamily: FONT_FAMILY,
        fontSize: "14px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0, 0.5);

    this.muteButton = scene.add
      .rectangle(0, 0, 74, 28, COLOR.bgDeep)
      .setStrokeStyle(1, COLOR.tileBorder)
      .setInteractive({ useHandCursor: true })
      .on("pointerup", () => {
        const nextMuted = this.callbacks.onToggleMute?.() ?? false;
        this.updateMuteLabel(nextMuted);
      });
    this.muteLabel = scene.add
      .text(0, 0, "", {
        fontFamily: FONT_FAMILY,
        fontSize: "11px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.updateMuteLabel(initialMuted);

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

    this.container.add([
      this.topBarBg,
      this.turnLabel,
      this.muteButton,
      this.muteLabel,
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

  private updateMuteLabel(muted: boolean): void {
    this.muteLabel.setText(muted ? "SE: OFF" : "SE: ON");
    this.muteLabel.setColor(muted ? TEXT_COLOR.muted : TEXT_COLOR.accent);
    this.muteButton.setStrokeStyle(1, muted ? COLOR.tileBorder : COLOR.accent);
  }

  private createStatusPanel(tag: string, portraitKey: string): StatusPanel {
    const panel = this.scene.add.container(0, 0);
    const panelW = 220;
    const panelH = 66;
    const portraitRadius = 21;
    const portraitLocalX = 10 + portraitRadius;
    const portraitLocalY = panelH / 2;
    const textX = portraitLocalX + portraitRadius + 10;

    const panelRect = this.scene.add
      .rectangle(0, 0, panelW, panelH, COLOR.panel, 0.94)
      .setOrigin(0, 0)
      .setStrokeStyle(1, COLOR.tileBorder);
    const tagText = this.scene.add.text(textX, 7, tag, {
      fontFamily: FONT_FAMILY,
      fontSize: "12px",
      color: TEXT_COLOR.muted,
    });
    const portraitPlaceholder = this.scene.add.circle(portraitLocalX, portraitLocalY, portraitRadius, COLOR.bgDeep);
    const portraitFrame = this.scene.add
      .circle(portraitLocalX, portraitLocalY, portraitRadius)
      .setFillStyle(COLOR.panel, 0)
      .setStrokeStyle(2, COLOR.tileBorder);
    const hpDot = this.scene.add.circle(textX + 5, 31, 5, COLOR.danger);
    const hpText = this.scene.add
      .text(textX + 16, 31, "", {
        fontFamily: FONT_FAMILY,
        fontSize: "18px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0, 0.5);
    const manaDot = this.scene.add.circle(textX + 64, 31, 4, COLOR.accent);
    const manaText = this.scene.add
      .text(textX + 74, 31, "", {
        fontFamily: FONT_FAMILY,
        fontSize: "12px",
        color: TEXT_COLOR.accent,
      })
      .setOrigin(0, 0.5);
    const manaPipsContainer = this.scene.add.container(textX, 49);

    panel.add([
      panelRect,
      portraitPlaceholder,
      portraitFrame,
      tagText,
      hpDot,
      hpText,
      manaDot,
      manaText,
      manaPipsContainer,
    ]);
    return {
      container: panel,
      panelRect,
      portraitKey,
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
      manaPipsContainer,
    };
  }

  private resizeStatusPanel(panel: StatusPanel, x: number, y: number, panelW: number, panelH: number): void {
    const portraitRadius = Math.max(14, Math.min(22, Math.floor(panelH * 0.34)));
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

    if (panel.portraitImage) {
      panel.portraitImage
        .setPosition(portraitLocalX, portraitLocalY)
        .setDisplaySize(portraitRadius * 2, portraitRadius * 2);
    }

    const compact = panelW < 185;
    panel.tagText.setPosition(textX, compact ? 5 : 7);
    const statY = compact ? panelH * 0.52 : panelH * 0.48;
    panel.hpDot.setPosition(textX + 5, statY);
    panel.hpText.setPosition(textX + 15, statY).setFontSize(compact ? "15px" : "18px");
    const manaOffset = compact ? 46 : 60;
    panel.manaDot.setPosition(textX + manaOffset, statY);
    panel.manaText.setPosition(textX + manaOffset + 9, statY).setFontSize(compact ? "11px" : "12px");
    panel.manaPipsContainer.setPosition(textX, panelH - 11);
  }

  private renderManaPips(panel: StatusPanel, current: number, max: number): void {
    panel.manaPipsContainer.removeAll(true);
    const total = Math.min(MAX_MANA_CAP, Math.max(0, max));
    const availableSpace = Math.max(80, panel.panelRect.width - panel.manaPipsContainer.x - 10);
    const step = Math.min(12, Math.floor(availableSpace / MAX_MANA_CAP));
    const r = Math.max(3, Math.min(4.5, step * 0.36));

    for (let i = 0; i < total; i += 1) {
      const filled = i < current;
      const pip = this.scene.add
        .circle(i * step + r, 0, r, filled ? COLOR.accent : COLOR.bgDeep, filled ? 1 : 0.9)
        .setStrokeStyle(1, filled ? 0xffffff : COLOR.tileBorder);
      panel.manaPipsContainer.add(pip);
    }
  }

  private layout(): void {
    const { width, height } = this.scene.scale;
    const zone = computeBattleLayout(width, height);

    this.topBarBg.setPosition(zone.topBar.x, zone.topBar.y).setSize(zone.topBar.width, zone.topBar.height);
    this.turnLabel.setPosition(14, zone.topBar.height / 2);

    const muteX = width - 172;
    const muteY = zone.topBar.height / 2;
    this.muteButton.setPosition(muteX, muteY);
    this.muteLabel.setPosition(muteX, muteY);

    if (zone.isLandscape) {
      const panelW = zone.leftCol.width;
      const panelH = Math.min(68, Math.max(52, Math.floor((zone.leftCol.height - 28) / 2)));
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
      const panelH = Math.min(62, zone.leftCol.height);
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
  } {
    return {
      endTurn: { x: this.endTurnButton.x, y: this.endTurnButton.y },
      attackHq: { x: this.attackHqButton.x, y: this.attackHqButton.y },
    };
  }

  flashCommanderDamage(owner: Owner): void {
    const panel = owner === "player" ? this.playerPanel : this.enemyPanel;
    const baseX = panel.container.x;
    panel.panelRect.setFillStyle(COLOR.danger, 0.85);
    this.scene.tweens.add({
      targets: panel.container,
      x: baseX + 5,
      duration: 50,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        panel.container.setX(baseX);
        panel.panelRect.setFillStyle(COLOR.panel, 0.94);
      },
    });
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
    this.renderManaPips(this.playerPanel, state.playerMana, state.playerMaxMana);

    this.enemyPanel.hpText.setText(`${state.enemyLife}`);
    this.enemyPanel.manaText.setText(`${state.enemyMana}/${state.enemyMaxMana}`);
    this.renderManaPips(this.enemyPanel, state.enemyMana, state.enemyMaxMana);

    if (options.isMuted !== undefined) {
      this.updateMuteLabel(options.isMuted);
    }

    const isPlayerTurn = state.currentTurn === "player";
    const isMulligan = Boolean(options.isMulligan);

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
    if (panel.portraitImage) {
      return;
    }

    const circleKey = ensureCircularPortraitTexture(this.scene, panel.portraitKey, 128);
    if (!circleKey) {
      return;
    }

    const radius = panel.portraitRadius;
    const image = this.scene.add
      .image(panel.portraitLocalX, panel.portraitLocalY, circleKey)
      .setDisplaySize(radius * 2, radius * 2);
    panel.container.addAt(image, 2);
    panel.portraitImage = image;
  }

  destroy(): void {
    this.scene.scale.off("resize", this.layout, this);
    this.container.destroy(true);
  }
}
