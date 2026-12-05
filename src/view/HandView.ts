// Lays out a player's hand inside the dedicated handShelf zone computed by
// computeBattleLayout(). Routes pointer & hover events top-most-card-first.

import Phaser from "phaser";
import { HAND_LAYOUT } from "../config/battleTuning";
import { BattleState, HandCard, Owner, handOf, manaOf } from "../core/state";
import { CardView, CardViewCallbacks } from "./CardView";
import { computeBattleLayout } from "./layout";

export interface HandViewCallbacks extends CardViewCallbacks {
  canInteract?(): boolean;
  onHoverChange?(handCard: HandCard | null, handIndex: number | null): void;
}

export interface HandRenderOptions {
  readonly isMulligan?: boolean;
  readonly mulliganSelectedIndices?: ReadonlySet<number>;
}

export class HandView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly callbacks: HandViewCallbacks;
  private cards: CardView[] = [];
  private activeCard: CardView | null = null;
  private hoveredIndex: number | null = null;

  constructor(scene: Phaser.Scene, callbacks: HandViewCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.container = scene.add.container(0, 0).setDepth(500);

    this.scene.input.on("pointerdown", this.handlePointerDown, this);
    this.scene.input.on("pointermove", this.handlePointerMove, this);
    this.scene.input.on("pointerup", this.handlePointerUp, this);
    this.scene.input.on("gameout", this.clearHover, this);
  }

  private canInteract(): boolean {
    return this.container.visible && (this.callbacks.canInteract ? this.callbacks.canInteract() : true);
  }

  setVisible(visible: boolean): void {
    this.container.setVisible(visible);
    if (!visible) {
      this.clearHover();
    }
  }

  getHoveredIndex(): number | null {
    return this.hoveredIndex;
  }

  clearHover(): void {
    if (this.hoveredIndex === null) {
      return;
    }
    const prev = this.cards[this.hoveredIndex];
    prev?.setHovered(false);
    this.hoveredIndex = null;
    this.callbacks.onHoverChange?.(null, null);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.activeCard || !this.canInteract()) {
      return;
    }
    for (let i = this.cards.length - 1; i >= 0; i -= 1) {
      const card = this.cards[i];
      if (card.contains(pointer.x, pointer.y)) {
        this.clearHover();
        this.activeCard = card;
        card.onPointerDown(pointer);
        return;
      }
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.activeCard) {
      this.activeCard.onPointerMove(pointer);
      return;
    }
    if (!this.canInteract()) {
      this.clearHover();
      return;
    }

    let nextIndex: number | null = null;
    for (let i = this.cards.length - 1; i >= 0; i -= 1) {
      if (this.cards[i].contains(pointer.x, pointer.y)) {
        nextIndex = i;
        break;
      }
    }

    if (nextIndex === this.hoveredIndex) {
      return;
    }

    if (this.hoveredIndex !== null) {
      this.cards[this.hoveredIndex]?.setHovered(false);
    }
    this.hoveredIndex = nextIndex;
    if (nextIndex !== null) {
      const card = this.cards[nextIndex];
      card.setHovered(true);
      this.callbacks.onHoverChange?.(card.handCard, nextIndex);
    } else {
      this.callbacks.onHoverChange?.(null, null);
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.activeCard) {
      return;
    }
    const card = this.activeCard;
    this.activeCard = null;
    card.onPointerUp(pointer);
  }

  getCardBounds(): Array<{
    index: number;
    cardId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    bottom: number;
    hovered: boolean;
  }> {
    return this.cards.map((card) => card.getDebugBounds());
  }

  render(state: BattleState, owner: Owner = "player", options: HandRenderOptions = {}): void {
    this.activeCard = null;
    this.hoveredIndex = null;
    this.cards.forEach((card) => card.destroy());
    this.cards = [];

    const hand = handOf(state, owner);
    if (hand.length === 0) {
      return;
    }

    const layout = computeBattleLayout(this.scene.scale.width, this.scene.scale.height);
    const { width: cardWidth, height: cardHeight, pivotX, pivotY, radius } = layout.card;
    const isOwnerTurn = state.currentTurn === owner;
    const availableMana = manaOf(state, owner);

    const count = hand.length;
    const maxAngle = count > 1 ? HAND_LAYOUT.maxFanAngleDeg : 0;

    hand.forEach((handCard, index) => {
      const t = count === 1 ? 0 : (index / (count - 1)) * 2 - 1;
      const angleDeg = t * maxAngle;
      const angleRad = Phaser.Math.DegToRad(angleDeg);
      const x = pivotX + radius * Math.sin(angleRad);
      const y = pivotY - radius * Math.cos(angleRad);
      const playable = isOwnerTurn && handCard.definition.manaCost <= availableMana;
      const card = new CardView(
        this.scene,
        handCard,
        index,
        { x, y, angleDeg, width: cardWidth, height: cardHeight },
        this.callbacks,
        {
          playable,
          isMulligan: options.isMulligan,
          mulliganSelected: options.mulliganSelectedIndices?.has(index) ?? false,
        },
      );
      card.container.setDepth(index);
      this.container.add(card.container);
      this.cards.push(card);
    });
  }

  destroy(): void {
    this.activeCard = null;
    this.hoveredIndex = null;
    this.scene.input.off("pointerdown", this.handlePointerDown, this);
    this.scene.input.off("pointermove", this.handlePointerMove, this);
    this.scene.input.off("pointerup", this.handlePointerUp, this);
    this.scene.input.off("gameout", this.clearHover, this);
    this.cards.forEach((card) => card.destroy());
    this.cards = [];
    this.container.destroy(true);
  }
}
