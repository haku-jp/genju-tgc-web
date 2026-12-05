// Procedural Phaser VFX for summon impacts, movement trails, attack slashes,
// death dissolves, and headquarters hits.

import Phaser from "phaser";
import { Owner } from "../core/state";
import { COLOR } from "./theme";

const VFX_DEPTH = 700;

export class Vfx {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container(0, 0).setDepth(VFX_DEPTH);
  }

  playSummonImpact(x: number, y: number, owner: Owner): void {
    const color = owner === "player" ? COLOR.accent : COLOR.danger;
    const ring = this.scene.add
      .circle(x, y, 10, color, 0.12)
      .setStrokeStyle(3, color);
    this.container.add(ring);

    this.scene.tweens.add({
      targets: ring,
      scale: 3.4,
      alpha: 0,
      duration: 280,
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });

    this.spawnRadialSparks(x, y, 8, color, 34, 260);
  }

  playMoveTrail(fromX: number, fromY: number, toX: number, toY: number, owner: Owner): void {
    const color = owner === "player" ? COLOR.accent : COLOR.danger;
    const streak = this.scene.add.graphics();
    streak.lineStyle(4, color, 0.55);
    streak.beginPath();
    streak.moveTo(fromX, fromY);
    streak.lineTo(toX, toY);
    streak.strokePath();
    this.container.add(streak);

    this.scene.tweens.add({
      targets: streak,
      alpha: 0,
      duration: 240,
      ease: "Quad.easeOut",
      onComplete: () => streak.destroy(),
    });
  }

  playAttackSlash(fromX: number, fromY: number, toX: number, toY: number): void {
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const slash = this.scene.add.graphics();
    slash.setPosition(toX, toY);
    slash.setRotation(angle + Math.PI / 4);
    slash.lineStyle(4, 0xffffff, 0.95);
    slash.beginPath();
    slash.moveTo(-22, 0);
    slash.lineTo(22, 0);
    slash.strokePath();
    this.container.add(slash);

    this.scene.tweens.add({
      targets: slash,
      scaleX: 1.5,
      alpha: 0,
      duration: 180,
      ease: "Cubic.easeOut",
      onComplete: () => slash.destroy(),
    });

    this.spawnRadialSparks(toX, toY, 7, COLOR.hq, 28, 220);
  }

  playDeathDissolve(x: number, y: number, owner: Owner): void {
    const color = owner === "player" ? COLOR.accent : COLOR.danger;
    for (let i = 0; i < 8; i += 1) {
      const offsetX = (Math.random() - 0.5) * 28;
      const offsetY = (Math.random() - 0.5) * 18;
      const ember = this.scene.add.circle(x + offsetX, y + offsetY, 3.5, color, 0.9);
      this.container.add(ember);
      this.scene.tweens.add({
        targets: ember,
        y: ember.y - 26 - Math.random() * 14,
        alpha: 0,
        scale: 0.2,
        duration: 320 + Math.random() * 120,
        ease: "Quad.easeOut",
        onComplete: () => ember.destroy(),
      });
    }
  }

  playHqHit(x: number, y: number): void {
    const shockwave = this.scene.add
      .circle(x, y, 14, COLOR.danger, 0.22)
      .setStrokeStyle(4, COLOR.hq);
    this.container.add(shockwave);

    this.scene.tweens.add({
      targets: shockwave,
      scale: 4.2,
      alpha: 0,
      duration: 340,
      ease: "Cubic.easeOut",
      onComplete: () => shockwave.destroy(),
    });

    this.spawnRadialSparks(x, y, 12, COLOR.hq, 46, 320);
  }

  private spawnRadialSparks(
    x: number,
    y: number,
    count: number,
    color: number,
    radius: number,
    duration: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const spark = this.scene.add.circle(x, y, 3, color, 0.95);
      this.container.add(spark);
      this.scene.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * radius,
        y: y + Math.sin(angle) * radius,
        alpha: 0,
        scale: 0.25,
        duration,
        ease: "Cubic.easeOut",
        onComplete: () => spark.destroy(),
      });
    }
  }

  destroy(): void {
    this.container.destroy(true);
  }
}
