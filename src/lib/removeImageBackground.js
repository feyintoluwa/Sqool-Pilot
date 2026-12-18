/**
 * Client-side HTML5 Canvas background removal for school report card assets:
 * 1. removeSignatureBackground — adaptive paper-color ink extractor with smooth
 *    anti-aliased edges and automatic tight cropping for principal signatures.
 * 2. removeLogoBackground — border-connected BFS flood-fill so outer solid
 *    backgrounds vanish without erasing white shapes inside a school crest.
 *
 * Runs 100% locally in the browser with zero external APIs or dependencies,
 * outputting a crisp transparent PNG File ready for upload.
 */

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image file."));
    };
    img.src = url;
  });
}

function canvasToPngFile(canvas, fileName) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not export processed PNG."));
          return;
        }
        resolve(new File([blob], fileName, { type: "image/png" }));
      },
      "image/png",
      0.95
    );
  });
}

function drawScaled(img, maxWidth, maxHeight) {
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  const scale = Math.min(1, maxWidth / Math.max(w, 1), maxHeight / Math.max(h, 1));
  w = Math.max(1, Math.round(w * scale));
  h = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx, w, h };
}

function median(values) {
  if (!values.length) return 255;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function cropTransparentBounds(srcCanvas, padding = 10, alphaThreshold = 16) {
  const { width: w, height: h } = srcCanvas;
  const ctx = srcCanvas.getContext("2d", { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, w, h);

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // If image became completely empty, return original canvas unchanged
  if (maxX < minX || maxY < minY) return srcCanvas;

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(w - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(h - cropY, maxY - minY + 1 + padding * 2);

  const out = document.createElement("canvas");
  out.width = Math.max(1, cropW);
  out.height = Math.max(1, cropH);
  const outCtx = out.getContext("2d");
  outCtx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return out;
}

/**
 * Removes paper/light background from a signature photo or scan.
 * @param {File} file - Source PNG or JPEG file
 * @param {{ sensitivity?: number }} options - sensitivity 0..100 (default 50)
 * @returns {Promise<File>} Transparent PNG File
 */
export async function removeSignatureBackground(file, { sensitivity = 50 } = {}) {
  const img = await loadImageFromFile(file);
  const { canvas, ctx, w, h } = drawScaled(img, 1000, 500);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Sample border pixels to estimate the paper color (handles white, cream, or shadowed photos)
  const rSamples = [];
  const gSamples = [];
  const bSamples = [];
  const stepX = Math.max(1, Math.floor(w / 40));
  const stepY = Math.max(1, Math.floor(h / 40));

  const samplePixel = (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) return; // ignore already transparent pixels
    rSamples.push(data[i]);
    gSamples.push(data[i + 1]);
    bSamples.push(data[i + 2]);
  };

  for (let x = 0; x < w; x += stepX) {
    samplePixel(x, 0);
    samplePixel(x, h - 1);
  }
  for (let y = 0; y < h; y += stepY) {
    samplePixel(0, y);
    samplePixel(w - 1, y);
  }

  const bgR = rSamples.length ? median(rSamples) : 255;
  const bgG = gSamples.length ? median(gSamples) : 255;
  const bgB = bSamples.length ? median(bSamples) : 255;
  const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

  const clampedSens = Math.max(0, Math.min(100, Number(sensitivity) || 50));
  // Lower threshold = anything closer to paper than this becomes fully transparent
  const lowThresh = 16 + (clampedSens / 100) * 78;
  const featherRange = 36;
  const highThresh = lowThresh + featherRange;

  for (let i = 0; i < data.length; i += 4) {
    const origAlpha = data[i + 3];
    if (origAlpha === 0) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    const colorDist = Math.hypot(r - bgR, g - bgG, b - bgB);
    const lumDiff = Math.max(0, bgLum - lum);
    // Combine chromatic distance (blue/black ink on paper) with luminance drop
    const inkStrength = Math.max(colorDist * 0.82, lumDiff * 1.15);

    if (inkStrength <= lowThresh) {
      data[i + 3] = 0;
    } else if (inkStrength < highThresh) {
      const ratio = (inkStrength - lowThresh) / featherRange;
      data[i + 3] = Math.round(origAlpha * ratio);
    } else {
      // Gently deepen ink so faint ballpoint photos look crisp on white report cards
      data[i] = Math.max(0, Math.round(r * 0.88));
      data[i + 1] = Math.max(0, Math.round(g * 0.88));
      data[i + 2] = Math.max(0, Math.round(b * 0.88));
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const cropped = cropTransparentBounds(canvas, 12, 20);
  const baseName = (file.name || "signature").replace(/\.[^.]+$/, "");
  return canvasToPngFile(cropped, `${baseName}-clean.png`);
}

/**
 * Removes solid outer background from a school logo using edge-connected flood-fill
 * so white/light interior details of the school crest remain intact.
 * @param {File} file - Source PNG or JPEG file
 * @param {{ sensitivity?: number }} options - sensitivity 0..100 (default 40)
 * @returns {Promise<File>} Transparent PNG File
 */
export async function removeLogoBackground(file, { sensitivity = 40 } = {}) {
  const img = await loadImageFromFile(file);
  const { canvas, ctx, w, h } = drawScaled(img, 800, 800);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Check if borders are already mostly transparent — if so, just auto-crop & return
  let transparentBorderCount = 0;
  let totalBorderCount = 0;
  const rSamples = [];
  const gSamples = [];
  const bSamples = [];

  const inspectBorder = (x, y) => {
    totalBorderCount++;
    const i = (y * w + x) * 4;
    if (data[i + 3] < 40) {
      transparentBorderCount++;
    } else {
      rSamples.push(data[i]);
      gSamples.push(data[i + 1]);
      bSamples.push(data[i + 2]);
    }
  };

  for (let x = 0; x < w; x++) {
    inspectBorder(x, 0);
    inspectBorder(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    inspectBorder(0, y);
    inspectBorder(w - 1, y);
  }

  if (totalBorderCount > 0 && transparentBorderCount / totalBorderCount > 0.25) {
    const cropped = cropTransparentBounds(canvas, 8, 16);
    const baseName = (file.name || "logo").replace(/\.[^.]+$/, "");
    return canvasToPngFile(cropped, `${baseName}-clean.png`);
  }

  const bgR = rSamples.length ? median(rSamples) : 255;
  const bgG = gSamples.length ? median(gSamples) : 255;
  const bgB = bSamples.length ? median(bSamples) : 255;

  const clampedSens = Math.max(0, Math.min(100, Number(sensitivity) || 40));
  const threshold = 14 + (clampedSens / 100) * 86;
  const featherThresh = threshold + 26;

  // Iterative BFS flood-fill from all border pixels that match background color
  const visited = new Uint8Array(w * h);
  const removed = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const distAt = (idx) => {
    const i = idx * 4;
    return Math.hypot(data[i] - bgR, data[i + 1] - bgG, data[i + 2] - bgB);
  };

  const trySeed = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    if (data[idx * 4 + 3] < 40 || distAt(idx) <= threshold) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    removed[idx] = 1;
    data[idx * 4 + 3] = 0;

    const x = idx % w;
    const y = (idx - x) / w;

    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x + 1 < w ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y + 1 < h ? idx + w : -1,
    ];

    for (let n = 0; n < 4; n++) {
      const nIdx = neighbors[n];
      if (nIdx < 0 || visited[nIdx]) continue;
      visited[nIdx] = 1;
      const d = distAt(nIdx);
      if (data[nIdx * 4 + 3] < 40 || d <= threshold) {
        queue[tail++] = nIdx;
      } else if (d < featherThresh) {
        // Soft anti-aliased fringe along outer logo edge
        const ratio = (d - threshold) / (featherThresh - threshold);
        data[nIdx * 4 + 3] = Math.round(data[nIdx * 4 + 3] * ratio);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const cropped = cropTransparentBounds(canvas, 8, 16);
  const baseName = (file.name || "logo").replace(/\.[^.]+$/, "");
  return canvasToPngFile(cropped, `${baseName}-clean.png`);
}
