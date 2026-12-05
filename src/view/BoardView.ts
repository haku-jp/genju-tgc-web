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
import { COLOR, FONT_FAMILY, TEXT_COLOR } from "./theme";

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
  private enemyHqLine?: Phaser.GameObjects.Rectangle;
  private enemyHqLabel?: Phaser.GameObjects.Text;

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
    for (const cell of cells) {
      const center = this.cellCenter(cell);
      const glow = this.scene.add
        .rectangle(center.x, center.y, tileSize * 0.85, tileSize * 0.85, color, 0.35)
        .setStrokeStyle(2, color);
      this.highlightContainer.add(glow);
    }
  }

  drawSelectionRing(pos: BoardPosition): void {
    const { tileSize } = this.layout;
    const center = this.cellCenter(pos);
    const ring = this.scene.add
      .rectangle(center.x, center.y, tileSize * 0.92, tileSize * 0.92, COLOR.selected, 0)
      .setStrokeStyle(3, COLOR.selected);
    this.highlightContainer.add(ring);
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
    if (!this.enemyHqTargetBg || !this.enemyHqLine || !this.enemyHqLabel) {
      return;
    }
    if (targetable) {
      this.enemyHqTargetBg
        .setFillStyle(COLOR.danger, 0.35)
        .setStrokeStyle(2, COLOR.hq)
        .setInteractive({ useHandCursor: true });
      this.enemyHqLine.setFillStyle(COLOR.danger).setAlpha(1);
      this.enemyHqLabel.setText("敵本陣 [攻撃可]").setColor("#ffffff");
    } else {
      this.enemyHqTargetBg
        .setFillStyle(COLOR.panel, 0)
        .setStrokeStyle(0)
        .disableInteractive();
      this.enemyHqLine.setFillStyle(COLOR.hq).setAlpha(0.75);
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
      const veil = this.scene.add.rectangle(0, 0, width, height, 0x080b12, 0.42).setOrigin(0, 0);
      this.bgContainer.add([bg, veil]);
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

    const dropShadow = this.scene.add
      .rectangle(originX + boardW / 2, originY + boardH / 2 + 4, boardW + pad * 2 + 4, boardH + pad * 2 + 4, 0x04060a, 0.72);
    const outerFrame = this.scene.add
      .rectangle(originX + boardW / 2, originY + boardH / 2, boardW + pad * 2, boardH + pad * 2, 0x0e131d, 0.92)
      .setStrokeStyle(2, 0x3a465c);

    this.container.add([dropShadow, outerFrame]);
  }

  private drawTiles(state: BattleState): void {
    const { tileSize } = this.layout;

    for (let row = 0; row < BOARD_ROWS; row++) {
      for (let col = 0; col < BOARD_COLS; col++) {
        const pos = { row, col };
        const center = this.cellCenter(pos);
        const isLight = (row + col) % 2 === 0;
        const tile = this.scene.add
          .rectangle(
            center.x,
            center.y,
            tileSize - 2,
            tileSize - 2,
            isLight ? COLOR.tileLight : COLOR.tileDark,
            0.94,
          )
          .setStrokeStyle(1, COLOR.tileBorder);
        const zoneTint =
          row <= 1 ? COLOR.danger : row >= 4 ? COLOR.accent : undefined;
        const zoneOverlay =
          zoneTint === undefined
            ? undefined
            : this.scene.add
                .rectangle(center.x, center.y, tileSize - 2, tileSize - 2, zoneTint)
                .setAlpha(row === 0 ? 0.1 : 0.06);

        const topHighlight = this.scene.add
          .rectangle(center.x, center.y - tileSize / 2 + 1, tileSize - 2, 2, COLOR.muted)
          .setAlpha(0.24);
        const bottomShadow = this.scene.add
          .rectangle(center.x, center.y + tileSize / 2 - 1, tileSize - 2, 3, COLOR.bgDeep)
          .setAlpha(0.6);

        const items: Phaser.GameObjects.GameObject[] = zoneOverlay
          ? [tile, zoneOverlay, topHighlight, bottomShadow]
          : [tile, topHighlight, bottomShadow];

        // Mark row 0 (frontline-backrow HQ strike line) with subtle golden trim.
        if (row === 0) {
          const strikeTrim = this.scene.add
            .rectangle(center.x, center.y - tileSize / 2 + 2, tileSize - 6, 2, COLOR.hq)
            .setAlpha(0.45);
          items.push(strikeTrim);
        }

        const occupied = state.units.some((u) => u.position.row === row && u.position.col === col);
        if (this.callbacks && !occupied) {
          tile.setInteractive();
          tile.on("pointerup", () => {
            if (!this.canInteract()) {
              return;
            }
            this.callbacks!.onCellTap(pos);
          });
        }

        this.container.add(items);
      }
    }
  }

  private drawHeadquarters(): void {
    const { originX, originY, tileSize } = this.layout;
    const boardW = tileSize * BOARD_COLS;
    const cx = originX + boardW / 2;
    const topY = originY;
    const bottomY = originY + tileSize * BOARD_ROWS;

    this.enemyHqTargetBg = this.scene.add
      .rectangle(cx, topY - 14, Math.max(148, boardW * 0.56), 20, COLOR.panel, 0);
    this.enemyHqTargetBg.on("pointerup", () => {
      if (!this.canInteract()) {
        return;
      }
      this.callbacks?.onAttackEnemyHq?.();
    });

    this.enemyHqLine = this.scene.add
      .rectangle(cx, topY - 6, boardW * 0.52, 3, COLOR.hq)
      .setAlpha(0.8);
    this.enemyHqLabel = this.scene.add
      .text(cx, topY - 16, "敵本陣", {
        fontFamily: FONT_FAMILY,
        fontSize: "12px",
        color: TEXT_COLOR.hq,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    const playerLine = this.scene.add
      .rectangle(cx, bottomY + 6, boardW * 0.52, 3, COLOR.hq)
      .setAlpha(0.8);
    const playerLabel = this.scene.add
      .text(cx, bottomY + 16, "自本陣", {
        fontFamily: FONT_FAMILY,
        fontSize: "12px",
        color: TEXT_COLOR.hq,
      })
      .setOrigin(0.5);

    this.container.add([
      this.enemyHqTargetBg,
      this.enemyHqLine,
      this.enemyHqLabel,
      playerLine,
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
