// Encapsulates a single board unit's art token, stat badges, ready aura,
// staggered idle bobbing animation, and hover/tap interaction.

import Phaser from "phaser";
import { Unit } from "../core/state";
import { ensureRoundedTokenTexture } from "./portraitTexture";
import { COLOR, FONT_FAMILY, FONT_NUM, LAYOUT, TEXT_COLOR } from "./theme";

export interface UnitViewCallbacks {
  canInteract?(): boolean;
  onTap(unit: Unit): void;
  onHoverChange?(unit: Unit | null): void;
}

export class UnitView {
  readonly unit: Unit;
  readonly container: Phaser.GameObjects.Container;
  private readonly bobTarget: Phaser.GameObjects.Container;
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
    const isPlayer = unit.owner === "player";
    const baseFill = isPlayer ? 0x1c4a39 : 0x5a1d28;
    const frameColor = isFriendlyTurn
      ? isReady
        ? COLOR.accent
        : COLOR.muted
      : isPlayer
        ? COLOR.playerUnit
        : COLOR.hq;
    const frameWidth = isReady ? 3 : 2;

    this.container.setAlpha(isFriendlyTurn && !isReady ? 0.65 : 1);

    // Ground shadow
    const shadow = scene.add.ellipse(0, size * 0.42, size * 0.82, Math.max(6, size * 0.18), 0x05070a, 0.48);

    // Ready aura glow
    if (isReady) {
      const aura = scene.add
        .rectangle(0, 0, size + 6, size + 6, COLOR.accent, 0.14)
        .setStrokeStyle(1.5, COLOR.accent, 0.7);
      this.bobTarget.add(aura);
    }

    // Ornate base frame
    const frame = scene.add
      .rectangle(0, 0, size, size, baseFill)
      .setStrokeStyle(frameWidth, frameColor);
    this.bobTarget.add(frame);

    // Rounded art portrait
    const tokenTexKey = ensureRoundedTokenTexture(scene, unit.definition.cardId, 128, 16);
    if (tokenTexKey) {
      const art = scene.add.image(0, 0, tokenTexKey);
      const artSize = size * 0.86;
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

    // Compact top name plate on larger tiles
    if (tileSize >= 56) {
      const nameStrip = scene.add.rectangle(0, -size * 0.36, size * 0.9, Math.max(12, size * 0.22), 0x070a10, 0.74);
      const nameText = scene.add
        .text(0, -size * 0.36, unit.definition.displayName, {
          fontFamily: FONT_FAMILY,
          fontSize: `${Math.max(8, Math.round(tileSize * 0.125))}px`,
          color: TEXT_COLOR.ink,
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      this.bobTarget.add([nameStrip, nameText]);
    }

    // Stat gems (ATK bottom-left, HP bottom-right)
    const badgeW = Math.max(16, Math.round(size * 0.36));
    const badgeH = Math.max(13, Math.round(size * 0.27));
    const badgeY = size * 0.34;
    const badgeXOffset = size * 0.29;
    const statFontSize = `${Math.max(10, Math.round(tileSize * 0.18))}px`;

    const atkBg = scene.add
      .rectangle(-badgeXOffset, badgeY, badgeW, badgeH, 0x7a2330, 0.95)
      .setStrokeStyle(1, 0xf2e3b3, 0.7);
    const atkText = scene.add
      .text(-badgeXOffset, badgeY, `${unit.definition.attack}`, {
        fontFamily: FONT_NUM,
        fontSize: statFontSize,
        color: "#ffffff",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const damaged = unit.currentLife < unit.definition.life;
    const hpBgColor = damaged ? 0x9b2c2c : 0x225a41;
    const hpBg = scene.add
      .rectangle(badgeXOffset, badgeY, badgeW, badgeH, hpBgColor, 0.95)
      .setStrokeStyle(1, 0xf2e3b3, 0.7);
    const hpText = scene.add
      .text(badgeXOffset, badgeY, `${unit.currentLife}`, {
        fontFamily: FONT_NUM,
        fontSize: statFontSize,
        color: damaged ? "#ffd2c2" : "#e8fff0",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.bobTarget.add([atkBg, atkText, hpBg, hpText]);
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
        .rectangle(0, 0, size, size, 0x000000, 0)
        .setInteractive({ useHandCursor: true });
      this.hitArea.on("pointerup", () => {
        if (callbacks.canInteract && !callbacks.canInteract()) {
          return;
        }
        callbacks.onTap(unit);
      });
      this.hitArea.on("pointerover", () => {
        if (callbacks.canInteract && !callbacks.canInteract()) {
          return;
        }
        callbacks.onHoverChange?.(unit);
      });
      this.hitArea.on("pointerout", () => {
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
