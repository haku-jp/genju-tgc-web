import { test, expect, type Page } from "@playwright/test";

// Phaser renders the battle screen to a <canvas>; it does not receive
// synthetic DOM events, so all in-battle interaction below uses real
// page.mouse input (move/down/up/click), never locator.click() on the canvas.
// React screens (title/lobby/quest/collection/deck) are ordinary DOM, so text
// locators work there.

const END_TURN_BUTTON = { x: 1200, y: 562 };
const HAND_CARD_Y = 680;
const HAND_CARD_XS = [540, 580, 620, 660, 700, 740];
const SUMMON_CELLS = [
  { x: 560, y: 410 },
  { x: 599, y: 410 },
];
const RESULT_LOBBY_BUTTON = { x: 640, y: 480 };
const MAX_END_TURNS_TO_LOSS = 25;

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

async function startBattle(page: Page): Promise<void> {
  await page.getByText("はじめる", { exact: true }).click();
  await page.getByText("対戦", { exact: true }).click();
  // Battle screen mounts a Phaser canvas directly; wait for it to exist and
  // paint before sending real mouse input.
  await expect(page.locator("canvas")).toBeVisible();
  await page.waitForTimeout(800);
}

async function clickCanvasPoint(page: Page, point: { x: number; y: number }): Promise<void> {
  await page.mouse.click(point.x, point.y);
}

async function endTurn(page: Page): Promise<void> {
  await clickCanvasPoint(page, END_TURN_BUTTON);
  await page.waitForTimeout(1200); // let the dummy enemy turn play out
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

    // Board rendered: the HUD's End Turn button area should be interactive
    // (canvas present + no crash). Two End Turn cycles exercise the dummy
    // enemy turn loop end-to-end.
    await endTurn(page);
    await endTurn(page);

    expect(errors, `console/page errors: ${errors.join("\n")}`).toEqual([]);
  });

  test("hand-card drag summon succeeds once mana is available", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await startBattle(page);

    // Battle opens with 1 mana; ramp up over a few End Turns so at least one
    // hand card becomes affordable, then try dragging from several hand-card
    // x-positions onto known-legal summon cells until one succeeds.
    await endTurn(page);
    await endTurn(page);
    await endTurn(page);

    // Phaser draws to a <canvas>; there is no DOM/state hook to inspect
    // command results, so success is detected by diffing a screenshot clip
    // around the summon cell before/after each drag. A successful summon
    // paints a new unit token there, which changes the encoded PNG bytes; a
    // rejected drop (card springs back to hand) leaves the board pixels
    // untouched.
    const clip = { x: SUMMON_CELLS[0].x - 40, y: SUMMON_CELLS[0].y - 40, width: 200, height: 100 };
    const before = await page.screenshot({ clip });

    let summoned = false;
    for (const cardX of HAND_CARD_XS) {
      for (const cell of SUMMON_CELLS) {
        await page.mouse.move(cardX, HAND_CARD_Y);
        await page.mouse.down();
        await page.waitForTimeout(60);
        await page.mouse.move(cell.x, cell.y, { steps: 10 });
        await page.waitForTimeout(120);
        await page.mouse.up();
        await page.waitForTimeout(400);

        const after = await page.screenshot({ clip });
        if (!before.equals(after)) {
          summoned = true;
          break;
        }
      }
      if (summoned) {
        break;
      }
    }

    expect(summoned, "expected at least one drag to summon a unit onto the board").toBe(true);
    expect(errors, `console/page errors: ${errors.join("\n")}`).toEqual([]);
  });

  test("playing to defeat reaches the result screen and returns to lobby", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await startBattle(page);

    // The result screen ("勝利"/"敗北" + "ロビーへ" button) is drawn on the
    // Phaser canvas, not the DOM, so it cannot be detected with a text
    // locator. Instead, after each End Turn we click where the "ロビーへ"
    // button sits on ResultScene; during an ongoing battle that point is
    // either empty board or does nothing, so this is a harmless no-op until
    // the match actually ends and ResultScene mounts the real button.
    let reachedLobby = false;
    for (let i = 0; i < MAX_END_TURNS_TO_LOSS; i++) {
      await endTurn(page);
      await clickCanvasPoint(page, RESULT_LOBBY_BUTTON);
      reachedLobby = await page
        .getByText("幻獣保護調査ギルド")
        .isVisible()
        .catch(() => false);
      if (reachedLobby) {
        break;
      }
    }

    expect(reachedLobby, "expected the match to end in defeat and the lobby button to return to the lobby").toBe(true);
    await expect(page.getByText("幻獣保護調査ギルド")).toBeVisible();

    expect(errors, `console/page errors: ${errors.join("\n")}`).toEqual([]);
  });
});
