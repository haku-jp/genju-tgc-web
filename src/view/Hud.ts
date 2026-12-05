// Heroic commander medallions, mana pips, turn pill, SE toggle & StyledButton action bar.
// Pure display + callbacks; BattleScene owns state and decides actions.

import Phaser from "phaser";
import { BattleState, MAX_MANA_CAP, Owner } from "../core/state";
import { computeBattleLayout } from "./layout";
import { ensureCircularPortraitTexture } from "./portraitTexture";
import { COLOR, FONT_NUM, FONT_UI, TEXT_COLOR, UI_SURFACE } from "./theme";
import { drawGlassPanel, StyledButton } from "./uiPrimitives";

const DEFAULT_MAX_LIFE = 15;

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

interface CommanderMedallion {
  owner: Owner;
  container: Phaser.GameObjects.Container;
  hitZone: Phaser.GameObjects.Rectangle;
  bezelGfx: Phaser.GameObjects.Graphics;
  hpBadgeGfx: Phaser.GameObjects.Graphics;
  wingGfx: Phaser.GameObjects.Graphics;
  hpBarGfx: Phaser.GameObjects.Graphics;
  flashRingGfx: Phaser.GameObjects.Graphics;
  portraitKey: string;
  portraitImage?: Phaser.GameObjects.Image;
  portraitLocalX: number;
  portraitLocalY: number;
  portraitRadius: number;
  wingX: number;
  wingW: number;
  wingH: number;
  hpBarWidth: number;
  hpBarY: number;
  tagText: Phaser.GameObjects.Text;
  deckHandText: Phaser.GameObjects.Text;
  targetableText: Phaser.GameObjects.Text;
  hpText: Phaser.GameObjects.Text;
  manaText: Phaser.GameObjects.Text;
  manaPipsContainer: Phaser.GameObjects.Container;
  isActiveTurn: boolean;
  isTargetable: boolean;
  life: number;
  panelW: number;
  panelH: number;
}

export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly callbacks: HudCallbacks;
  private readonly topBarBg: Phaser.GameObjects.Graphics;
  private readonly turnPillGfx: Phaser.GameObjects.Graphics;
  private readonly turnDot: Phaser.GameObjects.Arc;
  private readonly turnLabel: Phaser.GameObjects.Text;
  private readonly muteButton: StyledButton;
  private readonly playerPanel: CommanderMedallion;
  private readonly enemyPanel: CommanderMedallion;
  private readonly endTurnButton: StyledButton;
  private readonly attackHqButton: StyledButton;
  private enemyPanelAttackable = false;
  private isMutedState = false;

  constructor(scene: Phaser.Scene, callbacks: HudCallbacks, initialMuted = false) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.isMutedState = initialMuted;
    this.container = scene.add.container(0, 0).setDepth(1000);

    this.topBarBg = scene.add.graphics();
    this.turnPillGfx = scene.add.graphics();
    this.turnDot = scene.add.circle(26, 20, 4.5, COLOR.accent);
    this.turnLabel = scene.add
      .text(38, 20, "", {
        fontFamily: FONT_UI,
        fontSize: "13px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0, 0.5);

    this.muteButton = new StyledButton(scene, 0, 0, {
      width: 78,
      height: 30,
      label: initialMuted ? "SE: OFF" : "SE: ON",
      variant: "ghost",
      fontSize: "11px",
      radius: 8,
      onClick: () => {
        const nextMuted = this.callbacks.onToggleMute?.() ?? false;
        this.updateMuteLabel(nextMuted);
      },
    });
    this.updateMuteLabel(initialMuted);

    this.enemyPanel = this.createCommanderMedallion("enemy", "敵将", "enemy-commander");
    this.playerPanel = this.createCommanderMedallion("player", "自将", "player-commander");

    this.enemyPanel.hitZone.on("pointerup", () => {
      if (!this.enemyPanelAttackable) {
        return;
      }
      if (this.callbacks.canInteract && !this.callbacks.canInteract()) {
        return;
      }
      this.callbacks.onAttackEnemyHq();
    });

    this.endTurnButton = new StyledButton(scene, 0, 0, {
      width: 156,
      height: 44,
      label: "End Turn",
      variant: "primary",
      fontSize: "14px",
      radius: 10,
      canInteract: callbacks.canInteract,
      onClick: () => callbacks.onEndTurn(),
    });

    this.attackHqButton = new StyledButton(scene, 0, 0, {
      width: 156,
      height: 38,
      label: "本陣を攻撃",
      variant: "danger",
      fontSize: "13px",
      radius: 9,
      disabled: true,
      canInteract: callbacks.canInteract,
      onClick: () => callbacks.onAttackEnemyHq(),
    });

    this.container.add([
      this.topBarBg,
      this.turnPillGfx,
      this.turnDot,
      this.turnLabel,
      this.muteButton.container,
      this.enemyPanel.container,
      this.playerPanel.container,
      this.attackHqButton.container,
      this.endTurnButton.container,
    ]);

    this.layout();
    this.setAttackEnemyHqAvailable(false);
    scene.scale.on("resize", this.layout, this);
  }

  private updateMuteLabel(muted: boolean): void {
    this.isMutedState = muted;
    this.muteButton
      .setLabel(muted ? "SE: OFF" : "SE: ON")
      .setVariant(muted ? "ghost" : "secondary")
      .setTextColor(muted ? TEXT_COLOR.muted : TEXT_COLOR.accent);
  }

  private createCommanderMedallion(
    owner: Owner,
    tag: string,
    portraitKey: string,
  ): CommanderMedallion {
    const panel = this.scene.add.container(0, 0);
    const wingGfx = this.scene.add.graphics();
    const hpBarGfx = this.scene.add.graphics();
    const bezelGfx = this.scene.add.graphics();
    const hpBadgeGfx = this.scene.add.graphics();
    const flashRingGfx = this.scene.add.graphics().setVisible(false);

    const tagText = this.scene.add.text(0, 0, tag, {
      fontFamily: FONT_UI,
      fontSize: "12px",
      color: TEXT_COLOR.ink,
      fontStyle: "bold",
    });

    const deckHandText = this.scene.add
      .text(0, 0, "", {
        fontFamily: FONT_UI,
        fontSize: "10px",
        color: TEXT_COLOR.muted,
      })
      .setOrigin(1, 0.5);

    const targetableText = this.scene.add
      .text(0, 0, "攻撃可", {
        fontFamily: FONT_UI,
        fontSize: "10px",
        color: TEXT_COLOR.hq,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setVisible(false);

    const hpText = this.scene.add
      .text(0, 0, `${DEFAULT_MAX_LIFE}`, {
        fontFamily: FONT_NUM,
        fontSize: "15px",
        color: "#ffffff",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setShadow(0, 1, "#04060a", 2);

    const manaText = this.scene.add
      .text(0, 0, "", {
        fontFamily: FONT_NUM,
        fontSize: "12px",
        color: TEXT_COLOR.accent,
        fontStyle: "bold",
      })
      .setOrigin(0, 0.5);

    const manaPipsContainer = this.scene.add.container(0, 0);
    const hitZone = this.scene.add.rectangle(0, 0, 180, 72, 0x000000, 0.001);

    panel.add([
      wingGfx,
      hpBarGfx,
      bezelGfx,
      flashRingGfx,
      hpBadgeGfx,
      tagText,
      deckHandText,
      targetableText,
      hpText,
      manaText,
      manaPipsContainer,
      hitZone,
    ]);

    return {
      owner,
      container: panel,
      hitZone,
      bezelGfx,
      hpBadgeGfx,
      wingGfx,
      hpBarGfx,
      flashRingGfx,
      portraitKey,
      portraitLocalX: 36,
      portraitLocalY: 36,
      portraitRadius: 34,
      wingX: 54,
      wingW: 150,
      wingH: 52,
      hpBarWidth: 110,
      hpBarY: 28,
      tagText,
      deckHandText,
      targetableText,
      hpText,
      manaText,
      manaPipsContainer,
      isActiveTurn: owner === "player",
      isTargetable: false,
      life: DEFAULT_MAX_LIFE,
      panelW: 210,
      panelH: 80,
    };
  }

  private resizeCommanderMedallion(
    panel: CommanderMedallion,
    x: number,
    y: number,
    panelW: number,
    portraitRadius: number,
  ): void {
    const padY = 8;
    const panelH = portraitRadius * 2 + padY * 2;
    const portraitLocalX = portraitRadius + 4;
    const portraitLocalY = panelH / 2 - 3;

    panel.portraitLocalX = portraitLocalX;
    panel.portraitLocalY = portraitLocalY;
    panel.portraitRadius = portraitRadius;
    panel.panelW = panelW;
    panel.panelH = panelH;

    // Wing starts neatly behind the right rim of the circular medallion
    const wingX = portraitLocalX + portraitRadius * 0.55;
    const wingW = Math.max(82, panelW - wingX);
    const compact = portraitRadius < 29 || panelW < 192;
    const wingH = Math.max(40, Math.round(portraitRadius * (compact ? 1.85 : 1.62)));
    const wingY = portraitLocalY - wingH / 2 + 1;
    panel.wingX = wingX;
    panel.wingW = wingW;
    panel.wingH = wingH;

    panel.container.setPosition(x, y);
    panel.hitZone.setPosition(panelW / 2, panelH / 2).setSize(panelW, panelH);
    if (panel.hitZone.input?.hitArea instanceof Phaser.Geom.Rectangle) {
      panel.hitZone.input.hitArea.setSize(panelW, panelH);
    }

    if (panel.portraitImage) {
      panel.portraitImage
        .setPosition(portraitLocalX, portraitLocalY)
        .setDisplaySize(portraitRadius * 2, portraitRadius * 2);
    }

    const contentX = portraitLocalX + portraitRadius + (compact ? 6 : 10);
    const contentRight = wingX + wingW - (compact ? 7 : 10);
    const barW = Math.max(46, contentRight - contentX);
    panel.hpBarWidth = barW;

    panel.tagText
      .setPosition(contentX, wingY + (compact ? 5 : 7))
      .setFontSize(compact ? "11px" : "13px");

    panel.deckHandText
      .setPosition(contentRight, wingY + (compact ? 11 : 14))
      .setVisible(barW >= 112);

    panel.hpBarY = wingY + (compact ? 21 : 26);

    const manaY = wingY + wingH - (compact ? 10 : 12);
    panel.manaText
      .setPosition(contentX, manaY)
      .setFontSize(compact ? "11px" : "12px");

    const pipsOffsetX = compact ? 28 : 34;
    panel.manaPipsContainer.setPosition(contentX + pipsOffsetX, manaY);

    // HP badge sits anchored at bottom of the circular portrait
    const hpBadgeY = portraitLocalY + portraitRadius - (compact ? 2 : 3);
    panel.hpText
      .setPosition(portraitLocalX, hpBadgeY)
      .setFontSize(compact ? "12px" : "15px");

    panel.targetableText.setPosition(portraitLocalX, portraitLocalY - portraitRadius - 8);

    this.redrawMedallionChrome(panel);
  }

  private redrawMedallionChrome(panel: CommanderMedallion): void {
    const r = panel.portraitRadius;
    const cx = panel.portraitLocalX;
    const cy = panel.portraitLocalY;
    const wingY = cy - panel.wingH / 2 + 1;
    const compact = r < 25;
    const isPlayer = panel.owner === "player";
    const accentColor = panel.isTargetable
      ? COLOR.hq
      : isPlayer
        ? COLOR.accent
        : COLOR.danger;

    // Wing glass backing
    panel.wingGfx.clear();
    drawGlassPanel(panel.wingGfx, panel.wingX, wingY, panel.wingW, panel.wingH, {
      radius: 9,
      fill: UI_SURFACE.glassDark,
      fillAlpha: 0.84,
      border: panel.isActiveTurn || panel.isTargetable ? accentColor : UI_SURFACE.borderSoft,
      borderAlpha: panel.isActiveTurn || panel.isTargetable ? 0.88 : 0.65,
      borderWidth: panel.isActiveTurn || panel.isTargetable ? 1.5 : 1,
    });

    // Medallion multi-ring bezel
    panel.bezelGfx.clear();
    if (panel.isActiveTurn || panel.isTargetable) {
      panel.bezelGfx.fillStyle(accentColor, panel.isTargetable ? 0.24 : 0.16);
      panel.bezelGfx.fillCircle(cx, cy, r + (compact ? 5 : 7));
    }
    panel.bezelGfx.fillStyle(0x06090f, 0.96);
    panel.bezelGfx.fillCircle(cx, cy, r + 2);
    panel.bezelGfx.lineStyle(compact ? 2.5 : 3.2, panel.isActiveTurn || panel.isTargetable ? accentColor : 0x566985, 0.98);
    panel.bezelGfx.strokeCircle(cx, cy, r + 1.5);
    panel.bezelGfx.lineStyle(1, 0xf2e3b3, 0.45);
    panel.bezelGfx.strokeCircle(cx, cy, r - 0.5);

    // Overlapping bottom HP Shield Pill on portrait
    const pillW = compact ? 32 : 42;
    const pillH = compact ? 18 : 22;
    const pillY = cy + r - (compact ? 2 : 3);
    panel.hpBadgeGfx.clear();
    panel.hpBadgeGfx.fillStyle(0x030508, 0.72);
    panel.hpBadgeGfx.fillRoundedRect(cx - pillW / 2, pillY - pillH / 2 + 1.5, pillW, pillH, pillH / 2);
    panel.hpBadgeGfx.fillStyle(UI_SURFACE.atkFill, 0.98);
    panel.hpBadgeGfx.fillRoundedRect(cx - pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);
    panel.hpBadgeGfx.lineStyle(1.5, panel.isTargetable ? COLOR.hq : 0xf2e3b3, 0.9);
    panel.hpBadgeGfx.strokeRoundedRect(cx - pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);

    this.redrawHpBar(panel);
  }

  private redrawHpBar(panel: CommanderMedallion): void {
    const contentX = panel.portraitLocalX + panel.portraitRadius + (panel.portraitRadius < 25 ? 6 : 10);
    const barW = panel.hpBarWidth;
    const barH = panel.portraitRadius < 25 ? 4 : 5;
    const ratio = Math.max(0, Math.min(1, panel.life / DEFAULT_MAX_LIFE));
    const fillColor =
      panel.owner === "player"
        ? ratio <= 0.35
          ? COLOR.danger
          : 0x39b879
        : 0xd94856;

    panel.hpBarGfx.clear();
    panel.hpBarGfx.fillStyle(0x06090f, 0.9);
    panel.hpBarGfx.fillRoundedRect(contentX, panel.hpBarY, barW, barH, barH / 2);
    if (ratio > 0) {
      panel.hpBarGfx.fillStyle(fillColor, 0.96);
      panel.hpBarGfx.fillRoundedRect(contentX, panel.hpBarY, Math.max(barH, barW * ratio), barH, barH / 2);
    }
  }

  private renderManaPips(panel: CommanderMedallion, current: number, max: number): void {
    panel.manaPipsContainer.removeAll(true);
    const total = Math.min(MAX_MANA_CAP, Math.max(0, max));
    const contentRight = panel.wingX + panel.wingW - 8;
    const availableSpace = Math.max(36, contentRight - panel.manaPipsContainer.x);
    const step = Math.max(6, Math.min(11, Math.floor(availableSpace / MAX_MANA_CAP)));
    const r = Math.max(2.3, Math.min(4.2, step * 0.36));

    for (let i = 0; i < total; i += 1) {
      const filled = i < current;
      const pip = this.scene.add
        .circle(i * step + r, 0, r, filled ? COLOR.accent : 0x090d14, filled ? 1 : 0.92)
        .setStrokeStyle(1, filled ? 0xd8f1ff : 0x354660);
      panel.manaPipsContainer.add(pip);
    }
  }

  private layout(): void {
    const { width, height } = this.scene.scale;
    const zone = computeBattleLayout(width, height);

    // Translucent frosted top bar + hairline
    this.topBarBg.clear();
    this.topBarBg.fillStyle(0x080c14, 0.76);
    this.topBarBg.fillRect(zone.topBar.x, zone.topBar.y, zone.topBar.width, zone.topBar.height);
    this.topBarBg.lineStyle(1, UI_SURFACE.borderSoft, 0.55);
    this.topBarBg.beginPath();
    this.topBarBg.moveTo(0, zone.topBar.height);
    this.topBarBg.lineTo(width, zone.topBar.height);
    this.topBarBg.strokePath();

    // Sleek turn pill on the left
    const pillH = Math.min(28, zone.topBar.height - 10);
    const pillY = zone.topBar.height / 2;
    const turnPillW = Math.min(270, Math.max(175, Math.round(width * 0.25)));
    this.turnPillGfx.clear();
    this.turnPillGfx.fillStyle(UI_SURFACE.glassMid, 0.88);
    this.turnPillGfx.fillRoundedRect(12, pillY - pillH / 2, turnPillW, pillH, pillH / 2);
    this.turnPillGfx.lineStyle(1, UI_SURFACE.borderSoft, 0.85);
    this.turnPillGfx.strokeRoundedRect(12, pillY - pillH / 2, turnPillW, pillH, pillH / 2);

    this.turnDot.setPosition(25, pillY);
    this.turnLabel.setPosition(36, pillY);

    // SE toggle sits cleanly to the left of the React "ロビーへ" button
    const muteX = width - 156;
    const muteY = zone.topBar.height / 2;
    this.muteButton.setPosition(muteX, muteY);

    if (zone.isLandscape) {
      const panelW = zone.leftCol.width;
      const tallEnoughForLargeIcons = panelW >= 200 && zone.leftCol.height >= 360;
      const portraitRadius = tallEnoughForLargeIcons
        ? 34
        : Math.max(20, Math.min(28, Math.floor((zone.leftCol.height - 46) / 4.5)));
      const panelH = portraitRadius * 2 + 16;
      const edgePad = Math.max(8, Math.min(24, Math.floor((zone.leftCol.height - panelH * 2) * 0.16)));

      const enemyY = zone.leftCol.y + edgePad;
      const playerY = Math.max(
        enemyY + panelH + 10,
        zone.leftCol.y + zone.leftCol.height - panelH - edgePad,
      );

      this.resizeCommanderMedallion(this.enemyPanel, zone.leftCol.x, enemyY, panelW, portraitRadius);
      this.resizeCommanderMedallion(this.playerPanel, zone.leftCol.x, playerY, panelW, portraitRadius);

      const btnW = Math.min(168, zone.rightCol.width);
      const btnX = zone.rightCol.x + zone.rightCol.width / 2;
      const endY = zone.rightCol.y + zone.rightCol.height - 34;
      const hqY = endY - 52;

      this.endTurnButton.setPosition(btnX, endY).setSize(btnW, 44);
      this.attackHqButton.setPosition(btnX, hqY).setSize(btnW, 38);
    } else {
      const halfW = Math.floor((zone.leftCol.width - 8) / 2);
      const portraitRadius = 19;
      this.resizeCommanderMedallion(this.playerPanel, zone.leftCol.x, zone.leftCol.y + 4, halfW, portraitRadius);
      this.resizeCommanderMedallion(
        this.enemyPanel,
        zone.leftCol.x + halfW + 8,
        zone.leftCol.y + 4,
        halfW,
        portraitRadius,
      );

      const btnW = Math.floor((zone.rightCol.width - 10) / 2);
      const hqX = zone.rightCol.x + btnW / 2;
      const endX = zone.rightCol.x + btnW + 10 + btnW / 2;
      const stripY = zone.rightCol.y + zone.rightCol.height / 2;

      this.attackHqButton.setPosition(hqX, stripY).setSize(btnW, 38);
      this.endTurnButton.setPosition(endX, stripY).setSize(btnW, 38);
    }
  }

  getButtonPositions(): {
    endTurn: { x: number; y: number };
    attackHq: { x: number; y: number };
  } {
    return {
      endTurn: this.endTurnButton.getCenter(),
      attackHq: this.attackHqButton.getCenter(),
    };
  }

  flashCommanderDamage(owner: Owner): void {
    const panel = owner === "player" ? this.playerPanel : this.enemyPanel;
    const baseX = panel.container.x;
    const cx = panel.portraitLocalX;
    const cy = panel.portraitLocalY;
    const r = panel.portraitRadius + 4;

    panel.flashRingGfx.clear();
    panel.flashRingGfx.lineStyle(4, COLOR.danger, 0.95);
    panel.flashRingGfx.strokeCircle(cx, cy, r);
    panel.flashRingGfx.setVisible(true);

    this.scene.tweens.add({
      targets: panel.container,
      x: baseX + 5,
      duration: 50,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        panel.container.setX(baseX);
        panel.flashRingGfx.setVisible(false);
      },
    });
  }

  /** Highlights both the HQ button and enemy commander medallion when HQ attack is legal. */
  setAttackEnemyHqAvailable(available: boolean): void {
    this.enemyPanelAttackable = available;
    this.enemyPanel.isTargetable = available;
    this.enemyPanel.targetableText.setVisible(available);
    this.attackHqButton.setVariant("danger").setDisabled(!available);

    if (available) {
      this.enemyPanel.hitZone.setInteractive({ useHandCursor: true });
    } else {
      this.enemyPanel.hitZone.disableInteractive();
    }
    this.redrawMedallionChrome(this.enemyPanel);
  }

  render(state: BattleState, options: HudRenderOptions = {}): void {
    const isPlayerTurn = state.currentTurn === "player";
    const turnText = isPlayerTurn ? "あなたの番" : "敵の番 (タップで早送り)";
    this.turnDot.setFillStyle(isPlayerTurn ? COLOR.accent : COLOR.danger);
    this.turnLabel.setText(`ターン ${state.turnNumber} ・ ${turnText}`);

    this.playerPanel.life = state.playerLife;
    this.playerPanel.hpText.setText(`${state.playerLife}`);
    this.playerPanel.manaText.setText(`${state.playerMana}/${state.playerMaxMana}`);
    this.playerPanel.deckHandText.setText(`山札${state.playerLibrary.length} / 手札${state.playerHand.length}`);
    this.renderManaPips(this.playerPanel, state.playerMana, state.playerMaxMana);

    this.enemyPanel.life = state.enemyLife;
    this.enemyPanel.hpText.setText(`${state.enemyLife}`);
    this.enemyPanel.manaText.setText(`${state.enemyMana}/${state.enemyMaxMana}`);
    this.enemyPanel.deckHandText.setText(`山札${state.enemyLibrary.length} / 手札${state.enemyHand.length}`);
    this.renderManaPips(this.enemyPanel, state.enemyMana, state.enemyMaxMana);

    if (options.isMuted !== undefined && options.isMuted !== this.isMutedState) {
      this.updateMuteLabel(options.isMuted);
    }

    const isMulligan = Boolean(options.isMulligan);
    this.playerPanel.isActiveTurn = isPlayerTurn;
    this.enemyPanel.isActiveTurn = !isPlayerTurn;

    this.ensurePortrait(this.playerPanel);
    this.ensurePortrait(this.enemyPanel);
    this.redrawMedallionChrome(this.playerPanel);
    this.redrawMedallionChrome(this.enemyPanel);

    this.setAttackEnemyHqAvailable(Boolean(options.canAttackEnemyHq) && !isMulligan);

    if (isMulligan) {
      this.endTurnButton.setLabel("入替中").setDisabled(true);
    } else if (!isPlayerTurn) {
      this.endTurnButton.setLabel("敵の番...").setDisabled(true);
    } else if (options.hasRemainingActions) {
      this.endTurnButton
        .setDisabled(false)
        .setVariant("gold")
        .setLabel("End Turn (行動残)");
    } else {
      this.endTurnButton
        .setDisabled(false)
        .setVariant("primary")
        .setLabel("End Turn");
    }
  }

  private ensurePortrait(panel: CommanderMedallion): void {
    if (panel.portraitImage) {
      return;
    }

    const circleKey = ensureCircularPortraitTexture(this.scene, panel.portraitKey, 160);
    if (!circleKey) {
      return;
    }

    const radius = panel.portraitRadius;
    const image = this.scene.add
      .image(panel.portraitLocalX, panel.portraitLocalY, circleKey)
      .setDisplaySize(radius * 2, radius * 2);
    // Place right above bezelGfx (index 2) and below flashRing & hpBadge
    panel.container.addAt(image, 3);
    panel.portraitImage = image;
  }

  destroy(): void {
    this.scene.scale.off("resize", this.layout, this);
    this.muteButton.destroy();
    this.endTurnButton.destroy();
    this.attackHqButton.destroy();
    this.container.destroy(true);
  }
}
