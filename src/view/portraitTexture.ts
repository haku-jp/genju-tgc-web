// Generates cached circular and rounded-square CanvasTextures from loaded
// Phaser image textures, avoiding GeometryMask container-coordinate issues.

import Phaser from "phaser";

function getImageDimensions(source: HTMLImageElement | HTMLCanvasElement): {
  width: number;
  height: number;
} {
  if (source instanceof HTMLImageElement) {
    return {
      width: source.naturalWidth || source.width,
      height: source.naturalHeight || source.height,
    };
  }
  return {
    width: source.width,
    height: source.height,
  };
}

function drawCoverToCanvas(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  size: number,
): void {
  const { width: srcW, height: srcH } = getImageDimensions(source);
  if (srcW <= 0 || srcH <= 0) {
    return;
  }
  const scale = Math.max(size / srcW, size / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const offsetX = (size - drawW) / 2;
  const offsetY = (size - drawH) / 2;
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
}

export function ensureCircularPortraitTexture(
  scene: Phaser.Scene,
  sourceKey: string,
  size = 128,
): string | null {
  if (!scene.textures.exists(sourceKey)) {
    return null;
  }
  const cacheKey = `${sourceKey}__circle_${size}`;
  if (scene.textures.exists(cacheKey)) {
    return cacheKey;
  }

  const source = scene.textures.get(sourceKey).getSourceImage() as
    | HTMLImageElement
    | HTMLCanvasElement
    | undefined;
  if (!source) {
    return null;
  }

  const canvasTex = scene.textures.createCanvas(cacheKey, size, size);
  if (!canvasTex) {
    return null;
  }
  const ctx = canvasTex.getContext();
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  drawCoverToCanvas(ctx, source, size);
  ctx.restore();
  canvasTex.refresh();
  return cacheKey;
}

export function ensureRoundedTokenTexture(
  scene: Phaser.Scene,
  sourceKey: string,
  size = 128,
  radius = 18,
): string | null {
  if (!scene.textures.exists(sourceKey)) {
    return null;
  }
  const cacheKey = `${sourceKey}__token_${size}_${radius}`;
  if (scene.textures.exists(cacheKey)) {
    return cacheKey;
  }

  const source = scene.textures.get(sourceKey).getSourceImage() as
    | HTMLImageElement
    | HTMLCanvasElement
    | undefined;
  if (!source) {
    return null;
  }

  const canvasTex = scene.textures.createCanvas(cacheKey, size, size);
  if (!canvasTex) {
    return null;
  }
  const ctx = canvasTex.getContext();
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(1, 1, size - 2, size - 2, radius);
  ctx.closePath();
  ctx.clip();
  drawCoverToCanvas(ctx, source, size);
  ctx.restore();
  canvasTex.refresh();
  return cacheKey;
}

/**
 * Generates a cached rounded-rectangle cover-cropped CanvasTexture so portrait
 * or 2:3 card artworks fill custom windows (16:10, 5:4, etc.) cleanly without
 * black pillarboxes or broken GeometryMask transforms.
 */
export function ensureRoundedRectArtTexture(
  scene: Phaser.Scene,
  sourceKey: string,
  width: number,
  height: number,
  radius = 8,
  focusY = 0.34,
): string | null {
  if (!scene.textures.exists(sourceKey)) {
    return null;
  }
  const safeW = Math.max(16, Math.round(width));
  const safeH = Math.max(16, Math.round(height));
  const focusPct = Math.round(focusY * 100);
  const cacheKey = `${sourceKey}__rect_${safeW}x${safeH}_r${radius}_${focusPct}`;
  if (scene.textures.exists(cacheKey)) {
    return cacheKey;
  }

  const source = scene.textures.get(sourceKey).getSourceImage() as
    | HTMLImageElement
    | HTMLCanvasElement
    | undefined;
  if (!source) {
    return null;
  }

  const { width: srcW, height: srcH } = getImageDimensions(source);
  if (srcW <= 0 || srcH <= 0) {
    return null;
  }

  const canvasTex = scene.textures.createCanvas(cacheKey, safeW, safeH);
  if (!canvasTex) {
    return null;
  }
  const ctx = canvasTex.getContext();
  ctx.clearRect(0, 0, safeW, safeH);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, safeW, safeH, radius);
  ctx.closePath();
  ctx.clip();

  const scale = Math.max(safeW / srcW, safeH / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const offsetX = (safeW - drawW) / 2;
  const offsetY = (safeH - drawH) * focusY;
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);

  ctx.restore();
  canvasTex.refresh();
  return cacheKey;
}
