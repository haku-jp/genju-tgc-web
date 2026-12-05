import { describe, it, expect } from "vitest";
import { computeBattleLayout } from "./layout";

const VIEWPORTS = [
  { name: "PC 1280x800", width: 1280, height: 800 },
  { name: "Tablet 1024x768", width: 1024, height: 768 },
  { name: "Mobile Landscape 844x390", width: 844, height: 390 },
  { name: "Mobile Portrait 390x844", width: 390, height: 844 },
];

describe("computeBattleLayout", () => {
  it.each(VIEWPORTS)("keeps board, top bar, and hand shelf non-overlapping on $name", ({ width, height }) => {
    const layout = computeBattleLayout(width, height);
    const boardTop = layout.board.originY;
    const boardBottom = layout.board.originY + layout.board.height;
    const boardLeft = layout.board.originX;
    const boardRight = layout.board.originX + layout.board.width;

    expect(layout.board.tileSize).toBeGreaterThanOrEqual(24);
    expect(boardTop).toBeGreaterThanOrEqual(layout.topBar.y + layout.topBar.height);
    expect(boardBottom).toBeLessThanOrEqual(layout.handShelf.y);
    expect(boardLeft).toBeGreaterThanOrEqual(0);
    expect(boardRight).toBeLessThanOrEqual(width);

    // Center hand card top sits cleanly inside the hand shelf.
    const centerCardY = layout.card.pivotY - layout.card.radius;
    const centerCardTop = centerCardY - layout.card.height / 2;
    expect(centerCardTop).toBeGreaterThanOrEqual(layout.handShelf.y);
    expect(centerCardTop).toBeGreaterThanOrEqual(boardBottom);
  });
});
