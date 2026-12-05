// Readable Card Hover Inspector (upper-right rail, clear of buttons) and
// 2-Column Tap Modal Zoom (full 2:3 showcase left, crisp rules & stats right).
// Never stretches cards into tall 2.25 strips.

import Phaser from "phaser";
import { ANIM_TIMING } from "../config/battleTuning";
import { CardDefinition } from "../core/state";
import { CARD_BY_ID, type CardDef } from "../data/cards";
import { wrapJa } from "./jaWrap";
import { computeBattleLayout } from "./layout";
import { ensureRoundedRectArtTexture } from "./portraitTexture";
import { COLOR, FONT_BODY, FONT_NUM, FONT_TITLE, FONT_UI, RARITY_COLOR, TEXT_COLOR, UI_SURFACE } from "./theme";
import { drawGlassPanel } from "./uiPrimitives";

const OVERLAY_DEPTH = 10000;
const HOVER_PREVIEW_DEPTH = 9000;
const CLOSE_BLEED_GUARD_MS = 80;

const TYPE_NAME: Record<string, string> = {
  genju: "幻獣",
  spell: "魔術",
  equip: "装備",
};

interface DisplayCard {
  name: string;
  cost: number;
  type: string;
  rarity: string;
  attack?: number;
  health?: number;
  piece?: string;
  movement?: string;
  attackRange?: string;
  rulesText: string;
  flavorText?: string;
}

export class CardZoomOverlay {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;
  private readonly hoverContainer: Phaser.GameObjects.Container;
  private readonly onVisibilityChange?: () => void;
  private isOpen = false;
  private hoverCardId: string | null = null;
  private openedAt = 0;
  private closedAt = 0;

  constructor(scene: Phaser.Scene, onVisibilityChange?: () => void) {
    this.scene = scene;
    this.onVisibilityChange = onVisibilityChange;
    this.container = scene.add.container(0, 0).setDepth(OVERLAY_DEPTH).setVisible(false);

    this.scrim = scene.add
      .rectangle(0, 0, 0, 0, 0x03050a, 0.74)
      .setOrigin(0)
      .setInteractive()
      .on("pointerup", this.handleClosePointerUp, this);
    this.card = scene.add.container(0, 0);
    this.card.setSize(0, 0);

    this.container.add([this.scrim, this.card]);
    this.scene.input.on("pointerup", this.handleClosePointerUp, this);

    // Non-interactive floating hover inspector in upper-right rail.
    this.hoverContainer = scene.add
      .container(0, 0)
      .setDepth(HOVER_PREVIEW_DEPTH)
      .setVisible(false);
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  getIsHoverPreviewOpen(): boolean {
    return this.hoverContainer.visible;
  }

  /** True while modal zoom is open or during the brief post-close guard window. */
  isBlockingInput(): boolean {
    return this.isOpen || performance.now() - this.closedAt < CLOSE_BLEED_GUARD_MS;
  }

  private handleClosePointerUp(): void {
    if (!this.isOpen) {
      return;
    }
    if (performance.now() - this.openedAt < CLOSE_BLEED_GUARD_MS) {
      return;
    }
    this.close();
  }

  show(definition: CardDefinition): void {
    this.hideHoverPreview();
    this.layoutModal(definition);
    this.container.setVisible(true);
    this.isOpen = true;
    this.openedAt = performance.now();
    this.card.setScale(0.92);
    this.scene.tweens.add({
      targets: this.card,
      scale: 1,
      duration: ANIM_TIMING.zoomMs,
      ease: "Cubic.easeOut",
    });
    this.onVisibilityChange?.();
  }

  close(): void {
    if (!this.isOpen) {
      return;
    }
    this.isOpen = false;
    this.closedAt = performance.now();
    this.container.setVisible(false);
    this.onVisibilityChange?.();
  }

  showHoverPreview(definition: CardDefinition): void {
    if (this.isOpen) {
      return;
    }
    if (this.hoverContainer.visible && this.hoverCardId === definition.cardId) {
      return;
    }
    this.hoverCardId = definition.cardId;
    const screenWidth = this.scene.scale.width;
    const screenHeight = this.scene.scale.height;
    const zone = computeBattleLayout(screenWidth, screenHeight);
    const compact = screenHeight < 480;

    // Anchor cleanly above right-hand action buttons (never overlapping End Turn / Attack HQ)
    const topY = zone.topBar.height + 10;
    const maxBottom = zone.isLandscape
      ? zone.rightCol.y + zone.rightCol.height - 106
      : zone.rightCol.y - 8;
    const maxAvailH = Math.max(210, maxBottom - topY);

    const width = compact
      ? Math.min(242, Math.max(198, Math.round(screenWidth * 0.27)))
      : Math.min(304, Math.max(256, zone.rightCol.width + 36));

    const padding = compact ? 10 : 13;
    const innerW = width - padding * 2;
    const artH = Math.round(innerW * (compact ? 0.44 : 0.56));
    const desiredH = compact ? Math.min(maxAvailH, 270) : Math.min(maxAvailH, 396);
    const height = Math.max(210, desiredH);

    const panelX = screenWidth - width / 2 - 14;
    const panelY = topY + height / 2;

    this.hoverContainer.removeAll(true);
    this.hoverContainer.setPosition(panelX, panelY);

    const nodes = this.buildHoverInspector(definition, width, height, padding, artH, compact);
    this.hoverContainer.add(nodes);
    this.hoverContainer.setVisible(true);
    this.onVisibilityChange?.();
  }

  hideHoverPreview(): void {
    if (!this.hoverContainer.visible) {
      return;
    }
    this.hoverCardId = null;
    this.hoverContainer.setVisible(false);
    this.hoverContainer.removeAll(true);
    this.onVisibilityChange?.();
  }

  destroy(): void {
    this.scene.input.off("pointerup", this.handleClosePointerUp, this);
    this.scrim.off("pointerup", this.handleClosePointerUp, this);
    this.card.removeAll(true);
    this.hoverContainer.removeAll(true);
    this.container.destroy(true);
    this.hoverContainer.destroy(true);
  }

  private buildHoverInspector(
    definition: CardDefinition,
    width: number,
    height: number,
    pad: number,
    artH: number,
    compact: boolean,
  ): Phaser.GameObjects.GameObject[] {
    const display = this.displayCard(definition);
    const edgeColor = RARITY_COLOR[display.rarity] ?? COLOR.accent;
    const left = -width / 2;
    const top = -height / 2;
    const innerW = width - pad * 2;
    const innerLeft = left + pad;

    const panelBg = this.scene.add.graphics();
    drawGlassPanel(panelBg, left, top, width, height, {
      radius: 12,
      fill: UI_SURFACE.glassDark,
      fillAlpha: 0.94,
      border: edgeColor,
      borderAlpha: 0.92,
      borderWidth: 2,
      corners: true,
      cornerColor: edgeColor,
      cornerLength: 9,
    });

    const items: Phaser.GameObjects.GameObject[] = [panelBg];
    let y = top + pad;

    // Header: Cost Gem + Card Title + Type/Piece/Rarity subtitle
    const gemR = compact ? 13 : 16;
    const gemX = innerLeft + gemR;
    const gemY = y + gemR + 1;
    const headerGfx = this.scene.add.graphics();
    headerGfx.fillStyle(UI_SURFACE.manaFill, 1);
    headerGfx.fillCircle(gemX, gemY, gemR);
    headerGfx.lineStyle(1.5, 0xe4f5ff, 0.95);
    headerGfx.strokeCircle(gemX, gemY, gemR);
    items.push(headerGfx);

    const costText = this.scene.add
      .text(gemX, gemY, `${display.cost}`, {
        fontFamily: FONT_NUM,
        fontSize: `${compact ? 14 : 17}px`,
        color: "#ffffff",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    items.push(costText);

    const titleX = gemX + gemR + 10;
    const maxTitleW = innerLeft + innerW - titleX;
    const titleSize = compact ? 15 : 18;
    const titleText = this.scene.add
      .text(titleX, y + 1, display.name, {
        fontFamily: FONT_TITLE,
        fontSize: `${titleSize}px`,
        color: "#f7efe0",
        fontStyle: "bold",
      })
      .setOrigin(0, 0);
    this.fitTextToWidth(titleText, maxTitleW, titleSize, 12);

    const subtitleText = this.scene.add
      .text(titleX, y + (compact ? 19 : 22), this.typeLine(display), {
        fontFamily: FONT_UI,
        fontSize: `${compact ? 10 : 11}px`,
        color: TEXT_COLOR.muted,
      })
      .setOrigin(0, 0);
    items.push(titleText, subtitleText);

    y += Math.max(gemR * 2 + 6, compact ? 34 : 40);

    // 16:10 Rounded Cover Art Window
    const artGfx = this.scene.add.graphics();
    artGfx.fillStyle(0x080b11, 1);
    artGfx.fillRoundedRect(innerLeft, y, innerW, artH, 8);
    artGfx.lineStyle(1.2, UI_SURFACE.borderSoft, 0.85);
    artGfx.strokeRoundedRect(innerLeft, y, innerW, artH, 8);
    items.push(artGfx);

    const artTexKey = ensureRoundedRectArtTexture(
      this.scene,
      definition.cardId,
      Math.max(180, innerW),
      Math.max(96, artH),
      8,
      0.32,
    );
    if (artTexKey) {
      const art = this.scene.add.image(innerLeft + innerW / 2, y + artH / 2, artTexKey);
      art.setDisplaySize(innerW - 2, artH - 2);
      items.push(art);
    }

    y += artH + (compact ? 6 : 9);

    // Stat Badges Row (for Genju: crimson ATK & emerald HP pills + rarity pill)
    const statRowH = compact ? 22 : 24;
    if (display.type === "genju") {
      const badgeW = compact ? 66 : 78;
      const pillGfx = this.scene.add.graphics();
      pillGfx.fillStyle(UI_SURFACE.atkFill, 0.96);
      pillGfx.fillRoundedRect(innerLeft, y, badgeW, statRowH, 6);
      pillGfx.lineStyle(1, 0xf2e3b3, 0.68);
      pillGfx.strokeRoundedRect(innerLeft, y, badgeW, statRowH, 6);

      const hpX = innerLeft + badgeW + 8;
      pillGfx.fillStyle(UI_SURFACE.hpFill, 0.96);
      pillGfx.fillRoundedRect(hpX, y, badgeW, statRowH, 6);
      pillGfx.lineStyle(1, 0xf2e3b3, 0.68);
      pillGfx.strokeRoundedRect(hpX, y, badgeW, statRowH, 6);
      items.push(pillGfx);

      const atkLabel = this.scene.add
        .text(innerLeft + badgeW / 2, y + statRowH / 2, `ATK ${display.attack ?? 0}`, {
          fontFamily: FONT_UI,
          fontSize: `${compact ? 11 : 12}px`,
          color: "#ffffff",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      const hpLabel = this.scene.add
        .text(hpX + badgeW / 2, y + statRowH / 2, `HP ${display.health ?? 0}`, {
          fontFamily: FONT_UI,
          fontSize: `${compact ? 11 : 12}px`,
          color: "#e8fff0",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      items.push(atkLabel, hpLabel);
      y += statRowH + (compact ? 6 : 9);
    }

    // Readable Rules Box filling remaining height cleanly
    const boxBottom = top + height - pad;
    const rulesH = Math.max(54, boxBottom - y);
    const rulesGfx = this.scene.add.graphics();
    rulesGfx.fillStyle(0x131a27, 0.92);
    rulesGfx.fillRoundedRect(innerLeft, y, innerW, rulesH, 8);
    rulesGfx.lineStyle(1, UI_SURFACE.borderSoft, 0.72);
    rulesGfx.strokeRoundedRect(innerLeft, y, innerW, rulesH, 8);
    items.push(rulesGfx);

    const boxPad = compact ? 7 : 10;
    const summaryText = this.buildReadableSummary(display, compact);
    const initFontSize = compact ? 11.5 : 13.5;
    const rulesLabel = this.scene.add
      .text(innerLeft + boxPad, y + boxPad, "", {
        fontFamily: FONT_UI,
        fontSize: `${initFontSize}px`,
        color: TEXT_COLOR.ink,
        lineSpacing: compact ? 3 : 5,
      })
      .setOrigin(0, 0);
    this.fitJaTextToBox(
      rulesLabel,
      summaryText,
      innerW - boxPad * 2,
      rulesH - boxPad * 2,
      initFontSize,
      10,
    );
    items.push(rulesLabel);

    return items;
  }

  private layoutModal(definition: CardDefinition): void {
    const screenWidth = this.scene.scale.width;
    const screenHeight = this.scene.scale.height;
    this.scrim.setSize(screenWidth, screenHeight);
    if (this.scrim.input?.hitArea instanceof Phaser.Geom.Rectangle) {
      this.scrim.input.hitArea.setSize(screenWidth, screenHeight);
    }

    this.card.removeAll(true);
    const cardX = screenWidth / 2;
    const cardY = screenHeight / 2;
    this.card.setPosition(cardX, cardY);

    const nodes = this.buildTwoColumnModal(definition, screenWidth, screenHeight);
    this.card.add(nodes);
  }

  private buildTwoColumnModal(
    definition: CardDefinition,
    screenWidth: number,
    screenHeight: number,
  ): Phaser.GameObjects.GameObject[] {
    const display = this.displayCard(definition);
    const edgeColor = RARITY_COLOR[display.rarity] ?? COLOR.accent;
    const compact = screenHeight < 480;

    const panelW = Math.min(730, screenWidth - 28);
    const panelH = Math.min(460, screenHeight - 28);
    const left = -panelW / 2;
    const top = -panelH / 2;
    const pad = compact ? 14 : 20;

    const frame = this.scene.add.graphics();
    drawGlassPanel(frame, left, top, panelW, panelH, {
      radius: 14,
      fill: 0x0d131f,
      fillAlpha: 0.97,
      border: edgeColor,
      borderAlpha: 0.95,
      borderWidth: 2,
      corners: true,
      cornerColor: edgeColor,
      cornerLength: 12,
    });
    frame.setInteractive(
      new Phaser.Geom.Rectangle(left, top, panelW, panelH),
      Phaser.Geom.Rectangle.Contains,
    );
    frame.on("pointerup", this.handleClosePointerUp, this);

    const items: Phaser.GameObjects.GameObject[] = [frame];

    // Left Column: full 2:3 art showcase (contain inside exact 2:3 frame — zero stretch/crop)
    const maxArtH = panelH - pad * 2;
    const maxArtW = Math.floor((panelW - pad * 3) * 0.42);
    let artH = maxArtH;
    let artW = Math.floor(artH * (2 / 3));
    if (artW > maxArtW) {
      artW = maxArtW;
      artH = Math.floor(artW * 1.5);
    }
    const artX = left + pad;
    const artY = -artH / 2;

    const artFrameGfx = this.scene.add.graphics();
    artFrameGfx.fillStyle(0x070a10, 1);
    artFrameGfx.fillRoundedRect(artX, artY, artW, artH, 10);
    artFrameGfx.lineStyle(1.5, edgeColor, 0.72);
    artFrameGfx.strokeRoundedRect(artX, artY, artW, artH, 10);
    items.push(artFrameGfx);

    if (this.scene.textures.exists(definition.cardId)) {
      const art = this.scene.add.image(artX + artW / 2, artY + artH / 2, definition.cardId);
      const scale = Math.min((artW - 4) / art.width, (artH - 4) / art.height);
      art.setScale(scale);
      items.push(art);
    }

    // Right Column: Readable Guild Card Details
    const colX = artX + artW + pad;
    const colW = left + panelW - pad - colX;
    let y = top + pad;

    // Close button top-right
    const closeSize = 28;
    const closeX = left + panelW - pad - closeSize / 2;
    const closeY = y + closeSize / 2;
    const closeGfx = this.scene.add.graphics();
    closeGfx.fillStyle(UI_SURFACE.glassMid, 0.95);
    closeGfx.fillRoundedRect(closeX - closeSize / 2, closeY - closeSize / 2, closeSize, closeSize, 7);
    closeGfx.lineStyle(1, UI_SURFACE.borderSoft, 0.9);
    closeGfx.strokeRoundedRect(closeX - closeSize / 2, closeY - closeSize / 2, closeSize, closeSize, 7);
    const closeTxt = this.scene.add
      .text(closeX, closeY, "×", {
        fontFamily: FONT_UI,
        fontSize: "18px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    items.push(closeGfx, closeTxt);

    // Header: Cost Gem + Card Title
    const gemR = compact ? 15 : 18;
    const gemX = colX + gemR;
    const gemY = y + gemR;
    const gemGfx = this.scene.add.graphics();
    gemGfx.fillStyle(UI_SURFACE.manaFill, 1);
    gemGfx.fillCircle(gemX, gemY, gemR);
    gemGfx.lineStyle(1.8, 0xe4f5ff, 0.95);
    gemGfx.strokeCircle(gemX, gemY, gemR);
    const gemTxt = this.scene.add
      .text(gemX, gemY, `${display.cost}`, {
        fontFamily: FONT_NUM,
        fontSize: `${compact ? 16 : 19}px`,
        color: "#ffffff",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    items.push(gemGfx, gemTxt);

    const titleX = gemX + gemR + 12;
    const titleMaxW = closeX - closeSize / 2 - 10 - titleX;
    const titleSize = compact ? 20 : 25;
    const title = this.scene.add
      .text(titleX, y + 1, display.name, {
        fontFamily: FONT_TITLE,
        fontSize: `${titleSize}px`,
        color: "#f7efe0",
        fontStyle: "bold",
      })
      .setOrigin(0, 0);
    this.fitTextToWidth(title, titleMaxW, titleSize, 14);

    const sub = this.scene.add
      .text(titleX, y + (compact ? 23 : 28), this.typeLine(display), {
        fontFamily: FONT_UI,
        fontSize: "12px",
        color: TEXT_COLOR.muted,
      })
      .setOrigin(0, 0);
    items.push(title, sub);

    y += Math.max(gemR * 2 + 10, compact ? 42 : 52);

    // Stat pills
    if (display.type === "genju") {
      const pillH = 26;
      const badgeW = 86;
      const pillGfx = this.scene.add.graphics();
      pillGfx.fillStyle(UI_SURFACE.atkFill, 0.96);
      pillGfx.fillRoundedRect(colX, y, badgeW, pillH, 7);
      pillGfx.lineStyle(1, 0xf2e3b3, 0.72);
      pillGfx.strokeRoundedRect(colX, y, badgeW, pillH, 7);

      pillGfx.fillStyle(UI_SURFACE.hpFill, 0.96);
      pillGfx.fillRoundedRect(colX + badgeW + 10, y, badgeW, pillH, 7);
      pillGfx.lineStyle(1, 0xf2e3b3, 0.72);
      pillGfx.strokeRoundedRect(colX + badgeW + 10, y, badgeW, pillH, 7);
      items.push(pillGfx);

      items.push(
        this.scene.add
          .text(colX + badgeW / 2, y + pillH / 2, `ATK ${display.attack ?? 0}`, {
            fontFamily: FONT_UI,
            fontSize: "13px",
            color: "#ffffff",
            fontStyle: "bold",
          })
          .setOrigin(0.5),
        this.scene.add
          .text(colX + badgeW + 10 + badgeW / 2, y + pillH / 2, `HP ${display.health ?? 0}`, {
            fontFamily: FONT_UI,
            fontSize: "13px",
            color: "#e8fff0",
            fontStyle: "bold",
          })
          .setOrigin(0.5),
      );
      y += pillH + 12;
    }

    // Detailed Rules & Flavor Panel
    const detailsH = Math.max(96, top + panelH - pad - y);
    const detailGfx = this.scene.add.graphics();
    detailGfx.fillStyle(0x131b29, 0.9);
    detailGfx.fillRoundedRect(colX, y, colW, detailsH, 10);
    detailGfx.lineStyle(1, UI_SURFACE.borderSoft, 0.75);
    detailGfx.strokeRoundedRect(colX, y, colW, detailsH, 10);
    items.push(detailGfx);

    const innerPad = compact ? 10 : 14;
    const sections: string[] = [];
    if (display.movement) {
      sections.push(`【移動】${display.movement}`);
    }
    if (display.attackRange) {
      sections.push(`【攻撃】${display.attackRange}`);
    }
    if (display.rulesText) {
      sections.push(`【効果】${display.rulesText}`);
    }
    const bodyText = sections.join("\n");

    const rulesObj = this.scene.add
      .text(colX + innerPad, y + innerPad, "", {
        fontFamily: FONT_UI,
        fontSize: "14px",
        color: TEXT_COLOR.ink,
        lineSpacing: 5,
      })
      .setOrigin(0, 0);
    const maxRulesH = display.flavorText ? detailsH - innerPad * 2 - 42 : detailsH - innerPad * 2;
    this.fitJaTextToBox(rulesObj, bodyText, colW - innerPad * 2, Math.max(48, maxRulesH), 14, 11);
    items.push(rulesObj);

    const remainingH = detailsH - innerPad * 2 - rulesObj.height - 10;
    if (display.flavorText && remainingH >= 24) {
      const flavorObj = this.scene.add
        .text(colX + innerPad, y + innerPad + rulesObj.height + 10, "", {
          fontFamily: FONT_BODY,
          fontSize: "12px",
          color: TEXT_COLOR.muted,
          fontStyle: "italic",
          lineSpacing: 3,
        })
        .setOrigin(0, 0);
      this.fitJaTextToBox(flavorObj, display.flavorText, colW - innerPad * 2, remainingH, 12, 10);
      items.push(flavorObj);
    }

    return items;
  }

  private buildReadableSummary(display: DisplayCard, compact: boolean): string {
    const parts: string[] = [];
    if (display.movement) {
      parts.push(`移動: ${display.movement}`);
    }
    if (!compact && display.attackRange) {
      parts.push(`攻撃: ${display.attackRange}`);
    }
    if (display.rulesText) {
      parts.push(`効果: ${display.rulesText}`);
    }
    return parts.join("\n");
  }

  private displayCard(definition: CardDefinition): DisplayCard {
    const catalog = CARD_BY_ID[definition.cardId] as CardDef | undefined;
    if (catalog) {
      return {
        name: catalog.name,
        cost: catalog.cost,
        type: catalog.type,
        rarity: catalog.rarity,
        attack: catalog.attack,
        health: catalog.health,
        piece: catalog.piece,
        movement: catalog.movement,
        attackRange: catalog.attackRange,
        rulesText: catalog.rulesText,
        flavorText: catalog.flavorText,
      };
    }

    return {
      name: definition.displayName,
      cost: definition.manaCost,
      type: "genju",
      rarity: "S",
      attack: definition.attack,
      health: definition.life,
      rulesText: this.fallbackRules(definition),
    };
  }

  private typeLine(display: DisplayCard): string {
    return [TYPE_NAME[display.type] ?? display.type, display.piece, `Rarity ${display.rarity}`]
      .filter(Boolean)
      .join(" ・ ");
  }

  private fallbackRules(definition: CardDefinition): string {
    const move = definition.move.options.length === 0
      ? "移動なし"
      : `${definition.move.options
          .map((option) => `${option.dirs} ${option.range}${option.pass ? ` pass ${option.pass}` : ""}`)
          .join(" / ")}`;
    const attack = `${definition.attackProfile.pattern} ${definition.attackProfile.range}`;
    return `移動: ${move}\n攻撃: ${attack}`;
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

  private fitJaTextToBox(
    text: Phaser.GameObjects.Text,
    source: string,
    maxWidth: number,
    maxHeight: number,
    initialSize: number,
    minSize: number,
  ): void {
    for (let size = Math.round(initialSize); size >= Math.round(minSize); size -= 1) {
      text.setFontSize(size);
      const maxCharsPerLine = Math.max(1, Math.floor(maxWidth / (size * 1.05)));
      text.setText(wrapJa(source, maxCharsPerLine));
      if (text.height <= maxHeight) {
        return;
      }
    }
  }
}
