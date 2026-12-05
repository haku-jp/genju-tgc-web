import Phaser from "phaser";
import { ANIM_TIMING } from "../config/battleTuning";
import { CardDefinition } from "../core/state";
import { CARD_BY_ID, type CardDef } from "../data/cards";
import { wrapJa } from "./jaWrap";
import { FONT_BODY, FONT_NUM, FONT_TITLE, TEXT_COLOR } from "./theme";

const OVERLAY_DEPTH = 10000;
const HOVER_PREVIEW_DEPTH = 9000;
/** Tall card so the full 2:3 art is shown without vertical cropping. */
const CARD_RATIO = 2.25; // height / width
const CARD_WIDTH_FRACTION = 0.42;
const CLOSE_BLEED_GUARD_MS = 80;

const FRAME_BG = 0x11151d;
const TITLE_BG = 0x1b2331;
const ART_BG = 0x0d1016;
const RULES_BG = 0x20242c;
const INNER_BORDER = 0x2a3344;
const COST_BG = 0x3da9fc;
const STAT_BG = 0x7a2330;

const RARITY_EDGE: Record<string, number> = {
  I: 0xf2e3b3,
  L: 0xe8c870,
  R: 0x3da9fc,
  S: 0x8b97a6,
};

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
  rulesText: string;
  flavorText?: string;
}

export class CardZoomOverlay {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;
  private readonly masks: Phaser.GameObjects.Graphics[] = [];
  private readonly hoverContainer: Phaser.GameObjects.Container;
  private readonly hoverMasks: Phaser.GameObjects.Graphics[] = [];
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
      .rectangle(0, 0, 0, 0, 0x000000, 0.62)
      .setOrigin(0)
      .setInteractive()
      .on("pointerup", this.handleClosePointerUp, this);
    this.card = scene.add.container(0, 0);
    this.card.setSize(0, 0);

    this.container.add([this.scrim, this.card]);
    this.scene.input.on("pointerup", this.handleClosePointerUp, this);

    // Non-interactive floating hover preview on the right side.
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
    this.card.setScale(0.4);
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

    const maxH = Math.min(screenHeight * 0.62, 470);
    let width = Math.min(screenWidth * 0.24, maxH / CARD_RATIO);
    width = Math.max(width, 150);
    let height = width * CARD_RATIO;
    if (height > maxH) {
      height = maxH;
      width = height / CARD_RATIO;
    }

    const cardX = screenWidth - width / 2 - 14;
    const cardY = Math.max(height / 2 + 48, Math.min(screenHeight * 0.44, screenHeight - height / 2 - 12));

    this.hoverContainer.removeAll(true);
    this.hoverMasks.splice(0).forEach((mask) => mask.destroy());
    this.hoverContainer.setPosition(cardX, cardY);

    const nodes = this.buildCardVisual(definition, width, height, cardX, cardY, this.hoverMasks, false);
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
    this.hoverMasks.splice(0).forEach((mask) => mask.destroy());
    this.onVisibilityChange?.();
  }

  destroy(): void {
    this.scene.input.off("pointerup", this.handleClosePointerUp, this);
    this.scrim.off("pointerup", this.handleClosePointerUp, this);
    this.masks.splice(0).forEach((mask) => mask.destroy());
    this.hoverMasks.splice(0).forEach((mask) => mask.destroy());
    this.card.removeAll(true);
    this.hoverContainer.removeAll(true);
    this.container.destroy(true);
    this.hoverContainer.destroy(true);
  }

  private layoutModal(definition: CardDefinition): void {
    const screenWidth = this.scene.scale.width;
    const screenHeight = this.scene.scale.height;
    this.scrim.setSize(screenWidth, screenHeight);
    if (this.scrim.input?.hitArea instanceof Phaser.Geom.Rectangle) {
      this.scrim.input.hitArea.setSize(screenWidth, screenHeight);
    }

    let width = screenWidth * CARD_WIDTH_FRACTION;
    let height = width * CARD_RATIO;
    const maxHeight = screenHeight * 0.94;
    if (height > maxHeight) {
      height = maxHeight;
      width = height / CARD_RATIO;
    }

    this.card.removeAll(true);
    this.masks.splice(0).forEach((mask) => mask.destroy());
    const cardX = screenWidth / 2;
    const cardY = screenHeight / 2;
    this.card.setPosition(cardX, cardY);

    const nodes = this.buildCardVisual(definition, width, height, cardX, cardY, this.masks, true);
    this.card.add(nodes);
  }

  private buildCardVisual(
    definition: CardDefinition,
    width: number,
    height: number,
    cardX: number,
    cardY: number,
    maskSink: Phaser.GameObjects.Graphics[],
    interactive: boolean,
  ): Phaser.GameObjects.GameObject[] {
    const W = width;
    const cardTop = -height / 2;
    const cardLeft = -width / 2;
    const display = this.displayCard(definition);
    const edgeColor = RARITY_EDGE[display.rarity] ?? RARITY_EDGE.S;
    const isGenju = display.type === "genju";

    const frame = this.scene.add.graphics();
    frame.fillStyle(FRAME_BG, 1);
    frame.fillRoundedRect(cardLeft, cardTop, width, height, 14);
    frame.lineStyle(3, edgeColor, 1);
    frame.strokeRoundedRect(cardLeft, cardTop, width, height, 14);
    if (interactive) {
      frame.setInteractive(
        new Phaser.Geom.Rectangle(cardLeft, cardTop, width, height),
        Phaser.Geom.Rectangle.Contains,
      );
      frame.on("pointerup", this.handleClosePointerUp, this);
    }

    let y = cardTop + W * 0.04;

    // Title bar (name + cost gem)
    const titleH = W * 0.13;
    frame.fillStyle(TITLE_BG, 1);
    frame.fillRoundedRect(cardLeft + W * 0.03, y, width - W * 0.06, titleH, 8);
    const title = this.scene.add.text(cardLeft + W * 0.06, y + titleH / 2, display.name, {
      fontFamily: FONT_TITLE,
      fontSize: `${Math.round(W * 0.072)}px`,
      color: TEXT_COLOR.ink,
      fontStyle: "700",
    });
    title.setOrigin(0, 0.5);
    this.fitTextToWidth(title, W * 0.6, W * 0.072, W * 0.045);

    const costRadius = W * 0.06;
    const costX = cardLeft + width - W * 0.1;
    const costY = y + titleH / 2;
    const costGem = this.scene.add.graphics();
    costGem.fillStyle(COST_BG, 1);
    costGem.fillCircle(costX, costY, costRadius);
    costGem.lineStyle(2, 0xffffff, 0.85);
    costGem.strokeCircle(costX, costY, costRadius);
    const cost = this.scene.add.text(costX, costY, `${display.cost}`, {
      fontFamily: FONT_NUM,
      fontSize: `${Math.round(W * 0.072)}px`,
      color: "#ffffff",
      fontStyle: "700",
      stroke: "#11151d",
      strokeThickness: Math.max(2, Math.round(W * 0.007)),
    });
    cost.setOrigin(0.5);

    y += titleH + W * 0.03;

    // Art window — 2:3 portrait, art shown in full (contain), no vertical crop.
    const artX = cardLeft + W * 0.06;
    const artY = y;
    const artW = W * 0.88;
    const artH = artW * 1.5;
    const artFrame = this.scene.add.graphics();
    artFrame.fillStyle(ART_BG, 1);
    artFrame.fillRect(artX, artY, artW, artH);
    artFrame.lineStyle(2, INNER_BORDER, 1);
    artFrame.strokeRect(artX, artY, artW, artH);
    const artObjects = this.createArt(definition, artX, artY, artW, artH, cardX, cardY, maskSink);

    y += artH + W * 0.03;

    // Type line
    const typeH = W * 0.06;
    const typeLine = this.scene.add.graphics();
    typeLine.fillStyle(TITLE_BG, 1);
    typeLine.fillRect(artX, y, artW, typeH);
    typeLine.lineStyle(1, INNER_BORDER, 1);
    typeLine.strokeRect(artX, y, artW, typeH);
    const typeText = this.scene.add.text(artX + W * 0.025, y + typeH / 2, this.typeLine(display), {
      fontFamily: FONT_BODY,
      fontSize: `${Math.round(W * 0.037)}px`,
      color: TEXT_COLOR.muted,
      fontStyle: "600",
    });
    typeText.setOrigin(0, 0.5);
    this.fitTextToWidth(typeText, artW - W * 0.05, W * 0.037, W * 0.026);

    y += typeH + W * 0.03;

    // Rules box
    const rulesH = W * 0.42;
    const rules = this.scene.add.graphics();
    rules.fillStyle(RULES_BG, 1);
    rules.fillRoundedRect(artX, y, artW, rulesH, 7);
    rules.lineStyle(1, INNER_BORDER, 1);
    rules.strokeRoundedRect(artX, y, artW, rulesH, 7);
    const textObjects = this.createRulesText(display, artX, y, artW, rulesH, W);

    y += rulesH + W * 0.03;

    // ATK/HP box (genju only)
    const statObjects = isGenju
      ? this.createStats(display, cardLeft + width - W * 0.3, y, W * 0.26, W * 0.13, W)
      : [];

    return [
      frame,
      title,
      costGem,
      cost,
      artFrame,
      ...artObjects,
      typeLine,
      typeText,
      rules,
      ...textObjects,
      ...statObjects,
    ];
  }

  private createArt(
    definition: CardDefinition,
    artX: number,
    artY: number,
    artW: number,
    artH: number,
    cardX: number,
    cardY: number,
    maskSink: Phaser.GameObjects.Graphics[],
  ): Phaser.GameObjects.GameObject[] {
    if (!this.scene.textures.exists(definition.cardId)) {
      const noArt = this.scene.add.text(artX + artW / 2, artY + artH / 2, "No Art", {
        fontFamily: FONT_BODY,
        fontSize: `${Math.round(artW * 0.08)}px`,
        color: TEXT_COLOR.muted,
      });
      noArt.setOrigin(0.5);
      return [noArt];
    }

    const art = this.scene.add.image(artX + artW / 2, artY + artH / 2, definition.cardId);
    art.setScale(Math.min(artW / art.width, artH / art.height));
    const maskShape = this.scene.add.graphics();
    maskShape.fillStyle(0xffffff, 1);
    maskShape.fillRect(cardX + artX, cardY + artY, artW, artH);
    maskShape.setVisible(false);
    art.setMask(maskShape.createGeometryMask());
    maskSink.push(maskShape);
    return [art];
  }

  private createRulesText(
    display: DisplayCard,
    x: number,
    y: number,
    width: number,
    height: number,
    cardWidth: number,
  ): Phaser.GameObjects.GameObject[] {
    const pad = cardWidth * 0.028;
    const textWidth = width - pad * 2;
    const rules = this.scene.add.text(x + pad, y + pad, "", {
      fontFamily: FONT_BODY,
      fontSize: `${Math.round(cardWidth * 0.045)}px`,
      color: TEXT_COLOR.ink,
      lineSpacing: 3,
    });
    rules.setOrigin(0, 0);
    this.fitJaTextToBox(rules, display.rulesText || "", textWidth, height - pad * 2, cardWidth * 0.045, cardWidth * 0.03);

    const objects: Phaser.GameObjects.GameObject[] = [rules];
    const remaining = height - pad * 2 - rules.height - pad * 0.7;
    if (display.flavorText && remaining > cardWidth * 0.09) {
      const flavor = this.scene.add.text(x + pad, y + pad + rules.height + pad * 0.7, "", {
        fontFamily: FONT_BODY,
        fontSize: `${Math.round(cardWidth * 0.03)}px`,
        color: TEXT_COLOR.muted,
        fontStyle: "italic",
        lineSpacing: 2,
      });
      flavor.setOrigin(0, 0);
      this.fitJaTextToBox(flavor, display.flavorText, textWidth, remaining, cardWidth * 0.03, cardWidth * 0.024);
      objects.push(flavor);
    }
    return objects;
  }

  private createStats(
    display: DisplayCard,
    statX: number,
    statY: number,
    statW: number,
    statH: number,
    cardWidth: number,
  ): Phaser.GameObjects.GameObject[] {
    const box = this.scene.add.graphics();
    box.fillStyle(STAT_BG, 1);
    box.fillRoundedRect(statX, statY, statW, statH, 8);
    box.lineStyle(2, 0xffffff, 0.7);
    box.strokeRoundedRect(statX, statY, statW, statH, 8);
    const stats = this.scene.add.text(
      statX + statW / 2,
      statY + statH / 2,
      `${display.attack ?? 0} / ${display.health ?? 0}`,
      {
        fontFamily: FONT_NUM,
        fontSize: `${Math.round(cardWidth * 0.07)}px`,
        color: "#ffffff",
        fontStyle: "700",
        stroke: "#11151d",
        strokeThickness: Math.max(2, Math.round(cardWidth * 0.006)),
      },
    );
    stats.setOrigin(0.5);
    return [box, stats];
  }

  private displayCard(definition: CardDefinition): DisplayCard {
    const catalog = CARD_BY_ID[definition.cardId] as CardDef | undefined;
    if (catalog) {
      const abilityNote = catalog.rulesText
        ? `\n[※能力効果はS5/V2で順次実装]`
        : "";
      return {
        name: catalog.name,
        cost: catalog.cost,
        type: catalog.type,
        rarity: catalog.rarity,
        attack: catalog.attack,
        health: catalog.health,
        piece: catalog.piece,
        rulesText: `${catalog.rulesText}${abilityNote}`,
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
    return [TYPE_NAME[display.type] ?? display.type, display.piece, display.rarity]
      .filter(Boolean)
      .join("・");
  }

  private fallbackRules(definition: CardDefinition): string {
    const move = definition.move.options.length === 0
      ? "移動: なし"
      : `移動: ${definition.move.options
          .map((option) => `${option.dirs} ${option.range}${option.pass ? ` pass ${option.pass}` : ""}`)
          .join(" / ")}`;
    const attack = `攻撃: ${definition.attackProfile.pattern} ${definition.attackProfile.range}`;
    return `${move}\n${attack}`;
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
