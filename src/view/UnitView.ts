// Encapsulates a single board unit's art token, stat badges, ready aura,
// staggered idle bobbing animation, and hover/tap interaction.

import Phaser from "phaser";
import { Unit } from "../core/state";
import { ensureRoundedTokenTexture } from "./portraitTexture";
import { COLOR, FONT_FAMILY, FONT_NUM, LAYOUT, TEXT_COLOR, UI_SURFACE } from "./theme";

export interface UnitViewCallbacks {
  canInteract?(): boolean;
  onTap(unit: Unit): void;
  onHoverChange?(unit: Unit | null): void;
}

export class UnitView {
  readonly unit: Unit;
  readonly container: Phaser.GameObjects.Container;
  private readonly bobTarget: Phaser.GameObjects.Container;
  private hoverRing?: Phaser.GameObjects.Graphics;
  private idleTween?: Phaser.Tweens.Tween;
  private hitArea?: Phaser.GameObjects.Rectangle;

  constructor(
    scene: Phaser.Scene,
    unit: Unit,
    center: { x: number; y: number },
    tileSize: number,
    isReady: boolean,
    isFriendlyTurn: boolean,
    callbacks?: UnitViewCallbacks,
  ) {
    this.unit = unit;
    this.container = scene.add.container(center.x, center.y).setName(unit.unitId);
    this.bobTarget = scene.add.container(0, 0);

    const size = tileSize * LAYOUT.unitFraction;
    const cornerRadius = Math.max(6, Math.round(size * 0.14));
    const isPlayer = unit.owner === "player";
    const baseFill = isPlayer ? 0x173c2f : 0x4f1924;
    const frameColor = isFriendlyTurn
      ? isReady
        ? COLOR.accent
        : COLOR.muted
      : isPlayer
        ? 0x3b8a64
        : COLOR.hq;
    const frameWidth = isReady ? 2.6 : 1.8;

    this.container.setAlpha(isFriendlyTurn && !isReady ? 0.72 : 1);

    // Ground shadow
    const shadow = scene.add.ellipse(0, size * 0.43, size * 0.84, Math.max(6, size * 0.18), 0x05070a, 0.52);

    const tokenGfx = scene.add.graphics();
    // Ready aura glow
    if (isReady) {
      const auraSize = size + 6;
      tokenGfx.fillStyle(COLOR.accent, 0.16);
      tokenGfx.fillRoundedRect(-auraSize / 2, -auraSize / 2, auraSize, auraSize, cornerRadius + 2);
      tokenGfx.lineStyle(1.5, COLOR.accent, 0.72);
      tokenGfx.strokeRoundedRect(-auraSize / 2, -auraSize / 2, auraSize, auraSize, cornerRadius + 2);
    }

    // Ornate rounded base frame
    tokenGfx.fillStyle(baseFill, 0.96);
    tokenGfx.fillRoundedRect(-size / 2, -size / 2, size, size, cornerRadius);
    tokenGfx.lineStyle(frameWidth, frameColor, 0.98);
    tokenGfx.strokeRoundedRect(-size / 2, -size / 2, size, size, cornerRadius);
    this.bobTarget.add(tokenGfx);

    // Rounded art portrait
    const tokenTexKey = ensureRoundedTokenTexture(scene, unit.definition.cardId, 128, 18);
    if (tokenTexKey) {
      const art = scene.add.image(0, 0, tokenTexKey);
      const artSize = size * 0.88;
      art.setDisplaySize(artSize, artSize);
      this.bobTarget.add(art);
    } else {
      const fallback = scene.add
        .text(0, -size * 0.06, unit.definition.displayName, {
          fontFamily: FONT_FAMILY,
          fontSize: `${Math.max(9, Math.round(tileSize * 0.16))}px`,
          color: TEXT_COLOR.ink,
          align: "center",
        })
        .setOrigin(0.5);
      this.bobTarget.add(fallback);
    }

    // Compact rounded top name pill on larger tiles
    if (tileSize >= 56) {
      const stripW = size * 0.88;
      const stripH = Math.max(12, size * 0.21);
      const stripY = -size * 0.36;
      const nameStrip = scene.add.graphics();
      nameStrip.fillStyle(0x070a10, 0.8);
      nameStrip.fillRoundedRect(-stripW / 2, stripY - stripH / 2, stripW, stripH, 4);
      const nameText = scene.add
        .text(0, stripY, unit.definition.displayName, {
          fontFamily: FONT_FAMILY,
          fontSize: `${Math.max(8, Math.round(tileSize * 0.125))}px`,
          color: TEXT_COLOR.ink,
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      this.bobTarget.add([nameStrip, nameText]);
    }

    // Rounded stat pills (ATK bottom-left crimson, HP bottom-right emerald)
    const badgeW = Math.max(16, Math.round(size * 0.36));
    const badgeH = Math.max(13, Math.round(size * 0.27));
    const badgeY = size * 0.34;
    const badgeXOffset = size * 0.29;
    const pillRadius = Math.max(3, Math.round(badgeH * 0.34));
    const statFontSize = `${Math.max(10, Math.round(tileSize * 0.18))}px`;

    const badgesGfx = scene.add.graphics();
    badgesGfx.fillStyle(UI_SURFACE.atkFill, 0.96);
    badgesGfx.fillRoundedRect(-badgeXOffset - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, pillRadius);
    badgesGfx.lineStyle(1, 0xf2e3b3, 0.72);
    badgesGfx.strokeRoundedRect(-badgeXOffset - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, pillRadius);

    const damaged = unit.currentLife < unit.definition.life;
    const hpBgColor = damaged ? UI_SURFACE.hpDamaged : UI_SURFACE.hpFill;
    badgesGfx.fillStyle(hpBgColor, 0.96);
    badgesGfx.fillRoundedRect(badgeXOffset - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, pillRadius);
    badgesGfx.lineStyle(1, 0xf2e3b3, 0.72);
    badgesGfx.strokeRoundedRect(badgeXOffset - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, pillRadius);

    const atkText = scene.add
      .text(-badgeXOffset, badgeY, `${unit.definition.attack}`, {
        fontFamily: FONT_NUM,
        fontSize: statFontSize,
        color: "#ffffff",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const hpText = scene.add
      .text(badgeXOffset, badgeY, `${unit.currentLife}`, {
        fontFamily: FONT_NUM,
        fontSize: statFontSize,
        color: damaged ? "#ffd2c2" : "#e8fff0",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const hoverSize = size + 6;
    this.hoverRing = scene.add.graphics().setVisible(false);
    this.hoverRing.lineStyle(2.5, COLOR.hq, 0.95);
    this.hoverRing.strokeRoundedRect(-hoverSize / 2, -hoverSize / 2, hoverSize, hoverSize, cornerRadius + 2);

    this.bobTarget.add([badgesGfx, atkText, hpText, this.hoverRing]);
    this.container.add([shadow, this.bobTarget]);

    // Staggered subtle idle bob
    const phaseDelay = ((unit.position.row * 6 + unit.position.col) % 8) * 140;
    this.idleTween = scene.tweens.add({
      targets: this.bobTarget,
      y: -2.2,
      duration: 1400,
      delay: phaseDelay,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    if (callbacks) {
      this.hitArea = scene.add
        .rectangle(0, 0, size, size, 0x000000, 0.001)
        .setInteractive({ useHandCursor: true });
      this.hitArea.on("pointerup", () => {
        if (callbacks.canInteract && !callbacks.canInteract()) {
          return;
        }
        callbacks.onTap(unit);
      });
      this.hitArea.on("pointerover", () => {
        this.hoverRing?.setVisible(true);
        if (callbacks.canInteract && !callbacks.canInteract()) {
          return;
        }
        callbacks.onHoverChange?.(unit);
      });
      this.hitArea.on("pointerout", () => {
        this.hoverRing?.setVisible(false);
        callbacks.onHoverChange?.(null);
      });
      this.container.add(this.hitArea);
    }
  }

  destroy(): void {
    this.idleTween?.stop();
    this.idleTween = undefined;
    this.container.destroy(true);
  }
}
