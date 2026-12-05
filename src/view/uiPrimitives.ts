// Shared Guild Archive UI primitives for Phaser scenes: frosted glass panels,
// corner filigree ornaments, and beveled interactive buttons with proper hover,
// press, and clearly distinct disabled styling.

import Phaser from "phaser";
import { COLOR, FONT_UI, TEXT_COLOR, UI_SURFACE } from "./theme";

export type ButtonVariant = "primary" | "gold" | "danger" | "secondary" | "ghost";

export interface GlassPanelOptions {
  readonly radius?: number;
  readonly fill?: number;
  readonly fillAlpha?: number;
  readonly border?: number;
  readonly borderAlpha?: number;
  readonly borderWidth?: number;
  readonly topHighlight?: boolean;
  readonly corners?: boolean;
  readonly cornerColor?: number;
  readonly cornerLength?: number;
}

export function drawCornerOrnaments(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  len = 8,
  color: number = UI_SURFACE.borderGold,
  alpha = 0.72,
): void {
  const inset = 3;
  const l = Math.min(len, Math.max(4, Math.min(w, h) * 0.25));
  const left = x + inset;
  const right = x + w - inset;
  const top = y + inset;
  const bottom = y + h - inset;

  g.lineStyle(1.5, color, alpha);
  // Top-left
  g.beginPath();
  g.moveTo(left, top + l);
  g.lineTo(left, top);
  g.lineTo(left + l, top);
  g.strokePath();
  // Top-right
  g.beginPath();
  g.moveTo(right - l, top);
  g.lineTo(right, top);
  g.lineTo(right, top + l);
  g.strokePath();
  // Bottom-left
  g.beginPath();
  g.moveTo(left, bottom - l);
  g.lineTo(left, bottom);
  g.lineTo(left + l, bottom);
  g.strokePath();
  // Bottom-right
  g.beginPath();
  g.moveTo(right - l, bottom);
  g.lineTo(right, bottom);
  g.lineTo(right, bottom - l);
  g.strokePath();
}

export function drawGlassPanel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: GlassPanelOptions = {},
): void {
  const radius = opts.radius ?? 10;
  const fill = opts.fill ?? UI_SURFACE.glassDark;
  const fillAlpha = opts.fillAlpha ?? 0.88;
  const border = opts.border ?? UI_SURFACE.borderSoft;
  const borderAlpha = opts.borderAlpha ?? 0.9;
  const borderWidth = opts.borderWidth ?? 1.5;

  // Soft elevation shadow
  g.fillStyle(0x030508, 0.45);
  g.fillRoundedRect(x + 1, y + 3, w, h, radius);

  // Main obsidian glass body
  g.fillStyle(fill, fillAlpha);
  g.fillRoundedRect(x, y, w, h, radius);

  // Top subtle bevel sheen
  if (opts.topHighlight !== false) {
    g.lineStyle(1, 0xffffff, 0.14);
    g.beginPath();
    g.moveTo(x + radius, y + 1);
    g.lineTo(x + w - radius, y + 1);
    g.strokePath();
  }

  g.lineStyle(borderWidth, border, borderAlpha);
  g.strokeRoundedRect(x, y, w, h, radius);

  if (opts.corners) {
    drawCornerOrnaments(
      g,
      x,
      y,
      w,
      h,
      opts.cornerLength ?? 8,
      opts.cornerColor ?? UI_SURFACE.borderGold,
      0.7,
    );
  }
}

interface VariantPalette {
  topFill: number;
  bottomFill: number;
  alpha: number;
  border: number;
  hoverBorder: number;
  textColor: string;
}

const VARIANT_PALETTES: Record<ButtonVariant, VariantPalette> = {
  primary: {
    topFill: 0x2c83cc,
    bottomFill: 0x1b568f,
    alpha: 0.96,
    border: 0x72c6ff,
    hoverBorder: 0xd6efff,
    textColor: "#ffffff",
  },
  gold: {
    topFill: 0x3b3424,
    bottomFill: 0x241f15,
    alpha: 0.96,
    border: COLOR.hq,
    hoverBorder: 0xfff0b8,
    textColor: "#f7e5b0",
  },
  danger: {
    topFill: 0x992c38,
    bottomFill: 0x621b23,
    alpha: 0.96,
    border: 0xf08c96,
    hoverBorder: 0xffd0d5,
    textColor: "#ffffff",
  },
  secondary: {
    topFill: 0x1d283b,
    bottomFill: 0x131b28,
    alpha: 0.94,
    border: 0x455a78,
    hoverBorder: COLOR.accent,
    textColor: TEXT_COLOR.ink,
  },
  ghost: {
    topFill: 0x131a26,
    bottomFill: 0x0e131d,
    alpha: 0.8,
    border: 0x354660,
    hoverBorder: COLOR.accent,
    textColor: TEXT_COLOR.muted,
  },
};

export interface StyledButtonOptions {
  readonly width: number;
  readonly height: number;
  readonly label: string;
  readonly variant?: ButtonVariant;
  readonly fontSize?: string;
  readonly radius?: number;
  readonly disabled?: boolean;
  readonly canInteract?: () => boolean;
  readonly onClick: () => void;
}

export class StyledButton {
  readonly container: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly labelObj: Phaser.GameObjects.Text;
  private readonly hitZone: Phaser.GameObjects.Rectangle;
  private readonly canInteractFn?: () => boolean;
  private readonly onClickFn: () => void;

  private width: number;
  private height: number;
  private radius: number;
  private variant: ButtonVariant;
  private disabled: boolean;
  private hovered = false;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: StyledButtonOptions) {
    this.width = opts.width;
    this.height = opts.height;
    this.radius = opts.radius ?? 9;
    this.variant = opts.variant ?? "secondary";
    this.disabled = Boolean(opts.disabled);
    this.canInteractFn = opts.canInteract;
    this.onClickFn = opts.onClick;

    this.container = scene.add.container(x, y);
    this.bg = scene.add.graphics();
    this.labelObj = scene.add
      .text(0, 0, opts.label, {
        fontFamily: FONT_UI,
        fontSize: opts.fontSize ?? "13px",
        color: TEXT_COLOR.ink,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setShadow(0, 1, "#04060a", 2);

    this.hitZone = scene.add
      .rectangle(0, 0, this.width, this.height, 0x000000, 0.001)
      .setInteractive({ useHandCursor: !this.disabled });

    this.hitZone.on("pointerover", () => {
      if (this.disabled) {
        return;
      }
      this.hovered = true;
      this.redraw();
    });

    this.hitZone.on("pointerout", () => {
      if (this.hovered || this.container.scaleX !== 1) {
        this.hovered = false;
        this.container.setScale(1);
        this.redraw();
      }
    });

    this.hitZone.on("pointerdown", () => {
      if (this.disabled || (this.canInteractFn && !this.canInteractFn())) {
        return;
      }
      this.container.setScale(0.97);
    });

    this.hitZone.on("pointerup", () => {
      this.container.setScale(1);
      if (this.disabled || (this.canInteractFn && !this.canInteractFn())) {
        return;
      }
      this.onClickFn();
    });

    this.container.add([this.bg, this.labelObj, this.hitZone]);
    this.syncInteractivity();
    this.redraw();
  }

  setPosition(x: number, y: number): this {
    this.container.setPosition(x, y);
    return this;
  }

  setSize(w: number, h: number): this {
    if (this.width === w && this.height === h) {
      return this;
    }
    this.width = w;
    this.height = h;
    this.hitZone.setSize(w, h);
    if (this.hitZone.input?.hitArea instanceof Phaser.Geom.Rectangle) {
      this.hitZone.input.hitArea.setSize(w, h);
    }
    this.redraw();
    return this;
  }

  setLabel(text: string): this {
    if (this.labelObj.text !== text) {
      this.labelObj.setText(text);
    }
    return this;
  }

  setVariant(variant: ButtonVariant): this {
    if (this.variant !== variant) {
      this.variant = variant;
      this.redraw();
    }
    return this;
  }

  setDisabled(disabled: boolean): this {
    if (this.disabled === disabled) {
      return this;
    }
    this.disabled = disabled;
    if (disabled) {
      this.hovered = false;
      this.container.setScale(1);
    }
    this.syncInteractivity();
    this.redraw();
    return this;
  }

  setTextColor(color: string): this {
    this.labelObj.setColor(color);
    return this;
  }

  getCenter(): { x: number; y: number } {
    return { x: this.container.x, y: this.container.y };
  }

  destroy(): void {
    this.container.destroy(true);
  }

  private syncInteractivity(): void {
    if (this.disabled) {
      this.hitZone.disableInteractive();
    } else {
      this.hitZone.setInteractive({ useHandCursor: true });
    }
  }

  private redraw(): void {
    const w = this.width;
    const h = this.height;
    const r = Math.min(this.radius, Math.floor(h / 2));
    const left = -w / 2;
    const top = -h / 2;

    this.bg.clear();

    if (this.disabled) {
      this.bg.fillStyle(0x0c111a, 0.56);
      this.bg.fillRoundedRect(left, top, w, h, r);
      this.bg.lineStyle(1, 0x263244, 0.65);
      this.bg.strokeRoundedRect(left, top, w, h, r);
      this.labelObj.setColor("#69778b");
      return;
    }

    const palette = VARIANT_PALETTES[this.variant];
    // Drop shadow
    this.bg.fillStyle(0x020408, 0.45);
    this.bg.fillRoundedRect(left + 1, top + 2.5, w, h, r);

    // Base fill + subtle upper half bevel
    this.bg.fillStyle(palette.bottomFill, palette.alpha);
    this.bg.fillRoundedRect(left, top, w, h, r);
    this.bg.fillStyle(palette.topFill, this.hovered ? 0.98 : 0.72);
    this.bg.fillRoundedRect(left + 1, top + 1, w - 2, Math.max(4, h * 0.54), {
      tl: Math.max(1, r - 1),
      tr: Math.max(1, r - 1),
      bl: 0,
      br: 0,
    });

    // Top specular glint
    this.bg.lineStyle(1, 0xffffff, this.hovered ? 0.34 : 0.2);
    this.bg.beginPath();
    this.bg.moveTo(left + r, top + 1.5);
    this.bg.lineTo(left + w - r, top + 1.5);
    this.bg.strokePath();

    // Crisp rim
    this.bg.lineStyle(this.hovered ? 2 : 1.5, this.hovered ? palette.hoverBorder : palette.border, 0.96);
    this.bg.strokeRoundedRect(left, top, w, h, r);

    this.labelObj.setColor(palette.textColor);
  }
}
