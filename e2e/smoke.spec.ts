import { test, expect, type Page } from "@playwright/test";

// Phaser renders the battle screen to a <canvas>; it does not receive
// synthetic DOM events, so all in-battle interaction below uses real
// page.mouse input (move/down/up/click), never locator.click() on the canvas.
// React screens (title/lobby/quest/collection/deck) are ordinary DOM, so text
// locators work there.
//
// Game-state assertions read the read-only hook `window.__genjuTest.state`
// published by BattleScene.render() — real core state, not pixel guessing.

const VIEWPORT = { width: 1280, height: 800 };
const END_TURN_BUTTON = { x: 1200, y: 562 };
const SUMMON_CELLS = [
  { x: 560, y: 410 },
  { x: 599, y: 410 },
];
const RESULT_LOBBY_BUTTON = { x: 640, y: 480 };
const MAX_END_TURNS_TO_LOSS = 25;
/** End Turns allowed while waiting for an affordable card (mana ramps +1/turn,
 * cheapest cards cost 1-2, so this is generous, not a tuning knob). */
const MAX_RAMP_TURNS = 8;

/** Serializable projection of BattleState read from the page. */
interface TestSnapshot {
  currentTurn: "player" | "enemy";
  turnNumber: number;
  playerMana: number;
  playerLife: number;
  enemyLife: number;
  playerHandCosts: number[];
  playerUnitCount: number;
}

/** Computes a grab point for each hand card, mirroring HandView.ts's fan
 * layout (FAN_MAX_ANGLE_DEG=14, card ratio 5:7, width clamp(width*0.085, 76,
 * 132), tray fraction 0.26, radius = tray*1.9, pivotY = height - 8 + radius -
 * cardHeight). The point is offset to the card's local right by 0.3*width:
 * fanned cards overlap (~48px spacing vs ~54px half-width) and CardView
 * claims the pointer in hand-index registration order, so a card's CENTER is
 * inside its left neighbor's bounds and the neighbor wins the grab. The
 * offset point is inside card i but outside card i-1, so the intended index
 * is grabbed deterministically. */
function handCardGrabPoints(count: number): { x: number; y: number }[] {
  const cardWidth = Math.min(Math.max(VIEWPORT.width * 0.085, 76), 132);
  const cardHeight = cardWidth * (7 / 5);
  const trayHeight = VIEWPORT.height * 0.26;
  const radius = trayHeight * 1.9;
  const pivotX = VIEWPORT.width / 2;
  const pivotY = VIEWPORT.height - 8 + radius - cardHeight;
  const maxAngle = count > 1 ? 14 : 0;
  const grabOffset = cardWidth * 0.3;
  return Array.from({ length: count }, (_, index) => {
    const t = count === 1 ? 0 : (index / (count - 1)) * 2 - 1;
    const angleRad = (t * maxAngle * Math.PI) / 180;
    const centerX = pivotX + radius * Math.sin(angleRad);
    const centerY = pivotY - radius * Math.cos(angleRad);
    // Local (+0.3w, 0) transformed by the card's rotation into screen space.
    return {
      x: centerX + grabOffset * Math.cos(angleRad),
      y: centerY + grabOffset * Math.sin(angleRad),
    };
  });
}

/** Collects console "error" messages and uncaught page errors. Any entry here
 * fails the smoke test — these screens must be error-clean, not just visually
 * plausible. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  return errors;
}

/** Reads the battle-state snapshot from the test hook, or null before the
 * battle scene has rendered. */
async function snapshot(page: Page): Promise<TestSnapshot | null> {
  return page.evaluate(() => {
    const hook = (window as unknown as { __genjuTest?: { state?: unknown } }).__genjuTest;
    const state = hook?.state as
      | {
          currentTurn: "player" | "enemy";
          turnNumber: number;
          playerMana: number;
          playerLife: number;
          enemyLife: number;
          playerHand: { definition: { manaCost: number } }[];
          units: { owner: string }[];
        }
      | undefined;
    if (!state) {
      return null;
    }
    return {
      currentTurn: state.currentTurn,
      turnNumber: state.turnNumber,
      playerMana: state.playerMana,
      playerLife: state.playerLife,
      enemyLife: state.enemyLife,
      playerHandCosts: state.playerHand.map((card) => card.definition.manaCost),
      playerUnitCount: state.units.filter((unit) => unit.owner === "player").length,
    };
  });
}

async function startBattle(page: Page): Promise<void> {
  await page.getByText("はじめる", { exact: true }).click();
  await page.getByText("対戦", { exact: true }).click();
  await expect(page.locator("canvas")).toBeVisible();
  // BattleScene.render() publishes the hook on its first render; waiting for
  // it guarantees the scene is live before any mouse input.
  await page.waitForFunction(
    () => Boolean((window as unknown as { __genjuTest?: { state?: unknown } }).__genjuTest?.state),
    undefined,
    { timeout: 15_000 },
  );
}

/** Clicks End Turn and waits for the full player -> enemy -> player cycle to
 * complete (turnNumber advances by 2 in core), or for the match to end.
 * No fixed sleeps: a click swallowed by a disabled button would time out here
 * and fail loudly instead of silently desyncing the test from the game.
 * Since Phase G / G1 the enemy turn runs the AI's chooseNextCommand loop
 * (up to 20 commands, each ~350ms apart plus its own view animation), so a
 * single End Turn can legitimately take several seconds — generous timeout,
 * not a knob that masks a real hang. */
async function endTurn(page: Page): Promise<void> {
  const before = await snapshot(page);
  expect(before, "battle state hook must be present before ending a turn").not.toBeNull();
  await page.mouse.click(END_TURN_BUTTON.x, END_TURN_BUTTON.y);
  await page.waitForFunction(
    (prevTurnNumber) => {
      const hook = (window as unknown as { __genjuTest?: { state?: unknown } }).__genjuTest;
      const state = hook?.state as
        | { currentTurn: string; turnNumber: number; playerLife: number; enemyLife: number }
        | undefined;
      if (!state) {
        return false;
      }
      const backOnPlayerTurn = state.currentTurn === "player" && state.turnNumber >= prevTurnNumber + 2;
      const matchOver = state.playerLife <= 0 || state.enemyLife <= 0;
      return backOnPlayerTurn || matchOver;
    },
    before!.turnNumber,
    { timeout: 60_000 },
  );
}

test.describe("smoke", () => {
  test("title -> lobby -> quest/collection/deck screens show and return to lobby", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");

    await page.getByText("はじめる", { exact: true }).click();
    await expect(page.getByText("幻獣保護調査ギルド")).toBeVisible();

    await page.getByText("クエスト", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "クエスト" })).toBeVisible();
    await page.getByText("ロビーへ戻る", { exact: true }).click();
    await expect(page.getByText("幻獣保護調査ギルド")).toBeVisible();

    await page.getByText("コレクション", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "コレクション（図鑑）" })).toBeVisible();
    await page.getByText("ロビーへ戻る", { exact: true }).click();
    await expect(page.getByText("幻獣保護調査ギルド")).toBeVisible();

    await page.getByText("デッキ", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "デッキ構築" })).toBeVisible();
    await page.getByText("ロビーへ戻る", { exact: true }).click();
    await expect(page.getByText("幻獣保護調査ギルド")).toBeVisible();

    expect(errors, `console/page errors: ${errors.join("\n")}`).toEqual([]);
  });

  test("battle starts, board renders, End Turn x2 with zero console errors", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await startBattle(page);

    const initial = await snapshot(page);
    expect(initial?.currentTurn).toBe("player");
    expect(initial?.turnNumber).toBe(1);

    await endTurn(page);
    await endTurn(page);

    const after = await snapshot(page);
    // Two full cycles: turnNumber 1 -> 5, back on the player's turn, and the
    // mana ramp ticked (+1 max per own turn, refilled).
    expect(after?.currentTurn).toBe("player");
    expect(after?.turnNumber).toBe(5);
    expect(after?.playerMana).toBeGreaterThan(initial!.playerMana);

    expect(errors, `console/page errors: ${errors.join("\n")}`).toEqual([]);
  });

  test("hand-card drag summon succeeds once mana is available", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await startBattle(page);

    // Ramp until at least one hand card is affordable — verified against the
    // real hand/mana, not a blind fixed number of End Turns.
    for (let i = 0; i < MAX_RAMP_TURNS; i++) {
      const s = await snapshot(page);
      if (s && s.playerHandCosts.some((cost) => cost <= s.playerMana)) {
        break;
      }
      await endTurn(page);
    }
    const before = await snapshot(page);
    expect(before, "battle state hook must be present").not.toBeNull();
    expect(
      before!.playerHandCosts.some((cost) => cost <= before!.playerMana),
      `expected an affordable card after ramping (hand costs: ${before!.playerHandCosts.join(",")}, mana: ${before!.playerMana})`,
    ).toBe(true);

    // Grab points are computed from the real hand size via the HandView fan
    // formula, so each drag targets a specific card instead of a guessed x.
    // Affordable cards are tried first; the rest stay as fallback. Success is
    // asserted on real state (a new player unit); a failed drop never
    // re-renders, so its wait always times out — keep it short.
    const grabPoints = handCardGrabPoints(before!.playerHandCosts.length);
    const ordered = grabPoints
      .map((point, index) => ({ point, affordable: before!.playerHandCosts[index] <= before!.playerMana }))
      .sort((a, b) => Number(b.affordable) - Number(a.affordable));

    let summoned = false;
    for (const { point } of ordered) {
      for (const cell of SUMMON_CELLS) {
        await page.mouse.move(point.x, point.y);
        await page.mouse.down();
        await page.mouse.move(cell.x, cell.y, { steps: 10 });
        await page.mouse.up();

        const succeeded = await page
          .waitForFunction(
            (prevUnitCount) => {
              const hook = (window as unknown as { __genjuTest?: { state?: unknown } }).__genjuTest;
              const state = hook?.state as { units: { owner: string }[] } | undefined;
              if (!state) {
                return false;
              }
              return state.units.filter((unit) => unit.owner === "player").length > prevUnitCount;
            },
            before!.playerUnitCount,
            { timeout: 1_500 },
          )
          .then(() => true)
          .catch(() => false);

        if (succeeded) {
          summoned = true;
          break;
        }
      }
      if (summoned) {
        break;
      }
    }

    expect(summoned, "expected at least one drag to summon a unit onto the board").toBe(true);
    const after = await snapshot(page);
    expect(after!.playerUnitCount).toBe(before!.playerUnitCount + 1);
    expect(after!.playerMana).toBeLessThan(before!.playerMana);

    expect(errors, `console/page errors: ${errors.join("\n")}`).toEqual([]);
  });

  test("playing to defeat reaches the result screen and returns to lobby", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await startBattle(page);

    // Idle to defeat: the enemy attacks the player HQ every turn; just keep
    // ending turns until core reports the loss.
    let defeated = false;
    for (let i = 0; i < MAX_END_TURNS_TO_LOSS; i++) {
      await endTurn(page);
      const s = await snapshot(page);
      if (s && s.playerLife <= 0) {
        defeated = true;
        break;
      }
    }
    expect(defeated, "expected the idle player to be defeated within the turn budget").toBe(true);

    // ResultScene (Phaser canvas, not DOM) mounts on the same tick the loss
    // is rendered; give it a beat to lay out, then click its "ロビーへ"
    // button by coordinate and verify the React lobby comes back.
    await page.waitForTimeout(600);
    await page.mouse.click(RESULT_LOBBY_BUTTON.x, RESULT_LOBBY_BUTTON.y);
    await expect(page.getByText("幻獣保護調査ギルド")).toBeVisible();

    expect(errors, `console/page errors: ${errors.join("\n")}`).toEqual([]);
  });
});
