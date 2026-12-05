// Serializes presentation steps so concurrent actions never animate at once
// (Docs/BATTLE_INTERACTION_SPEC.md). Supports busy tracking, cancellation on
// scene shutdown/restart, and error recovery so a failed step never stalls.

export type AnimationStep = () => void | Promise<void>;

export class AnimationQueue {
  private tail: Promise<void> = Promise.resolve();
  private pendingCount = 0;
  private generation = 0;
  private onBusyChange?: (busy: boolean) => void;

  constructor(onBusyChange?: (busy: boolean) => void) {
    this.onBusyChange = onBusyChange;
  }

  get isBusy(): boolean {
    return this.pendingCount > 0;
  }

  setOnBusyChange(handler: (busy: boolean) => void): void {
    this.onBusyChange = handler;
  }

  enqueue(step: AnimationStep): Promise<void> {
    const stepGeneration = this.generation;
    const wasBusy = this.isBusy;
    this.pendingCount += 1;
    if (!wasBusy) {
      this.onBusyChange?.(true);
    }

    const run = this.tail.then(async () => {
      if (this.generation !== stepGeneration) {
        return;
      }
      await step();
    });

    const settled = run
      .catch(() => {
        // Recover cleanly so subsequent queued animations keep running.
      })
      .finally(() => {
        if (this.generation === stepGeneration) {
          this.pendingCount = Math.max(0, this.pendingCount - 1);
          if (this.pendingCount === 0) {
            this.onBusyChange?.(false);
          }
        }
      });

    this.tail = settled;
    return settled;
  }

  cancel(): void {
    this.generation += 1;
    const wasBusy = this.pendingCount > 0;
    this.pendingCount = 0;
    this.tail = Promise.resolve();
    if (wasBusy) {
      this.onBusyChange?.(false);
    }
  }
}
