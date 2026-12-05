import Phaser from "phaser";
import { ANIM_TIMING, HAND_LAYOUT } from "../config/battleTuning";
import { HandCard } from "../core/state";
import { COLOR, FONT_FAMILY, TEXT_COLOR } from "./theme";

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
  private frame!: Phaser.GameObjects.Rectangle;
  private defaultFrameColor: number = COLOR.accent;
  private defaultFrameWidth = 2;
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

  private buildVisual(width: number, height: number, options: CardViewDisplayOptions): void {
    const definition = this.handCard.definition;
    const hasArt = this.scene.textures.exists(definition.cardId);
    const base = this.scene.add.rectangle(0, 0, width, height, COLOR.panel);
    const visualObjects: Phaser.GameObjects.GameObject[] = [base];

    if (hasArt) {
      const art = this.scene.add.image(0, -height * 0.02, definition.cardId);
      const maxWidth = width * (1 - HAND_LAYOUT.artInsetRatio * 2);
      const maxHeight = height * 0.86;
      const scale = Math.min(maxWidth / art.width, maxHeight / art.height);
      art.setScale(scale);
      visualObjects.push(art);
    }

    const topBand = this.scene.add.rectangle(
      0,
      -height / 2 + height * 0.16,
      width,
      height * 0.32,
      0x05070a,
      hasArt ? 0.72 : 0,
    );
    const bottomBand = this.scene.add.rectangle(
      0,
      height / 2 - height * 0.12,
      width,
      height * 0.24,
      0x05070a,
      hasArt ? 0.72 : 0,
    );

    let frameColor: number = COLOR.accent;
    let frameWidth = 2;
    if (options.isMulligan) {
      frameColor = options.mulliganSelected ? COLOR.hq : COLOR.tileBorder;
      frameWidth = options.mulliganSelected ? 3 : 2;
    } else if (options.playable === false) {
      frameColor = COLOR.tileBorder;
      frameWidth = 1.5;
      this.defaultAlpha = 0.62;
      this.container.setAlpha(this.defaultAlpha);
    } else if (options.playable === true) {
      frameColor = COLOR.accent;
      frameWidth = 2.5;
    }

    this.defaultFrameColor = frameColor;
    this.defaultFrameWidth = frameWidth;
    this.frame = this.scene.add.rectangle(0, 0, width, height).setStrokeStyle(frameWidth, frameColor);

    const cost = this.scene.add
      .text(-width / 2 + width * 0.14, -height / 2 + height * 0.1, `${definition.manaCost}`, {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.max(12, Math.round(width * 0.18))}px`,
        color: TEXT_COLOR.accent,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const name = this.scene.add
      .text(0, -height * 0.1, definition.displayName, {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.max(10, Math.round(width * 0.13))}px`,
        color: hasArt ? "#f7efe0" : TEXT_COLOR.ink,
        align: "center",
        wordWrap: { width: width * 0.85 },
      })
      .setOrigin(0.5);

    const stats = this.scene.add
      .text(0, height / 2 - height * 0.1, `${definition.attack} / ${definition.life}`, {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.max(11, Math.round(width * 0.16))}px`,
        color: TEXT_COLOR.health,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const items: Phaser.GameObjects.GameObject[] = [
      ...visualObjects,
      topBand,
      bottomBand,
      this.frame,
      cost,
      name,
      stats,
    ];

    if (options.isMulligan && options.mulliganSelected) {
      const badgeBg = this.scene.add
        .rectangle(width * 0.22, -height * 0.38, width * 0.44, 18, COLOR.hq)
        .setStrokeStyle(1, COLOR.bgDeep);
      const badgeLabel = this.scene.add
        .text(width * 0.22, -height * 0.38, "入替", {
          fontFamily: FONT_FAMILY,
          fontSize: "11px",
          color: "#0b0e14",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      items.push(badgeBg, badgeLabel);
    }

    this.container.add(items);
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
        .setScale(1.14)
        .setPosition(this.originX, this.originY - 22)
        .setAlpha(1);
      this.frame.setStrokeStyle(3, COLOR.hq);
    } else {
      this.container
        .setDepth(this.handIndex)
        .setAngle(this.originAngle)
        .setScale(1)
        .setPosition(this.originX, this.originY)
        .setAlpha(this.defaultAlpha);
      this.frame.setStrokeStyle(this.defaultFrameWidth, this.defaultFrameColor);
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
      this.frame.setStrokeStyle(this.defaultFrameWidth, this.defaultFrameColor);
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
    this.frame.setStrokeStyle(this.defaultFrameWidth, this.defaultFrameColor);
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
