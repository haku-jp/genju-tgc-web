import Phaser from "phaser";
import { ANIM_TIMING } from "../config/battleTuning";
import { createInitialBattleState } from "../core/factory";
import { createSeededShuffle } from "../core/rng";
import { getLegalAttackCells } from "../core/rules.attack";
import { getLegalMoveCells } from "../core/rules.move";
import { getLegalSummonCells } from "../core/rules.summon";
import { BattleState, BoardPosition, CardDefinition, Owner } from "../core/state";
import { getWinner } from "../core/winloss";
import { BattleController } from "../controller/BattleController";
import type { BattleBridge, BattleSetup } from "../game/bridge";
import { getQaParams } from "../game/qaParams";
import { AnimationQueue } from "../view/AnimationQueue";
import { BoardView } from "../view/BoardView";
import { CardView } from "../view/CardView";
import { CardZoomOverlay } from "../view/CardZoomOverlay";
import { HandView } from "../view/HandView";
import { Hud } from "../view/Hud";
import { COLOR } from "../view/theme";

function samePosition(a: BoardPosition, b: BoardPosition): boolean {
  return a.row === b.row && a.col === b.col;
}

const COMMANDER_ASSETS = new Map<string, string>([
  ["player-commander", `${import.meta.env.BASE_URL}generals/player-commander.png`],
  ["enemy-commander", `${import.meta.env.BASE_URL}generals/enemy-commander.png`],
]);

function nonEmptyDeck(deck: CardDefinition[] | undefined): CardDefinition[] | undefined {
  return deck && deck.length > 0 ? deck : undefined;
}

function collectArtAssets(state: BattleState): Map<string, string> {
  const assets = new Map<string, string>();
  const collect = (definition: CardDefinition): void => {
    if (definition.art) {
      assets.set(definition.cardId, definition.art);
    }
  };

  state.playerHand.forEach((card) => collect(card.definition));
  state.playerLibrary.forEach((card) => collect(card.definition));
  state.enemyHand.forEach((card) => collect(card.definition));
  state.enemyLibrary.forEach((card) => collect(card.definition));
  state.units.forEach((unit) => collect(unit.definition));
  COMMANDER_ASSETS.forEach((url, key) => assets.set(key, url));
  return assets;
}

export class BattleScene extends Phaser.Scene {
  private controller!: BattleController;
  private animationQueue!: AnimationQueue;
  private boardView!: BoardView;
  private handView!: HandView;
  private cardZoomOverlay!: CardZoomOverlay;
  private hud!: Hud;
  private bridge?: BattleBridge;
  private alive = false;

  private selectedUnitId: string | null = null;
  private moveCells: BoardPosition[] = [];
  private attackCells: BoardPosition[] = [];
  private canAttackEnemyHq = false;

  constructor() {
    super("Battle");
  }

  create(): void {
    this.alive = true;
    this.selectedUnitId = null;
    this.moveCells = [];
    this.attackCells = [];
    this.canAttackEnemyHq = false;

    this.bridge = this.registry.get("battleBridge") as BattleBridge | undefined;
    const setup: BattleSetup | undefined =
      this.bridge?.getSetup() ?? (this.registry.get("battleSetup") as BattleSetup | undefined);
    const qaParams = getQaParams();

    this.cameras.main.setBackgroundColor("#0b0e14");
    const initialState = createInitialBattleState({
      playerDeck: nonEmptyDeck(setup?.playerDeck),
      enemyDeck: nonEmptyDeck(setup?.enemyDeck),
      shuffle: qaParams.seed !== undefined ? createSeededShuffle(qaParams.seed) : undefined,
    });

    this.controller = new BattleController(initialState);
    this.animationQueue = new AnimationQueue((busy) => {
      if (!this.alive) {
        return;
      }
      this.controller.setInputLocked(busy);
      this.updateQaHook();
    });

    this.boardView = new BoardView(this, {
      canInteract: () => this.canPlayerInteract(),
      onCellTap: (pos) => this.handleCellTap(pos),
      onUnitTap: (unitId, owner, pos) => this.handleUnitTap(unitId, owner, pos),
    });

    this.cardZoomOverlay = new CardZoomOverlay(this, () => this.updateQaHook());

    this.handView = new HandView(this, {
      canInteract: () => this.canPlayerInteract(),
      onTap: (handCard) => {
        if (!this.canPlayerInteract()) {
          return;
        }
        this.cardZoomOverlay.show(handCard.definition);
      },
      onDragStart: (handIndex) => this.handleDragStart(handIndex),
      onDragMove: () => {
        // Legal cells stay highlighted throughout the drag.
      },
      onDragEnd: (card, handIndex, x, y) => this.handleDragEnd(card, handIndex, x, y),
    });

    this.hud = new Hud(this, {
      canInteract: () => this.canPlayerInteract(),
      onEndTurn: () => this.handleEndTurn(),
      onAttackEnemyHq: () => this.handleAttackEnemyHq(),
    });

    this.render();
    this.loadCardArt(initialState);

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    document.fonts.ready.then(() => {
      if (this.alive) {
        this.render();
      }
    });
  }

  private canPlayerInteract(): boolean {
    return (
      this.alive &&
      this.controller.getState().currentTurn === "player" &&
      !this.controller.isInputLocked() &&
      !this.animationQueue.isBusy &&
      !this.cardZoomOverlay.isBlockingInput()
    );
  }

  private cleanup(): void {
    this.alive = false;
    this.scale.off("resize", this.handleResize, this);
    this.animationQueue?.cancel();
    this.boardView?.destroy();
    this.handView?.destroy();
    this.hud?.destroy();
    this.cardZoomOverlay?.destroy();
    this.cleanupQaHook();
  }

  private cleanupQaHook(): void {
    if (typeof window === "undefined") {
      return;
    }
    const win = window as unknown as { __GENJU__?: { ready: boolean } };
    if (win.__GENJU__) {
      win.__GENJU__ = { ...win.__GENJU__, ready: false };
    }
  }

  private updateQaHook(): void {
    if (!this.alive || !getQaParams().qa || typeof window === "undefined") {
      return;
    }
    const win = window as unknown as Record<string, unknown>;
    win.__GENJU__ = {
      ready: true,
      scene: "Battle",
      state: this.controller.getState(),
      isBusy: this.animationQueue.isBusy,
      zoomOpen: this.cardZoomOverlay.getIsOpen(),
      boardLayout: this.boardView.getLayout(),
      cellCenter: (row: number, col: number) => this.boardView.cellCenter({ row, col }),
      handCards: this.handView.getCardBounds(),
      buttons: this.hud.getButtonPositions(),
    };
  }

  private loadCardArt(state: BattleState): void {
    let queued = false;
    collectArtAssets(state).forEach((url, key) => {
      if (!this.textures.exists(key)) {
        this.load.image(key, url);
        queued = true;
      }
    });

    if (!queued) {
      return;
    }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (this.alive) {
        this.render();
      }
    });
    this.load.start();
  }

  private render(): void {
    if (!this.alive) {
      return;
    }
    const state = this.controller.getState();
    this.boardView.render(state);
    this.handView.render(state);
    this.hud.render(state);
    this.updateQaHook();
  }

  private clearSelection(): void {
    this.selectedUnitId = null;
    this.moveCells = [];
    this.attackCells = [];
    this.canAttackEnemyHq = false;
    this.boardView.clearHighlights();
    this.hud.setAttackEnemyHqAvailable(false);
  }

  private selectUnit(unitId: string, pos: BoardPosition): void {
    const state = this.controller.getState();
    const unit = state.units.find((u) => u.unitId === unitId);
    this.selectedUnitId = unitId;
    this.moveCells = getLegalMoveCells(state, unitId);
    this.attackCells = getLegalAttackCells(state, unitId);
    this.canAttackEnemyHq = !!unit && !unit.hasAttackedThisTurn;
    this.boardView.showSelection(pos, this.moveCells, this.attackCells);
    this.hud.setAttackEnemyHqAvailable(this.canAttackEnemyHq);
  }

  private handleUnitTap(unitId: string, owner: Owner, pos: BoardPosition): void {
    if (!this.canPlayerInteract()) {
      return;
    }
    const state = this.controller.getState();

    if (this.selectedUnitId && this.attackCells.some((c) => samePosition(c, pos))) {
      this.performAttack(this.selectedUnitId, unitId);
      return;
    }

    if (owner === state.currentTurn) {
      this.selectUnit(unitId, pos);
      return;
    }

    this.clearSelection();
  }

  private handleCellTap(pos: BoardPosition): void {
    if (!this.canPlayerInteract()) {
      return;
    }
    if (this.selectedUnitId && this.moveCells.some((c) => samePosition(c, pos))) {
      this.performMove(this.selectedUnitId, pos);
      return;
    }
    this.clearSelection();
  }

  private handleAttackEnemyHq(): void {
    if (!this.canPlayerInteract() || !this.selectedUnitId || !this.canAttackEnemyHq) {
      return;
    }
    const attackerId = this.selectedUnitId;
    const before = this.controller.getState();
    const attacker = before.units.find((u) => u.unitId === attackerId);
    const result = this.controller.tryAttackHeadquarters("player", attackerId);
    this.clearSelection();
    if (!result.ok) {
      return;
    }
    const damage = attacker?.definition.attack ?? 1;
    void this.animationQueue.enqueue(async () => {
      await this.boardView.animateHqAttackAsync(attackerId, "enemy", damage);
      if (!this.alive) {
        return;
      }
      this.render();
      this.checkGameOver();
    });
  }

  private performMove(unitId: string, target: BoardPosition): void {
    const before = this.controller.getState();
    const unit = before.units.find((u) => u.unitId === unitId);
    if (!unit) {
      this.clearSelection();
      return;
    }
    const from = unit.position;
    const result = this.controller.tryMove("player", unitId, target);
    this.clearSelection();
    if (!result.ok) {
      return;
    }
    void this.animationQueue.enqueue(async () => {
      await this.boardView.animateMoveAsync(unitId, from, target);
      if (this.alive) {
        this.render();
      }
    });
  }

  private performAttack(attackerId: string, targetId: string): void {
    const result = this.controller.tryAttack("player", attackerId, targetId);
    this.clearSelection();
    if (!result.ok) {
      return;
    }
    void this.animationQueue.enqueue(async () => {
      await this.boardView.animateAttackAsync(attackerId, targetId, result.actions);
      if (!this.alive) {
        return;
      }
      this.render();
      this.checkGameOver();
    });
  }

  private handleDragStart(_handIndex: number): void {
    if (!this.canPlayerInteract()) {
      return;
    }
    this.clearSelection();
    const state = this.controller.getState();
    const cells = getLegalSummonCells(state, state.currentTurn);
    this.boardView.highlightCells(cells, COLOR.accent);
  }

  private handleDragEnd(card: CardView, handIndex: number, x: number, y: number): void {
    this.boardView.clearHighlights();
    if (!this.canPlayerInteract()) {
      card.returnToOrigin();
      return;
    }
    const target = this.boardView.cellAt(x, y);
    const result = target ? this.controller.trySummon("player", handIndex, target) : { ok: false as const };

    if (result.ok) {
      const summonAction = result.actions.find((a) => a.type === "summon");
      void this.animationQueue.enqueue(
        () =>
          new Promise<void>((resolve) => {
            card.shrinkAndDestroy(async () => {
              if (!this.alive) {
                resolve();
                return;
              }
              this.render();
              if (summonAction?.unitId) {
                await this.boardView.playSpawnPopAsync(summonAction.unitId);
              }
              resolve();
            });
          }),
      );
    } else {
      card.returnToOrigin();
    }
  }

  private handleEndTurn(): void {
    if (!this.canPlayerInteract()) {
      return;
    }
    this.clearSelection();
    const result = this.controller.endTurn("player");
    if (!result.ok) {
      return;
    }
    this.render();
    if (this.checkGameOver()) {
      return;
    }
    this.runEnemyTurn();
  }

  private runEnemyTurn(): void {
    void this.animationQueue.enqueue(async () => {
      await this.delay(ANIM_TIMING.aiStepDelayMs);
      if (!this.alive) {
        return;
      }
      const state = this.controller.getState();
      const attacker = state.units.find((u) => u.owner === "enemy" && !u.hasAttackedThisTurn);
      if (attacker) {
        const result = this.controller.tryAttackHeadquarters("enemy", attacker.unitId);
        if (result.ok) {
          await this.boardView.animateHqAttackAsync(attacker.unitId, "player", attacker.definition.attack);
        }
        if (!this.alive) {
          return;
        }
        this.render();
        if (this.checkGameOver()) {
          return;
        }
      }
      this.controller.endTurn("enemy");
      if (!this.alive) {
        return;
      }
      this.render();
      this.checkGameOver();
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.time.delayedCall(ms, () => resolve());
    });
  }

  private checkGameOver(): boolean {
    const state = this.controller.getState();
    const winner = getWinner(state);
    if (winner) {
      this.bridge?.onBattleEnd?.({ winner, turnNumber: state.turnNumber });
      this.scene.start("Result", { winner });
      return true;
    }
    return false;
  }

  private handleResize(): void {
    if (this.alive) {
      this.render();
    }
  }
}
