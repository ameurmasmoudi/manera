// Browser-only image helpers. Phone photos are often 3-10 MB; we shrink them
// before anything else so uploads stay well under Vercel's 4.5 MB limit.

export async function shrinkImage(file: Blob, maxSide = 1280, quality = 0.9): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = drawToCanvas(bitmap, Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  bitmap.close();
  return canvasToBlob(canvas, "image/jpeg", quality);
}

/** Removes the background in the browser. The model (~40 MB) downloads once, then is cached. */
export async function cutOut(image: Blob, onProgress?: (fraction: number) => void): Promise<Blob> {
  const { removeBackground } = await import("@imgly/background-removal");
  return removeBackground(image, {
    model: "isnet_fp16",
    output: { format: "image/png" },
    progress: (_key, current, total) => onProgress?.(total ? current / total : 0),
  });
}

/**
 * Puts a transparent cutout on a white background as a JPEG.
 * We keep the transparent PNG for display, but send this version to the model:
 * transparency can render as black, which confuses color detection.
 */
export async function onWhite(cutout: Blob, quality = 0.9): Promise<Blob> {
  const bitmap = await createImageBitmap(cutout);
  const canvas = drawToCanvas(bitmap, bitmap.width, bitmap.height, "#ffffff");
  bitmap.close();
  return canvasToBlob(canvas, "image/jpeg", quality);
}

function drawToCanvas(bitmap: ImageBitmap, width: number, height: number, background?: string) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported in this browser.");
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode image."))), type, quality),
  );
}
