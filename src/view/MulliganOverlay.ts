// Dedicated full-screen Turn-1 Mulligan overlay showing all opening hand cards
// large, upright, and side-by-side in unified 5:7 Guild Archive card frames.

import Phaser from "phaser";
import { HandCard } from "../core/state";
import { CARD_BY_ID } from "../data/cards";
import { ensureRoundedRectArtTexture } from "./portraitTexture";
import { COLOR, FONT_NUM, FONT_TITLE, FONT_UI, RARITY_COLOR, TEXT_COLOR, UI_SURFACE } from "./theme";
import { drawGlassPanel, StyledButton } from "./uiPrimitives";

const MULLIGAN_DEPTH = 8500;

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
  private confirmStyledBtn?: StyledButton;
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
    this.confirmStyledBtn?.destroy();
    this.confirmStyledBtn = undefined;
    this.container.removeAll(true);
  }

  private rebuild(): void {
    this.clearObjects();
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;
    const count = Math.max(1, this.hand.length);

    const scrim = this.scene.add
      .rectangle(0, 0, width, height, 0x05070c, 0.88)
      .setOrigin(0, 0)
      .setInteractive();

    const compact = height < 460;
    const titleY = compact ? 26 : Math.max(44, height * 0.09);
    const title = this.scene.add
      .text(width / 2, titleY, "初手マリガン", {
        fontFamily: FONT_TITLE,
        fontSize: compact ? "22px" : "30px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const subtitle = this.scene.add
      .text(width / 2, titleY + (compact ? 22 : 30), "入れ替えるカードをタップして選択（1回のみ）", {
        fontFamily: FONT_UI,
        fontSize: compact ? "12px" : "14px",
        color: TEXT_COLOR.muted,
      })
      .setOrigin(0.5);

    const gap = Math.max(8, Math.min(20, Math.floor(width * 0.016)));
    const maxRowW = width - 44;
    const maxCardH = Math.floor(height * (compact ? 0.45 : 0.44));
    const maxCardWByWidth = Math.floor((maxRowW - gap * (count - 1)) / count);
    const maxCardWByHeight = Math.floor(maxCardH / 1.44);
    const cardW = Math.max(62, Math.min(188, maxCardWByWidth, maxCardWByHeight));
    const cardH = Math.floor(cardW * 1.44);

    const totalRowW = cardW * count + gap * (count - 1);
    const startX = (width - totalRowW) / 2 + cardW / 2;
    const rowY = height * (compact ? 0.47 : 0.45);

    // Styled Glass Info Panel for hovered card
    const infoW = Math.min(780, width - 36);
    const infoH = compact ? 34 : 44;
    const infoY = rowY + cardH / 2 + (compact ? 22 : 28);
    const infoPanelGfx = this.scene.add.graphics();
    drawGlassPanel(infoPanelGfx, width / 2 - infoW / 2, infoY - infoH / 2, infoW, infoH, {
      radius: 9,
      fill: UI_SURFACE.glassMid,
      fillAlpha: 0.9,
      border: UI_SURFACE.borderSoft,
      borderAlpha: 0.78,
    });

    const infoText = this.scene.add
      .text(width / 2, infoY, this.describeCard(this.hoveredIndex ?? 0), {
        fontFamily: FONT_UI,
        fontSize: compact ? "11.5px" : "13.5px",
        color: TEXT_COLOR.ink,
        align: "center",
        wordWrap: { width: infoW - 24 },
      })
      .setOrigin(0.5);

    this.container.add([scrim, title, subtitle, infoPanelGfx, infoText]);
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
      const rarityColor = RARITY_COLOR[catalog?.rarity ?? "S"] ?? COLOR.accent;
      const edgeColor = selected ? COLOR.hq : rarityColor;

      const frameGfx = this.scene.add.graphics();
      const redrawCardFrame = (hovered: boolean): void => {
        frameGfx.clear();
        if (selected || hovered) {
          frameGfx.fillStyle(selected ? COLOR.hq : COLOR.accent, 0.16);
          frameGfx.fillRoundedRect(-cardW / 2 - 4, -cardH / 2 - 4, cardW + 8, cardH + 8, 12);
        }
        drawGlassPanel(frameGfx, -cardW / 2, -cardH / 2, cardW, cardH, {
          radius: 10,
          fill: UI_SURFACE.glassDark,
          fillAlpha: 0.97,
          border: hovered ? COLOR.accent : edgeColor,
          borderWidth: selected || hovered ? 2.8 : 1.8,
          corners: selected,
          cornerColor: COLOR.hq,
          cornerLength: 7,
        });
      };
      redrawCardFrame(false);

      const hitZone = this.scene.add
        .rectangle(0, 0, cardW, cardH, 0x000000, 0.001)
        .setInteractive({ useHandCursor: true });

      const items: Phaser.GameObjects.GameObject[] = [frameGfx];

      // Full-bleed cover Art Window (~54% card height, zero black sidebars)
      const padX = Math.max(6, Math.round(cardW * 0.055));
      const padTop = Math.max(6, Math.round(cardW * 0.055));
      const artW = cardW - padX * 2;
      const artH = Math.round(cardH * 0.54);
      const artY = -cardH / 2 + padTop + artH / 2;

      const artFrame = this.scene.add.graphics();
      artFrame.fillStyle(0x080b10, 1);
      artFrame.fillRoundedRect(-artW / 2, artY - artH / 2, artW, artH, 7);
      artFrame.lineStyle(1, UI_SURFACE.borderSoft, 0.72);
      artFrame.strokeRoundedRect(-artW / 2, artY - artH / 2, artW, artH, 7);
      items.push(artFrame);

      const artTexKey = ensureRoundedRectArtTexture(this.scene, def.cardId, 200, 160, 8, 0.34);
      if (artTexKey) {
        const art = this.scene.add.image(0, artY, artTexKey);
        art.setDisplaySize(artW - 2, artH - 2);
        items.push(art);
      }

      // Name plate below art window
      const nameY = artY + artH / 2 + Math.max(12, Math.round(cardH * 0.095));
      const namePlateH = Math.max(18, Math.round(cardH * 0.14));
      const namePlate = this.scene.add.graphics();
      namePlate.fillStyle(0x161f2f, 0.94);
      namePlate.fillRoundedRect(-artW / 2, nameY - namePlateH / 2, artW, namePlateH, 5);
      namePlate.lineStyle(1, UI_SURFACE.borderGold, 0.25);
      namePlate.strokeRoundedRect(-artW / 2, nameY - namePlateH / 2, artW, namePlateH, 5);
      items.push(namePlate);

      const titleText = this.scene.add
        .text(0, nameY, def.displayName, {
          fontFamily: FONT_TITLE,
          fontSize: `${Math.max(10, Math.round(cardW * 0.105))}px`,
          color: "#f7efe0",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      this.fitText(titleText, artW - 8, 8);
      items.push(titleText);

      // Piece subtitle below name
      const pieceLabel = catalog?.piece ?? "";
      if (pieceLabel) {
        const pieceText = this.scene.add
          .text(0, nameY + namePlateH / 2 + Math.max(7, Math.round(cardH * 0.045)), pieceLabel, {
            fontFamily: FONT_UI,
            fontSize: `${Math.max(8, Math.round(cardW * 0.072))}px`,
            color: TEXT_COLOR.muted,
          })
          .setOrigin(0.5);
        this.fitText(pieceText, artW - 6, 7);
        items.push(pieceText);
      }

      // Top-left Circular Mana Cost Gem
      const costRadius = Math.max(10, Math.round(cardW * 0.105));
      const costX = -cardW / 2 + costRadius + 4;
      const costY = -cardH / 2 + costRadius + 4;
      const gemGfx = this.scene.add.graphics();
      gemGfx.fillStyle(0x030508, 0.65);
      gemGfx.fillCircle(costX + 1, costY + 1.5, costRadius);
      gemGfx.fillStyle(UI_SURFACE.manaFill, 1);
      gemGfx.fillCircle(costX, costY, costRadius);
      gemGfx.lineStyle(1.5, 0xe4f5ff, 0.95);
      gemGfx.strokeCircle(costX, costY, costRadius);
      const costText = this.scene.add
        .text(costX, costY, `${def.manaCost}`, {
          fontFamily: FONT_NUM,
          fontSize: `${Math.max(11, Math.round(cardW * 0.12))}px`,
          color: "#ffffff",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      items.push(gemGfx, costText);

      // Bottom ATK (crimson) & HP (emerald) stat pills
      const pillW = Math.max(24, Math.round(cardW * 0.34));
      const pillH = Math.max(17, Math.round(cardH * 0.13));
      const pillY = cardH / 2 - pillH / 2 - 6;
      const atkX = -cardW / 2 + pillW / 2 + 7;
      const hpX = cardW / 2 - pillW / 2 - 7;
      const pillGfx = this.scene.add.graphics();
      pillGfx.fillStyle(UI_SURFACE.atkFill, 0.96);
      pillGfx.fillRoundedRect(atkX - pillW / 2, pillY - pillH / 2, pillW, pillH, 5);
      pillGfx.lineStyle(1, 0xf2e3b3, 0.7);
      pillGfx.strokeRoundedRect(atkX - pillW / 2, pillY - pillH / 2, pillW, pillH, 5);

      pillGfx.fillStyle(UI_SURFACE.hpFill, 0.96);
      pillGfx.fillRoundedRect(hpX - pillW / 2, pillY - pillH / 2, pillW, pillH, 5);
      pillGfx.lineStyle(1, 0xf2e3b3, 0.7);
      pillGfx.strokeRoundedRect(hpX - pillW / 2, pillY - pillH / 2, pillW, pillH, 5);

      const statFont = `${Math.max(10, Math.round(cardW * 0.115))}px`;
      const atkText = this.scene.add
        .text(atkX, pillY, `${def.attack}`, {
          fontFamily: FONT_NUM,
          fontSize: statFont,
          color: "#ffffff",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      const hpText = this.scene.add
        .text(hpX, pillY, `${def.life}`, {
          fontFamily: FONT_NUM,
          fontSize: statFont,
          color: "#e8fff0",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      items.push(pillGfx, atkText, hpText);

      // Selected badge anchored neatly along bottom of the art window (never hides faces)
      if (selected) {
        const badgeW = Math.min(artW - 10, Math.max(66, cardW * 0.62));
        const badgeH = Math.max(20, Math.round(cardH * 0.11));
        const badgeY = artY + artH / 2 - badgeH / 2 - 6;
        const badgeGfx = this.scene.add.graphics();
        badgeGfx.fillStyle(COLOR.hq, 0.96);
        badgeGfx.fillRoundedRect(-badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, badgeH / 2);
        badgeGfx.lineStyle(1.5, 0x0b0e14, 0.85);
        badgeGfx.strokeRoundedRect(-badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, badgeH / 2);
        const badgeLabel = this.scene.add
          .text(0, badgeY, "入替対象", {
            fontFamily: FONT_UI,
            fontSize: `${Math.max(10, Math.round(cardW * 0.095))}px`,
            color: "#0b0e14",
            fontStyle: "bold",
          })
          .setOrigin(0.5);
        items.push(badgeGfx, badgeLabel);
      }

      items.push(hitZone);
      cardContainer.add(items);

      hitZone.on("pointerover", () => {
        this.hoveredIndex = index;
        infoText.setText(this.describeCard(index));
        if (!selected) {
          cardContainer.setY(rowY - 8);
          redrawCardFrame(true);
        }
      });
      hitZone.on("pointerout", () => {
        if (!selected) {
          cardContainer.setY(rowY);
          redrawCardFrame(false);
        }
      });
      hitZone.on("pointerup", () => {
        this.callbacks.onToggleCard(index);
      });

      this.container.add(cardContainer);
    });

    const selectedCount = this.selectedIndices.size;
    const btnY = Math.min(height - (compact ? 26 : 42), infoY + (compact ? 38 : 54));
    const btnW = Math.min(276, width - 48);
    const btnH = compact ? 36 : 44;
    const btnLabelText = selectedCount === 0 ? "このまま開始" : `${selectedCount}枚入れ替えて開始`;

    this.confirmStyledBtn = new StyledButton(this.scene, width / 2, btnY, {
      width: btnW,
      height: btnH,
      label: btnLabelText,
      variant: selectedCount > 0 ? "gold" : "primary",
      fontSize: compact ? "13px" : "16px",
      radius: 10,
      onClick: () => this.callbacks.onConfirm(),
    });

    this.confirmButtonPos = { x: width / 2, y: btnY };
    this.container.add(this.confirmStyledBtn.container);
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
      return `${def.displayName} (Cost ${def.manaCost}) ATK ${def.attack} / HP ${def.life}`;
    }
    const moveInfo = catalog.movement ?? "";
    const atkInfo = catalog.attackRange ? ` / 攻撃: ${catalog.attackRange}` : "";
    return `${catalog.name} [Cost ${catalog.cost} ・ ${catalog.attack}/${catalog.health}]  ${moveInfo}${atkInfo}`;
  }
}
