// Battle-only landscape orientation prompt overlay.
// Shows when viewport is portrait (height > width) unless dismissed for the session.

import Phaser from "phaser";
import { COLOR, FONT_BODY, FONT_TITLE, TEXT_COLOR } from "./theme";

const GATE_DEPTH = 12000;

export class OrientationGate {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly onVisibilityChange?: () => void;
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
    this.container.removeAll(true);

    if (shouldShow) {
      const scrim = this.scene.add
        .rectangle(0, 0, width, height, 0x05070c, 0.92)
        .setOrigin(0, 0)
        .setInteractive();

      const iconFrame = this.scene.add
        .rectangle(width / 2, height * 0.34, 72, 46, COLOR.panel)
        .setStrokeStyle(2.5, COLOR.accent);
      const iconArrow = this.scene.add
        .text(width / 2, height * 0.34, "⟳", {
          fontFamily: FONT_BODY,
          fontSize: "26px",
          color: TEXT_COLOR.hq,
        })
        .setOrigin(0.5);

      const title = this.scene.add
        .text(width / 2, height * 0.47, "横画面でプレイしてください", {
          fontFamily: FONT_TITLE,
          fontSize: "20px",
          color: TEXT_COLOR.ink,
          fontStyle: "bold",
          align: "center",
        })
        .setOrigin(0.5);

      const subtitle = this.scene.add
        .text(width / 2, height * 0.54, "6×6 盤面と手札を快適に操作するため\n端末を横向きにしてください", {
          fontFamily: FONT_BODY,
          fontSize: "13px",
          color: TEXT_COLOR.muted,
          align: "center",
          lineSpacing: 5,
        })
        .setOrigin(0.5);

      const continueBtn = this.scene.add
        .rectangle(width / 2, height * 0.68, 176, 40, COLOR.panel)
        .setStrokeStyle(1.5, COLOR.tileBorder)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => {
          this.dismissed = true;
          this.updateLayout(this.scene.scale.width, this.scene.scale.height);
        });
      const continueLabel = this.scene.add
        .text(width / 2, height * 0.68, "このまま続ける", {
          fontFamily: FONT_BODY,
          fontSize: "14px",
          color: TEXT_COLOR.muted,
          fontStyle: "bold",
        })
        .setOrigin(0.5);

      this.container.add([scrim, iconFrame, iconArrow, title, subtitle, continueBtn, continueLabel]);
    }

    if (changed) {
      this.onVisibilityChange?.();
    }
  }

  destroy(): void {
    this.visible = false;
    this.container.destroy(true);
  }
}
