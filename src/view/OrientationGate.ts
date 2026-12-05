// Battle-only landscape orientation prompt overlay.
// Shows when viewport is portrait (height > width) unless dismissed for the session.

import Phaser from "phaser";
import { COLOR, FONT_BODY, FONT_TITLE, FONT_UI, TEXT_COLOR, UI_SURFACE } from "./theme";
import { drawGlassPanel, StyledButton } from "./uiPrimitives";

const GATE_DEPTH = 12000;

export class OrientationGate {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly onVisibilityChange?: () => void;
  private continueBtn?: StyledButton;
  private dismissed = false;
  private visible = false;

  constructor(scene: Phaser.Scene, onVisibilityChange?: () => void) {
    this.scene = scene;
    this.onVisibilityChange = onVisibilityChange;
    this.container = scene.add.container(0, 0).setDepth(GATE_DEPTH).setVisible(false);
  }

  isVisible(): boolean {
    return this.visible;
  }

  updateLayout(width: number, height: number): void {
    const isPortrait = height > width;
    const shouldShow = isPortrait && !this.dismissed;
    const changed = shouldShow !== this.visible;
    this.visible = shouldShow;
    this.container.setVisible(shouldShow);
    this.continueBtn?.destroy();
    this.continueBtn = undefined;
    this.container.removeAll(true);

    if (shouldShow) {
      const scrim = this.scene.add
        .rectangle(0, 0, width, height, 0x05070c, 0.9)
        .setOrigin(0, 0)
        .setInteractive();

      const cardW = Math.min(340, width - 36);
      const cardH = 310;
      const cardPanel = this.scene.add.graphics();
      drawGlassPanel(cardPanel, width / 2 - cardW / 2, height / 2 - cardH / 2, cardW, cardH, {
        radius: 14,
        fill: UI_SURFACE.glassDark,
        fillAlpha: 0.96,
        border: UI_SURFACE.borderGold,
        borderAlpha: 0.8,
        corners: true,
        cornerColor: COLOR.hq,
      });

      const iconGfx = this.scene.add.graphics();
      drawGlassPanel(iconGfx, width / 2 - 38, height / 2 - 110, 76, 48, {
        radius: 10,
        fill: UI_SURFACE.glassMid,
        fillAlpha: 0.95,
        border: COLOR.accent,
        borderWidth: 2,
      });
      const iconArrow = this.scene.add
        .text(width / 2, height / 2 - 86, "⟳", {
          fontFamily: FONT_UI,
          fontSize: "26px",
          color: TEXT_COLOR.hq,
        })
        .setOrigin(0.5);

      const title = this.scene.add
        .text(width / 2, height / 2 - 30, "横画面でプレイしてください", {
          fontFamily: FONT_TITLE,
          fontSize: "20px",
          color: TEXT_COLOR.ink,
          fontStyle: "bold",
          align: "center",
        })
        .setOrigin(0.5);

      const subtitle = this.scene.add
        .text(width / 2, height / 2 + 24, "6×6 盤面と手札を快適に操作するため\n端末を横向きにしてください", {
          fontFamily: FONT_BODY,
          fontSize: "13px",
          color: TEXT_COLOR.muted,
          align: "center",
          lineSpacing: 6,
        })
        .setOrigin(0.5);

      this.continueBtn = new StyledButton(this.scene, width / 2, height / 2 + 98, {
        width: 196,
        height: 42,
        label: "このまま続ける",
        variant: "secondary",
        fontSize: "14px",
        radius: 10,
        onClick: () => {
          this.dismissed = true;
          this.updateLayout(this.scene.scale.width, this.scene.scale.height);
        },
      });

      this.container.add([scrim, cardPanel, iconGfx, iconArrow, title, subtitle, this.continueBtn.container]);
    }

    if (changed) {
      this.onVisibilityChange?.();
    }
  }

  destroy(): void {
    this.visible = false;
    this.continueBtn?.destroy();
    this.continueBtn = undefined;
    this.container.destroy(true);
  }
}
