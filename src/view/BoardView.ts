// Renders the battlefield background, 6x6 board, UnitView art tokens, VFX, and
// clickable HQ banner. Positions and timings come from computeBattleLayout() and battleTuning.ts.

import Phaser from "phaser";
import { ANIM_TIMING } from "../config/battleTuning";
import {
  BattleState,
  BOARD_COLS,
  BOARD_ROWS,
  BoardPosition,
  Owner,
  Unit,
  isInsideBoard,
} from "../core/state";
import { BattleAction } from "../core/result";
import { computeBattleLayout } from "./layout";
import { UnitView } from "./UnitView";
import { Vfx } from "./Vfx";
import { COLOR, FONT_FAMILY, TEXT_COLOR, UI_SURFACE } from "./theme";
import { drawCornerOrnaments } from "./uiPrimitives";

export interface BoardLayout {
  originX: number;
  originY: number;
  tileSize: number;
}

export interface BoardViewCallbacks {
  canInteract?(): boolean;
  onCellTap(pos: BoardPosition): void;
  onUnitTap(unitId: string, owner: Owner, pos: BoardPosition): void;
  onUnitHover?(unit: Unit | null): void;
  onAttackEnemyHq?(): void;
}

export interface BoardRenderOptions {
  readonly readyUnitIds?: ReadonlySet<string>;
  readonly canAttackEnemyHq?: boolean;
}

export class BoardView {
  private readonly scene: Phaser.Scene;
  private readonly bgContainer: Phaser.GameObjects.Container;
  private readonly container: Phaser.GameObjects.Container;
  private readonly highlightContainer: Phaser.GameObjects.Container;
  private readonly callbacks?: BoardViewCallbacks;
  private readonly vfx?: Vfx;
  private highlightTween?: Phaser.Tweens.Tween;
  private unitViews: UnitView[] = [];
  private layout: BoardLayout = { originX: 0, originY: 0, tileSize: 0 };
  private enemyHqTargetBg?: Phaser.GameObjects.Rectangle;
  private enemyHqPill?: Phaser.GameObjects.Graphics;
  private enemyHqLine?: Phaser.GameObjects.Rectangle;
  private enemyHqLabel?: Phaser.GameObjects.Text;
  private enemyHqPillBounds = { x: 0, y: 0, width: 152, height: 22 };

  constructor(scene: Phaser.Scene, callbacks?: BoardViewCallbacks, vfx?: Vfx) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.vfx = vfx;
    this.bgContainer = scene.add.container(0, 0).setDepth(-100);
    this.container = scene.add.container(0, 0);
    this.highlightContainer = scene.add.container(0, 0);
  }

  getLayout(): BoardLayout {
    return this.layout;
  }

  cellCenter(pos: BoardPosition): { x: number; y: number } {
    const { originX, originY, tileSize } = this.layout;
    return {
      x: originX + pos.col * tileSize + tileSize / 2,
      y: originY + pos.row * tileSize + tileSize / 2,
    };
  }

  cellAt(screenX: number, screenY: number): BoardPosition | null {
    const { originX, originY, tileSize } = this.layout;
    if (tileSize <= 0) {
      return null;
    }
    const col = Math.floor((screenX - originX) / tileSize);
    const row = Math.floor((screenY - originY) / tileSize);
    const pos = { row, col };
    return isInsideBoard(pos) ? pos : null;
  }

  highlightCells(cells: BoardPosition[], color: number): void {
    this.clearHighlights();
    this.addHighlightGroup(cells, color);
    this.startHighlightPulse();
  }

  addHighlightGroup(cells: BoardPosition[], color: number): void {
    const { tileSize } = this.layout;
    const runeSize = tileSize * 0.88;
    const radius = Math.max(4, Math.min(8, Math.round(tileSize * 0.1)));
    const cornerLen = Math.max(4, Math.round(runeSize * 0.16));

    for (const cell of cells) {
      const center = this.cellCenter(cell);
      const x = center.x - runeSize / 2;
      const y = center.y - runeSize / 2;
      const g = this.scene.add.graphics();
      g.fillStyle(color, 0.24);
      g.fillRoundedRect(x, y, runeSize, runeSize, radius);
      g.lineStyle(2, color, 0.92);
      g.strokeRoundedRect(x, y, runeSize, runeSize, radius);
      drawCornerOrnaments(g, x, y, runeSize, runeSize, cornerLen, 0xffffff, 0.55);
      this.highlightContainer.add(g);
    }
  }

  drawSelectionRing(pos: BoardPosition): void {
    const { tileSize } = this.layout;
    const center = this.cellCenter(pos);
    const ringSize = tileSize * 0.94;
    const radius = Math.max(5, Math.min(9, Math.round(tileSize * 0.11)));
    const g = this.scene.add.graphics();
    g.lineStyle(3, COLOR.selected, 0.96);
    g.strokeRoundedRect(center.x - ringSize / 2, center.y - ringSize / 2, ringSize, ringSize, radius);
    drawCornerOrnaments(
      g,
      center.x - ringSize / 2,
      center.y - ringSize / 2,
      ringSize,
      ringSize,
      Math.max(5, Math.round(ringSize * 0.18)),
      COLOR.hq,
      0.9,
    );
    this.highlightContainer.add(g);
  }

  startHighlightPulse(): void {
    this.highlightTween?.stop();
    this.highlightTween = this.scene.tweens.add({
      targets: this.highlightContainer,
      alpha: { from: 0.5, to: 1 },
      duration: 400,
      yoyo: true,
      repeat: -1,
    });
  }

  showSelection(unitPos: BoardPosition, moveCells: BoardPosition[], attackCells: BoardPosition[]): void {
    this.clearHighlights();
    this.drawSelectionRing(unitPos);
    this.addHighlightGroup(moveCells, COLOR.accent);
    this.addHighlightGroup(attackCells, COLOR.danger);
    this.startHighlightPulse();
  }

  clearHighlights(): void {
    this.highlightTween?.stop();
    this.highlightContainer.removeAll(true);
    this.highlightContainer.setAlpha(1);
  }

  setEnemyHqTargetable(targetable: boolean): void {
    if (!this.enemyHqTargetBg || !this.enemyHqPill || !this.enemyHqLine || !this.enemyHqLabel) {
      return;
    }
    const { x, y, width, height } = this.enemyHqPillBounds;
    const left = x - width / 2;
    const top = y - height / 2;
    const radius = height / 2;
    this.enemyHqPill.clear();

    if (targetable) {
      this.enemyHqPill.fillStyle(0x7c1f2c, 0.94);
      this.enemyHqPill.fillRoundedRect(left, top, width, height, radius);
      this.enemyHqPill.lineStyle(2, COLOR.hq, 0.98);
      this.enemyHqPill.strokeRoundedRect(left, top, width, height, radius);
      this.enemyHqTargetBg.setInteractive({ useHandCursor: true });
      this.enemyHqLine.setFillStyle(COLOR.danger).setAlpha(0.95);
      this.enemyHqLabel.setText("敵本陣 [攻撃可]").setColor("#ffffff");
    } else {
      this.enemyHqPill.fillStyle(UI_SURFACE.glassDark, 0.78);
      this.enemyHqPill.fillRoundedRect(left, top, width, height, radius);
      this.enemyHqPill.lineStyle(1, UI_SURFACE.borderGold, 0.52);
      this.enemyHqPill.strokeRoundedRect(left, top, width, height, radius);
      this.enemyHqTargetBg.disableInteractive();
      this.enemyHqLine.setFillStyle(COLOR.hq).setAlpha(0.55);
      this.enemyHqLabel.setText("敵本陣").setColor(TEXT_COLOR.hq);
    }
  }

  playSpawnPopAsync(unitId: string): Promise<void> {
    return new Promise((resolve) => {
      const unitView = this.unitViews.find((uv) => uv.unit.unitId === unitId);
      const unitContainer = unitView?.container ?? (this.container.getByName(unitId) as Phaser.GameObjects.Container | null);
      if (!unitContainer) {
        resolve();
        return;
      }
      if (unitView) {
        this.vfx?.playSummonImpact(unitContainer.x, unitContainer.y, unitView.unit.owner);
      }
      unitContainer.setScale(1.15);
      this.scene.tweens.add({
        targets: unitContainer,
        scale: 1,
        duration: ANIM_TIMING.spawnPopMs,
        ease: "Back.easeOut",
        onComplete: () => resolve(),
      });
    });
  }

  animateMoveAsync(unitId: string, from: BoardPosition, to: BoardPosition): Promise<void> {
    return new Promise((resolve) => {
      const unitView = this.unitViews.find((uv) => uv.unit.unitId === unitId);
      const unitContainer = unitView?.container ?? (this.container.getByName(unitId) as Phaser.GameObjects.Container | null);
      if (!unitContainer) {
        resolve();
        return;
      }
      const start = this.cellCenter(from);
      const dest = this.cellCenter(to);
      this.vfx?.playMoveTrail(start.x, start.y, dest.x, dest.y, unitView?.unit.owner ?? "player");

      const distance = Math.max(1, Math.abs(from.row - to.row) + Math.abs(from.col - to.col));
      this.scene.tweens.add({
        targets: unitContainer,
        x: dest.x,
        y: dest.y,
        duration: ANIM_TIMING.moveMsPerCell * distance,
        ease: "Quad.easeOut",
        onComplete: () => resolve(),
      });
    });
  }

  animateAttackAsync(attackerId: string, targetId: string, actions: BattleAction[]): Promise<void> {
    return new Promise((resolve) => {
      const attackerContainer = this.container.getByName(attackerId) as Phaser.GameObjects.Container | null;
      const targetContainer = this.container.getByName(targetId) as Phaser.GameObjects.Container | null;
      if (!attackerContainer || !targetContainer) {
        resolve();
        return;
      }

      const originX = attackerContainer.x;
      const originY = attackerContainer.y;
      const targetX = targetContainer.x;
      const targetY = targetContainer.y;
      const lungeX = originX + (targetX - originX) * 0.35;
      const lungeY = originY + (targetY - originY) * 0.35;

      this.scene.tweens.add({
        targets: attackerContainer,
        x: lungeX,
        y: lungeY,
        duration: ANIM_TIMING.lungeMs,
        ease: "Quad.easeOut",
        onComplete: () => {
          this.vfx?.playAttackSlash(originX, originY, targetX, targetY);
          this.scene.tweens.add({
            targets: attackerContainer,
            x: originX,
            y: originY,
            duration: ANIM_TIMING.lungeMs,
            ease: "Quad.easeOut",
          });
          this.scene.time.delayedCall(ANIM_TIMING.hitstopMs, () => {
            this.spawnDamagePopups(actions);
            this.shake(ANIM_TIMING.shakeNormalPx);
            this.fadeDeadUnits(actions, resolve);
          });
        },
      });
    });
  }

  animateHqAttackAsync(attackerId: string, targetOwner: Owner, amount: number): Promise<void> {
    return new Promise((resolve) => {
      const attackerContainer = this.container.getByName(attackerId) as Phaser.GameObjects.Container | null;
      const { originX, originY, tileSize } = this.layout;
      const hqX = originX + (tileSize * BOARD_COLS) / 2;
      const hqY = targetOwner === "enemy" ? originY - 8 : originY + tileSize * BOARD_ROWS + 8;

      if (!attackerContainer) {
        this.vfx?.playHqHit(hqX, hqY);
        this.spawnHqPopup(hqX, hqY, amount);
        this.shake(ANIM_TIMING.shakeHqPx);
        this.scene.time.delayedCall(ANIM_TIMING.lungeMs, () => resolve());
        return;
      }

      const startX = attackerContainer.x;
      const startY = attackerContainer.y;
      const lungeX = startX + (hqX - startX) * 0.28;
      const lungeY = startY + (hqY - startY) * 0.28;

      this.scene.tweens.add({
        targets: attackerContainer,
        x: lungeX,
        y: lungeY,
        duration: ANIM_TIMING.lungeMs,
        ease: "Quad.easeOut",
        onComplete: () => {
          this.scene.tweens.add({
            targets: attackerContainer,
            x: startX,
            y: startY,
            duration: ANIM_TIMING.lungeMs,
            ease: "Quad.easeOut",
          });
          this.scene.time.delayedCall(ANIM_TIMING.hitstopMs, () => {
            this.vfx?.playHqHit(hqX, hqY);
            this.spawnHqPopup(hqX, hqY, amount);
            this.shake(ANIM_TIMING.shakeHqPx);
            this.scene.time.delayedCall(ANIM_TIMING.lungeMs, () => resolve());
          });
        },
      });
    });
  }

  render(state: BattleState, options: BoardRenderOptions = {}): void {
    this.unitViews.forEach((uv) => uv.destroy());
    this.unitViews = [];
    this.container.removeAll(true);
    this.layout = this.computeLayout();

    this.drawBattlefieldBackground();
    this.drawBoardFrame();
    this.drawTiles(state);
    this.drawHeadquarters();
    this.setEnemyHqTargetable(Boolean(options.canAttackEnemyHq));
    this.drawUnits(state, options.readyUnitIds);
  }

  private computeLayout(): BoardLayout {
    const zone = computeBattleLayout(this.scene.scale.width, this.scene.scale.height);
    return {
      originX: zone.board.originX,
      originY: zone.board.originY,
      tileSize: zone.board.tileSize,
    };
  }

  private canInteract(): boolean {
    return this.callbacks?.canInteract ? this.callbacks.canInteract() : true;
  }

  private drawBattlefieldBackground(): void {
    this.bgContainer.removeAll(true);
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;

    if (this.scene.textures.exists("battlefield-bg")) {
      const bg = this.scene.add.image(width / 2, height / 2, "battlefield-bg");
      const scale = Math.max(width / bg.width, height / bg.height);
      bg.setScale(scale);
      const veil = this.scene.add.rectangle(0, 0, width, height, 0x070a10, 0.24).setOrigin(0, 0);
      const topShadow = this.scene.add.rectangle(0, 0, width, 64, 0x05070c, 0.42).setOrigin(0, 0);
      const bottomShadow = this.scene.add
        .rectangle(0, height - 120, width, 120, 0x05070c, 0.45)
        .setOrigin(0, 0);
      this.bgContainer.add([bg, veil, topShadow, bottomShadow]);
    } else {
      const fallbackBg = this.scene.add.rectangle(0, 0, width, height, COLOR.bgDeep).setOrigin(0, 0);
      this.bgContainer.add(fallbackBg);
    }
  }

  private drawBoardFrame(): void {
    const { originX, originY, tileSize } = this.layout;
    const boardW = tileSize * BOARD_COLS;
    const boardH = tileSize * BOARD_ROWS;
    const pad = 6;
    const frameX = originX - pad;
    const frameY = originY - pad;
    const frameW = boardW + pad * 2;
    const frameH = boardH + pad * 2;

    const frame = this.scene.add.graphics();
    // Soft ambient shadow halo over background table
    frame.fillStyle(0x030509, 0.28);
    frame.fillRoundedRect(frameX - 3, frameY - 1, frameW + 6, frameH + 8, 12);

    // Translucent frosted wash letting stone texture show through
    frame.fillStyle(0x070b12, 0.2);
    frame.fillRoundedRect(frameX, frameY, frameW, frameH, 10);

    // Refined outer slate rim + inner gilded hairline
    frame.lineStyle(1.5, 0x6f87a8, 0.44);
    frame.strokeRoundedRect(frameX, frameY, frameW, frameH, 10);
    frame.lineStyle(1, COLOR.hq, 0.22);
    frame.strokeRoundedRect(originX - 2, originY - 2, boardW + 4, boardH + 4, 6);

    drawCornerOrnaments(frame, frameX, frameY, frameW, frameH, 12, COLOR.hq, 0.68);
    this.container.add(frame);
  }

  private drawTiles(state: BattleState): void {
    const { originX, originY, tileSize } = this.layout;
    const boardW = tileSize * BOARD_COLS;
    const boardH = tileSize * BOARD_ROWS;
    const grid = this.scene.add.graphics();

    for (let row = 0; row < BOARD_ROWS; row++) {
      for (let col = 0; col < BOARD_COLS; col++) {
        const pos = { row, col };
        const cellX = originX + col * tileSize;
        const cellY = originY + row * tileSize;
        const center = this.cellCenter(pos);
        const isLight = (row + col) % 2 === 0;

        // Subtle translucent alternating wash (background stone breathes through)
        grid.fillStyle(isLight ? 0x2c3c56 : 0x0b111c, isLight ? 0.2 : 0.13);
        grid.fillRect(cellX + 0.5, cellY + 0.5, tileSize - 1, tileSize - 1);

        // Soft territory wash (crimson enemy zone, arcane player zone)
        if (row === 0) {
          grid.fillStyle(0xc84456, 0.13);
          grid.fillRect(cellX + 0.5, cellY + 0.5, tileSize - 1, tileSize - 1);
        } else if (row === 1) {
          grid.fillStyle(0xc84456, 0.06);
          grid.fillRect(cellX + 0.5, cellY + 0.5, tileSize - 1, tileSize - 1);
        } else if (row === 4) {
          grid.fillStyle(COLOR.accent, 0.06);
          grid.fillRect(cellX + 0.5, cellY + 0.5, tileSize - 1, tileSize - 1);
        } else if (row === 5) {
          grid.fillStyle(COLOR.accent, 0.12);
          grid.fillRect(cellX + 0.5, cellY + 0.5, tileSize - 1, tileSize - 1);
        }

        // Frontline-backrow HQ strike gold hairline
        if (row === 0) {
          grid.lineStyle(1.5, COLOR.hq, 0.55);
          grid.beginPath();
          grid.moveTo(cellX + 4, cellY + 2);
          grid.lineTo(cellX + tileSize - 4, cellY + 2);
          grid.strokePath();
        }

        const occupied = state.units.some((u) => u.position.row === row && u.position.col === col);
        if (this.callbacks && !occupied) {
          const hitZone = this.scene.add.rectangle(center.x, center.y, tileSize - 2, tileSize - 2, 0x000000, 0.001);
          hitZone.setInteractive();
          hitZone.on("pointerup", () => {
            if (!this.canInteract()) {
              return;
            }
            this.callbacks!.onCellTap(pos);
          });
          this.container.add(hitZone);
        }
      }
    }

    // Delicate etched rune hairlines separating the 6x6 cells
    grid.lineStyle(1, 0xa8bddb, 0.18);
    for (let col = 1; col < BOARD_COLS; col++) {
      const gx = originX + col * tileSize;
      grid.beginPath();
      grid.moveTo(gx, originY + 1);
      grid.lineTo(gx, originY + boardH - 1);
      grid.strokePath();
    }
    for (let row = 1; row < BOARD_ROWS; row++) {
      const gy = originY + row * tileSize;
      grid.beginPath();
      grid.moveTo(originX + 1, gy);
      grid.lineTo(originX + boardW - 1, gy);
      grid.strokePath();
    }

    // Warm gold '+' crosshairs at interior intersections
    grid.lineStyle(1, COLOR.hq, 0.34);
    const arm = 3;
    for (let row = 1; row < BOARD_ROWS; row++) {
      const gy = originY + row * tileSize;
      for (let col = 1; col < BOARD_COLS; col++) {
        const gx = originX + col * tileSize;
        grid.beginPath();
        grid.moveTo(gx - arm, gy);
        grid.lineTo(gx + arm, gy);
        grid.moveTo(gx, gy - arm);
        grid.lineTo(gx, gy + arm);
        grid.strokePath();
      }
    }

    this.container.addAt(grid, Math.min(1, this.container.length));
  }

  private drawHeadquarters(): void {
    const { originX, originY, tileSize } = this.layout;
    const boardW = tileSize * BOARD_COLS;
    const cx = originX + boardW / 2;
    const topY = originY;
    const bottomY = originY + tileSize * BOARD_ROWS;
    const pillW = Math.min(164, Math.max(118, boardW * 0.42));
    const pillH = 20;

    this.enemyHqPillBounds = { x: cx, y: topY - 14, width: pillW, height: pillH };
    this.enemyHqLine = this.scene.add
      .rectangle(cx, topY - 4, boardW * 0.62, 1.5, COLOR.hq)
      .setAlpha(0.55);
    this.enemyHqPill = this.scene.add.graphics();
    this.enemyHqTargetBg = this.scene.add
      .rectangle(cx, topY - 14, pillW + 8, pillH + 6, 0x000000, 0.001);
    this.enemyHqTargetBg.on("pointerup", () => {
      if (!this.canInteract()) {
        return;
      }
      this.callbacks?.onAttackEnemyHq?.();
    });

    this.enemyHqLabel = this.scene.add
      .text(cx, topY - 14, "敵本陣", {
        fontFamily: FONT_FAMILY,
        fontSize: "11px",
        color: TEXT_COLOR.hq,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const playerPill = this.scene.add.graphics();
    const playerPillW = Math.min(132, Math.max(100, boardW * 0.34));
    const playerPillY = bottomY + 14;
    playerPill.fillStyle(UI_SURFACE.glassDark, 0.78);
    playerPill.fillRoundedRect(cx - playerPillW / 2, playerPillY - pillH / 2, playerPillW, pillH, pillH / 2);
    playerPill.lineStyle(1, COLOR.accent, 0.48);
    playerPill.strokeRoundedRect(cx - playerPillW / 2, playerPillY - pillH / 2, playerPillW, pillH, pillH / 2);

    const playerLine = this.scene.add
      .rectangle(cx, bottomY + 4, boardW * 0.62, 1.5, COLOR.hq)
      .setAlpha(0.55);
    const playerLabel = this.scene.add
      .text(cx, playerPillY, "自本陣", {
        fontFamily: FONT_FAMILY,
        fontSize: "11px",
        color: TEXT_COLOR.hq,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.container.add([
      this.enemyHqLine,
      this.enemyHqPill,
      this.enemyHqTargetBg,
      this.enemyHqLabel,
      playerLine,
      playerPill,
      playerLabel,
    ]);
  }

  private drawUnits(state: BattleState, readyUnitIds?: ReadonlySet<string>): void {
    const { tileSize } = this.layout;
    for (const unit of state.units) {
      const center = this.cellCenter(unit.position);
      const isFriendlyTurn = state.currentTurn === "player" && unit.owner === "player";
      const isReady = isFriendlyTurn && (readyUnitIds ? readyUnitIds.has(unit.unitId) : true);

      const unitView = new UnitView(
        this.scene,
        unit,
        center,
        tileSize,
        isReady,
        isFriendlyTurn,
        this.callbacks
          ? {
              canInteract: () => this.canInteract(),
              onTap: (u) => this.callbacks!.onUnitTap(u.unitId, u.owner, u.position),
              onHoverChange: (u) => this.callbacks?.onUnitHover?.(u),
            }
          : undefined,
      );
      this.container.add(unitView.container);
      this.unitViews.push(unitView);
    }
  }

  private spawnHqPopup(x: number, y: number, amount: number): void {
    const text = this.scene.add
      .text(x, y, `-${amount}`, {
        fontFamily: FONT_FAMILY,
        fontSize: "24px",
        color: TEXT_COLOR.hq,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setDepth(500);
    this.scene.tweens.add({
      targets: text,
      y: y - ANIM_TIMING.damagePopRisePx,
      alpha: 0,
      duration: ANIM_TIMING.damagePopMs,
      ease: "Quad.easeOut",
      onComplete: () => text.destroy(),
    });
  }

  private spawnDamagePopups(actions: BattleAction[]): void {
    for (const action of actions) {
      if (action.type !== "damage" || !action.to || action.amount === undefined) {
        continue;
      }
      const center = this.cellCenter(action.to);
      const text = this.scene.add
        .text(center.x, center.y, `-${action.amount}`, {
          fontFamily: FONT_FAMILY,
          fontSize: "22px",
          color: "#ffffff",
          fontStyle: "bold",
        })
        .setOrigin(0.5)
        .setDepth(500);
      this.scene.tweens.add({
        targets: text,
        y: center.y - ANIM_TIMING.damagePopRisePx,
        alpha: 0,
        duration: ANIM_TIMING.damagePopMs,
        ease: "Quad.easeOut",
        onComplete: () => text.destroy(),
      });
    }
  }

  private shake(amplitudePx: number): void {
    const intensity = amplitudePx / Math.max(this.scene.scale.width, this.scene.scale.height);
    this.scene.cameras.main.shake(ANIM_TIMING.shakeDurationMs, intensity);
  }

  private fadeDeadUnits(actions: BattleAction[], onComplete: () => void): void {
    const deathIds = actions.filter((a) => a.type === "death" && a.unitId).map((a) => a.unitId!);
    if (deathIds.length === 0) {
      onComplete();
      return;
    }
    let remaining = deathIds.length;
    const settle = () => {
      remaining -= 1;
      if (remaining === 0) {
        onComplete();
      }
    };
    for (const unitId of deathIds) {
      const unitView = this.unitViews.find((uv) => uv.unit.unitId === unitId);
      const unitContainer = unitView?.container ?? this.container.getByName(unitId);
      if (!unitContainer) {
        settle();
        continue;
      }
      if (unitView && unitContainer instanceof Phaser.GameObjects.Container) {
        this.vfx?.playDeathDissolve(unitContainer.x, unitContainer.y, unitView.unit.owner);
      }
      this.scene.tweens.add({
        targets: unitContainer,
        alpha: 0,
        duration: ANIM_TIMING.deathFadeMs,
        onComplete: settle,
      });
    }
  }

  destroy(): void {
    this.highlightTween?.stop();
    this.unitViews.forEach((uv) => uv.destroy());
    this.unitViews = [];
    this.highlightContainer.destroy(true);
    this.container.destroy(true);
    this.bgContainer.destroy(true);
  }
}
