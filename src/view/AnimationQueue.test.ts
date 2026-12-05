import { describe, it, expect } from "vitest";
import { AnimationQueue } from "./AnimationQueue";

describe("AnimationQueue", () => {
  it("runs steps sequentially and updates busy state", async () => {
    const busyStates: boolean[] = [];
    const queue = new AnimationQueue((busy) => busyStates.push(busy));
    const order: number[] = [];

    const p1 = queue.enqueue(async () => {
      await new Promise((r) => setTimeout(r, 15));
      order.push(1);
    });
    const p2 = queue.enqueue(() => {
      order.push(2);
    });

    expect(queue.isBusy).toBe(true);
    await Promise.all([p1, p2]);
    expect(order).toEqual([1, 2]);
    expect(queue.isBusy).toBe(false);
    expect(busyStates).toEqual([true, false]);
  });

  it("recovers from a failing step so later steps still run", async () => {
    const queue = new AnimationQueue();
    const order: string[] = [];

    await queue.enqueue(() => {
      throw new Error("boom");
    });
    await queue.enqueue(() => {
      order.push("recovered");
    });

    expect(order).toEqual(["recovered"]);
    expect(queue.isBusy).toBe(false);
  });

  it("skips queued steps after cancel()", async () => {
    const queue = new AnimationQueue();
    const ran: string[] = [];
    let releaseFirst!: () => void;

    const p1 = queue.enqueue(
      () =>
        new Promise<void>((resolve) => {
          releaseFirst = resolve;
        }),
    );
    const p2 = queue.enqueue(() => {
      ran.push("second");
    });

    await Promise.resolve();
    queue.cancel();
    expect(queue.isBusy).toBe(false);
    releaseFirst?.();
    await Promise.all([p1, p2]);
    expect(ran).toEqual([]);
  });
});
