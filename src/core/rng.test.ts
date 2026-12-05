import { describe, it, expect } from "vitest";
import { createSeededRng, createSeededShuffle } from "./rng";

describe("rng", () => {
  it("produces deterministic float sequences in [0, 1) for a given seed", () => {
    const rngA = createSeededRng(42);
    const rngB = createSeededRng(42);
    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());

    expect(seqA).toEqual(seqB);
    seqA.forEach((value) => {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    });
  });

  it("produces identical shuffles for identical seeds and different shuffles for different seeds", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const shuffleA1 = createSeededShuffle(12345)(input);
    const shuffleA2 = createSeededShuffle(12345)(input);
    const shuffleB = createSeededShuffle(99999)(input);

    expect(shuffleA1).toEqual(shuffleA2);
    expect(shuffleA1).not.toEqual(input);
    expect(shuffleA1).not.toEqual(shuffleB);
    expect([...shuffleA1].sort((a, b) => a - b)).toEqual(input);
  });
});
