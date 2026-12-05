import { BOARD_COLS, BOARD_ROWS } from "../core/state";
import { HAND_LAYOUT } from "../config/battleTuning";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface BattleZoneLayout {
  readonly width: number;
  readonly height: number;
  readonly isLandscape: boolean;
  readonly topBar: Rect;
  readonly handShelf: Rect;
  readonly leftCol: Rect;
  readonly rightCol: Rect;
  readonly boardArea: Rect;
  readonly board: {
    readonly originX: number;
    readonly originY: number;
    readonly tileSize: number;
    readonly width: number;
    readonly height: number;
  };
  readonly card: {
    readonly width: number;
    readonly height: number;
    readonly pivotX: number;
    readonly pivotY: number;
    readonly radius: number;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes strictly non-overlapping zone rectangles for BattleScene.
 * Top bar, side/hud columns, and hand shelf are reserved first; the 6x6 board
 * is centered inside the remaining middle box so hand cards never overlap it.
 */
export function computeBattleLayout(width: number, height: number): BattleZoneLayout {
  const safeW = Math.max(320, width);
  const safeH = Math.max(320, height);
  const isLandscape = safeW >= safeH;

  const topBarHeight = Math.round(clamp(safeH * 0.075, 38, 48));
  const topBar: Rect = { x: 0, y: 0, width: safeW, height: topBarHeight };

  const handShelfHeight = Math.round(
    isLandscape ? clamp(safeH * 0.25, 92, 196) : clamp(safeH * 0.21, 130, 185),
  );
  const handShelf: Rect = {
    x: 0,
    y: safeH - handShelfHeight,
    width: safeW,
    height: handShelfHeight,
  };

  let leftCol: Rect;
  let rightCol: Rect;
  let boardArea: Rect;

  const hqLabelPad = isLandscape ? 22 : 18;

  if (isLandscape) {
    const maxSideTotal = Math.max(0, safeW - 6 * 28 - 24);
    const sideWidth = Math.round(clamp(safeW * 0.2, 148, Math.min(256, maxSideTotal / 2)));
    const middleTop = topBarHeight;
    const middleHeight = handShelf.y - middleTop;

    leftCol = { x: 12, y: middleTop, width: sideWidth, height: middleHeight };
    rightCol = { x: safeW - sideWidth - 12, y: middleTop, width: sideWidth, height: middleHeight };
    boardArea = {
      x: leftCol.x + leftCol.width + 12,
      y: middleTop + hqLabelPad,
      width: Math.max(144, rightCol.x - (leftCol.x + leftCol.width + 24)),
      height: Math.max(144, middleHeight - hqLabelPad * 2),
    };
  } else {
    // Portrait layout keeps compact HUD rows above the board and action row above the hand shelf.
    const hudStripHeight = 64;
    const actionStripHeight = 44;
    leftCol = { x: 12, y: topBarHeight + 4, width: safeW - 24, height: hudStripHeight };
    rightCol = {
      x: 12,
      y: handShelf.y - actionStripHeight - 6,
      width: safeW - 24,
      height: actionStripHeight,
    };
    const boardTop = leftCol.y + leftCol.height + hqLabelPad;
    const boardBottom = rightCol.y - hqLabelPad;
    boardArea = {
      x: 12,
      y: boardTop,
      width: safeW - 24,
      height: Math.max(144, boardBottom - boardTop),
    };
  }

  const maxBoardPixels = Math.min(boardArea.width, boardArea.height);
  const tileSize = Math.max(24, Math.floor(maxBoardPixels / Math.max(BOARD_ROWS, BOARD_COLS)));
  const boardW = tileSize * BOARD_COLS;
  const boardH = tileSize * BOARD_ROWS;
  const originX = Math.round(boardArea.x + (boardArea.width - boardW) / 2);
  const originY = Math.round(boardArea.y + (boardArea.height - boardH) / 2);

  // Size cards to fit inside handShelf even when fanned by maxFanAngleDeg (including bottom tilt).
  const maxCardHeightInShelf = Math.max(52, (handShelf.height - 16) * 0.78);
  const maxCardWidthFromShelf = maxCardHeightInShelf / HAND_LAYOUT.cardRatio;
  const preferredCardWidth = clamp(safeW * 0.082, 56, 120);
  const cardWidth = Math.floor(Math.min(preferredCardWidth, maxCardWidthFromShelf));
  const cardHeight = Math.floor(cardWidth * HAND_LAYOUT.cardRatio);
  const radius = handShelf.height * 3.2;
  const safeBottom = Math.max(14, Math.round(handShelf.height * 0.13));
  const centerCardY = Math.max(
    handShelf.y + cardHeight / 2 + 6,
    safeH - safeBottom - cardHeight / 2,
  );
  const pivotX = safeW / 2;
  const pivotY = centerCardY + radius;

  return {
    width: safeW,
    height: safeH,
    isLandscape,
    topBar,
    handShelf,
    leftCol,
    rightCol,
    boardArea,
    board: {
      originX,
      originY,
      tileSize,
      width: boardW,
      height: boardH,
    },
    card: {
      width: cardWidth,
      height: cardHeight,
      pivotX,
      pivotY,
      radius,
    },
  };
}
