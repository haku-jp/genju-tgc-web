import Phaser from "phaser";
import { chooseNextAiAction } from "../ai/heuristicAi";
import { Sfx } from "../audio/Sfx";
import { ANIM_TIMING } from "../config/battleTuning";
import { createInitialBattleState } from "../core/factory";
import { createSeededRng, createSeededShuffle } from "../core/rng";
import { canAttackHeadquarters, getLegalAttackCells } from "../core/rules.attack";
import { getLegalMoveCells } from "../core/rules.move";
import { MAX_UNITS_PER_SIDE, getLegalSummonCells } from "../core/rules.summon";
import { BattleState, BoardPosition, CardDefinition, Owner, Unit } from "../core/state";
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
import { MulliganOverlay } from "../view/MulliganOverlay";
import { OrientationGate } from "../view/OrientationGate";
import { Vfx } from "../view/Vfx";
import { COLOR } from "../view/theme";

function samePosition(a: BoardPosition, b: BoardPosition): boolean {
  return a.row === b.row && a.col === b.col;
}

const COMMANDER_ASSETS = new Map<string, string>([
  ["player-commander", `${import.meta.env.BASE_URL}generals/player-commander.webp`],
  ["enemy-commander", `${import.meta.env.BASE_URL}generals/enemy-commander.webp`],
  ["battlefield-bg", `${import.meta.env.BASE_URL}bg/battlefield.webp`],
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
  private sfx!: Sfx;
  private vfx!: Vfx;
  private boardView!: BoardView;
  private handView!: HandView;
  private cardZoomOverlay!: CardZoomOverlay;
  private mulliganOverlay!: MulliganOverlay;
  private orientationGate!: OrientationGate;
  private hud!: Hud;
  private bridge?: BattleBridge;
  private alive = false;
  private rng: () => number = Math.random;
  private shuffleFn?: <T>(arr: T[]) => T[];

  private selectedUnitId: string | null = null;
  private moveCells: BoardPosition[] = [];
  private attackCells: BoardPosition[] = [];
  private canAttackEnemyHq = false;
  private mulliganSelected = new Set<number>();
  private enemyFastForward = false;

  constructor() {
    super("Battle");
  }

  create(): void {
    this.alive = true;
    this.selectedUnitId = null;
    this.moveCells = [];
    this.attackCells = [];
    this.canAttackEnemyHq = false;
    this.mulliganSelected.clear();
    this.enemyFastForward = false;

    this.bridge = this.registry.get("battleBridge") as BattleBridge | undefined;
    const setup: BattleSetup | undefined =
      this.bridge?.getSetup() ?? (this.registry.get("battleSetup") as BattleSetup | undefined);
    const qaParams = getQaParams();

    this.rng = qaParams.seed !== undefined ? createSeededRng(qaParams.seed) : Math.random;
    this.shuffleFn = qaParams.seed !== undefined ? createSeededShuffle(qaParams.seed + 7) : undefined;

    this.cameras.main.setBackgroundColor("#0b0e14");
    const initialState = createInitialBattleState({
      randomizeStartingTurn: !qaParams.qa,
      playerDeck: nonEmptyDeck(setup?.playerDeck),
      enemyDeck: nonEmptyDeck(setup?.enemyDeck),
      shuffle: this.shuffleFn,
      rng: this.rng,
    });

    this.controller = new BattleController(initialState);
    if (qaParams.skipMulligan && initialState.currentTurn === "player") {
      this.controller.applyMulligan("player", [], this.shuffleFn);
    }

    this.sfx = new Sfx();
    this.vfx = new Vfx(this);
    this.animationQueue = new AnimationQueue((busy) => {
      if (!this.alive) {
        return;
      }
      this.controller.setInputLocked(busy);
      this.updateQaHook();
    });

    this.boardView = new BoardView(
      this,
      {
        canInteract: () => this.canPlayerInteract() && !this.isMulliganActive(),
        onCellTap: (pos) => this.handleCellTap(pos),
        onUnitTap: (unitId, owner, pos) => this.handleUnitTap(unitId, owner, pos),
        onUnitHover: (unit) => this.handleBoardUnitHover(unit),
        onAttackEnemyHq: () => this.handleAttackEnemyHq(),
      },
      this.vfx,
    );

    this.cardZoomOverlay = new CardZoomOverlay(this, () => this.updateQaHook());

    this.mulliganOverlay = new MulliganOverlay(this, {
      onToggleCard: (handIndex) => this.toggleMulliganCard(handIndex),
      onConfirm: () => this.confirmPlayerMulligan(),
    });

    this.handView = new HandView(this, {
      canInteract: () => this.canPlayerInteract() && !this.isMulliganActive(),
      onHoverChange: (handCard) => {
        if (!this.alive) {
          return;
        }
        if (handCard && !this.isMulliganActive() && this.canPlayerInteract()) {
          this.cardZoomOverlay.showHoverPreview(handCard.definition);
        } else {
          this.cardZoomOverlay.hideHoverPreview();
        }
        this.updateQaHook();
      },
      onTap: (handCard) => {
        if (!this.canPlayerInteract() || this.isMulliganActive()) {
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

    this.hud = new Hud(
      this,
      {
        canInteract: () => this.canPlayerInteract() && !this.isMulliganActive(),
        onEndTurn: () => this.handleEndTurn(),
        onAttackEnemyHq: () => this.handleAttackEnemyHq(),
        onToggleMute: () => this.sfx.toggleMute(),
      },
      this.sfx.isMuted(),
    );

    this.orientationGate = new OrientationGate(this, () => this.updateQaHook());

    this.input.on("pointerdown", this.handleGlobalPointerDown, this);
    this.render();
    this.orientationGate.updateLayout(this.scale.width, this.scale.height);
    this.loadCardArt(this.controller.getState());

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    document.fonts.ready.then(() => {
      if (this.alive) {
        this.render();
      }
    });

    if (this.controller.getState().currentTurn === "enemy") {
      this.runEnemyTurn();
    }
  }

  private handleGlobalPointerDown(): void {
    if (this.alive && this.controller.getState().currentTurn === "enemy") {
      this.enemyFastForward = true;
    }
  }

  private handleBoardUnitHover(unit: Unit | null): void {
    if (!this.alive) {
      return;
    }
    if (unit && !this.isMulliganActive() && !this.orientationGate.isVisible() && this.canPlayerInteract()) {
      this.cardZoomOverlay.showHoverPreview(unit.definition);
    } else if (this.handView.getHoveredIndex() === null) {
      this.cardZoomOverlay.hideHoverPreview();
    }
    this.updateQaHook();
  }

  private isMulliganActive(): boolean {
    const state = this.controller.getState();
    return (
      state.currentTurn === "player" &&
      state.turnNumber === 1 &&
      !state.mulliganDone.player
    );
  }

  private toggleMulliganCard(handIndex: number): void {
    if (this.mulliganSelected.has(handIndex)) {
      this.mulliganSelected.delete(handIndex);
    } else {
      this.mulliganSelected.add(handIndex);
    }
    this.render();
  }

  private confirmPlayerMulligan(): void {
    if (!this.canPlayerInteract() || !this.isMulliganActive()) {
      return;
    }
    const indices = [...this.mulliganSelected];
    this.mulliganSelected.clear();
    this.controller.applyMulligan("player", indices, this.shuffleFn);
    this.sfx.play("onCardPlay");
    this.render();
  }

  private canPlayerInteract(): boolean {
    return (
      this.alive &&
      this.controller.getState().currentTurn === "player" &&
      !this.controller.isInputLocked() &&
      !this.animationQueue.isBusy &&
      !this.cardZoomOverlay.isBlockingInput() &&
      !this.orientationGate?.isVisible()
    );
  }

  private cleanup(): void {
    this.alive = false;
    this.input.off("pointerdown", this.handleGlobalPointerDown, this);
    this.scale.off("resize", this.handleResize, this);
    this.animationQueue?.cancel();
    this.boardView?.destroy();
    this.handView?.destroy();
    this.hud?.destroy();
    this.mulliganOverlay?.destroy();
    this.orientationGate?.destroy();
    this.vfx?.destroy();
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
      hoverPreviewOpen: this.cardZoomOverlay.getIsHoverPreviewOpen(),
      hoveredHandIndex: this.handView.getHoveredIndex(),
      orientationGateVisible: this.orientationGate?.isVisible() ?? false,
      isMulligan: this.isMulliganActive(),
      mulligan: this.mulliganOverlay.getDebugInfo(),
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

  private computeReadyUnitIds(state: BattleState): Set<string> {
    const ready = new Set<string>();
    if (state.currentTurn !== "player") {
      return ready;
    }
    for (const unit of state.units) {
      if (unit.owner !== "player") {
        continue;
      }
      if (
        getLegalMoveCells(state, unit.unitId).length > 0 ||
        getLegalAttackCells(state, unit.unitId).length > 0 ||
        canAttackHeadquarters(state, unit.unitId)
      ) {
        ready.add(unit.unitId);
      }
    }
    return ready;
  }

  private hasRemainingPlayerActions(state: BattleState, readyUnitIds: Set<string>): boolean {
    if (state.currentTurn !== "player") {
      return false;
    }
    if (readyUnitIds.size > 0) {
      return true;
    }
    const playerUnitCount = state.units.filter((u) => u.owner === "player").length;
    const canSummon =
      playerUnitCount < MAX_UNITS_PER_SIDE &&
      getLegalSummonCells(state, "player").length > 0 &&
      state.playerHand.some((c) => c.definition.manaCost <= state.playerMana);
    return canSummon;
  }

  private render(): void {
    if (!this.alive) {
      return;
    }
    const state = this.controller.getState();
    const isMulligan = this.isMulliganActive();
    const readyUnitIds = this.computeReadyUnitIds(state);
    const hasRemainingActions = this.hasRemainingPlayerActions(state, readyUnitIds);

    this.boardView.render(state, {
      readyUnitIds,
      canAttackEnemyHq: this.canAttackEnemyHq,
    });
    if (isMulligan) {
      this.cardZoomOverlay.hideHoverPreview();
      this.handView.setVisible(false);
      this.mulliganOverlay.show(state.playerHand, this.mulliganSelected);
    } else {
      this.mulliganOverlay.hide();
      this.handView.setVisible(true);
      this.handView.render(state, "player");
    }
    this.hud.render(state, {
      hasRemainingActions,
      canAttackEnemyHq: this.canAttackEnemyHq,
      isMulligan,
      isMuted: this.sfx.isMuted(),
    });
    this.updateQaHook();
  }

  private clearSelection(): void {
    this.selectedUnitId = null;
    this.moveCells = [];
    this.attackCells = [];
    this.canAttackEnemyHq = false;
    this.boardView.clearHighlights();
    this.boardView.setEnemyHqTargetable(false);
    this.hud.setAttackEnemyHqAvailable(false);
  }

  private selectUnit(unitId: string, pos: BoardPosition): void {
    const state = this.controller.getState();
    this.selectedUnitId = unitId;
    this.moveCells = getLegalMoveCells(state, unitId);
    this.attackCells = getLegalAttackCells(state, unitId);
    this.canAttackEnemyHq = canAttackHeadquarters(state, unitId);
    this.boardView.showSelection(pos, this.moveCells, this.attackCells);
    this.boardView.setEnemyHqTargetable(this.canAttackEnemyHq);
    this.hud.setAttackEnemyHqAvailable(this.canAttackEnemyHq);
  }

  private handleUnitTap(unitId: string, owner: Owner, pos: BoardPosition): void {
    if (!this.canPlayerInteract() || this.isMulliganActive()) {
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
    if (!this.canPlayerInteract() || this.isMulliganActive()) {
      return;
    }
    if (this.selectedUnitId && this.moveCells.some((c) => samePosition(c, pos))) {
      this.performMove(this.selectedUnitId, pos);
      return;
    }
    this.clearSelection();
  }

  private handleAttackEnemyHq(): void {
    if (!this.canPlayerInteract() || this.isMulliganActive() || !this.selectedUnitId || !this.canAttackEnemyHq) {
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
      this.sfx.play("onAttackHit");
      this.sfx.play("onDamage");
      this.hud.flashCommanderDamage("enemy");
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
      this.sfx.play("onMove");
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
      this.sfx.play("onAttackHit");
      this.sfx.play("onDamage");
      await this.boardView.animateAttackAsync(attackerId, targetId, result.actions);
      if (!this.alive) {
        return;
      }
      this.render();
      this.checkGameOver();
    });
  }

  private handleDragStart(_handIndex: number): void {
    if (!this.canPlayerInteract() || this.isMulliganActive()) {
      return;
    }
    this.cardZoomOverlay.hideHoverPreview();
    this.clearSelection();
    const state = this.controller.getState();
    const cells = getLegalSummonCells(state, state.currentTurn);
    this.boardView.highlightCells(cells, COLOR.accent);
  }

  private handleDragEnd(card: CardView, handIndex: number, x: number, y: number): void {
    this.boardView.clearHighlights();
    if (!this.canPlayerInteract() || this.isMulliganActive()) {
      card.returnToOrigin();
      return;
    }
    const target = this.boardView.cellAt(x, y);
    const result = target ? this.controller.trySummon("player", handIndex, target) : { ok: false as const };

    if (result.ok) {
      this.sfx.play("onCardPlay");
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
                this.sfx.play("onSummon");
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
    if (!this.canPlayerInteract() || this.isMulliganActive()) {
      return;
    }
    this.cardZoomOverlay.hideHoverPreview();
    this.clearSelection();
    const result = this.controller.endTurn("player");
    if (!result.ok) {
      return;
    }
    this.sfx.play("onTurnEnd");
    this.render();
    if (this.checkGameOver()) {
      return;
    }
    this.runEnemyTurn();
  }

  private runEnemyTurn(): void {
    this.enemyFastForward = false;
    const turnStartedAt = performance.now();

    void this.animationQueue.enqueue(async () => {
      const initState = this.controller.getState();
      if (!initState.mulliganDone.enemy && initState.turnNumber <= 2) {
        const replaceIndices = initState.enemyHand
          .map((c, i) => (c.definition.manaCost >= 4 ? i : -1))
          .filter((i) => i >= 0);
        this.controller.applyMulligan("enemy", replaceIndices, this.shuffleFn);
      }

      const maxSteps = 20;
      for (let step = 0; step < maxSteps; step += 1) {
        if (!this.alive) {
          return;
        }
        const elapsed = performance.now() - turnStartedAt;
        const stepDelay = this.enemyFastForward || elapsed > ANIM_TIMING.aiMaxTurnMs
          ? 30
          : ANIM_TIMING.aiStepDelayMs;
        await this.delay(stepDelay);
        if (!this.alive) {
          return;
        }

        const state = this.controller.getState();
        if (state.currentTurn !== "enemy") {
          break;
        }

        const action = chooseNextAiAction(state, "enemy", this.rng);
        if (action.type === "endTurn") {
          this.controller.endTurn("enemy");
          this.sfx.play("onTurnEnd");
          this.render();
          this.checkGameOver();
          return;
        }

        if (action.type === "summon") {
          const res = this.controller.trySummon("enemy", action.handIndex, action.target);
          if (!res.ok) {
            break;
          }
          this.sfx.play("onSummon");
          this.render();
          const summonAction = res.actions.find((a) => a.type === "summon");
          if (summonAction?.unitId && !this.enemyFastForward) {
            await this.boardView.playSpawnPopAsync(summonAction.unitId);
          }
        } else if (action.type === "move") {
          const unit = state.units.find((u) => u.unitId === action.unitId);
          if (!unit) {
            break;
          }
          const res = this.controller.tryMove("enemy", action.unitId, action.target);
          if (!res.ok) {
            break;
          }
          this.sfx.play("onMove");
          if (!this.enemyFastForward) {
            await this.boardView.animateMoveAsync(action.unitId, unit.position, action.target);
          }
          if (this.alive) {
            this.render();
          }
        } else if (action.type === "attack") {
          const res = this.controller.tryAttack("enemy", action.attackerId, action.targetId);
          if (!res.ok) {
            break;
          }
          this.sfx.play("onAttackHit");
          this.sfx.play("onDamage");
          if (!this.enemyFastForward) {
            await this.boardView.animateAttackAsync(action.attackerId, action.targetId, res.actions);
          }
          if (!this.alive) {
            return;
          }
          this.render();
          if (this.checkGameOver()) {
            return;
          }
        } else if (action.type === "attackHq") {
          const unit = state.units.find((u) => u.unitId === action.attackerId);
          const res = this.controller.tryAttackHeadquarters("enemy", action.attackerId);
          if (!res.ok) {
            break;
          }
          this.sfx.play("onAttackHit");
          this.sfx.play("onDamage");
          this.hud.flashCommanderDamage("player");
          if (!this.enemyFastForward) {
            await this.boardView.animateHqAttackAsync(
              action.attackerId,
              "player",
              unit?.definition.attack ?? 1,
            );
          }
          if (!this.alive) {
            return;
          }
          this.render();
          if (this.checkGameOver()) {
            return;
          }
        }
      }

      if (this.alive && this.controller.getState().currentTurn === "enemy") {
        this.controller.endTurn("enemy");
        this.sfx.play("onTurnEnd");
        this.render();
        this.checkGameOver();
      }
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
      this.sfx.play(winner === "player" ? "onWin" : "onLose");
      this.bridge?.onBattleEnd?.({ winner, turnNumber: state.turnNumber });
      this.scene.start("Result", {
        winner,
        turnNumber: state.turnNumber,
        playerLife: state.playerLife,
        enemyLife: state.enemyLife,
      });
      return true;
    }
    return false;
  }

  private handleResize(): void {
    if (this.alive) {
      this.mulliganOverlay.resize();
      this.orientationGate.updateLayout(this.scale.width, this.scale.height);
      this.render();
    }
  }
}
