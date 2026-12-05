// Dedicated full-screen Turn-1 Mulligan overlay showing all opening hand cards
// large, upright, and side-by-side so players can read and toggle replacements easily.

import Phaser from "phaser";
import { HandCard } from "../core/state";
import { CARD_BY_ID } from "../data/cards";
import { COLOR, FONT_BODY, FONT_NUM, FONT_TITLE, TEXT_COLOR } from "./theme";

const MULLIGAN_DEPTH = 8500;

const RARITY_EDGE: Record<string, number> = {
  I: 0xf2e3b3,
  L: 0xe8c870,
  R: 0x3da9fc,
  S: 0x8b97a6,
};

export interface MulliganOverlayCallbacks {
  onToggleCard(handIndex: number): void;
  onConfirm(): void;
}

export interface MulliganDebugInfo {
  readonly active: boolean;
  readonly cards: Array<{ index: number; cardId: string; x: number; y: number; selected: boolean }>;
  readonly confirmButton: { x: number; y: number } | null;
}

export class MulliganOverlay {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: MulliganOverlayCallbacks;
  private readonly container: Phaser.GameObjects.Container;
  private readonly masks: Phaser.GameObjects.Graphics[] = [];
  private isVisible = false;
  private hand: readonly HandCard[] = [];
  private selectedIndices: ReadonlySet<number> = new Set();
  private hoveredIndex: number | null = null;
  private cardPositions: Array<{ index: number; cardId: string; x: number; y: number; selected: boolean }> = [];
  private confirmButtonPos: { x: number; y: number } | null = null;

  constructor(scene: Phaser.Scene, callbacks: MulliganOverlayCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.container = scene.add.container(0, 0).setDepth(MULLIGAN_DEPTH).setVisible(false);
  }

  getIsVisible(): boolean {
    return this.isVisible;
  }

  getDebugInfo(): MulliganDebugInfo {
    return {
      active: this.isVisible,
      cards: this.cardPositions,
      confirmButton: this.confirmButtonPos,
    };
  }

  show(hand: readonly HandCard[], selectedIndices: ReadonlySet<number>): void {
    this.hand = hand;
    this.selectedIndices = new Set(selectedIndices);
    this.isVisible = true;
    this.container.setVisible(true);
    this.rebuild();
  }

  hide(): void {
    if (!this.isVisible) {
      return;
    }
    this.isVisible = false;
    this.hoveredIndex = null;
    this.cardPositions = [];
    this.confirmButtonPos = null;
    this.container.setVisible(false);
    this.clearObjects();
  }

  resize(): void {
    if (this.isVisible) {
      this.rebuild();
    }
  }

  destroy(): void {
    this.isVisible = false;
    this.clearObjects();
    this.container.destroy(true);
  }

  private clearObjects(): void {
    this.masks.splice(0).forEach((mask) => mask.destroy());
    this.container.removeAll(true);
  }

  private rebuild(): void {
    this.clearObjects();
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;
    const count = Math.max(1, this.hand.length);

    const scrim = this.scene.add
      .rectangle(0, 0, width, height, 0x05070c, 0.86)
      .setOrigin(0, 0)
      .setInteractive();

    const compact = height < 460;
    const titleY = compact ? 26 : Math.max(44, height * 0.1);
    const title = this.scene.add
      .text(width / 2, titleY, "初手マリガン", {
        fontFamily: FONT_TITLE,
        fontSize: compact ? "22px" : "30px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const subtitle = this.scene.add
      .text(width / 2, titleY + (compact ? 24 : 32), "入れ替えるカードをタップして選択（1回のみ）", {
        fontFamily: FONT_BODY,
        fontSize: compact ? "12px" : "15px",
        color: TEXT_COLOR.muted,
      })
      .setOrigin(0.5);

    const gap = Math.max(8, Math.min(18, Math.floor(width * 0.015)));
    const maxRowW = width - 40;
    const maxCardH = Math.floor(height * (compact ? 0.48 : 0.46));
    const maxCardWByWidth = Math.floor((maxRowW - gap * (count - 1)) / count);
    const maxCardWByHeight = Math.floor(maxCardH / 1.48);
    const cardW = Math.max(58, Math.min(196, maxCardWByWidth, maxCardWByHeight));
    const cardH = Math.floor(cardW * 1.48);

    const totalRowW = cardW * count + gap * (count - 1);
    const startX = (width - totalRowW) / 2 + cardW / 2;
    const rowY = height * (compact ? 0.5 : 0.48);

    const infoY = rowY + cardH / 2 + (compact ? 18 : 26);
    const infoText = this.scene.add
      .text(width / 2, infoY, this.describeCard(this.hoveredIndex ?? 0), {
        fontFamily: FONT_BODY,
        fontSize: compact ? "12px" : "14px",
        color: TEXT_COLOR.ink,
        align: "center",
        wordWrap: { width: Math.min(820, width - 32) },
      })
      .setOrigin(0.5);

    this.container.add([scrim, title, subtitle, infoText]);
    this.cardPositions = [];

    this.hand.forEach((handCard, index) => {
      const def = handCard.definition;
      const catalog = CARD_BY_ID[def.cardId];
      const selected = this.selectedIndices.has(index);
      const cx = startX + index * (cardW + gap);
      const cy = rowY + (selected ? -12 : 0);

      this.cardPositions.push({
        index,
        cardId: def.cardId,
        x: cx,
        y: cy,
        selected,
      });

      const cardContainer = this.scene.add.container(cx, cy);
      const edgeColor = selected
        ? COLOR.hq
        : (RARITY_EDGE[catalog?.rarity ?? "S"] ?? COLOR.accent);

      const bg = this.scene.add
        .rectangle(0, 0, cardW, cardH, COLOR.panel)
        .setStrokeStyle(selected ? 3.5 : 2, edgeColor)
        .setInteractive({ useHandCursor: true });

      const items: Phaser.GameObjects.GameObject[] = [bg];

      if (this.scene.textures.exists(def.cardId)) {
        const artW = cardW * 0.88;
        const artH = cardH * 0.62;
        const artY = -cardH * 0.07;
        const art = this.scene.add.image(0, artY, def.cardId);
        art.setScale(Math.min(artW / art.width, artH / art.height));
        const mask = this.scene.add.graphics().setVisible(false);
        mask.fillStyle(0xffffff, 1);
        mask.fillRect(cx - artW / 2, cy + artY - artH / 2, artW, artH);
        art.setMask(mask.createGeometryMask());
        this.masks.push(mask);
        items.push(art);
      }

      const topBand = this.scene.add.rectangle(0, -cardH / 2 + cardH * 0.1, cardW - 4, cardH * 0.18, 0x090c12, 0.9);
      const bottomBand = this.scene.add.rectangle(0, cardH / 2 - cardH * 0.12, cardW - 4, cardH * 0.22, 0x090c12, 0.92);
      const costRadius = Math.max(10, Math.round(cardW * 0.1));
      const costCircle = this.scene.add
        .circle(-cardW / 2 + costRadius + 6, -cardH / 2 + costRadius + 6, costRadius, COLOR.accent)
        .setStrokeStyle(1.5, 0xffffff);
      const costText = this.scene.add
        .text(-cardW / 2 + costRadius + 6, -cardH / 2 + costRadius + 6, `${def.manaCost}`, {
          fontFamily: FONT_NUM,
          fontSize: `${Math.max(11, Math.round(cardW * 0.12))}px`,
          color: "#ffffff",
          fontStyle: "bold",
        })
        .setOrigin(0.5);

      const titleText = this.scene.add
        .text(costRadius + 6, -cardH / 2 + cardH * 0.1, def.displayName, {
          fontFamily: FONT_TITLE,
          fontSize: `${Math.max(10, Math.round(cardW * 0.1))}px`,
          color: TEXT_COLOR.ink,
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      this.fitText(titleText, cardW - costRadius * 2 - 18, Math.max(8, Math.round(cardW * 0.065)));

      const pieceLabel = catalog?.piece ? `${catalog.piece} ・ ` : "";
      const statText = this.scene.add
        .text(0, cardH / 2 - cardH * 0.12, `${pieceLabel}${def.attack} / ${def.life}`, {
          fontFamily: FONT_BODY,
          fontSize: `${Math.max(9, Math.round(cardW * 0.09))}px`,
          color: TEXT_COLOR.health,
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      this.fitText(statText, cardW - 14, 8);

      items.push(topBand, bottomBand, costCircle, costText, titleText, statText);

      if (selected) {
        const banner = this.scene.add
          .rectangle(0, 0, cardW * 0.78, Math.max(24, cardH * 0.16), COLOR.hq, 0.94)
          .setStrokeStyle(2, COLOR.bgDeep);
        const bannerText = this.scene.add
          .text(0, 0, "入替", {
            fontFamily: FONT_BODY,
            fontSize: `${Math.max(13, Math.round(cardW * 0.14))}px`,
            color: "#0b0e14",
            fontStyle: "bold",
          })
          .setOrigin(0.5);
        items.push(banner, bannerText);
      }

      cardContainer.add(items);

      bg.on("pointerover", () => {
        this.hoveredIndex = index;
        infoText.setText(this.describeCard(index));
        if (!selected) {
          cardContainer.setY(rowY - 8);
          bg.setStrokeStyle(3, COLOR.accent);
        }
      });
      bg.on("pointerout", () => {
        if (!selected) {
          cardContainer.setY(rowY);
          bg.setStrokeStyle(2, edgeColor);
        }
      });
      bg.on("pointerup", () => {
        this.callbacks.onToggleCard(index);
      });

      this.container.add(cardContainer);
    });

    const selectedCount = this.selectedIndices.size;
    const btnY = Math.min(height - (compact ? 26 : 42), infoY + (compact ? 32 : 46));
    const btnW = Math.min(260, width - 48);
    const btnH = compact ? 36 : 44;
    const btnLabelText = selectedCount === 0 ? "このまま開始" : `${selectedCount}枚入れ替えて開始`;

    const confirmBtn = this.scene.add
      .rectangle(width / 2, btnY, btnW, btnH, selectedCount > 0 ? COLOR.hq : COLOR.accent)
      .setStrokeStyle(2, COLOR.ink)
      .setInteractive({ useHandCursor: true });
    const confirmLabel = this.scene.add
      .text(width / 2, btnY, btnLabelText, {
        fontFamily: FONT_BODY,
        fontSize: compact ? "14px" : "17px",
        color: selectedCount > 0 ? "#0b0e14" : TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    confirmBtn.on("pointerup", () => this.callbacks.onConfirm());

    this.confirmButtonPos = { x: width / 2, y: btnY };
    this.container.add([confirmBtn, confirmLabel]);
  }

  private fitText(text: Phaser.GameObjects.Text, maxWidth: number, minSize: number): void {
    const start = parseInt(String(text.style.fontSize), 10) || 12;
    for (let size = start; size >= minSize; size -= 1) {
      text.setFontSize(size);
      if (text.width <= maxWidth) {
        return;
      }
    }
  }

  private describeCard(index: number): string {
    const handCard = this.hand[index];
    if (!handCard) {
      return "";
    }
    const def = handCard.definition;
    const catalog = CARD_BY_ID[def.cardId];
    if (!catalog) {
      return `${def.displayName} (${def.manaCost}) ATK ${def.attack} / HP ${def.life}`;
    }
    const moveInfo = catalog.movement ?? "";
    return `${catalog.name} [Cost ${catalog.cost} / ${catalog.attack}/${catalog.health}] ${moveInfo}`;
  }
}
