import { describe, it, expect } from "vitest";
import { Sfx, type SfxHook } from "./Sfx";

const ALL_HOOKS: SfxHook[] = [
  "onCardPlay",
  "onSummon",
  "onMove",
  "onAttackHit",
  "onDamage",
  "onTurnEnd",
  "onWin",
  "onLose",
];

describe("Sfx", () => {
  it("toggles mute state cleanly and runs all 8 hooks safely in headless Node", () => {
    const sfx = new Sfx(false);
    expect(sfx.isMuted()).toBe(false);

    for (const hook of ALL_HOOKS) {
      expect(() => sfx.play(hook)).not.toThrow();
    }

    expect(sfx.toggleMute()).toBe(true);
    expect(sfx.isMuted()).toBe(true);
    for (const hook of ALL_HOOKS) {
      expect(() => sfx.play(hook)).not.toThrow();
    }

    sfx.setMuted(false);
    expect(sfx.isMuted()).toBe(false);
  });
});
