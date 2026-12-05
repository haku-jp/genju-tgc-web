import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const usePreview = args.includes("--preview");
const strictMode = args.includes("--strict");
const baseArg = args.find((a) => a.startsWith("--base="));
const portArg = args.find((a) => a.startsWith("--port="));
const rawBase = baseArg ? baseArg.slice("--base=".length) : "/";
const basePath = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
const outDir = path.resolve(process.cwd(), ".qa-artifacts");

mkdirSync(outDir, { recursive: true });

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const address = srv.address();
      const port = typeof address === "object" && address ? address.port : 5175;
      srv.close(() => resolve(port));
    });
  });
}

function startServer(port) {
  const viteEntry = path.resolve(process.cwd(), "node_modules/vite/bin/vite.js");
  const viteArgs = usePreview
    ? [viteEntry, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", basePath]
    : [viteEntry, "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", basePath];

  const child = spawn(process.execPath, viteArgs, {
    cwd: process.cwd(),
    stdio: ["ignore", "pipe", "pipe"],
  });

  let logs = "";
  child.stdout?.on("data", (chunk) => {
    logs += chunk.toString();
  });
  child.stderr?.on("data", (chunk) => {
    logs += chunk.toString();
  });

  return {
    child,
    getLogs: () => logs,
    stop: () => {
      if (child.exitCode !== null || child.killed) {
        return;
      }
      child.kill("SIGTERM");
    },
  };
}

async function waitForServer(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";
  while (Date.now() < deadline) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        return;
      }
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for server at ${url} (lastError: ${lastError})`);
}

async function enterBattle(page, viewportWidth, viewportHeight) {
  await page.waitForSelector("canvas", { timeout: 10000 });
  const canvasBox = await page.locator("canvas").boundingBox();
  if (!canvasBox || canvasBox.width <= 0 || canvasBox.height <= 0) {
    throw new Error(`Canvas has invalid dimensions: ${JSON.stringify(canvasBox)}`);
  }

  // Wait briefly for BattleScene directly (S2+), otherwise click through legacy MenuScene (S1).
  try {
    await page.waitForFunction(() => Boolean(window.__GENJU__?.ready), null, { timeout: 1200 });
  } catch {
    await page.mouse.click(viewportWidth / 2, viewportHeight * 0.6);
    await page.waitForFunction(() => Boolean(window.__GENJU__?.ready), null, { timeout: 10000 });
  }
}

async function getBattleSnapshot(page) {
  return page.evaluate(() => {
    const g = window.__GENJU__;
    if (!g) {
      return null;
    }
    const boardTop = g.boardLayout.originY;
    const boardBottom = g.boardLayout.originY + g.boardLayout.tileSize * 6;
    const minCardTop = g.handCards.length > 0 ? Math.min(...g.handCards.map((c) => c.top)) : Infinity;
    const cell42 = g.cellCenter(4, 2);
    return {
      ready: g.ready,
      scene: g.scene,
      isBusy: g.isBusy,
      zoomOpen: g.zoomOpen,
      hoverPreviewOpen: g.hoverPreviewOpen,
      hoveredHandIndex: g.hoveredHandIndex,
      orientationGateVisible: g.orientationGateVisible,
      isMulligan: g.isMulligan,
      mulligan: g.mulligan,
      turnNumber: g.state.turnNumber,
      currentTurn: g.state.currentTurn,
      playerMana: g.state.playerMana,
      unitCount: g.state.units.length,
      boardLayout: g.boardLayout,
      boardTop,
      boardBottom,
      minCardTop,
      handBoardOverlapPx: minCardTop === Infinity ? 0 : Math.max(0, boardBottom - minCardTop),
      handCards: g.handCards,
      playableCard: (() => {
        const idx = g.handCards.findIndex((c) => {
          const handEntry = g.state.playerHand[c.index];
          return handEntry && handEntry.definition.manaCost <= g.state.playerMana;
        });
        const card = idx >= 0 ? g.handCards[idx] : g.handCards[0];
        if (!card) return null;
        const isCoveredOnRight = card.index < g.handCards.length - 1;
        return {
          ...card,
          hitX: isCoveredOnRight ? card.x - card.width * 0.25 : card.x,
          hitY: card.y,
        };
      })(),
      summonTarget: cell42,
      buttons: g.buttons,
    };
  });
}

const port = portArg ? Number(portArg.slice("--port=".length)) : await getFreePort();
const origin = `http://127.0.0.1:${port}`;
const server = startServer(port);
const errors = [];

try {
  const targetUrl = `${origin}${basePath}?qa=1&seed=101`;
  await waitForServer(`${origin}${basePath}`);

  const browser = await chromium.launch({
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on("pageerror", (err) => {
      errors.push(`pageerror: ${err.message}\n${err.stack ?? ""}`);
    });
    page.on("requestfailed", (req) => {
      errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText ?? "unknown"})`);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        errors.push(`http ${res.status()}: ${res.url()}`);
      }
    });

    await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "はじめる" }).waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(outDir, "pc-1280x800-title.png") });

    await page.getByRole("button", { name: "はじめる" }).click();
    await page.getByRole("button", { name: "対戦" }).waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(outDir, "pc-1280x800-lobby.png") });

    // 0) Collection screen verification
    await page.getByRole("button", { name: "コレクション" }).click();
    await page.getByRole("button", { name: "ロビーへ戻る" }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, "pc-1280x800-collection.png") });
    await page.getByRole("button", { name: "ロビーへ戻る" }).click();
    await page.getByRole("button", { name: "対戦" }).waitFor({ timeout: 10000 });

    // 1) Deck Builder preview verification
    await page.getByRole("button", { name: "デッキ", exact: true }).click();
    await page.locator('[aria-label="カードプレビュー"]').waitFor({ timeout: 10000 });
    const previewCardBtn = page.getByRole("button", { name: /コランガース|コランタン|ミミルク/ }).first();
    await previewCardBtn.hover();
    await page.waitForTimeout(200);
    const deckPreviewText = await page.locator('[aria-label="カードプレビュー"]').textContent();
    const deckPreviewVerified = Boolean(deckPreviewText && deckPreviewText.includes("効果"));
    await page.screenshot({ path: path.join(outDir, "pc-1280x800-deck-preview.png") });
    await page.getByRole("button", { name: "ロビーへ戻る" }).click();
    await page.getByRole("button", { name: "対戦" }).waitFor({ timeout: 10000 });

    // 2) Enter Battle & verify Horizontal Mulligan Overlay
    await page.getByRole("button", { name: "対戦" }).click();
    await enterBattle(page, 1280, 800);
    await page.waitForFunction(() => Boolean(window.__GENJU__?.mulligan?.active), null, { timeout: 5000 });
    const mulliganStart = await getBattleSnapshot(page);
    let mulliganVerified = false;
    if (mulliganStart?.mulligan?.cards?.length > 0 && mulliganStart.mulligan.confirmButton) {
      const firstCard = mulliganStart.mulligan.cards[0];
      await page.mouse.click(firstCard.x, firstCard.y);
      await page.waitForFunction(() => Boolean(window.__GENJU__?.mulligan?.cards?.[0]?.selected), null, {
        timeout: 3000,
      });
      await page.screenshot({ path: path.join(outDir, "pc-1280x800-mulligan.png") });
      await page.mouse.click(
        mulliganStart.mulligan.confirmButton.x,
        mulliganStart.mulligan.confirmButton.y,
      );
      await page.waitForFunction(
        () => Boolean(window.__GENJU__ && !window.__GENJU__.mulligan?.active && window.__GENJU__.handCards.length === 5),
        null,
        { timeout: 4000 },
      );
      mulliganVerified = true;
    }

    await page.waitForTimeout(250);
    const pcInit = await getBattleSnapshot(page);
    await page.screenshot({ path: path.join(outDir, "pc-1280x800-battle-init.png") });

    let hoverPreviewVerified = false;
    let zoomVerified = false;
    let summonVerified = false;
    let moveVerified = false;
    let endTurnVerified = false;
    let aiActedVerified = false;

    if (pcInit?.playableCard) {
      // 3) Hover hand card to verify highlight + enlarged non-blocking preview
      await page.mouse.move(pcInit.playableCard.hitX, pcInit.playableCard.hitY);
      await page.waitForTimeout(200);
      const duringHover = await getBattleSnapshot(page);
      hoverPreviewVerified = Boolean(
        duringHover?.hoverPreviewOpen && duringHover?.hoveredHandIndex !== null,
      );
      await page.screenshot({ path: path.join(outDir, "pc-1280x800-battle-hover.png") });

      // Tap card to verify modal zoom open + close without bleedthrough
      await page.mouse.click(pcInit.playableCard.hitX, pcInit.playableCard.hitY);
      await page.waitForTimeout(250);
      const duringZoom = await getBattleSnapshot(page);
      zoomVerified = Boolean(duringZoom?.zoomOpen);
      if (duringZoom?.zoomOpen) {
        await page.screenshot({ path: path.join(outDir, "pc-1280x800-battle-zoom.png") });
        await page.mouse.click(1240, 400);
        await page.waitForFunction(() => Boolean(window.__GENJU__ && !window.__GENJU__.zoomOpen), null, {
          timeout: 3000,
        });
        await page.waitForTimeout(120);
      }

      // Drag playable card to summon zone (4, 2)
      const beforeSummon = await getBattleSnapshot(page);
      if (beforeSummon?.playableCard) {
        await page.mouse.move(beforeSummon.playableCard.hitX, beforeSummon.playableCard.hitY);
        await page.mouse.down();
        await page.mouse.move(beforeSummon.summonTarget.x, beforeSummon.summonTarget.y, { steps: 14 });
        await page.mouse.up();
        await page.waitForFunction(
          (prevUnits) => Boolean(window.__GENJU__ && !window.__GENJU__.isBusy && window.__GENJU__.state.units.length > prevUnits),
          beforeSummon.unitCount,
          { timeout: 5000 },
        ).catch(() => {});
        const afterSummon = await getBattleSnapshot(page);
        summonVerified = Boolean(
          afterSummon &&
          (afterSummon.unitCount > beforeSummon.unitCount || afterSummon.playerMana < beforeSummon.playerMana),
        );

        // Select summoned unit at (4, 2) and move it forward to (3, 2) or (3, 1)
        if (summonVerified) {
          const moveCoords = await page.evaluate(() => {
            const g = window.__GENJU__;
            const unit = g.state.units.find((u) => u.owner === "player");
            if (!unit) return null;
            const from = g.cellCenter(unit.position.row, unit.position.col);
            const to = g.cellCenter(unit.position.row - 1, unit.position.col);
            return { unitId: unit.unitId, fromPos: unit.position, from, to };
          });
          if (moveCoords) {
            await page.mouse.click(moveCoords.from.x, moveCoords.from.y);
            await page.waitForTimeout(150);
            await page.mouse.click(moveCoords.to.x, moveCoords.to.y);
            await page.waitForFunction(
              ({ unitId, prevRow }) => {
                const g = window.__GENJU__;
                if (!g || g.isBusy) return false;
                const u = g.state.units.find((x) => x.unitId === unitId);
                return Boolean(u && u.position.row !== prevRow);
              },
              { unitId: moveCoords.unitId, prevRow: moveCoords.fromPos.row },
              { timeout: 4000 },
            ).catch(() => {});
            const afterMove = await page.evaluate((unitId) => {
              const u = window.__GENJU__?.state.units.find((x) => x.unitId === unitId);
              return u ? u.hasMovedThisTurn : false;
            }, moveCoords.unitId);
            moveVerified = Boolean(afterMove);
          }
        }
      }
    }

    // End turn and wait deterministically for animated Heuristic AI turn + turn return
    const beforeEndTurn = await getBattleSnapshot(page);
    if (beforeEndTurn?.buttons?.endTurn) {
      await page.mouse.click(beforeEndTurn.buttons.endTurn.x, beforeEndTurn.buttons.endTurn.y);
      await page.waitForFunction(
        (prevTurn) =>
          Boolean(
            window.__GENJU__ &&
              !window.__GENJU__.isBusy &&
              window.__GENJU__.state.currentTurn === "player" &&
              window.__GENJU__.state.turnNumber > prevTurn,
          ),
        beforeEndTurn.turnNumber,
        { timeout: 10000 },
      ).catch(() => {});
      const afterEndTurn = await page.evaluate(() => {
        const g = window.__GENJU__;
        return g
          ? {
              turnNumber: g.state.turnNumber,
              enemyUnits: g.state.units.filter((u) => u.owner === "enemy").length,
            }
          : null;
      });
      endTurnVerified = Boolean(afterEndTurn && afterEndTurn.turnNumber > beforeEndTurn.turnNumber);
      aiActedVerified = Boolean(afterEndTurn && afterEndTurn.enemyUnits > 0);
    }

    await page.screenshot({ path: path.join(outDir, "pc-1280x800-battle-after-actions.png") });

    // Mobile Landscape 844x390
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(400);
    const mobileLand = await getBattleSnapshot(page);
    await page.screenshot({ path: path.join(outDir, "mobile-844x390-battle.png") });

    // Mobile Portrait 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const mobilePort = await getBattleSnapshot(page);
    await page.screenshot({ path: path.join(outDir, "mobile-390x844-battle.png") });

    const orientationGateVerified =
      pcInit?.orientationGateVisible === false &&
      mobileLand?.orientationGateVisible === false &&
      mobilePort?.orientationGateVisible === true;

    const report = {
      strictMode,
      usePreview,
      basePath,
      errors,
      pcInit: pcInit
        ? {
            scene: pcInit.scene,
            boardTop: pcInit.boardTop,
            boardBottom: pcInit.boardBottom,
            minCardTop: pcInit.minCardTop,
            handBoardOverlapPx: pcInit.handBoardOverlapPx,
            tileSize: pcInit.boardLayout.tileSize,
            orientationGateVisible: pcInit.orientationGateVisible,
          }
        : null,
      mobileLand: mobileLand
        ? {
            boardBottom: mobileLand.boardBottom,
            minCardTop: mobileLand.minCardTop,
            handBoardOverlapPx: mobileLand.handBoardOverlapPx,
            tileSize: mobileLand.boardLayout.tileSize,
            orientationGateVisible: mobileLand.orientationGateVisible,
          }
        : null,
      mobilePort: mobilePort
        ? {
            boardBottom: mobilePort.boardBottom,
            minCardTop: mobilePort.minCardTop,
            handBoardOverlapPx: mobilePort.handBoardOverlapPx,
            tileSize: mobilePort.boardLayout.tileSize,
            orientationGateVisible: mobilePort.orientationGateVisible,
          }
        : null,
      interactions: {
        deckPreviewVerified,
        mulliganVerified,
        hoverPreviewVerified,
        zoomVerified,
        summonVerified,
        moveVerified,
        endTurnVerified,
        aiActedVerified,
        orientationGateVerified,
      },
    };

    console.log(JSON.stringify(report, null, 2));

    if (errors.length > 0) {
      throw new Error(`Visual QA recorded ${errors.length} runtime error(s).`);
    }
    if (strictMode) {
      if ((pcInit?.handBoardOverlapPx ?? 1) > 0) {
        throw new Error(`PC 1280x800 hand overlaps board by ${pcInit?.handBoardOverlapPx}px`);
      }
      if ((mobileLand?.handBoardOverlapPx ?? 1) > 0) {
        throw new Error(`Mobile 844x390 hand overlaps board by ${mobileLand?.handBoardOverlapPx}px`);
      }
      if (
        !deckPreviewVerified ||
        !mulliganVerified ||
        !hoverPreviewVerified ||
        !zoomVerified ||
        !summonVerified ||
        !moveVerified ||
        !endTurnVerified ||
        !aiActedVerified ||
        !orientationGateVerified
      ) {
        throw new Error(`Strict interaction check failed: ${JSON.stringify(report.interactions)}`);
      }
    }
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error("Visual QA failed:", error);
  console.error("Collected errors:", errors);
  console.error("Server logs:\n", server.getLogs());
  process.exitCode = 1;
} finally {
  server.stop();
}
