// Hand & drag card view rendered in true 5:7 TCG card proportion with
// cover-cropped rounded art window, dedicated name plate, circular mana gem,
// and crimson/emerald stat pills.

import Phaser from "phaser";
import { ANIM_TIMING, HAND_LAYOUT } from "../config/battleTuning";
import { HandCard } from "../core/state";
import { CARD_BY_ID } from "../data/cards";
import { ensureRoundedRectArtTexture } from "./portraitTexture";
import { COLOR, FONT_NUM, FONT_UI, RARITY_COLOR, TEXT_COLOR, UI_SURFACE } from "./theme";

export interface CardViewCallbacks {
  onTap(handCard: HandCard, handIndex: number): void;
  onDragStart(handIndex: number): void;
  onDragMove(handIndex: number, screenX: number, screenY: number): void;
  onDragEnd(card: CardView, handIndex: number, screenX: number, screenY: number): void;
}

export interface CardViewDisplayOptions {
  readonly playable?: boolean;
  readonly isMulligan?: boolean;
  readonly mulliganSelected?: boolean;
}

export class CardView {
  readonly container: Phaser.GameObjects.Container;
  readonly handCard: HandCard;
  readonly handIndex: number;
  private readonly scene: Phaser.Scene;
  private readonly callbacks: CardViewCallbacks;
  private readonly originX: number;
  private readonly originY: number;
  private readonly originAngle: number;
  private readonly width: number;
  private readonly height: number;
  private readonly allowDrag: boolean;
  private readonly cornerRadius = 9;

  private cardFrameGfx!: Phaser.GameObjects.Graphics;
  private defaultFrameColor: number = COLOR.accent;
  private defaultFrameWidth = 2;
  private defaultPlayableGlow = false;
  private defaultAlpha = 1;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private isPointerDown = false;
  private wasDragged = false;
  private isDisposed = false;
  private isHovered = false;

  constructor(
    scene: Phaser.Scene,
    handCard: HandCard,
    handIndex: number,
    layout: { x: number; y: number; angleDeg: number; width: number; height: number },
    callbacks: CardViewCallbacks,
    options: CardViewDisplayOptions = {},
  ) {
    this.scene = scene;
    this.handCard = handCard;
    this.handIndex = handIndex;
    this.callbacks = callbacks;
    const liftY = options.mulliganSelected ? -10 : options.playable && !options.isMulligan ? -6 : 0;
    this.originX = layout.x;
    this.originY = layout.y + liftY;
    this.originAngle = layout.angleDeg;
    this.width = layout.width;
    this.height = layout.height;
    this.allowDrag = !options.isMulligan;

    this.container = scene.add.container(this.originX, this.originY);
    this.container.setAngle(layout.angleDeg);
    this.buildVisual(layout.width, layout.height, options);
  }

  private drawCardFrame(frameColor: number, frameWidth: number, glow: boolean): void {
    const w = this.width;
    const h = this.height;
    const left = -w / 2;
    const top = -h / 2;
    const r = this.cornerRadius;

    this.cardFrameGfx.clear();

    if (glow) {
      this.cardFrameGfx.fillStyle(frameColor, 0.16);
      this.cardFrameGfx.fillRoundedRect(left - 3, top - 3, w + 6, h + 6, r + 2);
    }

    // Soft card elevation shadow
    this.cardFrameGfx.fillStyle(0x020408, 0.52);
    this.cardFrameGfx.fillRoundedRect(left + 1, top + 3, w, h, r);

    // Obsidian card base
    this.cardFrameGfx.fillStyle(UI_SURFACE.glassDark, 0.98);
    this.cardFrameGfx.fillRoundedRect(left, top, w, h, r);

    // Top edge specular highlight + outer rarity/playable rim
    this.cardFrameGfx.lineStyle(1, 0xffffff, 0.16);
    this.cardFrameGfx.beginPath();
    this.cardFrameGfx.moveTo(left + r, top + 1.5);
    this.cardFrameGfx.lineTo(left + w - r, top + 1.5);
    this.cardFrameGfx.strokePath();

    this.cardFrameGfx.lineStyle(frameWidth, frameColor, 0.98);
    this.cardFrameGfx.strokeRoundedRect(left, top, w, h, r);
  }

  private buildVisual(width: number, height: number, options: CardViewDisplayOptions): void {
    const definition = this.handCard.definition;
    const catalog = CARD_BY_ID[definition.cardId];
    const rarityColor = RARITY_COLOR[catalog?.rarity ?? "S"] ?? COLOR.tileBorder;

    let frameColor: number = rarityColor;
    let frameWidth = 1.8;
    let playableGlow = false;
    const unplayable = !options.isMulligan && options.playable === false;

    if (options.isMulligan) {
      frameColor = options.mulliganSelected ? COLOR.hq : rarityColor;
      frameWidth = options.mulliganSelected ? 3 : 1.8;
    } else if (unplayable) {
      frameColor = 0x354358;
      frameWidth = 1.4;
      this.defaultAlpha = 0.94;
      this.container.setAlpha(this.defaultAlpha);
    } else if (options.playable === true) {
      frameColor = COLOR.accent;
      frameWidth = 2.2;
      playableGlow = true;
    }

    this.defaultFrameColor = frameColor;
    this.defaultFrameWidth = frameWidth;
    this.defaultPlayableGlow = playableGlow;

    this.cardFrameGfx = this.scene.add.graphics();
    this.drawCardFrame(frameColor, frameWidth, playableGlow);

    const items: Phaser.GameObjects.GameObject[] = [this.cardFrameGfx];

    // Upper Art Window (~55% of card height, cover-cropped cleanly)
    const padX = Math.max(4, Math.round(width * HAND_LAYOUT.artInsetRatio));
    const padTop = Math.max(4, Math.round(width * 0.055));
    const artW = width - padX * 2;
    const artH = Math.round(height * 0.54);
    const artCenterY = -height / 2 + padTop + artH / 2;

    const artFrame = this.scene.add.graphics();
    artFrame.fillStyle(0x090c12, 1);
    artFrame.fillRoundedRect(-artW / 2, artCenterY - artH / 2, artW, artH, 6);
    artFrame.lineStyle(1, UI_SURFACE.borderSoft, 0.7);
    artFrame.strokeRoundedRect(-artW / 2, artCenterY - artH / 2, artW, artH, 6);
    items.push(artFrame);

    const artTexKey = ensureRoundedRectArtTexture(this.scene, definition.cardId, 160, 128, 8, 0.34);
    if (artTexKey) {
      const art = this.scene.add.image(0, artCenterY, artTexKey);
      art.setDisplaySize(artW - 2, artH - 2);
      if (unplayable) {
        art.setTint(0x9aa4b4);
      }
      items.push(art);
    }

    // Name plate directly below the art window so faces are never obscured
    const nameY = artCenterY + artH / 2 + Math.max(10, Math.round(height * 0.11));
    const namePlateH = Math.max(16, Math.round(height * 0.16));
    const namePlate = this.scene.add.graphics();
    namePlate.fillStyle(0x161f2f, 0.94);
    namePlate.fillRoundedRect(-artW / 2, nameY - namePlateH / 2, artW, namePlateH, 4);
    namePlate.lineStyle(1, UI_SURFACE.borderGold, 0.28);
    namePlate.strokeRoundedRect(-artW / 2, nameY - namePlateH / 2, artW, namePlateH, 4);
    items.push(namePlate);

    const baseNameSize = Math.max(9, Math.round(width * 0.12));
    const nameText = this.scene.add
      .text(0, nameY, definition.displayName, {
        fontFamily: FONT_UI,
        fontSize: `${baseNameSize}px`,
        color: unplayable ? "#b7c1cf" : "#f7efe0",
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5);
    this.fitTextToWidth(nameText, artW - 6, baseNameSize, 8);
    items.push(nameText);

    // Top-left Circular Mana Cost Gem
    const gemRadius = Math.max(9, Math.round(width * 0.125));
    const gemX = -width / 2 + gemRadius + 2;
    const gemY = -height / 2 + gemRadius + 2;
    const gemGfx = this.scene.add.graphics();
    gemGfx.fillStyle(0x04070d, 0.65);
    gemGfx.fillCircle(gemX + 0.5, gemY + 1.5, gemRadius);
    gemGfx.fillStyle(unplayable ? 0x264869 : UI_SURFACE.manaFill, 1);
    gemGfx.fillCircle(gemX, gemY, gemRadius);
    gemGfx.lineStyle(1.5, unplayable ? 0x8fb0d1 : 0xe4f5ff, 0.95);
    gemGfx.strokeCircle(gemX, gemY, gemRadius);

    const costText = this.scene.add
      .text(gemX, gemY, `${definition.manaCost}`, {
        fontFamily: FONT_NUM,
        fontSize: `${Math.max(10, Math.round(gemRadius * 1.18))}px`,
        color: "#ffffff",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setShadow(0, 1, "#04060a", 2);
    items.push(gemGfx, costText);

    // Bottom Stat Pills: ATK left (crimson) & HP right (emerald) for Genju cards
    if (!catalog || catalog.type === "genju") {
      const pillW = Math.max(20, Math.round(width * 0.34));
      const pillH = Math.max(15, Math.round(height * 0.145));
      const pillY = height / 2 - pillH / 2 - 4;
      const atkX = -width / 2 + pillW / 2 + 5;
      const hpX = width / 2 - pillW / 2 - 5;
      const pillR = Math.max(4, Math.round(pillH * 0.32));

      const statGfx = this.scene.add.graphics();
      statGfx.fillStyle(UI_SURFACE.atkFill, 0.96);
      statGfx.fillRoundedRect(atkX - pillW / 2, pillY - pillH / 2, pillW, pillH, pillR);
      statGfx.lineStyle(1, 0xf2e3b3, 0.68);
      statGfx.strokeRoundedRect(atkX - pillW / 2, pillY - pillH / 2, pillW, pillH, pillR);

      statGfx.fillStyle(UI_SURFACE.hpFill, 0.96);
      statGfx.fillRoundedRect(hpX - pillW / 2, pillY - pillH / 2, pillW, pillH, pillR);
      statGfx.lineStyle(1, 0xf2e3b3, 0.68);
      statGfx.strokeRoundedRect(hpX - pillW / 2, pillY - pillH / 2, pillW, pillH, pillR);

      const statFont = `${Math.max(10, Math.round(width * 0.135))}px`;
      const atkLabel = this.scene.add
        .text(atkX, pillY, `${definition.attack}`, {
          fontFamily: FONT_NUM,
          fontSize: statFont,
          color: "#ffffff",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      const hpLabel = this.scene.add
        .text(hpX, pillY, `${definition.life}`, {
          fontFamily: FONT_NUM,
          fontSize: statFont,
          color: "#e8fff0",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      items.push(statGfx, atkLabel, hpLabel);
    } else {
      const typeLabel = catalog.type === "spell" ? "魔術" : "装備";
      const tagW = Math.max(34, Math.round(width * 0.56));
      const tagH = Math.max(15, Math.round(height * 0.145));
      const tagY = height / 2 - tagH / 2 - 4;
      const tagGfx = this.scene.add.graphics();
      tagGfx.fillStyle(catalog.type === "spell" ? 0x1e4a7a : 0x5c4a22, 0.95);
      tagGfx.fillRoundedRect(-tagW / 2, tagY - tagH / 2, tagW, tagH, tagH / 2);
      tagGfx.lineStyle(1, COLOR.hq, 0.65);
      tagGfx.strokeRoundedRect(-tagW / 2, tagY - tagH / 2, tagW, tagH, tagH / 2);
      const tagText = this.scene.add
        .text(0, tagY, typeLabel, {
          fontFamily: FONT_UI,
          fontSize: `${Math.max(9, Math.round(width * 0.11))}px`,
          color: TEXT_COLOR.ink,
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      items.push(tagGfx, tagText);
    }

    if (options.isMulligan && options.mulliganSelected) {
      const badgeGfx = this.scene.add.graphics();
      badgeGfx.fillStyle(COLOR.hq, 0.96);
      badgeGfx.fillRoundedRect(-width * 0.34, -height * 0.44, width * 0.68, 18, 9);
      const badgeLabel = this.scene.add
        .text(0, -height * 0.44 + 9, "入替", {
          fontFamily: FONT_UI,
          fontSize: "11px",
          color: "#0b0e14",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      items.push(badgeGfx, badgeLabel);
    }

    this.container.add(items);
  }

  private fitTextToWidth(
    text: Phaser.GameObjects.Text,
    maxWidth: number,
    initialSize: number,
    minSize: number,
  ): void {
    for (let size = Math.round(initialSize); size >= Math.round(minSize); size -= 1) {
      text.setFontSize(size);
      if (text.width <= maxWidth) {
        return;
      }
    }
  }

  setHovered(hovered: boolean): void {
    if (this.isDisposed || this.isPointerDown || this.isHovered === hovered) {
      return;
    }
    this.isHovered = hovered;
    if (hovered) {
      this.container
        .setDepth(1500)
        .setAngle(0)
        .setScale(1.12)
        .setPosition(this.originX, this.originY - 20)
        .setAlpha(1);
      this.drawCardFrame(COLOR.hq, 2.8, true);
    } else {
      this.container
        .setDepth(this.handIndex)
        .setAngle(this.originAngle)
        .setScale(1)
        .setPosition(this.originX, this.originY)
        .setAlpha(this.defaultAlpha);
      this.drawCardFrame(this.defaultFrameColor, this.defaultFrameWidth, this.defaultPlayableGlow);
    }
  }

  onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isDisposed) {
      return;
    }
    this.isPointerDown = true;
    this.wasDragged = false;
    this.pointerDownX = pointer.x;
    this.pointerDownY = pointer.y;
  }

  onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isDisposed || !this.isPointerDown || !this.allowDrag) {
      return;
    }
    const distance = Phaser.Math.Distance.Between(this.pointerDownX, this.pointerDownY, pointer.x, pointer.y);
    if (!this.wasDragged && distance < HAND_LAYOUT.dragThresholdPx) {
      return;
    }
    if (!this.wasDragged) {
      this.wasDragged = true;
      this.isHovered = false;
      this.container.setAngle(0);
      this.container.setScale(HAND_LAYOUT.dragScale);
      this.container.setDepth(2000);
      this.container.setAlpha(1);
      this.drawCardFrame(COLOR.accent, 2.5, true);
      this.callbacks.onDragStart(this.handIndex);
    }
    this.container.setPosition(pointer.x, pointer.y);
    this.callbacks.onDragMove(this.handIndex, pointer.x, pointer.y);
  }

  onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.isDisposed || !this.isPointerDown) {
      return;
    }
    this.isPointerDown = false;
    if (this.wasDragged) {
      this.callbacks.onDragEnd(this, this.handIndex, pointer.x, pointer.y);
      return;
    }
    this.callbacks.onTap(this.handCard, this.handIndex);
  }

  cancelPointer(): void {
    if (!this.isPointerDown) {
      return;
    }
    this.isPointerDown = false;
    if (this.wasDragged) {
      this.wasDragged = false;
      this.returnToOrigin();
    }
  }

  contains(screenX: number, screenY: number): boolean {
    if (this.isDisposed) {
      return false;
    }
    const angle = Phaser.Math.DegToRad(this.container.angle);
    const dx = screenX - this.container.x;
    const dy = screenY - this.container.y;
    const localX = dx * Math.cos(-angle) - dy * Math.sin(-angle);
    const localY = dx * Math.sin(-angle) + dy * Math.cos(-angle);
    return (
      Math.abs(localX) <= (this.width * this.container.scaleX) / 2 &&
      Math.abs(localY) <= (this.height * this.container.scaleY) / 2
    );
  }

  returnToOrigin(): void {
    if (this.isDisposed) {
      return;
    }
    this.isHovered = false;
    this.container.setDepth(this.handIndex);
    this.container.setAlpha(this.defaultAlpha);
    this.drawCardFrame(this.defaultFrameColor, this.defaultFrameWidth, this.defaultPlayableGlow);
    this.scene.tweens.add({
      targets: this.container,
      x: this.originX,
      y: this.originY,
      angle: this.originAngle,
      scale: 1,
      duration: ANIM_TIMING.cardReturnMs,
      ease: "Quad.easeOut",
    });
  }

  shrinkAndDestroy(onComplete: () => void): void {
    this.isDisposed = true;
    this.isPointerDown = false;
    this.isHovered = false;
    this.scene.tweens.add({
      targets: this.container,
      scale: 0,
      y: this.container.y + 40,
      alpha: 0,
      duration: ANIM_TIMING.cardShrinkMs,
      ease: "Quad.easeIn",
      onComplete: () => {
        this.container.destroy();
        onComplete();
      },
    });
  }

  getDebugBounds(): {
    index: number;
    cardId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    bottom: number;
    hovered: boolean;
  } {
    const x = this.container.x;
    const y = this.container.y;
    const width = this.width * this.container.scaleX;
    const height = this.height * this.container.scaleY;
    return {
      index: this.handIndex,
      cardId: this.handCard.definition.cardId,
      x,
      y,
      width,
      height,
      top: y - height / 2,
      bottom: y + height / 2,
      hovered: this.isHovered,
    };
  }

  destroy(): void {
    this.isDisposed = true;
    this.isPointerDown = false;
    this.isHovered = false;
    this.container.destroy();
  }
}
